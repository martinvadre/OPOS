const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const billing = require('../billing');
const { applyPostgresBillingEvent } = require('../billing-postgres');

const secretKey = 'sk_test_fixturekey';
const webhookSecret = 'whsec_fixturesecret';
const priceId = 'price_fixture';
const stripeEnv = { STRIPE_SECRET_KEY: secretKey, STRIPE_WEBHOOK_SECRET: webhookSecret, STRIPE_PRICE_ID: priceId };

function sign(secret, payload, timestamp = Math.floor(Date.now() / 1000)) {
  const digest = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return { header: `t=${timestamp},v1=${digest}`, timestamp };
}

function subscriptionEvent(status, extra = {}, created = 100) {
  return {
    id: 'evt_fixture', type: 'customer.subscription.updated', created,
    data: { object: {
      id: 'sub_fixture', object: 'subscription', customer: 'cus_fixture', status,
      cancel_at_period_end: false, current_period_end: 1_800_000_000, trial_end: null,
      metadata: { accountId: '1' }, items: { data: [{ price: { id: priceId }, current_period_end: 1_800_000_000 }] },
      ...extra,
    } },
  };
}

test('billing stays disabled until every Stripe setting is valid', () => {
  assert.equal(billing.billingConfig({}).enabled, false);
  assert.equal(billing.billingConfig({ ...stripeEnv, STRIPE_PRICE_ID: '' }).enabled, false);
  assert.equal(billing.billingConfig({ ...stripeEnv, OPOS_BILLING_ENFORCE: '1' }).enforce, true);
  assert.equal(billing.billingConfig({ OPOS_BILLING_ENFORCE: '1' }).enforce, false);
  assert.equal(billing.billingConfig({ ...stripeEnv, OPOS_BILLING_ENFORCE: 'true' }).enforce, false);
  assert.equal(billing.saleBlocked({ status: 'canceled' }, { ...stripeEnv, OPOS_BILLING_ENFORCE: '1' }), true);
  assert.equal(billing.saleBlocked({ status: 'canceled' }, stripeEnv), false);
  assert.equal(billing.saleBlocked({ status: 'past_due' }, { ...stripeEnv, OPOS_BILLING_ENFORCE: '1' }), false);
  assert.equal(billing.saleBlocked(undefined, { ...stripeEnv, OPOS_BILLING_ENFORCE: '1' }), false);
  const hidden = billing.billingView({ status: 'active' }, {});
  assert.equal(hidden.enabled, false);
  assert.equal(hidden.locked, false);
});

test('Stripe signature rejects tampering and accepts the raw body', () => {
  const payload = '{"id":"evt_fixture"}';
  const signed = sign(webhookSecret, payload);
  assert.equal(billing.verifyStripeSignature(payload, signed.header, webhookSecret), true);
  assert.equal(billing.verifyStripeSignature(payload, signed.header, 'whsec_othersecret'), false);
  assert.equal(billing.verifyStripeSignature(`${payload} `, signed.header, webhookSecret), false);
  assert.equal(billing.verifyStripeSignature(payload, sign(webhookSecret, payload, signed.timestamp - 301).header, webhookSecret), false);
  assert.equal(billing.verifyStripeSignature(payload, '', webhookSecret), false);
  const wrong = crypto.createHmac('sha256', webhookSecret).update(`0.${payload}`).digest('hex');
  assert.equal(billing.verifyStripeSignature(payload, `${signed.header},v1=${wrong}`.replace(signed.header, `t=${signed.timestamp},v1=${wrong}`), webhookSecret), false);
  assert.equal(billing.verifyStripeSignature(payload, `t=${signed.timestamp},v1=${wrong},v1=${signed.header.split('v1=')[1]}`, webhookSecret), true);
  assert.equal(billing.parseSignedEvent(null, signed.header, webhookSecret).status, 400);
  assert.equal(billing.parseSignedEvent(payload, 't=1,v1=nope', webhookSecret).error, 'Invalid Stripe signature');
});

