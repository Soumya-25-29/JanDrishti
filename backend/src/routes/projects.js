const express = require('express');
const crypto = require('crypto');
const {
  isSupabaseConfigured,
  supabase,
  readDemoDb,
  writeDemoDb,
  recordAuditLog,
  getPlatformSettings,
} = require('../db');
const { evaluateProjectRedFlags } = require('../redFlags');
const { enrichComplaintsList } = require('../complaintHelpers');
const { sanitizeText } = require('../security');
const { attachUserIfPresent, requireStaffRole, STAFF_ROLES } = require('../auth');

const router = express.Router();

function isUuid(val) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

async function loadAllTables() {
  if (isSupabaseConfigured) {
    const [pRes, cRes] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('complaints').select('*').order('created_at', { ascending: false }),
    ]);
    if (pRes.error) throw new Error(pRes.error.message);
    if (cRes.error) throw new Error(cRes.error.message);
    return { projects: pRes.data || [], complaints: cRes.data || [] };
  }
  const db = readDemoDb();
  return { projects: db.projects, complaints: db.complaints };
}

// GET /api/projects
router.get('/', async (req, res, next) => {
  try {
    const { category, status, search, flaggedOnly } = req.query;
    const { projects, complaints } = await loadAllTables();

    const complaintsByProject = {};
    for (const c of complaints) {
      if (!complaintsByProject[c.project_id]) complaintsByProject[c.project_id] = [];
      complaintsByProject[c.project_id].push(c);
    }

    let enriched = projects.map((p) => {
      const pComplaints = complaintsByProject[p.id] || [];
      const audit = evaluateProjectRedFlags(p, pComplaints);
      return {
        ...p,
        approved_budget: Number(p.approved_budget),
        spent_amount: Number(p.spent_amount),
        ...audit,
      };
    });

    if (category && category !== 'All') {
      enriched = enriched.filter((p) => p.category === category);
    }
    if (status && status !== 'All') {
      enriched = enriched.filter((p) => p.status === status);
    }
    if (flaggedOnly === 'true') {
      enriched = enriched.filter((p) => p.isFlagged);
    }
    if (search) {
      const q = String(search).toLowerCase().trim();
      enriched = enriched.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.project_code.toLowerCase().includes(q) ||
          p.ward.toLowerCase().includes(q) ||
          p.contractor_name.toLowerCase().includes(q) ||
          p.officer_name.toLowerCase().includes(q)
      );
    }

    res.json({ projects: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:idOrCode (Public returns anonymized complaint count; staff gets full case list)
router.get('/:idOrCode', attachUserIfPresent, async (req, res, next) => {
  try {
    const rawIdOrCode = String(req.params.idOrCode || '').trim();
    const settings = await getPlatformSettings();
    let project = null;
    let milestones = [];
    let expenses = [];
    let complaints = [];
    let auditLogs = [];

    if (isSupabaseConfigured) {
      const query = isUuid(rawIdOrCode)
        ? supabase.from('projects').select('*').eq('id', rawIdOrCode).maybeSingle()
        : supabase.from('projects').select('*').ilike('project_code', rawIdOrCode).maybeSingle();
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      project = data;
      if (project) {
        const [mRes, eRes, cRes, aRes] = await Promise.all([
          supabase.from('milestones').select('*').eq('project_id', project.id).order('due_date'),
          supabase.from('expenses').select('*').eq('project_id', project.id).order('expense_date', { ascending: false }),
          supabase.from('complaints').select('*').eq('project_id', project.id).order('created_at', { ascending: false }),
          supabase
            .from('audit_logs')
            .select('*')
            .eq('entity_type', 'complaint')
            .order('created_at', { ascending: false })
            .limit(200),
        ]);
        milestones = mRes.data || [];
        expenses = eRes.data || [];
        complaints = cRes.data || [];
        auditLogs = aRes.data || [];
      }
    } else {
      const db = readDemoDb();
      const lower = rawIdOrCode.toLowerCase();
      project = db.projects.find(
        (p) => p.id === rawIdOrCode || p.project_code.toLowerCase() === lower
      );
      if (project) {
        milestones = db.milestones.filter((m) => m.project_id === project.id);
        expenses = db.expenses
          .filter((e) => e.project_id === project.id)
          .sort((a, b) => (b.expense_date > a.expense_date ? 1 : -1));
        complaints = db.complaints
          .filter((c) => c.project_id === project.id)
          .sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
        auditLogs = db.audit_logs || [];
      }
    }

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const isStaff = req.user && STAFF_ROLES.has(req.user.role);
    const audit = evaluateProjectRedFlags(project, complaints);
    const enrichedComplaints = isStaff
      ? enrichComplaintsList(complaints, [project], auditLogs, {
          viewerMode: 'staff',
          slaClockOffsetDays: settings.slaClockOffsetDays,
          amountThreshold: settings.amountThreshold,
        })
      : [];

    res.json({
      project: {
        ...project,
        approved_budget: Number(project.approved_budget),
        spent_amount: Number(project.spent_amount),
        ...audit,
      },
      milestones,
      expenses: expenses.map((e) => ({ ...e, amount: Number(e.amount) })),
      complaints: enrichedComplaints,
      linkedComplaintsCount: complaints.length,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects (Staff creates new project)
router.post('/', requireStaffRole(['officer', 'supervisor', 'admin']), async (req, res, next) => {
  try {
    const body = req.body;
    const required = [
      'title',
      'category',
      'ward',
      'city',
      'approved_budget',
      'contractor_name',
      'officer_name',
      'officer_department',
      'start_date',
      'expected_end_date',
    ];
    for (const field of required) {
      if (!body[field]) {
        return res.status(400).json({ error: `Missing required field: ${field}` });
      }
    }

    const now = new Date().toISOString();
    const project = {
      id: crypto.randomUUID(),
      project_code: body.project_code || `JD-2026-${Math.floor(100 + Math.random() * 900)}`,
      title: String(body.title).trim(),
      description: String(body.description || 'Public infrastructure development project.').trim(),
      category: body.category,
      ward: String(body.ward).trim(),
      city: String(body.city).trim(),
      latitude: Number(body.latitude ?? 20.2961),
      longitude: Number(body.longitude ?? 85.8245),
      approved_budget: Number(body.approved_budget),
      spent_amount: Number(body.spent_amount ?? 0),
      progress_percent: Number(body.progress_percent ?? 0),
      status: body.status || 'Ongoing',
      contractor_name: String(body.contractor_name).trim(),
      officer_name: String(body.officer_name).trim(),
      officer_department: String(body.officer_department).trim(),
      start_date: body.start_date,
      expected_end_date: body.expected_end_date,
      created_at: now,
      updated_at: now,
    };

    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('projects').insert(project).select().single();
      if (error) throw new Error(error.message);
      await recordAuditLog({
        entity_type: 'project',
        entity_id: data.id,
        action: 'PROJECT_CREATED',
        actor: req.user.name,
        actor_role: req.user.role,
        details: { project_code: data.project_code, approved_budget: data.approved_budget },
      });
      return res.status(201).json({ project: data });
    }

    const db = readDemoDb();
    db.projects.unshift(project);
    writeDemoDb(db);
    await recordAuditLog({
      entity_type: 'project',
      entity_id: project.id,
      action: 'PROJECT_CREATED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: { project_code: project.project_code, approved_budget: project.approved_budget },
    });
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/projects/:id (Staff updates progress/status)
router.patch('/:id', requireStaffRole(['officer', 'supervisor', 'admin']), async (req, res, next) => {
  try {
    const { id } = req.params;
    const allowed = ['progress_percent', 'status', 'expected_end_date', 'description'];
    const updates = { updated_at: new Date().toISOString() };
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('projects')
        .update(updates)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return res.status(404).json({ error: 'Project not found' });
      await recordAuditLog({
        entity_type: 'project',
        entity_id: id,
        action: 'PROJECT_UPDATED',
        actor: req.user.name,
        actor_role: req.user.role,
        details: updates,
      });
      return res.json({ project: data });
    }

    const db = readDemoDb();
    const idx = db.projects.findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Project not found' });
    db.projects[idx] = { ...db.projects[idx], ...updates };
    writeDemoDb(db);
    await recordAuditLog({
      entity_type: 'project',
      entity_id: id,
      action: 'PROJECT_UPDATED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: updates,
    });
    res.json({ project: db.projects[idx] });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/expenses (Staff logs new expense and updates spent_amount)
router.post('/:id/expenses', requireStaffRole(['officer', 'supervisor', 'admin']), async (req, res, next) => {
  try {
    const { id } = req.params;
    const title = sanitizeText(req.body.title, 160);
    const vendor = sanitizeText(req.body.vendor, 120);
    const amount = req.body.amount;
    const bill_reference = sanitizeText(req.body.bill_reference, 60);
    const logged_by = sanitizeText(req.body.logged_by || req.user.name, 80);
    const expense_date = sanitizeText(req.body.expense_date, 20);
    if (!title || !vendor || !amount) {
      return res.status(400).json({ error: 'title, vendor, and amount are required' });
    }
    const parsedAmount = Number(amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    const expense = {
      id: crypto.randomUUID(),
      project_id: id,
      title: String(title).trim(),
      vendor: String(vendor).trim(),
      amount: parsedAmount,
      bill_reference: bill_reference || `INV-${Math.floor(1000 + Math.random() * 9000)}`,
      logged_by: logged_by || 'Govt Accounts Officer',
      expense_date: expense_date || new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      const { data: project, error: pErr } = await supabase
        .from('projects')
        .select('id, spent_amount, project_code')
        .eq('id', id)
        .maybeSingle();
      if (pErr) throw new Error(pErr.message);
      if (!project) return res.status(404).json({ error: 'Project not found' });

      const { data: created, error: eErr } = await supabase
        .from('expenses')
        .insert(expense)
        .select()
        .single();
      if (eErr) throw new Error(eErr.message);

      const newSpent = Number(project.spent_amount) + parsedAmount;
      await supabase
        .from('projects')
        .update({ spent_amount: newSpent, updated_at: new Date().toISOString() })
        .eq('id', id);

      await recordAuditLog({
        entity_type: 'expense',
        entity_id: created.id,
        action: 'EXPENSE_LOGGED',
        actor: req.user.name,
        actor_role: req.user.role,
        details: { project_code: project.project_code, amount: parsedAmount, bill_reference: expense.bill_reference },
      });

      return res.status(201).json({ expense: created, spent_amount: newSpent });
    }

    const db = readDemoDb();
    const proj = db.projects.find((p) => p.id === id);
    if (!proj) return res.status(404).json({ error: 'Project not found' });

    db.expenses.unshift(expense);
    proj.spent_amount = Number(proj.spent_amount) + parsedAmount;
    proj.updated_at = new Date().toISOString();
    writeDemoDb(db);

    await recordAuditLog({
      entity_type: 'expense',
      entity_id: expense.id,
      action: 'EXPENSE_LOGGED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: { project_code: proj.project_code, amount: parsedAmount, bill_reference: expense.bill_reference },
    });

    res.status(201).json({ expense, spent_amount: proj.spent_amount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
