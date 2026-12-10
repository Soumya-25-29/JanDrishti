# JanDrishti — Master Hackathon PPT Content (Mandatory 10-Slide Template)

This content preserves **100% of your mandatory Anti-Corruption Hackathon PPT template structure**, fixes all grammar/first-person issues, aligns every technical claim with your **actual working codebase**, and upgrades **Slide 5 (Technical Approach)** and **Slide 8 (Research & References)** to SIH-level quality.

> **Layout Tip:** Keep the 3 logos (CVRGU, NSS, CSE Society) small in a single corner header/footer strip so slides have clean breathing room. Also drop [jandrishti-technical-flow.svg](./jandrishti-technical-flow.svg) (or `.png`) onto **Slide 5** right above/beside the 4 pipeline cards.

---

## Slide 1 — Cover
- **Top Tagline:** `TRANSPARENCY · ACCOUNTABILITY · INTEGRITY`
- **Event:** `ANTI-CORRUPTION HACKATHON`
- **Project Name:** `JanDrishti`
- **One-line Pitch:** `See every rupee, scan any project QR, and report civic fraud with photo & GPS proof—connecting citizens directly to government oversight.`
- **TEAM:** `ZERO TOLERANCE`
- **PROBLEM STATEMENT:** `Public Fund Transparency in Civic Projects`
- **DATE:** `6th December 2026`

---

## Slide 2 — `01 · TEAM MEMBERS` (`Meet the team`)
- **Subtitle:** `Team Zero Tolerance · C.V. Raman Global University · Building full-stack civic tech that turns public-works data into citizen-verified accountability.`
- **SM:** `Soumya Ranjan Mohapatra` — `Mobile & Frontend · React Native (Expo) · UI/UX`
- **AR:** `Amit Kumar Rudra` — `Backend & Cloud · Node.js · Express · Supabase`
- **AS:** `Anik Shee` — `Analytics & Red-Flag Logic · Next.js Dashboard`
- **SS:** `Sneha Sen` — `Policy Research · Civic Data · Presentation`

---

## Slide 3 — `02 · PROBLEM STATEMENT` (`The problem`)
- **Main Sentence:** `Every year, public funds build roads, schools, hospitals, and water systems, yet opaque records let poor quality, delays, and fund misuse go unchecked while citizens have no trusted way to verify or report them.`
- **WHERE IT HAPPENS:** `Local civic infrastructure—roads, schools, PHCs, drinking water, and drainage—where sanctioned budgets, contractor bills, and progress remain buried in scattered files.`
- **WHO IS AFFECTED:** `Ordinary citizens endure crumbling roads, stalled water pipelines, and unsafe facilities; honest contractors also lose fair opportunities when corner-cutting goes unpenalized.`
- **WHY IT PERSISTS:** `Up to 30% of public infrastructure investment is lost to inefficiencies and corruption (IMF / OCP). Citizens cannot compare reported spending with on-site progress or track whether complaints lead to action.`
- **Source Line:** `Sources: CAG of India Infrastructure Audit Reports (cag.gov.in) · IMF & Open Contracting Partnership OC4IDS (open-contracting.org)`

---

## Slide 4 — `03 · PROPOSED SOLUTION` (`Proposed solution`)
- **Lead Sentence:** `JanDrishti is a connected mobile-and-web civic platform that helps citizens, officials, and auditors detect and stop fund misuse by linking public project budgets with on-site citizen verification.`
- **Differentiator:** `Unlike generic grievance portals, JanDrishti ties every complaint directly to a project’s approved budget, physical progress, and automated fraud red flags in one closed loop.`
- **Core Feature 1 — QR Signboard & Code Explorer:** `Citizens scan a site signboard QR code or search by Project Code (e.g., JD-2026-001) in the mobile app to view sanctioned budget, bills, contractor, and officer details.`
- **Core Feature 2 — Automated Red-Flag & Geo-Check:** `Flags projects when spending hits ≥ 75% with ≤ 40% physical work done, verifies complaint GPS distance from site (Haversine), and supports optional anonymous reporting.`
- **Core Feature 3 — Closed-Loop Govt Command & Audit Trail:** `Officials triage photo-backed alerts on the Next.js dashboard, assign field inspectors, and upload repair proof; every edit writes to an immutable audit log.`

