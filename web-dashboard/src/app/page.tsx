'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  IndianRupee,
  FolderKanban,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Search,
  MapPin,
  Eye,
  LogOut,
  History,
  Sparkles,
  Copy,
  Clock,
  Users,
  Bell,
  CheckCircle2,
  FastForward,
  RotateCcw,
} from 'lucide-react';
import { api, formatINR, getStoredToken, setStoredToken } from '@/lib/api';
import {
  COMPLAINT_STATUSES,
  DUE_PROCESS_STAFF_BANNER,
  PS02_AI_CATEGORIES,
  STATUS_BADGE_MAP,
} from '@/lib/constants';
import type { AnalyticsResponse, Complaint, Project, UserProfile } from '@/types';
import ProjectDetailModal from '@/components/ProjectDetailModal';
import CreateProjectModal from '@/components/CreateProjectModal';
import ComplaintResolveModal from '@/components/ComplaintResolveModal';
import AuthGateModal from '@/components/AuthGateModal';

type StaffTab = 'overview' | 'complaints' | 'projects' | 'audit' | 'outbox';

const STAFF_ROLES = new Set(['officer', 'supervisor', 'admin', 'auditor']);
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

export default function HomePage() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeTab, setActiveTab] = useState<StaffTab>('complaints');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [apiMode, setApiMode] = useState<string>('...');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Project filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  // Complaint filters
  const [complaintStatusFilter, setComplaintStatusFilter] = useState('All');
  const [complaintAiFilter, setComplaintAiFilter] = useState('All');
  const [complaintSearch, setComplaintSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

  // Audit viewer filters & verification
  const [auditActorFilter, setAuditActorFilter] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [chainResult, setChainResult] = useState<{
    verified: boolean;
    totalLogs: number;
    hashedLogsChecked: number;
    legacyCount: number;
    firstBrokenEntryId: string | null;
    checkedAt: string;
  } | null>(null);
  const [retentionResult, setRetentionResult] = useState<string | null>(null);
  const [slaNotice, setSlaNotice] = useState<string | null>(null);

  // Modals
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);

  const handleLogout = useCallback(async (reason?: string) => {
    try {
      await api.logout(reason);
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken(null);
    setCurrentUser(null);
    setAnalytics(null);
    setComplaints([]);
  }, []);

  // Verify saved session on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .me()
      .then((res) => setCurrentUser(res.user))
      .catch(() => setStoredToken(null))
      .finally(() => setAuthChecking(false));
  }, []);

  // Auto-logout staff sessions after 30 minutes of inactivity
  useEffect(() => {
    if (!currentUser || !STAFF_ROLES.has(currentUser.role)) return undefined;

    let timer = window.setTimeout(() => {
      handleLogout('Auto-logout after 30 minutes of inactivity');
    }, INACTIVITY_TIMEOUT_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        handleLogout('Auto-logout after 30 minutes of inactivity');
      }, INACTIVITY_TIMEOUT_MS);
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('click', resetTimer);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('click', resetTimer);
    };
  }, [currentUser, handleLogout]);

  const isStaff = Boolean(currentUser && STAFF_ROLES.has(currentUser.role));

  const fetchStaffDashboard = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    setError(null);
    try {
      const [healthRes, analyticsRes, projectsRes, complaintsRes] = await Promise.all([
        api.health(),
        api.getAnalytics(),
        api.getProjects({ category: categoryFilter, search, flaggedOnly }),
        api.getComplaints({
          status: complaintStatusFilter,
          aiCategory: complaintAiFilter,
          overdueOnly,
          duplicatesOnly,
          search: complaintSearch,
        }),
      ]);
      setApiMode(healthRes.mode);
      setAnalytics(analyticsRes);
      setProjects(projectsRes.projects);
      setComplaints(complaintsRes.complaints);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff dashboard');
    } finally {
      setLoading(false);
    }
  }, [
    isStaff,
    categoryFilter,
    search,
    flaggedOnly,
    complaintStatusFilter,
    complaintAiFilter,
    overdueOnly,
    duplicatesOnly,
    complaintSearch,
  ]);

  useEffect(() => {
    if (isStaff) {
      fetchStaffDashboard();
    }
  }, [isStaff, fetchStaffDashboard]);

  const handleSimulateSla = async (addDays: number, reset = false) => {
    setError(null);
    setSlaNotice(null);
    try {
      const res = await api.simulateSla({ addDays, reset });
      setSlaNotice(res.message);
      await fetchStaffDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to shift SLA clock');
    }
  };

  const handleVerifyChain = async () => {
    setError(null);
    try {
      const res = await api.verifyAuditChain();
      setChainResult(res.verification);
      await fetchStaffDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chain verification failed');
    }
  };

  const handleRetentionDryRun = async () => {
    setError(null);
    try {
      const res = await api.retentionDryRun();
      setRetentionResult(
        `Dry-run complete: ${res.eligibleIdentityPurge} closed case(s) eligible for 6m identity purge, ${res.eligibleEvidenceDelete} evidence file(s) eligible at 24m, ${res.auditLogsTotalPreserved} audit logs preserved (5y policy).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retention check failed');
    }
  };

  if (authChecking) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm font-semibold text-slate-500">
        Verifying session...
      </div>
    );
  }

  // Unauthenticated or non-staff users see strictly the Govt Officer Login & Register Portal
  if (!isStaff || !currentUser) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">
                  JanDrishti Government Officer Portal
                </h1>
                <p className="text-xs text-slate-500">
                  Grievance Review, AI Triage, Evidence Verification &amp; Action Console
                </p>
              </div>
            </div>
            {currentUser && !isStaff && (
              <button
                type="button"
                onClick={() => handleLogout('Signed out citizen session')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out ({currentUser.role})
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto flex max-w-5xl flex-col items-center justify-center px-4 py-12 sm:px-6">
          {currentUser && !isStaff && (
            <div className="mb-6 w-full max-w-md rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              Signed in as &ldquo;{currentUser.role}&rdquo;. Citizens report and track problems on the JanDrishti Mobile App; this web console is strictly for Government Officers, Supervisors, Admins, and Auditors.
            </div>
          )}

          <AuthGateModal
            open
            inline
            onClose={() => {}}
            onAuthenticated={(u) => setCurrentUser(u)}
          />
        </main>
      </div>
    );
  }

  const summary = analytics?.summary;
  const isAuditor = currentUser.role === 'auditor';
  const isAdmin = currentUser.role === 'admin';
  const filteredAuditLogs = (analytics?.recentAuditLogs || []).filter((log) => {
    const actorOk =
      !auditActorFilter || log.actor.toLowerCase().includes(auditActorFilter.toLowerCase());
    const actionOk =
      !auditActionFilter || log.action.toLowerCase().includes(auditActionFilter.toLowerCase());
    return actorOk && actionOk;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  JanDrishti Command
                </h1>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold uppercase text-emerald-700 ring-1 ring-emerald-200">
                  {apiMode === 'supabase' ? 'Supabase Live' : 'Demo Store'}
                </span>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-indigo-800">
                  Role: {currentUser.role}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Signed in as <strong className="text-slate-800">{currentUser.name}</strong>
                {currentUser.department ? ` • ${currentUser.department}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => handleSimulateSla(7, false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  Simulate +7d SLA ({analytics?.slaClockOffsetDays || 0}d)
                </button>
                {(analytics?.slaClockOffsetDays || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSimulateSla(0, true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Clock
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={fetchStaffDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync
            </button>

            {!isAuditor && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                New Project
              </button>
            )}

            <button
              type="button"
              onClick={() => handleLogout('User signed out')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl flex-wrap gap-6 px-4 sm:px-6">
          {[
            { id: 'complaints', label: `All Reported Problems (${complaints.length})` },
            { id: 'overview', label: 'Overview & Analytics' },
            { id: 'projects', label: `Public Projects (${projects.length})` },
            { id: 'audit', label: 'Audit Chain & Retention' },
            { id: 'outbox', label: 'Notification Outbox' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as StaffTab)}
              className={`border-b-2 py-2.5 text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Permanent Staff Due-Process Banner */}
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-950">
          <AlertTriangle className="mr-1.5 inline h-4 w-4 text-amber-600" />
          {DUE_PROCESS_STAFF_BANNER}
        </div>

        {slaNotice && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
            {slaNotice}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && summary && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                  <span>Approved Budget</span>
                  <IndianRupee className="h-4 w-4 text-indigo-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">
                  {formatINR(summary.totalApprovedBudget)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Spent: <strong className="text-slate-700">{formatINR(summary.totalSpentAmount)}</strong>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                  <span>Active Projects</span>
                  <FolderKanban className="h-4 w-4 text-blue-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900">
                  {summary.totalProjects}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Avg completion: <strong>{summary.averageProgress}%</strong>
                </div>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-rose-700">
                  <span>Context Red Signals</span>
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-rose-700">
                  {summary.flaggedProjectsCount}
                </div>
                <div className="mt-1 text-xs text-rose-600">
                  Signals for review, not findings
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-amber-800">
                  <span>Scoped Grievances</span>
                  <MessageSquareWarning className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-amber-800">
                  {summary.openComplaintsCount} Open
                </div>
                <div className="mt-1 text-xs text-amber-700">
                  {summary.overdueComplaintsCount} overdue • {summary.resolvedComplaintsCount} resolved (avg {summary.avgResolutionDays}d)
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Department Budget vs. Reported Spend
                  </h2>
                  <div className="mt-4 space-y-3.5">
                    {analytics.categoryBreakdown.map((cat) => {
                      const pct = Math.min(
                        100,
                        Math.round((cat.spent_amount / (cat.approved_budget || 1)) * 100)
                      );
                      return (
                        <div key={cat.category}>
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="text-slate-800">
                              {cat.category} ({cat.count} projects)
                            </span>
                            <span className="text-slate-600">
                              {formatINR(cat.spent_amount)} / {formatINR(cat.approved_budget)} ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 85 ? 'bg-rose-500' : 'bg-indigo-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                      Grievances by Category (AI / Staff)
                    </h3>
                    <div className="mt-2.5 space-y-1.5 text-xs">
                      {analytics.aiCategoryBreakdown.map((row) => (
                        <div key={row.category} className="flex justify-between text-slate-700">
                          <span>{row.category}</span>
                          <strong className="text-indigo-700">{row.count}</strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                      <Users className="h-3.5 w-3.5 text-indigo-600" />
                      Officer Workload Table
                    </h3>
                    <div className="mt-2.5 space-y-1.5 text-xs">
                      {analytics.inspectorWorkload.map((w) => (
                        <div key={w.inspector} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-800">{w.inspector}</span>
                          <span className="shrink-0 text-slate-600">
                            {w.openCount} open · {w.resolvedCount} closed
                            {w.overdueCount > 0 ? (
                              <span className="ml-1 font-bold text-rose-600">
                                ({w.overdueCount} overdue)
                              </span>
                            ) : (
                              ''
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-bold text-slate-900">Department Breakdown</h2>
                  <div className="mt-3 space-y-2 text-xs">
                    {analytics.departmentBreakdown.map((d) => (
                      <div key={d.department} className="flex justify-between text-slate-700">
                        <span className="truncate">{d.department}</span>
                        <strong className="text-slate-900">{d.count}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <History className="h-4 w-4 text-indigo-600" />
                    Latest Audit Events
                  </h2>
                  <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1 text-xs">
                    {analytics.recentAuditLogs.slice(0, 10).map((log) => (
                      <div key={log.id} className="border-l-2 border-indigo-200 pl-2.5">
                        <div className="font-bold text-slate-800">{log.action}</div>
                        <div className="text-slate-600">{log.actor}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* COMPLAINTS QUEUE TAB */}
        {activeTab === 'complaints' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={complaintSearch}
                  onChange={(e) => setComplaintSearch(e.target.value)}
                  placeholder="Search ID, title, department..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs"
                />
              </div>

              <select
                value={complaintAiFilter}
                onChange={(e) => setComplaintAiFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
              >
                <option value="All">All AI Categories</option>
                {PS02_AI_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={complaintStatusFilter}
                onChange={(e) => setComplaintStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
              >
                <option value="All">All Stages</option>
                {COMPLAINT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-rose-700">
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => setOverdueOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-rose-600"
                />
                Overdue SLA Only
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-amber-800">
                <input
                  type="checkbox"
                  checked={duplicatesOnly}
                  onChange={(e) => setDuplicatesOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-600"
                />
                Related Cases
              </label>
            </div>

            {complaints.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No complaints match the current filter or your role scope.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {complaints.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-indigo-700">
                            {c.complaint_code} • {c.service_category}
                          </span>
                          <h3 className="mt-0.5 text-base font-bold text-slate-900">{c.title}</h3>
                          <div className="text-[11px] text-slate-500">
                            {c.department_involved} • {c.location_detail}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_BADGE_MAP[c.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {c.status}
                          </span>
                          {c.isOverdue && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <Clock className="h-3 w-3" /> {c.escalationLevel}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                        {c.aiClassification && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800">
                            <Sparkles className="h-3 w-3" />
                            AI: {c.final_category || c.aiClassification.suggested_category} (
                            {Math.round(c.aiClassification.confidence * 100)}%)
                          </span>
                        )}
                        {c.priority && (
                          <span
                            className={`rounded-lg px-2 py-0.5 font-bold ${
                              c.priority.level === 'High'
                                ? 'bg-rose-100 text-rose-800'
                                : c.priority.level === 'Medium'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            Priority: {c.priority.level} ({c.priority.score})
                          </span>
                        )}
                        {c.recusalApplied && (
                          <span className="rounded-lg bg-purple-100 px-2 py-0.5 font-bold text-purple-800">
                            Recusal Applied
                          </span>
                        )}
                      </div>

                      <p className="mt-2.5 line-clamp-3 text-sm text-slate-700">{c.description}</p>

                      {c.relatedComplaints.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                          {c.relatedComplaints[0].relationLabel}:{' '}
                          {c.relatedComplaints.map((r) => `${r.complaint_code} (${r.similarityPercent}%)`).join(', ')}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-slate-600">
                        <span>{c.citizen_name}</span>
                        {c.distance_from_site_meters !== null && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <MapPin className="h-3.5 w-3.5" /> {c.distance_from_site_meters}m
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedComplaint(c)}
                        className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-700"
                      >
                        {isAuditor ? 'Audit Case' : 'Review & Action'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PUBLIC PROJECTS TAB */}
        {activeTab === 'projects' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="relative min-w-[240px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by code, title, ward, or contractor..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="All">All Categories</option>
                <option value="Roads">Roads</option>
                <option value="Schools">Schools</option>
                <option value="Hospitals">Hospitals</option>
                <option value="Drinking Water">Drinking Water</option>
                <option value="Drainage">Drainage</option>
              </select>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={flaggedOnly}
                  onChange={(e) => setFlaggedOnly(e.target.checked)}
                  className="h-4 w-4 rounded accent-rose-600"
                />
                Red-Flagged Only
              </label>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Project</th>
                      <th className="px-4 py-3">Contractor &amp; Dept</th>
                      <th className="px-4 py-3">Budget vs Spent</th>
                      <th className="px-4 py-3">Work Progress</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projects.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <div className="font-mono text-xs font-semibold text-indigo-600">
                            {p.project_code} • {p.category}
                          </div>
                          <div className="font-semibold text-slate-900">{p.title}</div>
                          <div className="text-xs text-slate-500">{p.ward}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-semibold text-slate-800">{p.contractor_name}</div>
                          <div className="text-slate-500">{p.officer_department}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-bold text-slate-900">
                            {formatINR(p.spent_amount)} / {formatINR(p.approved_budget)}
                          </div>
                          <div className="mt-0.5 text-slate-500">{p.budgetUsedPercent}% utilized</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-bold text-slate-700">
                          {p.progress_percent}%
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_BADGE_MAP[p.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedProjectId(p.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Inspect / QR
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* AUDIT CHAIN & RETENTION TAB */}
        {activeTab === 'audit' && analytics && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Cryptographic SHA-256 Audit Chain &amp; Retention Policy
                </h2>
                <p className="text-xs text-slate-500">
                  Policy: {analytics.retentionPolicy.anonymousIdentityPurgeMonths}m identity purge ·{' '}
                  {analytics.retentionPolicy.evidenceRetentionMonths}m evidence delete ·{' '}
                  {analytics.retentionPolicy.auditLogRetentionYears}y audit logs
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(isAdmin || isAuditor) && (
                  <button
                    type="button"
                    onClick={handleVerifyChain}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Verify Chain Integrity
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleRetentionDryRun}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                  >
                    Run Retention Dry-Run
                  </button>
                )}
              </div>
            </div>

            {chainResult && (
              <div
                className={`rounded-2xl border p-4 text-xs font-semibold ${
                  chainResult.verified
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                {chainResult.verified
                  ? `AUDIT CHAIN PASS: Verified ${chainResult.hashedLogsChecked} SHA-256 chained log(s) cleanly (${chainResult.legacyCount} pre-chain seed log(s)).`
                  : `AUDIT CHAIN BROKEN at entry ${chainResult.firstBrokenEntryId}!`}
              </div>
            )}

            {retentionResult && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-900">
                {retentionResult}
              </div>
            )}

            <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <input
                type="text"
                value={auditActorFilter}
                onChange={(e) => setAuditActorFilter(e.target.value)}
                placeholder="Filter by actor..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                placeholder="Filter by action (e.g., USER_LOGIN, PII_REVEALED)..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Hash Chain Head</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAuditLogs.map((log) => {
                    const hash = (log.details?._chain as { entry_hash?: string } | undefined)?.entry_hash;
                    return (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5 text-slate-500">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-900">{log.action}</td>
                        <td className="px-4 py-2.5 text-slate-700">{log.actor}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                          {hash ? `${hash.slice(0, 16)}...` : 'Legacy seed log'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SIMULATED NOTIFICATION OUTBOX TAB */}
        {activeTab === 'outbox' && analytics && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Bell className="h-4 w-4 text-indigo-600" />
              Simulated SMS / Email / Portal Notification Outbox (Demo Mode)
            </h2>
            <div className="space-y-2.5 text-xs">
              {analytics.notificationOutbox.map((n) => (
                <div
                  key={n.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                >
                  <div>
                    <span className="font-mono font-bold text-indigo-700">{n.complaint_code}</span>{' '}
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                      {n.channel}
                    </span>
                    <div className="mt-1 text-slate-800">{n.message}</div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <ProjectDetailModal
        projectId={selectedProjectId}
        officerName={currentUser.name}
        onClose={() => setSelectedProjectId(null)}
        onUpdated={fetchStaffDashboard}
      />

      <CreateProjectModal
        open={createOpen}
        officerName={currentUser.name}
        onClose={() => setCreateOpen(false)}
        onCreated={fetchStaffDashboard}
      />

      <ComplaintResolveModal
        complaint={selectedComplaint}
        currentUser={currentUser}
        onClose={() => setSelectedComplaint(null)}
        onUpdated={fetchStaffDashboard}
      />
    </div>
  );
}
