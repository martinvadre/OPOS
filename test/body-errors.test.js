const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { Readable } = require('node:stream');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { MAX_JSON_BODY_BYTES, parseJsonBody, readRawBody, clientBodyError } = require('../request-body');

function clientOf(error) {
  return clientBodyError(error);
}

test('JSON bodies accept objects and empty input', () => {
  assert.deepEqual(parseJsonBody(undefined), {});
  assert.deepEqual(parseJsonBody(''), {});
  assert.deepEqual(parseJsonBody(Buffer.from('{"username":"admin"}')), { username: 'admin' });
  const body = { name: 'Tea', price: 250, addons: [] };
  assert.equal(parseJsonBody(body), body);
  const prefix = '{"ok":"';
  const suffix = '"}';
  const filler = 'a'.repeat(MAX_JSON_BODY_BYTES - Buffer.byteLength(prefix) - Buffer.byteLength(suffix));
  const raw = prefix + filler + suffix;
  assert.equal(Buffer.byteLength(raw), MAX_JSON_BODY_BYTES);
  assert.deepEqual(parseJsonBody(raw), { ok: filler });
});

test('oversized bodies are 413 and invalid bodies are 400 without leaking parser details', () => {
  const tooLarge = ['x'.repeat(MAX_JSON_BODY_BYTES + 1), Buffer.alloc(MAX_JSON_BODY_BYTES + 1, 0x78), { image: 'a'.repeat(MAX_JSON_BODY_BYTES) }];
  for (const value of tooLarge) {
    assert.throws(() => parseJsonBody(value), error => {
      assert.deepEqual(clientOf(error), { status: 413, error: 'Request too large' });
      return true;
    });
  }
  const malformed = ['{', ' ', '[', 'undefined', "{'a':1}", 'hello'];
  for (const value of malformed) {
    assert.throws(() => parseJsonBody(value), error => {
      assert.deepEqual(clientOf(error), { status: 400, error: 'Invalid JSON' });
      assert.equal(JSON.stringify(clientOf(error)).includes('Unexpected'), false);
      return true;
    });
  }
  const notObjects = [null, 'null', ' null ', [], '[]', 0, '0', false, 'false', '"hello"', Buffer.from('null')];
  for (const value of notObjects) {
    assert.throws(() => parseJsonBody(value), error => {
      assert.deepEqual(clientOf(error), { status: 400, error: 'Invalid body' });
      return true;
    });
  }
  assert.deepEqual(clientOf(new SyntaxError('Unexpected token a in JSON at position 0')), { status: 400, error: 'Invalid JSON' });
  assert.equal(clientOf(new Error('connect ECONNREFUSED 10.1.2.3:5432')), null);
  assert.equal(clientOf(new TypeError('Cannot read properties of null (reading \'email\')')), null);
});

test('the raw reader counts bytes and stops once the limit is exceeded', async () => {
  const chunks = Readable.from([Buffer.from('{"a":'), Buffer.from('1}')]);
  assert.equal(await readRawBody(chunks), '{"a":1}');
  const oversized = Readable.from([Buffer.alloc(MAX_JSON_BODY_BYTES + 1, 0x61)]);
  await assert.rejects(readRawBody(oversized), error => {
    assert.deepEqual(clientOf(error), { status: 413, error: 'Request too large' });
    return true;
  });
});

function assertJsonError(result, status, error) {
  assert.equal(result.status, status);
  assert.deepEqual(result.data, { error });
  assert.match(result.type, /^application\/json/);
  assert.equal(Object.keys(result.data).length, 1);
}