test('subscription events map to the billing card states', () => {
  const now = 1_700_000_000_000;
  const day = 86400;
  const view = (record, env = stripeEnv) => billing.billingView(record, env, now);
  assert.equal(view({ status: 'trialing', trialEnd: now / 1000 + 3 * day + 10 }).state, 'trial');
  assert.equal(view({ status: 'trialing', trialEnd: now / 1000 + 3 * day + 10 }).daysLeft, 4);
  assert.equal(view({ status: 'trialing', cancelAtPeriodEnd: true, currentPeriodEnd: now / 1000 + day }).state, 'ending');
  assert.equal(view({ status: 'active' }).state, 'active');
  assert.equal(view({ status: 'active', cancelAtPeriodEnd: true, currentPeriodEnd: now / 1000 + 100 }).state, 'ending');
  const almostFive = Math.floor((now + 5 * 86400000 - 1000) / 1000);
  assert.equal(view({ status: 'trialing', trialEnd: almostFive }).daysLeft, 5);
  const laterToday = new Date(now);
  laterToday.setHours(23, 30, 0, 0);
  const earlierToday = new Date(laterToday);
  earlierToday.setHours(8, 0, 0, 0);
  assert.equal(billing.billingView({ status: 'trialing', trialEnd: Math.floor(laterToday.getTime() / 1000) }, stripeEnv, earlierToday.getTime()).daysLeft, 0);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  assert.equal(billing.billingView({ status: 'trialing', trialEnd: Math.floor(yesterday.getTime() / 1000) }, stripeEnv, now).daysLeft, null);
  assert.equal(view({ status: 'past_due' }).state, 'past_due');
  assert.equal(view({ status: 'unpaid' }, { ...stripeEnv, OPOS_BILLING_ENFORCE: '1' }).locked, true);
  assert.equal(view({ status: 'past_due' }, { ...stripeEnv, OPOS_BILLING_ENFORCE: '1' }).locked, false);
  assert.equal(view({ status: 'canceled', currentPeriodEnd: now / 1000 - day }).state, 'expired');
  assert.equal(view({ status: 'incomplete' }).state, 'incomplete');
  assert.equal(view({ status: 'incomplete_expired' }).state, 'none');
  assert.equal(view({ status: 'paused' }).state, 'none');
  const shop = {};
  const active = billing.reduceBilling(shop, subscriptionEvent('active', {}, 10));
  assert.equal(active.billing.status, 'active');
  const other = billing.reduceBilling({ billing: { ...active.billing, subscriptionId: 'sub_fixture', customerId: 'cus_fixture' } }, subscriptionEvent('past_due', { id: 'sub_otherfixture' }, 30));
  assert.equal(other.ignored, true);
  assert.equal(other.billing.subscriptionId, 'sub_fixture');
  assert.equal(other.billing.status, 'active');
  const replaced = billing.reduceBilling({ billing: { ...active.billing, status: 'canceled', subscriptionId: 'sub_fixture' } }, { ...subscriptionEvent('active', { id: 'sub_newfixture' }, 40), type: 'customer.subscription.created' });
  assert.equal(replaced.ignored, false);
  assert.equal(replaced.billing.subscriptionId, 'sub_newfixture');
  assert.equal(replaced.billing.status, 'active');
  const blockedCheckout = billing.reduceBilling({ billing: active.billing }, { type: 'checkout.session.completed', created: 41, data: { object: { mode: 'subscription', customer: 'cus_fixture', subscription: 'sub_newfixture', metadata: { accountId: '1' } } } });
  assert.equal(blockedCheckout.ignored, true);
  assert.equal(blockedCheckout.billing.subscriptionId, 'sub_fixture');
  const older = billing.reduceBilling({ billing: active.billing }, subscriptionEvent('canceled', {}, 9));
  assert.equal(older.ignored, true);
  assert.equal(older.billing.status, 'active');
  const trial = billing.reduceBilling(shop, subscriptionEvent('trialing', { trial_end: 1_700_086_400 }, 11));
  assert.equal(trial.billing.status, 'trialing');
  assert.equal(trial.billing.trialEnd, 1_700_086_400);
  const unpaid = billing.reduceBilling(shop, subscriptionEvent('unpaid', {}, 12));
  assert.equal(unpaid.billing.status, 'unpaid');
  const checkout = billing.reduceBilling(shop, {
    type: 'checkout.session.completed', created: 13,
    data: { object: { mode: 'subscription', customer: 'cus_fixture', subscription: 'sub_fixture', metadata: { accountId: '1' } } },
  });
  assert.equal(checkout.billing.status, 'none');
  assert.equal(checkout.billing.customerId, 'cus_fixture');
  assert.equal(billing.reduceBilling({ billing: { customerId: 'cus_fixture', status: 'active' } }, subscriptionEvent('past_due', { customer: 'cus_other' }, 20)).ignored, true);
});

