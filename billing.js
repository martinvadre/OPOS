const crypto = require('node:crypto');

const toleranceSeconds = 300;
const statuses = new Set(['none', 'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'unpaid', 'canceled', 'paused']);

function billingConfig(env = process.env) {
  const secretKey = typeof env.STRIPE_SECRET_KEY === 'string' ? env.STRIPE_SECRET_KEY : '';
  const webhookSecret = typeof env.STRIPE_WEBHOOK_SECRET === 'string' ? env.STRIPE_WEBHOOK_SECRET : '';
  const priceId = typeof env.STRIPE_PRICE_ID === 'string' ? env.STRIPE_PRICE_ID : '';
  const enabled = /^sk_(test|live)_[A-Za-z0-9]{8,}$/.test(secretKey)
    && /^whsec_[A-Za-z0-9]{8,}$/.test(webhookSecret)
    && /^price_[A-Za-z0-9]{3,}$/.test(priceId);
  return {
    enabled,
    enforce: enabled && env.OPOS_BILLING_ENFORCE === '1',
    secretKey: enabled ? secretKey : '',
    webhookSecret: enabled ? webhookSecret : '',
    priceId: enabled ? priceId : '',
  };
}

function storedSubscriptionStatus(record) {
  return statuses.has(record?.status) ? record.status : 'none';
}

function wholeDaysLeft(end, now) {
  if (!Number.isInteger(end)) return null;
  const remaining = end * 1000 - now;
  if (remaining <= 0) return 0;
  return Math.floor(remaining / 86400000);
}

function billingUi(record, now = Date.now()) {
  const status = storedSubscriptionStatus(record);
  const cancelAtPeriodEnd = record?.cancelAtPeriodEnd === true;
  const currentPeriodEnd = Number.isInteger(record?.currentPeriodEnd) ? record.currentPeriodEnd : null;
  const trialEnd = Number.isInteger(record?.trialEnd) ? record.trialEnd : null;
  let state = 'none';
  if (status === 'incomplete') state = 'incomplete';
  else if (status === 'trialing') state = cancelAtPeriodEnd ? 'ending' : 'trial';
  else if (status === 'active') state = cancelAtPeriodEnd ? 'ending' : 'active';
  else if (status === 'past_due' || status === 'unpaid') state = 'past_due';
  else if (status === 'canceled') state = 'expired';
  const focusEnd = state === 'trial' ? (trialEnd || currentPeriodEnd) : currentPeriodEnd;
  return {
    state, status, cancelAtPeriodEnd, currentPeriodEnd, trialEnd,
    daysLeft: wholeDaysLeft(focusEnd, now),
    manage: typeof record?.customerId === 'string' && /^cus_[A-Za-z0-9]+$/.test(record.customerId),
  };
}

function billingView(record, env = process.env, now = Date.now()) {
  const config = billingConfig(env);
  const ui = billingUi(record, now);
  if (!config.enabled) {
    return { enabled: false, enforce: false, state: 'none', status: 'none', manage: false, cancelAtPeriodEnd: false, currentPeriodEnd: null, trialEnd: null, daysLeft: null, locked: false };
  }
  return {
    enabled: true,
    enforce: config.enforce,
    ...ui,
    locked: config.enforce && (ui.status === 'unpaid' || ui.status === 'canceled'),
  };
}

function saleBlocked(record, env = process.env) {
  const view = billingView(record, env);
  return view.enabled && view.locked;
}

function headerValue(value) {
  const header = Array.isArray(value) ? value[0] : value;
  return typeof header === 'string' ? header : '';
}

function verifyStripeSignature(payload, header, secret, now = Date.now()) {
  if (typeof payload !== 'string' || typeof secret !== 'string' || !secret) return false;
  const signatures = [];
  let timestamp = '';
  for (const part of headerValue(header).split(',')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') timestamp = value;
    if (key === 'v1') signatures.push(value);
  }
  if (!/^\d{1,12}$/.test(timestamp) || !signatures.length) return false;
  const seconds = Number(timestamp);
  if (Math.abs(now / 1000 - seconds) > toleranceSeconds) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest();
  return signatures.some(signature => {
    if (!/^[a-f0-9]{64}$/.test(signature)) return false;
    return crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'));
  });
}

function parseSignedEvent(raw, signature, secret, now = Date.now()) {
  if (typeof raw !== 'string') return { ok: false, status: 400, error: 'Raw request body is required to verify the Stripe signature' };
  if (!verifyStripeSignature(raw, signature, secret, now)) return { ok: false, status: 400, error: 'Invalid Stripe signature' };
  let event;
  try { event = JSON.parse(raw); } catch { return { ok: false, status: 400, error: 'Invalid JSON' }; }
  if (!event || typeof event.type !== 'string' || !event.data || typeof event.data !== 'object') {
    return { ok: false, status: 400, error: 'Invalid Stripe event' };
  }
  return { ok: true, event };
}

async function readRawBody(req, limit = 1000000) {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > limit) throw Object.assign(new Error('Request too large'), { statusCode: 413 });
    return req.body.toString('utf8');
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > limit) throw Object.assign(new Error('Request too large'), { statusCode: 413 });
    return req.body;
  }
  if (req.body != null || typeof req[Symbol.asyncIterator] !== 'function') return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) throw Object.assign(new Error('Request too large'), { statusCode: 413 });
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function stripeId(value, prefix) {
  return typeof value === 'string' && new RegExp(`^${prefix}[A-Za-z0-9]+$`).test(value) ? value : null;
}

