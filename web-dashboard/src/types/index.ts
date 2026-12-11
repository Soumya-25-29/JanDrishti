export type UserRole = 'citizen' | 'officer' | 'supervisor' | 'admin' | 'auditor';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  level: number;
}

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

export interface AiClassification {
  suggested_category: string;
  aiCategory: string;
  suggestedIssueType: string;
  confidence: number;
  second_choice: string | null;
  top_keywords: string[];
  matchedKeywords: string[];
  needs_human_review: boolean;
  script_detected: string;
  method: string;
  disclaimer: string;
}

export interface RelatedComplaint {
  id: string;
  complaint_code: string;
  relationLabel: string;
  sameLocation?: boolean;
  gpsDistanceMeters?: number | null;
  text_score: number;
  meta_score: number;
  total_score: number;
  similarityPercent: number;
  reason: string;
  status: string;
  descriptionPreview: string;
  reviewStatus: 'suggested' | 'confirmed' | 'related' | 'dismissed';
  reviewedBy: string | null;
}

export interface CredibilitySignal {
  status: string;
  label: string;
  isSuspicious: boolean;
  badgeTone: 'rose' | 'amber' | 'emerald' | 'neutral';
}

export interface LocationCluster {
  locationLabel: string;
  count: number;
  duplicatePairsCount: number;
  categories: string[];
  complaintCodes: string[];
  complaintIds: string[];
  topReason: string;
}

export interface EvidenceItem {
  id: string;
  url: string;
  sha256: string | null;
  mime: string | null;
  size: number | null;
}

export interface PriorityAssessment {
  score: number;
  level: 'High' | 'Medium' | 'Low';
  reasons: string[];
  overridden?: boolean;
}

export interface ContextSignals {
  project_code: string;
  project_title: string;
  approved_budget: number;
  spent_amount: number;
  budgetUsedPercent: number;
  progress_percent: number;
  redFlags: RedFlag[];
  isFlagged: boolean;
  linkedComplaints30d: number;
  linkedComplaints90d: number;
  disclaimer: string;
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
  project_ward?: string;
  title?: string;
  citizen_name: string;
  citizen_phone: string | null;
  issue_type: string;
  service_category?: string;
  department_involved?: string;
  location_detail?: string;
  named_official?: string;
  amount_demanded?: number;
  description: string;
  hasMaskedPii?: boolean;
  piiRevealed?: boolean;
  photo_url: string | null;
  evidence_items?: EvidenceItem[];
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
  aiClassification: AiClassification | null;
  final_category?: string | null;
  confirmed_by?: string | null;
  confirmed_at?: string | null;
  overridden?: boolean;
  override_reason?: string | null;
  relatedComplaints: RelatedComplaint[];
  credibilitySignal?: CredibilitySignal | null;
  priority: PriorityAssessment | null;
  recusalApplied?: boolean;
  recusalReason?: string | null;
  contextSignals?: ContextSignals | null;
  daysOpen?: number;
  slaTargetFirstReviewDays?: number;
  slaTargetResolutionDays?: number;
  isOverdue?: boolean;
  escalatedOwnerLevel?: number;
  escalationLevel?: string;
  nextStep?: string;
  incident_date?: string | null;
  contact_preference?: string;
  confidentiality_mode?: string;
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
    overdueComplaintsCount: number;
    duplicateFlaggedComplaintsCount: number;
    avgResolutionDays: number;
  };
  categoryBreakdown: Array<{
    category: string;
    count: number;
    approved_budget: number;
    spent_amount: number;
  }>;
  aiCategoryBreakdown: Array<{ category: string; count: number }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  departmentBreakdown: Array<{ department: string; count: number }>;
  inspectorWorkload: Array<{
    inspector: string;
    openCount: number;
    resolvedCount: number;
    overdueCount: number;
  }>;
  slaClockOffsetDays: number;
  retentionPolicy: {
    anonymousIdentityPurgeMonths: number;
    evidenceRetentionMonths: number;
    auditLogRetentionYears: number;
    privacyNotice: string;
  };
  notificationOutbox: Array<{
    id: string;
    complaint_code: string;
    channel: string;
    message: string;
    created_at: string;
  }>;
  recentAuditLogs: AuditLog[];
}
