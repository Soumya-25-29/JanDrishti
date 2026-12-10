# JanDrishti — Public Works Transparency & Citizen Grievance Platform

JanDrishti connects a **Citizen Mobile App (React Native / Expo)** and a **Government Web Dashboard (Next.js)** through a shared **Node.js + Express API** backed by **Supabase (PostgreSQL + Storage)**.

## Architecture
- `supabase/` — PostgreSQL schema (`schema.sql`) and hackathon demo seed data (`seed.sql`)
- `backend/` — Node.js Express REST API with automated red-flag detection, GPS distance verification, photo upload, immutable audit logs, and automatic Local Demo Store fallback
- `web-dashboard/` — Next.js + Tailwind CSS Government Command Dashboard (KPIs, Budget vs. Spent charts, QR Code generator for construction signboards, Complaint Resolution queue)
- `mobile-app/` — React Native + Expo Citizen Mobile App (browse local projects, inspect budgets/expenses, report fraud/poor quality with camera & GPS, track & upvote reports)

---

## 1. Quick Start Locally (Works Immediately — Even Before Supabase Setup)

### A. Start the Backend API (`http://localhost:4000`)
```bash
cd backend
npm install
npm start
```
> Without `.env`, the backend automatically runs in **Local Demo Store** mode (`backend/data/demo-db.json`) so you can test the full Citizen App -> Govt Dashboard loop right away.

### B. Start the Government Web Dashboard (`http://localhost:3000`)
```bash
cd web-dashboard
npm install
npm run dev
```
Open `http://localhost:3000` and sign in with demo passcode: `jandrishti2026`.

### C. Start the Citizen Mobile App (Expo Go)
```bash
cd mobile-app
npm install
npx expo start
```
- Scan the QR code using the **Expo Go** app on Android/iOS.
- On your phone, tap the ⚙️ icon in the top-right corner of the app and enter your laptop's Wi-Fi IP (e.g. `http://192.168.1.5:4000`), or your deployed Render URL.

---

## 2. Connect Free Supabase Database & Photo Storage
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** → paste and run `supabase/schema.sql`, then run `supabase/seed.sql`.
3. Go to **Project Settings → API** and copy your `Project URL` and `service_role` key.
4. Create `backend/.env` from `backend/.env.example`:
   ```env
   PORT=4000
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   GOVT_ADMIN_PASSCODE=jandrishti2026
   ```
5. Restart `backend` — `/api/health` will now report `"mode": "supabase"`.

---

## 3. Push to GitHub & Host for Free
```bash
git init
git add .
git commit -m "Initial JanDrishti hackathon build"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/JanDrishti.git
git push -u origin main
```
- **Node.js API (Free on Render):** Create a Web Service → connect repo → Root Directory: `backend` → Build: `npm install` → Start: `npm start` → add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GOVT_ADMIN_PASSCODE` env vars.
- **Govt Dashboard (Free on Vercel):** Import repo → Root Directory: `web-dashboard` → add `NEXT_PUBLIC_API_URL=https://your-render-api.onrender.com` → Deploy.
- **Citizen Mobile App (Free via Expo Go / EAS):** Run `npx expo start --tunnel` for live QR demo, or use Expo EAS Build free tier to build an installable Android `.apk`.