function accountIdFromEvent(event) {
  const object = event?.data?.object || {};
  const raw = object.metadata?.accountId ?? object.client_reference_id;
  if ((typeof raw !== 'string' && typeof raw !== 'number') || !/^[1-9]\d{0,9}$/.test(String(raw))) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
}

function customerIdFromEvent(event) {
  return stripeId(event?.data?.object?.customer, 'cus_');
}

function subscriptionIdFromEvent(event) {
  const object = event?.data?.object;
  if (!object) return null;
  return stripeId(object.object === 'subscription' ? object.id : object.subscription, 'sub_');
}

function mapStatus(status) {
  return statuses.has(status) && status !== 'none' ? status : 'none';
}

function blankBilling() {
  return {
    status: 'none', customerId: null, subscriptionId: null, priceId: null,
    currentPeriodEnd: null, trialEnd: null, cancelAtPeriodEnd: false, subscriptionEventCreated: null,
  };
}

function normalizeBilling(record) {
  const billing = blankBilling();
  if (!record || typeof record !== 'object') return billing;
  billing.status = storedSubscriptionStatus(record);
  billing.customerId = stripeId(record.customerId, 'cus_');
  billing.subscriptionId = stripeId(record.subscriptionId, 'sub_');
  billing.priceId = stripeId(record.priceId, 'price_');
  billing.currentPeriodEnd = Number.isInteger(record.currentPeriodEnd) ? record.currentPeriodEnd : null;
  billing.trialEnd = Number.isInteger(record.trialEnd) ? record.trialEnd : null;
  billing.cancelAtPeriodEnd = record.cancelAtPeriodEnd === true;
  billing.subscriptionEventCreated = Number.isInteger(record.subscriptionEventCreated) ? record.subscriptionEventCreated : null;
  return billing;
}

