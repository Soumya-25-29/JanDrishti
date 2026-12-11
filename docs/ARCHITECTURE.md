# JanDrishti System Architecture & Data Flow (PS 02)

## 1. High-Level Components

```
[Citizen Web Browser / Expo Mobile App]
   │  (4-Step Guided Wizard, Precheck PII Guard, Secret Key Tracker, QR Scan)
   ▼
[Vercel: Next.js 15 App] ──── HTTPS + Bearer JWT / FormData ────► [Render: Node.js + Express API]
   │  (Public Pages: /, /privacy, /about/ai, /about/ai-tools)         │
   │  (Role-Based Command: Officer, Supervisor, Admin, Auditor)        ├─► security.js (Magic Bytes, SHA-256, Scrypt Keys, PII Masking, Rate Limit)
                                                                       ├─► auth.js (Supabase Auth / Scrypt Fallback, RBAC & Recusal)
                                                                       ├─► nlp.js (Offline Classifier, Unicode Guard, 0.6/0.4 Similarity, SLA/Priority)
                                                                       └─► db.js (Hash-Chained audit_logs + Storage)
                                                                             │
                                                                             ▼
                                                                    [Supabase Cloud: PostgreSQL + Evidence Storage + Auth]
```

## 2. Complaint Lifecycle (Submission to Due-Process Resolution)
1. **Citizen Registration:** Citizen completes 4-step wizard (`Incident -> Evidence -> Privacy -> Review`), optionally confirms PII redaction on anonymous mode, attaches up to 5 validated `JPG/PNG/PDF` files, and accepts fictional-data confirmation.
2. **Server Validation & Cryptography:** API runs honeypot check, rate limiting, binary magic-byte inspection, UUID renaming, SHA-256 evidence fingerprinting, salted `scryptSync` hashing for the 12-character Tracking Key, conflict-recusal detection, and stores an `Acknowledged` record plus SHA-256 hash-chained `COMPLAINT_SUBMITTED` audit entry.
3. **Private Triage (Staff Only):** Offline NLP produces a suggested category + highlighted keywords (`Needs Human Review` if `<0.55` or Odia/Devanagari). Duplicate similarity matches related cases (`0.6*text + 0.4*metadata`). Project budget red flags feed into Priority Score & Context Signals.
4. **Due Process & Resolution:** Conflicted/named staff are automatically excluded or may self-recuse upward (`Officer -> Supervisor -> Admin`). Staff use the `Response Requested` Right-of-Reply stage before recording a neutral outcome (`Substantiated`, `Partially substantiated`, `Not substantiated`, `Insufficient evidence`, `Referred to competent authority`) with a mandatory written reason.
5. **Independent Audit:** `Admin` and read-only `Auditor` inspect SHA-256 evidence integrity, verify the audit log hash chain (`Verify Chain Integrity`), and review 6m/24m/5y retention policies.
