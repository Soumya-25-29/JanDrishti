'use client';

import React, { useState } from 'react';
import { ShieldCheck, X, UserPlus, LogIn, Smartphone } from 'lucide-react';
import { api, setStoredToken } from '@/lib/api';
import { USER_ROLES } from '@/lib/constants';
import type { UserProfile } from '@/types';

interface Props {
  open: boolean;
  inline?: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
}

const STAFF_ROLE_SET = new Set(['officer', 'supervisor', 'admin', 'auditor']);

export default function AuthGateModal({
  open,
  inline = false,
  onClose,
  onAuthenticated,
}: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('officer');
  const [department, setDepartment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const selectedRoleMeta = USER_ROLES.find((r) => r.value === role);
  const requiresDept = selectedRoleMeta ? selectedRoleMeta.requiresDepartment : true;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ email: email.trim(), password });
        if (!STAFF_ROLE_SET.has(res.user.role)) {
          setError(
            'This web portal is restricted to Government Officers, Supervisors, Admins, and Auditors. Citizens submit and track complaints in the JanDrishti mobile app.'
          );
          setSubmitting(false);
          return;
        }
        setStoredToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await api.register({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          department: requiresDept ? department.trim() : '',
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const cardContent = (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {mode === 'login' ? 'Officer Portal Sign In' : 'Register Govt Staff Account'}
            </h2>
            <p className="text-xs text-slate-500">
              Authorized officers, supervisors, admins &amp; auditors
            </p>
          </div>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 ${
            mode === 'login' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <LogIn className="h-3.5 w-3.5" />
          Officer Log In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 ${
            mode === 'register' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" />
          New Officer Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
        {error && (
          <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {mode === 'register' && (
          <div>
            <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700">
              Officer Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Demo Officer R. S."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
            Official Email Address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="officer@gov.demo"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
            Password (minimum 8 characters)
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {mode === 'register' && (
          <>
            <div>
              <label htmlFor="auth-role" className="block text-xs font-semibold text-slate-700">
                Staff Role
              </label>
              <select
                id="auth-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {USER_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {requiresDept && (
              <div>
                <label htmlFor="auth-dept" className="block text-xs font-semibold text-slate-700">
                  Department / Office *
                </label>
                <input
                  id="auth-dept"
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Public Works & Roads or Vigilance"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {submitting
            ? mode === 'login'
              ? 'Signing In...'
              : 'Creating Staff Account...'
            : mode === 'login'
              ? 'Log In to Officer Dashboard'
              : 'Register & Open Dashboard'}
        </button>

        <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
          <div className="flex items-center gap-1.5 font-bold text-slate-700">
            <Smartphone className="h-3.5 w-3.5 text-indigo-600" />
            Citizens use the JanDrishti Mobile App
          </div>
          <p className="mt-1">
            Problem reporting and live tracking are handled on the citizen mobile app. This web portal is strictly for government staff action and audit review (30-min inactivity auto-logout).
          </p>
        </div>
      </form>
    </div>
  );

  if (inline) {
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Officer Sign In and Registration"
    >
      {cardContent}
    </div>
  );
}
