const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const reservedUsername = 'SpecialShop';
const reservedEmail = 'admin@example.com';
const otherEmail = 'shop@example.com';
const password = 'test-password-123';

function hashPassword(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(value, salt, 64).toString('hex')}`;
}

function restoreEnv(name, previous) {
  if (previous === undefined) delete process.env[name];
  else process.env[name] = previous;
}

test('reserved account helpers stay inactive until the environment variables are set', () => {
  const previousUsername = process.env.SPECIAL_ACCOUNT_USERNAME;
  const previousEmail = process.env.SPECIAL_ACCOUNT_EMAIL;
  try {
    delete process.env.SPECIAL_ACCOUNT_USERNAME;
    delete process.env.SPECIAL_ACCOUNT_EMAIL;
    const account = require('../special-account');
    assert.equal(account.specialAccountUsername(), '');
    assert.equal(account.specialAccountEmail(), '');
    assert.equal(account.isReservedUsername(reservedUsername), false);
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, 'other-shop', otherEmail), false);

    process.env.SPECIAL_ACCOUNT_USERNAME = `  ${reservedUsername}  `;
    process.env.SPECIAL_ACCOUNT_EMAIL = '  ADMIN@example.com  ';
    assert.equal(account.specialAccountUsername(), reservedUsername);
    assert.equal(account.specialAccountEmail(), reservedEmail);
    assert.equal(account.isReservedUsername(reservedUsername.toLowerCase()), true);
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, reservedUsername, reservedEmail), false);
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, 'other-shop', reservedEmail), true);
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, reservedUsername, otherEmail), true);
    assert.equal(account.specialAccountIdentityLocked('other-shop', 'other-shop', otherEmail), false);

    process.env.SPECIAL_ACCOUNT_EMAIL = 'not-an-email';
    assert.equal(account.specialAccountEmail(), '');
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, reservedUsername, otherEmail), false);
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, 'other-shop', otherEmail), true);

    process.env.SPECIAL_ACCOUNT_USERNAME = '   ';
    process.env.SPECIAL_ACCOUNT_EMAIL = reservedEmail;
    assert.equal(account.isReservedUsername(reservedUsername), false);
    assert.equal(account.specialAccountIdentityLocked(reservedUsername, 'other-shop', otherEmail), false);
  } finally {
    restoreEnv('SPECIAL_ACCOUNT_USERNAME', previousUsername);
    restoreEnv('SPECIAL_ACCOUNT_EMAIL', previousEmail);
  }
});

function childEnv(dir, extras = {}) {
  const env = { ...process.env, POS_DATA_DIR: dir, POS_PREVIEW: '' };
  delete env.SPECIAL_ACCOUNT_USERNAME;
  delete env.SPECIAL_ACCOUNT_EMAIL;
  return { ...env, ...extras };
}

function seedAccount(dir, username, email) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, 'credentials.json'), JSON.stringify({ username, email, passwordHash: hashPassword(password) }), { mode: 0o600 });
}

async function startServer(dir, extras) {
  const child = spawn(process.execPath, ['-e', "require('./server').listen(0, '127.0.0.1', function () { console.log(this.address().port); })"], {
    cwd: path.join(__dirname, '..'),
    env: childEnv(dir, extras),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start')), 5000);
    child.stdout.once('data', data => { clearTimeout(timer); resolve(Number(String(data).trim())); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)); });
  });
  const base = `http://127.0.0.1:${port}/api/`;
  const call = async (route, method = 'GET', body, cookie = '') => {
    const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json(), cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') };
  };
  const stop = () => new Promise(resolve => { child.once('exit', resolve); child.kill(); });
  return { call, stop };
}

test('a store keeps its own sign-in email when the reserved account is not configured', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-reserved-off-'));
  seedAccount(dir, reservedUsername, otherEmail);
  const server = await startServer(dir);
  try {
    assert.equal((await server.call('login', 'POST', { email: otherEmail, password })).status, 200);
    assert.equal((await server.call('login', 'POST', { email: reservedEmail, password })).status, 401);
    const created = await server.call('signup', 'POST', { username: 'another-shop', email: 'another@example.com', password, acceptedTerms: true });
    assert.equal(created.status, 201);
    assert.equal((await server.call('settings', 'PUT', { username: 'renamed-shop' }, created.cookie)).status, 200);
  } finally {
    await server.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the configured account keeps its assigned email and username', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-reserved-on-'));
  seedAccount(dir, reservedUsername, otherEmail);
  const server = await startServer(dir, {
    SPECIAL_ACCOUNT_USERNAME: reservedUsername,
    SPECIAL_ACCOUNT_EMAIL: reservedEmail,
  });
  try {
    const reserved = await server.call('login', 'POST', { email: reservedEmail, password });
    assert.equal(reserved.status, 200);
    assert.equal((await server.call('login', 'POST', { email: otherEmail, password })).status, 401);
    assert.equal((await server.call('settings', 'GET', undefined, reserved.cookie)).data.email, reservedEmail);
    const lockedEmail = await server.call('settings', 'PUT', { email: 'moved@example.com', currentPassword: password }, reserved.cookie);
    assert.equal(lockedEmail.status, 400);
    assert.equal(lockedEmail.data.error, 'This store uses its assigned sign-in email');
    const lockedUsername = await server.call('settings', 'PUT', { username: 'renamed-shop' }, reserved.cookie);
    assert.equal(lockedUsername.status, 400);
    const taken = await server.call('signup', 'POST', { username: reservedUsername.toLowerCase(), email: 'new@example.com', password, acceptedTerms: true });
    assert.equal(taken.status, 400);
    assert.equal(taken.data.error, 'Username must be 3–50 letters, numbers, dots, dashes, or underscores');
    const created = await server.call('signup', 'POST', { username: 'another-shop', email: 'another@example.com', password, acceptedTerms: true });
    assert.equal(created.status, 201);
    const rename = await server.call('settings', 'PUT', { username: reservedUsername }, created.cookie);
    assert.equal(rename.status, 400);
    assert.equal(rename.data.error, 'Username must be 3–50 letters, numbers, dots, dashes, or underscores');
  } finally {
    await server.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
