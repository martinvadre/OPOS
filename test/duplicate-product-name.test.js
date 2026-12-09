const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { duplicateProductName } = require('../product-names');

test('product names conflict case-insensitively, ignoring surrounding whitespace, within one catalog', () => {
  const latte = { id: 1, name: 'Latte', active: true };
  const removed = { id: 2, name: 'Mocha', active: false };
  assert.equal(duplicateProductName([latte, removed], '  LATTE '), true);
  assert.equal(duplicateProductName([latte, removed], 'Latte Tea'), false);
  assert.equal(duplicateProductName([latte, { id: 3, name: 'Latte  Tea', active: true }], 'Latte Tea'), false);
  assert.equal(duplicateProductName([latte], '  latte  ', latte.id), false);
  assert.equal(duplicateProductName([latte, { id: 4, name: 'latte', active: true }], 'Latte', latte.id), true);
  assert.equal(duplicateProductName([latte], 'mocha'), false);
  assert.equal(duplicateProductName([{ id: 5, name: 'Latte', active: true, hidden: true }], 'latte'), true);
});

test('duplicate product names are rejected per store and a removed name can be used again', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-product-name-'));
  const password = 'test-password-123';
  const salt = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(path.join(dir, 'credentials.json'), JSON.stringify({ username: 'admin', passwordHash: `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}` }));
  const child = spawn(process.execPath, ['-e', "require('./server').listen(0, '127.0.0.1', function () { console.log(this.address().port); })"], { cwd: path.join(__dirname, '..'), env: { ...process.env, POS_DATA_DIR: dir, POS_PREVIEW: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const port = await new Promise((resolve, reject) => { child.stdout.once('data', data => resolve(Number(String(data).trim()))); child.once('error', reject); child.once('exit', code => reject(Error(`Server exited: ${code}`))); });
    const call = async (route, method = 'GET', body, cookie = '') => {
      const response = await fetch(`http://127.0.0.1:${port}/api/${route}`, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body && JSON.stringify(body) });
      return { status: response.status, data: await response.json(), cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') };
    };
    const admin = await call('login', 'POST', { username: 'admin', password });
    assert.equal(admin.status, 200);
    const latte = await call('products', 'POST', { name: 'Latte', price: 6000, addons: [] }, admin.cookie);
    assert.equal(latte.status, 201);
    const duplicate = await call('products', 'POST', { name: '  latte  ', price: 6000, addons: [] }, admin.cookie);
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.data.error, 'A product with this name already exists');
    const spaced = await call('products', 'POST', { name: 'Latte  Tea', price: 6500, addons: [] }, admin.cookie);
    assert.equal(spaced.status, 201);
    assert.equal((await call('products', 'POST', { name: 'Latte Tea', price: 6500, addons: [] }, admin.cookie)).status, 201);
    assert.equal((await call(`products/${latte.data.id}`, 'PUT', { name: '  LATTE ', price: 6500, addons: [] }, admin.cookie)).status, 200);
    assert.equal((await call('state', 'GET', undefined, admin.cookie)).data.products.find(item => item.id === latte.data.id).name, 'LATTE');
    const renamed = await call(`products/${spaced.data.id}`, 'PUT', { name: 'latte', price: 6500, addons: [] }, admin.cookie);
    assert.equal(renamed.status, 409);
    assert.equal(renamed.data.error, 'A product with this name already exists');
    assert.equal((await call(`products/${latte.data.id}`, 'PATCH', { hidden: true }, admin.cookie)).status, 200);
    assert.equal((await call('products', 'POST', { name: 'Latte', price: 6000, addons: [] }, admin.cookie)).status, 409);
    assert.equal((await call(`products/${latte.data.id}`, 'DELETE', {}, admin.cookie)).status, 200);
    assert.equal((await call('products', 'POST', { name: ' latte ', price: 6000, addons: [] }, admin.cookie)).status, 201);

    const other = await call('signup', 'POST', { username: 'other-shop', email: 'other@example.test', password, acceptedTerms: true });
    assert.equal(other.status, 201);
    const otherLatte = await call('products', 'POST', { name: 'Latte', price: 6000, addons: [] }, other.cookie);
    assert.equal(otherLatte.status, 201);
    assert.equal((await call('state', 'GET', undefined, other.cookie)).data.products.map(item => item.name).join(), 'Latte');
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