test('checkout uses the configured Stripe price and portal stays on Stripe hosts', async () => {
  let body = '';
  const fetchImpl = async (url, options) => {
    body = String(options.body || '');
    assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
    assert.equal(options.headers.Authorization, `Bearer ${secretKey}`);
    return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_fixture' }) };
  };
  const started = await billing.checkoutResponse({
    billing: {}, accountId: 7, email: '', origin: 'https://shop.example', env: stripeEnv, fetchImpl,
  });
  assert.equal(started.status, 200);
  const decoded = decodeURIComponent(body);
  assert.match(decoded, new RegExp(`line_items\\[0\\]\\[price\\]=${priceId}`));
  assert.equal(decoded.includes('unit_amount'), false);
  assert.match(decoded, /allow_promotion_codes=true/);
  assert.match(decoded, /billing=cancelled/);
  const blocked = await billing.checkoutResponse({
    billing: { status: 'active', customerId: 'cus_fixture' }, accountId: 7, origin: 'https://shop.example', env: stripeEnv, fetchImpl,
  });
  assert.equal(blocked.status, 409);
  const disabled = await billing.checkoutResponse({ billing: {}, accountId: 7, origin: 'https://shop.example', env: {}, fetchImpl });
  assert.equal(disabled.status, 503);
  const price = await billing.fetchStripePrice({
    secretKey, priceId, fetchImpl: async (url) => {
      assert.equal(url, `https://api.stripe.com/v1/prices/${priceId}?expand[]=currency_options`);
      return { ok: true, json: async () => ({ unit_amount: 39900, currency: 'thb', recurring: { interval: 'month', interval_count: 1, trial_period_days: 14 } }) }; // fixture amount, not a product price
    },
  });
  assert.deepEqual(price, { amount: 39900, currency: 'thb', interval: 'month', intervalCount: 1, currencies: [{ currency: 'thb', amount: 39900 }] });
  const missing = await billing.priceResponse({ env: {} });
  assert.equal(missing.status, 404);
  const yearlyEnv = { ...stripeEnv, STRIPE_PRICE_ID_YEARLY: 'price_yearfixture', OPOS_BILLING_TRIAL_DAYS: '14' };
  assert.equal(billing.billingConfig(stripeEnv).yearlyPriceId, '');
  assert.equal(billing.billingConfig(yearlyEnv).yearlyPriceId, 'price_yearfixture');
  assert.equal(billing.billingConfig({ ...stripeEnv, STRIPE_PRICE_ID_YEARLY: 'price_x' }).yearlyPriceId, '');
  assert.equal(billing.billingConfig(stripeEnv).trialDays, 0);
  assert.equal(billing.billingConfig({ ...stripeEnv, OPOS_BILLING_TRIAL_DAYS: '0' }).trialDays, 0);
  assert.equal(billing.yearlySavings({ amount: 100, currency: 'thb' }, { amount: 1000, currency: 'thb' }), 200);
  assert.equal(billing.yearlySavings({ amount: 100, currency: 'thb' }, { amount: 1200, currency: 'thb' }), null);
  assert.equal(billing.yearlySavings({ amount: 100, currency: 'thb' }, { amount: 1000, currency: 'usd' }), null);
  let urls = [];
  const catalog = await billing.priceResponse({
    env: yearlyEnv,
    fetchImpl: async (url) => {
      urls.push(url);
      const yearly = String(url).includes('price_yearfixture');
      return { ok: true, json: async () => ({ unit_amount: yearly ? 1000 : 100, currency: 'thb', recurring: { interval: yearly ? 'year' : 'month', interval_count: 1 } }) };
    },
  });
  assert.equal(catalog.body.yearly.interval, 'year');
  assert.equal(catalog.body.monthly.interval, 'month');
  assert.equal(catalog.body.trialDays, 14);
  assert.equal(urls.length, 2);
  const monthOnly = await billing.priceResponse({ env: stripeEnv, fetchImpl: async () => ({ ok: true, json: async () => ({ unit_amount: 100, currency: 'thb', recurring: { interval: 'month', interval_count: 1 } }) }) });
  assert.equal(monthOnly.body.yearly, null);
  let yearlyBody = '';
  const yearlyCheckout = await billing.checkoutResponse({
    billing: {}, accountId: 7, origin: 'https://shop.example', interval: 'year', env: yearlyEnv,
    fetchImpl: async (_url, options) => { yearlyBody = decodeURIComponent(String(options.body)); return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_year' }) }; },
  });
  assert.equal(yearlyCheckout.status, 200);
  assert.match(yearlyBody, /line_items\[0\]\[price\]=price_yearfixture/);
  assert.match(yearlyBody, /trial_period_days\]=14/);
  assert.equal((await billing.checkoutResponse({ billing: {}, accountId: 7, origin: 'https://shop.example', interval: 'year', env: stripeEnv, fetchImpl })).status, 400);
  assert.equal(billing.billingSetupNotes({}).length, 0);
  assert.match(billing.billingSetupNotes({ STRIPE_SECRET_KEY: 'sk_test_short' }).join(' '), /at least 8/);
  assert.equal(billing.billingConfig({ ...stripeEnv, OPOS_BILLING_TRIAL_DAYS: 'soon' }).trialDays, 0);
  assert.match(billing.billingSetupNotes({ OPOS_BILLING_TRIAL_DAYS: 'soon' }).join(' '), /whole number from 0 to 730/);
  assert.equal(billing.billingSetupNotes({ ...stripeEnv, OPOS_BILLING_TRIAL_DAYS: '14' }).some(note => note.includes('TRIAL')), false);
});

