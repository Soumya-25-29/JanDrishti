'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/api';

interface Props {
  open: boolean;
  officerName: string;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateProjectModal({ open, officerName, onClose, onCreated }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Roads');
  const [ward, setWard] = useState('Ward 10 - Jayadev Vihar');
  const [city, setCity] = useState('Bhubaneswar');
  const [approvedBudget, setApprovedBudget] = useState('2500000');
  const [contractorName, setContractorName] = useState('');
  const [officerDepartment, setOfficerDepartment] = useState('Public Works Department (PWD)');
  const [startDate, setStartDate] = useState('2026-03-01');
  const [expectedEndDate, setExpectedEndDate] = useState('2026-10-30');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.createProject({
        title,
        description,
        category,
        ward,
        city,
        approved_budget: Number(approvedBudget),
        contractor_name: contractorName,
        officer_name: officerName,
        officer_department: officerDepartment,
        start_date: startDate,
        expected_end_date: expectedEndDate,
      });
      setTitle('');
      setDescription('');
      setContractorName('');
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">Publish New Public Project</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-6">
          {error && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600">Project Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Ward 10 Community Drinking Water Unit"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Scope & Details</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the sanctioned work for citizens..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Roads">Roads</option>
                <option value="Schools">Schools</option>
                <option value="Hospitals">Hospitals</option>
                <option value="Drinking Water">Drinking Water</option>
                <option value="Drainage">Drainage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Approved Budget (₹) *
              </label>
              <input
                type="number"
                required
                min={1000}
                value={approvedBudget}
                onChange={(e) => setApprovedBudget(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Ward / Area *</label>
              <input
                required
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">City *</label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Contractor *</label>
              <input
                required
                value={contractorName}
                onChange={(e) => setContractorName(e.target.value)}
                placeholder="e.g., Apex Builders Ltd"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Department *</label>
              <input
                required
                value={officerDepartment}
                onChange={(e) => setOfficerDepartment(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Start Date *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Expected Completion *
              </label>
              <input
                type="date"
                required
                value={expectedEndDate}
                onChange={(e) => setExpectedEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish to Citizen App'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
