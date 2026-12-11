export const DEMO_BANNER_TEXT =
  'Demo prototype: use fictional data only. Do not enter real names, phone numbers or allegations.';

export const DUE_PROCESS_STAFF_BANNER =
  'A complaint or an AI suggestion is not proof of wrongdoing. Any decision requires review of evidence and due process.';

export const DUE_PROCESS_CITIZEN_NOTICE =
  'Your complaint will be reviewed. A complaint is not a finding of wrongdoing.';

export const SERVICE_CATEGORIES = [
  'Public Works & Roads',
  'Land & Revenue',
  'Police & Law Enforcement',
  'Municipal & Urban Services',
  'Electricity',
  'Water & Sanitation',
  'Transport & RTO',
  'Education',
  'Health',
  'Ration & Welfare Schemes',
  'Other',
] as const;

export const PS02_AI_CATEGORIES = [
  'Bribery Allegation',
  'Service Delay',
  'Suspected Financial Irregularity',
  'Misuse of Authority',
  'Needs Human Review',
] as const;

export const COMPLAINT_STATUSES = [
  'Acknowledged',
  'Under Review',
  'Assigned',
  'Response Requested',
  'Action in Progress',
  'Resolved',
  'Closed',
] as const;

export const NEUTRAL_OUTCOMES = [
  'Substantiated',
  'Partially substantiated',
  'Not substantiated',
  'Insufficient evidence',
  'Referred to competent authority',
] as const;

export const USER_ROLES = [
  { value: 'citizen', label: 'Citizen Reporter', requiresDepartment: false },
  { value: 'officer', label: 'Officer (Level 1 Review)', requiresDepartment: true },
  { value: 'supervisor', label: 'Supervisor (Level 2 Escalation)', requiresDepartment: true },
  { value: 'admin', label: 'Admin (Nodal Oversight)', requiresDepartment: true },
  { value: 'auditor', label: 'Auditor (Read-Only Chain & Forensics)', requiresDepartment: true },
] as const;

export const STATUS_BADGE_MAP: Record<string, string> = {
  Planned: 'bg-slate-100 text-slate-700',
  Ongoing: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  Delayed: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  Flagged: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  Completed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  Submitted: 'bg-slate-100 text-slate-700',
  Acknowledged: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  'Under Review': 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  Assigned: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  'Response Requested': 'bg-purple-50 text-purple-700 ring-1 ring-purple-200',
  'Action in Progress': 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200',
  Resolved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  Closed: 'bg-slate-200 text-slate-700',
};
