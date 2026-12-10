'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  AlertTriangle,
  IndianRupee,
  Calendar,
  Building2,
  UserCheck,
  PlusCircle,
  QrCode,
  CheckCircle2,
} from 'lucide-react';
import { api, formatINR } from '@/lib/api';
import type { Complaint, Expense, Milestone, Project, ProjectStatus } from '@/types';

interface Props {
  projectId: string | null;
  officerName: string;
  onClose: () => void;
  onUpdated: () => void;
}

export default function ProjectDetailModal({ projectId, officerName, onClose, onUpdated }: Props) {
  const [project, setProject] = useState<Project | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(false);

  // Progress update form
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<ProjectStatus>('Ongoing');
  const [savingProgress, setSavingProgress] = useState(false);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expBill, setExpBill] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDetail = async (id: string) => {
    setLoading(true);
    try {
      const data = await api.getProjectDetail(id);
      setProject(data.project);
      setExpenses(data.expenses);
      setMilestones(data.milestones);
      setComplaints(data.complaints);
      setProgress(data.project.progress_percent);
      setStatus(data.project.status);
      setExpVendor(data.project.contractor_name);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to load project');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (projectId) {
      setFeedback(null);
      loadDetail(projectId);
    }
  }, [projectId]);

  if (!projectId) return null;

  const handleUpdateProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingProgress(true);
    setFeedback(null);
    try {
      await api.updateProject(project.id, {
        progress_percent: progress,
        status,
        actor: officerName,
      });
      setFeedback('Progress and status updated.');
      await loadDetail(project.id);
      onUpdated();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleLogExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !expTitle || !expAmount) return;
    setSavingExpense(true);
    setFeedback(null);
    try {
      await api.logExpense(project.id, {
        title: expTitle,
        vendor: expVendor || project.contractor_name,
        amount: Number(expAmount),
        bill_reference: expBill || undefined,
        logged_by: officerName,
      });
      setExpTitle('');
      setExpAmount('');
      setExpBill('');
      setFeedback('Expense logged & budget totals recalculated.');
      await loadDetail(project.id);
      onUpdated();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to log expense');
    } finally {
      setSavingExpense(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {project?.project_code || 'Loading...'} • {project?.category}
            </span>
            <h2 className="text-lg font-bold text-slate-900">{project?.title || 'Project Details'}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && !project ? (
          <div className="p-10 text-center text-slate-500">Loading project audit details...</div>
        ) : project ? (
          <div className="space-y-6 p-6">
            {feedback && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {feedback}
              </div>
            )}

            {/* Red Flags */}
            {project.redFlags.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                <div className="flex items-center gap-2 font-semibold text-rose-800">
                  <AlertTriangle className="h-5 w-5" />
                  Automated Transparency Alerts ({project.redFlags.length})
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-6 text-sm text-rose-700">
                  {project.redFlags.map((f) => (
                    <li key={f.code}>{f.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Meta + QR Code */}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:col-span-2">
                <p className="text-sm text-slate-700">{project.description}</p>
                <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    <span>
                      <strong>Contractor:</strong> {project.contractor_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-slate-400" />
                    <span>
                      <strong>Officer:</strong> {project.officer_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <span>
                      <strong>Timeline:</strong> {project.start_date} → {project.expected_end_date}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <IndianRupee className="h-4 w-4 text-slate-400" />
                    <span>
                      <strong>Budget:</strong> {formatINR(project.spent_amount)} /{' '}
                      {formatINR(project.approved_budget)} ({project.budgetUsedPercent}%)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center">
                <QRCodeSVG
                  value={`jandrishti://project/${project.project_code}`}
                  size={104}
                  level="M"
                />
                <div className="mt-2 flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                  Site Signboard QR
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Code: <span className="font-mono font-semibold">{project.project_code}</span>
                </p>
              </div>
            </div>

            {/* Govt Controls: Update Progress + Log Expense */}
            <div className="grid gap-4 md:grid-cols-2">
              <form
                onSubmit={handleUpdateProgress}
                className="space-y-3 rounded-xl border border-slate-200 p-4"
              >
                <h3 className="text-sm font-bold text-slate-900">Update Work Progress & Status</h3>
                <div>
                  <label className="flex justify-between text-xs font-medium text-slate-600">
                    <span>Physical Work Completed</span>
                    <span className="font-bold text-indigo-600">{progress}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    className="mt-1 w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Project Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Planned">Planned</option>
                    <option value="Ongoing">Ongoing</option>
                    <option value="Delayed">Delayed</option>
                    <option value="Flagged">Flagged</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={savingProgress}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingProgress ? 'Saving...' : 'Save Progress'}
                </button>
              </form>

              <form
                onSubmit={handleLogExpense}
                className="space-y-2.5 rounded-xl border border-slate-200 p-4"
              >
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <PlusCircle className="h-4 w-4 text-emerald-600" />
                  Log Official Expense / Bill
                </h3>
                <input
                  type="text"
                  required
                  placeholder="Expense title (e.g., Asphalt Batch #2)"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Amount (₹)"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Bill / Invoice #"
                    value={expBill}
                    onChange={(e) => setExpBill(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Vendor / Contractor"
                  value={expVendor}
                  onChange={(e) => setExpVendor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingExpense ? 'Recording...' : 'Record Expense'}
                </button>
              </form>
            </div>

            {/* Expenses & Milestones */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-2 text-sm font-bold text-slate-900">
                  Expense Ledger ({expenses.length})
                </h3>
                {expenses.length === 0 ? (
                  <p className="text-xs text-slate-500">No expenses logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {expenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">{exp.title}</div>
                          <div className="text-slate-500">
                            {exp.bill_reference} • {exp.expense_date}
                          </div>
                        </div>
                        <div className="font-bold text-slate-900">{formatINR(exp.amount)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-2 text-sm font-bold text-slate-900">
                  Citizen Reports on This Project ({complaints.length})
                </h3>
                {complaints.length === 0 ? (
                  <p className="text-xs text-slate-500">No citizen complaints reported.</p>
                ) : (
                  <div className="space-y-2">
                    {complaints.map((c) => (
                      <div key={c.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                        <div className="flex items-center justify-between font-semibold">
                          <span className="text-rose-700">
                            {c.complaint_code} • {c.issue_type}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-[11px] text-slate-700 ring-1 ring-slate-200">
                            {c.status}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-slate-600">{c.description}</p>
                      </div>
                    ))}
                  </div>
                )}
                {milestones.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Milestones
                    </h4>
                    <div className="space-y-1">
                      {milestones.map((m) => (
                        <div key={m.id} className="flex justify-between text-xs text-slate-700">
                          <span>{m.title}</span>
                          <span className="font-medium text-indigo-600">{m.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
