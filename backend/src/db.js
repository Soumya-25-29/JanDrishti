const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { sha256Buffer, sha256Hex } = require('./security');

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);
const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

function createAuthClient() {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const DEMO_DB_PATH = path.join(__dirname, '..', 'data', 'demo-db.json');
const LOCAL_UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

function createInitialDemoData() {
  return {
    users: [],
    settings: {
      slaClockOffsetDays: 0,
      amountThreshold: 5000,
    },
    outbox: [],
    projects: [
      {
        id: '11111111-1111-4111-8111-111111111101',
        project_code: 'JD-2026-001',
        title: 'Ward 12 Main Road Resurfacing & Footpath (Demo)',
        description:
          'Synthetic demo project: Asphalt resurfacing of 2.4 km arterial road with footpaths and street lighting.',
        category: 'Roads',
        ward: 'Ward 12 - Station Road',
        city: 'Bhubaneswar',
        latitude: 20.2669,
        longitude: 85.8436,
        approved_budget: 4500000,
        spent_amount: 3950000,
        progress_percent: 35,
        status: 'Flagged',
        contractor_name: 'Kalinga Demo Infra Ltd',
        officer_name: 'Demo Engineer R. M.',
        officer_department: 'Public Works & Roads',
        start_date: '2025-11-01',
        expected_end_date: '2026-04-30',
        created_at: '2025-11-01T08:00:00.000Z',
        updated_at: '2026-02-05T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111102',
        project_code: 'JD-2026-002',
        title: 'Govt High School Smart Classroom & Science Block (Demo)',
        description:
          'Synthetic demo project: Construction of 4 smart classrooms, science lab, and accessible washrooms.',
        category: 'Schools',
        ward: 'Ward 05 - Saheed Nagar',
        city: 'Bhubaneswar',
        latitude: 20.2906,
        longitude: 85.8456,
        approved_budget: 3200000,
        spent_amount: 1850000,
        progress_percent: 62,
        status: 'Ongoing',
        contractor_name: 'Utkal Demo Builders',
        officer_name: 'Demo Officer A. P.',
        officer_department: 'Education',
        start_date: '2026-01-15',
        expected_end_date: '2026-09-30',
        created_at: '2026-01-15T08:00:00.000Z',
        updated_at: '2026-05-29T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111103',
        project_code: 'JD-2026-003',
        title: 'Primary Health Centre Maternity & ICU Wing (Demo)',
        description:
          'Synthetic demo project: Upgradation of PHC with 10-bed maternity ward and backup power.',
        category: 'Hospitals',
        ward: 'Ward 18 - Khandagiri',
        city: 'Bhubaneswar',
        latitude: 20.2569,
        longitude: 85.7792,
        approved_budget: 6800000,
        spent_amount: 4900000,
        progress_percent: 74,
        status: 'Ongoing',
        contractor_name: 'MedTech Demo Infra',
        officer_name: 'Demo Medical Officer S. N.',
        officer_department: 'Health',
        start_date: '2025-10-10',
        expected_end_date: '2026-08-20',
        created_at: '2025-10-10T08:00:00.000Z',
        updated_at: '2026-06-01T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111104',
        project_code: 'JD-2026-004',
        title: '24x7 Piped Drinking Water Overhead Tank (Demo)',
        description:
          'Synthetic demo project: 1.5 Lakh Liter overhead tank and household tap connections.',
        category: 'Drinking Water',
        ward: 'Ward 08 - Rasulgarh',
        city: 'Bhubaneswar',
        latitude: 20.2892,
        longitude: 85.8648,
        approved_budget: 2800000,
        spent_amount: 2650000,
        progress_percent: 48,
        status: 'Delayed',
        contractor_name: 'Hydro Demo Projects',
        officer_name: 'Demo Engineer P. B.',
        officer_department: 'Water & Sanitation',
        start_date: '2025-09-01',
        expected_end_date: '2026-03-15',
        created_at: '2025-09-01T08:00:00.000Z',
        updated_at: '2026-03-20T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111105',
        project_code: 'JD-2026-005',
        title: 'Stormwater Box Drain & Culvert Upgrade (Demo)',
        description:
          'Synthetic demo project: Covered RCC stormwater drainage line near market chowk.',
        category: 'Drainage',
        ward: 'Ward 14 - Bapuji Nagar',
        city: 'Bhubaneswar',
        latitude: 20.2584,
        longitude: 85.8391,
        approved_budget: 2200000,
        spent_amount: 2150000,
        progress_percent: 100,
        status: 'Completed',
        contractor_name: 'Mahanadi Demo Contractors',
        officer_name: 'Demo Engineer S. D.',
        officer_department: 'Municipal & Urban Services',
        start_date: '2025-08-01',
        expected_end_date: '2026-01-31',
        created_at: '2025-08-01T08:00:00.000Z',
        updated_at: '2026-01-31T10:00:00.000Z',
      },
    ],
    milestones: [
      {
        id: '22222222-2222-4222-8222-222222222201',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Old surface milling & base leveling',
        status: 'Completed',
        due_date: '2025-12-15',
        completed_at: '2025-12-14T10:00:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222202',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Bitumen laying (2.4 km)',
        status: 'In Progress',
        due_date: '2026-02-28',
        completed_at: null,
      },
    ],
    expenses: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Bitumen & Aggregate Batch #1',
        vendor: 'Kalinga Demo Infra Ltd',
        amount: 2100000,
        bill_reference: 'INV-DEMO-8821',
        logged_by: 'Demo Engineer R. M.',
        expense_date: '2025-12-18',
        created_at: '2025-12-18T10:00:00Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Advance Billing for Footpath Material',
        vendor: 'Kalinga Demo Infra Ltd',
        amount: 1850000,
        bill_reference: 'INV-DEMO-9044',
        logged_by: 'Demo Engineer R. M.',
        expense_date: '2026-02-05',
        created_at: '2026-02-05T10:00:00Z',
      },
    ],
    complaints: [
      {
        id: '44444444-4444-4444-8444-444444444401',
        complaint_code: 'JD-2026-CMP101',
        project_id: '11111111-1111-4111-8111-111111111101',
        citizen_name: 'Fictional Reporter 01',
        citizen_phone: '+91-9000000101',
        issue_type: 'Poor Quality',
        description:
          'Demo grievance: Newly laid asphalt near Station Square road is crumbling quickly and gravel is coming loose.',
        photo_url:
          'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
        latitude: 20.2671,
        longitude: 85.8439,
        distance_from_site_meters: 38,
        upvotes: 27,
        status: 'Under Review',
        assigned_inspector: 'Demo Inspector A. T.',
        resolution_note: null,
        resolution_photo_url: null,
        created_at: '2026-11-28T09:15:00Z',
        updated_at: '2026-11-29T11:30:00Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        complaint_code: 'JD-2026-CMP102',
        project_id: '11111111-1111-4111-8111-111111111101',
        citizen_name: 'Anonymous Citizen',
        citizen_phone: null,
        issue_type: 'Overbilling / Fraud',
        description:
          'Demo grievance: Portal records show 88% budget spent with inflated billing while footpath work has not begun.',
        photo_url: null,
        latitude: 20.2665,
        longitude: 85.8432,
        distance_from_site_meters: 62,
        upvotes: 41,
        status: 'Submitted',
        assigned_inspector: null,
        resolution_note: null,
        resolution_photo_url: null,
        created_at: '2026-12-01T14:20:00Z',
        updated_at: '2026-12-01T14:20:00Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444403',
        complaint_code: 'JD-2026-CMP103',
        project_id: '11111111-1111-4111-8111-111111111104',
        citizen_name: 'Fictional Reporter 03',
        citizen_phone: '+91-9000000103',
        issue_type: 'Incomplete Work',
        description:
          'Demo grievance: Pipeline trench near Rasulgarh left stalled for 3 weeks with no workers seen on site.',
        photo_url:
          'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80',
        latitude: 20.2895,
        longitude: 85.8651,
        distance_from_site_meters: 45,
        upvotes: 19,
        status: 'Inspector Assigned',
        assigned_inspector: 'Demo Supervisor M. P.',
        resolution_note: 'Site verification scheduled.',
        resolution_photo_url: null,
        created_at: '2026-12-04T16:40:00Z',
        updated_at: '2026-12-05T10:00:00Z',
      },
    ],
    audit_logs: [
      {
        id: '55555555-5555-4555-8555-555555555501',
        entity_type: 'complaint',
        entity_id: '44444444-4444-4444-8444-444444444401',
        action: 'ASSIGNED_INSPECTOR',
        actor: 'Demo Admin',
        details: { complaint_code: 'JD-2026-CMP101', inspector: 'Demo Inspector A. T.' },
        created_at: '2026-11-29T11:30:00Z',
      },
      {
        id: '55555555-5555-4555-8555-555555555502',
        entity_type: 'expense',
        entity_id: '33333333-3333-4333-8333-333333333302',
        action: 'EXPENSE_LOGGED',
        actor: 'Demo Engineer R. M.',
        details: { project_code: 'JD-2026-001', amount: 1850000 },
        created_at: '2026-02-05T10:00:00Z',
      },
    ],
  };
}

