-- JanDrishti Supabase PostgreSQL Schema
-- Run this in Supabase Dashboard -> SQL Editor

create extension if not exists "pgcrypto";

-- 1. Public Infrastructure Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_code text unique not null,
  title text not null,
  description text not null,
  category text not null check (category in ('Roads', 'Schools', 'Hospitals', 'Drinking Water', 'Drainage')),
  ward text not null,
  city text not null,
  latitude double precision not null,
  longitude double precision not null,
  approved_budget numeric(14,2) not null check (approved_budget > 0),
  spent_amount numeric(14,2) not null default 0 check (spent_amount >= 0),
  progress_percent integer not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  status text not null default 'Planned' check (status in ('Planned', 'Ongoing', 'Delayed', 'Completed', 'Flagged')),
  contractor_name text not null,
  officer_name text not null,
  officer_department text not null,
  start_date date not null,
  expected_end_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Project Milestones
create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  status text not null default 'Pending' check (status in ('Pending', 'In Progress', 'Completed')),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Reported Expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  vendor text not null,
  amount numeric(14,2) not null check (amount > 0),
  bill_reference text,
  logged_by text not null,
  expense_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- 4. Citizen Complaints & Fraud Reports
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_code text unique not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  citizen_name text not null default 'Anonymous Citizen',
  citizen_phone text,
  issue_type text not null check (issue_type in ('Poor Quality', 'Incomplete Work', 'Delayed Work', 'Overbilling / Fraud', 'Ghost Project')),
  description text not null,
  photo_url text,
  latitude double precision,
  longitude double precision,
  distance_from_site_meters integer,
  upvotes integer not null default 1 check (upvotes >= 0),
  status text not null default 'Submitted' check (status in ('Submitted', 'Under Review', 'Inspector Assigned', 'Action Taken', 'Resolved', 'Rejected')),
  assigned_inspector text,
  resolution_note text,
  resolution_photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Immutable Audit Log
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('project', 'expense', 'complaint', 'milestone')),
  entity_id uuid not null,
  action text not null,
  actor text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes for fast queries
create index if not exists idx_projects_category on public.projects(category);
create index if not exists idx_projects_status on public.projects(status);
create index if not exists idx_expenses_project_id on public.expenses(project_id);
create index if not exists idx_milestones_project_id on public.milestones(project_id);
create index if not exists idx_complaints_project_id on public.complaints(project_id);
create index if not exists idx_complaints_status on public.complaints(status);
create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);

-- Public Storage Bucket for Citizen Evidence & Official Resolution Photos
insert into storage.buckets (id, name, public)
values ('evidence-photos', 'evidence-photos', true)
on conflict (id) do nothing;

-- Allow public read access to evidence photos
drop policy if exists "Public read evidence photos" on storage.objects;
create policy "Public read evidence photos"
on storage.objects for select
using (bucket_id = 'evidence-photos');

-- Ensure backend service_role has full access to all JanDrishti tables
grant usage on schema public to anon, authenticated, service_role;
grant all on public.projects, public.milestones, public.expenses, public.complaints, public.audit_logs to service_role;
grant all on all sequences in schema public to service_role;

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'milestones', 'expenses', 'complaints', 'audit_logs']
  loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists "Service role full access" on public.%I;', t);
    execute format('create policy "Service role full access" on public.%I for all to service_role using (true) with check (true);', t);
  end loop;
end $$;

