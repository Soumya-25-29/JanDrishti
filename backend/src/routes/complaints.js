const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const {
  isSupabaseConfigured,
  supabase,
  readDemoDb,
  writeDemoDb,
  uploadEvidencePhoto,
  recordAuditLog,
} = require('../db');
const { calculateDistanceMeters } = require('../redFlags');
const {
  classifyComplaintText,
  findRelatedComplaints,
  evaluateComplaintSlaAndNextStep,
} = require('../nlp');
const { enrichComplaintsList } = require('../complaintHelpers');

const router = express.Router();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function createUploadMiddleware(fieldName) {
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME_TYPES.has((file.mimetype || '').toLowerCase())) {
        const err = new Error(
          'Unsupported evidence file type. Allowed formats: JPG, PNG, WEBP, or PDF (max 5 MB).'
        );
        err.status = 400;
        return cb(err);
      }
      cb(null, true);
    },
  }).single(fieldName);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          err.status = 400;
          err.message = 'Evidence file exceeds the 5 MB upload limit.';
        } else if (!err.status) {
          err.status = 400;
        }
        return next(err);
      }
      next();
    });
  };
}

async function loadComplaintContext() {
  if (isSupabaseConfigured) {
    const [cRes, pRes, aRes] = await Promise.all([
      supabase.from('complaints').select('*').order('created_at', { ascending: false }),
      supabase.from('projects').select('id, project_code, title, ward, category, latitude, longitude'),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('entity_type', 'complaint')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    if (cRes.error) throw new Error(cRes.error.message);
    if (pRes.error) throw new Error(pRes.error.message);
    return {
      complaints: cRes.data || [],
      projects: pRes.data || [],
      auditLogs: aRes.data || [],
    };
  }

  const db = readDemoDb();
  return {
    complaints: [...db.complaints].sort((a, b) => (b.created_at > a.created_at ? 1 : -1)),
    projects: db.projects,
    auditLogs: db.audit_logs || [],
  };
}

// POST /api/complaints/classify (AI NLP classification + live duplicate check)
router.post('/classify', async (req, res, next) => {
  try {
    const { description = '', issue_type = '', project_id = '' } = req.body || {};
    if (!String(description).trim()) {
      return res.status(400).json({ error: 'description is required for AI classification' });
    }

    const { complaints, projects, auditLogs } = await loadComplaintContext();
    const enrichedExisting = enrichComplaintsList(complaints, projects, auditLogs, {
      isPublicView: true,
    });
    const projectMap = Object.fromEntries(projects.map((p) => [p.id, p]));

    const classification = classifyComplaintText(description, issue_type);
    const relatedComplaints = findRelatedComplaints(
      {
        project_id,
        description,
        issue_type: classification.suggestedIssueType,
        aiCategory: classification.aiCategory,
      },
      enrichedExisting,
      projectMap
    );

    res.json({
      classification,
      relatedComplaints,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/complaints/track/:codeOrId (Citizen tracks status by Complaint ID)
router.get('/track/:codeOrId', async (req, res, next) => {
  try {
    const raw = String(req.params.codeOrId || '').trim();
    if (!raw) return res.status(400).json({ error: 'Complaint tracking code is required' });

    const { complaints, projects, auditLogs } = await loadComplaintContext();
    const enriched = enrichComplaintsList(complaints, projects, auditLogs, { isPublicView: true });
    const lower = raw.toLowerCase();
    const found = enriched.find(
      (c) => c.complaint_code.toLowerCase() === lower || c.id.toLowerCase() === lower
    );

    if (!found) {
      return res.status(404).json({ error: `No complaint found matching "${raw}"` });
    }

    res.json({ complaint: found });
  } catch (err) {
    next(err);
  }
});

// GET /api/complaints
router.get('/', async (req, res, next) => {
  try {
    const {
      status,
      project_id,
      issue_type,
      aiCategory,
      overdueOnly,
      duplicatesOnly,
      search,
      public: publicParam,
    } = req.query;

    const { complaints, projects, auditLogs } = await loadComplaintContext();
    let enriched = enrichComplaintsList(complaints, projects, auditLogs, {
      isPublicView: publicParam === 'true',
    });

    if (status && status !== 'All') {
      enriched = enriched.filter((c) => c.status === status);
    }
    if (project_id) {
      enriched = enriched.filter((c) => c.project_id === project_id);
    }
    if (issue_type && issue_type !== 'All') {
      enriched = enriched.filter((c) => c.issue_type === issue_type);
    }
    if (aiCategory && aiCategory !== 'All') {
      enriched = enriched.filter((c) => c.aiClassification?.aiCategory === aiCategory);
    }
    if (overdueOnly === 'true') {
      enriched = enriched.filter((c) => c.isOverdue);
    }
    if (duplicatesOnly === 'true') {
      enriched = enriched.filter((c) => c.relatedComplaints && c.relatedComplaints.length > 0);
    }
    if (search) {
      const q = String(search).toLowerCase().trim();
      enriched = enriched.filter(
        (c) =>
          c.complaint_code.toLowerCase().includes(q) ||
          (c.project_code || '').toLowerCase().includes(q) ||
          (c.project_title || '').toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      );
    }

    res.json({ complaints: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints (Citizen submits complaint with optional photo/PDF, GPS & privacy mode)
router.post('/', createUploadMiddleware('photo'), async (req, res, next) => {
  try {
    const {
      project_id,
      citizen_name,
      citizen_phone,
      issue_type,
      description,
      latitude,
      longitude,
      incident_date,
      contact_preference,
      confidentiality_mode,
    } = req.body;

    if (!project_id || !issue_type || !description) {
      return res
        .status(400)
        .json({ error: 'project_id, issue_type, and description are required' });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const photoUrl = req.file
      ? await uploadEvidencePhoto(req.file, baseUrl)
      : req.body.photo_url || null;

    const { complaints, projects, auditLogs } = await loadComplaintContext();
    const project = projects.find((p) => p.id === project_id);
    if (!project) {
      return res.status(404).json({ error: 'Referenced project not found' });
    }

    const lat = latitude !== undefined && latitude !== '' ? Number(latitude) : null;
    const lng = longitude !== undefined && longitude !== '' ? Number(longitude) : null;
    const distanceMeters = calculateDistanceMeters(lat, lng, project.latitude, project.longitude);
    const now = new Date().toISOString();

    const mode =
      confidentiality_mode ||
      (citizen_name?.trim() ? 'standard' : 'anonymous');

    let storedCitizenName = citizen_name?.trim() || 'Anonymous Citizen';
    let storedPhone = citizen_phone?.trim() || null;
    if (mode === 'anonymous') {
      storedCitizenName = 'Anonymous Citizen';
      storedPhone = null;
    } else if (mode === 'restricted' && !citizen_name?.trim()) {
      storedCitizenName = 'Confidential Reporter';
    }

    const aiClassification = classifyComplaintText(description, issue_type);
    const evidenceValidation = req.file
      ? `Validated ${req.file.mimetype} (${Math.max(1, Math.round(req.file.size / 1024))} KB)`
      : null;

    const complaint = {
      id: crypto.randomUUID(),
      complaint_code: `CMP-${Math.floor(1000 + Math.random() * 9000)}`,
      project_id,
      citizen_name: storedCitizenName,
      citizen_phone: storedPhone,
      issue_type,
      description: String(description).trim(),
      photo_url: photoUrl,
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
      complaint_code: complaint.complaint_code,
      project_code: project.project_code,
      issue_type,
      distance_from_site_meters: distanceMeters,
      incident_date: incident_date || now.slice(0, 10),
      contact_preference: contact_preference || (storedPhone ? 'Phone Update' : 'Portal Only'),
      confidentiality_mode: mode,
      ai_classification: aiClassification,
      evidence_validation: evidenceValidation,
    };

    let savedRecord = complaint;
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('complaints').insert(complaint).select().single();
      if (error) throw new Error(error.message);
      savedRecord = data;
    } else {
      const db = readDemoDb();
      db.complaints.unshift(complaint);
      writeDemoDb(db);
    }

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: savedRecord.id,
      action: 'COMPLAINT_SUBMITTED',
      actor: storedCitizenName,
      details: auditDetails,
    });

    const projectMap = Object.fromEntries(projects.map((p) => [p.id, p]));
    const relatedComplaints = findRelatedComplaints(
      { ...savedRecord, aiCategory: aiClassification.aiCategory },
      enrichComplaintsList(complaints, projects, auditLogs, { isPublicView: true }),
      projectMap
    );
    const sla = evaluateComplaintSlaAndNextStep(savedRecord);

    const responseComplaint = {
      ...savedRecord,
      project_title: project.title,
      project_code: project.project_code,
      project_ward: project.ward,
      project_category: project.category,
      aiClassification,
      relatedComplaints,
      incident_date: auditDetails.incident_date,
      contact_preference: auditDetails.contact_preference,
      confidentiality_mode: mode,
      evidence_validation: evidenceValidation,
      ...sla,
    };

    res.status(201).json({
      complaint: responseComplaint,
      acknowledgement: {
        trackingCode: savedRecord.complaint_code,
        submittedAt: savedRecord.created_at,
        nextStep: sla.nextStep,
        confidentialityMode: mode,
        aiClassification,
        relatedComplaints,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id (Govt assigns inspector / updates status / resolves)
router.patch('/:id', createUploadMiddleware('resolution_photo'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const resolutionPhotoUrl = req.file
      ? await uploadEvidencePhoto(req.file, baseUrl)
      : req.body.resolution_photo_url;

    const updates = { updated_at: new Date().toISOString() };
    if (req.body.status !== undefined) updates.status = req.body.status;
    if (req.body.assigned_inspector !== undefined) {
      updates.assigned_inspector = req.body.assigned_inspector;
    }
    if (req.body.resolution_note !== undefined) updates.resolution_note = req.body.resolution_note;
    if (resolutionPhotoUrl !== undefined) updates.resolution_photo_url = resolutionPhotoUrl;

    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('complaints')
        .update(updates)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return res.status(404).json({ error: 'Complaint not found' });

      await recordAuditLog({
        entity_type: 'complaint',
        entity_id: id,
        action: 'COMPLAINT_UPDATED',
        actor: req.body.actor || 'Govt Nodal Officer',
        details: { complaint_code: data.complaint_code, ...updates },
      });
      return res.json({ complaint: data });
    }

    const db = readDemoDb();
    const idx = db.complaints.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Complaint not found' });
    db.complaints[idx] = { ...db.complaints[idx], ...updates };
    writeDemoDb(db);

    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: id,
      action: 'COMPLAINT_UPDATED',
      actor: req.body.actor || 'Govt Nodal Officer',
      details: { complaint_code: db.complaints[idx].complaint_code, ...updates },
    });
    res.json({ complaint: db.complaints[idx] });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/upvote (Citizen confirms issue)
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
