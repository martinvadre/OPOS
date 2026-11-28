const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

test('owner email validates, supports multiple stores, requires a password to change, and persists', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-email-'));
  const salt = crypto.randomBytes(16).toString('hex');
  const password = 'test-password-123';
  fs.writeFileSync(path.join(dir, 'credentials.json'), JSON.stringify({ username: 'admin', passwordHash: `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}` }));
  let child;
  let base;
  const start = async () => {
    child = spawn(process.execPath, ['-e', "require('./server').listen(0, '127.0.0.1', function () { console.log(this.address().port); })"], { cwd: path.join(__dirname, '..'), env: { ...process.env, POS_DATA_DIR: dir, POS_PREVIEW: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
    const port = await new Promise((resolve, reject) => { child.stdout.once('data', data => resolve(Number(String(data).trim()))); child.once('error', reject); child.once('exit', code => reject(Error(`Server exited: ${code}`))); });
    base = `http://127.0.0.1:${port}/api/`;
  };
  const stop = () => new Promise(resolve => { child.once('exit', resolve); child.kill(); });
  const call = async (route, method = 'GET', body, cookie = '') => {
    const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json(), cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') };
  };
  try {
    await start();
    const signup = { username: 'new-owner', password, acceptedTerms: true };
    assert.equal((await call('signup', 'POST', signup)).status, 400);
    assert.equal((await call('signup', 'POST', { ...signup, email: 'invalid' })).status, 400);
    const owner = await call('login', 'POST', { username: 'admin', password });
    assert.equal(owner.status, 200);
    assert.equal((await call('settings', 'GET', undefined, owner.cookie)).data.email, '');
    const account = await call('signup', 'POST', { ...signup, email: ' New@Example.Test ' });
    assert.equal(account.status, 201);
    assert.equal((await call('signup', 'POST', { ...signup, username: 'other', email: 'NEW@example.test' })).status, 409);
    assert.equal((await call('signup', 'POST', { ...signup, username: 'NEW-OWNER', email: 'other@example.test' })).status, 409);
    const login = await call('login', 'POST', { username: ' NEW@EXAMPLE.TEST ', password });
    assert.equal(login.status, 200);
    assert.deepEqual((await call('state', 'GET', undefined, login.cookie)).data.products, []);
    assert.equal((await call('settings', 'PUT', { email: 'owner@example.test' }, owner.cookie)).status, 403);
    assert.equal((await call('settings', 'PUT', { email: 'owner@example.test', currentPassword: 'wrong' }, owner.cookie)).status, 403);
    assert.equal((await call('settings', 'PUT', { email: 'new@example.test', currentPassword: password }, owner.cookie)).status, 409);
    assert.equal((await call('settings', 'PUT', { email: ' Owner@Example.Test ', currentPassword: password }, owner.cookie)).status, 200);
    assert.equal((await call('login', 'POST', { username: 'OWNER@example.test', password })).status, 200);
    await stop();
    await start();
    assert.equal((await call('settings', 'GET', undefined, account.cookie)).data.email, 'new@example.test');
    assert.equal((await call('settings', 'GET', undefined, owner.cookie)).data.email, 'owner@example.test');
    assert.equal((await call('login', 'POST', { username: 'new@example.test', password })).status, 200);
    assert.equal((await call('login', 'POST', { username: 'admin', password })).status, 401);
    const second = await call('signup', 'POST', { email: 'NEW@example.test', password, acceptedTerms: true });
    assert.equal(second.status, 201);
    const signedIn = await call('login', 'POST', { email: 'new@example.test', password });
    const profiles = (await call('profiles', 'GET', undefined, signedIn.cookie)).data.profiles;
    assert.deepEqual(profiles.map(profile => profile.id), [account.data.accountId, second.data.accountId]);
    assert.deepEqual(profiles[0].branches, [{ id: 'main', name: 'Main branch' }]);
  } finally {
    if (child && child.exitCode === null) await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
