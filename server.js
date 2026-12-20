const { ownerRoute, normalizeCode, redeemCode, activityType, recordActivity, validUsageEvent, accountPageSize, publicAccount, platformShopDetails, shopPublicIdentifiers } = require('./platform');
const { shopSales, shopOverview, renameShop, branchList, branchState, saveBranch, saveBranchDetails, archiveBranch, pairedRegisterAccount, registerOwnerAccount, registerMutation, sendRegisterResult, registerActions, ownerRegisterActions, canUseRegisterRoute } = require('./registers');
const { expenseMutation } = require('./expenses');
const { normalizeEmail, sessionCookie, sessionToken, selectedProfile, browserSessions, signInCookies, sessionDuration, sessionRenewalWindow } = require('./session-cookie');
const { specialAccountEmail, isReservedUsername, specialAccountIdentityLocked } = require('./special-account');
const { assessToken, createVerification, hashToken, invalidLink, mailNotConfigured, missingEmail, resendDecision, saleBlockedByVerification, tokenError, verificationRequiredNow } = require('./email-verification');
const { deliverVerification, mailCanDeliver } = require('./mail');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { loadLocalEnv } = require('./local-env');
if (require.main === module || process.env.POS_PREVIEW === '1') loadLocalEnv();
const crypto = require('node:crypto');
const promptpayPayload = require('promptpay-qr');
const QRCode = require('qrcode');
const { promotionsWithUsage, promotionFields, validPromotion, promotionProductsAvailable } = require('./promotion');
const { tableState, tableMutation, productInOpenOrder, changesOrderProduct } = require('./tables');
const { manualPayments, promptpayEnabled, validManualPayments } = require('./payment-methods');
const { validSale, recordSale, editSale } = require('./sales');
const { stockMutation, removeStockItem, validProductRecipes, addonsLinkedToAddonStock, addonLinkError, stockWithPacks } = require('./stock');
const { billingView, saleBlocked, parseSignedEvent, readRawBody: readStripeBody, applyBillingEvent, fileBillingStore, requestOrigin, checkoutResponse, portalResponse, priceResponse, billingConfig, warnBillingConfig } = require('./billing');
if (require.main === module || process.env.POS_PREVIEW === '1') warnBillingConfig();
const { parseJsonBody, readRawBody, clientBodyError } = require('./request-body');
const { duplicateProductName } = require('./product-names');

