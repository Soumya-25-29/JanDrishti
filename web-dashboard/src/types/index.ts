export type ProjectCategory =
  | 'Roads'
  | 'Schools'
  | 'Hospitals'
  | 'Drinking Water'
  | 'Drainage';

export type ProjectStatus = 'Planned' | 'Ongoing' | 'Delayed' | 'Completed' | 'Flagged';

export interface RedFlag {
  code: string;
  severity: 'high' | 'medium';
  message: string;
}

export interface Project {
  id: string;
  project_code: string;
  title: string;
  description: string;
  category: ProjectCategory;
  ward: string;
  city: string;
  latitude: number;
  longitude: number;
  approved_budget: number;
  spent_amount: number;
  progress_percent: number;
  status: ProjectStatus;
  contractor_name: string;
  officer_name: string;
  officer_department: string;
  start_date: string;
  expected_end_date: string;
  budgetUsedPercent: number;
  openComplaintsCount: number;
  totalComplaintsCount: number;
  redFlags: RedFlag[];
  isFlagged: boolean;
}

export interface Expense {
  id: string;
  project_id: string;
  title: string;
  vendor: string;
  amount: number;
  bill_reference: string;
  logged_by: string;
  expense_date: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  due_date: string | null;
}

export interface Complaint {
  id: string;
  complaint_code: string;
  project_id: string;
  project_title?: string;
  project_code?: string;
  project_ward?: string;
  citizen_name: string;
  citizen_phone: string | null;
  issue_type: string;
  description: string;
  photo_url: string | null;
  latitude: number | null;
  longitude: number | null;
  distance_from_site_meters: number | null;
  upvotes: number;
  status: 'Submitted' | 'Under Review' | 'Inspector Assigned' | 'Action Taken' | 'Resolved' | 'Rejected';
  assigned_inspector: string | null;
  resolution_note: string | null;
  resolution_photo_url: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  entity_type: string;
  action: string;
  actor: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AnalyticsResponse {
  summary: {
    totalProjects: number;
    totalApprovedBudget: number;
    totalSpentAmount: number;
    averageProgress: number;
    flaggedProjectsCount: number;
    totalComplaints: number;
    openComplaintsCount: number;
    resolvedComplaintsCount: number;
  };
  categoryBreakdown: Array<{
    category: string;
    count: number;
    approved_budget: number;
    spent_amount: number;
  }>;
  recentAuditLogs: AuditLog[];
}
