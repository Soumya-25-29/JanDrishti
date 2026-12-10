const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);
const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
  : null;

const DEMO_DB_PATH = path.join(__dirname, '..', 'data', 'demo-db.json');
const LOCAL_UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

function createInitialDemoData() {
  return {
    projects: [
      {
        id: '11111111-1111-4111-8111-111111111101',
        project_code: 'JD-2026-001',
        title: 'Ward 12 Main Road Resurfacing & Footpath',
        description:
          'Asphalt resurfacing of 2.4 km arterial road with tactile footpaths and LED street lighting.',
        category: 'Roads',
        ward: 'Ward 12 - Station Road',
        city: 'Bhubaneswar',
        latitude: 20.2669,
        longitude: 85.8436,
        approved_budget: 4500000,
        spent_amount: 3950000,
        progress_percent: 35,
        status: 'Flagged',
        contractor_name: 'Kalinga Infra Builders Pvt Ltd',
        officer_name: 'Er. Rajesh Mohanty',
        officer_department: 'Public Works Department (PWD)',
        start_date: '2025-11-01',
        expected_end_date: '2026-04-30',
        created_at: '2025-11-01T08:00:00.000Z',
        updated_at: '2026-02-05T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111102',
        project_code: 'JD-2026-002',
        title: 'Govt High School Smart Classroom & Science Block',
        description:
          'Construction of 4 smart classrooms, physics/chemistry lab, and accessible washrooms.',
        category: 'Schools',
        ward: 'Ward 05 - Saheed Nagar',
        city: 'Bhubaneswar',
        latitude: 20.2906,
        longitude: 85.8456,
        approved_budget: 3200000,
        spent_amount: 1850000,
        progress_percent: 62,
        status: 'Ongoing',
        contractor_name: 'Utkal Civil Works',
        officer_name: 'Smt. Ananya Panda',
        officer_department: 'School & Mass Education Dept',
        start_date: '2026-01-15',
        expected_end_date: '2026-09-30',
        created_at: '2026-01-15T08:00:00.000Z',
        updated_at: '2026-05-29T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111103',
        project_code: 'JD-2026-003',
        title: 'Primary Health Centre Maternity & ICU Wing',
        description:
          'Upgradation of PHC with 10-bed maternity ward, backup generator, and oxygen pipeline.',
        category: 'Hospitals',
        ward: 'Ward 18 - Khandagiri',
        city: 'Bhubaneswar',
        latitude: 20.2569,
        longitude: 85.7792,
        approved_budget: 6800000,
        spent_amount: 4900000,
        progress_percent: 74,
        status: 'Ongoing',
        contractor_name: 'Odisha MedTech Infra',
        officer_name: 'Dr. Subrat Nayak',
        officer_department: 'Health & Family Welfare Dept',
        start_date: '2025-10-10',
        expected_end_date: '2026-08-20',
        created_at: '2025-10-10T08:00:00.000Z',
        updated_at: '2026-06-01T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111104',
        project_code: 'JD-2026-004',
        title: '24x7 Piped Drinking Water Overhead Tank',
        description:
          '1.5 Lakh Liter overhead tank and household tap connections for 650 families.',
        category: 'Drinking Water',
        ward: 'Ward 08 - Rasulgarh',
        city: 'Bhubaneswar',
        latitude: 20.2892,
        longitude: 85.8648,
        approved_budget: 2800000,
        spent_amount: 2650000,
        progress_percent: 48,
        status: 'Delayed',
        contractor_name: 'Eastern Hydro Projects',
        officer_name: 'Er. Pradeep Behera',
        officer_department: 'PHEO Water Supply',
        start_date: '2025-09-01',
        expected_end_date: '2026-03-15',
        created_at: '2025-09-01T08:00:00.000Z',
        updated_at: '2026-03-20T10:00:00.000Z',
      },
      {
        id: '11111111-1111-4111-8111-111111111105',
        project_code: 'JD-2026-005',
        title: 'Stormwater Box Drain & Culvert Upgrade',
        description:
          'Covered RCC stormwater drainage line to prevent monsoon waterlogging near market chowk.',
        category: 'Drainage',
        ward: 'Ward 14 - Bapuji Nagar',
        city: 'Bhubaneswar',
        latitude: 20.2584,
        longitude: 85.8391,
        approved_budget: 2200000,
        spent_amount: 2150000,
        progress_percent: 100,
        status: 'Completed',
        contractor_name: 'Mahanadi Contractors',
        officer_name: 'Er. Sneha Dash',
        officer_department: 'Municipal Drainage Division',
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
      {
        id: '22222222-2222-4222-8222-222222222203',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Footpath & street lighting',
        status: 'Pending',
        due_date: '2026-04-30',
        completed_at: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222204',
        project_id: '11111111-1111-4111-8111-111111111102',
        title: 'Foundation & pillar structure',
        status: 'Completed',
        due_date: '2026-03-20',
        completed_at: '2026-03-18T12:00:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222205',
        project_id: '11111111-1111-4111-8111-111111111102',
        title: 'Roof slab & electrical wiring',
        status: 'Completed',
        due_date: '2026-06-15',
        completed_at: '2026-06-12T15:30:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222206',
        project_id: '11111111-1111-4111-8111-111111111102',
        title: 'Lab equipment & smart boards',
        status: 'In Progress',
        due_date: '2026-09-30',
        completed_at: null,
      },
    ],
    expenses: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Bitumen & Aggregate Batch #1',
        vendor: 'Kalinga Infra Builders Pvt Ltd',
        amount: 2100000,
        bill_reference: 'INV-PWD-8821',
        logged_by: 'Er. Rajesh Mohanty',
        expense_date: '2025-12-18',
        created_at: '2025-12-18T10:00:00Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        project_id: '11111111-1111-4111-8111-111111111101',
        title: 'Advance Billing for Footpath Material',
        vendor: 'Kalinga Infra Builders Pvt Ltd',
        amount: 1850000,
        bill_reference: 'INV-PWD-9044',
        logged_by: 'Er. Rajesh Mohanty',
        expense_date: '2026-02-05',
        created_at: '2026-02-05T10:00:00Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333303',
        project_id: '11111111-1111-4111-8111-111111111102',
        title: 'Steel & Cement Procurement',
        vendor: 'Utkal Civil Works',
        amount: 1100000,
        bill_reference: 'INV-EDU-3310',
        logged_by: 'Smt. Ananya Panda',
        expense_date: '2026-02-20',
        created_at: '2026-02-20T10:00:00Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333304',
        project_id: '11111111-1111-4111-8111-111111111104',
        title: 'HDPE Pipes & Overhead Tank Steel',
        vendor: 'Eastern Hydro Projects',
        amount: 2650000,
        bill_reference: 'INV-PHEO-441',
        logged_by: 'Er. Pradeep Behera',
        expense_date: '2026-01-19',
        created_at: '2026-01-19T10:00:00Z',
      },
    ],
    complaints: [
      {
        id: '44444444-4444-4444-8444-444444444401',
        complaint_code: 'CMP-1001',
        project_id: '11111111-1111-4111-8111-111111111101',
        citizen_name: 'Ramesh Swain',
        citizen_phone: '+91-9876543210',
        issue_type: 'Poor Quality',
        description:
          'Newly laid asphalt near Station Square is already crumbling within 10 days; gravel is coming loose and no roller compaction was done properly.',
        photo_url:
          'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
        latitude: 20.2671,
        longitude: 85.8439,
        distance_from_site_meters: 38,
        upvotes: 27,
        status: 'Under Review',
        assigned_inspector: 'Inspector A. Tripathy',
        resolution_note: null,
        resolution_photo_url: null,
        created_at: '2026-02-12T09:15:00Z',
        updated_at: '2026-02-13T11:30:00Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        complaint_code: 'CMP-1002',
        project_id: '11111111-1111-4111-8111-111111111101',
        citizen_name: 'Priya Sahu',
        citizen_phone: null,
        issue_type: 'Overbilling / Fraud',
        description:
          '88% of budget shows as spent on the portal, but almost 1.5 km of the road and the entire footpath have zero work started.',
        photo_url: null,
        latitude: 20.2665,
        longitude: 85.8432,
        distance_from_site_meters: 62,
        upvotes: 41,
        status: 'Submitted',
        assigned_inspector: null,
        resolution_note: null,
        resolution_photo_url: null,
        created_at: '2026-02-15T14:20:00Z',
        updated_at: '2026-02-15T14:20:00Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444403',
        complaint_code: 'CMP-1003',
        project_id: '11111111-1111-4111-8111-111111111104',
        citizen_name: 'Bikash Jena',
        citizen_phone: '+91-9123456789',
        issue_type: 'Incomplete Work',
        description:
          'Road was dug up for water pipeline 2 months ago and left open. No workers seen on site since February.',
        photo_url:
          'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80',
        latitude: 20.2895,
        longitude: 85.8651,
        distance_from_site_meters: 45,
        upvotes: 19,
        status: 'Inspector Assigned',
        assigned_inspector: 'Er. M. Patra',
        resolution_note: 'Site inspection scheduled for Tuesday morning.',
        resolution_photo_url: null,
        created_at: '2026-02-18T16:40:00Z',
        updated_at: '2026-02-19T10:00:00Z',
      },
    ],
    audit_logs: [
      {
        id: '55555555-5555-4555-8555-555555555501',
        entity_type: 'complaint',
        entity_id: '44444444-4444-4444-8444-444444444401',
        action: 'ASSIGNED_INSPECTOR',
        actor: 'Govt Nodal Officer',
        details: { complaint_code: 'CMP-1001', inspector: 'Inspector A. Tripathy' },
        created_at: '2026-02-13T11:30:00Z',
      },
      {
        id: '55555555-5555-4555-8555-555555555502',
        entity_type: 'expense',
        entity_id: '33333333-3333-4333-8333-333333333302',
        action: 'EXPENSE_LOGGED',
        actor: 'Er. Rajesh Mohanty',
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
  return JSON.parse(fs.readFileSync(DEMO_DB_PATH, 'utf8'));
}

function writeDemoDb(data) {
  const dir = path.dirname(DEMO_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

async function uploadEvidencePhoto(file, baseUrl) {
  if (!file) return null;
  const ext = path.extname(file.originalname || '') || '.jpg';
  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;

  if (isSupabaseConfigured) {
    const { error } = await supabase.storage
      .from('evidence-photos')
      .upload(filename, file.buffer, {
        contentType: file.mimetype || 'image/jpeg',
        upsert: false,
      });
    if (error) throw new Error(`Supabase photo upload failed: ${error.message}`);
    const { data } = supabase.storage.from('evidence-photos').getPublicUrl(filename);
    return data.publicUrl;
  }

  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOCAL_UPLOADS_DIR, filename), file.buffer);
  return `${baseUrl}/uploads/${filename}`;
}

async function recordAuditLog({ entity_type, entity_id, action, actor, details = {} }) {
  const entry = {
    id: crypto.randomUUID(),
    entity_type,
    entity_id,
    action,
    actor: actor || 'System',
    details,
    created_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured) {
    await supabase.from('audit_logs').insert(entry);
    return entry;
  }

  const db = readDemoDb();
  db.audit_logs.unshift(entry);
  writeDemoDb(db);
  return entry;
}

module.exports = {
  isSupabaseConfigured,
  supabase,
  readDemoDb,
  writeDemoDb,
  uploadEvidencePhoto,
  recordAuditLog,
  LOCAL_UPLOADS_DIR,
};