test('local server returns 413 and 400 for oversized and invalid JSON bodies', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-body-'));
  const port = 33000 + Math.floor(Math.random() * 20000);
  const cwd = path.join(__dirname, '..');
  const setup = spawn(process.execPath, ['server.js', '--set-password'], { cwd, env: { ...process.env, POS_DATA_DIR: dir }, stdio: ['pipe', 'ignore', 'inherit'] });
  setup.stdin.end('test-password-123');
  await new Promise((resolve, reject) => setup.on('exit', code => code === 0 ? resolve() : reject(new Error('Password setup failed'))));
  const child = spawn(process.execPath, ['server.js'], { cwd, env: { ...process.env, POS_DATA_DIR: dir, PORT: String(port) }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  const post = async (route, body, cookie) => {
    const response = await fetch(`${base}/api/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body,
    });
    const text = await response.text();
    return {
      status: response.status,
      data: JSON.parse(text),
      type: response.headers.get('content-type'),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    };
  };
  try {
    for (let i = 0; i < 100; i++) {
      try { await fetch(base); break; } catch { await new Promise(resolve => setTimeout(resolve, 20)); }
    }
    assertJsonError(await post('login', 'null'), 400, 'Invalid body');
    assertJsonError(await post('signup', 'null'), 400, 'Invalid body');
    assertJsonError(await post('login', '{'), 400, 'Invalid JSON');
    assertJsonError(await post('login', '[]'), 400, 'Invalid body');
    assertJsonError(await post('login', '1'), 400, 'Invalid body');
    assertJsonError(await post('login', 'true'), 400, 'Invalid body');
    assertJsonError(await post('login', '"admin"'), 400, 'Invalid body');
    const empty = await post('login');
    assert.equal(empty.status, 401);
    assert.deepEqual(empty.data, { error: 'Wrong email or password' });
    const login = await post('login', JSON.stringify({ username: 'admin', password: 'test-password-123' }));
    assert.equal(login.status, 200);
    assert.equal(login.data.ok, true);
    assert.match(login.cookie, /^pos_session=[a-f0-9]{64}$/);
    assertJsonError(await post('products', 'null', login.cookie), 400, 'Invalid body');
    assertJsonError(await post('products', '{', login.cookie), 400, 'Invalid JSON');
    const oversized = JSON.stringify({ name: 'Too big', price: 100, addons: [], image: 'a'.repeat(2_600_000) });
    assert.ok(Buffer.byteLength(oversized) > MAX_JSON_BODY_BYTES);
    assertJsonError(await post('products', oversized, login.cookie), 413, 'Request too large');
    const created = await post('products', JSON.stringify({ name: 'Tea', price: 250, addons: [] }), login.cookie);
    assert.equal(created.status, 201);
    assert.equal(typeof created.data.id, 'number');
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vercel handler returns 413 and 400 for oversized and invalid JSON bodies', async () => {
  const previousDatabase = process.env.DATABASE_URL;
  process.env.DATABASE_URL = previousDatabase || 'postgres://127.0.0.1:9/opos_body_errors';
  const handler = require('../api/index');
  const call = async (route, body) => {
    const headers = {};
    const res = {
      status(code) { this.code = code; return this; },
      setHeader(name, value) { headers[name] = value; },
      json(data) { this.data = data; return this; },
    };
    await handler({
      method: 'POST',
      query: { path: route },
      body,
      headers: { host: 'test.invalid' },
      socket: { remoteAddress: '127.0.0.1' },
    }, res);
    return { status: res.code, data: res.data, headers };
  };
  try {
    for (const [route, body, status, error] of [
      ['login', null, 400, 'Invalid body'],
      ['login', 'null', 400, 'Invalid body'],
      ['signup', null, 400, 'Invalid body'],
      ['signup', Buffer.from('null'), 400, 'Invalid body'],
      ['login', '{', 400, 'Invalid JSON'],
      ['login', [], 400, 'Invalid body'],
      ['login', 0, 400, 'Invalid body'],
      ['login', false, 400, 'Invalid body'],
      ['products', 'x'.repeat(MAX_JSON_BODY_BYTES + 1), 413, 'Request too large'],
      ['products', Buffer.alloc(MAX_JSON_BODY_BYTES + 1, 0x61), 413, 'Request too large'],
      ['products', { image: 'a'.repeat(2_600_000) }, 413, 'Request too large'],
    ]) {
      const result = await call(route, body);
      assert.deepEqual(result.data, { error }, `${route} ${status}`);
      assert.equal(result.status, status);
      assert.equal(result.headers['Cache-Control'], 'no-store');
      assert.equal(Object.keys(result.data).length, 1);
    }
    const missingDatabase = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    const unconfigured = await call('login', { username: 'admin', password: 'test-password-123' });
    assert.equal(unconfigured.status, 503);
    assert.deepEqual(unconfigured.data, { error: 'Database not configured' });
    process.env.DATABASE_URL = missingDatabase;
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
  }
});
