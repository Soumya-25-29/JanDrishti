const crypto = require('crypto');
const express = require('express');
const {
  isSupabaseConfigured,
  supabase,
  createAuthClient,
  readDemoDb,
  writeDemoDb,
  recordAuditLog,
} = require('./db');
const { createRateLimiter, maskPiiText, sanitizeText } = require('./security');

const router = express.Router();

const VALID_ROLES = ['citizen', 'officer', 'supervisor', 'admin', 'auditor'];
const STAFF_ROLES = new Set(['officer', 'supervisor', 'admin', 'auditor']);

const ROLE_LEVELS = {
  citizen: 0,
  officer: 1,
  supervisor: 2,
  admin: 3,
  auditor: 3,
};

const revokedDemoTokens = new Set();

function getSessionSecret() {
  return (
    process.env.AUTH_SESSION_SECRET ||
    crypto
      .createHash('sha256')
      .update(`${process.env.SUPABASE_SERVICE_ROLE_KEY || 'local-demo-key'}:jandrishti-session`)
      .digest('hex')
  );
}

function hashDemoPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyDemoPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function signDemoToken(user) {
  const expMs = Date.now() + 8 * 60 * 60 * 1000;
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department || '',
    level: ROLE_LEVELS[user.role] ?? 0,
    exp: expMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return { token: `jd.${encoded}.${sig}`, expiresAt: new Date(expMs).toISOString() };
}

function verifyDemoToken(token) {
  if (!token || revokedDemoTokens.has(token)) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3 || parts[0] !== 'jd') return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      id: parsed.sub,
      email: parsed.email,
      name: parsed.name,
      role: parsed.role,
      department: parsed.department || '',
      level: ROLE_LEVELS[parsed.role] ?? 0,
    };
  } catch {
    return null;
  }
}

function mapSupabaseUser(sbUser) {
  const meta = sbUser.user_metadata || {};
  const role = VALID_ROLES.includes(meta.role) ? meta.role : 'citizen';
  return {
    id: sbUser.id,
    email: sbUser.email,
    name: meta.name || sbUser.email?.split('@')[0] || 'User',
    role,
    department: meta.department || '',
    level: ROLE_LEVELS[role] ?? 0,
  };
}

async function resolveUserFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;

  if (isSupabaseConfigured) {
    if (token.startsWith('jd.')) {
      return verifyDemoToken(token);
    }
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    return { user: mapSupabaseUser(data.user), token };
  }

  const demoUser = verifyDemoToken(token);
  return demoUser ? { user: demoUser, token } : null;
}

async function attachUserIfPresent(req, _res, next) {
  try {
    const resolved = await resolveUserFromRequest(req);
    if (resolved) {
      req.user = resolved.user;
      req.authToken = resolved.token;
    }
  } catch {
    // Non-fatal on optional routes
  }
  next();
}

async function requireAuth(req, res, next) {
  try {
    const resolved = await resolveUserFromRequest(req);
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    req.user = resolved.user;
    req.authToken = resolved.token;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }
}

function requireStaffRole(allowedRoles = ['officer', 'supervisor', 'admin', 'auditor']) {
  const allowed = new Set(allowedRoles);
  return async (req, res, next) => {
    try {
      const resolved = await resolveUserFromRequest(req);
      if (!resolved) {
        return res.status(401).json({ error: 'Staff authentication required. Please log in.' });
      }
      if (!allowed.has(resolved.user.role)) {
        await recordAuditLog({
          entity_type: 'project',
          entity_id: resolved.user.id,
          action: 'ACCESS_DENIED',
          actor: resolved.user.name,
          actor_role: resolved.user.role,
          details: { path: req.originalUrl, reason: 'Insufficient role privilege' },
        });
        return res.status(403).json({
          error: `Access denied for role "${resolved.user.role}". Required: ${allowedRoles.join(', ')}.`,
        });
      }
      req.user = resolved.user;
      req.authToken = resolved.token;
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired staff session.' });
    }
  };
}

const authRateLimiter = createRateLimiter({
  windowMs: 60000,
  maxAttempts: 12,
  message: 'Too many authentication attempts. Please wait a minute.',
});

