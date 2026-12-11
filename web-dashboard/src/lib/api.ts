const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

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
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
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

  loginOfficer: (passcode: string, officerName?: string) =>
    request<{ authenticated: boolean; officerName: string }>('/api/auth/officer-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode, officerName }),
    }),

  getAnalytics: () => request<import('@/types').AnalyticsResponse>('/api/analytics/summary'),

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

  getComplaints: (params?: {
    status?: string;
    overdueOnly?: boolean;
    duplicatesOnly?: boolean;
    aiCategory?: string;
    publicView?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'All') qs.set('status', params.status);
    if (params?.overdueOnly) qs.set('overdueOnly', 'true');
    if (params?.duplicatesOnly) qs.set('duplicatesOnly', 'true');
    if (params?.aiCategory && params.aiCategory !== 'All') qs.set('aiCategory', params.aiCategory);
    if (params?.publicView) qs.set('public', 'true');
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ complaints: import('@/types').Complaint[] }>(`/api/complaints${query}`);
  },

  classifyComplaint: (payload: { description: string; issue_type?: string; project_id?: string }) =>
    request<{
      classification: import('@/types').AiClassification;
      relatedComplaints: import('@/types').RelatedComplaint[];
    }>('/api/complaints/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  trackComplaint: (codeOrId: string) =>
    request<{ complaint: import('@/types').Complaint }>(
      `/api/complaints/track/${encodeURIComponent(codeOrId)}`
    ),

  submitCitizenComplaint: (formData: FormData) =>
    request<{
      complaint: import('@/types').Complaint;
      acknowledgement: {
        trackingCode: string;
        submittedAt: string;
        nextStep: string;
        confidentialityMode: string;
        aiClassification: import('@/types').AiClassification;
        relatedComplaints: import('@/types').RelatedComplaint[];
      };
    }>('/api/complaints', {
      method: 'POST',
      body: formData,
    }),

  updateComplaint: (id: string, formData: FormData) =>
    request<{ complaint: import('@/types').Complaint }>(`/api/complaints/${id}`, {
      method: 'PATCH',
      body: formData,
    }),
};
