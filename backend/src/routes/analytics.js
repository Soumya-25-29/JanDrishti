const express = require('express');
const crypto = require('crypto');
const {
  isSupabaseConfigured,
  supabase,
  readDemoDb,
  writeDemoDb,
  recordAuditLog,
  verifyAuditChain,
  getPlatformSettings,
} = require('../db');
const { evaluateProjectRedFlags } = require('../redFlags');
const { doesStaffHaveConflict, SLA_TARGETS } = require('../nlp');
const { enrichComplaintsList } = require('../complaintHelpers');
const { requireStaffRole } = require('../auth');

const router = express.Router();

const STAFF_READ_ROLES = ['officer', 'supervisor', 'admin', 'auditor'];

async function loadAnalyticsData() {
  const settings = await getPlatformSettings();

  if (isSupabaseConfigured) {
    const [pRes, cRes, aRes] = await Promise.all([
      supabase.from('projects').select('*'),
      supabase.from('complaints').select('*'),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
    ]);
    if (pRes.error) throw new Error(pRes.error.message);
    if (cRes.error) throw new Error(cRes.error.message);
    return {
      projects: pRes.data || [],
      complaints: cRes.data || [],
      auditLogs: aRes.data || [],
      settings,
      outbox: [],
    };
  }

  const db = readDemoDb();
  return {
    projects: db.projects,
    complaints: db.complaints,
    auditLogs: db.audit_logs || [],
    settings,
    outbox: db.outbox || [],
  };
}

