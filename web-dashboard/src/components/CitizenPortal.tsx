'use client';

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Sparkles,
  Search,
  MapPin,
  Lock,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Copy,
  FileText,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AiClassification, Complaint, Project, RelatedComplaint } from '@/types';

interface Props {
  onSwitchToOfficer: () => void;
}

const ISSUE_TYPES = [
  'Poor Quality',
  'Incomplete Work',
  'Delayed Work',
  'Overbilling / Fraud',
  'Ghost Project',
];

const TRACKING_STEPS = ['Submitted', 'Under Review', 'Inspector Assigned', 'Action Taken', 'Resolved'];

export default function CitizenPortal({ onSwitchToOfficer }: Props) {
  const [subTab, setSubTab] = useState<'submit' | 'track'>('submit');
  const [projects, setProjects] = useState<Project[]>([]);

  // Registration form state
  const [projectId, setProjectId] = useState('');
  const [issueType, setIssueType] = useState('Poor Quality');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [confidentiality, setConfidentiality] = useState<'anonymous' | 'restricted' | 'standard'>(
    'anonymous'
  );
  const [contactPref, setContactPref] = useState<'Anonymous / None' | 'Portal Only' | 'Phone Update'>(
    'Portal Only'
  );
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  // AI classification + duplicate check state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AiClassification | null>(null);
  const [relatedMatches, setRelatedMatches] = useState<RelatedComplaint[]>([]);

  // Submission + acknowledgement state
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [acknowledgement, setAcknowledgement] = useState<{
    trackingCode: string;
    submittedAt: string;
    nextStep: string;
    confidentialityMode: string;
    aiClassification: AiClassification;
    relatedComplaints: RelatedComplaint[];
  } | null>(null);

  // Tracking tab state
  const [trackCode, setTrackCode] = useState('CMP-1001');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState<Complaint | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [publicFeed, setPublicFeed] = useState<Complaint[]>([]);

  useEffect(() => {
    Promise.all([api.getProjects(), api.getComplaints({ publicView: true })])
      .then(([pRes, cRes]) => {
        setProjects(pRes.projects);
        if (pRes.projects[0]) setProjectId(pRes.projects[0].id);
        setPublicFeed(cRes.complaints);
      })
      .catch(() => {
        // Initial load handled smoothly on user actions
      });
  }, []);

  const handleAnalyzeWithAi = async () => {
    if (!description.trim()) return;
    setAnalyzing(true);
    try {
      const res = await api.classifyComplaint({
        description: description.trim(),
        issue_type: issueType,
        project_id: projectId,
      });
      setAiResult(res.classification);
      setRelatedMatches(res.relatedComplaints);
    } catch {
      // Non-fatal helper error
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setFormError('GPS geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setFormError('Location permission declined or unavailable.')
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!projectId || !description.trim()) {
      setFormError('Please select a public project and describe the incident.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('project_id', projectId);
      fd.append('issue_type', issueType);
      fd.append('description', description.trim());
      fd.append('incident_date', incidentDate);
      fd.append('confidentiality_mode', confidentiality);
      fd.append('contact_preference', contactPref);
      if (confidentiality !== 'anonymous' && citizenName.trim()) {
        fd.append('citizen_name', citizenName.trim());
      }
      if (confidentiality !== 'anonymous' && citizenPhone.trim()) {
        fd.append('citizen_phone', citizenPhone.trim());
      }
      if (coords) {
        fd.append('latitude', String(coords.lat));
        fd.append('longitude', String(coords.lng));
      }
      if (evidenceFile) {
        fd.append('photo', evidenceFile);
      }

      const res = await api.submitCitizenComplaint(fd);
      setAcknowledgement(res.acknowledgement);
      setTrackCode(res.acknowledgement.trackingCode);
      setDescription('');
      setEvidenceFile(null);
      setAiResult(null);
      setRelatedMatches([]);

      const refreshed = await api.getComplaints({ publicView: true });
      setPublicFeed(refreshed.complaints);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!trackCode.trim()) return;
    setTrackingLoading(true);
    setTrackError(null);
    try {
      const res = await api.trackComplaint(trackCode.trim());
      setTrackedComplaint(res.complaint);
    } catch (err) {
      setTrackedComplaint(null);
      setTrackError(err instanceof Error ? err.message : 'Complaint not found');
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                JanDrishti Citizen Grievance Portal
              </h1>
              <p className="text-xs text-slate-500">
                Report corruption or public-service irregularities securely & track resolution
              </p>
            </div>
          </div>

          <button
            onClick={onSwitchToOfficer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
          >
            Government Officer Login
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mx-auto flex max-w-5xl gap-6 px-4 sm:px-6">
          <button
            onClick={() => setSubTab('submit')}
            className={`border-b-2 py-2.5 text-sm font-semibold ${
              subTab === 'submit'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Submit Grievance / Corruption Report
          </button>
          <button
            onClick={() => {
              setSubTab('track');
              handleTrackLookup();
            }}
            className={`border-b-2 py-2.5 text-sm font-semibold ${
              subTab === 'track'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Track Complaint Status ({publicFeed.length})
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {subTab === 'submit' ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Guided Incident Registration
                </h2>
                <p className="text-xs text-slate-500">
                  AI helps suggest categories & detect related submissions. Submissions do not constitute proof without human verification.
                </p>
              </div>

              {formError && (
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}

              {acknowledgement && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Complaint Registered — Tracking ID: {acknowledgement.trackingCode}
                  </div>
                  <p className="mt-1">
                    <strong>Next Step:</strong> {acknowledgement.nextStep}
                  </p>
                  <p className="mt-1 text-emerald-700">
                    Privacy: {acknowledgement.confidentialityMode} • AI Triage:{' '}
                    {acknowledgement.aiClassification.aiCategory}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab('track');
                      handleTrackLookup();
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
                  >
                    Track {acknowledgement.trackingCode} Now
                  </button>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Public Work / Service *
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} — {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Incident Date
                  </label>
                  <input
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Incident Details *
                  </label>
                  <button
                    type="button"
                    onClick={handleAnalyzeWithAi}
                    disabled={analyzing || !description.trim()}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    {analyzing ? 'Analyzing...' : 'AI Classify & Check Duplicates'}
                  </button>
                </div>
                <textarea
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={handleAnalyzeWithAi}
                  placeholder="Describe what happened (e.g., bribe demand, inflated billing, stalled drainage work, poor road quality)..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {aiResult && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-indigo-900">
                      AI Suggestion: {aiResult.aiCategory} ({Math.round(aiResult.confidence * 100)}% confidence • Priority: {aiResult.priority})
                    </div>
                    {issueType !== aiResult.suggestedIssueType && (
                      <button
                        type="button"
                        onClick={() => setIssueType(aiResult.suggestedIssueType)}
                        className="rounded-md bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-700"
                      >
                        Apply ({aiResult.suggestedIssueType})
                      </button>
                    )}
                  </div>
                  {aiResult.matchedKeywords.length > 0 && (
                    <div className="mt-1 text-indigo-700">
                      Detected cues: {aiResult.matchedKeywords.join(', ')}
                    </div>
                  )}
                  <div className="mt-1.5 font-medium text-slate-600">{aiResult.disclaimer}</div>
                </div>
              )}

              {relatedMatches.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Copy className="h-3.5 w-3.5" />
                    Possible Related Submissions Found ({relatedMatches.length})
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {relatedMatches.map((m) => (
                      <div key={m.id} className="rounded bg-white/80 px-2.5 py-1.5">
                        <strong>{m.complaint_code}</strong> ({m.similarityPercent}% similarity • {m.reason}) — Status: {m.status}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Grievance Category *
                  </label>
                  <select
                    value={issueType}
                    onChange={(e) => setIssueType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {ISSUE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Site GPS Verification
                  </label>
                  <button
                    type="button"
                    onClick={handleGetGps}
                    className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {coords
                      ? `GPS Tagged (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                      : 'Attach Browser GPS'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Supporting Evidence (JPG, PNG, WEBP, or PDF — max 5 MB)
                </label>
                <div className="mt-1 flex items-center gap-3 rounded-lg border border-dashed border-slate-300 p-3">
                  <Upload className="h-4 w-4 text-slate-400" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                    className="text-xs text-slate-600"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Lock className="h-3.5 w-3.5 text-indigo-600" />
                  Privacy & Confidentiality Options
                </div>
                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  {[
                    { id: 'anonymous', label: 'Anonymous (Recommended)' },
                    { id: 'restricted', label: 'Restricted (Officer Only)' },
                    { id: 'standard', label: 'Standard Named' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setConfidentiality(opt.id as 'anonymous' | 'restricted' | 'standard');
                        if (opt.id === 'anonymous') setContactPref('Anonymous / None');
                        else if (contactPref === 'Anonymous / None') setContactPref('Portal Only');
                      }}
                      className={`rounded-lg border px-2.5 py-2 font-semibold ${
                        confidentiality === opt.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {confidentiality !== 'anonymous' && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      placeholder="Your Name (Optional)"
                      value={citizenName}
                      onChange={(e) => setCitizenName(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Phone (Officer Follow-up)"
                      value={citizenPhone}
                      onChange={(e) => setCitizenPhone(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <select
                      value={contactPref}
                      onChange={(e) =>
                        setContactPref(
                          e.target.value as 'Anonymous / None' | 'Portal Only' | 'Phone Update'
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    >
                      <option value="Portal Only">Contact: Portal Only</option>
                      <option value="Phone Update">Contact: Phone Update</option>
                    </select>
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-slate-500">
                  <strong>Limits to Anonymity:</strong> Anonymous or restricted reports hide your name and phone from public feeds. However, anonymous submissions cannot receive direct phone follow-ups, and statutory/court summons may legally require verified witness records if pursued formally.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Submitting Secure Report...' : 'Submit Grievance & Get Tracking ID'}
              </button>
            </form>

            {/* Right Sidebar: Procedural Fairness & Guidelines */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Due Process & Fairness
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-slate-600">
                  <li>• Every report receives a unique ID (e.g., <code className="font-mono">CMP-1001</code>).</li>
                  <li>• AI categories and similarity alerts assist officer triage and are never treated as proof of misconduct.</li>
                  <li>• Open complaints exceeding 7 days automatically trigger SLA escalation badges on the officer dashboard.</li>
                  <li>• Synthetic demo scenarios are displayed here for hackathon evaluation.</li>
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileText className="h-4 w-4 text-indigo-600" />
                  Accepted Evidence & Security
                </h3>
                <p className="mt-2 text-xs text-slate-600">
                  Files are validated by MIME type & size (JPG, PNG, WEBP, PDF up to 5 MB) before cloud storage. Public feeds automatically strip reporter phone numbers.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <form
              onSubmit={handleTrackLookup}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="Enter Complaint Reference ID (e.g., CMP-1001)"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm font-mono uppercase"
                />
              </div>
              <button
                type="submit"
                disabled={trackingLoading}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {trackingLoading ? 'Searching...' : 'Track Status'}
              </button>
            </form>

            {trackError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {trackError}
              </div>
            )}

            {trackedComplaint && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-indigo-600">
                      {trackedComplaint.complaint_code} • {trackedComplaint.project_code} — {trackedComplaint.project_title}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      {trackedComplaint.issue_type}
                      {trackedComplaint.aiClassification && (
                        <span className="ml-2 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          AI: {trackedComplaint.aiClassification.aiCategory}
                        </span>
                      )}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {trackedComplaint.isOverdue && (
                      <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
                        <Clock className="mr-1 inline h-3 w-3" />
                        {trackedComplaint.escalationLevel}
                      </span>
                    )}
                    <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                      {trackedComplaint.status}
                    </span>
                  </div>
                </div>

                <p className="text-sm text-slate-700">{trackedComplaint.description}</p>

                {/* Status Trail */}
                <div className="grid grid-cols-5 gap-2 pt-2">
                  {TRACKING_STEPS.map((step, i) => {
                    const currentIdx = TRACKING_STEPS.indexOf(trackedComplaint.status);
                    const reached = currentIdx >= i;
                    return (
                      <div key={step} className="text-center">
                        <div
                          className={`h-2 rounded-full ${
                            reached ? 'bg-indigo-600' : 'bg-slate-200'
                          }`}
                        />
                        <div
                          className={`mt-1 text-[11px] font-semibold ${
                            reached ? 'text-indigo-700' : 'text-slate-400'
                          }`}
                        >
                          {step}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
                  <div>
                    <strong>Next Step:</strong> {trackedComplaint.nextStep}
                  </div>
                  <div className="mt-1 text-slate-500">
                    Reporter: {trackedComplaint.citizen_name}
                    {trackedComplaint.assigned_inspector
                      ? ` • Assigned Inspector: ${trackedComplaint.assigned_inspector}`
                      : ''}
                  </div>
                  {trackedComplaint.resolution_note && (
                    <div className="mt-2 rounded bg-emerald-50 p-2 font-medium text-emerald-800">
                      Official Update: {trackedComplaint.resolution_note}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">
                Recent Public Grievances (Protected Identities Masked)
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {publicFeed.slice(0, 6).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setTrackCode(c.complaint_code);
                      setTrackedComplaint(c);
                    }}
                    className="rounded-xl border border-slate-200 p-3 text-left hover:border-indigo-300 hover:bg-indigo-50/30"
                  >
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-indigo-600">{c.complaint_code}</span>
                      <span className="text-slate-600">{c.status}</span>
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold text-slate-900">
                      {c.project_title}
                    </div>
                    <div className="mt-1 line-clamp-2 text-xs text-slate-600">{c.description}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
