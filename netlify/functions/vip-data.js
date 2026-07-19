const fs = require('fs');
const path = require('path');
const { isValidSlug, verifySession, parseCookies } = require('./_shared/auth');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const client = event.queryStringParameters && event.queryStringParameters.client;

  if (!isValidSlug(client)) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing or invalid client' }) };
  }

  const cookies = parseCookies(event.headers.cookie || event.headers.Cookie);

  let sessionValid;
  try {
    sessionValid = verifySession(cookies.vip_session, client);
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Server is not configured (missing session secret)' }) };
  }

  if (!sessionValid) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Not signed in' }) };
  }

  const dataPath = path.join(__dirname, 'data', `${client}.json`);
  if (!fs.existsSync(dataPath)) {
    return { statusCode: 404, body: JSON.stringify({ error: 'Dashboard not found' }) };
  }

  const data = fs.readFileSync(dataPath, 'utf8');

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: data,
  };
};
