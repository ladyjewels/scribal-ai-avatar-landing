const fs = require('fs');
const path = require('path');
const { isValidSlug, verifyPassword, signSession, sessionCookieHeader } = require('./_shared/auth');

const clients = JSON.parse(fs.readFileSync(path.join(__dirname, 'clients.json'), 'utf8'));

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid request body' }) };
  }

  const { client, password } = body;

  if (!isValidSlug(client) || typeof password !== 'string' || !password) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing client or password' }) };
  }

  const record = clients[client];
  // Always run a verify (even for unknown clients, against a dummy hash) so
  // response timing doesn't reveal whether the client slug exists.
  const hashToCheck = record ? record.passwordHash : '0000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';
  const passwordOk = verifyPassword(password, hashToCheck);

  if (!record || !passwordOk) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Incorrect password' }) };
  }

  let token;
  try {
    token = signSession(client);
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Server is not configured (missing session secret)' }) };
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': sessionCookieHeader(token),
    },
    body: JSON.stringify({ ok: true }),
  };
};
