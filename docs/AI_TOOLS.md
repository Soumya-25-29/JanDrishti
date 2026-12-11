# Mandatory AI Tools & Algorithmic Disclosure (Techkathon 2026 — PS 02)

| Tool / Model | Purpose / Task | Stage Used | Team Contribution & Verification |
|---|---|---|---|
| **Google Antigravity (AI Coding Agent)** | Implement full-stack architecture, security validations, UI workflows, and automated verification scripts | Development & Testing | Team directed requirements, verified Supabase/Vercel/Render deployment, and ran end-to-end backend/UI tests |
| **Claude (Specification Review)** | Analyze Problem Statement 02 against prototype and identify security & due-process gaps | Planning | Produced prioritized gap list; team chose zero-downtime P0/P1 implementation over disruptive DB rewrites |
| **Offline TF-IDF Phrase & Lexical Classifier (`backend/src/nlp.js`)** | Suggest complaint triage category (`Bribery Allegation`, `Service Delay`, `Suspected Financial Irregularity`, `Misuse of Authority`, `Needs Human Review`) with top keywords | Runtime (Backend) | Strictly staff-facing review aid; routes Odia/Devanagari & `<0.55` confidence to `Needs Human Review`; staff confirm or override; citizens never see raw AI labels |
| **Cosine Text Similarity + Metadata Engine (`backend/src/nlp.js`)** | Detect possibly duplicate or related submissions (`0.6 * text + 0.4 * metadata`) | Runtime (Backend) | Surfaces plain review reasons to staff with `Link Duplicate / Mark Related / Dismiss` controls; never auto-merges or exposes other complaints to citizens |
| **Deterministic Red-Flag Rule Engine (`backend/src/redFlags.js`)** | Detect project budget vs. physical progress anomalies and compute Haversine GPS site distance | Runtime (Backend) | Non-ML mathematical checks feeding Context Signals and explainable priority scoring (`Signals for review, not findings`) |

> **Data Safety Guarantee:** All runtime NLP and similarity logic executes locally inside our Node.js backend without forwarding citizen inputs to external commercial LLM APIs.
