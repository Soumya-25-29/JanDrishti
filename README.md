# JanDrishti — Smart Citizen Grievance & Corruption Reporting Platform

JanDrishti connects a **Next.js Citizen Portal & Role-Based Staff Command Dashboard** and an **Expo / React Native Citizen App** through a hardened **Node.js + Express API** backed by **Supabase (PostgreSQL, Auth, Storage)** with an automatic Local Demo Store fallback.

> **Demo Notice:** This prototype uses fictional civic scenarios and synthetic test records only. A complaint or an AI suggestion is strictly an indicator for human review, never proof of wrongdoing.

---

## Architecture & Folders
- `supabase/` — PostgreSQL schema (`schema.sql`) and synthetic demo seed data (`seed.sql`)
- `backend/` — Node.js + Express API:
  - `src/auth.js` — User registration (`citizen`, `officer`, `supervisor`, `admin`, `auditor`), email/password login via Supabase Auth (or scrypt + HMAC in local demo mode), logout, JWT verification & RBAC middleware
  - `src/security.js` — Binary magic-byte file verification (`JPG`, `PNG`, `PDF`), SHA-256 evidence hashing, 12-char salted tracking keys (`XXXX-XXXX-XXXX`), PII regex detector/masker (phone, Aadhaar-style, PAN, email), IP rate limiters, and security headers
  - `src/nlp.js` — Zero-paid-API TF-IDF lexical/phrase classifier (`Bribery Allegation`, `Service Delay`, `Suspected Financial Irregularity`, `Misuse of Authority`, `Needs Human Review` including Odia/Devanagari Unicode fallback), weighted `0.6 text + 0.4 metadata` duplicate detector, SLA escalation rules, priority scorer, and conflict-of-interest recusal matcher
  - `src/redFlags.js` — Budget vs. progress mismatch (`>= 75%` spend with `<= 40%` progress), deadline overrun, and Haversine GPS distance calculator
  - `src/db.js` — Supabase PostgreSQL + Storage integration, SHA-256 hash-chained `audit_logs`, chain verifier, and Local Demo Store fallback (`backend/data/demo-db.json`)
- `web-dashboard/` — Next.js 15 + Tailwind CSS:
  - Public Citizen Portal: 3-card landing, 4-step guided registration, Limits of Anonymity + PII guard, ID + Secret Key tracker with two-way replies, Public Works Explorer
  - Role-Based Staff Dashboard: Real Register / Login / Logout, 30-min inactivity auto-logout, AI Confirm/Override with highlighted keywords, Related Complaints review, Right of Reply stage, Neutral Outcome codes, Conflict Recusal, `Verify Integrity` (evidence SHA-256) & `Verify Chain Integrity` (audit logs), Admin `+7d SLA` simulation & Retention dry-run
  - Transparency Pages: `/privacy`, `/about/ai`, `/about/ai-tools`
- `mobile-app/` — React Native + Expo SDK 57 Citizen App (`expo-camera` QR scanner, GPS location, camera/gallery evidence upload, ID + Secret Key tracker)

---

## Quick Start Locally

### 1. Backend API (`http://localhost:4000`)
```bash
cd backend
npm install
npm start
```
Without `.env`, the API starts cleanly in **Local Demo Store** mode. To connect Supabase, configure `backend/.env` (see `backend/.env.example`):
```env
PORT=4000
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
AUTH_SESSION_SECRET=optional-local-session-secret
```

### 2. Web Portal & Command Dashboard (`http://localhost:3000`)
```bash
cd web-dashboard
npm install
npm run dev
```
Configure `web-dashboard/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```
Open `http://localhost:3000` — use **Log In / Register** to create new accounts (`Citizen`, `Officer`, `Supervisor`, `Admin`, `Auditor`) or submit an anonymous complaint right away without logging in.

### 3. Mobile App (`mobile-app/`)
```bash
cd mobile-app
npm install
npx expo start --tunnel -c
```

---

## Key API Endpoints
- `GET /api/health`
- `POST /api/auth/register` | `POST /api/auth/login` | `POST /api/auth/logout` | `GET /api/auth/me`
- `POST /api/complaints/precheck` (PII check & related project suggestion)
- `POST /api/complaints` (rate-limited, honeypot + magic-byte validated upload, returns ID + one-time Tracking Key)
- `POST /api/complaints/track` (rate-limited `5/min/IP` ID + Tracking Key verification)
- `POST /api/complaints/:id/follow-up` (two-way protected citizen/staff replies)
- `GET /api/complaints` (Staff RBAC scoped queue with recusal filter)
- `POST /api/complaints/:id/ai-review` | `POST /api/complaints/:id/duplicate-review` | `POST /api/complaints/:id/recuse` | `POST /api/complaints/:id/reveal-pii` | `GET /api/complaints/:id/verify-evidence`
- `PATCH /api/complaints/:id` (Right of Reply + neutral outcome & justification)
- `GET /api/analytics/public-summary` | `GET /api/analytics/summary` | `GET /api/analytics/verify-chain` | `POST /api/analytics/simulate-sla` | `POST /api/analytics/retention-dry-run`
