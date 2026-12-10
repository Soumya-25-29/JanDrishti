-- JanDrishti Realistic Seed Data for Hackathon Demo
-- Run AFTER schema.sql in Supabase Dashboard -> SQL Editor

insert into public.projects (
  id, project_code, title, description, category, ward, city,
  latitude, longitude, approved_budget, spent_amount, progress_percent,
  status, contractor_name, officer_name, officer_department, start_date, expected_end_date
) values
(
  '11111111-1111-4111-8111-111111111101',
  'JD-2026-001',
  'Ward 12 Main Road Resurfacing & Footpath',
  'Asphalt resurfacing of 2.4 km arterial road with tactile footpaths and LED street lighting.',
  'Roads', 'Ward 12 - Station Road', 'Bhubaneswar',
  20.2669, 85.8436, 4500000, 3950000, 35,
  'Flagged', 'Kalinga Infra Builders Pvt Ltd', 'Er. Rajesh Mohanty', 'Public Works Department (PWD)',
  '2025-11-01', '2026-04-30'
),
(
  '11111111-1111-4111-8111-111111111102',
  'JD-2026-002',
  'Govt High School Smart Classroom & Science Block',
  'Construction of 4 smart classrooms, physics/chemistry lab, and accessible washrooms.',
  'Schools', 'Ward 05 - Saheed Nagar', 'Bhubaneswar',
  20.2906, 85.8456, 3200000, 1850000, 62,
  'Ongoing', 'Utkal Civil Works', 'Smt. Ananya Panda', 'School & Mass Education Dept',
  '2026-01-15', '2026-09-30'
),
(
  '11111111-1111-4111-8111-111111111103',
  'JD-2026-003',
  'Primary Health Centre Maternity & ICU Wing',
  'Upgradation of PHC with 10-bed maternity ward, backup generator, and oxygen pipeline.',
  'Hospitals', 'Ward 18 - Khandagiri', 'Bhubaneswar',
  20.2569, 85.7792, 6800000, 4900000, 74,
  'Ongoing', 'Odisha MedTech Infra', 'Dr. Subrat Nayak', 'Health & Family Welfare Dept',
  '2025-10-10', '2026-08-20'
),
(
  '11111111-1111-4111-8111-111111111104',
  'JD-2026-004',
  '24x7 Piped Drinking Water Overhead Tank',
  '1.5 Lakh Liter overhead tank and household tap connections for 650 families.',
  'Drinking Water', 'Ward 08 - Rasulgarh', 'Bhubaneswar',
  20.2892, 85.8648, 2800000, 2650000, 48,
  'Delayed', 'Eastern Hydro Projects', 'Er. Pradeep Behera', 'PHEO Water Supply',
  '2025-09-01', '2026-03-15'
),
(
  '11111111-1111-4111-8111-111111111105',
  'JD-2026-005',
  'Stormwater Box Drain & Culvert Upgrade',
  'Covered RCC stormwater drainage line to prevent monsoon waterlogging near market chowk.',
  'Drainage', 'Ward 14 - Bapuji Nagar', 'Bhubaneswar',
  20.2584, 85.8391, 2200000, 2150000, 100,
  'Completed', 'Mahanadi Contractors', 'Er. Sneha Dash', 'Municipal Drainage Division',
  '2025-08-01', '2026-01-31'
)
on conflict (project_code) do nothing;

-- Milestones
insert into public.milestones (project_id, title, status, due_date, completed_at) values
('11111111-1111-4111-8111-111111111101', 'Old surface milling & base leveling', 'Completed', '2025-12-15', '2025-12-14T10:00:00Z'),
('11111111-1111-4111-8111-111111111101', 'Bitumen laying (2.4 km)', 'In Progress', '2026-02-28', null),
('11111111-1111-4111-8111-111111111101', 'Footpath & street lighting', 'Pending', '2026-04-30', null),
('11111111-1111-4111-8111-111111111102', 'Foundation & pillar structure', 'Completed', '2026-03-20', '2026-03-18T12:00:00Z'),
('11111111-1111-4111-8111-111111111102', 'Roof slab & electrical wiring', 'Completed', '2026-06-15', '2026-06-12T15:30:00Z'),
('11111111-1111-4111-8111-111111111102', 'Lab equipment & smart boards', 'In Progress', '2026-09-30', null),
('11111111-1111-4111-8111-111111111104', 'Borewell & tank tower erection', 'Completed', '2025-12-20', '2025-12-22T09:00:00Z'),
('11111111-1111-4111-8111-111111111104', 'Pipeline trenching & valves', 'In Progress', '2026-03-15', null);

-- Expenses
insert into public.expenses (project_id, title, vendor, amount, bill_reference, logged_by, expense_date) values
('11111111-1111-4111-8111-111111111101', 'Bitumen & Aggregate Batch #1', 'Kalinga Infra Builders Pvt Ltd', 2100000, 'INV-PWD-8821', 'Er. Rajesh Mohanty', '2025-12-18'),
('11111111-1111-4111-8111-111111111101', 'Advance Billing for Footpath Material', 'Kalinga Infra Builders Pvt Ltd', 1850000, 'INV-PWD-9044', 'Er. Rajesh Mohanty', '2026-02-05'),
('11111111-1111-4111-8111-111111111102', 'Steel & Cement Procurement', 'Utkal Civil Works', 1100000, 'INV-EDU-3310', 'Smt. Ananya Panda', '2026-02-20'),
('11111111-1111-4111-8111-111111111102', 'Roofing & Electrical Conduits', 'Utkal Civil Works', 750000, 'INV-EDU-3592', 'Smt. Ananya Panda', '2026-05-29'),
('11111111-1111-4111-8111-111111111104', 'HDPE Pipes & Overhead Tank Steel', 'Eastern Hydro Projects', 2650000, 'INV-PHEO-441', 'Er. Pradeep Behera', '2026-01-19');

-- Sample Citizen Complaints
insert into public.complaints (
  complaint_code, project_id, citizen_name, citizen_phone, issue_type, description,
  photo_url, latitude, longitude, distance_from_site_meters, upvotes, status, assigned_inspector
) values
(
  'CMP-1001',
  '11111111-1111-4111-8111-111111111101',
  'Ramesh Swain',
  '+91-9876543210',
  'Poor Quality',
  'Newly laid asphalt near Station Square is already crumbling within 10 days; gravel is coming loose and no roller compaction was done properly.',
  'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
  20.2671, 85.8439, 38, 27, 'Under Review', 'Inspector A. Tripathy'
),
(
  'CMP-1002',
  '11111111-1111-4111-8111-111111111101',
  'Priya Sahu',
  null,
  'Overbilling / Fraud',
  '88% of budget shows as spent on the portal, but almost 1.5 km of the road and the entire footpath have zero work started.',
  null,
  20.2665, 85.8432, 62, 41, 'Submitted', null
),
(
  'CMP-1003',
  '11111111-1111-4111-8111-111111111104',
  'Bikash Jena',
  '+91-9123456789',
  'Incomplete Work',
  'Road was dug up for water pipeline 2 months ago and left open. No workers seen on site since February.',
  'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80',
  20.2895, 85.8651, 45, 19, 'Inspector Assigned', 'Er. M. Patra'
)
on conflict (complaint_code) do nothing;