---

## Slide 5 — `04 · TECHNICAL APPROACH` (`Technical approach`)
*(Include the visual architecture flow diagram on this slide alongside the 4 template blocks.)*

- **`01 · INPUT`:** `Project work orders, sanctioned budgets, vendor bills, and citizen reports (issue type, live camera/gallery photo, GPS coordinates, optional anonymity).`
- **`02 · PROCESS`:** `Unified Node.js + Express REST API validates entries, uploads photo evidence to Supabase Storage, computes Haversine GPS distance from the project site, and writes append-only audit logs.`
- **`03 · ANALYSE`:** `Automated Red-Flag Engine checks budget-vs-progress mismatch (≥ 75% spent at ≤ 40% work), budget overruns, overdue deadlines, and high local complaint/upvote density.`
- **`04 · OUTPUT`:** `Citizen Expo Mobile App (QR scan, budget cards, complaint tracker) + Government Next.js Dashboard (KPIs, spend charts, printable site QR generator, inspector resolution queue).`
- **`TECH STACK`:** `React Native (Expo SDK 57) · Next.js 15 & Tailwind CSS · Node.js & Express · Supabase (PostgreSQL & Storage) · qrcode.react`
- **`DATA SOURCES`:** `Municipal / PWD work orders & budgets, contractor/officer registries, RTI Sec. 4 proactive disclosures, and citizen geo-tagged field reports.`
- **`PRIVACY AND SECURITY`:** `Optional anonymous reporting (no forced phone/name), role-based officer passcode/access, HTTPS API, and immutable audit_logs preventing silent complaint deletion.`
- **`AI TOOLS USED`:** `Google Antigravity (architecture design, full-stack prototyping, automated code verification & testing)`

---

## Slide 6 — `05 · FEASIBILITY & VIABILITY` (`Feasibility and viability`)
- **One-line Answer:** `JanDrishti is already built as a working mobile + web MVP on free-tier cloud infrastructure and scales sustainably across wards through low-cost municipal adoption.`
- **FEASIBILITY:**
  - `Technical:` **Working MVP built today**—Expo mobile app (QR scanner, camera, GPS), Next.js Govt Dashboard, Node.js API, and Supabase Postgres schema.
  - `Resources:` 4-member engineering team, RTI Sec. 4 public work-order datasets, and free-tier cloud hosting (Supabase, Render, Vercel, Expo).
  - `Timeline:` Core prototype live now; **4–6 weeks** to run a 1-ward municipal pilot with QR signboards and officer training.
- **VIABILITY:**
  - `Adoption:` Citizens, RWAs, and social auditors use the mobile app; municipal/PWD nodal officers manage projects and close alerts on the web dashboard.
  - `Cost:` Zero-CAPEX launch on free tiers; city-scale cloud hosting costs < ₹3,000/month, fundable via Smart City grants or CSR.
  - `Legal and ethical:` Aligned with RTI Act 2005 Sec. 4(1)(b); optional anonymity protects whistleblowers, while GPS proximity checks + community upvotes curb spam.

---

