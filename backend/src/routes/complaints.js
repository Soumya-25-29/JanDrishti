const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const {
  isSupabaseConfigured,
  supabase,
  readDemoDb,
  writeDemoDb,
  uploadEvidencePhoto,
  computeEvidenceSha256,
  recordAuditLog,
  getPlatformSettings,
} = require('../db');
const { calculateDistanceMeters } = require('../redFlags');
const {
  PS02_CATEGORIES,
  classifyComplaintText,
  suggestServiceCategory,
  extractAreaFromText,
  buildLocationClusters,
  evaluateComplaintSlaAndNextStep,
  suggestRelatedProject,
  doesStaffHaveConflict,
} = require('../nlp');
const {
  mapServiceCategoryToDb,
  mapPs02StatusToDb,
  enrichComplaintsList,
} = require('../complaintHelpers');
const {
  verifyFileMagicBytes,
  generateComplaintCode,
  detectPiiPatterns,
  sanitizeText,
  createRateLimiter,
} = require('../security');
const { attachUserIfPresent, requireStaffRole } = require('../auth');

const router = express.Router();

const NEUTRAL_OUTCOMES = new Set([
  'Substantiated',
  'Partially substantiated',
  'Not substantiated',
  'Insufficient evidence',
  'Referred to competent authority',
]);

const STAFF_ACTION_ROLES = ['officer', 'supervisor', 'admin'];
const STAFF_READ_ROLES = ['officer', 'supervisor', 'admin', 'auditor'];

const submitRateLimiter = createRateLimiter({
  windowMs: 60000,
  maxAttempts: 15,
  message: 'Submission rate limit reached. Please wait a minute.',
});

const trackRateLimiter = createRateLimiter({
  windowMs: 60000,
  maxAttempts: 60,
  message: 'Too many tracking attempts from this IP. Please wait a minute.',
});

function createMultiUploadMiddleware() {
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  }).fields([
    { name: 'evidence', maxCount: 5 },
    { name: 'photo', maxCount: 5 },
  ]);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Each evidence file must be 5 MB or smaller.' });
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(400).json({ error: 'Maximum 5 evidence files allowed per complaint.' });
        }
        return res.status(400).json({ error: err.message || 'Evidence upload error' });
      }
      next();
    });
  };
}

function createSingleUploadMiddleware(fieldName) {
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  }).single(fieldName);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Evidence file exceeds the 5 MB upload limit.' });
        }
        return res.status(400).json({ error: err.message || 'File upload failed' });
      }
      next();
    });
  };
}

async function loadComplaintContext() {
  const settings = await getPlatformSettings();

  if (isSupabaseConfigured) {
    const [cRes, pRes, aRes] = await Promise.all([
      supabase.from('complaints').select('*').order('created_at', { ascending: false }),
      supabase.from('projects').select('*'),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('entity_type', 'complaint')
        .order('created_at', { ascending: false })
        .limit(400),
    ]);
    if (cRes.error) throw new Error(cRes.error.message);
    if (pRes.error) throw new Error(pRes.error.message);
    return {
      complaints: cRes.data || [],
      projects: pRes.data || [],
      auditLogs: aRes.data || [],
      settings,
    };
  }

  const db = readDemoDb();
  return {
    complaints: [...db.complaints].sort((a, b) => (b.created_at > a.created_at ? 1 : -1)),
    projects: db.projects,
    auditLogs: db.audit_logs || [],
    settings,
  };
}

