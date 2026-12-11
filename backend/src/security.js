const crypto = require('crypto');

const ALLOWED_MAGIC_SIGNATURES = [
  {
    type: 'image/jpeg',
    ext: '.jpg',
    label: 'JPEG image',
    matches: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    type: 'image/png',
    ext: '.png',
    label: 'PNG image',
    matches: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  {
    type: 'application/pdf',
    ext: '.pdf',
    label: 'PDF document',
    matches: (buf) =>
      buf.length >= 5 &&
      buf[0] === 0x25 &&
      buf[1] === 0x50 &&
      buf[2] === 0x44 &&
      buf[3] === 0x46 &&
      buf[4] === 0x2d,
  },
];

/**
 * Verifies real binary file signature (magic bytes) rather than trusting browser MIME/extension.
 */
function verifyFileMagicBytes(buffer, declaredMime = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return { valid: false, error: 'Empty or corrupted evidence file.' };
  }

  const matched = ALLOWED_MAGIC_SIGNATURES.find((sig) => sig.matches(buffer));
  if (!matched) {
    return {
      valid: false,
      error: 'Invalid file signature (magic bytes). Only genuine JPG, PNG, and PDF files are accepted.',
    };
  }

  const normalizedMime = String(declaredMime || '').toLowerCase();
  const isJpegMime = normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg';
  const expectedMatches =
    (matched.type === 'image/jpeg' && (isJpegMime || !normalizedMime)) ||
    (matched.type === normalizedMime || !normalizedMime);

  if (!expectedMatches) {
    return {
      valid: false,
      error: `File extension/MIME (${normalizedMime}) does not match real ${matched.label} signature.`,
    };
  }

  return {
    valid: true,
    detectedType: matched.type,
    safeExt: matched.ext,
    label: matched.label,
  };
}

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || ''), 'utf8').digest('hex');
}

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomFromAlphabet(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return out;
}

function generateComplaintCode() {
  return `JD-2026-${randomFromAlphabet(6)}`;
}

function generateTrackingKey() {
  const raw = randomFromAlphabet(12);
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function normalizeTrackingKey(key) {
  return String(key || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashTrackingKey(rawKey) {
  const normalized = normalizeTrackingKey(rawKey);
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return { salt, hash };
}

function verifyTrackingKey(rawKey, storedHash, storedSalt) {
  if (!rawKey || !storedHash || !storedSalt) return false;
  const normalized = normalizeTrackingKey(rawKey);
  if (normalized.length < 8) return false;
  const computed = crypto.scryptSync(normalized, storedSalt, 32);
  const expected = Buffer.from(storedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

const PII_PATTERNS = [
  { label: 'Phone number', regex: /(?:\+91[\s-]?)?[6-9]\d{9}\b/g },
  { label: '12-digit ID (Aadhaar-style)', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g },
  { label: 'PAN-style code', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi },
  { label: 'Email address', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
];

function detectPiiPatterns(text) {
  const str = String(text || '');
  const found = [];
  for (const p of PII_PATTERNS) {
    const matches = str.match(p.regex);
    if (matches && matches.length > 0) {
      found.push({ type: p.label, count: matches.length });
    }
  }
  return found;
}

function maskPiiText(text) {
  let masked = String(text || '');
  for (const p of PII_PATTERNS) {
    masked = masked.replace(p.regex, '[REDACTED-PII]');
  }
  return masked;
}

function sanitizeText(val, maxLen = 4000) {
  return String(val || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({ windowMs = 60000, maxAttempts = 5, message = 'Too many attempts. Please wait and try again.' } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.baseUrl || ''}${req.route?.path || ''}:${getClientIp(req)}`;
    const record = hits.get(key) || { count: 0, resetAt: now + windowMs };

    if (now > record.resetAt) {
      record.count = 0;
      record.resetAt = now + windowMs;
    }

    record.count += 1;
    hits.set(key, record);

    if (record.count > maxAttempts) {
      const retrySec = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.set('Retry-After', String(retrySec));
      return res.status(429).json({
        error: `${message} (Retry in ${retrySec}s)`,
      });
    }

    next();
  };
}

function securityHeadersMiddleware(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  next();
}

module.exports = {
  verifyFileMagicBytes,
  sha256Buffer,
  sha256Hex,
  generateComplaintCode,
  generateTrackingKey,
  normalizeTrackingKey,
  hashTrackingKey,
  verifyTrackingKey,
  detectPiiPatterns,
  maskPiiText,
  sanitizeText,
  createRateLimiter,
  securityHeadersMiddleware,
};
