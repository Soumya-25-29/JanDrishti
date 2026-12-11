'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  Sparkles,
  Copy,
  Clock,
  Lock,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { api, formatINR } from '@/lib/api';
import {
  COMPLAINT_STATUSES,
  DUE_PROCESS_STAFF_BANNER,
  NEUTRAL_OUTCOMES,
  PS02_AI_CATEGORIES,
} from '@/lib/constants';
import type { Complaint, UserProfile } from '@/types';

interface Props {
  complaint: Complaint | null;
  currentUser: UserProfile;
  onClose: () => void;
  onUpdated: () => void;
}

function renderHighlightedText(text: string, keywords: string[] = []): React.ReactNode {
  if (!keywords || keywords.length === 0) return text;
  const escaped = keywords
    .filter(Boolean)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return text;

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, i) =>
    keywords.some((k) => k.toLowerCase() === part.toLowerCase()) ? (
      <mark key={i} className="rounded bg-indigo-100 px-1 font-semibold text-indigo-900">
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export default function ComplaintResolveModal({
  complaint,
  currentUser,
  onClose,
  onUpdated,
}: Props) {
  const [status, setStatus] = useState('Under Review');
  const [inspector, setInspector] = useState('');
  const [officeResponse, setOfficeResponse] = useState('');
  const [outcome, setOutcome] = useState('');
  const [outcomeReason, setOutcomeReason] = useState('');
  const [note, setNote] = useState('');
  const [manualPriority, setManualPriority] = useState('');
  const [priorityReason, setPriorityReason] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);

  // AI Confirm / Override state
  const [overrideCat, setOverrideCat] = useState<string>(PS02_AI_CATEGORIES[0]);
  const [overrideReason, setOverrideReason] = useState('');

  // PII Reveal state
  const [revealReason, setRevealReason] = useState('');
  const [revealedData, setRevealedData] = useState<{
    citizen_name: string;
    citizen_phone: string | null;
    rawDescription: string;
  } | null>(null);

  // Evidence Integrity Verify state
  const [verifyingEvidence, setVerifyingEvidence] = useState(false);
  const [evidenceCheck, setEvidenceCheck] = useState<
    Array<{
      id: string;
      storedSha256: string | null;
      computedSha256: string | null;
      verified: boolean;
      note: string;
    }>
  >([]);

  // Recusal state
  const [recusalReason, setRecusalReason] = useState('');

  // Follow-up message state
  const [followUpMsg, setFollowUpMsg] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (complaint) {
      setStatus(complaint.status || 'Under Review');
      setInspector(complaint.assigned_inspector || '');
      setOfficeResponse(complaint.office_response || '');
      setOutcome(complaint.outcome || '');
      setOutcomeReason(complaint.outcome_reason || '');
      setNote(complaint.resolution_note || '');
      setManualPriority('');
      setPriorityReason('');
      setProofFile(null);
      setOverrideCat(
        complaint.final_category ||
          complaint.aiClassification?.suggested_category ||
          PS02_AI_CATEGORIES[0]
      );
      setOverrideReason('');
      setRevealedData(null);
      setRevealReason('');
      setEvidenceCheck([]);
      setRecusalReason('');
      setFollowUpMsg('');
      setFeedback(null);
      setError(null);
    }
  }, [complaint]);

  if (!complaint) return null;

  const isAuditor = currentUser.role === 'auditor';
  const [liveAi, setLiveAi] = useState(complaint.aiClassification);
  const ai = liveAi || complaint.aiClassification;

  useEffect(() => {
    setLiveAi(complaint?.aiClassification || null);
  }, [complaint]);

  const handleRerunAi = async () => {
    setError(null);
    setFeedback(null);
    try {
      const res = await api.classifyText({
        description: complaint.description,
        issue_type: complaint.service_category || complaint.issue_type,
      });
      setLiveAi(res.classification);
      setOverrideCat(res.classification.suggested_category);
      setFeedback(
        `Live AI re-classified as "${res.classification.suggested_category}" (${Math.round(res.classification.confidence * 100)}%).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI re-classification failed');
    }
  };

  const handleConfirmOrOverrideAi = async (isOverride: boolean) => {
    setError(null);
    setFeedback(null);
    try {
      const targetCat = isOverride
        ? overrideCat
        : ai?.suggested_category || PS02_AI_CATEGORIES[4];
      await api.aiReviewComplaint(complaint.id, {
        final_category: targetCat,
        overridden: isOverride,
        override_reason: isOverride ? overrideReason : undefined,
      });
      setFeedback(
        isOverride
          ? `Category overridden to "${targetCat}" and logged.`
          : `Confirmed "${targetCat}" and logged.`
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI review save failed');
    }
  };

  const handleDuplicateDecision = async (
    relatedId: string,
    decision: 'confirmed' | 'related' | 'dismissed'
  ) => {
    setError(null);
    setFeedback(null);
    try {
      await api.duplicateReviewComplaint(complaint.id, { related_id: relatedId, decision });
      setFeedback(`Duplicate review (${decision}) logged.`);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log duplicate decision');
    }
  };

  const handleRevealPii = async (scope: 'text_pii' | 'identity') => {
    setError(null);
    try {
      const data = await api.revealComplaintPii(complaint.id, {
        reason: revealReason,
        scope,
      });
      setRevealedData(data);
      setFeedback(`PII reveal (${scope}) recorded to immutable audit log.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reveal rejected');
    }
  };

  const handleVerifyEvidence = async () => {
    setVerifyingEvidence(true);
    setError(null);
    try {
      const res = await api.verifyComplaintEvidence(complaint.id);
      setEvidenceCheck(res.results);
      setFeedback('Evidence SHA-256 verification completed and audit logged.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evidence check failed');
    } finally {
      setVerifyingEvidence(false);
    }
  };

  const handleRecuseSelf = async () => {
    setError(null);
    try {
      const res = await api.recuseComplaint(complaint.id, recusalReason);
      setFeedback(res.message);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recusal failed');
    }
  };

  const handleSendFollowUp = async () => {
    if (followUpMsg.trim().length < 3) return;
    setError(null);
    try {
      await api.sendFollowUp(complaint.id, { message: followUpMsg.trim() });
      setFollowUpMsg('');
      setFeedback('Follow-up question sent to complainant (protected track thread).');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send follow-up');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('status', status);
      fd.append('assigned_inspector', inspector);
      fd.append('office_response', officeResponse);
      if (outcome) fd.append('outcome', outcome);
      if (outcomeReason) fd.append('outcome_reason', outcomeReason);
      fd.append('resolution_note', note);
      if (manualPriority) {
        fd.append('manual_priority', manualPriority);
        fd.append('priority_override_reason', priorityReason || 'Officer review');
      }
      if (proofFile) {
        fd.append('resolution_photo', proofFile);
      }
      await api.updateComplaint(complaint.id, fd);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update case');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-indigo-700">
                {complaint.complaint_code} • {complaint.service_category}
              </span>
              {complaint.isOverdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                  <Clock className="h-3 w-3" /> {complaint.escalationLevel}
                </span>
              )}
              {complaint.recusalApplied && (
                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-800">
                  Recusal Applied
                </span>
              )}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">{complaint.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close case detail"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-800">
            <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5 text-amber-600" />
            {DUE_PROCESS_STAFF_BANNER}
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              {feedback}
            </div>
          )}

          {/* INCIDENT + PII MASKING */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Reporter:{' '}
                <strong className="text-slate-900">
                  {revealedData ? revealedData.citizen_name : complaint.citizen_name}
                </strong>
                {(revealedData?.citizen_phone || complaint.citizen_phone) &&
                  ` (${revealedData ? revealedData.citizen_phone : complaint.citizen_phone})`}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                <Lock className="h-3 w-3" />
                {complaint.confidentiality_mode} • {complaint.contact_preference}
              </span>
            </div>

            <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
              <span>Dept: {complaint.department_involved}</span>
              <span>Location: {complaint.location_detail}</span>
              <span>Incident Date: {complaint.incident_date}</span>
              {complaint.amount_demanded ? (
                <span className="font-bold text-rose-700">
                  Amount Demanded: {formatINR(complaint.amount_demanded)}
                </span>
              ) : null}
            </div>

            <p className="text-sm leading-relaxed text-slate-800">
              {revealedData
                ? revealedData.rawDescription
                : renderHighlightedText(complaint.description, ai?.top_keywords)}
            </p>

            {complaint.distance_from_site_meters !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                <MapPin className="h-3.5 w-3.5" />
                GPS Check: {complaint.distance_from_site_meters}m from linked site
              </div>
            )}

            {complaint.credibilitySignal && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  complaint.credibilitySignal.badgeTone === 'rose'
                    ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
                    : complaint.credibilitySignal.badgeTone === 'amber'
                      ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                      : complaint.credibilitySignal.badgeTone === 'emerald'
                        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                        : 'bg-slate-100 text-slate-700'
                }`}
              >
                {complaint.credibilitySignal.status}: {complaint.credibilitySignal.label}
              </div>
            )}

            {!isAuditor && (complaint.hasMaskedPii || complaint.confidentiality_mode === 'confidential') && !revealedData && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs">
                <input
                  type="text"
                  value={revealReason}
                  onChange={(e) => setRevealReason(e.target.value)}
                  placeholder="Typed audit reason to reveal masked PII / identity..."
                  className="flex-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleRevealPii('text_pii')}
                  className="inline-flex items-center gap-1 rounded bg-amber-700 px-2.5 py-1 font-bold text-white hover:bg-amber-800"
                >
                  <Eye className="h-3 w-3" /> Reveal Text PII
                </button>
                {currentUser.role === 'admin' && complaint.confidentiality_mode === 'confidential' && (
                  <button
                    type="button"
                    onClick={() => handleRevealPii('identity')}
                    className="rounded bg-rose-700 px-2.5 py-1 font-bold text-white hover:bg-rose-800"
                  >
                    Admin Reveal Identity
                  </button>
                )}
              </div>
            )}
          </div>

          {/* PRIORITY & CONTEXT SIGNALS */}
          <div className="grid gap-4 sm:grid-cols-2">
            {complaint.priority && (
              <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase text-slate-700">
                    Computed Priority Score
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-extrabold ${
                      complaint.priority.level === 'High'
                        ? 'bg-rose-100 text-rose-800'
                        : complaint.priority.level === 'Medium'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {complaint.priority.level} ({complaint.priority.score})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {complaint.priority.reasons.map((r, idx) => (
                    <span key={idx} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {complaint.contextSignals && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between font-bold text-rose-900">
                  <span>Project Context Signals</span>
                  <span className="text-[10px] uppercase text-rose-700">
                    {complaint.contextSignals.disclaimer}
                  </span>
                </div>
                <div className="font-semibold text-slate-900">
                  {complaint.contextSignals.project_code} — {complaint.contextSignals.project_title}
                </div>
                <div className="text-slate-700">
                  Spend: {formatINR(complaint.contextSignals.spent_amount)} /{' '}
                  {formatINR(complaint.contextSignals.approved_budget)} (
                  {complaint.contextSignals.budgetUsedPercent}%) • Work:{' '}
                  {complaint.contextSignals.progress_percent}%
                </div>
                <div className="text-slate-600">
                  Linked grievances: {complaint.contextSignals.linkedComplaints30d} (30d) •{' '}
                  {complaint.contextSignals.linkedComplaints90d} (90d)
                </div>
                {complaint.contextSignals.redFlags[0] && (
                  <div className="font-semibold text-rose-700">
                    Signal: {complaint.contextSignals.redFlags[0].message}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* AI SUGGESTION + HUMAN CONFIRM / OVERRIDE */}
          {ai && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-indigo-950">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  AI Suggested: {ai.suggested_category}
                  {ai.needs_human_review && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      Needs Human Review ({ai.script_detected})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-800">
                    {Math.round(ai.confidence * 100)}% confidence
                  </span>
                  <button
                    type="button"
                    onClick={handleRerunAi}
                    className="rounded border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    Re-run AI
                  </button>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-indigo-600"
                  style={{ width: `${Math.round(ai.confidence * 100)}%` }}
                />
              </div>

              {complaint.final_category && (
                <div className="font-bold text-emerald-800">
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                  Confirmed by {complaint.confirmed_by}: {complaint.final_category}{' '}
                  {complaint.overridden ? `(Overridden: ${complaint.override_reason})` : ''}
                </div>
              )}

              {!isAuditor && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleConfirmOrOverrideAi(false)}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-700"
                  >
                    Confirm AI Category
                  </button>
                  <select
                    value={overrideCat}
                    onChange={(e) => setOverrideCat(e.target.value)}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {PS02_AI_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Override reason..."
                    className="min-w-[140px] flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmOrOverrideAi(true)}
                    className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100"
                  >
                    Override
                  </button>
                </div>
              )}
            </div>
          )}

          {/* RELATED / DUPLICATE COMPLAINTS */}
          {complaint.relatedComplaints && complaint.relatedComplaints.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-950">
                <Copy className="h-4 w-4 text-amber-700" />
                Related &amp; Duplicate Detection ({complaint.relatedComplaints.length})
              </div>
              {complaint.relatedComplaints.map((rel) => (
                <div
                  key={rel.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5 ring-1 ring-amber-200"
                >
                  <div className="flex-1">
                    <span className="font-bold text-slate-900">
                      {rel.complaint_code} • {rel.relationLabel} ({rel.similarityPercent}%)
                    </span>
                    <div className="text-[11px] text-slate-600">{rel.reason}</div>
                    <div className="text-[11px] text-slate-500">
                      Staff review: <strong>{rel.reviewStatus}</strong>
                    </div>
                  </div>
                  {!isAuditor && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicateDecision(rel.id, 'confirmed')}
                        className="rounded bg-amber-600 px-2 py-1 font-bold text-white hover:bg-amber-700"
                      >
                        Link Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateDecision(rel.id, 'related')}
                        className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-700"
                      >
                        Related
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateDecision(rel.id, 'dismissed')}
                        className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-500"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* EVIDENCE FILES & SHA-256 VERIFICATION */}
          {(complaint.evidence_items?.length || 0) > 0 && (
            <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-slate-800">
                  Evidence Files ({complaint.evidence_items?.length})
                </span>
                <button
                  type="button"
                  onClick={handleVerifyEvidence}
                  disabled={verifyingEvidence}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-indigo-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {verifyingEvidence ? 'Hashing...' : 'Verify Integrity (SHA-256)'}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {complaint.evidence_items?.map((ev) => {
                  const res = evidenceCheck.find((r) => r.id === ev.id);
                  const isPdf = ev.mime === 'application/pdf' || ev.url.toLowerCase().includes('.pdf');
                  return (
                    <div key={ev.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                      {isPdf ? (
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block font-bold text-indigo-700 underline"
                        >
                          Open Attached PDF Evidence →
                        </a>
                      ) : (
                        <img src={ev.url} alt="Evidence" className="h-32 w-full rounded object-cover" />
                      )}
                      {ev.sha256 && (
                        <div className="truncate font-mono text-[10px] text-slate-500">
                          SHA-256: {ev.sha256}
                        </div>
                      )}
                      {res && (
                        <div
                          className={`rounded px-2 py-1 text-[11px] font-bold ${
                            res.verified ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {res.verified ? 'PASS' : 'FAIL'}: {res.note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TWO-WAY MESSAGES */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2.5">
            <h4 className="font-bold uppercase text-slate-700">Two-Way Case Messages</h4>
            {(complaint.follow_ups || []).map((m) => (
              <div key={m.id} className="rounded-lg bg-slate-50 p-2.5">
                <strong>{m.senderName}</strong> ({m.senderRole}): {m.message}
              </div>
            ))}
            {!isAuditor && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={followUpMsg}
                  onChange={(e) => setFollowUpMsg(e.target.value)}
                  placeholder="Ask complainant for clarification without exposing identity..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSendFollowUp}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white"
                >
                  <Send className="h-3 w-3" /> Send
                </button>
              </div>
            )}
          </div>

          {/* RIGHT OF REPLY, CASE STAGE, OUTCOME & RECUSAL FORM */}
          {isAuditor ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-semibold text-slate-600">
              Auditor role is strictly read-only. You can inspect cases, audit logs, and verify evidence integrity, but cannot alter case outcomes.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Case Stage</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {COMPLAINT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">Assigned Owner</label>
                  <input
                    type="text"
                    value={inspector}
                    onChange={(e) => setInspector(e.target.value)}
                    placeholder={currentUser.name}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Override Priority (Optional)
                  </label>
                  <select
                    value={manualPriority}
                    onChange={(e) => setManualPriority(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Keep Computed ({complaint.priority?.level})</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              {manualPriority && (
                <input
                  type="text"
                  value={priorityReason}
                  onChange={(e) => setPriorityReason(e.target.value)}
                  placeholder="Reason for overriding computed priority..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Concerned Office Explanation (Right of Reply — recorded before adverse outcome)
                </label>
                <textarea
                  rows={2}
                  value={officeResponse}
                  onChange={(e) => setOfficeResponse(e.target.value)}
                  placeholder="Record the concerned office or engineer explanation..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Neutral Outcome Code (Required for Resolved / Closed)
                  </label>
                  <select
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Not concluded yet</option>
                    {NEUTRAL_OUTCOMES.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Outcome Justification (Required if Outcome set)
                  </label>
                  <input
                    type="text"
                    value={outcomeReason}
                    onChange={(e) => setOutcomeReason(e.target.value)}
                    placeholder="Written evidentiary reason..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Public Status Note &amp; Next Steps
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Visible to complainant on secure tracker..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Inspection / Closure Attachment (JPG, PNG, or PDF — Optional)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>

              {/* Declare Conflict / Recusal Box */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 p-3 text-xs">
                <input
                  type="text"
                  value={recusalReason}
                  onChange={(e) => setRecusalReason(e.target.value)}
                  placeholder="Conflict of interest? Type reason to recuse & escalate..."
                  className="flex-1 rounded border border-purple-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleRecuseSelf}
                  className="rounded-lg bg-purple-700 px-3 py-1.5 font-bold text-white hover:bg-purple-800"
                >
                  Declare Conflict &amp; Recuse
                </button>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Writes entry to SHA-256 audit chain
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {saving ? 'Updating...' : 'Save Action & Update Citizen App'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