// GET /api/analytics/public-summary (Strictly anonymized aggregate stats, minimum group threshold >= 5 for breakdown)
router.get('/public-summary', async (_req, res, next) => {
  try {
    const { projects, complaints } = await loadAnalyticsData();
    const totalApprovedBudget = projects.reduce((s, p) => s + Number(p.approved_budget || 0), 0);
    const totalSpentAmount = projects.reduce((s, p) => s + Number(p.spent_amount || 0), 0);
    const openCount = complaints.filter((c) => c.status !== 'Resolved' && c.status !== 'Rejected').length;
    const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;

    res.json({
      publicSummary: {
        totalProjects: projects.length,
        totalApprovedBudget,
        totalSpentAmount,
        openComplaintsCount: openCount,
        resolvedComplaintsCount: resolvedCount,
        disclaimer: 'Aggregate prototype figures only; no complainant identities are exposed.',
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/summary (Staff role-scoped dashboard KPIs, workload, AI breakdown, audit logs, outbox)
router.get('/summary', requireStaffRole(STAFF_READ_ROLES), async (req, res, next) => {
  try {
    const { projects, complaints, auditLogs, settings, outbox } = await loadAnalyticsData();
    const allEnriched = enrichComplaintsList(complaints, projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: settings.slaClockOffsetDays,
      amountThreshold: settings.amountThreshold,
    });

    const visibleComplaints = allEnriched.filter((c) => {
      if (doesStaffHaveConflict(c, req.user)) return false;
      if (req.user.role === 'officer') {
        if (c.escalatedOwnerLevel > 1 && c.assigned_inspector !== req.user.name) return false;
        if (c.assigned_inspector && !c.assigned_inspector.toLowerCase().includes(req.user.name.toLowerCase())) {
          return false;
        }
      }
      return true;
    });

    const complaintsByProject = {};
    for (const c of allEnriched) {
      if (!complaintsByProject[c.project_id]) complaintsByProject[c.project_id] = [];
      complaintsByProject[c.project_id].push(c);
    }

    let totalApprovedBudget = 0;
    let totalSpentAmount = 0;
    let totalProgress = 0;
    let flaggedProjectsCount = 0;
    const categoryStatsMap = {};

    for (const p of projects) {
      const approved = Number(p.approved_budget);
      const spent = Number(p.spent_amount);
      totalApprovedBudget += approved;
      totalSpentAmount += spent;
      totalProgress += Number(p.progress_percent);

      const audit = evaluateProjectRedFlags(p, complaintsByProject[p.id] || []);
      if (audit.isFlagged) flaggedProjectsCount += 1;

      if (!categoryStatsMap[p.category]) {
        categoryStatsMap[p.category] = {
          category: p.category,
          count: 0,
          approved_budget: 0,
          spent_amount: 0,
        };
      }
      categoryStatsMap[p.category].count += 1;
      categoryStatsMap[p.category].approved_budget += approved;
      categoryStatsMap[p.category].spent_amount += spent;
    }

    const openComplaints = visibleComplaints.filter(
      (c) => c.status !== 'Resolved' && c.status !== 'Closed' && c.status !== 'Rejected'
    );
    const resolvedComplaints = visibleComplaints.filter(
      (c) => c.status === 'Resolved' || c.status === 'Closed'
    );
    const overdueComplaintsCount = openComplaints.filter((c) => c.isOverdue).length;
    const duplicateFlaggedComplaintsCount = visibleComplaints.filter(
      (c) => c.relatedComplaints && c.relatedComplaints.length > 0
    ).length;

    let avgResolutionDays = 0;
    if (resolvedComplaints.length > 0) {
      const totalDays = resolvedComplaints.reduce((sum, c) => {
        const diff =
          (new Date(c.updated_at || c.created_at).getTime() - new Date(c.created_at).getTime()) /
          86400000;
        return sum + Math.max(0.5, diff);
      }, 0);
      avgResolutionDays = Number((totalDays / resolvedComplaints.length).toFixed(1));
    }

    const aiCategoryMap = {};
    const statusMap = {};
    const deptMap = {};
    const workloadMap = {};

    for (const c of visibleComplaints) {
      const aiCat = c.final_category || c.aiClassification?.suggested_category || 'Needs Human Review';
      aiCategoryMap[aiCat] = (aiCategoryMap[aiCat] || 0) + 1;
      statusMap[c.status] = (statusMap[c.status] || 0) + 1;

      const dept = c.department_involved || 'General';
      deptMap[dept] = (deptMap[dept] || 0) + 1;

      const assignee = c.assigned_inspector?.trim() || 'Unassigned Triage Queue';
      if (!workloadMap[assignee]) {
        workloadMap[assignee] = { inspector: assignee, openCount: 0, resolvedCount: 0, overdueCount: 0 };
      }
      if (c.status === 'Resolved' || c.status === 'Closed' || c.status === 'Rejected') {
        workloadMap[assignee].resolvedCount += 1;
      } else {
        workloadMap[assignee].openCount += 1;
      }
      if (c.isOverdue) workloadMap[assignee].overdueCount += 1;
    }

    // Build simulated notification outbox cleanly across both Supabase and Demo DB
    const derivedOutbox =
      outbox.length > 0
        ? outbox.slice(0, 15)
        : auditLogs
            .filter((l) => l.action === 'COMPLAINT_SUBMITTED' || l.action === 'COMPLAINT_UPDATED' || l.action === 'SLA_SIMULATED')
            .slice(0, 12)
            .map((l) => ({
              id: l.id,
              complaint_code: l.details?.complaint_code || 'SYSTEM',
              channel: l.details?.contact_preference || l.details?.notification_outbox?.channel || 'Portal Only',
              message:
                l.action === 'COMPLAINT_SUBMITTED'
                  ? `Acknowledgement sent (${l.details?.complaint_code})`
                  : l.action === 'SLA_SIMULATED'
                    ? `Escalation alert checked at +${l.details?.slaClockOffsetDays}d offset`
                    : `Status notification sent for ${l.details?.complaint_code} -> ${l.details?.ps02_status || 'Updated'}`,
              created_at: l.created_at,
            }));

    res.json({
      summary: {
        totalProjects: projects.length,
        totalApprovedBudget,
        totalSpentAmount,
        averageProgress: projects.length ? Math.round(totalProgress / projects.length) : 0,
        flaggedProjectsCount,
        totalComplaints: visibleComplaints.length,
        openComplaintsCount: openComplaints.length,
        resolvedComplaintsCount: resolvedComplaints.length,
        overdueComplaintsCount,
        duplicateFlaggedComplaintsCount,
        avgResolutionDays,
      },
      categoryBreakdown: Object.values(categoryStatsMap),
      aiCategoryBreakdown: Object.entries(aiCategoryMap)
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
      statusBreakdown: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
      departmentBreakdown: Object.entries(deptMap)
        .map(([department, count]) => ({ department, count }))
        .sort((a, b) => b.count - a.count),
      inspectorWorkload: Object.values(workloadMap).sort((a, b) => b.openCount - a.openCount),
      slaTargets: SLA_TARGETS,
      slaClockOffsetDays: settings.slaClockOffsetDays,
      retentionPolicy: {
        anonymousIdentityPurgeMonths: 6,
        evidenceRetentionMonths: 24,
        auditLogRetentionYears: 5,
        privacyNotice: 'Public views block direct citizen table reads; PII masked by default.',
      },
      notificationOutbox: derivedOutbox,
      recentAuditLogs: auditLogs.slice(0, 40),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/verify-chain (Admin or Auditor verifies cryptographic audit hash-chain)
router.get('/verify-chain', requireStaffRole(['admin', 'auditor']), async (req, res, next) => {
  try {
    const { auditLogs } = await loadAnalyticsData();
    const verification = verifyAuditChain(auditLogs);

    await recordAuditLog({
      entity_type: 'project',
      entity_id: req.user.id,
      action: 'AUDIT_CHAIN_VERIFIED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        verified: verification.verified,
        hashedLogsChecked: verification.hashedLogsChecked,
      },
    });

    res.json({ verification });
  } catch (err) {
    next(err);
  }
});

// POST /api/analytics/simulate-sla (Admin demo action: shift SLA clock +N days or reset to 0)
router.post('/simulate-sla', requireStaffRole(['admin']), async (req, res, next) => {
  try {
    const addDays = Number(req.body?.addDays ?? 7);
    const reset = Boolean(req.body?.reset);

    const { projects, complaints, auditLogs, settings } = await loadAnalyticsData();
    const nextOffset = reset ? 0 : Math.max(0, Math.min(365, settings.slaClockOffsetDays + addDays));

    if (!isSupabaseConfigured) {
      const db = readDemoDb();
      db.settings.slaClockOffsetDays = nextOffset;
      writeDemoDb(db);
    }

    await recordAuditLog({
      entity_type: 'project',
      entity_id: req.user.id,
      action: 'SETTINGS_UPDATED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        slaClockOffsetDays: nextOffset,
        amountThreshold: settings.amountThreshold,
      },
    });

    const simulatedComplaints = enrichComplaintsList(complaints, projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: nextOffset,
    });
    const overdueCount = simulatedComplaints.filter((c) => c.isOverdue).length;

    await recordAuditLog({
      entity_type: 'project',
      entity_id: req.user.id,
      action: 'SLA_SIMULATED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        slaClockOffsetDays: nextOffset,
        overdueCount,
      },
    });

    res.json({
      slaClockOffsetDays: nextOffset,
      overdueCount,
      message: reset
        ? 'SLA clock reset to real-time.'
        : `Simulated +${addDays} days (total offset: +${nextOffset}d). ${overdueCount} complaint(s) escalated/overdue.`,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/analytics/retention-dry-run (Admin runs non-destructive retention eligibility check)
router.post('/retention-dry-run', requireStaffRole(['admin']), async (req, res, next) => {
  try {
    const { complaints, projects, auditLogs, settings } = await loadAnalyticsData();
    const enriched = enrichComplaintsList(complaints, projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: settings.slaClockOffsetDays,
    });

    const sixMonthsMs = 180 * 86400000;
    const twentyFourMonthsMs = 730 * 86400000;
    const effectiveNow = Date.now() + settings.slaClockOffsetDays * 86400000;

    let eligibleIdentityPurge = 0;
    let eligibleEvidenceDelete = 0;

    for (const c of enriched) {
      const isClosed = c.status === 'Resolved' || c.status === 'Closed' || c.status === 'Rejected';
      const closedAge = effectiveNow - new Date(c.updated_at || c.created_at).getTime();
      if (isClosed && closedAge >= sixMonthsMs) eligibleIdentityPurge += 1;
      if (isClosed && c.evidence_items?.length > 0 && closedAge >= twentyFourMonthsMs) {
        eligibleEvidenceDelete += c.evidence_items.length;
      }
    }

    await recordAuditLog({
      entity_type: 'project',
      entity_id: req.user.id,
      action: 'RETENTION_DRY_RUN',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        eligibleIdentityPurge,
        eligibleEvidenceDelete,
        auditLogsPreservedYears: 5,
      },
    });

    res.json({
      dryRun: true,
      eligibleIdentityPurge,
      eligibleEvidenceDelete,
      auditLogsTotalPreserved: auditLogs.length,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
