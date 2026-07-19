const crypto = require('crypto');

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SLUG_PATTERN = /^[a-z0-9-]+$/;

function isValidSlug(slug) {
  return typeof slug === 'string' && slug.length > 0 && slug.length <= 64 && SLUG_PATTERN.test(slug);
}

function hashPassword(password, salt) {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, useSalt, 64).toString('hex');
  return `${useSalt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hashHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getSecret() {
  const secret = process.env.VIP_SESSION_SECRET;
  if (!secret) {
    throw new Error('VIP_SESSION_SECRET environment variable is not set');
  }
  return secret;
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signSession(client) {
  const payload = { client, exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000 };
  const payloadPart = base64url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', getSecret()).update(payloadPart).digest('base64url');
  return `${payloadPart}.${signature}`;
}

function verifySession(token, expectedClient) {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [payloadPart, signature] = token.split('.');
  const expectedSignature = crypto.createHmac('sha256', getSecret()).update(payloadPart).digest('base64url');
  const sigBuf = Buffer.from(signature || '');
  const expectedBuf = Buffer.from(expectedSignature);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch (e) {
    return false;
  }
  if (!payload || payload.exp < Date.now()) return false;
  if (expectedClient && payload.client !== expectedClient) return false;
  return true;
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  });
  return out;
}

function sessionCookieHeader(token) {
  return `vip_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
}

function clearSessionCookieHeader() {
  return 'vip_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0';
}

module.exports = {
  isValidSlug,
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  parseCookies,
  sessionCookieHeader,
  clearSessionCookieHeader,
};
