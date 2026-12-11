const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const TOKEN_KEY = 'jandrishti_auth_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export function formatINR(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options?.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () => request<{ ok: boolean; mode: string }>('/api/health'),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    department?: string;
  }) =>
    request<{ user: import('@/types').UserProfile; token: string; expiresAt: string }>(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  login: (payload: { email: string; password: string }) =>
    request<{ user: import('@/types').UserProfile; token: string; expiresAt: string }>(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  me: () => request<{ user: import('@/types').UserProfile }>('/api/auth/me'),

  logout: (reason?: string) =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }),

  getPublicSummary: () =>
    request<{
      publicSummary: {
        totalProjects: number;
        totalApprovedBudget: number;
        totalSpentAmount: number;
        openComplaintsCount: number;
        resolvedComplaintsCount: number;
        disclaimer: string;
      };
    }>('/api/analytics/public-summary'),

  getAnalytics: () => request<import('@/types').AnalyticsResponse>('/api/analytics/summary'),

  verifyAuditChain: () =>
    request<{
      verification: {
        verified: boolean;
        totalLogs: number;
        hashedLogsChecked: number;
        legacyCount: number;
        firstBrokenEntryId: string | null;
        checkedAt: string;
      };
    }>('/api/analytics/verify-chain'),

  simulateSla: (payload: { addDays?: number; reset?: boolean }) =>
    request<{ slaClockOffsetDays: number; overdueCount: number; message: string }>(
      '/api/analytics/simulate-sla',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  retentionDryRun: () =>
    request<{
      dryRun: boolean;
      eligibleIdentityPurge: number;
      eligibleEvidenceDelete: number;
      auditLogsTotalPreserved: number;
      checkedAt: string;
    }>('/api/analytics/retention-dry-run', { method: 'POST' }),

  getProjects: (params?: { category?: string; status?: string; search?: string; flaggedOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.flaggedOnly) qs.set('flaggedOnly', 'true');
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ projects: import('@/types').Project[] }>(`/api/projects${query}`);
  },

  getProjectDetail: (id: string) =>
    request<{
      project: import('@/types').Project;
      milestones: import('@/types').Milestone[];
      expenses: import('@/types').Expense[];
      complaints: import('@/types').Complaint[];
      linkedComplaintsCount: number;
    }>(`/api/projects/${id}`),

  createProject: (payload: Record<string, unknown>) =>
    request<{ project: import('@/types').Project }>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateProject: (id: string, payload: Record<string, unknown>) =>
    request<{ project: import('@/types').Project }>(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  logExpense: (projectId: string, payload: Record<string, unknown>) =>
    request<{ expense: import('@/types').Expense; spent_amount: number }>(
      `/api/projects/${projectId}/expenses`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  precheckComplaint: (payload: { description: string; department?: string; location?: string }) =>
    request<{
      piiDetected: Array<{ type: string; count: number }>;
      suggestedServiceCategory: {
        service_category: string;
        auto_detected: boolean;
        matched_keywords: string[];
      };
      suggestedProject: {
        id: string;
        project_code: string;
        title: string;
        ward: string;
        officer_department: string;
      } | null;
    }>('/api/complaints/precheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitCitizenComplaint: (formData: FormData) =>
    request<{
      acknowledgement: {
        complaintId: string;
        complaint_code: string;
        service_category?: string;
        status: string;
        submittedAt: string;
        nextStep: string;
        slaTargetResolutionDays: number;
        confidentialityMode: string;
        dueProcessNotice: string;
      };
    }>('/api/complaints', {
      method: 'POST',
      body: formData,
    }),

  trackComplaintByCode: (complaint_code: string) =>
    request<{ complaint: import('@/types').Complaint }>('/api/complaints/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ complaint_code }),
    }),

  sendFollowUp: (id: string, payload: { message: string; complaint_code?: string }) =>
    request<{ followUp: import('@/types').FollowUpMessage }>(`/api/complaints/${id}/follow-up`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getComplaints: (params?: {
    status?: string;
    overdueOnly?: boolean;
    duplicatesOnly?: boolean;
    suspiciousOnly?: boolean;
    aiCategory?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    if (params?.overdueOnly) qs.set('overdueOnly', 'true');
    if (params?.duplicatesOnly) qs.set('duplicatesOnly', 'true');
    if (params?.suspiciousOnly) qs.set('suspiciousOnly', 'true');
    if (params?.aiCategory && params.aiCategory !== 'All') qs.set('aiCategory', params.aiCategory);
    if (params?.search) qs.set('search', params.search);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      complaints: import('@/types').Complaint[];
      locationClusters?: import('@/types').LocationCluster[];
      categoryCounts?: Record<string, number>;
    }>(`/api/complaints${query}`);
  },

  runAiScan: () =>
    request<{
      totalAnalyzed: number;
      categoryCounts: Record<string, number>;
      locationClusters: import('@/types').LocationCluster[];
      sameLocationDuplicatesCount: number;
      suspiciousCount: number;
      scannedAt: string;
    }>('/api/complaints/ai-scan', { method: 'POST' }),

  classifyText: (payload: { description: string; issue_type?: string }) =>
    request<{ classification: import('@/types').AiClassification }>('/api/complaints/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  aiReviewComplaint: (
    id: string,
    payload: { final_category: string; overridden: boolean; override_reason?: string }
  ) =>
    request<{ ok: boolean }>(`/api/complaints/${id}/ai-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  duplicateReviewComplaint: (
    id: string,
    payload: { related_id: string; decision: 'confirmed' | 'related' | 'dismissed' }
  ) =>
    request<{ ok: boolean }>(`/api/complaints/${id}/duplicate-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  recuseComplaint: (id: string, reason: string) =>
    request<{ ok: boolean; message: string }>(`/api/complaints/${id}/recuse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }),

  revealComplaintPii: (id: string, payload: { reason: string; scope: 'text_pii' | 'identity' }) =>
    request<{ citizen_name: string; citizen_phone: string | null; rawDescription: string }>(
      `/api/complaints/${id}/reveal-pii`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  verifyComplaintEvidence: (id: string) =>
    request<{
      complaint_code: string;
      results: Array<{
        id: string;
        url: string;
        mime: string | null;
        storedSha256: string | null;
        computedSha256: string | null;
        verified: boolean;
        note: string;
      }>;
      checkedAt: string;
    }>(`/api/complaints/${id}/verify-evidence`),

  updateComplaint: (id: string, formData: FormData) =>
    request<{ complaint: import('@/types').Complaint }>(`/api/complaints/${id}`, {
      method: 'PATCH',
      body: formData,
    }),
};