function readDemoDb() {
  const dir = path.dirname(DEMO_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DEMO_DB_PATH)) {
    const initial = createInitialDemoData();
    fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(DEMO_DB_PATH, 'utf8'));
  if (!Array.isArray(parsed.users)) parsed.users = [];
  if (!parsed.settings) parsed.settings = { slaClockOffsetDays: 0, amountThreshold: 5000 };
  if (!Array.isArray(parsed.outbox)) parsed.outbox = [];
  return parsed;
}

function writeDemoDb(data) {
  const dir = path.dirname(DEMO_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * Stores an already-verified file with a random UUID filename (never preserving client filename).
 * Returns metadata including SHA-256 hash for integrity verification.
 */
async function uploadEvidencePhoto(file, baseUrl, safeExtOverride = null) {
  if (!file) return null;
  const safeExt = safeExtOverride || (file.mimetype === 'application/pdf' ? '.pdf' : file.mimetype === 'image/png' ? '.png' : '.jpg');
  const filename = `${crypto.randomUUID()}${safeExt}`;
  const sha256 = sha256Buffer(file.buffer);

  if (isSupabaseConfigured) {
    const { error } = await supabase.storage
      .from('evidence-photos')
      .upload(filename, file.buffer, {
        contentType: file.mimetype || 'image/jpeg',
        upsert: false,
      });
    if (error) throw new Error(`Supabase evidence upload failed: ${error.message}`);
    const { data } = supabase.storage.from('evidence-photos').getPublicUrl(filename);
    return {
      url: data.publicUrl,
      storagePath: filename,
      sha256,
      mime: file.mimetype,
      size: file.size,
    };
  }

  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOCAL_UPLOADS_DIR, filename), file.buffer);
  return {
    url: `${baseUrl}/uploads/${filename}`,
    storagePath: filename,
    sha256,
    mime: file.mimetype,
    size: file.size,
  };
}

