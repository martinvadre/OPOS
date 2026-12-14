const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const {
  RESEND_HOUR_MS, RESEND_INTERVAL_MS, RESEND_MAX_PER_HOUR, TOKEN_TTL_MS,
  assessToken, createVerification, hashToken, resendDecision, resendHourly, resendWait,
  saleBlockedByVerification, verificationText,
} = require('../email-verification');

test('verification tokens expire, work once, and resends are rate limited', () => {
  const now = 1_700_000_000_000;
  const issued = createVerification('owner@example.test', now);
  assert.equal(issued.record.email, 'owner@example.test');
  assert.equal(issued.record.expiresAt, now + TOKEN_TTL_MS);
  assert.equal(issued.record.usedAt, null);
  assert.equal(issued.record.tokenHash, hashToken(issued.token));
  assert.notEqual(issued.token, issued.record.tokenHash);
  assert.equal(assessToken(issued.record, now + TOKEN_TTL_MS - 1), 'valid');
  assert.equal(assessToken(issued.record, issued.record.expiresAt), 'expired');
  assert.equal(assessToken({ ...issued.record, usedAt: now + 1 }, now + 2), 'used');
  assert.equal(assessToken(null, now), 'missing');
  assert.equal(resendDecision([now - RESEND_INTERVAL_MS + 1], now).error, resendWait);
  assert.equal(resendDecision([now - RESEND_INTERVAL_MS], now).ok, true);
  assert.equal(resendDecision([now - RESEND_HOUR_MS - 1], now).ok, true);
  const hourly = Array.from({ length: RESEND_MAX_PER_HOUR }, (_, index) => now - RESEND_INTERVAL_MS - index);
  assert.equal(resendDecision(hourly, now).error, resendHourly);
  assert.match(verificationText('https://shop.example/verify-email?token=abc'), /verify-email\?token=abc/);
  assert.match(verificationText('https://shop.example/verify-email?token=abc'), /ครับ/);
});

test('unverified shops stay usable unless verification is explicitly required', () => {
  const previous = process.env.OPOS_REQUIRE_EMAIL_VERIFICATION;
  delete process.env.OPOS_REQUIRE_EMAIL_VERIFICATION;
  try {
    assert.equal(saleBlockedByVerification({ emailVerificationRequired: true }), false);
    process.env.OPOS_REQUIRE_EMAIL_VERIFICATION = '1';
    assert.equal(saleBlockedByVerification({ emailVerificationRequired: true }), true);
    assert.equal(saleBlockedByVerification({ emailVerificationRequired: true, emailVerifiedAt: 1 }), false);
    assert.equal(saleBlockedByVerification({}), false);
  } finally {
    if (previous === undefined) delete process.env.OPOS_REQUIRE_EMAIL_VERIFICATION;
    else process.env.OPOS_REQUIRE_EMAIL_VERIFICATION = previous;
  }
});