// POST /api/auth/register (New user registration with role & department)
router.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const rawName = sanitizeText(req.body?.name, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'citizen').trim().toLowerCase();
    const department = sanitizeText(req.body?.department || '', 100);

    if (rawName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }
    if (STAFF_ROLES.has(role) && !department) {
      return res
        .status(400)
        .json({ error: 'Department / office name is required for staff registration.' });
    }

    if (isSupabaseConfigured) {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          name: rawName,
          role,
          department,
          level: ROLE_LEVELS[role],
        },
      });
      if (createErr) {
        const msg = createErr.message || 'Registration failed';
        const status = /already/i.test(msg) ? 409 : 400;
        return res.status(status).json({ error: msg });
      }

      const authClient = createAuthClient();
      const { data: signedIn, error: signErr } = await authClient.auth.signInWithPassword({
        email,
        password,
      });
      if (signErr || !signedIn?.session) {
        return res.status(500).json({ error: signErr?.message || 'Unable to establish session' });
      }

      const user = mapSupabaseUser(created.user);
      await recordAuditLog({
        entity_type: 'project',
        entity_id: user.id,
        action: 'USER_REGISTERED',
        actor: user.name,
        actor_role: user.role,
        details: { email: maskPiiText(email), role: user.role, department: user.department },
      });

      return res.status(201).json({
        user,
        token: signedIn.session.access_token,
        expiresAt: new Date(Date.now() + (signedIn.session.expires_in || 3600) * 1000).toISOString(),
      });
    }

    // Demo Store fallback
    const db = readDemoDb();
    if (db.users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const user = {
      id: crypto.randomUUID(),
      email,
      name: rawName,
      role,
      department,
      level: ROLE_LEVELS[role],
      passwordHash: hashDemoPassword(password),
      created_at: new Date().toISOString(),
    };
    db.users.push(user);
    writeDemoDb(db);

    const { token, expiresAt } = signDemoToken(user);
    await recordAuditLog({
      entity_type: 'project',
      entity_id: user.id,
      action: 'USER_REGISTERED',
      actor: user.name,
      actor_role: user.role,
      details: { email: maskPiiText(email), role: user.role, department: user.department },
    });

    return res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        department: user.department,
        level: user.level,
      },
      token,
      expiresAt,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login (Existing user login)
router.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    if (isSupabaseConfigured) {
      const authClient = createAuthClient();
      const { data, error } = await authClient.auth.signInWithPassword({ email, password });
      if (error || !data?.session || !data?.user) {
        await recordAuditLog({
          entity_type: 'project',
          entity_id: crypto.randomUUID(),
          action: 'LOGIN_FAILED',
          actor: 'Anonymous Login Attempt',
          actor_role: 'anonymous',
          details: { attemptedEmail: maskPiiText(email) },
        });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const user = mapSupabaseUser(data.user);
      await recordAuditLog({
        entity_type: 'project',
        entity_id: user.id,
        action: 'USER_LOGIN',
        actor: user.name,
        actor_role: user.role,
        details: { role: user.role, department: user.department },
      });

      return res.json({
        user,
        token: data.session.access_token,
        expiresAt: new Date(Date.now() + (data.session.expires_in || 3600) * 1000).toISOString(),
      });
    }

    const db = readDemoDb();
    const found = db.users.find((u) => u.email === email);
    if (!found || !verifyDemoPassword(password, found.passwordHash)) {
      await recordAuditLog({
        entity_type: 'project',
        entity_id: crypto.randomUUID(),
        action: 'LOGIN_FAILED',
        actor: 'Anonymous Login Attempt',
        actor_role: 'anonymous',
        details: { attemptedEmail: maskPiiText(email) },
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const safeUser = {
      id: found.id,
      email: found.email,
      name: found.name,
      role: found.role,
      department: found.department,
      level: found.level,
    };
    const { token, expiresAt } = signDemoToken(safeUser);
    await recordAuditLog({
      entity_type: 'project',
      entity_id: safeUser.id,
      action: 'USER_LOGIN',
      actor: safeUser.name,
      actor_role: safeUser.role,
      details: { role: safeUser.role, department: safeUser.department },
    });

    res.json({ user: safeUser, token, expiresAt });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me (Verify session & return user profile)
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// POST /api/auth/logout
router.post('/logout', attachUserIfPresent, async (req, res) => {
  if (req.authToken) {
    revokedDemoTokens.add(req.authToken);
    if (isSupabaseConfigured && !req.authToken.startsWith('jd.')) {
      try {
        await supabase.auth.admin.signOut(req.authToken);
      } catch {
        // Ignore if session already expired
      }
    }
  }
  if (req.user) {
    await recordAuditLog({
      entity_type: 'project',
      entity_id: req.user.id,
      action: 'USER_LOGOUT',
      actor: req.user.name,
      actor_role: req.user.role,
      details: { reason: req.body?.reason || 'User initiated sign out' },
    });
  }
  res.json({ ok: true });
});

module.exports = {
  authRouter: router,
  attachUserIfPresent,
  requireAuth,
  requireStaffRole,
  STAFF_ROLES,
  ROLE_LEVELS,
};
