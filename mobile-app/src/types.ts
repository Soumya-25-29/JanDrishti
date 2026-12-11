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

export interface AiClassification {
  aiCategory: string;
  suggestedIssueType: string;
  priority: 'High' | 'Medium' | 'Normal';
  confidence: number;
  matchedKeywords: string[];
  method: string;
  disclaimer: string;
}

export interface RelatedComplaint {
  id: string;
  complaint_code: string;
  issue_type: string;
  status: string;
  similarityPercent: number;
  reason: string;
  descriptionPreview: string;
}

export interface Complaint {
  id: string;
  complaint_code: string;
  project_id: string;
  project_title?: string;
  project_code?: string;
  citizen_name: string;
  issue_type: string;
  description: string;
  photo_url: string | null;
  distance_from_site_meters: number | null;
  upvotes: number;
  status: string;
  assigned_inspector: string | null;
  resolution_note: string | null;
  resolution_photo_url: string | null;
  created_at: string;
  aiClassification?: AiClassification;
  relatedComplaints?: RelatedComplaint[];
  daysOpen?: number;
  isOverdue?: boolean;
  escalationLevel?: string;
  nextStep?: string;
  incident_date?: string | null;
  contact_preference?: string;
  confidentiality_mode?: string;
}
