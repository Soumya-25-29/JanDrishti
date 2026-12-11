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
  category: 'Roads' | 'Schools' | 'Hospitals' | 'Drinking Water' | 'Drainage';
  ward: string;
  city: string;
  latitude: number;
  longitude: number;
  approved_budget: number;
  spent_amount: number;
  progress_percent: number;
  status: string;
  contractor_name: string;
  officer_name: string;
  officer_department: string;
  start_date: string;
  expected_end_date: string;
  budgetUsedPercent: number;
  openComplaintsCount: number;
  redFlags: RedFlag[];
  isFlagged: boolean;
}

export interface Expense {
  id: string;
  title: string;
  vendor: string;
  amount: number;
  bill_reference: string;
  expense_date: string;
}

export interface Milestone {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
}

export interface FollowUpMessage {
  id: string;
  senderRole: string;
  senderName: string;
  message: string;
  created_at: string;
}

export interface Complaint {
  id: string;
  complaint_code: string;
  project_id: string;
  project_title?: string;
  project_code?: string;
  title?: string;
  citizen_name: string;
  issue_type: string;
  service_category?: string;
  final_category?: string | null;
  description: string;
  photo_url: string | null;
  distance_from_site_meters: number | null;
  upvotes: number;
  status: string;
  assigned_inspector: string | null;
  office_response?: string | null;
  outcome?: string | null;
  outcome_reason?: string | null;
  resolution_note: string | null;
  resolution_photo_url: string | null;
  follow_ups?: FollowUpMessage[];
  created_at: string;
  updated_at?: string;
  daysOpen?: number;
  isOverdue?: boolean;
  escalationLevel?: string;
  nextStep?: string;
}
