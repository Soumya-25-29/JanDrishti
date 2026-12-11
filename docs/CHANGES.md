# JanDrishti — Implementation & Verification Report (PS 02 Upgrades)

## Completed Upgrades
1. **Branding, Disclaimers & Neutral Due-Process Wording (`web-dashboard/src/app/layout.tsx`, `src/lib/constants.ts`):**
   - Updated HTML title and meta description to *JanDrishti: Citizen Grievance & Corruption Reporting Platform*.
   - Added persistent top fictional-data banner across all routes, mandatory fictional-data confirmation checkbox, staff due-process banner, `Response Requested` Right-of-Reply stage, and neutral outcomes (`Substantiated`, `Partially substantiated`, `Not substantiated`, `Insufficient evidence`, `Referred to competent authority`).
2. **Real User Registration, Login & Logout (`backend/src/auth.js`, `web-dashboard/src/components/AuthGateModal.tsx`, `page.tsx`):**
   - Removed exposed/prefilled demo passcode text (`jandrishti2026`) from UI.
   - Added Supabase Auth + local scrypt/HMAC fallback for `Register` and `Log In` across `citizen`, `officer`, `supervisor`, `admin`, and read-only `auditor` roles, protected staff routes/endpoints via Bearer JWT + role middleware, and added 30-minute inactivity auto-logout.
3. **Privacy, Evidence Forensics & Security Hardening (`backend/src/security.js`, `db.js`, `complaints.js`):**
   - Binary magic-byte validation (`JPG`, `PNG`, `PDF`, max 5 files x 5 MB), UUID filenames, SHA-256 evidence hashing, and live `Verify Integrity (SHA-256)` endpoint (`GET /api/complaints/:id/verify-evidence`).
   - Anonymous, Confidential, and Identified modes; automatic text PII detection & 1-click citizen masking; officer default PII masking with typed-reason `Reveal` audit logging; Confidential identity restricted to Admin role.
   - Non-sequential `JD-2026-XXXXXX` IDs + one-time 12-char Tracking Keys (`XXXX-XXXX-XXXX`) stored only as salted scrypt hashes, rate-limited at `5 attempts/min/IP` on `/api/complaints/track`.
   - Security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`) and XSS character stripping.
4. **Offline AI Triage, Similarity & Project Context (`backend/src/nlp.js`, `complaintHelpers.js`, `ComplaintResolveModal.tsx`):**
   - Exact PS 02 categories (`Bribery Allegation`, `Service Delay`, `Suspected Financial Irregularity`, `Misuse of Authority`, `Needs Human Review`), `< 0.55` low-confidence and Odia/Devanagari Unicode script fallback, highlighted keywords, and Confirm / Override audit logging. Citizens never see raw AI labels or other citizens' complaints.
   - `0.6 * text + 0.4 * metadata` duplicate/related detection with staff `Link Duplicate / Related / Dismiss` review controls.
   - Conflict-of-interest exclusion & `Declare Conflict & Recuse`, explainable Priority Scoring linked to project budget red flags (`Context Signals`), SLA targets with Admin `Simulate +7d SLA`, two-way citizen/staff replies, simulated Notification Outbox, SHA-256 hash-chained `audit_logs` + `Verify Chain Integrity`, and public `/privacy`, `/about/ai`, `/about/ai-tools` pages.
5. **Expo Mobile App Sync (`mobile-app/`):**
   - Aligned Citizen mobile app with 30-char validation, fictional-data confirm toggle, PII warning/masking, 12-char Secret Key receipt, and private `ID + Tracking Key` lookup + two-way replies.

## Deferred / Zero-Downtime Tradeoffs
- **Schema Preservation:** New complaint metadata, hash chains (`_chain`), evidence hashes, and follow-up threads are stored cleanly in existing `audit_logs.details` JSONB + Supabase Auth rather than altering live production Supabase tables, preventing live downtime during judging.
- **Native Binary Avoidance (`sharp`) & P2 Items:** Avoided native C++ `sharp` binaries for reliable Render/Windows builds; skipped P2 multi-language translation and public aggregate hotspot thresholds to keep core P0/P1 features rock-solid.

## Verification Results Observed Locally
- `node scratch/verify_ps02_backend.js`: Exited `0` — verified magic-byte rejection of spoofed PNGs and MIME mismatches, PII detection/masking, Odia fallback to `Needs Human Review`, unauthenticated `401` blocking, role registration/login (`officer`, `auditor`, `admin`), anonymous submit without exposing AI classification, `ID + Key` track isolation, automatic conflict recusal of named officer, read-only auditor `403` enforcement, SHA-256 audit chain verification (`verified: true`), SLA `+7d` simulation, and `429` tracking rate limiting.
- `npm run build` (`web-dashboard`): Exited `0` — compiled Next.js 15.5.29 cleanly across all 7 static routes (`/`, `/privacy`, `/about/ai`, `/about/ai-tools`).
- `tsc --noEmit` (`mobile-app`): Exited `0` with zero TypeScript errors.