## Slide 7 — `06 · IMPACT & BENEFITS` (`Impact and benefits`)
- **Intro:** `Measured pilot targets paired with proven Indian civic-tech benchmarks (pilot targets clearly labelled as estimates).`
- **CITIZENS (`< 2 min` — Pilot target):** `Time to scan a site QR code, inspect budget vs. work progress, and submit a geo-tagged photo complaint with live status tracking.`
- **GOVERNMENT (`1 view` — Pilot target):** `Single command view of sanctioned budgets, logged bills, automated red-flag anomalies, and field inspector closure proof.`
- **SOCIETY (`93%` — Benchmark):** `Grievance resolution rate proven at scale by India's Swachhata geo-tagged platform across 4,503 cities—JanDrishti brings that same loop to public works.`
- **Source / Assumption Line:** `Sources: Janaagraha / MoHUA Swachhata Platform (2.7 Cr+ complaints, 93% resolution across 4,503 cities). "< 2 min" and "1 view" are 1-ward pilot targets.`

---

## Slide 8 — `07 · RESEARCH & REFERENCES` (`Research and references`)
- **WHAT WE STUDIED:**
  - **Infrastructure Audit Gaps:** CAG PWD, road, and water supply audit reports + IMF/OCP finding that up to **30% of infrastructure value** is lost to delays, overruns, and weak oversight.
  - **Existing Civic-Tech Benchmarks:** *PMGSY OMMAS / Meri Sadak* (rural road feedback), *eGramSwaraj + PFMS* (Panchayat fund tracking), and *Swachhata-MoHUA* (geo-tagged citizen photo + engineer closure loop).
  - **Legal & Open Data Standards:** *RTI Act 2005 Section 4(1)(b)* (mandatory proactive disclosure of budgets & works) and *Open Contracting for Infrastructure Data Standard (OC4IDS)*.
- **REFERENCES:**
  1. Government of India, *Right to Information Act, 2005 — Section 4(1)(b) Proactive Disclosure*, 2005 — https://rti.gov.in · https://www.indiacode.nic.in
  2. Comptroller and Auditor General of India (CAG), *Infrastructure, Roads & Water Audit Reports*, 2024–2025 — https://cag.gov.in · https://digitalreports.cag.gov.in
  3. Ministry of Rural Development, *PMGSY OMMAS & Meri Sadak Citizen Feedback System* — https://pmgsy.nic.in
  4. Ministry of Panchayati Raj & Ministry of Finance, *eGramSwaraj & PFMS Portal* — https://egramswaraj.gov.in · https://pfms.nic.in
  5. Open Contracting Partnership, *Open Contracting for Infrastructure Data Standard (OC4IDS)* — https://standard.open-contracting.org
  6. Janaagraha / MoHUA & DARPG, *Swachhata Civic Tech Benchmarks & CPGRAMS* — https://www.janaagraha.org · https://pgportal.gov.in
  7. Government of India, *Open Government Data Platform India* — https://data.gov.in

---

## Slide 9 — `08 · CONCLUSION` (`Conclusion`)
- **Restatement:** `Opaque public-works records hide delays, poor construction quality, and fund misuse from the citizens who depend on them. JanDrishti bridges this gap by connecting a QR-and-GPS Citizen Mobile App with a real-time Government Command Dashboard.`
- **WHAT WE BUILT:** `A working end-to-end prototype: Expo mobile app (QR scanner, photo + GPS reporting), Node.js Red-Flag API, Supabase DB, and Next.js Govt Dashboard.`
- **WHAT IT CHANGES:** `Turns buried budget files into public, site-verified project cards with automated fraud alerts and an unerasable complaint resolution trail.`
- **NEXT STEPS:** `Connect production Supabase & deploy to Render/Vercel, pilot QR signboards in one local ward, and add Odia/Hindi multilingual support.`

---

## Slide 10 — `QUESTIONS AND FEEDBACK WELCOME`
- **Heading:** `Thank you.`
- **Closing Line:** `We welcome judge feedback, civic mentors, and municipal pilot partners to take JanDrishti from our working prototype to a live ward.`
- **EMAIL:** `amitkumarrudra680@gmail.com`
- **GITHUB:** `github.com/<your-username>/JanDrishti` *(update once pushed)*
- **LIVE DEMO:** `<your-vercel-url>.vercel.app` *(update once deployed)*
