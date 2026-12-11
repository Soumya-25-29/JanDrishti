require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { isSupabaseConfigured, LOCAL_UPLOADS_DIR } = require('./db');
const { securityHeadersMiddleware } = require('./security');
const { authRouter } = require('./auth');
const projectsRouter = require('./routes/projects');
const complaintsRouter = require('./routes/complaints');
const analyticsRouter = require('./routes/analytics');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(securityHeadersMiddleware);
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
      '/api/auth/register',
      '/api/auth/login',
      '/api/auth/logout',
      '/api/auth/me',
      '/api/projects',
      '/api/complaints',
      '/api/complaints/precheck',
      '/api/complaints/track',
      '/api/analytics/public-summary',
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

app.use('/api/auth', authRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/analytics', analyticsRouter);

app.use((err, _req, res, _next) => {
  console.error('[JanDrishti API Error]:', err);
  const status = err.status || 500;
  // Never leak stack traces to HTTP clients
  res.status(status).json({ error: status < 500 ? err.message : 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(
    `JanDrishti API running on http://localhost:${PORT} (mode: ${isSupabaseConfigured ? 'Supabase' : 'Local Demo Store'})`
  );
});