function reduceBilling(shop, event) {
  const billing = normalizeBilling(shop?.billing);
  const type = event?.type;
  if (type === 'checkout.session.completed') {
    const session = event.data?.object;
    if (session?.mode !== 'subscription') return { ignored: true, billing };
    const customerId = stripeId(session.customer, 'cus_');
    const subscriptionId = stripeId(session.subscription, 'sub_');
    if (billing.customerId && customerId && billing.customerId !== customerId) return { ignored: true, billing };
    return { ignored: false, billing: { ...billing, customerId: customerId || billing.customerId, subscriptionId: subscriptionId || billing.subscriptionId } };
  }
  if (type !== 'customer.subscription.created' && type !== 'customer.subscription.updated' && type !== 'customer.subscription.deleted') {
    return { ignored: true, billing };
  }
  const subscription = event.data?.object;
  const created = event.created;
  if (!subscription || !Number.isInteger(created)) return { ignored: true, billing };
  if (billing.subscriptionEventCreated != null && created < billing.subscriptionEventCreated) return { ignored: true, billing };
  const customerId = stripeId(subscription.customer, 'cus_');
  if (billing.customerId && customerId && billing.customerId !== customerId) return { ignored: true, billing };
  const period = subscription.current_period_end ?? subscription.items?.data?.[0]?.current_period_end;
  return {
    ignored: false,
    billing: {
      ...billing,
      status: mapStatus(type === 'customer.subscription.deleted' ? 'canceled' : subscription.status),
      customerId: customerId || billing.customerId,
      subscriptionId: stripeId(subscription.id, 'sub_') || billing.subscriptionId,
      priceId: stripeId(subscription.items?.data?.[0]?.price?.id, 'price_') || billing.priceId,
      currentPeriodEnd: Number.isInteger(period) ? period : null,
      trialEnd: Number.isInteger(subscription.trial_end) ? subscription.trial_end : null,
      cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
      subscriptionEventCreated: created,
    },
  };
}

function resolveAccount(hint, match) {
  if (hint && match && hint !== match) return { conflict: true, accountId: null };
  return { conflict: false, accountId: hint || match || null };
}

async function applyBillingEvent(event, store) {
  const hint = accountIdFromEvent(event);
  const matches = await store.findShops({ customerId: customerIdFromEvent(event), subscriptionId: subscriptionIdFromEvent(event) });
  if (matches.length > 1) return { status: 200, body: { received: true, ignored: true } };
  const decision = resolveAccount(hint, matches[0] ?? null);
  if (decision.conflict || !decision.accountId) return { status: 200, body: { received: true, ignored: !!decision.conflict } };
  const shop = await store.load(decision.accountId);
  if (!shop) return { status: 200, body: { received: true } };
  const next = reduceBilling(shop, event);
  if (next.ignored) return { status: 200, body: { received: true, ignored: true } };
  shop.billing = next.billing;
  await store.save(decision.accountId, shop);
  return { status: 200, body: { received: true } };
}

function fileBillingStore(shops, saveShop) {
  return {
    async findShops({ customerId, subscriptionId }) {
      const matches = [];
      for (const [id, shop] of shops) {
        if ((customerId && shop.billing?.customerId === customerId) || (subscriptionId && shop.billing?.subscriptionId === subscriptionId)) matches.push(id);
      }
      return matches;
    },
    async load(id) {
      return shops.has(id) ? structuredClone(shops.get(id)) : null;
    },
    async save(id, shop) {
      saveShop(id, shop);
    },
  };
}

function requestOrigin(req, secure) {
  const host = req.headers?.host;
  if (typeof host !== 'string' || !/^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(host)) return null;
  return `${secure ? 'https' : 'http'}://${host}`;
}

function allowedStripeUrl(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (url.hostname !== 'checkout.stripe.com' && url.hostname !== 'billing.stripe.com') return null;
  return url.toString();
}

