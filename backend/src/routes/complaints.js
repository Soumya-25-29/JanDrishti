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

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// GET /api/complaints
router.get('/', async (req, res, next) => {
  try {
    const { status, project_id, issue_type } = req.query;
    let complaints = [];
    let projects = [];

    if (isSupabaseConfigured) {
      const [cRes, pRes] = await Promise.all([
        supabase.from('complaints').select('*').order('created_at', { ascending: false }),
        supabase.from('projects').select('id, project_code, title, ward, category'),
      ]);
      if (cRes.error) throw new Error(cRes.error.message);
      if (pRes.error) throw new Error(pRes.error.message);
      complaints = cRes.data || [];
      projects = pRes.data || [];
    } else {
      const db = readDemoDb();
      complaints = [...db.complaints].sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
      projects = db.projects;
    }

    const projectMap = Object.fromEntries(projects.map((p) => [p.id, p]));
    let enriched = complaints.map((c) => ({
      ...c,
      project_title: projectMap[c.project_id]?.title || 'Unknown Project',
      project_code: projectMap[c.project_id]?.project_code || '',
      project_ward: projectMap[c.project_id]?.ward || '',
      project_category: projectMap[c.project_id]?.category || '',
    }));

    if (status && status !== 'All') {
      enriched = enriched.filter((c) => c.status === status);
    }
    if (project_id) {
      enriched = enriched.filter((c) => c.project_id === project_id);
    }
    if (issue_type && issue_type !== 'All') {
      enriched = enriched.filter((c) => c.issue_type === issue_type);
    }

    res.json({ complaints: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints (Citizen submits complaint with optional photo & GPS)
router.post('/', upload.single('photo'), async (req, res, next) => {
  try {
    const { project_id, citizen_name, citizen_phone, issue_type, description, latitude, longitude } =
      req.body;

    if (!project_id || !issue_type || !description) {
      return res
        .status(400)
        .json({ error: 'project_id, issue_type, and description are required' });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const photoUrl = req.file
      ? await uploadEvidencePhoto(req.file, baseUrl)
      : req.body.photo_url || null;

    let project = null;
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('projects')
        .select('id, project_code, latitude, longitude')
        .eq('id', project_id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      project = data;
    } else {
      const db = readDemoDb();
      project = db.projects.find((p) => p.id === project_id);
    }

    if (!project) {
      return res.status(404).json({ error: 'Referenced project not found' });
    }

    const lat = latitude !== undefined && latitude !== '' ? Number(latitude) : null;
    const lng = longitude !== undefined && longitude !== '' ? Number(longitude) : null;
    const distanceMeters = calculateDistanceMeters(lat, lng, project.latitude, project.longitude);
    const now = new Date().toISOString();

    const complaint = {
      id: crypto.randomUUID(),
      complaint_code: `CMP-${Math.floor(1000 + Math.random() * 9000)}`,
      project_id,
      citizen_name: citizen_name?.trim() || 'Anonymous Citizen',
      citizen_phone: citizen_phone?.trim() || null,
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

    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('complaints').insert(complaint).select().single();
      if (error) throw new Error(error.message);
      await recordAuditLog({
        entity_type: 'complaint',
        entity_id: data.id,
        action: 'COMPLAINT_SUBMITTED',
        actor: complaint.citizen_name,
        details: {
          complaint_code: data.complaint_code,
          project_code: project.project_code,
          issue_type,
          distance_from_site_meters: distanceMeters,
        },
      });
      return res.status(201).json({ complaint: data });
    }

    const db = readDemoDb();
    db.complaints.unshift(complaint);
    writeDemoDb(db);
    await recordAuditLog({
      entity_type: 'complaint',
      entity_id: complaint.id,
      action: 'COMPLAINT_SUBMITTED',
      actor: complaint.citizen_name,
      details: {
        complaint_code: complaint.complaint_code,
        project_code: project.project_code,
        issue_type,
        distance_from_site_meters: distanceMeters,
      },
    });
    res.status(201).json({ complaint });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id (Govt assigns inspector / updates status / resolves)
router.patch('/:id', upload.single('resolution_photo'), async (req, res, next) => {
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
