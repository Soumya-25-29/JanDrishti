import Link from 'next/link';
import { Cpu, ArrowLeft } from 'lucide-react';

const AI_DISCLOSURE_ROWS = [
  {
    tool: 'Google Antigravity (AI Coding Agent)',
    purpose: 'Full-stack architecture implementation, security hardening, and automated verification',
    stage: 'Development & Testing',
    contribution: 'Generated API routes, UI components, crypto checks, and verification scripts reviewed by team',
  },
  {
    tool: 'Claude (Specification & Gap Review)',
    purpose: 'Analyze PS 02 rubric against live site and outline due-process & security enhancements',
    stage: 'Planning & Gap Analysis',
    contribution: 'Produced requirement checklist; team selected zero-downtime P0/P1 priorities',
  },
  {
    tool: 'Offline NLP Text Classifier (TF-IDF Weighted Phrase & Lexical)',
    purpose: 'Suggest complaint categories (Bribery, Financial Irregularity, Misuse, Delay) with keywords',
    stage: 'Runtime (Backend API)',
    contribution: 'Staff triage suggestion only; staff must confirm or override; citizens never see raw AI labels',
  },
  {
    tool: 'Text Similarity + Metadata Engine (Cosine + Rule Weighting)',
    purpose: 'Flag possibly duplicate or related submissions for staff review',
    stage: 'Runtime (Backend API)',
    contribution: 'Weighted 0.6 text + 0.4 metadata review aid; never auto-merges or auto-closes cases',
  },
  {
    tool: 'Project Red-Flag Rule Engine (Deterministic, Non-ML)',
    purpose: 'Cross-check reported spend vs physical work progress, deadlines, and complaint spikes',
    stage: 'Runtime (Backend API)',
    contribution: 'Supplies transparent Context Signals and feeds explainable priority scoring',
  },
];

export default function AiToolsDisclosurePage() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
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
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Mandatory AI Tools &amp; Algorithmic Disclosure
            </h1>
            <p className="text-xs text-slate-500">
              Techkathon 2026 Problem Statement 02 · Section 7 Compliance Matrix
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">AI Tool / Platform</th>
                <th className="px-4 py-3">Purpose / Task</th>
                <th className="px-4 py-3">Stage Used</th>
                <th className="px-4 py-3">Team&apos;s Contribution &amp; Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {AI_DISCLOSURE_ROWS.map((row) => (
                <tr key={row.tool}>
                  <td className="px-4 py-3 font-bold text-slate-900">{row.tool}</td>
                  <td className="px-4 py-3">{row.purpose}</td>
                  <td className="px-4 py-3 font-semibold text-indigo-700">{row.stage}</td>
                  <td className="px-4 py-3">{row.contribution}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          All runtime NLP and similarity models run locally in Node.js without paid external LLM API keys or forwarding sensitive citizen inputs to third-party public AI endpoints.
        </p>
      </div>
    </main>
  );
}
