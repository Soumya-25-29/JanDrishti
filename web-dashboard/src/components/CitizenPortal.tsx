'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  ChevronDown,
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

const LOCAL_SERVICE_HINTS: Array<{ category: string; words: string[] }> = [
  { category: 'Police & Law Enforcement', words: ['police', 'fir', 'thana', 'constable', 'traffic', 'challan', 'passport', 'patrol', 'lockup'] },
  { category: 'Land & Revenue', words: ['land', 'patta', 'mutation', 'tehsil', 'tahsildar', 'registry', 'revenue', 'plot', 'caste', 'income certificate', 'domicile', 'ror'] },
  { category: 'Transport & RTO', words: ['rto', 'driving license', 'licence', 'license', 'vehicle', 'permit', 'transport', 'bus', 'auto'] },
  { category: 'Ration & Welfare Schemes', words: ['ration', 'pds', 'dealer', 'rice', 'wheat', 'kerosene', 'pension', 'awas', 'welfare', 'subsidy', 'scheme', 'grain'] },
  { category: 'Electricity', words: ['electricity', 'electric', 'power', 'current', 'bijli', 'transformer', 'voltage', 'meter', 'outage', 'blackout', 'streetlight', 'wire'] },
  { category: 'Water & Sanitation', words: ['water', 'pani', 'pipeline', 'pipe', 'tank', 'tap', 'borewell', 'handpump', 'sewage', 'sewer', 'drain', 'drainage', 'sanitation', 'toilet', 'leak'] },
  { category: 'Health', words: ['hospital', 'clinic', 'doctor', 'medicine', 'tablet', 'phc', 'ambulance', 'nurse', 'medical', 'health', 'patient', 'injection'] },
  { category: 'Education', words: ['school', 'college', 'teacher', 'classroom', 'scholarship', 'student', 'textbook', 'exam', 'hostel'] },
  { category: 'Municipal & Urban Services', words: ['garbage', 'trash', 'waste', 'municipal', 'corporation', 'sweeping', 'mosquito', 'birth certificate', 'death certificate', 'property tax'] },
  { category: 'Public Works & Roads', words: ['road', 'highway', 'asphalt', 'bitumen', 'footpath', 'pothole', 'culvert', 'bridge', 'pwd', 'construction', 'street repair'] },
];