// POST /api/complaints/precheck (Citizen helper: AI service-category auto-assign + PII check + project suggestion)
router.post('/precheck', async (req, res, next) => {
  try {
    const { description = '', department = '', location = '' } = req.body || {};
    const { projects } = await loadComplaintContext();
    const piiFindings = detectPiiPatterns(description);
    const suggestedProject = suggestRelatedProject({ text: description, department, location }, projects);
    const suggestedServiceCategory = suggestServiceCategory(
      description,
      suggestedProject?.category || department
    );

    res.json({
      piiDetected: piiFindings,
      suggestedServiceCategory,
      suggestedProject: suggestedProject
        ? {
            id: suggestedProject.id,
            project_code: suggestedProject.project_code,
            title: suggestedProject.title,
            ward: suggestedProject.ward,
            officer_department: suggestedProject.officer_department,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/classify (Staff-only NLP preview/re-run endpoint)
router.post('/classify', requireStaffRole(STAFF_READ_ROLES), async (req, res, next) => {
  try {
    const { description = '', issue_type = '' } = req.body || {};
    if (!String(description).trim()) {
      return res.status(400).json({ error: 'description is required for NLP classification' });
    }
    const classification = classifyComplaintText(description, issue_type);
    res.json({ classification });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/ai-scan (Staff triggers full AI categorization & same-location duplicate scan)
router.post('/ai-scan', requireStaffRole(STAFF_READ_ROLES), async (req, res, next) => {
  try {
    const { complaints, projects, auditLogs, settings } = await loadComplaintContext();
    const enriched = enrichComplaintsList(complaints, projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: settings.slaClockOffsetDays,
      amountThreshold: settings.amountThreshold,
    }).filter((c) => !doesStaffHaveConflict(c, req.user));

    const categoryCounts = {};
    for (const c of enriched) {
      const cat = c.final_category || c.aiClassification?.suggested_category || 'Needs Human Review';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }

    const locationClusters = buildLocationClusters(enriched);
    const sameLocationDuplicatesCount = enriched.filter(
      (c) => c.relatedComplaints && c.relatedComplaints.some((r) => r.sameLocation)
    ).length;
    const suspiciousCount = enriched.filter((c) => c.credibilitySignal?.isSuspicious).length;

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: req.user.id,
      action: 'AI_TRIAGE_SCAN_RUN',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        totalAnalyzed: enriched.length,
        clustersFound: locationClusters.length,
        sameLocationDuplicatesCount,
        suspiciousCount,
      },
    });

    res.json({
      totalAnalyzed: enriched.length,
      categoryCounts,
      locationClusters,
      sameLocationDuplicatesCount,
      suspiciousCount,
      scannedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/track (Rate-limited Complaint ID lookup; protects reporter PII & raw AI tags)
router.post('/track', trackRateLimiter, async (req, res, next) => {
  try {
    const complaintCode = sanitizeText(req.body?.complaint_code || '', 40);

    if (!complaintCode) {
      return res.status(400).json({ error: 'Please enter your Complaint ID (e.g., JD-2026-XXXXXX).' });
    }

    const { complaints, projects, auditLogs, settings } = await loadComplaintContext();
    const rawFound = complaints.find(
      (c) => c.complaint_code.toLowerCase() === complaintCode.toLowerCase()
    );

    if (!rawFound) {
      await recordAuditLog({
        entity_type: 'complaint',
        entity_id: crypto.randomUUID(),
        action: 'TRACK_LOOKUP_FAILED',
        actor: 'Public Track Client',
        actor_role: 'public',
        details: { attempted_code: complaintCode },
      });
      return res.status(404).json({ error: `No complaint found for ID "${complaintCode}".` });
    }

    const enriched = enrichComplaintsList([rawFound], projects, auditLogs, {
      viewerMode: 'citizen_track',
      slaClockOffsetDays: settings.slaClockOffsetDays,
      amountThreshold: settings.amountThreshold,
    });

    res.json({ complaint: enriched[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/follow-up (Citizen reply via Complaint ID OR Staff follow-up)
router.post('/:id/follow-up', attachUserIfPresent, trackRateLimiter, async (req, res, next) => {
  try {
    const { id } = req.params;
    const message = sanitizeText(req.body?.message, 1500);
    const submittedCode = sanitizeText(req.body?.complaint_code || '', 40);

    if (!message) {
      return res.status(400).json({ error: 'Please write a message before sending.' });
    }

    const { complaints } = await loadComplaintContext();
    const found = complaints.find((c) => c.id === id || c.complaint_code === id);
    if (!found) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const isStaff = req.user && STAFF_ACTION_ROLES.includes(req.user.role);
    let senderRole = 'citizen';
    let actorName = 'Complainant';

    if (isStaff) {
      senderRole = req.user.role;
      actorName = req.user.name;
    } else if (
      !submittedCode ||
      found.complaint_code.toLowerCase() !== submittedCode.toLowerCase()
    ) {
      return res.status(401).json({ error: 'Matching Complaint ID or staff login required to reply.' });
    }

    const entry = await recordAuditLog({
      entity_type: 'complaint',
      entity_id: found.id,
      action: 'COMPLAINT_FOLLOWUP',
      actor: actorName,
      actor_role: senderRole,
      details: {
        complaint_code: found.complaint_code,
        sender_role: senderRole,
        message,
      },
    });

    res.status(201).json({
      followUp: {
        id: entry.id,
        senderRole,
        senderName: actorName,
        message,
        created_at: entry.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/complaints (Staff-only queue with AI categorization, location clusters, & conflict recusal)
router.get('/', requireStaffRole(STAFF_READ_ROLES), async (req, res, next) => {
  try {
    const {
      status,
      project_id,
      aiCategory,
      overdueOnly,
      duplicatesOnly,
      suspiciousOnly,
      search,
    } = req.query;

    const { complaints, projects, auditLogs, settings } = await loadComplaintContext();
    const visibleAll = enrichComplaintsList(complaints, projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: settings.slaClockOffsetDays,
      amountThreshold: settings.amountThreshold,
    }).filter((c) => !doesStaffHaveConflict(c, req.user));

    const locationClusters = buildLocationClusters(visibleAll);
    const categoryCounts = {};
    for (const c of visibleAll) {
      const cat = c.final_category || c.aiClassification?.suggested_category || 'Needs Human Review';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }

    let enriched = visibleAll;
    if (status && status !== 'All') {
      enriched = enriched.filter((c) => c.status === status);
    }
    if (project_id) {
      enriched = enriched.filter((c) => c.project_id === project_id);
    }
    if (aiCategory && aiCategory !== 'All') {
      enriched = enriched.filter(
        (c) => (c.final_category || c.aiClassification?.suggested_category) === aiCategory
      );
    }
    if (overdueOnly === 'true') {
      enriched = enriched.filter((c) => c.isOverdue);
    }
    if (duplicatesOnly === 'true') {
      enriched = enriched.filter((c) => c.relatedComplaints && c.relatedComplaints.length > 0);
    }
    if (suspiciousOnly === 'true') {
      enriched = enriched.filter((c) => c.credibilitySignal?.isSuspicious);
    }
    if (search) {
      const q = String(search).toLowerCase().trim();
      enriched = enriched.filter(
        (c) =>
          c.complaint_code.toLowerCase().includes(q) ||
          (c.title || '').toLowerCase().includes(q) ||
          (c.location_detail || '').toLowerCase().includes(q) ||
          (c.department_involved || '').toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      );
    }

    res.json({ complaints: enriched, locationClusters, categoryCounts });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints (Guided Citizen Submission with Magic-Byte check, SHA-256, & Secret Tracking Key)
router.post('/', submitRateLimiter, createMultiUploadMiddleware(), async (req, res, next) => {
  try {
    // Honeypot anti-spam trap
    if (req.body.website_url || req.body.hp_field) {
      return res.status(400).json({ error: 'Automated spam submission rejected.' });
    }

    const title = sanitizeText(req.body.title || '', 160);
    const description = sanitizeText(req.body.description || '', 4000);
    const rawServiceCat = sanitizeText(req.body.service_category || req.body.issue_type || '', 80);
    const departmentInvolved = sanitizeText(req.body.department_involved || '', 120);
    const incidentDate = sanitizeText(req.body.incident_date || new Date().toISOString().slice(0, 10), 20);
    const locationDetail = sanitizeText(req.body.location_detail || '', 180);
    const namedOfficial = sanitizeText(req.body.named_official || '', 100);
    const amountDemanded = req.body.amount_demanded ? Number(req.body.amount_demanded) : 0;
    const confidentialityMode = ['anonymous', 'confidential', 'identified'].includes(
      req.body.confidentiality_mode
    )
      ? req.body.confidentiality_mode
      : req.body.confidentiality_mode === 'restricted'
        ? 'confidential'
        : 'anonymous';
    const contactPreference = sanitizeText(req.body.contact_preference || 'Portal Only', 40);

    if (!description) {
      return res.status(400).json({
        error: 'Please enter an incident description.',
      });
    }

    if (incidentDate) {
      const todayTomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(incidentDate) || incidentDate > todayTomorrow) {
        return res.status(400).json({ error: 'Incident date must be a valid date and cannot be in the future.' });
      }
    }

    if (Number.isNaN(amountDemanded) || amountDemanded < 0) {
      return res.status(400).json({ error: 'Optional amount demanded must be zero or positive.' });
    }

    // Validate all uploaded evidence files via binary magic bytes
    const rawFiles = [
      ...(req.files?.evidence || []),
      ...(req.files?.photo || []),
    ];
    if (rawFiles.length > 5) {
      return res.status(400).json({ error: 'Maximum 5 evidence files permitted per complaint.' });
    }

    const verifiedFiles = [];
    for (const file of rawFiles) {
      const check = verifyFileMagicBytes(file.buffer, file.mimetype);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      verifiedFiles.push({ file, safeExt: check.safeExt });
    }

    const { projects, settings } = await loadComplaintContext();
    const explicitProject = projects.find((p) => p.id === req.body.project_id);
    const matchedProject =
      explicitProject ||
      suggestRelatedProject(
        { text: `${title} ${description}`, department: departmentInvolved, location: locationDetail },
        projects
      );
    const hasMatchedProject = Boolean(matchedProject);
    const project = matchedProject || projects[0];
    if (!project) {
      return res.status(404).json({ error: 'No baseline civic service record configured.' });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const evidenceItems = [];
    for (const { file, safeExt } of verifiedFiles) {
      const stored = await uploadEvidencePhoto(file, baseUrl, safeExt);
      if (stored) {
        evidenceItems.push({
          id: crypto.randomUUID(),
          url: stored.url,
          sha256: stored.sha256,
          mime: stored.mime,
          size: stored.size,
        });
      }
    }

    const lat = req.body.latitude !== undefined && req.body.latitude !== '' ? Number(req.body.latitude) : null;
    const lng = req.body.longitude !== undefined && req.body.longitude !== '' ? Number(req.body.longitude) : null;
    const distanceMeters = hasMatchedProject
      ? calculateDistanceMeters(lat, lng, project.latitude, project.longitude)
      : null;
    const now = new Date().toISOString();

    // Anonymous mode stores ZERO name/contact data
    let storedCitizenName = 'Anonymous Citizen';
    let storedPhone = null;
    if (confidentialityMode === 'confidential') {
      storedCitizenName = sanitizeText(req.body.citizen_name, 80) || 'Confidential Reporter';
      storedPhone = sanitizeText(req.body.citizen_phone, 30) || null;
    } else if (confidentialityMode === 'identified') {
      storedCitizenName = sanitizeText(req.body.citizen_name, 80) || 'Named Citizen';
      storedPhone = sanitizeText(req.body.citizen_phone, 30) || null;
    }

    const serviceCategory =
      !rawServiceCat || rawServiceCat === 'Auto'
        ? suggestServiceCategory(`${title} ${description}`, hasMatchedProject ? project.category : departmentInvolved)
            .service_category
        : rawServiceCat;

    const resolvedLocation =
      locationDetail ||
      extractAreaFromText(description) ||
      (hasMatchedProject ? project.ward : 'Area not specified');
    const resolvedDepartment =
      departmentInvolved || (hasMatchedProject ? project.officer_department : serviceCategory);

    const aiClassification = classifyComplaintText(`${title} ${description}`, serviceCategory);
    const complaintCode = generateComplaintCode();

    const complaint = {
      id: crypto.randomUUID(),
      complaint_code: complaintCode,
      project_id: project.id,
      citizen_name: storedCitizenName,
      citizen_phone: storedPhone,
      issue_type: mapServiceCategoryToDb(serviceCategory, aiClassification.suggestedIssueType),
      description,
      photo_url: evidenceItems[0]?.url || req.body.photo_url || null,
      latitude: lat,
      longitude: lng,
      distance_from_site_meters: distanceMeters,
      upvotes: 1,
      status: 'Submitted',
      assigned_inspector: null,
      resolution_note: null,
      resolution_photo_url: null,
      created_at: now,
      updated_at: now,
    };

    const auditDetails = {
      complaint_code: complaintCode,
      ps02_status: 'Acknowledged',
      title: title || `${serviceCategory} Report`,
      service_category: serviceCategory,
      department_involved: resolvedDepartment,
      location_detail: resolvedLocation,
      named_official: namedOfficial,
      amount_demanded: amountDemanded,
      incident_date: incidentDate,
      contact_preference: confidentialityMode === 'anonymous' ? 'Portal Only' : contactPreference,
      confidentiality_mode: confidentialityMode,
      evidence_items: evidenceItems,
      ai_classification: aiClassification,
      recusal_applied: Boolean(namedOfficial),
      recusal_reason: namedOfficial
        ? `Named official "${namedOfficial}" excluded from assignment pool automatically.`
        : null,
      notification_outbox: {
        channel: confidentialityMode === 'anonymous' ? 'Portal Only' : contactPreference,
        summary: `Acknowledgement issued for ${complaintCode}`,
        sentAt: now,
      },
    };

    let savedRecord = complaint;
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('complaints').insert(complaint).select().single();
      if (error) throw new Error(error.message);
      savedRecord = data;
    } else {
      const db = readDemoDb();
      db.complaints.unshift(complaint);
      db.outbox.unshift({
        id: crypto.randomUUID(),
        complaint_code: complaintCode,
        channel: auditDetails.notification_outbox.channel,
        message: `Complaint ${complaintCode} acknowledged. Status: Acknowledged.`,
        created_at: now,
      });
      writeDemoDb(db);
    }

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: savedRecord.id,
      action: 'COMPLAINT_SUBMITTED',
      actor: confidentialityMode === 'anonymous' ? 'Anonymous Reporter' : storedCitizenName,
      actor_role: 'citizen',
      details: auditDetails,
    });

    const sla = evaluateComplaintSlaAndNextStep(
      { ...savedRecord, ps02_status: 'Acknowledged', aiClassification },
      { slaClockOffsetDays: settings.slaClockOffsetDays }
    );

    // Citizen acknowledgement MUST NOT reveal AI suspicion tags or other people's complaints
    res.status(201).json({
      acknowledgement: {
        complaintId: savedRecord.id,
        complaint_code: complaintCode,
        service_category: serviceCategory,
        status: 'Acknowledged',
        submittedAt: savedRecord.created_at,
        nextStep: sla.nextStep,
        slaTargetResolutionDays: sla.slaTargetResolutionDays,
        confidentialityMode,
        dueProcessNotice: 'Your complaint will be reviewed. A complaint is not a finding of wrongdoing.',
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/ai-review (Staff Confirms or Overrides AI category)
router.post('/:id/ai-review', requireStaffRole(STAFF_ACTION_ROLES), async (req, res, next) => {
  try {
    const { id } = req.params;
    const finalCategory = sanitizeText(req.body?.final_category, 80);
    const overridden = Boolean(req.body?.overridden);
    const overrideReason = sanitizeText(req.body?.override_reason || '', 300);

    if (!PS02_CATEGORIES.includes(finalCategory)) {
      return res.status(400).json({ error: `Category must be one of: ${PS02_CATEGORIES.join(', ')}` });
    }
    if (overridden && overrideReason.length < 3) {
      return res.status(400).json({ error: 'Provide a short reason when overriding the AI suggestion.' });
    }

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: id,
      action: overridden ? 'AI_OVERRIDDEN' : 'AI_CONFIRMED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        final_category: finalCategory,
        overridden,
        override_reason: overrideReason || null,
      },
    });

    res.json({ ok: true, final_category: finalCategory, overridden });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/duplicate-review (Staff Link as duplicate / Mark as related / Dismiss)
router.post('/:id/duplicate-review', requireStaffRole(STAFF_ACTION_ROLES), async (req, res, next) => {
  try {
    const { id } = req.params;
    const relatedId = sanitizeText(req.body?.related_id, 80);
    const decision = sanitizeText(req.body?.decision, 30);

    if (!relatedId || !['confirmed', 'related', 'dismissed'].includes(decision)) {
      return res.status(400).json({ error: 'related_id and valid decision (confirmed, related, dismissed) are required.' });
    }

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: id,
      action: 'DUPLICATE_REVIEWED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: { related_id: relatedId, decision },
    });

    res.json({ ok: true, related_id: relatedId, decision });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/recuse (Officer declares conflict & reroutes case upward)
router.post('/:id/recuse', requireStaffRole(STAFF_ACTION_ROLES), async (req, res, next) => {
  try {
    const { id } = req.params;
    const reason = sanitizeText(req.body?.reason, 300);
    if (reason.length < 5) {
      return res.status(400).json({ error: 'Provide a reason for declaring a conflict of interest.' });
    }

    const nextOwner = req.user.role === 'officer' ? 'Escalated to Level 2 Supervisor' : 'Escalated to Level 3 Admin';
    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: id,
      action: 'COMPLAINT_RECUSED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        recused_actor_id: req.user.id,
        reason,
        rerouted_to: nextOwner,
        ps02_status: 'Under Review',
      },
    });

    res.json({ ok: true, message: `Recusal logged. Case rerouted (${nextOwner}).` });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/reveal-pii (Requires typed reason; confidential identity restricted to Admin role)
router.post('/:id/reveal-pii', requireStaffRole(STAFF_ACTION_ROLES), async (req, res, next) => {
  try {
    const { id } = req.params;
    const reason = sanitizeText(req.body?.reason, 300);
    const scope = req.body?.scope === 'identity' ? 'identity' : 'text_pii';

    if (reason.length < 5) {
      return res.status(400).json({ error: 'A typed justification (min 5 characters) is mandatory to reveal protected details.' });
    }
    if (scope === 'identity' && req.user.role !== 'admin') {
      return res.status(403).json({
        error: 'Only Admin role can reveal protected Confidential reporter identities.',
      });
    }

    const { complaints, projects, auditLogs, settings } = await loadComplaintContext();
    const rawFound = complaints.find((c) => c.id === id);
    if (!rawFound) return res.status(404).json({ error: 'Complaint not found.' });

    const enriched = enrichComplaintsList([rawFound], projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: settings.slaClockOffsetDays,
      includeRawPiiForComplaintId: rawFound.id,
    });

    if (doesStaffHaveConflict(enriched[0], req.user)) {
      return res.status(403).json({ error: 'Access denied due to conflict-of-interest recusal.' });
    }

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: rawFound.id,
      action: 'PII_REVEALED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: { complaint_code: rawFound.complaint_code, scope, reason },
    });

    res.json({
      citizen_name: scope === 'identity' ? rawFound.citizen_name : enriched[0].citizen_name,
      citizen_phone: rawFound.citizen_phone,
      rawDescription: rawFound.description,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/complaints/:id/verify-evidence (Auditor & staff SHA-256 hash verification + audit log)
router.get('/:id/verify-evidence', requireStaffRole(STAFF_READ_ROLES), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { complaints, projects, auditLogs, settings } = await loadComplaintContext();
    const rawFound = complaints.find((c) => c.id === id);
    if (!rawFound) return res.status(404).json({ error: 'Complaint not found.' });

    const enriched = enrichComplaintsList([rawFound], projects, auditLogs, {
      viewerMode: 'staff',
      slaClockOffsetDays: settings.slaClockOffsetDays,
    });
    const item = enriched[0];
    if (doesStaffHaveConflict(item, req.user)) {
      return res.status(403).json({ error: 'Access denied due to recusal.' });
    }

    const results = [];
    for (const ev of item.evidence_items || []) {
      let computedSha256 = null;
      let verified = false;
      let note = '';
      try {
        computedSha256 = await computeEvidenceSha256(ev.url);
        if (!ev.sha256) {
          verified = Boolean(computedSha256);
          note = 'Seeded external demo file hashed on read.';
        } else {
          verified = computedSha256 === ev.sha256;
          note = verified ? 'SHA-256 fingerprint matches stored upload.' : 'HASH MISMATCH DETECTED!';
        }
      } catch (e) {
        note = e.message;
      }

      results.push({
        id: ev.id,
        url: ev.url,
        mime: ev.mime,
        storedSha256: ev.sha256,
        computedSha256,
        verified,
        note,
      });
    }

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: item.id,
      action: 'EVIDENCE_VERIFIED',
      actor: req.user.name,
      actor_role: req.user.role,
      details: {
        complaint_code: item.complaint_code,
        fileCount: results.length,
        allVerified: results.every((r) => r.verified),
      },
    });

    res.json({
      complaint_code: item.complaint_code,
      results,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id (Staff updates status, Right of Reply office response, neutral outcome)
router.patch(
  '/:id',
  requireStaffRole(STAFF_ACTION_ROLES),
  createSingleUploadMiddleware('resolution_photo'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { complaints, projects, auditLogs, settings } = await loadComplaintContext();
      const rawFound = complaints.find((c) => c.id === id);
      if (!rawFound) return res.status(404).json({ error: 'Complaint not found.' });

      const currentEnriched = enrichComplaintsList([rawFound], projects, auditLogs, {
        viewerMode: 'staff',
        slaClockOffsetDays: settings.slaClockOffsetDays,
      })[0];

      if (doesStaffHaveConflict(currentEnriched, req.user)) {
        return res.status(403).json({
          error: 'Action blocked: conflict-of-interest recusal applies to this case.',
        });
      }

      let resolutionPhotoUrl = req.body.resolution_photo_url;
      if (req.file) {
        const magic = verifyFileMagicBytes(req.file.buffer, req.file.mimetype);
        if (!magic.valid) return res.status(400).json({ error: magic.error });
        const baseUrl = `${req.protocol}://${req.get('host')}`;
        const stored = await uploadEvidencePhoto(req.file, baseUrl, magic.safeExt);
        resolutionPhotoUrl = stored?.url;
      }

      const ps02Status = req.body.status ? sanitizeText(req.body.status, 40) : currentEnriched.status;
      const outcome = req.body.outcome ? sanitizeText(req.body.outcome, 60) : undefined;
      const outcomeReason = req.body.outcome_reason ? sanitizeText(req.body.outcome_reason, 500) : undefined;
      const officeResponse = req.body.office_response !== undefined ? sanitizeText(req.body.office_response, 1000) : undefined;

      if (outcome && !NEUTRAL_OUTCOMES.has(outcome)) {
        return res.status(400).json({
          error: `Outcome must use neutral code: ${[...NEUTRAL_OUTCOMES].join(', ')}`,
        });
      }
      if ((ps02Status === 'Resolved' || ps02Status === 'Closed' || outcome) && (!outcome || !outcomeReason || outcomeReason.length < 5)) {
        return res.status(400).json({
          error: 'Neutral outcome code and written justification (min 5 chars) are mandatory to resolve or close a case.',
        });
      }

      const dbUpdates = {
        updated_at: new Date().toISOString(),
        status: mapPs02StatusToDb(ps02Status),
      };
      if (req.body.assigned_inspector !== undefined) {
        dbUpdates.assigned_inspector = sanitizeText(req.body.assigned_inspector, 80);
      }
      if (req.body.resolution_note !== undefined) {
        dbUpdates.resolution_note = sanitizeText(req.body.resolution_note, 1000);
      }
      if (resolutionPhotoUrl !== undefined) dbUpdates.resolution_photo_url = resolutionPhotoUrl;

      let updatedRow = rawFound;
      if (isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('complaints')
          .update(dbUpdates)
          .eq('id', id)
          .select()
          .maybeSingle();
        if (error) throw new Error(error.message);
        updatedRow = data;
      } else {
        const db = readDemoDb();
        const idx = db.complaints.findIndex((c) => c.id === id);
        db.complaints[idx] = { ...db.complaints[idx], ...dbUpdates };
        updatedRow = db.complaints[idx];
        db.outbox.unshift({
          id: crypto.randomUUID(),
          complaint_code: rawFound.complaint_code,
          channel: currentEnriched.contact_preference || 'Portal Only',
          message: `Case ${rawFound.complaint_code} updated to "${ps02Status}".`,
          created_at: new Date().toISOString(),
        });
        writeDemoDb(db);
      }

      await recordAuditLog({
        entity_type: 'complaint',
        entity_id: id,
        action: 'COMPLAINT_UPDATED',
        actor: req.user.name,
        actor_role: req.user.role,
        details: {
          complaint_code: rawFound.complaint_code,
          ps02_status: ps02Status,
          assigned_inspector: dbUpdates.assigned_inspector,
          resolution_note: dbUpdates.resolution_note,
          office_response: officeResponse,
          outcome,
          outcome_reason: outcomeReason,
          manual_priority: req.body.manual_priority || undefined,
          priority_override_reason: req.body.priority_override_reason || undefined,
        },
      });

      res.json({ complaint: { ...updatedRow, status: ps02Status } });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/complaints/:id/upvote (Public local confirmation count)
router.post('/:id/upvote', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (isSupabaseConfigured) {
      const { data: existing, error: fErr } = await supabase
        .from('complaints')
        .select('id, upvotes')
        .eq('id', id)
        .maybeSingle();
      if (fErr) throw new Error(fErr.message);
      if (!existing) return res.status(404).json({ error: 'Complaint not found' });

      const { data, error } = await supabase
        .from('complaints')
        .update({ upvotes: Number(existing.upvotes || 0) + 1 })
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return res.json({ complaint: data });
    }

    const db = readDemoDb();
    const idx = db.complaints.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Complaint not found' });
    db.complaints[idx].upvotes = Number(db.complaints[idx].upvotes || 0) + 1;
    writeDemoDb(db);
    res.json({ complaint: db.complaints[idx] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
