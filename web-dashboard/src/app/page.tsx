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
  ThumbsUp,
  Eye,
  LogOut,
  History,
} from 'lucide-react';
import { api, formatINR } from '@/lib/api';
import type { AnalyticsResponse, Complaint, Project } from '@/types';
import ProjectDetailModal from '@/components/ProjectDetailModal';
import CreateProjectModal from '@/components/CreateProjectModal';
import ComplaintResolveModal from '@/components/ComplaintResolveModal';

type Tab = 'overview' | 'projects' | 'complaints';

const STATUS_BADGE: Record<string, string> = {
  Planned: 'bg-slate-100 text-slate-700',
  Ongoing: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  Delayed: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  Flagged: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  Completed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  Submitted: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  'Under Review': 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  'Inspector Assigned': 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  'Action Taken': 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200',
  Resolved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  Rejected: 'bg-slate-100 text-slate-600',
};

export default function GovtDashboardPage() {
  const [officerName, setOfficerName] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('jandrishti2026');
  const [loginName, setLoginName] = useState('Er. Nodal Officer');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [apiMode, setApiMode] = useState<string>('...');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [complaintStatusFilter, setComplaintStatusFilter] = useState('All');

  // Modals
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthRes, analyticsRes, projectsRes, complaintsRes] = await Promise.all([
        api.health(),
        api.getAnalytics(),
        api.getProjects({
          category: categoryFilter,
          search,
          flaggedOnly,
        }),
        api.getComplaints(complaintStatusFilter),
      ]);
      setApiMode(healthRes.mode);
      setAnalytics(analyticsRes);
      setProjects(projectsRes.projects);
      setComplaints(complaintsRes.complaints);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} — Make sure JanDrishti Node API is running on port 4000.`
          : 'Failed to load dashboard data'
      );
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search, flaggedOnly, complaintStatusFilter]);

  useEffect(() => {
    const saved = window.localStorage.getItem('jandrishti_officer');
    if (saved) setOfficerName(saved);
  }, []);

  useEffect(() => {
    if (officerName) {
      fetchAll();
    }
  }, [officerName, fetchAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await api.loginOfficer(passcode, loginName);
      window.localStorage.setItem('jandrishti_officer', res.officerName);
      setOfficerName(res.officerName);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  if (!officerName) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">JanDrishti</h1>
              <p className="text-xs font-medium text-slate-500">
                Government Public Works & Anti-Corruption Portal
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            {loginError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {loginError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-600">Officer Name</label>
              <input
                type="text"
                required
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Department Passcode
              </label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Hackathon demo passcode prefilled: <code className="font-mono">jandrishti2026</code>
              </p>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Sign In to Government Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  const summary = analytics?.summary;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  JanDrishti Command
                </h1>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-emerald-700 ring-1 ring-emerald-200">
                  {apiMode === 'supabase' ? 'Supabase Live' : 'Demo Store'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Signed in as <strong className="text-slate-700">{officerName}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync Live
            </button>
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Project
            </button>
            <button
              onClick={() => {
                window.localStorage.removeItem('jandrishti_officer');
                setOfficerName(null);
              }}
              title="Sign Out"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-6 px-4 sm:px-6">
          {[
            { id: 'overview', label: 'Overview & Red Flags' },
            { id: 'projects', label: `Public Projects (${projects.length})` },
            {
              id: 'complaints',
              label: `Citizen Complaints (${summary?.openComplaintsCount ?? complaints.length} Open)`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as Tab)}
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
                  Avg physical completion: <strong>{summary.averageProgress}%</strong>
                </div>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-rose-700">
                  <span>Red-Flagged Projects</span>
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-rose-700">
                  {summary.flaggedProjectsCount}
                </div>
                <div className="mt-1 text-xs text-rose-600">
                  Budget-progress mismatch or overdue
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-amber-800">
                  <span>Open Citizen Alerts</span>
                  <MessageSquareWarning className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-amber-800">
                  {summary.openComplaintsCount}
                </div>
                <div className="mt-1 text-xs text-amber-700">
                  {summary.resolvedComplaintsCount} resolved of {summary.totalComplaints} total
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Category Spend Breakdown */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                <h2 className="text-base font-bold text-slate-900">
                  Department Budget vs. Reported Spend
                </h2>
                <div className="mt-4 space-y-4">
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

                {/* Flagged Watchlist */}
                <h3 className="mt-7 text-sm font-bold text-slate-900">
                  Priority Anomaly Watchlist
                </h3>
                <div className="mt-3 space-y-2.5">
                  {projects
                    .filter((p) => p.isFlagged)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {p.project_code} — {p.title}
                          </div>
                          <div className="text-xs text-rose-700">
                            {p.redFlags[0]?.message || 'Flagged for inspection'}
                          </div>
                        </div>
                        <button
                          onClick={() => setSelectedProjectId(p.id)}
                          className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-100"
                        >
                          Audit Project
                        </button>
                      </div>
                    ))}
                </div>
              </div>

              {/* Immutable Audit Log */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <History className="h-4 w-4 text-indigo-600" />
                  Immutable Audit Trail
                </h2>
                <div className="mt-4 space-y-3">
                  {analytics.recentAuditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="border-l-2 border-indigo-200 pl-3 text-xs"
                    >
                      <div className="font-bold text-slate-800">{log.action}</div>
                      <div className="text-slate-600">Actor: {log.actor}</div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* PROJECTS TAB */}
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
                      <th className="px-4 py-3">Contractor & Officer</th>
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
                          <div className="text-slate-500">{p.officer_name}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-bold text-slate-900">
                            {formatINR(p.spent_amount)} / {formatINR(p.approved_budget)}
                          </div>
                          <div
                            className={`mt-0.5 font-semibold ${
                              p.budgetUsedPercent >= 80 && p.progress_percent <= 40
                                ? 'text-rose-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {p.budgetUsedPercent}% utilized
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-indigo-600"
                                style={{ width: `${p.progress_percent}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-slate-700">
                              {p.progress_percent}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_BADGE[p.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.status}
                          </span>
                          {p.openComplaintsCount > 0 && (
                            <div className="mt-1 text-[11px] font-semibold text-rose-600">
                              {p.openComplaintsCount} open report(s)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => setSelectedProjectId(p.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Manage / QR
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

        {/* CITIZEN COMPLAINTS TAB */}
        {activeTab === 'complaints' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Citizen Fraud & Quality Reports Queue
                </h2>
                <p className="text-xs text-slate-500">
                  Reports submitted from the JanDrishti mobile app appear here with GPS & photo proof.
                </p>
              </div>
              <select
                value={complaintStatusFilter}
                onChange={(e) => setComplaintStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="All">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Inspector Assigned">Inspector Assigned</option>
                <option value="Action Taken">Action Taken</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {complaints.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
                          {c.complaint_code} • {c.issue_type}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-slate-900">
                          {c.project_code} — {c.project_title}
                        </h3>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_BADGE[c.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-slate-700">{c.description}</p>

                    {c.photo_url && (
                      <img
                        src={c.photo_url}
                        alt="Evidence"
                        className="mt-3 h-40 w-full rounded-xl object-cover ring-1 ring-slate-200"
                      />
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-600">
                      <span>By {c.citizen_name}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <ThumbsUp className="h-3.5 w-3.5" /> {c.upvotes}
                      </span>
                      {c.distance_from_site_meters !== null && (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <MapPin className="h-3.5 w-3.5" /> {c.distance_from_site_meters}m away
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => setSelectedComplaint(c)}
                      className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-700"
                    >
                      Inspect & Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <ProjectDetailModal
        projectId={selectedProjectId}
        officerName={officerName}
        onClose={() => setSelectedProjectId(null)}
        onUpdated={fetchAll}
      />

      <CreateProjectModal
        open={createOpen}
        officerName={officerName}
        onClose={() => setCreateOpen(false)}
        onCreated={fetchAll}
      />

      <ComplaintResolveModal
        complaint={selectedComplaint}
        officerName={officerName}
        onClose={() => setSelectedComplaint(null)}
        onUpdated={fetchAll}
      />
    </div>
  );
}
