'use client';

import React, { useEffect, useState } from 'react';
import { X, MapPin, ThumbsUp, ShieldAlert, Sparkles, Copy, Clock, Lock } from 'lucide-react';
import { api } from '@/lib/api';
import type { Complaint } from '@/types';

interface Props {
  complaint: Complaint | null;
  officerName: string;
  onClose: () => void;
  onUpdated: () => void;
}

export default function ComplaintResolveModal({
  complaint,
  officerName,
  onClose,
  onUpdated,
}: Props) {
  const [status, setStatus] = useState<Complaint['status']>('Under Review');
  const [inspector, setInspector] = useState('');
  const [note, setNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (complaint) {
      setStatus(complaint.status);
      setInspector(complaint.assigned_inspector || '');
      setNote(complaint.resolution_note || '');
      setProofFile(null);
      setError(null);
    }
  }, [complaint]);

  if (!complaint) return null;

  const isPdfEvidence =
    complaint.photo_url && complaint.photo_url.toLowerCase().includes('.pdf');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('status', status);
      fd.append('assigned_inspector', inspector);
      fd.append('resolution_note', note);
      fd.append('actor', officerName);
      if (proofFile) {
        fd.append('resolution_photo', proofFile);
      }
      await api.updateComplaint(complaint.id, fd);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update complaint');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
                {complaint.complaint_code} • {complaint.issue_type}
              </span>
              {complaint.isOverdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                  <Clock className="h-3 w-3" />
                  {complaint.escalationLevel}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-slate-900">{complaint.project_title}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Reported by <strong className="text-slate-800">{complaint.citizen_name}</strong>
                {complaint.citizen_phone ? ` (${complaint.citizen_phone})` : ''}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                <ThumbsUp className="h-3 w-3" /> {complaint.upvotes} local confirmations
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-500">
              <span>Incident Date: {complaint.incident_date || 'N/A'}</span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" />
                Privacy: {complaint.confidentiality_mode || 'standard'} ({complaint.contact_preference || 'Portal Only'})
              </span>
            </div>

            <p className="mt-2.5 text-slate-800">{complaint.description}</p>

            {complaint.distance_from_site_meters !== null && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                <MapPin className="h-3.5 w-3.5" />
                GPS Check: {complaint.distance_from_site_meters}m from project site
                {complaint.distance_from_site_meters <= 500
                  ? ' (On-Site Verified)'
                  : ' (Remote Report)'}
              </div>
            )}

            {complaint.photo_url && (
              <div className="mt-3">
                <div className="mb-1 text-xs font-semibold text-slate-600">
                  Citizen Submitted Evidence {complaint.evidence_validation ? `(${complaint.evidence_validation})` : ''}:
                </div>
                {isPdfEvidence ? (
                  <a
                    href={complaint.photo_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    Open Attached PDF Document →
                  </a>
                ) : (
                  <img
                    src={complaint.photo_url}
                    alt="Citizen complaint evidence"
                    className="max-h-56 w-full rounded-lg object-cover ring-1 ring-slate-200"
                  />
                )}
              </div>
            )}
          </div>

          {complaint.aiClassification && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between font-bold text-indigo-900">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Triage Suggestion: {complaint.aiClassification.aiCategory}
                </span>
                <span>
                  {Math.round(complaint.aiClassification.confidence * 100)}% confidence • Priority:{' '}
                  {complaint.aiClassification.priority}
                </span>
              </div>
              {complaint.aiClassification.matchedKeywords.length > 0 && (
                <div className="mt-1 text-indigo-700">
                  Matched keywords: {complaint.aiClassification.matchedKeywords.join(', ')}
                </div>
              )}
              <div className="mt-1 font-medium text-slate-600">
                {complaint.aiClassification.disclaimer}
              </div>
            </div>
          )}

          {complaint.relatedComplaints && complaint.relatedComplaints.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <div className="flex items-center gap-1.5 font-bold">
                <Copy className="h-3.5 w-3.5" />
                Possible Duplicate / Related Submissions ({complaint.relatedComplaints.length})
              </div>
              <div className="mt-1.5 space-y-1">
                {complaint.relatedComplaints.map((rel) => (
                  <div key={rel.id} className="rounded bg-white/80 px-2.5 py-1.5">
                    <strong>{rel.complaint_code}</strong> ({rel.similarityPercent}% match • {rel.reason}) —{' '}
                    <span className="text-slate-600">{rel.descriptionPreview}...</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Action Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Complaint['status'])}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Inspector Assigned">Inspector Assigned</option>
                  <option value="Action Taken">Action Taken</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Rejected">Rejected (Duplicate / Unverified)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Assign Field Inspector
                </label>
                <input
                  type="text"
                  value={inspector}
                  onChange={(e) => setInspector(e.target.value)}
                  placeholder="e.g., Er. S. Mishra (Quality Wing)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Official Action / Resolution Note (Visible to Citizens)
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Explain action taken, contractor penalty, or repair schedule..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Upload Repair / Inspection Proof (JPG, PNG, WEBP, or PDF — Optional)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5" />
                Logged permanently to immutable audit trail
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Update & Notify Citizen'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
