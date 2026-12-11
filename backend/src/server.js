require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { isSupabaseConfigured, LOCAL_UPLOADS_DIR } = require('./db');
const projectsRouter = require('./routes/projects');
const complaintsRouter = require('./routes/complaints');
const analyticsRouter = require('./routes/analytics');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(LOCAL_UPLOADS_DIR));

app.get('/', (req, res) => {
  res.json({
    ok: true,
    service: 'JanDrishti API',
    mode: isSupabaseConfigured ? 'supabase' : 'demo',
    endpoints: [
      '/api/health',
      '/api/projects',
      '/api/complaints',
      '/api/complaints/classify',
      '/api/complaints/track/:code',
      '/api/analytics/summary',
    ],
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'JanDrishti API',
    mode: isSupabaseConfigured ? 'supabase' : 'demo',
    timestamp: new Date().toISOString(),
  });
});

// Lightweight officer passcode verification for hackathon Govt Dashboard
app.post('/api/auth/officer-login', (req, res) => {
  const expected = process.env.GOVT_ADMIN_PASSCODE || 'jandrishti2026';
  const { passcode, officerName } = req.body || {};
  if (passcode !== expected) {
    return res.status(401).json({ error: 'Invalid officer passcode' });
  }
  res.json({
    authenticated: true,
    officerName: officerName?.trim() || 'Nodal Officer (Bhubaneswar)',
    role: 'officer',
  });
});

app.use('/api/projects', projectsRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/analytics', analyticsRouter);

app.use((err, req, res, _next) => {
  console.error('[JanDrishti API Error]:', err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(
    `JanDrishti API running on http://localhost:${PORT} (mode: ${isSupabaseConfigured ? 'Supabase' : 'Local Demo Store'})`
  );
});