test('currency options are parsed and checkout rejects any other currency', async () => {
  // Fixture amounts stand in for a Stripe Price. They are not hard-coded product prices.
  const fixturePrice = {
    unit_amount: 29900, currency: 'thb',
    currency_options: { usd: { unit_amount: 799 }, eur: { unit_amount: 900 }, USD: { unit_amount: 799 } },
    recurring: { interval: 'month', interval_count: 1 },
  };
  const parsed = await billing.fetchStripePrice({
    secretKey, priceId, fetchImpl: async () => ({ ok: true, json: async () => fixturePrice }),
  });
  assert.deepEqual(parsed.currencies, [{ currency: 'thb', amount: 29900 }, { currency: 'usd', amount: 799 }]);
  const euroPrimary = await billing.fetchStripePrice({
    secretKey, priceId, fetchImpl: async () => ({ ok: true, json: async () => ({ unit_amount: 900, currency: 'eur', currency_options: { usd: { unit_amount: 799 }, thb: { unit_amount: 29900 } }, recurring: { interval: 'month', interval_count: 1 } }) }),
  });
  assert.deepEqual(euroPrimary.currencies, [{ currency: 'thb', amount: 29900 }, { currency: 'usd', amount: 799 }]);
  const monthly = { amount: 29900, currency: 'thb', currencies: parsed.currencies };
  const yearly = { amount: 299000, currency: 'thb', currencies: [{ currency: 'thb', amount: 299000 }, { currency: 'usd', amount: 7900 }] };
  assert.equal(billing.yearlySavings(monthly, yearly, 'thb'), 59800);
  assert.equal(billing.yearlySavings(monthly, yearly, 'usd'), 1688);
  assert.equal(billing.yearlySavings(monthly, yearly, 'eur'), null);
  let sessionCurrency = '';
  const accepted = await billing.checkoutResponse({
    billing: {}, accountId: 7, origin: 'https://shop.example', currency: 'usd', env: stripeEnv,
    fetchImpl: async (url, options) => {
      if (String(url).includes('/v1/prices/')) return { ok: true, json: async () => fixturePrice };
      sessionCurrency = new URLSearchParams(String(options.body)).get('currency');
      return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_currency' }) };
    },
  });
  assert.equal(accepted.status, 200);
  assert.equal(sessionCurrency, 'usd');
  let rejectedCalls = [];
  const rejected = await billing.checkoutResponse({
    billing: {}, accountId: 7, origin: 'https://shop.example', currency: 'eur', env: stripeEnv,
    fetchImpl: async (url) => {
      rejectedCalls.push(String(url));
      if (String(url).includes('/v1/prices/')) return { ok: true, json: async () => fixturePrice };
      throw new Error('checkout should not be created');
    },
  });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.error, 'Choose a supported currency');
  assert.equal(rejectedCalls.some(url => url.includes('/v1/checkout/sessions')), false);
  assert.equal((await billing.checkoutResponse({ billing: {}, accountId: 7, origin: 'https://shop.example', currency: 'USD', env: stripeEnv, fetchImpl: async () => { throw new Error('unused'); } })).status, 400);
  const stored = billing.reduceBilling({}, subscriptionEvent('active', { currency: 'usd' }));
  assert.equal(stored.billing.currency, 'usd');
  assert.equal(billing.billingView(stored.billing, stripeEnv).currency, 'usd');
  for (const file of ['server.js', 'api/index.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.match(source, /checkoutResponse\([\s\S]*currency:/);
  }
});

