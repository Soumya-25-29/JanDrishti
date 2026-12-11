import type {
  Complaint,
  Expense,
  Milestone,
  Project,
} from './types';

let currentApiUrl =
  process.env.EXPO_PUBLIC_API_URL || 'https://jandrishti-api-3dph.onrender.com';

export function getApiUrl(): string {
  return currentApiUrl;
}

export function setApiUrl(url: string) {
  currentApiUrl = url.replace(/\/+$/, '');
}

export function formatINR(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${currentApiUrl}${path}`, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as T;
}

export const mobileApi = {
  getProjects: (params?: { category?: string; search?: string; flaggedOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    if (params?.flaggedOnly) qs.set('flaggedOnly', 'true');
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return req<{ projects: Project[] }>(`/api/projects${query}`);
  },

  getProjectDetail: (idOrCode: string) =>
    req<{
      project: Project;
      milestones: Milestone[];
      expenses: Expense[];
      complaints: Complaint[];
      linkedComplaintsCount: number;
    }>(`/api/projects/${idOrCode}`),

  precheckComplaint: (payload: {
    description: string;
    department?: string;
    location?: string;
  }) =>
    req<{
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

  trackComplaintByCode: (complaint_code: string) =>
    req<{ complaint: Complaint }>('/api/complaints/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ complaint_code }),
    }),

  sendFollowUp: (id: string, message: string, complaint_code: string) =>
    req<{ followUp: { id: string; senderRole: string; senderName: string; message: string; created_at: string } }>(
      `/api/complaints/${id}/follow-up`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, complaint_code }),
      }
    ),

  submitComplaint: async (payload: {
    project_id?: string;
    title?: string;
    service_category: string;
    department_involved?: string;
    location_detail?: string;
    named_official?: string;
    amount_demanded?: string;
    citizen_name?: string;
    citizen_phone?: string;
    description: string;
    incident_date?: string;
    contact_preference?: string;
    confidentiality_mode?: 'anonymous' | 'confidential' | 'identified';
    latitude?: number | null;
    longitude?: number | null;
    photoUri?: string | null;
  }) => {
    const formData = new FormData();
    if (payload.project_id) formData.append('project_id', payload.project_id);
    if (payload.title) formData.append('title', payload.title);
    formData.append('service_category', payload.service_category);
    formData.append('description', payload.description);
    if (payload.department_involved) formData.append('department_involved', payload.department_involved);
    if (payload.location_detail) formData.append('location_detail', payload.location_detail);
    if (payload.named_official) formData.append('named_official', payload.named_official);
    if (payload.amount_demanded) formData.append('amount_demanded', payload.amount_demanded);
    if (payload.incident_date) formData.append('incident_date', payload.incident_date);
    if (payload.contact_preference) {
      formData.append('contact_preference', payload.contact_preference);
    }
    if (payload.confidentiality_mode) {
      formData.append('confidentiality_mode', payload.confidentiality_mode);
    }
    if (payload.citizen_name) formData.append('citizen_name', payload.citizen_name);
    if (payload.citizen_phone) formData.append('citizen_phone', payload.citizen_phone);
    if (payload.latitude !== null && payload.latitude !== undefined) {
      formData.append('latitude', String(payload.latitude));
    }
    if (payload.longitude !== null && payload.longitude !== undefined) {
      formData.append('longitude', String(payload.longitude));
    }

    if (payload.photoUri) {
      const filename = payload.photoUri.split('/').pop() || 'evidence.jpg';
      const extMatch = /\.(\w+)$/.exec(filename);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpeg';
      const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';
      formData.append('evidence', {
        uri: payload.photoUri,
        name: filename,
        type: mimeType,
      } as unknown as Blob);
    }

    const res = await fetch(`${currentApiUrl}/api/complaints`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit complaint');
    return data as {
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
    };
  },
};