async function computeEvidenceSha256(evidenceUrlOrPath) {
  if (!evidenceUrlOrPath) return null;

  // Try local uploads directory first
  const localFile = evidenceUrlOrPath.split('/uploads/')[1];
  if (localFile && !isSupabaseConfigured) {
    const full = path.join(LOCAL_UPLOADS_DIR, path.basename(localFile));
    if (fs.existsSync(full)) {
      return sha256Buffer(fs.readFileSync(full));
    }
  }

  // Try Supabase storage download by path
  const bucketMarker = '/evidence-photos/';
  if (isSupabaseConfigured && evidenceUrlOrPath.includes(bucketMarker)) {
    const storageKey = evidenceUrlOrPath.split(bucketMarker)[1].split('?')[0];
    const { data, error } = await supabase.storage.from('evidence-photos').download(storageKey);
    if (!error && data) {
      const arrayBuf = await data.arrayBuffer();
      return sha256Buffer(Buffer.from(arrayBuf));
    }
  }

  // Fallback HTTP fetch for seeded external demo evidence
  if (/^https?:\/\//i.test(evidenceUrlOrPath)) {
    const res = await fetch(evidenceUrlOrPath);
    if (!res.ok) throw new Error(`Unable to fetch evidence (${res.status})`);
    const arrayBuf = await res.arrayBuffer();
    return sha256Buffer(Buffer.from(arrayBuf));
  }

  return null;
}

