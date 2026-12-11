import Link from 'next/link';
import { Sparkles, ArrowLeft, AlertTriangle } from 'lucide-react';

export default function AiModelCardPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to JanDrishti Platform
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              AI Triage &amp; Similarity Model Card
            </h1>
            <p className="text-xs text-slate-500">
              Transparent offline NLP design for Problem Statement 02
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-900">
          <AlertTriangle className="mr-1.5 inline h-4 w-4 text-rose-600" />
          Human-in-the-Loop Rule: AI predictions are strictly triage aids for authorized staff. Citizens never see raw AI suspicion tags, and an AI label is never proof of wrongdoing or automatic case closure.
        </div>

        <section className="grid gap-4 sm:grid-cols-2 text-xs text-slate-700">
          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Supported Classification Labels</h2>
            <ul className="space-y-1">
              <li>• <strong>Bribery Allegation</strong></li>
              <li>• <strong>Suspected Financial Irregularity</strong></li>
              <li>• <strong>Misuse of Authority</strong></li>
              <li>• <strong>Service Delay</strong></li>
              <li>• <strong>Needs Human Review</strong> (automatic fallback)</li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Classifier &amp; Similarity Architecture</h2>
            <ul className="space-y-1">
              <li>• <strong>Category Engine:</strong> Offline TF-IDF weighted lexical + domain phrase classifier with zero external LLM API dependency.</li>
              <li>• <strong>Duplicate Detector:</strong> <code className="font-mono">0.6 × text cosine + 0.4 × metadata</code> (same office, ward, 30-day window, named official).</li>
              <li>• <strong>Explainability:</strong> Driving keywords are surfaced directly to staff with Confirm / Override controls logged to the audit chain.</li>
            </ul>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Safeguards &amp; Known Limitations</h2>
          <ul className="space-y-1.5">
            <li>• <strong>Confidence Threshold:</strong> Any prediction with confidence below <strong>0.55</strong> sets <code className="font-mono">needs_human_review = true</code> and defaults to <strong>Needs Human Review</strong>.</li>
            <li>• <strong>Script / Language Guard:</strong> Complaints written mainly in Odia (<code className="font-mono">U+0B00–U+0B7F</code>) or Devanagari (<code className="font-mono">U+0900–U+097F</code>) are detected via Unicode range checks and routed straight to <strong>Needs Human Review</strong> rather than guessing.</li>
            <li>• <strong>Synthetic Data Only:</strong> Built and tested purely against fictional civic demo scenarios without using personal citizen records.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