test('console delivery logs the link and SMTP delivery does not require a paid service', async () => {
  const mail = require('../mail');
  const previous = { ...process.env };
  const logs = [];
  const original = console.log;
  console.log = (...args) => { logs.push(args.map(String).join(' ')); };
  const received = [];
  const server = net.createServer(socket => {
    let buffer = '';
    socket.write('220 opos.test ready\r\n');
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop();
      for (const line of lines) {
        received.push(line);
        if (line.startsWith('EHLO')) socket.write('250 opos.test\r\n');
        else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO') || line === '.') socket.write('250 OK\r\n');
        else if (line === 'DATA') socket.write('354 Go ahead\r\n');
        else if (line === 'QUIT') socket.write('221 bye\r\n');
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    delete process.env.SMTP_HOST;
    process.env.NODE_ENV = 'development';
    const logged = await mail.sendVerificationEmail({ to: 'Owner@Example.Test', link: 'http://127.0.0.1/verify-email?token=abc' });
    assert.equal(logged.transport, 'console');
    assert.match(logs.at(-1), /verify-email\?token=abc/);
    process.env.NODE_ENV = 'production';
    delete process.env.POS_PREVIEW;
    const hidden = await mail.sendVerificationEmail({ to: 'owner@example.test', link: 'http://127.0.0.1/verify-email?token=secret' });
    assert.equal(hidden.delivered, false);
    assert.equal(logs.some(line => line.includes('token=secret')), false);
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = String(server.address().port);
    process.env.SMTP_FROM = 'noreply@example.com';
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_SECURE;
    const sent = await mail.sendVerificationEmail({ to: 'owner@example.test', link: 'http://127.0.0.1/verify-email?token=smtp-token' });
    assert.equal(sent.transport, 'smtp');
    assert.equal(received.some(line => line.includes('smtp-token')), true);
    assert.equal(received.some(line => /pass|secret/i.test(line)), false);
  } finally {
    console.log = original;
    server.close();
    for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM', 'SMTP_USER', 'SMTP_PASS', 'SMTP_SECURE', 'NODE_ENV', 'POS_PREVIEW']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function startFileServer(dir, env = {}) {
  const child = spawn(process.execPath, ['-e', "require('./server').listen(0, '127.0.0.1', function () { console.log('PORT ' + this.address().port); })"], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, POS_DATA_DIR: dir, POS_PREVIEW: '', NODE_ENV: 'development', SMTP_HOST: '', OPOS_REQUIRE_EMAIL_VERIFICATION: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', chunk => { logs += chunk; });
  child.stderr.on('data', chunk => { logs += chunk; });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start')), 10000);
    const wait = () => {
      const match = logs.match(/PORT (\d+)/);
      if (match) { clearTimeout(timer); resolve(`http://127.0.0.1:${match[1]}/api/`); return; }
      setTimeout(wait, 20);
    };
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Server exited: ${code}\n${logs}`)); });
    wait();
  });
  return {
    child,
    ready,
    logs: () => logs,
    stop: () => new Promise(resolve => { child.once('exit', resolve); child.kill(); }),
  };
}

async function api(base, route, method = 'GET', body, cookie = '') {
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body && JSON.stringify(body) });
  const data = await response.json();
  return { status: response.status, data, cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') };
}

async function tokenFrom(readLogs) {
  const start = Date.now();
  while (Date.now() - start < 3000) {
    const matches = [...readLogs().matchAll(/verify-email\?token=([A-Za-z0-9_-]{43})/g)];
    if (matches.length) return matches.at(-1)[1];
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error('Verification link was not logged');
}

function seedAccount(dir, username, email, password) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'credentials.json'), JSON.stringify({ username, email, passwordHash: hashPassword(password) }));
  fs.writeFileSync(path.join(dir, 'pos-data.json'), JSON.stringify({ products: [], sales: [] }));
}

test('file storage verifies email, keeps an existing shop usable, and can require verification for new sign-ups', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-verify-'));
  const password = 'existing-shop-pass';
  seedAccount(dir, 'legacy-shop', 'legacy@example.test', password);
  const server = startFileServer(dir);
  try {
    const base = await server.ready;
    const legacy = await api(base, 'login', 'POST', { email: 'legacy@example.test', password });
    assert.equal(legacy.status, 200);
    assert.equal((await api(base, 'settings', 'GET', undefined, legacy.cookie)).data.emailVerified, false);
    assert.equal((await api(base, 'login', 'POST', { email: 'missing@example.test', password: 'not-the-password' })).status, 401);
    const pair = await api(base, 'register/pair', 'POST', {});
    assert.equal((await api(base, 'registers/approve', 'POST', { code: pair.data.code, branchId: 'main', name: 'Counter', pin: '0291' }, legacy.cookie)).status, 200);
    const signup = await api(base, 'signup', 'POST', { email: 'new-owner@example.test', password: 'signup-password-1', acceptedTerms: true });
    assert.equal(signup.status, 201);
    assert.equal(signup.data.emailVerified, false);
    const token = await tokenFrom(server.logs);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'accounts', String(signup.data.accountId), 'credentials.json'), 'utf8'));
    assert.equal(saved.emailVerification.tokenHash, hashToken(token));
    assert.equal(saved.emailVerification.token, undefined);
    assert.notEqual(saved.emailVerification.tokenHash, token);
    assert.equal((await api(base, 'email/resend', 'POST', {}, signup.cookie)).status, 429);
    saved.emailVerificationSends = [Date.now() - RESEND_INTERVAL_MS - 1000];
    saved.emailVerification.expiresAt = Date.now() - 1000;
    fs.writeFileSync(path.join(dir, 'accounts', String(signup.data.accountId), 'credentials.json'), JSON.stringify(saved));
    const expired = await api(base, 'email/verify', 'POST', { token });
    assert.equal(expired.status, 400);
    assert.match(expired.data.error, /expired/);
    const resent = await api(base, 'email/resend', 'POST', {}, signup.cookie);
    assert.equal(resent.status, 200);
    const replacement = await tokenFrom(server.logs);
    assert.notEqual(replacement, token);
    assert.equal((await api(base, 'email/verify', 'POST', { token })).status, 400);
    const verified = await api(base, 'email/verify', 'POST', { token: replacement });
    assert.equal(verified.status, 200);
    assert.equal((await api(base, 'email/verify', 'POST', { token: replacement })).status, 400);
    assert.equal((await api(base, 'settings', 'GET', undefined, signup.cookie)).data.emailVerified, true);
    const changed = await api(base, 'settings', 'PUT', { email: 'changed-owner@example.test', currentPassword: 'signup-password-1' }, signup.cookie);
    assert.equal(changed.status, 200);
    assert.equal(changed.data.emailVerified, false);
    const changedToken = await tokenFrom(server.logs);
    assert.equal((await api(base, 'email/verify', 'POST', { token: changedToken })).status, 200);
    assert.equal((await api(base, 'login', 'POST', { email: 'legacy@example.test', password })).status, 200);
  } finally {
    await server.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('required verification blocks only shops that signed up while the flag is on', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-verify-flag-'));
  const password = 'existing-shop-pass';
  seedAccount(dir, 'legacy-shop', 'legacy@example.test', password);
  const server = startFileServer(dir, { OPOS_REQUIRE_EMAIL_VERIFICATION: '1' });
  try {
    const base = await server.ready;
    const legacy = await api(base, 'login', 'POST', { email: 'legacy@example.test', password });
    const legacyPair = await api(base, 'register/pair', 'POST', {});
    assert.equal((await api(base, 'registers/approve', 'POST', { code: legacyPair.data.code, branchId: 'main', name: 'Counter', pin: '0291' }, legacy.cookie)).status, 200);
    const signup = await api(base, 'signup', 'POST', { email: 'gated@example.test', password: 'signup-password-1', acceptedTerms: true });
    const gatedPair = await api(base, 'register/pair', 'POST', {});
    const blocked = await api(base, 'registers/approve', 'POST', { code: gatedPair.data.code, branchId: 'main', name: 'Front', pin: '402891' }, signup.cookie);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.error, 'Verify your email to continue');
    const token = await tokenFrom(server.logs);
    assert.equal((await api(base, 'email/verify', 'POST', { token })).status, 200);
    assert.equal((await api(base, 'registers/approve', 'POST', { code: gatedPair.data.code, branchId: 'main', name: 'Front', pin: '402891' }, signup.cookie)).status, 200);
  } finally {
    await server.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('postgres verifies email and an existing unverified shop can still sign in and pair', { skip: !process.env.POS_TEST_DATABASE_URL }, async () => {
  const { Client } = require('pg');
  const schema = `pos_test_${crypto.randomBytes(8).toString('hex')}`;
  const client = new Client({ connectionString: process.env.POS_TEST_DATABASE_URL });
  await client.connect();
  const previousDatabase = process.env.DATABASE_URL;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSmtp = process.env.SMTP_HOST;
  const logs = [];
  const original = console.log;
  console.log = (...args) => { logs.push(args.map(String).join(' ')); original.apply(console, args); };
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await client.query("CREATE SEQUENCE pos_account_ids; CREATE TABLE pos_credentials (id integer PRIMARY KEY DEFAULT nextval('pos_account_ids'), username text NOT NULL, password_hash text NOT NULL, promptpay_id text, email text); CREATE UNIQUE INDEX username_unique ON pos_credentials (lower(username)); CREATE TABLE pos_state (id integer PRIMARY KEY, payload jsonb NOT NULL); CREATE TABLE pos_sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL, account_id integer NOT NULL); CREATE TABLE pos_login_attempts (ip text PRIMARY KEY, attempts integer NOT NULL, reset_at timestamptz NOT NULL)");
    const password = 'existing-shop-pass';
    await client.query('INSERT INTO pos_credentials (id, username, email, password_hash) VALUES (7, $1, $2, $3)', ['legacy-shop', 'legacy@example.test', hashPassword(password)]);
    await client.query('INSERT INTO pos_state (id, payload) VALUES (7, $1)', [{ products: [], sales: [] }]);
    const url = new URL(process.env.POS_TEST_DATABASE_URL);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.toString();
    process.env.NODE_ENV = 'development';
    delete process.env.SMTP_HOST;
    delete require.cache[require.resolve('../api/index')];
    const handler = require('../api/index');
    const call = async (route, method = 'GET', body, cookie = '') => {
      const headers = {};
      const res = { status(code) { this.code = code; }, setHeader(name, value) { headers[name] = value; }, json(data) { this.data = data; } };
      await handler({ method, query: { path: route }, body, headers: { host: '127.0.0.1', cookie }, socket: { remoteAddress: '127.0.0.1' } }, res);
      return { status: res.code, data: res.data, cookie: [].concat(headers['Set-Cookie'] || []).map(value => value.split(';')[0]).join('; ') };
    };
    const legacy = await call('login', 'POST', { email: 'legacy@example.test', password });
    assert.equal(legacy.status, 200);
    assert.equal((await call('settings', 'GET', undefined, legacy.cookie)).data.emailVerified, false);
    const pair = await call('register/pair', 'POST', {});
    assert.equal((await call('registers/approve', 'POST', { code: pair.data.code, branchId: 'main', name: 'Counter', pin: '0291' }, legacy.cookie)).status, 200);
    const signup = await call('signup', 'POST', { email: 'postgres-owner@example.test', password: 'signup-password-1', acceptedTerms: true });
    assert.equal(signup.status, 201);
    const logged = logs.join('\n');
    const token = logged.match(/verify-email\?token=([A-Za-z0-9_-]{43})/)[1];
    const stored = await client.query('SELECT token_hash FROM pos_email_verifications WHERE email = $1', ['postgres-owner@example.test']);
    assert.equal(stored.rows[0].token_hash, hashToken(token));
    assert.notEqual(stored.rows[0].token_hash, token);
    assert.equal((await call('email/resend', 'POST', {}, signup.cookie)).status, 429);
    await client.query("UPDATE pos_email_verifications SET expires_at = now() - interval '1 minute', created_at = now() - interval '2 minutes' WHERE token_hash = $1", [hashToken(token)]);
    const expired = await call('email/verify', 'POST', { token });
    assert.equal(expired.status, 400);
    assert.match(expired.data.error, /expired/);
    const resent = await call('email/resend', 'POST', {}, signup.cookie);
    assert.equal(resent.status, 200);
    const replacement = logs.join('\n').match(/verify-email\?token=([A-Za-z0-9_-]{43})/g).at(-1).split('token=')[1];
    assert.equal((await call('email/verify', 'POST', { token })).status, 400);
    assert.equal((await call('email/verify', 'POST', { token: replacement })).status, 200);
    assert.equal((await call('email/verify', 'POST', { token: replacement })).status, 400);
    assert.equal((await call('settings', 'GET', undefined, signup.cookie)).data.emailVerified, true);
    assert.equal((await call('login', 'POST', { email: 'legacy@example.test', password })).status, 200);
  } finally {
    console.log = original;
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSmtp === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = previousSmtp;
    await client.query(`DROP SCHEMA ${schema} CASCADE`);
    await client.end();
  }
});