function canonicalChainHash(entry, prevHash) {
  const detailsCopy = { ...(entry.details || {}) };
  delete detailsCopy._chain;
  const payload = JSON.stringify({
    id: entry.id,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id,
    action: entry.action,
    actor: entry.actor,
    created_at: entry.created_at,
    details: detailsCopy,
  });
  return sha256Hex(`${payload}|${prevHash}`);
}

/**
 * Writes an audit entry linked into a SHA-256 hash chain (`details._chain`).
 * Keeps entity_type compatible with live Supabase schema check constraints.
 */
async function recordAuditLog({ entity_type, entity_id, action, actor, actor_role = 'system', details = {} }) {
  const safeEntityType = ['project', 'expense', 'complaint', 'milestone'].includes(entity_type)
    ? entity_type
    : 'project';

  let prevHash = 'GENESIS_JANDRISHTI_2026';

  if (isSupabaseConfigured) {
    const { data: latestLogs } = await supabase
      .from('audit_logs')
      .select('details')
      .order('created_at', { ascending: false })
      .limit(10);
    const lastChained = (latestLogs || []).find((l) => l.details?._chain?.entry_hash);
    if (lastChained) prevHash = lastChained.details._chain.entry_hash;
  } else {
    const db = readDemoDb();
    const lastChained = (db.audit_logs || []).find((l) => l.details?._chain?.entry_hash);
    if (lastChained) prevHash = lastChained.details._chain.entry_hash;
  }

  const baseEntry = {
    id: crypto.randomUUID(),
    entity_type: safeEntityType,
    entity_id: entity_id || crypto.randomUUID(),
    action,
    actor: actor || 'System',
    details: { ...details, actor_role },
    created_at: new Date().toISOString(),
  };

  const entryHash = canonicalChainHash(baseEntry, prevHash);
  baseEntry.details._chain = {
    prev_hash: prevHash,
    entry_hash: entryHash,
    algorithm: 'SHA-256',
  };

  if (isSupabaseConfigured) {
    const { error } = await supabase.from('audit_logs').insert(baseEntry);
    if (error) {
      console.error('[AuditLog Insert Error]:', error.message);
    }
    return baseEntry;
  }

  const db = readDemoDb();
  db.audit_logs.unshift(baseEntry);
  writeDemoDb(db);
  return baseEntry;
}

function verifyAuditChain(auditLogs = []) {
  const ordered = [...auditLogs].sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
  let expectedPrev = 'GENESIS_JANDRISHTI_2026';
  let hashedLogsChecked = 0;
  let legacyCount = 0;

  for (const log of ordered) {
    const chain = log.details?._chain;
    if (!chain || !chain.entry_hash) {
      legacyCount += 1;
      continue;
    }

    const recomputed = canonicalChainHash(log, chain.prev_hash);
    if (recomputed !== chain.entry_hash || (hashedLogsChecked > 0 && chain.prev_hash !== expectedPrev)) {
      return {
        verified: false,
        totalLogs: ordered.length,
        hashedLogsChecked,
        legacyCount,
        firstBrokenEntryId: log.id,
        firstBrokenAction: log.action,
        checkedAt: new Date().toISOString(),
      };
    }

    expectedPrev = chain.entry_hash;
    hashedLogsChecked += 1;
  }

  return {
    verified: true,
    totalLogs: ordered.length,
    hashedLogsChecked,
    legacyCount,
    firstBrokenEntryId: null,
    checkedAt: new Date().toISOString(),
  };
}

async function getPlatformSettings() {
  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from('audit_logs')
      .select('details')
      .eq('action', 'SETTINGS_UPDATED')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      slaClockOffsetDays: Number(data?.details?.slaClockOffsetDays || 0),
      amountThreshold: Number(data?.details?.amountThreshold || 5000),
    };
  }
  const db = readDemoDb();
  return db.settings || { slaClockOffsetDays: 0, amountThreshold: 5000 };
}

module.exports = {
  isSupabaseConfigured,
  supabase,
  createAuthClient,
  readDemoDb,
  writeDemoDb,
  uploadEvidencePhoto,
  computeEvidenceSha256,
  recordAuditLog,
  verifyAuditChain,
  getPlatformSettings,
  LOCAL_UPLOADS_DIR,
};