test('a trial length that is not a whole number is logged once and stays off', async () => {
  const child = spawn(process.execPath, ['-e', `
    const billing = require(${JSON.stringify(path.join(__dirname, '..', 'billing.js'))});
    billing.warnBillingConfig({ OPOS_BILLING_TRIAL_DAYS: 'soon' });
    billing.warnBillingConfig({ OPOS_BILLING_TRIAL_DAYS: 'later' });
    console.log(String(billing.billingConfig({ STRIPE_SECRET_KEY: ${JSON.stringify(secretKey)}, STRIPE_WEBHOOK_SECRET: ${JSON.stringify(webhookSecret)}, STRIPE_PRICE_ID: ${JSON.stringify(priceId)}, OPOS_BILLING_TRIAL_DAYS: 'soon' }).trialDays));
  `], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  let errors = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { errors += chunk; });
  const code = await new Promise(resolve => child.on('exit', resolve));
  assert.equal(code, 0);
  assert.equal(output.trim(), '0');
  assert.match(errors, /OPOS_BILLING_TRIAL_DAYS must be a whole number/);
  assert.equal(errors.split('OPOS_BILLING_TRIAL_DAYS').length - 1, 1);
});

test('webhook updates the matching shop and ignores a bad signature', async () => {
  const shops = new Map([[1, { products: [], sales: [] }], [2, { products: [], sales: [], billing: { customerId: 'cus_other', status: 'active' } }]]);
  const saves = [];
  const store = billing.fileBillingStore(shops, (id, shop) => { saves.push(id); shops.set(id, shop); });
  const event = subscriptionEvent('active');
  const applied = await billing.applyBillingEvent(event, store);
  assert.equal(applied.body.received, true);
  assert.equal(shops.get(1).billing.status, 'active');
  const conflict = await billing.applyBillingEvent(subscriptionEvent('past_due', { customer: 'cus_other', metadata: { accountId: '1' } }, 200), store);
  assert.equal(conflict.body.ignored, true);
  assert.equal(shops.get(1).billing.status, 'active');
  assert.equal(saves.length, 1);
});

test('postgres billing update stores the webhook status', async () => {
  const state = new Map([[1, { products: [], sales: [] }]]);
  const client = {
    async query(sql, params) {
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
      if (sql.includes('SELECT id FROM pos_state')) {
        const rows = [];
        for (const [id, payload] of state) {
          if ((params[0] && payload.billing?.customerId === params[0]) || (params[1] && payload.billing?.subscriptionId === params[1])) rows.push({ id });
        }
        return { rows };
      }
      if (sql.includes('SELECT payload')) {
        const payload = state.get(params[0]);
        return { rows: payload ? [{ payload }] : [] };
      }
      if (sql.startsWith('UPDATE')) { state.set(params[0], params[1]); return { rowCount: 1 }; }
      throw new Error(`unexpected ${sql}`);
    },
    release() {},
  };
  const result = await applyPostgresBillingEvent({ connect: async () => client }, subscriptionEvent('past_due'));
  assert.equal(result.status, 200);
  assert.equal(state.get(1).billing.status, 'past_due');
  const ignored = await applyPostgresBillingEvent({ connect: async () => client }, subscriptionEvent('active', { id: 'sub_otherfixture' }, 80));
  assert.equal(ignored.body.ignored, true);
  assert.equal(state.get(1).billing.subscriptionId, 'sub_fixture');
  assert.equal(state.get(1).billing.status, 'past_due');
});