function detectServiceCategoryLocally(text: string): { category: string; autoDetected: boolean } {
  const lower = text.toLowerCase();
  let bestCat = '';
  let bestHits = 0;
  for (const rule of LOCAL_SERVICE_HINTS) {
    let hits = 0;
    for (const w of rule.words) {
      if (lower.includes(w)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestCat = rule.category;
    }
  }
  return bestHits > 0
    ? { category: bestCat, autoDetected: true }
    : { category: SERVICE_CATEGORIES[0], autoDetected: false };
}

export default function CitizenPortal({ currentUser, onOpenAuth, onLogout }: Props) {
  const [section, setSection] = useState<'home' | 'submit' | 'track' | 'projects'>('home');
  const [showMoreFields, setShowMoreFields] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [publicSummary, setPublicSummary] = useState<{
    totalProjects: number;
    totalApprovedBudget: number;
    totalSpentAmount: number;
    openComplaintsCount: number;
    resolvedComplaintsCount: number;
  } | null>(null);

  // Incident state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [serviceCategory, setServiceCategory] = useState<string>(SERVICE_CATEGORIES[0]);
  const [manualCategoryLock, setManualCategoryLock] = useState(false);
  const [aiCategoryHint, setAiCategoryHint] = useState<{
    category: string;
    keywords: string[];
  } | null>(null);
  const [department, setDepartment] = useState('');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [locationDetail, setLocationDetail] = useState('');
  const [namedOfficial, setNamedOfficial] = useState('');
  const [amountDemanded, setAmountDemanded] = useState('');
  const [projectId, setProjectId] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Evidence files (up to 5)
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);

  // Privacy & confidentiality
  const [confidentiality, setConfidentiality] = useState<'anonymous' | 'confidential' | 'identified'>(
    'anonymous'
  );
  const [contactPref, setContactPref] = useState<'Portal Only' | 'SMS' | 'Email'>('Portal Only');
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [citizenEmail, setCitizenEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');

  // Precheck helper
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
    service_category?: string;
    status: string;
    submittedAt: string;
    nextStep: string;
    slaTargetResolutionDays: number;
    confidentialityMode: string;
    dueProcessNotice: string;
  } | null>(null);

  // Tracking tab state (Complaint ID only)
  const [trackCode, setTrackCode] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState<Complaint | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const precheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const runPrecheck = async (textOverride?: string) => {
    const desc = (textOverride ?? description).trim();
    if (!desc && !department.trim() && !locationDetail.trim()) return;

    if (!manualCategoryLock && desc) {
      const local = detectServiceCategoryLocally(desc);
      if (local.autoDetected) {
        setServiceCategory(local.category);
        setAiCategoryHint({ category: local.category, keywords: [] });
      }
    }

    try {
      const res = await api.precheckComplaint({
        description: desc,
        department: department.trim(),
        location: locationDetail.trim(),
      });
      setPiiWarnings(res.piiDetected);
      setSuggestedProj(res.suggestedProject);
      if (
        !manualCategoryLock &&
        res.suggestedServiceCategory?.auto_detected &&
        res.suggestedServiceCategory.service_category
      ) {
        setServiceCategory(res.suggestedServiceCategory.service_category);
        setAiCategoryHint({
          category: res.suggestedServiceCategory.service_category,
          keywords: res.suggestedServiceCategory.matched_keywords || [],
        });
      }
    } catch {
      // Optional helper; local detection still active
    }
  };

  const handleDescriptionChange = (val: string) => {
    setDescription(val);
    if (!manualCategoryLock) {
      const local = detectServiceCategoryLocally(val);
      if (local.autoDetected) {
        setServiceCategory(local.category);
        setAiCategoryHint({ category: local.category, keywords: [] });
      } else if (!val.trim()) {
        setAiCategoryHint(null);
      }
    }
    if (precheckTimerRef.current) clearTimeout(precheckTimerRef.current);
    if (val.trim().length >= 4) {
      precheckTimerRef.current = setTimeout(() => {
        runPrecheck(val);
      }, 400);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!description.trim()) {
      setFormError('Please describe the incident before submitting.');
      return;
    }
    const maxAllowed = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    if (incidentDate && incidentDate > maxAllowed) {
      setFormError('Incident date cannot be in the future.');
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

      // Reset inputs
      setTitle('');
      setDescription('');
      setEvidenceFiles([]);
      setAiCategoryHint(null);
      setManualCategoryLock(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Complaint submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackLookup = async (e?: React.FormEvent, codeOverride?: string) => {
    if (e) e.preventDefault();
    const targetCode = (codeOverride ?? trackCode).trim();
    if (!targetCode) return;
    setTrackError(null);
    setTrackingLoading(true);
    try {
      const res = await api.trackComplaintByCode(targetCode);
      setTrackedComplaint(res.complaint);
    } catch (err) {
      setTrackedComplaint(null);
      setTrackError(err instanceof Error ? err.message : 'Complaint ID not found.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCitizenReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedComplaint || !replyText.trim()) return;
    setReplySending(true);
    try {
      await api.sendFollowUp(trackedComplaint.id, {
        message: replyText.trim(),
        complaint_code: trackedComplaint.complaint_code,
      });
      setReplyText('');
      await handleTrackLookup(undefined, trackedComplaint.complaint_code);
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
                Report public service issues safely and track progress with your Complaint ID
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
            { id: 'track', label: 'Track Complaint' },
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
                    Describe what happened and AI automatically assigns the matching category. Attach optional evidence and choose Anonymous, Confidential, or Identified reporting.
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-700">
                  Open Simple Form <ChevronRight className="h-4 w-4" />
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
                    Enter your Complaint ID (<code className="font-mono">JD-2026-XXXXXX</code>) to view live progress, next steps, and send follow-up replies.
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  Track Status <ChevronRight className="h-4 w-4" />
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
                    Aggregate Public Transparency Snapshot
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Individual complaints remain private &amp; accessible only by Complaint ID
                  </span>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="font-semibold text-slate-500">Monitored Works</div>
                    <div className="mt-1 text-xl font-extrabold text-slate-900">
                      {publicSummary.totalProjects}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="font-semibold text-slate-500">Approved Budget</div>
                    <div className="mt-1 text-xl font-extrabold text-indigo-700">
                      {formatINR(publicSummary.totalApprovedBudget)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="font-semibold text-slate-500">Reported Spend</div>
                    <div className="mt-1 text-xl font-extrabold text-slate-900">
                      {formatINR(publicSummary.totalSpentAmount)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="font-semibold text-slate-500">Resolved Grievances</div>
                    <div className="mt-1 text-xl font-extrabold text-emerald-700">
                      {publicSummary.resolvedComplaintsCount}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* SIMPLE SINGLE-SCREEN SUBMISSION FORM */}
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

                <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-950">
                  <strong>Save your Complaint ID to track live progress anytime:</strong>
                  <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white p-3.5 ring-1 ring-indigo-200">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500">Complaint ID</div>
                      <div className="mt-0.5 font-mono text-lg font-extrabold text-indigo-700">
                        {acknowledgement.complaint_code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(acknowledgement.complaint_code, 'Complaint ID')}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                      aria-label="Copy Complaint ID"
                    >
                      <Copy className="h-4 w-4" />
                      Copy
                    </button>
                  </div>
                  {copiedMsg && (
                    <div className="mt-2 font-bold text-emerald-700">{copiedMsg}!</div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
                  <div>
                    <strong>Category:</strong> {acknowledgement.service_category || serviceCategory}
                  </div>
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
                      handleTrackLookup(undefined, acknowledgement.complaint_code);
                    }}
                    className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    Track Status Now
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
                    Submit Another
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
              >
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Submit a Complaint</h2>
                  <p className="text-xs text-slate-500">
                    Simply describe what happened—AI automatically picks the service category for you.
                  </p>
                </div>

                {formError && (
                  <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {formError}
                  </div>
                )}

                {/* 1. INCIDENT DESCRIPTION + AI AUTO CATEGORY */}
                <div>
                  <label htmlFor="cmp-desc" className="block text-xs font-bold text-slate-700">
                    Incident Description *
                  </label>
                  <textarea
                    id="cmp-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => handleDescriptionChange(e.target.value)}
                    onBlur={() => runPrecheck()}
                    placeholder="Describe what happened (e.g., Traffic officer asked for extra cash, or Hospital medicine counter closed, or Road resurfacing incomplete)..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  {aiCategoryHint && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-900">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                        AI Auto-Assigned Category: <strong>{aiCategoryHint.category}</strong>
                        {aiCategoryHint.keywords.length > 0 &&
                          ` (${aiCategoryHint.keywords.join(', ')})`}
                      </span>
                      {manualCategoryLock && (
                        <button
                          type="button"
                          onClick={() => {
                            setManualCategoryLock(false);
                            runPrecheck();
                          }}
                          className="font-bold text-indigo-700 underline"
                        >
                          Use AI Pick
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {piiWarnings.length > 0 && confidentiality !== 'identified' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <div className="font-bold">
                      Whistleblower PII Guard: Detected {piiWarnings.map((p) => p.type).join(', ')} in description
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDescription((d) => maskTextLocally(d));
                        setPiiWarnings([]);
                      }}
                      className="mt-2 rounded-lg bg-rose-700 px-3 py-1 font-bold text-white hover:bg-rose-800"
                    >
                      One-Click Mask Sensitive Details
                    </button>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cmp-cat" className="block text-xs font-semibold text-slate-700">
                      Service Category *
                    </label>
                    <select
                      id="cmp-cat"
                      value={serviceCategory}
                      onChange={(e) => {
                        setManualCategoryLock(true);
                        setServiceCategory(e.target.value);
                      }}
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
                    <label htmlFor="cmp-proj" className="block text-xs font-semibold text-slate-700">
                      Related Public Project (Optional)
                    </label>
                    <select
                      id="cmp-proj"
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Auto-match if applicable</option>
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
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline"
                      >
                        <Sparkles className="h-3 w-3" />
                        Link {suggestedProj.project_code}? Click here
                      </button>
                    )}
                  </div>
                </div>

                {/* EVIDENCE + GPS (COMPACT ROW) */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Evidence Files (Optional · JPG / PNG / PDF, max 5)
                    </label>
                    <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-indigo-400">
                      <Upload className="h-4 w-4 text-indigo-600" />
                      {evidenceFiles.length > 0
                        ? `${evidenceFiles.length} file(s) selected`
                        : 'Attach Photo / PDF'}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,application/pdf"
                        onChange={(e) => handleFilesSelected(e.target.files)}
                        className="hidden"
                      />
                    </label>
                    {evidenceFiles.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {evidenceFiles.map((f, idx) => (
                          <button
                            key={`${f.name}-${idx}`}
                            type="button"
                            onClick={() => setEvidenceFiles(evidenceFiles.filter((_, i) => i !== idx))}
                            className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                          >
                            {f.name} ✕
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Location GPS (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={handleGetGps}
                      className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {coords
                        ? `Tagged (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
                        : 'Tag Device GPS'}
                    </button>
                  </div>
                </div>

                {/* PRIVACY CHOICE */}
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-800">Privacy Choice</label>
                  <div className="grid gap-2 sm:grid-cols-3 text-xs">
                    {[
                      { id: 'anonymous', title: 'Anonymous', desc: 'Zero personal details stored' },
                      { id: 'confidential', title: 'Confidential', desc: 'Hidden from regular officers' },
                      { id: 'identified', title: 'Identified', desc: 'Name visible to officer' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setConfidentiality(opt.id as 'anonymous' | 'confidential' | 'identified');
                          if (opt.id === 'anonymous') setContactPref('Portal Only');
                        }}
                        className={`rounded-xl border p-2.5 text-left ${
                          confidentiality === opt.id
                            ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="font-bold text-slate-900">{opt.title}</div>
                        <div className="text-[11px] text-slate-600">{opt.desc}</div>
                      </button>
                    ))}
                  </div>

                  {confidentiality !== 'anonymous' && (
                    <div className="grid gap-2.5 sm:grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <input
                        type="text"
                        value={citizenName}
                        onChange={(e) => setCitizenName(e.target.value)}
                        placeholder="Your Name (Optional)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <select
                        value={contactPref}
                        onChange={(e) => setContactPref(e.target.value as 'Portal Only' | 'SMS' | 'Email')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      >
                        <option value="Portal Only">Portal Updates</option>
                        <option value="SMS">SMS</option>
                        <option value="Email">Email</option>
                      </select>
                      {contactPref !== 'Portal Only' && (
                        <input
                          type={contactPref === 'Email' ? 'email' : 'text'}
                          value={contactPref === 'Email' ? citizenEmail : citizenPhone}
                          onChange={(e) =>
                            contactPref === 'Email'
                              ? setCitizenEmail(e.target.value)
                              : setCitizenPhone(e.target.value)
                          }
                          placeholder={contactPref === 'Email' ? 'Email address' : 'Phone number'}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                      )}
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500">
                    Note: Even in Anonymous mode, specifics in text or photos could identify you.{' '}
                    <Link href="/privacy" className="font-semibold text-indigo-700 underline">
                      Read privacy limits
                    </Link>
                  </p>
                </div>

                {/* COLLAPSIBLE OPTIONAL FIELDS */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowMoreFields(!showMoreFields)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-indigo-700"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${showMoreFields ? 'rotate-180' : ''}`}
                    />
                    {showMoreFields ? 'Hide optional details' : 'Add optional details (Title, Office, Date, Official, Amount)'}
                  </button>

                  {showMoreFields && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Short Title (optional)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="date"
                        max={new Date().toISOString().slice(0, 10)}
                        value={incidentDate}
                        onChange={(e) => setIncidentDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="Department / Office (optional)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={locationDetail}
                        onChange={(e) => setLocationDetail(e.target.value)}
                        placeholder="Ward / District / Location (optional)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={namedOfficial}
                        onChange={(e) => setNamedOfficial(e.target.value)}
                        placeholder="Named Official (triggers conflict recusal)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        value={amountDemanded}
                        onChange={(e) => setAmountDemanded(e.target.value)}
                        placeholder="Amount Demanded ₹ (optional)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Honeypot anti-spam trap */}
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

                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {submitting ? 'Submitting...' : 'Submit Complaint'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* TRACKING BY COMPLAINT ID ONLY */}
        {section === 'track' && (
          <div className="mx-auto max-w-3xl space-y-5">
            <form
              onSubmit={(e) => handleTrackLookup(e)}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
            >
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Track Complaint Status</h2>
                <p className="text-xs text-slate-500">
                  Enter your Complaint ID (for example <code className="font-mono">JD-2026-XXXXXX</code>) to check live status and reply to officers.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="trk-id"
                  type="text"
                  required
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="Enter Complaint ID (e.g., JD-2026-XXXXXX)"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                />
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {trackingLoading ? 'Checking...' : 'Track Status'}
                </button>
              </div>
            </form>

            {trackError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {trackError}
              </div>
            )}

            {trackedComplaint && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                  <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5 text-amber-600" />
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

                {/* Two-Way Follow-Up Messages */}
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
                      placeholder="Send additional info or reply to officer..."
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

        {/* PUBLIC WORKS PROJECT EXPLORER */}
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
