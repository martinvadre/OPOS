const sessionDuration = 30 * 24 * 60 * 60;
const sessionRenewalWindow = sessionDuration - 24 * 60 * 60;

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

const profilePattern = '[1-9][0-9]{0,9}';

function selectedProfile(req) {
  const header = req.headers['x-opos-profile'];
  if (header === undefined || header === 'default') return undefined;
  return typeof header === 'string' && new RegExp(`^${profilePattern}$`).test(header) ? header : '';
}

function sessionCookie(token, secure, profile) {
  const name = profile ? `pos_profile_${profile}` : 'pos_session';
  return `${name}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${token ? sessionDuration : 0}${secure ? '; Secure' : ''}`;
}

function browserSessions(req) {
  const pattern = new RegExp(`^(?:pos_session|pos_profile_(${profilePattern}))=([a-f0-9]{64})$`);
  const sessions = new Map();
  for (const cookie of (req.headers.cookie || '').split(';')) {
    const match = pattern.exec(cookie.trim());
    if (match && !sessions.has(match[1])) sessions.set(match[1], match[2]);
  }
  return sessions;
}

function sessionToken(req, profile = selectedProfile(req)) {
  return browserSessions(req).get(profile);
}

function signInCookies(req, token, secure, accountId, addProfile) {
  const profile = sessionCookie(token, secure, accountId);
  if (addProfile) return profile;
  const initial = sessionCookie(token, secure);
  return req.headers['x-opos-profile'] ? [initial, profile] : initial;
}

module.exports = { normalizeEmail, sessionCookie, sessionToken, selectedProfile, browserSessions, signInCookies, sessionDuration, sessionRenewalWindow };
