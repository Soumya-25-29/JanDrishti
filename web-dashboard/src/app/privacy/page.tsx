import Link from 'next/link';
import { ShieldCheck, Lock, EyeOff, Clock, ArrowLeft } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to JanDrishti Platform
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              How Your Privacy Is Protected &amp; Limits of Anonymity
            </h1>
            <p className="text-xs text-slate-500">
              Plain-language privacy guarantees, access matrix, and retention controls
            </p>
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <EyeOff className="h-4 w-4 text-amber-700" />
            Limits of Anonymity (Please Read Before Submitting)
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-amber-900">
            <li>
              • We do not ask for or store your name or contact details in <strong>Anonymous</strong> mode. However, specific details in your description, attached photos/documents, location, timing, or writing style could still reveal who you are.
            </li>
            <li>
              • Save your unique non-sequential <strong>Complaint ID</strong> (<code className="font-mono">JD-2026-XXXXXX</code>) after submitting—in Anonymous mode we store no name or phone number to look it up later.
            </li>
            <li>
              • In <strong>Confidential</strong> mode, your identity is withheld from regular officers and may only be revealed by an authorized Admin when legally required or operationally necessary for investigation—and every reveal requires a typed reason logged in the audit chain.
            </li>
            <li>
              • Knowingly false complaints or fabricated accusations may carry legal or administrative consequences. A complaint or AI category is never treated as proof of wrongdoing.
            </li>
          </ul>
        </section>

        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            Who Can See What
          </h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Confidentiality Level</th>
                  <th className="px-4 py-3">Public / Other Citizens</th>
                  <th className="px-4 py-3">Assigned Officer / Supervisor</th>
                  <th className="px-4 py-3">Admin / Auditor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="px-4 py-3 font-bold">Anonymous</td>
                  <td className="px-4 py-3">Requires exact random Complaint ID</td>
                  <td className="px-4 py-3">Incident &amp; evidence (no name/contact stored)</td>
                  <td className="px-4 py-3">No identity exists; Auditor is read-only</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-bold">Confidential</td>
                  <td className="px-4 py-3">Requires exact random Complaint ID</td>
                  <td className="px-4 py-3">Sees &ldquo;Identity withheld&rdquo;; text PII masked</td>
                  <td className="px-4 py-3">Admin may reveal only with logged reason</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-bold">Identified</td>
                  <td className="px-4 py-3">Requires exact random Complaint ID</td>
                  <td className="px-4 py-3">Name &amp; contact visible to non-recused officer</td>
                  <td className="px-4 py-3">Full oversight + logged access trail</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="h-4 w-4 text-indigo-600" />
            Data Retention &amp; File Security Policy
          </h2>
          <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700">
            <li>• <strong>Identity Data (Anonymous / Closed cases):</strong> Purged <strong>6 months</strong> after case closure (dry-run reviewable by Admin).</li>
            <li>• <strong>Uploaded Evidence Files:</strong> Validated by binary magic bytes (JPG/PNG/PDF, max 5 MB), renamed to random UUIDs, fingerprinted with SHA-256, and deleted <strong>24 months</strong> after closure.</li>
            <li>• <strong>Hash-Chained Audit Logs:</strong> Retained for <strong>5 years</strong> and protected against silent modification.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