async function stripePost(secretKey, path, params, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(`https://api.stripe.com${path}`, {
    method: 'POST',
    redirect: 'manual',
    headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Stripe request failed');
  const payload = await response.json();
  const url = allowedStripeUrl(payload?.url);
  if (!url) throw new Error('Stripe request failed');
  return { url };
}

function usableEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

async function createCheckoutSession({ secretKey, priceId, accountId, customerId, email, successUrl, cancelUrl, fetchImpl }) {
  const params = new URLSearchParams();
  params.set('mode', 'subscription');
  params.set('line_items[0][price]', priceId);
  params.set('line_items[0][quantity]', '1');
  params.set('success_url', successUrl);
  params.set('cancel_url', cancelUrl);
  params.set('client_reference_id', String(accountId));
  params.set('metadata[accountId]', String(accountId));
  params.set('subscription_data[metadata][accountId]', String(accountId));
  params.set('allow_promotion_codes', 'true');
  const customer = stripeId(customerId, 'cus_');
  if (customer) params.set('customer', customer);
  else if (usableEmail(email)) params.set('customer_email', email);
  return stripePost(secretKey, '/v1/checkout/sessions', params, fetchImpl);
}

async function createPortalSession({ secretKey, customerId, returnUrl, fetchImpl }) {
  const params = new URLSearchParams();
  params.set('customer', customerId);
  params.set('return_url', returnUrl);
  return stripePost(secretKey, '/v1/billing_portal/sessions', params, fetchImpl);
}

async function checkoutResponse({ billing, accountId, email, origin, env = process.env, fetchImpl }) {
  const config = billingConfig(env);
  if (!config.enabled) return { status: 503, body: { error: 'Billing is not configured' } };
  if (!origin) return { status: 400, body: { error: 'Invalid host' } };
  const view = billingView(billing, env);
  if (view.state === 'active' || view.state === 'trial' || view.state === 'ending' || view.state === 'past_due') {
    return { status: 409, body: { error: 'Manage the current subscription instead' } };
  }
  try {
    const session = await createCheckoutSession({
      secretKey: config.secretKey, priceId: config.priceId, accountId, customerId: billing?.customerId, email,
      successUrl: `${origin}/manage?billing=success`, cancelUrl: `${origin}/manage?billing=cancelled`, fetchImpl,
    });
    return { status: 200, body: session };
  } catch {
    return { status: 502, body: { error: 'Couldn\'t open checkout. Check your connection and try again.' } };
  }
}

async function portalResponse({ billing, origin, env = process.env, fetchImpl }) {
  const config = billingConfig(env);
  if (!config.enabled) return { status: 503, body: { error: 'Billing is not configured' } };
  if (!origin) return { status: 400, body: { error: 'Invalid host' } };
  if (!billingView(billing, env).manage) return { status: 409, body: { error: 'Subscribe before managing billing' } };
  try {
    const session = await createPortalSession({
      secretKey: config.secretKey, customerId: billing.customerId, returnUrl: `${origin}/manage?billing=return`, fetchImpl,
    });
    return { status: 200, body: session };
  } catch {
    return { status: 502, body: { error: 'Couldn\'t open billing. Try again in a moment.' } };
  }
}

async function fetchStripePrice({ secretKey, priceId, fetchImpl = globalThis.fetch }) {
  const response = await fetchImpl(`https://api.stripe.com/v1/prices/${encodeURIComponent(priceId)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Stripe request failed');
  const price = await response.json();
  const interval = price?.recurring?.interval;
  if (!Number.isInteger(price?.unit_amount) || price.unit_amount < 0 || price.unit_amount > 100000000) throw new Error('Stripe request failed');
  if (typeof price.currency !== 'string' || !/^[a-z]{3}$/.test(price.currency)) throw new Error('Stripe request failed');
  if (!['day', 'week', 'month', 'year'].includes(interval)) throw new Error('Stripe request failed');
  const intervalCount = price.recurring.interval_count;
  if (!Number.isInteger(intervalCount) || intervalCount < 1 || intervalCount > 36) throw new Error('Stripe request failed');
  const trial = price.recurring.trial_period_days;
  return {
    amount: price.unit_amount,
    currency: price.currency,
    interval,
    intervalCount,
    trialPeriodDays: Number.isInteger(trial) && trial > 0 && trial <= 730 ? trial : null,
  };
}

async function priceResponse({ env = process.env, fetchImpl } = {}) {
  const config = billingConfig(env);
  if (!config.enabled) return { status: 404, body: { error: 'Billing is not configured' } };
  try {
    return { status: 200, body: await fetchStripePrice({ secretKey: config.secretKey, priceId: config.priceId, fetchImpl }) };
  } catch {
    return { status: 502, body: { error: 'Couldn\'t load the price. Check your connection and try again.' } };
  }
}

module.exports = {
  billingConfig, billingUi, billingView, storedSubscriptionStatus, saleBlocked, verifyStripeSignature, parseSignedEvent, readRawBody,
  accountIdFromEvent, customerIdFromEvent, subscriptionIdFromEvent, reduceBilling, resolveAccount, applyBillingEvent,
  fileBillingStore, requestOrigin, createCheckoutSession, createPortalSession, checkoutResponse, portalResponse, fetchStripePrice, priceResponse,
};
