import type { Complaint, Expense, Milestone, Project } from './types';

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
    }>(`/api/projects/${idOrCode}`),

  getComplaints: () => req<{ complaints: Complaint[] }>('/api/complaints'),

  upvoteComplaint: (id: string) =>
    req<{ complaint: Complaint }>(`/api/complaints/${id}/upvote`, { method: 'POST' }),

  submitComplaint: async (payload: {
    project_id: string;
    citizen_name?: string;
    citizen_phone?: string;
    issue_type: string;
    description: string;
    latitude?: number | null;
    longitude?: number | null;
    photoUri?: string | null;
  }) => {
    const formData = new FormData();
    formData.append('project_id', payload.project_id);
    formData.append('issue_type', payload.issue_type);
    formData.append('description', payload.description);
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
      const mimeType = extMatch ? `image/${extMatch[1]}` : 'image/jpeg';
      formData.append('photo', {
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
    return data as { complaint: Complaint };
  },
};
