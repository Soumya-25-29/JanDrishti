'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Search,
  MapPin,
  Lock,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Copy,
  FileText,
  Clock,
  Send,
  LogIn,
  LogOut,
  Printer,
  ChevronRight,
  ChevronLeft,
  Sparkles,
} from 'lucide-react';
import { api, formatINR } from '@/lib/api';
import {
  DUE_PROCESS_CITIZEN_NOTICE,
  SERVICE_CATEGORIES,
  STATUS_BADGE_MAP,
} from '@/lib/constants';
import type { Complaint, Project, UserProfile } from '@/types';

interface Props {
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const TIMELINE_STEPS = [
  'Acknowledged',
  'Under Review',
  'Assigned',
  'Response Requested',
  'Action in Progress',
  'Resolved',
];

function maskTextLocally(text: string): string {
  return text
    .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED-PHONE]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED-ID]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[REDACTED-PAN]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED-EMAIL]');
}

export default function CitizenPortal({ currentUser, onOpenAuth, onLogout }: Props) {
  const [section, setSection] = useState<'home' | 'submit' | 'track' | 'projects'>('home');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);

  const [projects, setProjects] = useState<Project[]>([]);
  const [publicSummary, setPublicSummary] = useState<{
    totalProjects: number;
    totalApprovedBudget: number;
    totalSpentAmount: number;
    openComplaintsCount: number;
    resolvedComplaintsCount: number;
  } | null>(null);

  // Step 1: Incident state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [serviceCategory, setServiceCategory] = useState<string>(SERVICE_CATEGORIES[0]);
  const [department, setDepartment] = useState('');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [locationDetail, setLocationDetail] = useState('');
  const [namedOfficial, setNamedOfficial] = useState('');
  const [amountDemanded, setAmountDemanded] = useState('');
  const [projectId, setProjectId] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Step 2: Evidence files (up to 5)
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);

  // Step 3: Privacy & confidentiality
  const [confidentiality, setConfidentiality] = useState<'anonymous' | 'confidential' | 'identified'>(
    'anonymous'
  );
  const [contactPref, setContactPref] = useState<'Portal Only' | 'SMS' | 'Email'>('Portal Only');
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [citizenEmail, setCitizenEmail] = useState('');

  // Step 4: Confirmation & Honeypot
  const [confirmFictional, setConfirmFictional] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  // Precheck helper (PII safety & project auto-suggest ONLY)
  const [piiWarnings, setPiiWarnings] = useState<Array<{ type: string; count: number }>>([]);
  const [suggestedProj, setSuggestedProj] = useState<{
    id: string;
    project_code: string;
    title: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [acknowledgement, setAcknowledgement] = useState<{
    complaintId: string;
    complaint_code: string;
    tracking_key: string;
    status: string;
    submittedAt: string;
    nextStep: string;
    slaTargetResolutionDays: number;
    confidentialityMode: string;
    dueProcessNotice: string;
  } | null>(null);

  // Tracking tab state
  const [trackCode, setTrackCode] = useState('');
  const [trackKey, setTrackKey] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState<Complaint | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getProjects(), api.getPublicSummary()])
      .then(([pRes, sRes]) => {
        setProjects(pRes.projects);
        setPublicSummary(sRes.publicSummary);
      })
      .catch(() => {
        // Non-blocking initial fetch
      });
  }, []);

  const runPrecheck = async () => {
    if (!description.trim() && !department.trim() && !locationDetail.trim()) return;
    try {
      const res = await api.precheckComplaint({
        description: description.trim(),
        department: department.trim(),
        location: locationDetail.trim(),
      });
      setPiiWarnings(res.piiDetected);
      setSuggestedProj(res.suggestedProject);
    } catch {
      // Optional helper
    }
  };

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setFormError('GPS location is unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setFormError('Location permission denied or unavailable.')
    );
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files) return;
    setFormError(null);
    const merged = [...evidenceFiles, ...Array.from(files)].slice(0, 5);
    for (const f of merged) {
      if (f.size > 5 * 1024 * 1024) {
        setFormError(`"${f.name}" exceeds the 5 MB file limit.`);
        return;
      }
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(f.type)) {
        setFormError(`"${f.name}" must be JPG, PNG, or PDF.`);
        return;
      }
    }
    setEvidenceFiles(merged);
  };

  const handleNextStep = async () => {
    setFormError(null);
    if (wizardStep === 1) {
      if (description.trim().length < 30) {
        setFormError('Please provide at least 30 characters describing the incident.');
        return;
      }
      const maxAllowed = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      if (!incidentDate || incidentDate > maxAllowed) {
        setFormError('Incident date cannot be in the future.');
        return;
      }
      await runPrecheck();
    }
    if (wizardStep === 3 && confidentiality !== 'anonymous') {
      if (contactPref === 'SMS' && !citizenPhone.trim()) {
        setFormError('Enter a demo phone number or choose Portal Only contact.');
        return;
      }
      if (contactPref === 'Email' && !citizenEmail.trim()) {
        setFormError('Enter a demo email or choose Portal Only contact.');
        return;
      }
    }
    setWizardStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!confirmFictional) {
      setFormError('Please confirm that this submission uses fictional demo data only.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim() || `${serviceCategory} Report`);
      fd.append('description', description.trim());
      fd.append('service_category', serviceCategory);
      fd.append('department_involved', department.trim());
      fd.append('incident_date', incidentDate);
      fd.append('location_detail', locationDetail.trim());
      if (namedOfficial.trim()) fd.append('named_official', namedOfficial.trim());
      if (amountDemanded.trim()) fd.append('amount_demanded', amountDemanded.trim());
      if (projectId) fd.append('project_id', projectId);
      if (coords) {
        fd.append('latitude', String(coords.lat));
        fd.append('longitude', String(coords.lng));
      }
      fd.append('confidentiality_mode', confidentiality);
      fd.append('contact_preference', confidentiality === 'anonymous' ? 'Portal Only' : contactPref);
      if (confidentiality !== 'anonymous') {
        if (citizenName.trim()) fd.append('citizen_name', citizenName.trim());
        const contactVal = contactPref === 'Email' ? citizenEmail.trim() : citizenPhone.trim();
        if (contactVal) fd.append('citizen_phone', contactVal);
      }
      if (honeypot) fd.append('website_url', honeypot);
      for (const file of evidenceFiles) {
        fd.append('evidence', file);
      }

      const res = await api.submitCitizenComplaint(fd);
      setAcknowledgement(res.acknowledgement);
      setTrackCode(res.acknowledgement.complaint_code);
      setTrackKey(res.acknowledgement.tracking_key);

      // Reset inputs safely
      setTitle('');
      setDescription('');
      setEvidenceFiles([]);
      setConfirmFictional(false);
      setWizardStep(1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Complaint submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setTrackError(null);
    setTrackingLoading(true);
    try {
      const res = await api.trackComplaintWithKey(trackCode.trim(), trackKey.trim());
      setTrackedComplaint(res.complaint);
    } catch (err) {
      setTrackedComplaint(null);
      setTrackError(err instanceof Error ? err.message : 'Invalid complaint ID or tracking key.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCitizenReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedComplaint || replyText.trim().length < 3) return;
    setReplySending(true);
    try {
      await api.sendFollowUp(trackedComplaint.id, {
        message: replyText.trim(),
        tracking_key: trackKey.trim(),
      });
      setReplyText('');
      await handleTrackLookup();
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Unable to send follow-up reply.');
    } finally {
      setReplySending(false);
    }
  };

  const copyText = (val: string, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(val);
      setCopiedMsg(`${label} copied`);
      setTimeout(() => setCopiedMsg(null), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                JanDrishti: Citizen Grievance &amp; Accountability Portal
              </h1>
              <p className="text-xs text-slate-500">
                Report service delays or suspected irregularities safely and track resolution with a secret key
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentUser ? (
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                  Signed in: <strong>{currentUser.name}</strong> ({currentUser.role})
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Log Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <LogIn className="h-3.5 w-3.5" />
                Log In / Register
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label="Citizen sections"
          className="mx-auto flex max-w-6xl flex-wrap gap-5 px-4 text-sm font-semibold sm:px-6"
        >
          {[
            { id: 'home', label: 'Overview' },
            { id: 'submit', label: 'Submit a Complaint' },
            { id: 'track', label: 'Track with Secret Key' },
            { id: 'projects', label: `Public Works Explorer (${projects.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id as 'home' | 'submit' | 'track' | 'projects')}
              className={`border-b-2 py-2.5 transition-colors ${
                section === t.id
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* HOME LANDING SECTION */}
        {section === 'home' && (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  setAcknowledgement(null);
                  setSection('submit');
                }}
                className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-400 hover:shadow"
              >
                <div>
                  <span className="inline-flex rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                    <FileText className="h-5 w-5" />
                  </span>
                  <h2 className="mt-4 text-lg font-extrabold text-slate-900">Submit a Complaint</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    4-step guided reporting with Anonymous, Confidential, or Identified protection and magic-byte validated evidence uploads.
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-700">
                  Start Guided Form <ChevronRight className="h-4 w-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSection('track')}
                className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-6 text-left shadow-sm transition hover:border-emerald-400 hover:shadow"
              >
                <div>
                  <span className="inline-flex rounded-lg bg-emerald-50 p-2.5 text-emerald-700">
                    <Search className="h-5 w-5" />
                  </span>
                  <h2 className="mt-4 text-lg font-extrabold text-slate-900">Track a Complaint</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Enter your Complaint ID and 12-character Secret Key to check live SLA progress and exchange follow-up replies securely.
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  Open Secure Tracker <ChevronRight className="h-4 w-4" />
                </span>
              </button>

              <Link
                href="/privacy"
                className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-white p-6 text-left shadow-sm transition hover:border-amber-400 hover:shadow"
              >
                <div>
                  <span className="inline-flex rounded-lg bg-amber-50 p-2.5 text-amber-700">
                    <Lock className="h-5 w-5" />
                  </span>
                  <h2 className="mt-4 text-lg font-extrabold text-slate-900">
                    How Your Privacy Is Protected
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Understand limits of anonymity, role-based visibility rules, hash-chained audit logs, and data retention timelines.
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-amber-800">
                  Read Privacy &amp; Limits <ChevronRight className="h-4 w-4" />
                </span>
              </Link>
            </div>

            {publicSummary && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Aggregate Public Transparency Snapshot (Demo Data)
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Individual complaints remain private &amp; accessible only with ID + Secret Key
                  </span>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="text-slate-500 font-semibold">Monitored Works</div>
                    <div className="mt-1 text-xl font-extrabold text-slate-900">
                      {publicSummary.totalProjects}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="text-slate-500 font-semibold">Approved Budget</div>
                    <div className="mt-1 text-xl font-extrabold text-indigo-700">
                      {formatINR(publicSummary.totalApprovedBudget)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="text-slate-500 font-semibold">Reported Spend</div>
                    <div className="mt-1 text-xl font-extrabold text-slate-900">
                      {formatINR(publicSummary.totalSpentAmount)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="text-slate-500 font-semibold">Resolved Grievances</div>
                    <div className="mt-1 text-xl font-extrabold text-emerald-700">
                      {publicSummary.resolvedComplaintsCount}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4-STEP SUBMISSION WIZARD */}
        {section === 'submit' && (
          <div className="mx-auto max-w-3xl space-y-5">
            {acknowledgement ? (
              <div className="rounded-2xl border border-emerald-300 bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-3 text-emerald-800">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                  <div>
                    <h2 className="text-lg font-extrabold">
                      Complaint Registered &amp; Acknowledged
                    </h2>
                    <p className="text-xs text-slate-600">{acknowledgement.dueProcessNotice}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                  <strong>Important — Save this Secret Key now. It cannot be recovered:</strong>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-white p-3 ring-1 ring-rose-200">
                      <div className="text-[11px] font-semibold text-slate-500">Complaint ID</div>
                      <div className="mt-0.5 flex items-center justify-between font-mono text-base font-extrabold text-slate-900">
                        {acknowledgement.complaint_code}
                        <button
                          type="button"
                          onClick={() => copyText(acknowledgement.complaint_code, 'Complaint ID')}
                          className="rounded p-1 text-indigo-600 hover:bg-indigo-50"
                          aria-label="Copy Complaint ID"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="rounded-lg bg-white p-3 ring-1 ring-rose-200">
                      <div className="text-[11px] font-semibold text-slate-500">Secret Tracking Key</div>
                      <div className="mt-0.5 flex items-center justify-between font-mono text-base font-extrabold text-rose-700">
                        {acknowledgement.tracking_key}
                        <button
                          type="button"
                          onClick={() => copyText(acknowledgement.tracking_key, 'Tracking Key')}
                          className="rounded p-1 text-indigo-600 hover:bg-indigo-50"
                          aria-label="Copy Secret Key"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                  {copiedMsg && (
                    <div className="mt-2 font-bold text-emerald-700">{copiedMsg}!</div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
                  <div>
                    <strong>Status:</strong> {acknowledgement.status}
                  </div>
                  <div>
                    <strong>Confidentiality Level:</strong> {acknowledgement.confidentialityMode}
                  </div>
                  <div>
                    <strong>Next Steps:</strong> {acknowledgement.nextStep}
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSection('track');
                      handleTrackLookup();
                    }}
                    className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    Track Status with Key
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" />
                    Print Acknowledgement
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcknowledgement(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    File Another Report
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
              >
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
                  Fictional Data Notice: Submit synthetic test scenarios only. No real names, phone numbers, or allegations.
                </div>

                {/* 4-Step Progress Bar */}
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  {[
                    { num: 1, label: '1. Incident' },
                    { num: 2, label: '2. Evidence' },
                    { num: 3, label: '3. Privacy' },
                    { num: 4, label: '4. Review' },
                  ].map((s) => (
                    <div key={s.num}>
                      <div
                        className={`h-2 rounded-full ${
                          wizardStep >= s.num ? 'bg-indigo-600' : 'bg-slate-200'
                        }`}
                      />
                      <span
                        className={`mt-1 block font-bold ${
                          wizardStep === s.num ? 'text-indigo-700' : 'text-slate-500'
                        }`}
                      >
                        {s.label}
                      </span>
                    </div>
                  ))}
                </div>

                {formError && (
                  <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {formError}
                  </div>
                )}

                {/* STEP 1: INCIDENT */}
                {wizardStep === 1 && (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="cmp-title" className="block text-xs font-semibold text-slate-700">
                        Short Incident Title
                      </label>
                      <input
                        id="cmp-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Delayed water meter approval at Sector 4 office"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cmp-cat" className="block text-xs font-semibold text-slate-700">
                          Service Category *
                        </label>
                        <select
                          id="cmp-cat"
                          value={serviceCategory}
                          onChange={(e) => setServiceCategory(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          {SERVICE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="cmp-date" className="block text-xs font-semibold text-slate-700">
                          Incident Date * (Not future)
                        </label>
                        <input
                          id="cmp-date"
                          type="date"
                          required
                          max={new Date().toISOString().slice(0, 10)}
                          value={incidentDate}
                          onChange={(e) => setIncidentDate(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="cmp-desc" className="block text-xs font-semibold text-slate-700">
                        Incident Description * (minimum 30 characters — {description.trim().length}/30)
                      </label>
                      <textarea
                        id="cmp-desc"
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        onBlur={runPrecheck}
                        placeholder="Describe clearly what happened, when, and what service or record was affected (fictional test example)..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cmp-dept" className="block text-xs font-semibold text-slate-700">
                          Department / Office Involved
                        </label>
                        <input
                          id="cmp-dept"
                          type="text"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder="e.g., Electricity Sub-Division / PWD"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="cmp-loc" className="block text-xs font-semibold text-slate-700">
                          Location (District / Ward / Office)
                        </label>
                        <input
                          id="cmp-loc"
                          type="text"
                          value={locationDetail}
                          onChange={(e) => setLocationDetail(e.target.value)}
                          placeholder="e.g., Ward 12, Bhubaneswar"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cmp-official" className="block text-xs font-semibold text-slate-700">
                          Named Official (Optional — triggers conflict recusal check)
                        </label>
                        <input
                          id="cmp-official"
                          type="text"
                          value={namedOfficial}
                          onChange={(e) => setNamedOfficial(e.target.value)}
                          placeholder="Fictional name/designation if applicable"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="cmp-amount" className="block text-xs font-semibold text-slate-700">
                          Amount Demanded / Irregularity Value ₹ (Optional)
                        </label>
                        <input
                          id="cmp-amount"
                          type="number"
                          min="0"
                          value={amountDemanded}
                          onChange={(e) => setAmountDemanded(e.target.value)}
                          placeholder="e.g., 5000"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cmp-proj" className="block text-xs font-semibold text-slate-700">
                          Related Public Work Project (Optional)
                        </label>
                        <select
                          id="cmp-proj"
                          value={projectId}
                          onChange={(e) => setProjectId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">Auto-match by department / location</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.project_code} — {p.title}
                            </option>
                          ))}
                        </select>
                        {suggestedProj && !projectId && (
                          <button
                            type="button"
                            onClick={() => setProjectId(suggestedProj.id)}
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline"
                          >
                            <Sparkles className="h-3 w-3" />
                            Suggested match: {suggestedProj.project_code} ({suggestedProj.title}) — Click to link
                          </button>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Site GPS Tag (Optional)
                        </label>
                        <button
                          type="button"
                          onClick={handleGetGps}
                          className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          {coords
                            ? `Tagged (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                            : 'Attach Device GPS'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2: EVIDENCE */}
                {wizardStep === 2 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Attach Supporting Evidence (Optional)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Allowed types: <strong>JPG, PNG, and PDF only</strong>. Maximum <strong>5 files</strong>, up to <strong>5 MB per file</strong>. Server checks binary magic bytes and stores each file under a random UUID with a SHA-256 fingerprint.
                    </p>

                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-indigo-400">
                      <Upload className="h-6 w-6 text-indigo-600" />
                      <span className="mt-2 text-xs font-bold text-slate-800">
                        Click to choose JPG, PNG, or PDF files
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,application/pdf"
                        onChange={(e) => handleFilesSelected(e.target.files)}
                        className="hidden"
                      />
                    </label>

                    {evidenceFiles.length > 0 && (
                      <div className="space-y-2">
                        {evidenceFiles.map((f, idx) => (
                          <div
                            key={`${f.name}-${idx}`}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                          >
                            <span className="truncate font-semibold text-slate-800">
                              {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEvidenceFiles(evidenceFiles.filter((_, i) => i !== idx))
                              }
                              className="font-bold text-rose-600 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 3: PRIVACY & LIMITS OF ANONYMITY */}
                {wizardStep === 3 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-800">
                        Choose Confidentiality Level
                      </label>
                      <div className="mt-2 grid gap-2.5 sm:grid-cols-3 text-xs">
                        {[
                          {
                            id: 'anonymous',
                            title: 'Anonymous',
                            desc: 'No name or contact asked or stored. Track with ID + Key only.',
                          },
                          {
                            id: 'confidential',
                            title: 'Confidential',
                            desc: 'Identity withheld from officers; Admin reveal requires logged reason.',
                          },
                          {
                            id: 'identified',
                            title: 'Identified',
                            desc: 'Name & contact visible to assigned reviewing officer.',
                          },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setConfidentiality(
                                opt.id as 'anonymous' | 'confidential' | 'identified'
                              );
                              if (opt.id === 'anonymous') setContactPref('Portal Only');
                            }}
                            className={`rounded-xl border p-3 text-left ${
                              confidentiality === opt.id
                                ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="font-bold text-slate-900">{opt.title}</div>
                            <div className="mt-1 text-[11px] text-slate-600">{opt.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {piiWarnings.length > 0 && confidentiality !== 'identified' && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                        <div className="font-bold">
                          Whistleblower PII Guard: Detected sensitive patterns in your description (
                          {piiWarnings.map((p) => p.type).join(', ')})
                        </div>
                        <p className="mt-1">
                          To protect anonymity, mask personal phone/ID/PAN/email patterns before submitting.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setDescription((d) => maskTextLocally(d));
                            setPiiWarnings([]);
                          }}
                          className="mt-2 rounded-lg bg-rose-700 px-3 py-1.5 font-bold text-white hover:bg-rose-800"
                        >
                          One-Click Mask PII in Description
                        </button>
                      </div>
                    )}

                    {confidentiality !== 'anonymous' && (
                      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Reporter Name (Fictional)
                            </label>
                            <input
                              type="text"
                              value={citizenName}
                              onChange={(e) => setCitizenName(e.target.value)}
                              placeholder="Demo Citizen Name"
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Update Preference
                            </label>
                            <select
                              value={contactPref}
                              onChange={(e) =>
                                setContactPref(e.target.value as 'Portal Only' | 'SMS' | 'Email')
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                            >
                              <option value="Portal Only">Portal Only (Secret Key)</option>
                              <option value="SMS">SMS (Demo Outbox)</option>
                              <option value="Email">Email (Demo Outbox)</option>
                            </select>
                          </div>
                        </div>

                        {contactPref === 'SMS' && (
                          <input
                            type="text"
                            value={citizenPhone}
                            onChange={(e) => setCitizenPhone(e.target.value)}
                            placeholder="Fictional demo phone (e.g., +91-9000000105)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                        )}
                        {contactPref === 'Email' && (
                          <input
                            type="email"
                            value={citizenEmail}
                            onChange={(e) => setCitizenEmail(e.target.value)}
                            placeholder="Fictional demo email (e.g., citizen@demo.invalid)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                        )}
                      </div>
                    )}

                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 text-amber-700" />
                        Limits of Anonymity (
                        <Link href="/privacy" className="underline">
                          Full Privacy Page
                        </Link>
                        )
                      </div>
                      <p>
                        • In Anonymous mode we store zero name/contact fields, but details in your description, photos, location, or timing may still identify you.
                      </p>
                      <p>
                        • If you lose your Secret Tracking Key, we cannot recover it or identify your case.
                      </p>
                      <p>
                        • Confidential identities may be accessed only by Admin with a logged investigation reason or legal requirement. False complaints may have consequences.
                      </p>
                    </div>
                  </div>
                )}

                {/* STEP 4: REVIEW & CONFIRM */}
                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">Review Before Submission</h3>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
                      <div>
                        <strong>Title:</strong> {title || `${serviceCategory} Report`}
                      </div>
                      <div>
                        <strong>Category &amp; Dept:</strong> {serviceCategory} •{' '}
                        {department || 'Auto-matched / General'}
                      </div>
                      <div>
                        <strong>Incident Date &amp; Location:</strong> {incidentDate} •{' '}
                        {locationDetail || 'Unspecified'}
                      </div>
                      <div>
                        <strong>Confidentiality:</strong> {confidentiality} ({contactPref})
                      </div>
                      <div>
                        <strong>Evidence Files:</strong> {evidenceFiles.length} file(s) attached
                      </div>
                      <div className="pt-1 text-slate-800">
                        <strong>Description:</strong> {description}
                      </div>
                    </div>

                    {/* Honeypot field hidden from human users */}
                    <input
                      type="text"
                      name="website_url"
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      className="sr-only"
                    />

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs font-semibold text-indigo-950">
                      <input
                        type="checkbox"
                        checked={confirmFictional}
                        onChange={(e) => setConfirmFictional(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-indigo-600"
                      />
                      <span>
                        I confirm this is fictional demo data. Do not submit real personal allegations, phone numbers, or IDs.
                      </span>
                    </label>
                  </div>
                )}

                {/* Wizard Footer Navigation */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={wizardStep === 1}
                    onClick={() => setWizardStep((p) => (p > 1 ? ((p - 1) as 1 | 2 | 3 | 4) : p))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" /> Back
                  </button>

                  {wizardStep < 4 ? (
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      Continue <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting || !confirmFictional}
                      className="rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                    >
                      {submitting ? 'Submitting Securely...' : 'Submit Grievance'}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* TRACKING WITH SECRET KEY */}
        {section === 'track' && (
          <div className="mx-auto max-w-3xl space-y-5">
            <form
              onSubmit={handleTrackLookup}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
            >
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Private Complaint Tracking (ID + Secret Key)
                </h2>
                <p className="text-xs text-slate-500">
                  Protected by rate limiting (max 5 attempts/minute per IP). Incorrect keys never reveal whether an ID exists.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="trk-id" className="block text-xs font-semibold text-slate-700">
                    Complaint ID *
                  </label>
                  <input
                    id="trk-id"
                    type="text"
                    required
                    value={trackCode}
                    onChange={(e) => setTrackCode(e.target.value)}
                    placeholder="JD-2026-XXXXXX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="trk-key" className="block text-xs font-semibold text-slate-700">
                    12-Character Secret Tracking Key *
                  </label>
                  <input
                    id="trk-key"
                    type="text"
                    required
                    value={trackKey}
                    onChange={(e) => setTrackKey(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={trackingLoading}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
              >
                {trackingLoading ? 'Verifying Key...' : 'Check Status & Messages'}
              </button>
            </form>

            {trackError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {trackError}
              </div>
            )}

            {trackedComplaint && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                  {DUE_PROCESS_CITIZEN_NOTICE}
                </div>

                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-indigo-600">
                      {trackedComplaint.complaint_code} • {trackedComplaint.service_category}
                    </div>
                    <h3 className="mt-0.5 text-lg font-extrabold text-slate-900">
                      {trackedComplaint.title}
                    </h3>
                    <div className="text-xs text-slate-500">
                      Confirmed Category: <strong>{trackedComplaint.final_category || 'Pending staff review'}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {trackedComplaint.isOverdue && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
                        <Clock className="h-3 w-3" /> {trackedComplaint.escalationLevel}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        STATUS_BADGE_MAP[trackedComplaint.status] || 'bg-slate-900 text-white'
                      }`}
                    >
                      {trackedComplaint.status}
                    </span>
                  </div>
                </div>

                {/* Status Progress Bar */}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {TIMELINE_STEPS.map((st, idx) => {
                    const activeIdx = TIMELINE_STEPS.indexOf(trackedComplaint.status);
                    const reached = activeIdx >= idx || trackedComplaint.status === 'Closed';
                    return (
                      <div key={st} className="text-center">
                        <div className={`h-2 rounded-full ${reached ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                        <span className="mt-1 block text-[10px] font-bold text-slate-600">{st}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
                  <div>
                    <strong>Next Steps &amp; Expected SLA:</strong> {trackedComplaint.nextStep}
                  </div>
                  {trackedComplaint.office_response && (
                    <div className="rounded bg-purple-50 p-2 text-purple-900">
                      <strong>Concerned Office Response (Right of Reply):</strong>{' '}
                      {trackedComplaint.office_response}
                    </div>
                  )}
                  {trackedComplaint.outcome && (
                    <div className="rounded bg-emerald-50 p-2 text-emerald-900">
                      <strong>Outcome:</strong> {trackedComplaint.outcome} — {trackedComplaint.outcome_reason}
                    </div>
                  )}
                  {trackedComplaint.resolution_note && (
                    <div className="text-slate-700">
                      <strong>Official Note:</strong> {trackedComplaint.resolution_note}
                    </div>
                  )}
                </div>

                {/* Anonymous Two-Way Follow-Up Messages */}
                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <h4 className="text-xs font-bold uppercase text-slate-700">
                    Two-Way Follow-Up Messages (Identity Protected)
                  </h4>
                  {(trackedComplaint.follow_ups || []).length === 0 ? (
                    <p className="text-xs text-slate-500">No messages exchanged yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {(trackedComplaint.follow_ups || []).map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl p-3 text-xs ${
                            m.senderRole === 'citizen'
                              ? 'bg-indigo-50 text-indigo-950'
                              : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          <div className="font-bold">
                            {m.senderName} • {new Date(m.created_at).toLocaleString()}
                          </div>
                          <p className="mt-1">{m.message}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleCitizenReply} className="flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Provide additional clarification or reply without exposing identity..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={replySending}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send Reply
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PUBLIC WORKS PROJECT EXPLORER (ANONYMIZED LINKED COUNT ONLY) */}
        {section === 'projects' && (
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-indigo-600">
                      {p.project_code} • {p.category}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{p.title}</h3>
                    <div className="text-xs text-slate-500">
                      {p.ward} • {p.officer_department}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      p.isFlagged ? 'bg-rose-100 text-rose-700' : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    {p.isFlagged ? 'Signals Flagged' : p.status}
                  </span>
                </div>

                <div className="flex justify-between text-xs text-slate-700">
                  <span>
                    Spend: <strong>{formatINR(p.spent_amount)}</strong> / {formatINR(p.approved_budget)} ({p.budgetUsedPercent}%)
                  </span>
                  <span>
                    Physical Work: <strong>{p.progress_percent}%</strong>
                  </span>
                </div>

                {p.redFlags[0] && (
                  <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    Review Signal: {p.redFlags[0].message}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="font-semibold text-slate-600">
                    Linked Grievances (Anonymized): {p.totalComplaintsCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectId(p.id);
                      setDepartment(p.officer_department);
                      setLocationDetail(p.ward);
                      setAcknowledgement(null);
                      setSection('submit');
                    }}
                    className="rounded-lg bg-indigo-50 px-3 py-1.5 font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    Report on This Work
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