test('.env.local fills unset variables and does not replace existing ones', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opos-env-'));
  const file = path.join(dir, 'stripe.env');
  fs.writeFileSync(file, 'STRIPE_SECRET_KEY=sk_test_fromfile00\nSTRIPE_PRICE_ID=price_fromfile\n');
  const script = `
    const fs = require('node:fs');
    const { loadLocalEnv } = require(${JSON.stringify(path.join(__dirname, '..', 'local-env.js'))});
    process.env.STRIPE_SECRET_KEY = 'sk_test_already00';
    delete process.env.STRIPE_PRICE_ID;
    process.env.OPOS_ENV_FILE = ${JSON.stringify(file)};
    loadLocalEnv();
    fs.writeFileSync(${JSON.stringify(file)}, 'STRIPE_WEBHOOK_SECRET=whsec_fromfile00\\n');
    process.env.OPOS_ENV_FILE = '0';
    loadLocalEnv();
    console.log(JSON.stringify({ key: process.env.STRIPE_SECRET_KEY, price: process.env.STRIPE_PRICE_ID, hook: process.env.STRIPE_WEBHOOK_SECRET || '' }));
  `;
  const child = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'inherit'] });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  const code = await new Promise(resolve => child.on('exit', resolve));
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(output), { key: 'sk_test_already00', price: 'price_fromfile', hook: '' });
});

test('file server keeps sales open unless the hard lock is on', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-billing-'));
  const cwd = path.join(__dirname, '..');
  const setup = spawn(process.execPath, ['server.js', '--set-password'], { cwd, env: { ...process.env, POS_DATA_DIR: dir, OPOS_ENV_FILE: '0' }, stdio: ['pipe', 'ignore', 'inherit'] });
  setup.stdin.end('test-password-123');
  await new Promise((resolve, reject) => setup.on('exit', code => code === 0 ? resolve() : reject(new Error('Password setup failed'))));

  async function boot(extra = {}) {
    const port = 33000 + Math.floor(Math.random() * 20000);
    const env = { ...process.env, POS_DATA_DIR: dir, PORT: String(port), OPOS_ENV_FILE: '0', ...extra };
    for (const name of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_ID', 'STRIPE_PRICE_ID_YEARLY', 'OPOS_BILLING_TRIAL_DAYS', 'OPOS_BILLING_ENFORCE']) {
      if (!(name in extra)) delete env[name];
    }
    const child = spawn(process.execPath, ['server.js'], { cwd, env, stdio: 'ignore' });
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i++) {
      try { await fetch(base); break; } catch { await new Promise(resolve => setTimeout(resolve, 20)); }
    }
    return { child, base };
  }

  let cookie = '';
  let productId = 0;
  const call = (base, route, method = 'GET', payload, headers = {}) => fetch(`${base}/api/${route}`, {
    method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: payload === undefined ? undefined : typeof payload === 'string' ? payload : JSON.stringify(payload),
  }).then(async response => {
    if (route === 'login' && response.ok) cookie = response.headers.get('set-cookie').split(';')[0];
    return { status: response.status, data: await response.json() };
  });

  const plain = await boot();
  try {
    assert.equal((await call(plain.base, 'billing/webhook', 'POST', '{}')).status, 503);
    assert.equal((await call(plain.base, 'login', 'POST', { username: 'admin', password: 'test-password-123' })).status, 200);
    assert.equal((await call(plain.base, 'billing')).data.enabled, false);
    const product = await call(plain.base, 'products', 'POST', { name: 'Tea', price: 250, addons: [] });
    productId = product.data.id;
    const order = { requestId: crypto.randomUUID(), payment: 'cash', received: 250, items: [{ id: productId, quantity: 1, addons: [] }] };
    assert.equal((await call(plain.base, 'sales', 'POST', order)).status, 201);
  } finally {
    await new Promise(resolve => { plain.child.once('exit', resolve); plain.child.kill(); });
  }

  const live = await boot(stripeEnv);
  try {
    const bad = await call(live.base, 'billing/webhook', 'POST', '{"type":"customer.subscription.updated"}', { 'stripe-signature': 't=1,v1=deadbeef' });
    assert.equal(bad.status, 400);
    assert.equal((await call(live.base, 'billing')).data.state, 'none');
    const otherCurrency = await call(live.base, 'billing/checkout', 'POST', { currency: 'eur' });
    assert.equal(otherCurrency.status, 400);
    assert.equal(otherCurrency.data.error, 'Choose a supported currency');
    const event = subscriptionEvent('past_due');
    const raw = JSON.stringify(event);
    const signed = sign(webhookSecret, raw);
    assert.equal((await call(live.base, 'billing/webhook', 'POST', raw, { 'stripe-signature': signed.header })).status, 200);
    assert.equal((await call(live.base, 'billing')).data.state, 'past_due');
    const sale = { requestId: crypto.randomUUID(), payment: 'cash', received: 250, items: [{ id: productId, quantity: 1, addons: [] }] };
    assert.equal((await call(live.base, 'sales', 'POST', sale)).status, 201);
    const canceled = subscriptionEvent('canceled', {}, 300);
    const canceledRaw = JSON.stringify(canceled);
    assert.equal((await call(live.base, 'billing/webhook', 'POST', canceledRaw, { 'stripe-signature': sign(webhookSecret, canceledRaw).header })).status, 200);
    assert.equal((await call(live.base, 'state')).data.billing.state, 'expired');
    assert.equal((await call(live.base, 'state')).data.billing.locked, false);
    assert.equal((await call(live.base, 'sales', 'POST', { ...sale, requestId: crypto.randomUUID() })).status, 201);
  } finally {
    await new Promise(resolve => { live.child.once('exit', resolve); live.child.kill(); });
  }

  const locked = await boot({ ...stripeEnv, OPOS_BILLING_ENFORCE: '1' });
  try {
    assert.equal((await call(locked.base, 'billing')).data.locked, true);
    assert.equal((await call(locked.base, 'sales', 'POST', { requestId: crypto.randomUUID(), payment: 'cash', received: 250, items: [{ id: productId, quantity: 1, addons: [] }] })).status, 402);
    const active = subscriptionEvent('active', {}, 400);
    const activeRaw = JSON.stringify(active);
    assert.equal((await call(locked.base, 'billing/webhook', 'POST', activeRaw, { 'stripe-signature': sign(webhookSecret, activeRaw).header })).status, 200);
    assert.equal((await call(locked.base, 'sales', 'POST', { requestId: crypto.randomUUID(), payment: 'cash', received: 250, items: [{ id: productId, quantity: 1, addons: [] }] })).status, 201);
  } finally {
    await new Promise(resolve => { locked.child.once('exit', resolve); locked.child.kill(); });
  }
});

