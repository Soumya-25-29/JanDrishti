const express = require('express');
const { isSupabaseConfigured, supabase, readDemoDb } = require('../db');
const { evaluateProjectRedFlags } = require('../redFlags');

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
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(12),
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
      auditLogs = db.audit_logs.slice(0, 12);
    }

    const complaintsByProject = {};
    for (const c of complaints) {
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

    const openComplaintsCount = complaints.filter(
      (c) => c.status !== 'Resolved' && c.status !== 'Rejected'
    ).length;
    const resolvedComplaintsCount = complaints.filter((c) => c.status === 'Resolved').length;

    res.json({
      summary: {
        totalProjects: projects.length,
        totalApprovedBudget,
        totalSpentAmount,
        averageProgress: projects.length ? Math.round(totalProgress / projects.length) : 0,
        flaggedProjectsCount,
        totalComplaints: complaints.length,
        openComplaintsCount,
        resolvedComplaintsCount,
      },
      categoryBreakdown: Object.values(categoryStatsMap),
      recentAuditLogs: auditLogs,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
