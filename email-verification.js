const crypto = require('node:crypto');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_INTERVAL_MS = 60 * 1000;
const RESEND_HOUR_MS = 60 * 60 * 1000;
const RESEND_MAX_PER_HOUR = 5;

const invalidLink = 'This verification link is invalid or has already been used.';
const expiredLink = 'This verification link has expired. Request a new one from Settings.';
const resendWait = 'Wait a minute before requesting another verification email';
const resendHourly = 'Too many verification emails. Try again later.';
const missingEmail = 'Add an email address before verifying it';
const verificationBlocked = 'Verify your email to continue';
const mailNotConfigured = 'Verification email is not configured';

const schemaStatements = [
  'ALTER TABLE pos_credentials ADD COLUMN IF NOT EXISTS email_verified_at timestamptz',
  'ALTER TABLE pos_credentials ADD COLUMN IF NOT EXISTS email_verification_required boolean NOT NULL DEFAULT false',
  `CREATE TABLE IF NOT EXISTS pos_email_verifications (
     token_hash text PRIMARY KEY,
     account_id integer NOT NULL,
     email text NOT NULL,
     expires_at timestamptz NOT NULL,
     used_at timestamptz,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  'CREATE INDEX IF NOT EXISTS pos_email_verifications_account_created ON pos_email_verifications (account_id, created_at DESC)',
];

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createVerification(email, now = Date.now()) {
  const token = crypto.randomBytes(32).toString('base64url');
  return {
    token,
    record: {
      tokenHash: hashToken(token),
      email,
      expiresAt: now + TOKEN_TTL_MS,
      usedAt: null,
      sentAt: now,
    },
  };
}

function assessToken(record, now = Date.now()) {
  if (!record || typeof record.tokenHash !== 'string') return 'missing';
  if (record.usedAt) return 'used';
  if (!(Number(record.expiresAt) > now)) return 'expired';
  return 'valid';
}

function resendDecision(sentAt, now = Date.now()) {
  const recent = (Array.isArray(sentAt) ? sentAt : []).filter(value => typeof value === 'number' && now - value < RESEND_HOUR_MS);
  const last = recent.reduce((max, value) => Math.max(max, value), 0);
  if (last && now - last < RESEND_INTERVAL_MS) {
    return { ok: false, error: resendWait, retryAfterSeconds: Math.ceil((RESEND_INTERVAL_MS - (now - last)) / 1000) };
  }
  if (recent.length >= RESEND_MAX_PER_HOUR) {
    const oldest = Math.min(...recent);
    return { ok: false, error: resendHourly, retryAfterSeconds: Math.ceil((RESEND_HOUR_MS - (now - oldest)) / 1000) };
  }
  return { ok: true, recent };
}

function verificationRequiredNow() {
  return process.env.OPOS_REQUIRE_EMAIL_VERIFICATION === '1';
}

function saleBlockedByVerification(account) {
  if (!verificationRequiredNow()) return false;
  if (!account || account.emailVerificationRequired !== true) return false;
  return !account.emailVerifiedAt;
}

function verificationLink(origin, token) {
  return `${origin}/verify-email?token=${encodeURIComponent(token)}`;
}

function requestOrigin(req) {
  const forwarded = req.headers['x-forwarded-proto'];
  const proto = forwarded === 'https' || forwarded === 'http' ? forwarded : (req.socket?.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (typeof host !== 'string' || !/^[\w.-]+(?::\d+)?$/.test(host)) return null;
  return `${proto}://${host}`;
}

function verificationText(link) {
  return [
    'Verify your OPOS email',
    '',
    'Open this link to verify the email address on your OPOS shop owner account. The link works once and expires in 24 hours.',
    link,
    '',
    'If you did not create an OPOS account or change this email, you can ignore this message.',
    '',
    'ยืนยันอีเมล OPOS ของคุณครับ',
    '',
    'เปิดลิงก์นี้เพื่อยืนยันอีเมลของบัญชีเจ้าของร้าน OPOS ครับ ลิงก์ใช้ได้ครั้งเดียวและหมดอายุใน 24 ชั่วโมงครับ',
    link,
    '',
    'หากคุณไม่ได้สร้างบัญชี OPOS หรือไม่ได้เปลี่ยนอีเมลนี้ คุณสามารถเพิกเฉยต่อข้อความนี้ได้ครับ',
  ].join('\n');
}

function tokenError(state) {
  if (state === 'expired') return expiredLink;
  return invalidLink;
}

module.exports = {
  TOKEN_TTL_MS,
  RESEND_INTERVAL_MS,
  RESEND_HOUR_MS,
  RESEND_MAX_PER_HOUR,
  invalidLink,
  expiredLink,
  resendWait,
  resendHourly,
  missingEmail,
  verificationBlocked,
  mailNotConfigured,
  schemaStatements,
  hashToken,
  createVerification,
  assessToken,
  resendDecision,
  verificationRequiredNow,
  saleBlockedByVerification,
  verificationLink,
  requestOrigin,
  verificationText,
  tokenError,
};