test('local signer matches webhook verification', async () => {
  const payload = '{"id":"evt_local"}';
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'stripe-sign.js')], {
    env: { ...process.env, STRIPE_WEBHOOK_SECRET: webhookSecret },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  child.stdin.end(payload);
  let header = '';
  child.stdout.on('data', chunk => { header += chunk; });
  assert.equal(await new Promise(resolve => child.on('exit', resolve)), 0);
  assert.equal(billing.verifyStripeSignature(payload, header.trim(), webhookSecret), true);
});

test('api webhook rejects a bad signature without a database', async () => {
  const previous = { ...process.env };
  Object.assign(process.env, stripeEnv);
  delete process.env.DATABASE_URL;
  try {
    const handler = require('../api/index');
    const res = { statusCode: 0, body: null, status(code) { this.statusCode = code; return this; }, setHeader() {}, json(data) { this.body = data; } };
    const raw = '{"type":"customer.subscription.updated"}';
    await handler({ method: 'POST', query: { path: 'billing/webhook' }, body: raw, headers: { host: 'localhost', 'stripe-signature': 't=1,v1=deadbeef' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'Invalid Stripe signature');
    const off = { statusCode: 0, body: null, status(code) { this.statusCode = code; return this; }, setHeader() {}, json(data) { this.body = data; } };
    delete process.env.STRIPE_SECRET_KEY;
    await handler({ method: 'POST', query: { path: 'billing/webhook' }, body: '{}', headers: { host: 'localhost' } }, off);
    assert.equal(off.statusCode, 503);
    assert.equal(off.body.error, 'Billing is not configured');
  } finally {
    for (const name of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_ID', 'DATABASE_URL']) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
