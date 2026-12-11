const express = require('express');
const { isSupabaseConfigured, supabase, readDemoDb } = require('../db');
const { evaluateProjectRedFlags } = require('../redFlags');
const { enrichComplaintsList } = require('../complaintHelpers');

const router = express.Router();

// GET /api/analytics/summary
router.get('/summary', async (req, res, next) => {
  try {
    let projects = [];
    let complaints = [];
    let auditLogs = [];

    if (isSupabaseConfigured) {
      const [pRes, cRes, aRes] = await Promise.all([
        supabase.from('projects').select('*'),
        supabase.from('complaints').select('*'),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(40),
      ]);
      if (pRes.error) throw new Error(pRes.error.message);
      if (cRes.error) throw new Error(cRes.error.message);
      projects = pRes.data || [];
      complaints = cRes.data || [];
      auditLogs = aRes.data || [];
    } else {
      const db = readDemoDb();
      projects = db.projects;
      complaints = db.complaints;
      auditLogs = db.audit_logs.slice(0, 40);
    }

    const enrichedComplaints = enrichComplaintsList(complaints, projects, auditLogs);
    const complaintsByProject = {};
    for (const c of enrichedComplaints) {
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

    const openComplaintsCount = enrichedComplaints.filter(
      (c) => c.status !== 'Resolved' && c.status !== 'Rejected'
    ).length;
    const resolvedComplaintsCount = enrichedComplaints.filter((c) => c.status === 'Resolved').length;
    const overdueComplaintsCount = enrichedComplaints.filter((c) => c.isOverdue).length;
    const duplicateFlaggedComplaintsCount = enrichedComplaints.filter(
      (c) => c.relatedComplaints && c.relatedComplaints.length > 0
    ).length;

    const aiCategoryMap = {};
    const workloadMap = {};
    for (const c of enrichedComplaints) {
      const aiCat = c.aiClassification?.aiCategory || c.issue_type;
      aiCategoryMap[aiCat] = (aiCategoryMap[aiCat] || 0) + 1;

      const assignee = c.assigned_inspector?.trim() || 'Unassigned Triage Queue';
      if (!workloadMap[assignee]) {
        workloadMap[assignee] = { inspector: assignee, openCount: 0, resolvedCount: 0, overdueCount: 0 };
      }
      if (c.status === 'Resolved' || c.status === 'Rejected') {
        workloadMap[assignee].resolvedCount += 1;
      } else {
        workloadMap[assignee].openCount += 1;
      }
      if (c.isOverdue) workloadMap[assignee].overdueCount += 1;
    }

    const aiCategoryBreakdown = Object.entries(aiCategoryMap)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const inspectorWorkload = Object.values(workloadMap).sort((a, b) => b.openCount - a.openCount);

    res.json({
      summary: {
        totalProjects: projects.length,
        totalApprovedBudget,
        totalSpentAmount,
        averageProgress: projects.length ? Math.round(totalProgress / projects.length) : 0,
        flaggedProjectsCount,
        totalComplaints: enrichedComplaints.length,
        openComplaintsCount,
        resolvedComplaintsCount,
        overdueComplaintsCount,
        duplicateFlaggedComplaintsCount,
      },
      categoryBreakdown: Object.values(categoryStatsMap),
      aiCategoryBreakdown,
      inspectorWorkload,
      retentionPolicy: {
        auditLogRetentionDays: 365,
        evidenceRetentionDays: 730,
        slaTargetDays: 7,
        privacyNotice: 'Public views mask complainant phone numbers and protected identities.',
      },
      recentAuditLogs: auditLogs.slice(0, 20),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
