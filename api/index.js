const { ownerRoute, normalizeCode, activityType, recordActivity, validUsageEvent } = require('../platform');
const { platformPostgres } = require('../platform-postgres');
const { shopSales, shopOverview, renameShop, branchList, branchState, saveBranch, saveBranchDetails, archiveBranch, disconnectBranchDevices, pairedRegisterAccount, registerOwnerAccount, registerMutation, sendRegisterResult, registerActions, ownerRegisterActions, canUseRegisterRoute } = require('../registers');
const { expenseMutation } = require('../expenses');
const { normalizeEmail, sessionCookie, sessionToken, selectedProfile, browserSessions, signInCookies, sessionDuration, sessionRenewalWindow } = require('../session-cookie');
const { specialAccountUsername, specialAccountEmail, isReservedUsername, specialAccountIdentityLocked } = require('../special-account');
const { assessToken, createVerification, hashToken, invalidLink, mailNotConfigured, missingEmail, resendDecision, saleBlockedByVerification, schemaStatements, tokenError, verificationRequiredNow } = require('../email-verification');
const { deliverVerification, mailCanDeliver } = require('../mail');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const promptpayPayload = require('promptpay-qr');
const QRCode = require('qrcode');
const { promotionsWithUsage, promotionFields, validPromotion, promotionProductsAvailable } = require('../promotion');
const { tableState, tableMutation, productInOpenOrder, changesOrderProduct } = require('../tables');
const { manualPayments, promptpayEnabled, validManualPayments } = require('../payment-methods');
const { validSale, recordSale, editSale } = require('../sales');
const { stockMutation, removeStockItem, validProductRecipes, addonsLinkedToAddonStock, addonLinkError, stockWithPacks } = require('../stock');
const { billingConfig, billingView, saleBlocked, parseSignedEvent, readRawBody: readStripeBody, checkoutResponse, portalResponse, priceResponse, requestOrigin, warnBillingConfig } = require('../billing');
warnBillingConfig();
const { applyPostgresBillingEvent } = require('../billing-postgres');
const { parseJsonBody, clientBodyError } = require('../request-body');
const { duplicateProductName } = require('../product-names');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, idleTimeoutMillis: 10000 });
const platform = platformPostgres(pool, mutateShop);
let emailStorage;
async function ensureEmailStorage() {
  emailStorage ||= (async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('opos-owner-email'))");
      await client.query('ALTER TABLE pos_credentials ADD COLUMN IF NOT EXISTS email text');
      await client.query('DROP INDEX IF EXISTS pos_credentials_email_unique');
      await client.query('CREATE INDEX IF NOT EXISTS pos_credentials_email_lookup ON pos_credentials (lower(email)) WHERE email IS NOT NULL');
      for (const statement of schemaStatements) await client.query(statement);
      const reservedUsername = specialAccountUsername();
      const assignedEmail = specialAccountEmail();
      if (reservedUsername && assignedEmail) {
        await client.query('UPDATE pos_credentials SET email = $1 WHERE lower(username) = lower($2) AND email IS DISTINCT FROM $1', [assignedEmail, reservedUsername]);
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  })().catch(error => { emailStorage = undefined; throw error; });
  await emailStorage;
}
const send = (res, status, value) => { res.status(status); res.setHeader('Cache-Control', 'no-store'); return res.json(value); };
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
function checkPassword(password, stored) {
  const [salt, passwordHash] = stored.split(':');
  if (!/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(passwordHash || '')) throw new Error('Invalid password hash');
  return crypto.timingSafeEqual(Buffer.from(passwordHash, 'hex'), crypto.scryptSync(password, salt, 64));
}
function hashPassword(password) { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`; }
const loginTimingHash = hashPassword(crypto.randomBytes(32).toString('hex'));
function passwordMatches(password, stored) {
  try { return checkPassword(password, stored); }
  catch { return false; }
}
function emailIsVerified(email, verifiedAt) { return Boolean(email && verifiedAt); }
async function sendOwnerVerification(req, email, rawToken) {
  try { return await deliverVerification(req, email, rawToken); }
  catch { console.warn('OPOS verification email was not sent.'); return { delivered: false }; }
}
async function insertVerification(client, accountId, issued) {
  await client.query('UPDATE pos_email_verifications SET used_at = COALESCE(used_at, now()) WHERE account_id = $1 AND used_at IS NULL', [accountId]);
  await client.query(
    'INSERT INTO pos_email_verifications (token_hash, account_id, email, expires_at, created_at) VALUES ($1, $2, $3, $4, $5)',
    [issued.record.tokenHash, accountId, issued.record.email, new Date(issued.record.expiresAt), new Date(issued.record.sentAt)]
  );
}
const products = data => data.products.filter(p => p.active).map(({ id, name, price, image, addons, hidden, category, priority, recipe }) => ({ id, name, price, category: category || '', priority: priority || 'medium', recipe: recipe || [], image: image || '', addons: addons || [], hidden: !!hidden })).sort((a, b) => a.name.localeCompare(b.name));
// shortcut: send full history for one register; paginate if sales volume makes state slow.
const sales = data => data.sales.slice().reverse().map(({ requestId, ...sale }) => sale);
const validAddons = addons => Array.isArray(addons) && addons.length <= 20 && addons.every(a => a && typeof a.name === 'string' && a.name.trim().length > 0 && a.name.trim().length <= 80 && Number.isSafeInteger(a.price) && a.price >= 0 && a.price <= 100000000);
const validProduct = p => p && typeof p.name === 'string' && p.name.trim().length > 0 && p.name.trim().length <= 120 && Number.isSafeInteger(p.price) && p.price >= 0 && p.price <= 100000000 && validAddons(p.addons) && (p.category === undefined || (typeof p.category === 'string' && p.category.trim().length <= 60)) && (p.priority === undefined || ['high', 'medium', 'low'].includes(p.priority)) && (p.image === undefined || (typeof p.image === 'string' && p.image.length <= 2000000));

async function body(req) {
  if (Object.hasOwn(req, 'oposJsonBody')) return req.oposJsonBody;
  const value = parseJsonBody(req.body);
  req.oposJsonBody = value;
  return value;
}

async function mutateShop(accountId, change, { platformOwner = false } = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT payload FROM pos_state WHERE id = $1 FOR UPDATE', [accountId]);
    if (!rows.length) {
      await client.query('COMMIT');
      return platformOwner ? { status: 404, value: { error: 'Account not found' } } : { status: 503, value: { error: 'Database not initialized' } };
    }
    const data = rows[0].payload;
    if (!platformOwner && data.platformSuspended === true) {
      await client.query('COMMIT');
      return { status: 403, value: { error: 'Shop access is suspended' } };
    }
    const result = change(data);
    if (result.save) await client.query('UPDATE pos_state SET payload = $1 WHERE id = $2', [data, accountId]);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

let registerStorage;
async function initializeRegisterStorage() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('opos-register-storage'))");
    await client.query('CREATE TABLE IF NOT EXISTS pos_registers (id integer PRIMARY KEY, payload jsonb NOT NULL)');
    await client.query("INSERT INTO pos_registers (id, payload) VALUES (1, '{}') ON CONFLICT DO NOTHING");
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
// shortcut: lock one registry for pairing and PIN changes; split into indexed rows as the number of shops grows.
async function withRegisters(change, write) {
  registerStorage ||= initializeRegisterStorage().catch(error => { registerStorage = undefined; throw error; });
  await registerStorage;
  if (!write) {
    const { rows } = await pool.query('SELECT payload FROM pos_registers WHERE id = 1');
    return change(rows[0].payload, pool);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT payload FROM pos_registers WHERE id = 1 FOR UPDATE');
    const registry = rows[0].payload;
    const result = await change(registry, client);
    if (result.save) await client.query('UPDATE pos_registers SET payload = $1 WHERE id = 1', [registry]);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

function runRegister(action, req, args) {
  const write = action !== 'access' && action !== 'status';
  return withRegisters(async (data, db) => {
    const linked = pairedRegisterAccount(data, req);
    if (linked) {
      const { rows } = await db.query(
        `SELECT payload->'platformSuspended' = 'true' AS suspended FROM pos_state WHERE id = $1${write ? ' FOR SHARE' : ''}`,
        [linked]
      );
      if (rows[0]?.suspended) return { status: 403, value: { error: 'Shop access is suspended' } };
    }
    const accountId = ['unlock', 'access'].includes(action) && registerOwnerAccount(data, req);
    let owner;
    if (accountId) {
      const sessions = browserSessions(req);
      const tokens = [sessions.get(String(accountId)), sessions.get(undefined)].filter(Boolean).map(hash);
      const { rowCount } = await db.query(
        'SELECT 1 FROM pos_sessions WHERE account_id = $1 AND token_hash = ANY($2::text[]) AND expires_at > NOW()',
        [accountId, tokens]
      );
      if (rowCount) owner = { id: accountId };
    }
    const result = registerMutation(data, action, req, args, true, owner);
    if (result.device) {
      const { rows } = await db.query(
        `SELECT payload->>'shopName' AS "storeName",
                CASE WHEN $2 = 'main' THEN COALESCE(NULLIF(payload->>'mainBranchName', ''), 'Main branch')
                     ELSE (SELECT branch->>'name' FROM jsonb_array_elements(COALESCE(payload->'branches', '[]'::jsonb)) AS branch
                           WHERE branch->>'id' = $2)
                END AS "branchName"
         FROM pos_state WHERE id = $1`,
        [result.device.accountId, result.device.branchId]
      );
      if (rows[0]) Object.assign(result.value, rows[0]);
    }
    return result;
  }, write);
}

async function login(req, res) {
  const input = await body(req);
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').slice(0, 128);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO pos_login_attempts (ip, attempts, reset_at) VALUES ($1, 0, NOW() + INTERVAL \'1 minute\') ON CONFLICT DO NOTHING', [ip]);
    const { rows } = await client.query('SELECT attempts, reset_at FROM pos_login_attempts WHERE ip = $1 FOR UPDATE', [ip]);
    const attempts = new Date(rows[0].reset_at).getTime() > Date.now() ? rows[0].attempts : 0;
    if (attempts >= 5) { await client.query('COMMIT'); return send(res, 429, { error: 'Too many attempts. Wait a minute.' }); }
    const email = normalizeEmail(input.email ?? input.username);
    const legacy = typeof input.username === 'string' ? input.username.trim().slice(0, 254) : '';
    const saved = await client.query(
      `SELECT c.id, c.password_hash FROM pos_credentials c
       WHERE lower(c.email) = $1 OR ($1 IS NULL AND c.email IS NULL AND lower(c.username) = lower($2))
       ORDER BY c.id`, [email, legacy]);
    const password = typeof input.password === 'string' && input.password.length <= 1024 ? input.password : '';
    const candidates = saved.rows.length ? saved.rows : [{ id: null, password_hash: loginTimingHash }];
    const verified = candidates.filter(row => row.id !== null && passwordMatches(password, row.password_hash));
    const active = verified.length && await client.query(
      "SELECT id FROM pos_state WHERE id = ANY($1::integer[]) AND payload->'platformSuspended' IS DISTINCT FROM 'true'::jsonb ORDER BY id FOR UPDATE",
      [verified.map(row => row.id)]
    );
    const matches = active ? active.rows : [];
    if (verified.length && !matches.length) {
      await client.query('COMMIT');
      return send(res, 403, { error: 'Shop access is suspended' });
    }
    if (!matches.length) {
      await client.query('UPDATE pos_login_attempts SET attempts = $2, reset_at = NOW() + INTERVAL \'1 minute\' WHERE ip = $1', [ip, attempts + 1]);
      await client.query('COMMIT');
      return send(res, 401, { error: 'Wrong email or password' });
    }
    await client.query('DELETE FROM pos_login_attempts WHERE ip = $1', [ip]);
    const cookies = [];
    let singleStoreCookies;
    for (const { id } of matches) {
      const token = crypto.randomBytes(32).toString('hex');
      await client.query('INSERT INTO pos_sessions (token_hash, expires_at, account_id) VALUES ($1, NOW() + $3 * INTERVAL \'1 second\', $2)', [hash(token), id, sessionDuration]);
      await client.query(
        `UPDATE pos_state SET payload = jsonb_set(payload, '{platformActivity}',
           COALESCE(payload->'platformActivity', '{}') || jsonb_build_object('signin',
             jsonb_build_object('count', COALESCE((payload#>>'{platformActivity,signin,count}')::bigint, 0) + 1, 'lastAt', clock_timestamp())))
         WHERE id = $1`, [id]
      );
      if (matches.length === 1) {
        singleStoreCookies = signInCookies(req, token, true, id, input.addProfile === true);
      } else {
        if (!cookies.length && input.addProfile !== true) cookies.push(sessionCookie(token, true));
        cookies.push(sessionCookie(token, true, id));
      }
    }
    await client.query('COMMIT');
    res.setHeader('Set-Cookie', singleStoreCookies ?? cookies);
    return send(res, 200, { ok: true, accountId: matches[0].id });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

async function shopProfiles(req, res) {
  const browser = browserSessions(req);
  const sessions = new Map(Array.from(browser, ([profile, token]) => [profile, hash(token)]));
  if (!sessions.size) return send(res, 200, { profiles: [] });
  const { rows } = await pool.query(
    `SELECT c.id, c.username, COALESCE(s.payload->>'shopName', '') AS name, s.payload->>'mainBranchName' AS main_branch, s.payload->'branches' AS branches, a.token_hash
     FROM pos_sessions a JOIN pos_credentials c ON c.id = a.account_id JOIN pos_state s ON s.id = c.id
     WHERE a.token_hash = ANY($1::text[]) AND a.expires_at > NOW() AND s.payload->'platformSuspended' IS DISTINCT FROM 'true'::jsonb ORDER BY c.id`,
    [[...sessions.values()]]
  );
  const profiles = new Map();
  let legacy;
  for (const { token_hash, main_branch, branches, ...profile } of rows) {
    profile.branches = branchList({ mainBranchName: main_branch, branches }).map(({ id, name }) => ({ id, name }));
    if (token_hash === sessions.get(String(profile.id))) profiles.set(profile.id, profile);
    if (token_hash === sessions.get(undefined)) legacy = profile;
  }
  if (legacy && !profiles.has(legacy.id)) {
    res.setHeader('Set-Cookie', sessionCookie(browser.get(undefined), true, legacy.id));
    profiles.set(legacy.id, legacy);
  }
  return send(res, 200, { profiles: [...profiles.values()] });
}

async function signup(req, res) {
  const input = await body(req);
  if (input?.acceptedTerms !== true) return send(res, 400, { error: 'Accept the OPOS terms of use to sign up' });
  const legacyUsername = typeof input.username === 'string' ? input.username.trim() : '';
  const username = legacyUsername || crypto.randomUUID();
  const password = input.password;
  const email = normalizeEmail(input.email);
  if (!email) return send(res, 400, { error: 'Enter a valid email address' });
  if (isReservedUsername(username) || !/^[A-Za-z0-9._-]{3,50}$/.test(username)) return send(res, 400, { error: 'Username must be 3–50 letters, numbers, dots, dashes, or underscores' });
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024) return send(res, 400, { error: 'Password must be 12–1024 characters' });
  await platform.ensureIdentifiers();
  const ip = `signup:${String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').slice(0, 121)}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO pos_login_attempts (ip, attempts, reset_at) VALUES ($1, 0, NOW() + INTERVAL \'1 minute\') ON CONFLICT DO NOTHING', [ip]);
    const { rows } = await client.query('SELECT attempts, reset_at FROM pos_login_attempts WHERE ip = $1 FOR UPDATE', [ip]);
    const attempts = new Date(rows[0].reset_at).getTime() > Date.now() ? rows[0].attempts : 0;
    if (attempts >= 3) { await client.query('COMMIT'); return send(res, 429, { error: 'Too many sign-ups. Wait a minute.' }); }
    await client.query('UPDATE pos_login_attempts SET attempts = $2, reset_at = NOW() + INTERVAL \'1 minute\' WHERE ip = $1', [ip, attempts + 1]);
    await client.query("SELECT pg_advisory_xact_lock(hashtext('opos-owner-email'), hashtext($1))", [email]);
    const existing = await client.query('SELECT password_hash FROM pos_credentials WHERE lower(email) = $1', [email]);
    if (existing.rowCount && (legacyUsername || !existing.rows.some(row => checkPassword(password, row.password_hash)))) {
      await client.query('COMMIT');
      return send(res, 409, { error: 'Use the existing store password to create another store with this email' });
    }
    const issued = createVerification(email);
    const account = await client.query('INSERT INTO pos_credentials (username, email, password_hash, email_verification_required) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id', [username, email, hashPassword(password), verificationRequiredNow()]);
    if (!account.rowCount) { await client.query('COMMIT'); return send(res, 409, { error: 'Username or email already exists' }); }
    const shop = { products: [], sales: [], promotions: [] };
    recordActivity(shop, 'signup');
    await client.query('INSERT INTO pos_state (id, payload) VALUES ($1, $2)', [account.rows[0].id, shop]);
    await insertVerification(client, account.rows[0].id, issued);
    await platform.assignIdentifiers(client, account.rows[0].id, ['', 'main']);
    const token = crypto.randomBytes(32).toString('hex');
    await client.query('INSERT INTO pos_sessions (token_hash, expires_at, account_id) VALUES ($1, NOW() + $3 * INTERVAL \'1 second\', $2)', [hash(token), account.rows[0].id, sessionDuration]);
    await client.query('COMMIT');
    res.setHeader('Set-Cookie', signInCookies(req, token, true, account.rows[0].id, false));
    await sendOwnerVerification(req, email, issued.token);
    return send(res, 201, { ok: true, accountId: account.rows[0].id, emailVerified: false });
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

async function verifyOwnerEmail(req, res) {
  const input = await body(req);
  const raw = typeof input?.token === 'string' ? input.token : '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) return send(res, 400, { error: invalidLink });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT account_id, email, expires_at, used_at FROM pos_email_verifications WHERE token_hash = $1 FOR UPDATE', [hashToken(raw)]);
    const row = rows[0];
    const state = assessToken(row && { tokenHash: hashToken(raw), usedAt: row.used_at ? new Date(row.used_at).getTime() : null, expiresAt: new Date(row.expires_at).getTime() });
    if (!row || state !== 'valid') { await client.query('COMMIT'); return send(res, 400, { error: tokenError(state) }); }
    const account = await client.query('SELECT email FROM pos_credentials WHERE id = $1 FOR UPDATE', [row.account_id]);
    if (!account.rowCount || (account.rows[0].email || '').toLowerCase() !== row.email) {
      await client.query('COMMIT');
      return send(res, 400, { error: invalidLink });
    }
    await client.query('UPDATE pos_email_verifications SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL', [hashToken(raw)]);
    await client.query('UPDATE pos_credentials SET email_verified_at = now() WHERE id = $1', [row.account_id]);
    await client.query('COMMIT');
    return send(res, 200, { ok: true });
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

async function resendOwnerEmail(req, res, accountId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT email, email_verified_at FROM pos_credentials WHERE id = $1 FOR UPDATE', [accountId]);
    if (!rows.length) { await client.query('COMMIT'); return send(res, 503, { error: 'Login not configured' }); }
    const email = (rows[0].email || '').toLowerCase();
    if (!email) { await client.query('COMMIT'); return send(res, 400, { error: missingEmail }); }
    if (rows[0].email_verified_at) { await client.query('COMMIT'); return send(res, 200, { ok: true, emailVerified: true }); }
    const recent = await client.query("SELECT created_at FROM pos_email_verifications WHERE account_id = $1 AND created_at > now() - interval '1 hour'", [accountId]);
    const decision = resendDecision(recent.rows.map(row => new Date(row.created_at).getTime()));
    if (!decision.ok) { await client.query('COMMIT'); return send(res, 429, { error: decision.error, retryAfterSeconds: decision.retryAfterSeconds }); }
    if (!mailCanDeliver()) { await client.query('COMMIT'); return send(res, 503, { error: mailNotConfigured }); }
    const issued = createVerification(email);
    const delivery = await sendOwnerVerification(req, email, issued.token);
    if (!delivery.delivered) { await client.query('ROLLBACK'); return send(res, 503, { error: mailNotConfigured }); }
    await insertVerification(client, accountId, issued);
    await client.query('COMMIT');
    return send(res, 200, { ok: true, emailVerified: false });
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

async function billingWebhook(req, res) {
  const raw = await readStripeBody(req);
  const stripe = billingConfig();
  if (!stripe.enabled) return send(res, 503, { error: 'Billing is not configured' });
  const parsed = parseSignedEvent(raw, req.headers['stripe-signature'], stripe.webhookSecret);
  if (!parsed.ok) return send(res, parsed.status, { error: parsed.error });
  if (!process.env.DATABASE_URL) return send(res, 503, { error: 'Database not configured' });
  const result = await applyPostgresBillingEvent(pool, parsed.event);
  return send(res, result.status, result.body);
}

module.exports = async function handler(req, res) {
  try {
    const origin = req.headers.origin;
    if (!['GET', 'HEAD'].includes(req.method) && origin && origin !== `https://${req.headers.host}`) return send(res, 403, { error: 'Invalid origin' });
    let route = String(req.query.path || '').replace(/^\/+/, '');
    if (route === 'billing/webhook' && req.method === 'POST') return await billingWebhook(req, res);
    if (!['GET', 'HEAD'].includes(req.method)) req.body = await body(req);
    if (!process.env.DATABASE_URL) return send(res, 503, { error: 'Database not configured' });
    if (route.startsWith('platform/')) return await ownerRoute(req, res, route.slice('platform/'.length), send, () => body(req), { ...platform, query: req.query }, true);
    if (['login', 'signup', 'settings', 'email/verify', 'email/resend'].includes(route)) await ensureEmailStorage();
    const register = route.startsWith('register/');
    let accountId, registerName, registerId, registerRole, input;
    let branchId = req.headers['x-opos-branch'] || 'main';
    const profile = selectedProfile(req);
    const token = sessionToken(req, profile);
    const readBody = async () => input ??= (await body(req)) ?? {};
    if (register) {
      route = route.slice('register/'.length);
      const action = registerActions[`${req.method} ${route}`];
      if (action) {
        const args = req.method === 'POST' ? await readBody() : {};
        const result = await runRegister(action, req, args);
        return await sendRegisterResult(result, req, res, send, true, action === 'pair');
      }
      const access = await runRegister('access', req, {});
      if (access.status !== 200) return send(res, access.status, access.value);
      ({ accountId, branchId, registerName, registerId, registerRole } = access.value);
      if (!canUseRegisterRoute(req.method, route, req.method === 'PATCH' ? await readBody() : undefined, registerRole)) {
        return send(res, 403, { error: 'This action is unavailable for this device role' });
      }
    } else {
      if (route === 'profiles' && req.method === 'GET') return await shopProfiles(req, res);
      if (route === 'login' && req.method === 'POST') return await login(req, res);
      if (route === 'signup' && req.method === 'POST') return await signup(req, res);
      if (route === 'email/verify' && req.method === 'POST') return await verifyOwnerEmail(req, res);
      const session = token && await pool.query(
        "SELECT account_id, expires_at <= NOW() + $2 * INTERVAL '1 second' AS should_renew, s.payload->'platformSuspended' = 'true' AS suspended FROM pos_sessions JOIN pos_state s ON s.id = account_id WHERE token_hash = $1 AND expires_at > NOW()",
        [hash(token), sessionRenewalWindow]
      );
      if (!session?.rowCount || (profile && profile !== String(session.rows[0].account_id))) {
        return send(res, 401, { error: 'Sign in to continue' });
      }
      accountId = session.rows[0].account_id;
      if (route === 'logout' && req.method === 'POST') {
        const sessions = browserSessions(req);
        const keys = [sessions.get(undefined), sessions.get(String(accountId))].filter(Boolean).map(hash);
        const { rows } = await pool.query(
          'DELETE FROM pos_sessions WHERE account_id = $1 AND token_hash = ANY($2::text[]) RETURNING token_hash',
          [accountId, keys]
        );
        const legacy = sessions.get(undefined);
        const cookies = [sessionCookie('', true, accountId)];
        if (legacy && rows.some(row => row.token_hash === hash(legacy))) cookies.push(sessionCookie('', true));
        res.setHeader('Set-Cookie', cookies);
        return send(res, 200, { ok: true });
      }
      if (session.rows[0].suspended) return send(res, 403, { error: 'Shop access is suspended' });
      if (session.rows[0].should_renew) {
        const renewed = await pool.query(
          "UPDATE pos_sessions SET expires_at = NOW() + $2 * INTERVAL '1 second' WHERE token_hash = $1 AND expires_at > NOW()",
          [hash(token), sessionDuration]
        );
        if (!renewed.rowCount) return send(res, 401, { error: 'Sign in to continue' });
        res.setHeader('Set-Cookie', sessionCookie(token, true, profile));
      }
      if (!register && route === 'email/resend' && req.method === 'POST') return await resendOwnerEmail(req, res, accountId);
      if (route === 'state' && req.headers['x-opos-profile'] === 'default') {
        const cookie = sessionCookie(token, true, accountId);
        res.setHeader('Set-Cookie', session.rows[0].should_renew ? [sessionCookie(token, true), cookie] : cookie);
      }
    }
    if (verificationRequiredNow() && req.method === 'POST' && (route === 'sales' || route === 'registers/approve')) {
      const gate = await pool.query('SELECT email_verified_at, email_verification_required FROM pos_credentials WHERE id = $1', [accountId]);
      if (saleBlockedByVerification({ emailVerifiedAt: gate.rows[0]?.email_verified_at, emailVerificationRequired: gate.rows[0]?.email_verification_required === true })) {
        return send(res, 403, { error: 'Verify your email to continue' });
      }
    }
    if (route === 'usage' && req.method === 'POST') {
      const { event } = await readBody();
      if (!validUsageEvent(event)) return send(res, 400, { error: 'Unknown usage event' });
      const result = await pool.query(
        `UPDATE pos_state SET payload = jsonb_set(payload, '{platformActivity}',
           COALESCE(payload->'platformActivity', '{}'::jsonb) || jsonb_build_object(
             $2::text, jsonb_build_object(
               'count', COALESCE((payload #>> ARRAY['platformActivity', $2::text, 'count'])::bigint, 0) + 1,
               'lastAt', clock_timestamp()
             )
           )
         ) WHERE id = $1 AND payload->'platformSuspended' IS DISTINCT FROM 'true'::jsonb`,
        [accountId, event]
      );
      return result.rowCount ? send(res, 200, { ok: true }) : send(res, 403, { error: 'Shop access is unavailable' });
    }
    if (!register && route === 'platform-offers') {
      if (req.method === 'GET') {
        const { rows } = await pool.query(
          `SELECT payload->'platformOffers' AS offers,
                  ARRAY(SELECT grant_row FROM jsonb_array_elements(COALESCE(payload->'platformGrants', '[]'::jsonb)) AS grant_row
                        WHERE grant_row->>'branchId' IS NULL OR grant_row->>'branchId' = $2) AS grants
           FROM pos_state WHERE id = $1`, [accountId, branchId]
        );
        return send(res, 200, { offers: rows[0]?.offers || [], grants: rows[0]?.grants || [] });
      }
      if (req.method === 'POST') {
        const code = normalizeCode((await readBody()).code);
        if (!code) return send(res, 400, { error: 'Enter a valid OPOS code' });
        const result = await platform.redeem(accountId, code);
        return send(res, result.status, result.value);
      }
    }
    const branchEdit = /^branches\/([^/]+)$/.exec(route);
    if (!register && (route === 'shop' || route === 'branches' || branchEdit || ownerRegisterActions[`${req.method} ${route}`])) {
      if (branchEdit && req.method === 'DELETE') {
        const { password } = await readBody();
        const result = await withRegisters(async (registry, client) => {
          const credentials = await client.query('SELECT password_hash FROM pos_credentials WHERE id = $1 FOR UPDATE', [accountId]);
          if (typeof password !== 'string' || password.length > 1024 || !credentials.rowCount || !checkPassword(password, credentials.rows[0].password_hash)) {
            return { status: 403, value: { error: 'Owner password is incorrect' } };
          }
          const state = await client.query('SELECT payload FROM pos_state WHERE id = $1 FOR UPDATE', [accountId]);
          if (!state.rowCount) return { status: 404, value: { error: 'Shop not found' } };
          const shop = state.rows[0].payload;
          if (shop.platformSuspended === true) return { status: 403, value: { error: 'Shop access is suspended' } };
          const result = archiveBranch(shop, branchEdit[1]);
          if (result.save) {
            disconnectBranchDevices(registry, accountId, branchEdit[1]);
            await client.query('UPDATE pos_state SET payload = $1 WHERE id = $2', [shop, accountId]);
          }
          return result;
        }, true);
        return send(res, result.status, result.value);
      }
      if ((branchEdit && req.method === 'PATCH') || (route === 'branches' && req.method === 'POST')) {
        const args = await readBody();
        const result = await mutateShop(accountId, shop => saveBranchDetails(shop, branchEdit?.[1], args));
        return send(res, result.status, result.value);
      }
      if (route === 'shop' && req.method === 'PUT') {
        const args = await readBody();
        const result = await mutateShop(accountId, shop => renameShop(shop, args.name));
        return send(res, result.status, result.value);
      }
      if (route === 'shop' && req.method === 'GET') {
        const { rows } = await pool.query('SELECT payload FROM pos_state WHERE id = $1', [accountId]);
        if (!rows.length) return send(res, 404, { error: 'Shop not found' });
        const overview = shopOverview(rows[0].payload);
        return send(res, 200, { ...overview, ...await platform.identifiers(accountId, overview.branches) });
      }
      const action = ownerRegisterActions[`${req.method} ${route}`];
      if (!action) return send(res, 405, { error: 'Method not allowed' });
      const args = req.method === 'GET' ? {} : await readBody();
      const write = req.method !== 'GET';
      const result = await withRegisters(async (data, db) => {
        const { rows } = await db.query(`SELECT payload FROM pos_state WHERE id = $1${write ? ' FOR SHARE' : ''}`, [accountId]);
        if (!rows.length) return { status: 404, value: { error: 'Shop not found' } };
        if (rows[0].payload.platformSuspended === true) return { status: 403, value: { error: 'Shop access is suspended' } };
        return registerMutation(data, action, req, args, true, { id: accountId, branches: branchList(rows[0].payload) });
      }, write);
      return send(res, result.status, result.value);
    }
    if (branchId !== 'main' && (route.startsWith('products') || route.startsWith('promotions') || (route === 'stock' && req.method === 'POST'))) {
      return send(res, 403, { error: 'Manage the shared menu, promotions and stock items from the main branch' });
    }
    const mutate = (change) => mutateShop(accountId, shop => {
      const data = branchState(shop, branchId);
      if (!data) return { status: 404, value: { error: 'Branch not found' } };
      const result = change(data, shop);
      if (result.save) {
        saveBranch(shop, branchId, data);
        recordActivity(shop, activityType(route, req.method));
      }
      return result;
    });
    if (!register && route === 'billing/price' && req.method === 'GET') {
      const result = await priceResponse();
      return send(res, result.status, result.body);
    }
    if (!register && route === 'billing' && req.method === 'GET') {
      const { rows } = await pool.query('SELECT payload FROM pos_state WHERE id = $1', [accountId]);
      if (!rows.length) return send(res, 404, { error: 'Shop not found' });
      return send(res, 200, billingView(rows[0].payload.billing));
    }
    if (!register && route === 'billing/checkout' && req.method === 'POST') {
      const { rows } = await pool.query('SELECT c.email, s.payload FROM pos_credentials c JOIN pos_state s ON s.id = c.id WHERE c.id = $1', [accountId]);
      if (!rows.length) return send(res, 404, { error: 'Shop not found' });
      const input = await readBody();
      const result = await checkoutResponse({ billing: rows[0].payload.billing, accountId, email: rows[0].email, origin: requestOrigin(req, true), interval: input?.interval, currency: input?.currency });
      return send(res, result.status, result.body);
    }
    if (!register && route === 'billing/portal' && req.method === 'POST') {
      const { rows } = await pool.query('SELECT payload FROM pos_state WHERE id = $1', [accountId]);
      if (!rows.length) return send(res, 404, { error: 'Shop not found' });
      const result = await portalResponse({ billing: rows[0].payload.billing, origin: requestOrigin(req, true) });
      return send(res, result.status, result.body);
    }
    if (register && (route === 'billing/checkout' || route === 'billing/portal') && req.method === 'POST') {
      return send(res, 403, { error: 'Billing is managed by the shop owner' });
    }
    if (route === 'session' && req.method === 'GET') return send(res, 200, { ok: true });
    if (route === 'settings' && req.method === 'GET') {
      const { rows } = await pool.query('SELECT c.username, c.email, c.email_verified_at, c.promptpay_id, s.payload FROM pos_credentials c JOIN pos_state s ON s.id = c.id WHERE c.id = $1', [accountId]);
      if (!rows.length) return send(res, 503, { error: 'Login not configured' });
      const data = branchState(rows[0].payload, branchId);
      if (!data) return send(res, 404, { error: 'Branch not found' });
      const recipient = branchId === 'main' ? rows[0].promptpay_id : data.promptpayId;
      return send(res, 200, { username: rows[0].username, email: rows[0].email || '', emailVerified: emailIsVerified(rows[0].email, rows[0].email_verified_at), promptpayId: recipient || '', promptpayEnabled: promptpayEnabled(data, recipient), manualPayments: manualPayments(data) });
    }
    if (route === 'settings' && req.method === 'PUT') {
      const input = await readBody();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT username, email, email_verified_at, password_hash, promptpay_id FROM pos_credentials WHERE id = $1 FOR UPDATE', [accountId]);
        if (!rows.length) { await client.query('COMMIT'); return send(res, 503, { error: 'Login not configured' }); }
        const username = typeof input.username === 'string' ? input.username.trim() : rows[0].username;
        const email = input.email === undefined ? rows[0].email : normalizeEmail(input.email);
        if (specialAccountIdentityLocked(rows[0].username, username, email)) {
          await client.query('ROLLBACK');
          return send(res, 400, { error: 'This store uses its assigned sign-in email' });
        }
        if (input.email !== undefined && !email) { await client.query('ROLLBACK'); return send(res, 400, { error: 'Enter a valid email address' }); }
        if (input.email !== undefined && email !== rows[0].email && (typeof input.currentPassword !== 'string' || input.currentPassword.length > 1024 || !checkPassword(input.currentPassword, rows[0].password_hash))) {
          await client.query('ROLLBACK'); return send(res, 403, { error: 'Current password is incorrect' });
        }
        if ((username !== rows[0].username && isReservedUsername(username)) || !/^[A-Za-z0-9._-]{3,50}$/.test(username)) { await client.query('COMMIT'); return send(res, 400, { error: 'Username must be 3–50 letters, numbers, dots, dashes, or underscores' }); }
        if (input.promptpayEnabled !== undefined && typeof input.promptpayEnabled !== 'boolean') { await client.query('COMMIT'); return send(res, 400, { error: 'Choose whether PromptPay is enabled' }); }
        if (input.manualPayments !== undefined && !validManualPayments(input.manualPayments)) { await client.query('COMMIT'); return send(res, 400, { error: 'Enter up to 8 unique payment names of 1–30 characters' }); }
        const state = await client.query('SELECT payload FROM pos_state WHERE id = $1 FOR UPDATE', [accountId]);
        const shop = state.rows[0]?.payload;
        if (shop?.platformSuspended === true) { await client.query('COMMIT'); return send(res, 403, { error: 'Shop access is suspended' }); }
        const data = shop && branchState(shop, branchId);
        if (!data) { await client.query('COMMIT'); return send(res, 404, { error: 'Branch not found' }); }
        const previousRecipient = branchId === 'main' ? rows[0].promptpay_id : data.promptpayId || null;
        const promptpayId = input.promptpayId === undefined ? previousRecipient : input.promptpayId;
        if (promptpayId !== null && promptpayId !== '' && (typeof promptpayId !== 'string' || !/^(0\d{9}|\d{13})$/.test(promptpayId))) { await client.query('COMMIT'); return send(res, 400, { error: 'Enter a 10-digit phone or 13-digit PromptPay ID' }); }
        if (input.promptpayEnabled !== undefined) data.promptpayEnabled = input.promptpayEnabled;
        if (input.manualPayments !== undefined) data.manualPayments = input.manualPayments.map(name => name.trim());
        if (input.promptpayId !== undefined && !promptpayEnabled(data, previousRecipient)) { await client.query('COMMIT'); return send(res, 409, { error: 'Enable PromptPay before setting its ID' }); }
        let passwordHash = rows[0].password_hash;
        if (input.newPassword !== undefined) {
          if (typeof input.currentPassword !== 'string' || !checkPassword(input.currentPassword, passwordHash)) { await client.query('COMMIT'); return send(res, 403, { error: 'Current password is incorrect' }); }
          if (typeof input.newPassword !== 'string' || input.newPassword.length < 12 || input.newPassword.length > 1024) { await client.query('COMMIT'); return send(res, 400, { error: 'New password must be 12–1024 characters' }); }
          passwordHash = hashPassword(input.newPassword);
        }
        const previousEmail = (rows[0].email || '').toLowerCase();
        const emailChanged = Boolean(email && email !== previousEmail);
        if (emailChanged) {
          await client.query("SELECT pg_advisory_xact_lock(hashtext('opos-owner-email'), hashtext($1))", [email]);
          const existing = await client.query('SELECT 1 FROM pos_credentials WHERE lower(email) = $1 AND id <> $2', [email, accountId]);
          if (existing.rowCount) { await client.query('ROLLBACK'); return send(res, 409, { error: 'Email already exists' }); }
        }
        const issued = emailChanged ? createVerification(email) : null;
        if (issued) await insertVerification(client, accountId, issued);
        const updated = await client.query('UPDATE pos_credentials SET username = $1, password_hash = $2, promptpay_id = $3, email = $4, email_verified_at = CASE WHEN $6 THEN NULL ELSE email_verified_at END WHERE id = $5 RETURNING email_verified_at', [username, passwordHash, branchId === 'main' ? promptpayId || null : rows[0].promptpay_id, email, accountId, emailChanged]);
        if (branchId !== 'main' && input.promptpayId !== undefined) data.promptpayId = promptpayId || null;
        if (input.promptpayEnabled !== undefined || input.manualPayments !== undefined || (branchId !== 'main' && input.promptpayId !== undefined)) {
          saveBranch(shop, branchId, data);
          await client.query('UPDATE pos_state SET payload = $1 WHERE id = $2', [shop, accountId]);
        }
        if (input.newPassword !== undefined) await client.query('DELETE FROM pos_sessions WHERE account_id = $1 AND token_hash <> $2', [accountId, hash(token)]);
        await client.query('COMMIT');
        if (issued) await sendOwnerVerification(req, email, issued.token);
        return send(res, 200, { username, email: email || '', emailVerified: emailIsVerified(email, updated.rows[0].email_verified_at), promptpayId: promptpayId || '', promptpayEnabled: promptpayEnabled(data, promptpayId), manualPayments: manualPayments(data) });
      } catch (error) { await client.query('ROLLBACK'); if (error.code === '23505') return send(res, 409, { error: 'Username or email already exists' }); throw error; } finally { client.release(); }
    }
    if (route === 'state' && req.method === 'GET') {
      const { rows } = await pool.query('SELECT s.payload, c.promptpay_id FROM pos_state s JOIN pos_credentials c ON c.id = s.id WHERE s.id = $1', [accountId]);
      const shop = rows[0]?.payload;
      const data = shop && branchState(shop, branchId);
      if (!data) return send(res, 404, { error: 'Branch not found' });
      const recipient = branchId === 'main' ? rows[0].promptpay_id : data.promptpayId;
      const catalog = products(data);
      return send(res, 200, {
        accountId, branchId, branchName: branchList(shop).find(branch => branch.id === branchId).name, registerName, registerId, registerRole,
        ...tableState(data),
        products: register && registerRole !== 'owner' ? catalog.map(({ recipe, addons, ...product }) => ({
          ...product, addons: addons.map(({ name, price }) => ({ name, price })),
        })).filter(product => !product.hidden) : catalog,
        promotions: promotionsWithUsage(data, shopSales(shop)).filter(promotion => !register || registerRole === 'owner' || !promotion.hidden),
        promptpayEnabled: promptpayEnabled(data, recipient),
        promptpayConfigured: promptpayEnabled(data, recipient) && !!recipient,
        manualPayments: manualPayments(data),
        billing: billingView(shop.billing),
        ...((!register || registerRole !== 'cashier') && { stock: stockWithPacks(data), sales: sales(data) }),
        ...((!register || registerRole === 'owner') && { expenses: (data.expenses || []).filter(expense => expense.active !== false) }),
      });
    }
    if (route === 'promptpay' && req.method === 'GET') {
      const amount = Number(req.query.amount);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) return send(res, 400, { error: 'Invalid PromptPay amount' });
      const paymentSettings = (await pool.query('SELECT c.promptpay_id, s.payload FROM pos_credentials c JOIN pos_state s ON s.id = c.id WHERE c.id = $1', [accountId])).rows[0];
      const data = paymentSettings && branchState(paymentSettings.payload, branchId);
      const recipient = (branchId === 'main' ? paymentSettings?.promptpay_id : data?.promptpayId) || '';
      if (!data || !promptpayEnabled(data, recipient)) return send(res, 409, { error: 'Enable PromptPay in Settings first' });
      if (!/^(0\d{9}|\d{13})$/.test(recipient)) return send(res, 503, { error: 'PromptPay recipient not configured' });
      return send(res, 200, { qr: await QRCode.toDataURL(promptpayPayload(recipient, { amount: amount / 100 }), { width: 280, margin: 2 }) });
    }
    const stockItemRoute = /^stock\/(\d+)$/.exec(route);
    if (req.method === 'DELETE' && stockItemRoute) {
      if (branchId !== 'main') return send(res, 403, { error: 'Remove stock items from the main branch' });
      const result = await mutate(data => removeStockItem(data, Number(stockItemRoute[1])));
      return send(res, result.status, result.value);
    }
    if ((req.method === 'POST' && (route === 'stock' || /^stock\/\d+\/restock$/.test(route))) || (req.method === 'PATCH' && /^stock\/\d+$/.test(route))) {
      const input = await readBody();
      const result = await mutate(data => stockMutation(data, route, input, branchId !== 'main' || registerRole === 'manager'));
      return send(res, result.status, result.value);
    }
    if (((route === 'restaurant' || route === 'tables/grid') && req.method === 'PUT') || ((route === 'tables' || /^tables\/\d+$/.test(route)) && ['POST', 'PATCH', 'DELETE'].includes(req.method))) {
      const input = await readBody();
      const result = await mutate(data => tableMutation(data, route, req.method, input));
      return send(res, result.status, result.value);
    }
    if ((route === 'expenses' && req.method === 'POST') || (/^expenses\/\d+$/.test(route) && ['PUT', 'DELETE'].includes(req.method))) {
      const input = await readBody();
      const result = await mutate(data => expenseMutation(data, route, req.method, input));
      return send(res, result.status, result.value);
    }
    if (route === 'promotions' && req.method === 'POST') {
      const input = await readBody();
      if (!validPromotion(input)) return send(res, 400, { error: 'Enter a valid promotion name and value' });
      const result = await mutate(data => {
        if (!promotionProductsAvailable(input, data.products)) return { status: 400, value: { error: 'Selected category or add-on unavailable' } };
        data.promotions ||= [];
        const id = Math.max(0, ...data.promotions.map(p => p.id)) + 1;
        data.promotions.push({ id, ...promotionFields(input), active: true, hidden: false });
        return { status: 201, value: { id }, save: true };
      });
      return send(res, result.status, result.value);
    }
    const promotionMatch = /^promotions\/(\d+)$/.exec(route);
    if (promotionMatch && req.method === 'PUT') {
      const input = await readBody();
      if (!validPromotion(input)) return send(res, 400, { error: 'Enter a valid promotion' });
      const result = await mutate(data => {
        const promotion = (data.promotions || []).find(p => p.id === Number(promotionMatch[1]) && p.active !== false);
        if (!promotion) return { status: 404, value: { error: 'Promotion not found' } };
        if (!promotionProductsAvailable(input, data.products)) return { status: 400, value: { error: 'Selected category or add-on unavailable' } };
        Object.assign(promotion, promotionFields(input));
        delete promotion.type;
        delete promotion.value;
        return { status: 200, value: { ok: true }, save: true };
      });
      return send(res, result.status, result.value);
    }
    if (promotionMatch && req.method === 'PATCH') {
      const input = await readBody();
      if (typeof input.hidden !== 'boolean') return send(res, 400, { error: 'Invalid visibility' });
      const result = await mutate(data => {
        const promotion = (data.promotions || []).find(p => p.id === Number(promotionMatch[1]) && p.active !== false);
        if (!promotion) return { status: 404, value: { error: 'Promotion not found' } };
        promotion.hidden = input.hidden;
        return { status: 200, value: { ok: true }, save: true };
      });
      return send(res, result.status, result.value);
    }
    if (promotionMatch && req.method === 'DELETE') {
      const result = await mutate(data => {
        const promotion = (data.promotions || []).find(p => p.id === Number(promotionMatch[1]) && p.active !== false);
        if (!promotion) return { status: 404, value: { error: 'Promotion not found' } };
        promotion.active = false;
        return { status: 200, value: { ok: true }, save: true };
      });
      return send(res, result.status, result.value);
    }
    if (route === 'products/import' && req.method === 'POST') {
      const { parseMenuCsv, importMenuItems } = await import('../menu-import.mjs');
      const payload = await readBody();
      let items;
      try { items = parseMenuCsv(payload?.csv); } catch (error) { return send(res, 400, { error: error.message }); }
      const result = await mutate(data => {
        const value = importMenuItems(data, items);
        return { status: 200, value, save: value.added > 0 };
      });
      return send(res, result.status, result.value);
    }
    if (route === 'products' && req.method === 'POST') {
      const p = await readBody();
      if (!validProduct(p)) return send(res, 400, { error: 'Enter a valid product and add-ons' });
      const result = await mutate(data => {
        if (!addonsLinkedToAddonStock(data, p)) return { status: 400, value: { error: addonLinkError } };
        if (!validProductRecipes(data, p)) return { status: 400, value: { error: 'Use valid recipe quantities; add-on stock must be in the Add-on category' } };
        if (duplicateProductName(data.products, p.name)) return { status: 409, value: { error: 'A product with this name already exists' } };
        const id = Math.max(0, ...data.products.map(p => p.id)) + 1;
        data.products.push({ id, name: p.name.trim(), price: p.price, priority: p.priority || 'medium', recipe: p.recipe || [], addons: p.addons.map(a => ({ name: a.name.trim(), price: a.price, recipe: a.recipe || [] })), category: p.category?.trim() || '', image: typeof p.image === 'string' ? p.image : '', active: true, hidden: false });
        return { status: 201, value: { id }, save: true };
      });
      return send(res, result.status, result.value);
    }
    const match = /^products\/(\d+)$/.exec(route);
    if (match && req.method === 'PUT') {
      const p = await readBody();
      if (!validProduct(p)) return send(res, 400, { error: 'Enter a valid product and add-ons' });
      const result = await mutate(data => {
        const current = data.products.find(p => p.id === Number(match[1]) && p.active);
        if (!current) return { status: 404, value: { error: 'Product not found' } };
        if (!addonsLinkedToAddonStock(data, p, current)) return { status: 400, value: { error: addonLinkError } };
        if (!validProductRecipes(data, p, current)) return { status: 400, value: { error: 'Use valid recipe quantities; add-on stock must be in the Add-on category' } };
        if (duplicateProductName(data.products, p.name, current.id)) return { status: 409, value: { error: 'A product with this name already exists' } };
        if (changesOrderProduct(current, p) && productInOpenOrder(data, current.id)) return { status: 409, value: { error: 'Finish open table orders before changing this product' } };
        Object.assign(current, { name: p.name.trim(), price: p.price, addons: p.addons.map(a => ({ name: a.name.trim(), price: a.price, recipe: a.recipe ?? current.addons?.find(addon => addon.name.toLowerCase() === a.name.trim().toLowerCase())?.recipe ?? [] })), ...(p.category !== undefined ? { category: p.category.trim() } : {}), ...(p.priority !== undefined ? { priority: p.priority } : {}), ...(p.image !== undefined ? { image: p.image } : {}), ...(p.recipe !== undefined ? { recipe: p.recipe } : {}) });
        return { status: 200, value: { ok: true }, save: true };
      });
      return send(res, result.status, result.value);
    }
    if (match && req.method === 'DELETE') {
      const result = await mutate(data => {
        const current = data.products.find(p => p.id === Number(match[1]) && p.active);
        if (!current) return { status: 404, value: { error: 'Product not found' } };
        if (productInOpenOrder(data, current.id)) return { status: 409, value: { error: 'Finish open table orders before changing this product' } };
        current.active = false;
        return { status: 200, value: { ok: true }, save: true };
      });
      return send(res, result.status, result.value);
    }
    if (match && req.method === 'PATCH') {
      const input = await readBody();
      if (typeof input.hidden !== 'boolean') return send(res, 400, { error: 'Invalid visibility' });
      const result = await mutate(data => {
        const current = data.products.find(p => p.id === Number(match[1]) && p.active);
        if (!current) return { status: 404, value: { error: 'Product not found' } };
        if (productInOpenOrder(data, current.id)) return { status: 409, value: { error: 'Finish open table orders before changing this product' } };
        current.hidden = input.hidden;
        return { status: 200, value: { ok: true }, save: true };
      });
      return send(res, result.status, result.value);
    }
    const saleEdit = /^sales\/(\d+)$/.exec(route);
    if (saleEdit && req.method === 'PATCH') {
      const input = await readBody();
      const result = await mutate(data => editSale(data, Number(saleEdit[1]), input));
      return send(res, result.status, result.value);
    }
    if (route === 'sales' && req.method === 'POST') {
      const order = await readBody();
      if (!validSale(order)) return send(res, 400, { error: 'Invalid sale' });
      const promptpayId = order.payment === 'cash' ? null : (await pool.query('SELECT promptpay_id FROM pos_credentials WHERE id = $1', [accountId])).rows[0]?.promptpay_id;
      const result = await mutate((data, shop) => {
        if (saleBlocked(shop.billing)) return { status: 402, value: { error: 'Some parts of OPOS are paused until you subscribe again.' } };
        return recordSale(data, order, branchId === 'main' ? promptpayId : data.promptpayId, shopSales(shop));
      });
      return send(res, result.status, result.value);
    }
    return send(res, 404, { error: 'Not found' });
  } catch (error) {
    const clientError = clientBodyError(error);
    if (clientError) return send(res, clientError.status, { error: clientError.error });
    if (error?.statusCode === 413 || error?.message === 'Request too large') return send(res, 413, { error: 'Request too large' });
    console.error('POS API error:', error.message);
    return send(res, 500, { error: 'Server error' });
  }
};