const dataDir = process.env.POS_DATA_DIR || __dirname;
const passwordFile = path.join(dataDir, 'password.hash');
const credentialsFile = path.join(dataDir, 'credentials.json');
function writeFile(file, contents) {
  const temporary = `${file}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try { fs.writeFileSync(fd, contents); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  try { fs.renameSync(temporary, file); } catch (error) { fs.rmSync(temporary, { force: true }); throw error; }
}
if (require.main === module && process.argv.includes('--set-password')) {
  const password = fs.readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  if (password.length < 12) { console.error('Use a password of at least 12 characters.'); process.exit(1); }
  const salt = crypto.randomBytes(16).toString('hex');
  writeFile(credentialsFile, JSON.stringify({ username: 'admin', passwordHash: `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}` }) + '\n');
  console.log('Password saved.');
  process.exit(0);
}
if (!fs.existsSync(credentialsFile) && fs.existsSync(passwordFile)) writeFile(credentialsFile, JSON.stringify({ username: 'admin', passwordHash: fs.readFileSync(passwordFile, 'utf8').trim() }) + '\n');
if (!fs.existsSync(credentialsFile)) { console.error('No credentials file. Run start.command to create one.'); process.exit(1); }
const accountDirectories = new Map([[1, dataDir]]);
if (process.env.POS_PREVIEW === '1') accountDirectories.set(2, path.join(dataDir, 'demo-shop'));
const accountsDir = path.join(dataDir, 'accounts');
if (fs.existsSync(accountsDir)) {
  for (const name of fs.readdirSync(accountsDir)) {
    if (/^[1-9][0-9]*$/.test(name) && fs.existsSync(path.join(accountsDir, name, 'credentials.json'))) {
      accountDirectories.set(Number(name), path.join(accountsDir, name));
    }
  }
}
const accountFile = (id, name) => path.join(accountDirectories.get(id), name);
function credentials(id) {
  const account = JSON.parse(fs.readFileSync(accountFile(id, 'credentials.json'), 'utf8'));
  const assignedEmail = specialAccountEmail();
  if (assignedEmail && isReservedUsername(account.username)) account.email = assignedEmail;
  return account;
}
function promptpayId(id) {
  const file = accountFile(id, 'promptpay-id.txt');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '';
}
function checkPassword(password, stored) {
  const [salt, passwordHash] = stored.split(':');
  if (!/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(passwordHash || '')) throw new Error('Invalid credentials file');
  return crypto.timingSafeEqual(Buffer.from(passwordHash, 'hex'), crypto.scryptSync(password, salt, 64));
}
function hashPassword(password) { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`; }
const loginTimingHash = hashPassword(crypto.randomBytes(32).toString('hex'));
function passwordMatches(password, stored) {
  try { return checkPassword(password, stored); }
  catch { return false; }
}
function emailVerified(account) { return Boolean(account.email && account.emailVerifiedAt); }
async function sendOwnerVerification(req, email, rawToken) {
  try { return await deliverVerification(req, email, rawToken); }
  catch { console.warn('OPOS verification email was not sent.'); return { delivered: false }; }
}
function verifyOwnerEmail(input) {
  const raw = typeof input?.token === 'string' ? input.token : '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) return { status: 400, value: { error: invalidLink } };
  const digest = hashToken(raw);
  const found = [...accountDirectories.keys()].find(id => credentials(id).emailVerification?.tokenHash === digest);
  if (!found) return { status: 400, value: { error: invalidLink } };
  const saved = credentials(found);
  const state = assessToken(saved.emailVerification);
  if (state !== 'valid' || (saved.email || '').toLowerCase() !== saved.emailVerification.email) return { status: 400, value: { error: tokenError(state) } };
  saved.emailVerifiedAt = Date.now();
  saved.emailVerification.usedAt = saved.emailVerifiedAt;
  saveCredentials(found, saved);
  return { status: 200, value: { ok: true } };
}
async function resendOwnerEmail(req, accountId) {
  const saved = credentials(accountId);
  const email = saved.email?.toLowerCase() || '';
  if (!email) return { status: 400, value: { error: missingEmail } };
  if (saved.emailVerifiedAt) return { status: 200, value: { ok: true, emailVerified: true } };
  const decision = resendDecision(saved.emailVerificationSends);
  if (!decision.ok) return { status: 429, value: { error: decision.error, retryAfterSeconds: decision.retryAfterSeconds } };
  if (!mailCanDeliver()) return { status: 503, value: { error: mailNotConfigured } };
  const issued = createVerification(email);
  const delivery = await sendOwnerVerification(req, email, issued.token);
  if (!delivery.delivered) return { status: 503, value: { error: mailNotConfigured } };
  const current = credentials(accountId);
  if ((current.email || '').toLowerCase() !== email || current.emailVerifiedAt) return { status: 200, value: { ok: true, emailVerified: emailVerified(current) } };
  current.emailVerification = issued.record;
  current.emailVerificationSends = [...decision.recent, issued.record.sentAt];
  saveCredentials(accountId, current);
  return { status: 200, value: { ok: true, emailVerified: false } };
}
const shops = new Map();
for (const id of accountDirectories.keys()) {
  checkPassword('', credentials(id).passwordHash);
  const file = accountFile(id, 'pos-data.json');
  const shop = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { products: [], sales: [] };
  if (!Array.isArray(shop.products) || !Array.isArray(shop.sales)) throw new Error('Invalid data file');
  shops.set(id, shop);
}
const assignedPublicIds = new Set([...shops.values()].flatMap(shop => Object.values(shop.publicIdentifiers || {})));
function allocatePublicId() {
  let id;
  do { id = crypto.randomBytes(6).toString('hex').toUpperCase(); } while (assignedPublicIds.has(id));
  assignedPublicIds.add(id);
  return id;
}
function identifiers(id, branchIds) {
  const shop = shops.get(id);
  const scopes = ['', ...branchIds];
  const ids = { ...shop.publicIdentifiers };
  const missing = scopes.filter(scope => !Object.hasOwn(ids, scope) || /^[SB]-[A-F0-9]{10}$/.test(ids[scope]));
  if (missing.length) {
    for (const scope of missing) ids[scope] = allocatePublicId();
    saveShop(id, { ...shop, publicIdentifiers: ids });
  }
  return shopPublicIdentifiers(Object.fromEntries(scopes.map(scope => [scope, ids[scope]])));
}
function saveShop(id, next) {
  writeFile(accountFile(id, 'pos-data.json'), JSON.stringify(next, null, 2) + '\n');
  shops.set(id, next);
}
const platformCodesFile = path.join(dataDir, 'opos-platform-codes.json');
const readCodes = () => fs.existsSync(platformCodesFile) ? JSON.parse(fs.readFileSync(platformCodesFile, 'utf8')) : [];
const saveCodes = codes => writeFile(platformCodesFile, JSON.stringify(codes));
const suspended = id => shops.get(id)?.platformSuspended === true;
const platform = {
  accounts(term, page) {
    const search = term.toLowerCase();
    const accounts = [...shops].sort(([a], [b]) => b - a).map(([id]) => {
      identifiers(id, []);
      return publicAccount(id, credentials(id), shops.get(id));
    })
      .filter(account => account.storePublicId.toLowerCase() === search || [account.name, account.username, account.email, String(account.id)].some(value => value.toLowerCase().includes(search)));
    return { accounts: accounts.slice(page * accountPageSize, (page + 1) * accountPageSize), hasNext: accounts.length > (page + 1) * accountPageSize, billingEnabled: billingConfig().enabled };
  },
  shop(id) {
    const shop = shops.get(id);
    if (!shop) return;
    const details = platformShopDetails(shop);
    return { ...details, ...identifiers(id, details.branches.map(branch => branch.id)) };
  },
  editShop(id, change) {
    const current = shops.get(id);
    if (!current) return { status: 404, value: { error: 'Account not found' } };
    const shop = structuredClone(current);
    const result = change(shop);
    if (result.save) saveShop(id, shop);
    return result;
  },
  suspend(id, value) {
    if (!shops.has(id)) return false;
    saveShop(id, { ...shops.get(id), platformSuspended: value });
    return true;
  },
  codes() {
    const counts = new Map();
    for (const shop of shops.values()) {
      for (const { code } of shop.platformOffers || []) counts.set(code, (counts.get(code) || 0) + 1);
    }
    return readCodes().sort((a, b) => a.code.localeCompare(b.code)).map(offer => ({ ...offer, redemptions: counts.get(offer.code) || 0 }));
  },
  createCode(offer) {
    const codes = readCodes();
    if (codes.some(({ code }) => offer.code === code)) return false;
    saveCodes([...codes, offer]);
    return true;
  },
  setCodeActive(code, active) {
    const codes = readCodes();
    const match = codes.find(offer => offer.code === code);
    if (!match) return false;
    match.active = active;
    saveCodes(codes);
    return true;
  },
};
const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');
const saveCredentials = (id, saved) => writeFile(accountFile(id, 'credentials.json'), JSON.stringify(saved) + '\n');
const registerFile = path.join(dataDir, 'opos-registers.json');
function updateRegisters(action, req, input, secure, owner) {
  const registry = fs.existsSync(registerFile) ? JSON.parse(fs.readFileSync(registerFile, 'utf8')) : {};
  for (const [key, device] of Object.entries(registry.devices || {})) {
    if (device.accountId && device.branchId !== 'main' && !shops.get(device.accountId)?.branches?.some(branch => branch.id === device.branchId && !branch.archived)) {
      delete registry.devices[key];
    }
  }
  if (suspended(owner?.id ?? pairedRegisterAccount(registry, req))) return { status: 403, value: { error: 'Shop access is suspended' } };
  if (action === 'unlock' || action === 'access') {
    const id = registerOwnerAccount(registry, req);
    if (id && accountDirectories.has(id)) {
      const account = credentials(id);
      const sessions = browserSessions(req);
      const tokens = [sessions.get(String(id)), sessions.get(undefined)].filter(Boolean);
      if (tokens.some(value => account.sessions?.[tokenHash(value)] > Date.now())) owner = { id };
    }
  }
  const result = registerMutation(registry, action, req, input, secure, owner);
  if (result.device) {
    const shop = shops.get(result.device.accountId);
    if (shop) {
      result.value.storeName = shop.shopName || '';
      result.value.branchName = branchList(shop).find(branch => branch.id === result.device.branchId)?.name;
    }
  }
  if (result.save) writeFile(registerFile, JSON.stringify(registry));
  return result;
}
const attempts = new Map();
const distDir = path.join(__dirname, 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const send = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
const products = data => data.products.filter(p => p.active).map(({ id, name, price, image, addons, hidden, category, priority, recipe }) => ({ id, name, price, category: category || '', priority: priority || 'medium', recipe: recipe || [], image: image || '', addons: addons || [], hidden: !!hidden })).sort((a, b) => a.name.localeCompare(b.name));
// shortcut: send full history for one register; paginate if sales volume makes state slow.
const sales = data => data.sales.slice().reverse().map(({ requestId, ...sale }) => sale);
const validAddons = addons => Array.isArray(addons) && addons.length <= 20 && addons.every(a => a && typeof a.name === 'string' && a.name.trim().length > 0 && a.name.trim().length <= 80 && Number.isSafeInteger(a.price) && a.price >= 0 && a.price <= 100000000);
const validProduct = p => p && typeof p.name === 'string' && p.name.trim().length > 0 && p.name.trim().length <= 120 && Number.isSafeInteger(p.price) && p.price >= 0 && p.price <= 100000000 && validAddons(p.addons) && (p.category === undefined || (typeof p.category === 'string' && p.category.trim().length <= 60)) && (p.priority === undefined || ['high', 'medium', 'low'].includes(p.priority)) && (p.image === undefined || (typeof p.image === 'string' && p.image.length <= 2000000));
const sameOrigin = req => !req.headers.origin || req.headers.origin === `http://${req.headers.host}` || req.headers.origin === `https://${req.headers.host}`;
async function body(req) {
  if (Object.hasOwn(req, 'oposJsonBody')) return req.oposJsonBody;
  const value = parseJsonBody(await readRawBody(req));
  req.oposJsonBody = value;
  return value;
}
async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (!['GET', 'HEAD'].includes(req.method) && !sameOrigin(req)) return send(res, 403, { error: 'Invalid origin' });
  const secure = !!req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  if (url.pathname === '/api/billing/webhook' && req.method === 'POST') {
    try {
      const raw = await readStripeBody(req);
      const stripe = billingConfig();
      if (!stripe.enabled) return send(res, 503, { error: 'Billing is not configured' });
      const parsed = parseSignedEvent(raw, req.headers['stripe-signature'], stripe.webhookSecret);
      if (!parsed.ok) return send(res, parsed.status, { error: parsed.error });
      const result = await applyBillingEvent(parsed.event, fileBillingStore(shops, saveShop));
      return send(res, result.status, result.body);
    } catch (error) {
      return send(res, error.statusCode === 413 ? 413 : 500, { error: error.statusCode === 413 ? 'Request too large' : 'Server error' });
    }
  }
  if (url.pathname.startsWith('/api/platform/')) {
    const query = Object.fromEntries(url.searchParams);
    const preview = process.env.POS_PREVIEW === '1' && req.socket.localAddress === '127.0.0.1'
      && req.socket.remoteAddress === '127.0.0.1' && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')
      && !Object.keys(req.headers).some(name => name === 'forwarded' || name.startsWith('x-forwarded-'));
    return await ownerRoute(req, res, url.pathname.slice('/api/platform/'.length), send, () => body(req), { ...platform, query }, !!req.socket.encrypted, preview);
  }
  if (url.pathname === '/api/login' && req.method === 'POST') {
    const key = req.socket.remoteAddress;
    const recent = (attempts.get(key) || []).filter(t => Date.now() - t < 60000);
    if (recent.length >= 5) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
    const input = await body(req);
    const email = normalizeEmail(input.email ?? input.username);
    const legacy = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' && input.password.length <= 1024 ? input.password : '';
    const candidates = [...accountDirectories.keys()].map(id => [id, credentials(id)]).filter(([, account]) =>
      email ? account.email?.toLowerCase() === email : !account.email && account.username.toLowerCase() === legacy);
    const checked = candidates.length ? candidates : [[null, { passwordHash: loginTimingHash }]];
    const verified = checked.filter(([id, account]) => id !== null && passwordMatches(password, account.passwordHash));
    const matches = verified.filter(([id]) => !suspended(id));
    if (verified.length && !matches.length) return send(res, 403, { error: 'Shop access is suspended' });
    if (!matches.length) { recent.push(Date.now()); attempts.set(key, recent); return send(res, 401, { error: 'Wrong email or password' }); }
    attempts.delete(key);
    const cookies = [];
    for (const [id, saved] of matches) {
      const token = crypto.randomBytes(32).toString('hex');
      const sessions = Object.fromEntries(Object.entries(saved.sessions || {}).filter(([, expires]) => expires > Date.now()));
      sessions[tokenHash(token)] = Date.now() + sessionDuration * 1000;
      saveCredentials(id, { ...saved, sessions });
      const shop = structuredClone(shops.get(id));
      recordActivity(shop, 'signin');
      saveShop(id, shop);
      if (matches.length === 1) {
        res.setHeader('Set-Cookie', signInCookies(req, token, secure, id, input.addProfile === true));
      } else {
        if (!cookies.length && input.addProfile !== true) cookies.push(sessionCookie(token, secure));
        cookies.push(sessionCookie(token, secure, id));
      }
    }
    const accountId = matches[0][0];
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    return send(res, 200, { ok: true, accountId });
  }
  if (url.pathname === '/api/signup' && req.method === 'POST') {
    const input = await body(req);
    if (input.acceptedTerms !== true) return send(res, 400, { error: 'Accept the OPOS terms of use to sign up' });
    const legacyUsername = typeof input.username === 'string' ? input.username.trim() : '';
    const username = legacyUsername || crypto.randomUUID();
    const email = normalizeEmail(input.email);
    if (!email) return send(res, 400, { error: 'Enter a valid email address' });
    if (isReservedUsername(username) || !/^[A-Za-z0-9._-]{3,50}$/.test(username)) return send(res, 400, { error: 'Username must be 3–50 letters, numbers, dots, dashes, or underscores' });
    if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 1024) return send(res, 400, { error: 'Password must be 12–1024 characters' });
    const key = `signup:${req.socket.remoteAddress}`;
    const recent = (attempts.get(key) || []).filter(t => Date.now() - t < 60000);
    if (recent.length >= 3) return send(res, 429, { error: 'Too many sign-ups. Wait a minute.' });
    attempts.set(key, [...recent, Date.now()]);
    const existing = [...accountDirectories.keys()].map(credentials);
    if (existing.some(account => account.username.toLowerCase() === username.toLowerCase())) return send(res, 409, { error: 'Username already exists' });
    const emailMatches = existing.filter(account => account.email?.toLowerCase() === email);
    if (emailMatches.length && (legacyUsername || !emailMatches.some(account => checkPassword(input.password, account.passwordHash)))) {
      return send(res, 409, { error: 'Use the existing store password to create another store with this email' });
    }
    const accountId = Math.max(...accountDirectories.keys()) + 1;
    const token = crypto.randomBytes(32).toString('hex');
    const issued = createVerification(email);
    const shop = { products: [], sales: [], promotions: [], publicIdentifiers: { '': allocatePublicId(), main: allocatePublicId() } };
    recordActivity(shop, 'signup');
    fs.mkdirSync(accountsDir, { recursive: true, mode: 0o700 });
    const temporary = fs.mkdtempSync(path.join(accountsDir, '.signup-'));
    const directory = path.join(accountsDir, String(accountId));
    try {
      writeFile(path.join(temporary, 'credentials.json'), JSON.stringify({
        username, email, passwordHash: hashPassword(input.password),
        emailVerifiedAt: null,
        emailVerificationRequired: verificationRequiredNow(),
        emailVerification: issued.record,
        emailVerificationSends: [issued.record.sentAt],
        sessions: { [tokenHash(token)]: Date.now() + sessionDuration * 1000 },
      }));
      writeFile(path.join(temporary, 'pos-data.json'), JSON.stringify(shop));
      fs.renameSync(temporary, directory);
    } catch (error) {
      fs.rmSync(temporary, { recursive: true, force: true });
      throw error;
    }
    accountDirectories.set(accountId, directory);
    shops.set(accountId, shop);
    res.setHeader('Set-Cookie', signInCookies(req, token, secure, accountId, false));
    await sendOwnerVerification(req, email, issued.token);
    return send(res, 201, { ok: true, accountId, emailVerified: false });
  }
  if (url.pathname === '/api/email/verify' && req.method === 'POST') {
    const result = verifyOwnerEmail(await body(req));
    return send(res, result.status, result.value);
  }
  if (url.pathname === '/api/profiles' && req.method === 'GET') {
    const sessions = browserSessions(req);
    const now = Date.now();
    const profiles = [...shops].flatMap(([id, shop]) => {
      if (suspended(id)) return [];
      const account = credentials(id);
      const token = sessions.get(String(id));
      const legacy = sessions.get(undefined);
      if (token && account.sessions?.[tokenHash(token)] > now) return [{ id, username: account.username, name: shop.shopName || '', branches: branchList(shop).map(({ id, name }) => ({ id, name })) }];
      if (legacy && account.sessions?.[tokenHash(legacy)] > now) {
        res.setHeader('Set-Cookie', sessionCookie(legacy, secure, id));
        return [{ id, username: account.username, name: shop.shopName || '', branches: branchList(shop).map(({ id, name }) => ({ id, name })) }];
      }
      return [];
    });
    return send(res, 200, { profiles });
  }
  if (url.pathname.startsWith('/api/')) {
    if (!['GET', 'HEAD'].includes(req.method)) await body(req);
    const register = url.pathname.startsWith('/api/register/');
    let branchId = req.headers['x-opos-branch'] || 'main';
    let registerName, registerId, registerRole, accountId;
    let requestBody;
    const readBody = () => body(req);
    if (register) {
      const route = url.pathname.slice('/api/register/'.length);
      const action = registerActions[`${req.method} ${route}`];
      if (action) {
        const args = req.method === 'POST' ? (await readBody()) ?? {} : {};
        const result = updateRegisters(action, req, args, secure);
        return await sendRegisterResult(result, req, res, send, secure, action === 'pair');
      }
      const access = updateRegisters('access', req, {}, secure);
      if (access.status !== 200) return send(res, access.status, access.value);
      ({ accountId, branchId, registerName, registerId, registerRole } = access.value);
      if (req.method === 'PATCH') requestBody = (await readBody()) ?? {};
      if (!canUseRegisterRoute(req.method, route, requestBody, registerRole)) {
        return send(res, 403, { error: 'This action is unavailable for this device role' });
      }
      url.pathname = `/api/${route}`;
    }
    const profile = selectedProfile(req);
    const token = sessionToken(req, profile);
    const sessionId = token && tokenHash(token);
    if (!register) {
      const now = Date.now();
      const candidates = profile === undefined ? [...accountDirectories.keys()] : [Number(profile)].filter(id => accountDirectories.has(id));
      const match = sessionId && candidates.map(id => [id, credentials(id)]).find(([, account]) => account.sessions?.[sessionId] > now);
      if (!match) return send(res, 401, { error: 'Sign in to continue' });
      let account;
      [accountId, account] = match;
      if (url.pathname === '/api/logout' && req.method === 'POST') {
        const sessions = browserSessions(req);
        const legacy = sessions.get(undefined);
        const cookies = [sessionCookie('', secure, accountId)];
        if (legacy && account.sessions[tokenHash(legacy)]) {
          delete account.sessions[tokenHash(legacy)];
          cookies.push(sessionCookie('', secure));
        }
        const current = sessions.get(String(accountId));
        if (current) delete account.sessions[tokenHash(current)];
        saveCredentials(accountId, account);
        res.setHeader('Set-Cookie', cookies);
        return send(res, 200, { ok: true });
      }
      if (suspended(accountId)) return send(res, 403, { error: 'Shop access is suspended' });
      const cookies = [];
      if (account.sessions[sessionId] - now <= sessionRenewalWindow * 1000) {
        account.sessions[sessionId] = now + sessionDuration * 1000;
        saveCredentials(accountId, account);
        cookies.push(sessionCookie(token, secure, profile));
      }
      if (url.pathname === '/api/state' && req.headers['x-opos-profile'] === 'default') cookies.push(sessionCookie(token, secure, accountId));
      if (cookies.length) res.setHeader('Set-Cookie', cookies.length === 1 ? cookies[0] : cookies);
    }
    if (!['GET', 'HEAD'].includes(req.method)) requestBody ??= (await readBody()) ?? {};
    const shop = shops.get(accountId);
    if (!shop) return send(res, 404, { error: 'Shop not found' });
    if (shop.platformSuspended === true) return send(res, 403, { error: 'Shop access is suspended' });
    const route = url.pathname.slice('/api/'.length);
    if (!register && route === 'email/resend' && req.method === 'POST') {
      const result = await resendOwnerEmail(req, accountId);
      return send(res, result.status, result.value);
    }
    if (saleBlockedByVerification(credentials(accountId)) && req.method === 'POST' && (route === 'sales' || route === 'registers/approve')) {
      return send(res, 403, { error: 'Verify your email to continue' });
    }
    if (route === 'usage' && req.method === 'POST') {
      const { event } = requestBody;
      if (!validUsageEvent(event)) return send(res, 400, { error: 'Unknown usage event' });
      const next = { ...shop, platformActivity: { ...shop.platformActivity } };
      recordActivity(next, event);
      saveShop(accountId, next);
      return send(res, 200, { ok: true });
    }
    if (!register && route === 'platform-offers') {
      if (req.method === 'GET') return send(res, 200, {
        offers: shop.platformOffers || [],
        grants: (shop.platformGrants || []).filter(offer => offer.branchId === null || offer.branchId === branchId),
      });
      if (req.method === 'POST') {
        const code = normalizeCode(requestBody.code);
        if (!code) return send(res, 400, { error: 'Enter a valid OPOS code' });
        const next = structuredClone(shop);
        const result = redeemCode(next, readCodes().find(offer => offer.code === code));
        if (result.save) saveShop(accountId, next);
        return send(res, result.status, result.value);
      }
    }
    if (!register) {
      const branchEdit = /^branches\/([^/]+)$/.exec(route);
      if (branchEdit && req.method === 'DELETE') {
        const { password } = requestBody;
        if (typeof password !== 'string' || password.length > 1024 || !checkPassword(password, credentials(accountId).passwordHash)) {
          return send(res, 403, { error: 'Owner password is incorrect' });
        }
        const next = structuredClone(shop);
        const result = archiveBranch(next, branchEdit[1]);
        if (result.save) saveShop(accountId, next);
        return send(res, result.status, result.value);
      }
      if (route === 'shop' && req.method === 'GET') {
        const overview = shopOverview(shop);
        return send(res, 200, { ...overview, ...identifiers(accountId, overview.branches.map(branch => branch.id)) });
      }
      if (route === 'shop' && req.method === 'PUT') {
        const next = structuredClone(shop);
        const result = renameShop(next, requestBody.name);
        if (result.save) saveShop(accountId, next);
        return send(res, result.status, result.value);
      }
      if ((branchEdit && req.method === 'PATCH') || (route === 'branches' && req.method === 'POST')) {
        const next = structuredClone(shop);
        const result = saveBranchDetails(next, branchEdit?.[1], requestBody);
        if (result.save) saveShop(accountId, next);
        return send(res, result.status, result.value);
      }
      const action = ownerRegisterActions[`${req.method} ${route}`];
      if (action) {
        const result = updateRegisters(action, req, requestBody ?? {}, secure, { id: accountId, branches: branchList(shop) });
        return send(res, result.status, result.value);
      }
    }
    if (branchId !== 'main' && (route.startsWith('products') || route.startsWith('promotions') || (route === 'stock' && req.method === 'POST'))) {
      return send(res, 403, { error: 'Manage the shared menu, promotions and stock items from the main branch' });
    }
    const data = branchState(shop, branchId);
    if (!data) return send(res, 404, { error: 'Branch not found' });
    const save = next => {
      const event = activityType(route, req.method);
      if (branchId === 'main') {
        recordActivity(next, event);
        return saveShop(accountId, next);
      }
      const nextShop = structuredClone(shop);
      saveBranch(nextShop, branchId, next);
      recordActivity(nextShop, event);
      saveShop(accountId, nextShop);
    };
    const branchRecipient = () => branchId === 'main' ? promptpayId(accountId) : data.promptpayId || '';
    if (!register && route === 'billing' && req.method === 'GET') return send(res, 200, billingView(shop.billing));
    if (!register && route === 'billing/price' && req.method === 'GET') {
      const result = await priceResponse();
      return send(res, result.status, result.body);
    }
    if (!register && route === 'billing/checkout' && req.method === 'POST') {
      const result = await checkoutResponse({ billing: shop.billing, accountId, email: credentials(accountId).email, origin: requestOrigin(req, secure), interval: requestBody?.interval, currency: requestBody?.currency });
      return send(res, result.status, result.body);
    }
    if (!register && route === 'billing/portal' && req.method === 'POST') {
      const result = await portalResponse({ billing: shop.billing, origin: requestOrigin(req, secure) });
      return send(res, result.status, result.body);
    }
    if (register && (route === 'billing/checkout' || route === 'billing/portal') && req.method === 'POST') {
      return send(res, 403, { error: 'Billing is managed by the shop owner' });
    }
    if (url.pathname === '/api/session' && req.method === 'GET') return send(res, 200, { ok: true });
    if (url.pathname === '/api/settings' && req.method === 'GET') {
      const account = credentials(accountId);
      return send(res, 200, { username: account.username, email: account.email || '', emailVerified: emailVerified(account), promptpayId: branchRecipient(), promptpayEnabled: promptpayEnabled(data, branchRecipient()), manualPayments: manualPayments(data) });
    }
    if (url.pathname === '/api/settings' && req.method === 'PUT') {
      const input = requestBody;
      const saved = credentials(accountId);
      const username = typeof input.username === 'string' ? input.username.trim() : saved.username;
      const email = input.email === undefined ? saved.email : normalizeEmail(input.email);
      if (specialAccountIdentityLocked(saved.username, username, email)) return send(res, 400, { error: 'This store uses its assigned sign-in email' });
      if (input.email !== undefined && !email) return send(res, 400, { error: 'Enter a valid email address' });
      if (input.email !== undefined && email !== saved.email && (typeof input.currentPassword !== 'string' || input.currentPassword.length > 1024 || !checkPassword(input.currentPassword, saved.passwordHash))) {
        return send(res, 403, { error: 'Current password is incorrect' });
      }
      if (email && email !== saved.email && [...accountDirectories.keys()].some(id => id !== accountId && credentials(id).email?.toLowerCase() === email)) {
        return send(res, 409, { error: 'Username or email already exists' });
      }
      if ((username !== saved.username && isReservedUsername(username)) || !/^[A-Za-z0-9._-]{3,50}$/.test(username)) return send(res, 400, { error: 'Username must be 3–50 letters, numbers, dots, dashes, or underscores' });
      if (input.promptpayEnabled !== undefined && typeof input.promptpayEnabled !== 'boolean') return send(res, 400, { error: 'Choose whether PromptPay is enabled' });
      if (input.manualPayments !== undefined && !validManualPayments(input.manualPayments)) return send(res, 400, { error: 'Enter up to 8 unique payment names of 1–30 characters' });
      const nextPromptpayId = input.promptpayId === undefined ? branchRecipient() : typeof input.promptpayId === 'string' ? input.promptpayId.trim() : null;
      if (nextPromptpayId === null || (nextPromptpayId && !/^(0\d{9}|\d{13})$/.test(nextPromptpayId))) return send(res, 400, { error: 'Enter a 10-digit phone or 13-digit PromptPay ID' });
      const next = structuredClone(data);
      if (input.promptpayEnabled !== undefined) next.promptpayEnabled = input.promptpayEnabled;
      if (input.manualPayments !== undefined) next.manualPayments = input.manualPayments.map(name => name.trim());
      if (input.promptpayId !== undefined && !promptpayEnabled(next, branchRecipient())) return send(res, 409, { error: 'Enable PromptPay before setting its ID' });
      if (input.newPassword !== undefined) {
        if (typeof input.currentPassword !== 'string' || !checkPassword(input.currentPassword, saved.passwordHash)) return send(res, 403, { error: 'Current password is incorrect' });
        if (typeof input.newPassword !== 'string' || input.newPassword.length < 12 || input.newPassword.length > 1024) return send(res, 400, { error: 'New password must be 12–1024 characters' });
        saved.passwordHash = hashPassword(input.newPassword);
        saved.sessions = { [sessionId]: saved.sessions[sessionId] };
      }
      if ([...accountDirectories.keys()].some(id => id !== accountId && credentials(id).username.toLowerCase() === username.toLowerCase())) {
        return send(res, 409, { error: 'Username already exists' });
      }
      saved.username = username;
      const previousEmail = saved.email?.toLowerCase() || '';
      let issued = null;
      if (email && email !== previousEmail) {
        saved.email = email;
        saved.emailVerifiedAt = null;
        issued = createVerification(email);
        saved.emailVerification = issued.record;
        saved.emailVerificationSends = [...(saved.emailVerificationSends || []).filter(sentAt => Date.now() - sentAt < 60 * 60 * 1000), issued.record.sentAt];
      } else if (email) saved.email = email;
      saveCredentials(accountId, saved);
      if (issued) await sendOwnerVerification(req, email, issued.token);
      if (input.promptpayId !== undefined) {
        if (branchId === 'main') writeFile(accountFile(accountId, 'promptpay-id.txt'), nextPromptpayId + '\n');
        else next.promptpayId = nextPromptpayId;
      }
      if (input.promptpayEnabled !== undefined || input.manualPayments !== undefined || (branchId !== 'main' && input.promptpayId !== undefined)) save(next);
      return send(res, 200, { username, email: email || '', emailVerified: emailVerified(saved), promptpayId: nextPromptpayId, promptpayEnabled: promptpayEnabled(data, nextPromptpayId), manualPayments: manualPayments(data) });
    }
    if (url.pathname === '/api/state' && req.method === 'GET') {
      const catalog = products(data);
      return send(res, 200, {
        accountId, branchId, branchName: branchList(shop).find(branch => branch.id === branchId).name, registerName, registerId, registerRole,
        ...tableState(data),
        products: register && registerRole !== 'owner' ? catalog.map(({ recipe, addons, ...product }) => ({
          ...product, addons: addons.map(({ name, price }) => ({ name, price })),
        })).filter(product => !product.hidden) : catalog,
        promotions: promotionsWithUsage(data, shopSales(shop)).filter(promotion => !register || registerRole === 'owner' || !promotion.hidden),
        promptpayEnabled: promptpayEnabled(data, branchRecipient()),
        promptpayConfigured: promptpayEnabled(data, branchRecipient()) && !!branchRecipient(),
        manualPayments: manualPayments(data),
        billing: billingView(shop.billing),
        ...((!register || registerRole !== 'cashier') && { stock: stockWithPacks(data), sales: sales(data) }),
        ...((!register || registerRole === 'owner') && { expenses: (data.expenses || []).filter(expense => expense.active !== false) }),
      });
    }
    if (url.pathname === '/api/promptpay' && req.method === 'GET') {
      const amount = Number(url.searchParams.get('amount'));
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) return send(res, 400, { error: 'Invalid PromptPay amount' });
      const recipient = branchRecipient();
      if (!promptpayEnabled(data, recipient)) return send(res, 409, { error: 'Enable PromptPay in Settings first' });
      if (!/^(0\d{9}|\d{13})$/.test(recipient)) return send(res, 503, { error: 'Set a valid PromptPay phone or national ID in promptpay-id.txt' });
      const qr = await QRCode.toDataURL(promptpayPayload(recipient, { amount: amount / 100 }), { width: 280, margin: 2 });
      return send(res, 200, { qr });
    }
    const tableRoute = url.pathname.slice('/api/'.length);
    const stockItemRoute = /^stock\/(\d+)$/.exec(tableRoute);
    if (req.method === 'DELETE' && stockItemRoute) {
      if (branchId !== 'main') return send(res, 403, { error: 'Remove stock items from the main branch' });
      const next = structuredClone(data);
      const result = removeStockItem(next, Number(stockItemRoute[1]));
      if (result.save) save(next);
      return send(res, result.status, result.value);
    }
    if ((req.method === 'POST' && (tableRoute === 'stock' || /^stock\/\d+\/restock$/.test(tableRoute))) || (req.method === 'PATCH' && /^stock\/\d+$/.test(tableRoute))) {
      const input = requestBody;
      const next = structuredClone(data);
      const result = stockMutation(next, tableRoute, input, branchId !== 'main' || registerRole === 'manager');
      if (result.save) save(next);
      return send(res, result.status, result.value);
    }
    if (((tableRoute === 'restaurant' || tableRoute === 'tables/grid') && req.method === 'PUT') || ((tableRoute === 'tables' || /^tables\/\d+$/.test(tableRoute)) && ['POST', 'PATCH', 'DELETE'].includes(req.method))) {
      const input = requestBody;
      const next = structuredClone(data);
      const result = tableMutation(next, tableRoute, req.method, input);
      if (result.save) save(next);
      return send(res, result.status, result.value);
    }
    if ((tableRoute === 'expenses' && req.method === 'POST') || (/^expenses\/\d+$/.test(tableRoute) && ['PUT', 'DELETE'].includes(req.method))) {
      const input = requestBody;
      const next = structuredClone(data);
      const result = expenseMutation(next, tableRoute, req.method, input);
      if (result.save) save(next);
      return send(res, result.status, result.value);
    }
    if (url.pathname === '/api/promotions' && req.method === 'POST') {
      const input = requestBody;
      if (!validPromotion(input)) return send(res, 400, { error: 'Enter a valid promotion name and value' });
      if (!promotionProductsAvailable(input, data.products)) return send(res, 400, { error: 'Selected category or add-on unavailable' });
      const next = structuredClone(data);
      next.promotions ||= [];
      const id = Math.max(0, ...next.promotions.map(p => p.id)) + 1;
      next.promotions.push({ id, ...promotionFields(input), active: true, hidden: false });
      save(next);
      return send(res, 201, { id });
    }
    const promotionMatch = /^\/api\/promotions\/(\d+)$/.exec(url.pathname);
    if (promotionMatch && req.method === 'PUT') {
      const input = requestBody;
      if (!validPromotion(input) || !promotionProductsAvailable(input, data.products)) return send(res, 400, { error: 'Enter a valid promotion and available categories or add-on' });
      const next = structuredClone(data);
      const promotion = (next.promotions || []).find(p => p.id === Number(promotionMatch[1]) && p.active !== false);
      if (!promotion) return send(res, 404, { error: 'Promotion not found' });
      Object.assign(promotion, promotionFields(input));
      delete promotion.type;
      delete promotion.value;
      save(next);
      return send(res, 200, { ok: true });
    }
    if (promotionMatch && req.method === 'PATCH') {
      const input = requestBody;
      if (typeof input.hidden !== 'boolean') return send(res, 400, { error: 'Invalid visibility' });
      const next = structuredClone(data);
      const promotion = (next.promotions || []).find(p => p.id === Number(promotionMatch[1]) && p.active !== false);
      if (!promotion) return send(res, 404, { error: 'Promotion not found' });
      promotion.hidden = input.hidden;
      save(next);
      return send(res, 200, { ok: true });
    }
    if (promotionMatch && req.method === 'DELETE') {
      const next = structuredClone(data);
      const promotion = (next.promotions || []).find(p => p.id === Number(promotionMatch[1]) && p.active !== false);
      if (!promotion) return send(res, 404, { error: 'Promotion not found' });
      promotion.active = false;
      save(next);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/products/import' && req.method === 'POST') {
      const { parseMenuCsv, importMenuItems } = await import('./menu-import.mjs');
      const payload = requestBody;
      let items;
      try { items = parseMenuCsv(payload?.csv); } catch (error) { return send(res, 400, { error: error.message }); }
      const next = structuredClone(data);
      const result = importMenuItems(next, items);
      if (result.added) save(next);
      return send(res, 200, result);
    }
    if (url.pathname === '/api/products' && req.method === 'POST') {
      const p = requestBody;
      if (!validProduct(p)) return send(res, 400, { error: 'Enter a valid product and add-ons' });
      if (!addonsLinkedToAddonStock(data, p)) return send(res, 400, { error: addonLinkError });
      if (!validProductRecipes(data, p)) return send(res, 400, { error: 'Use valid recipe quantities; add-on stock must be in the Add-on category' });
      const next = structuredClone(data);
      if (duplicateProductName(next.products, p.name)) return send(res, 409, { error: 'A product with this name already exists' });
      const id = Math.max(0, ...next.products.map(p => p.id)) + 1;
      next.products.push({ id, name: p.name.trim(), price: p.price, priority: p.priority || 'medium', recipe: p.recipe || [], addons: p.addons.map(a => ({ name: a.name.trim(), price: a.price, recipe: a.recipe || [] })), category: p.category?.trim() || '', image: typeof p.image === 'string' ? p.image : '', active: true, hidden: false });
      save(next);
      return send(res, 201, { id });
    }
    const match = /^\/api\/products\/(\d+)$/.exec(url.pathname);
    if (match && req.method === 'PUT') {
      const p = requestBody;
      if (!validProduct(p)) return send(res, 400, { error: 'Enter a valid product and add-ons' });
      const next = structuredClone(data);
      const current = next.products.find(p => p.id === Number(match[1]) && p.active);
      if (!current) return send(res, 404, { error: 'Product not found' });
      if (!addonsLinkedToAddonStock(data, p, current)) return send(res, 400, { error: addonLinkError });
      if (!validProductRecipes(data, p, current)) return send(res, 400, { error: 'Use valid recipe quantities; add-on stock must be in the Add-on category' });
      if (duplicateProductName(next.products, p.name, current.id)) return send(res, 409, { error: 'A product with this name already exists' });
      if (changesOrderProduct(current, p) && productInOpenOrder(next, current.id)) return send(res, 409, { error: 'Finish open table orders before changing this product' });
      Object.assign(current, { name: p.name.trim(), price: p.price, addons: p.addons.map(a => ({ name: a.name.trim(), price: a.price, recipe: a.recipe ?? current.addons?.find(addon => addon.name.toLowerCase() === a.name.trim().toLowerCase())?.recipe ?? [] })), ...(p.category !== undefined ? { category: p.category.trim() } : {}), ...(p.priority !== undefined ? { priority: p.priority } : {}), ...(p.image !== undefined ? { image: p.image } : {}), ...(p.recipe !== undefined ? { recipe: p.recipe } : {}) });
      save(next);
      return send(res, 200, { ok: true });
    }
    if (match && req.method === 'DELETE') {
      const next = structuredClone(data);
      const current = next.products.find(p => p.id === Number(match[1]) && p.active);
      if (!current) return send(res, 404, { error: 'Product not found' });
      if (productInOpenOrder(next, current.id)) return send(res, 409, { error: 'Finish open table orders before changing this product' });
      current.active = false;
      save(next);
      return send(res, 200, { ok: true });
    }
    if (match && req.method === 'PATCH') {
      const input = requestBody;
      if (typeof input.hidden !== 'boolean') return send(res, 400, { error: 'Invalid visibility' });
      const next = structuredClone(data);
      const current = next.products.find(p => p.id === Number(match[1]) && p.active);
      if (!current) return send(res, 404, { error: 'Product not found' });
      if (productInOpenOrder(next, current.id)) return send(res, 409, { error: 'Finish open table orders before changing this product' });
      current.hidden = input.hidden;
      save(next);
      return send(res, 200, { ok: true });
    }
    const saleEdit = /^\/api\/sales\/(\d+)$/.exec(url.pathname);
    if (saleEdit && req.method === 'PATCH') {
      const input = requestBody;
      const next = structuredClone(data);
      const result = editSale(next, Number(saleEdit[1]), input);
      if (result.save) save(next);
      return send(res, result.status, result.value);
    }
    if (url.pathname === '/api/sales' && req.method === 'POST') {
      if (saleBlocked(shop.billing)) return send(res, 402, { error: 'Some parts of OPOS are paused until you subscribe again.' });
      const order = requestBody;
      if (!validSale(order)) return send(res, 400, { error: 'Invalid sale' });
      const next = structuredClone(data);
      const result = recordSale(next, order, branchRecipient(), shopSales(shop));
      if (result.save) save(next);
      return send(res, result.status, result.value);
    }
    return send(res, 404, { error: 'Not found' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
  if (['/admin', '/admin/'].includes(url.pathname)) {
    const destination = '/manage';
    res.writeHead(307, { Location: destination + url.search, 'Cache-Control': 'no-store' });
    return res.end();
  }
  const file = ['/', '/index.html', '/manage', '/manage/', '/pos', '/pos/', '/owner', '/owner/', '/verify-email', '/verify-email/'].includes(url.pathname) ? 'index.html' : url.pathname === '/robots.txt' || url.pathname === '/sitemap.xml' ? url.pathname.slice(1) : /^\/assets\/[\w.-]+$/.test(url.pathname) ? url.pathname.slice(1) : null;
  if (!file || !fs.existsSync(path.join(distDir, file))) return send(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(path.join(distDir, file)).pipe(res);
}
// shortcut: one Mac server owns the data file; use a database if multiple server processes are needed.
const server = http.createServer((req, res) => handler(req, res).catch(error => {
  const clientError = clientBodyError(error);
  if (clientError) return send(res, clientError.status, { error: clientError.error });
  return send(res, 500, { error: 'Server error' });
}));
if (require.main === module) server.listen(Number(process.env.PORT || 3000), process.env.POS_HOST || '127.0.0.1', () => console.log(`OPOS running on port ${process.env.PORT || 3000}`));
module.exports = server;
