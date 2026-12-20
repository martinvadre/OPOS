const crypto = require('node:crypto');
const { billingUi } = require('./billing');
const { branchList, renameShop, saveBranchDetails } = require('./registers');
const shopUsage = require('./shop-usage.json');

const ownerSessionSeconds = 3600;

async function ownerRoute(req, res, route, send, readBody, actions, secure, preview = false) {
  const key = preview ? '1234' : process.env.OPOS_OWNER_KEY;
  if (!key || (!preview && (!secure || !/^[a-f0-9]{64}$/.test(key)))) {
    return send(res, 503, { error: 'App owner access is not configured' });
  }
  const cookieName = secure ? '__Secure-opos_owner' : 'opos_preview_owner';
  const setCookie = (value, seconds) => {
    res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/api/platform; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? '; Secure' : ''}`);
  };
  const signature = value => crypto.createHmac('sha256', key).update(value).digest('hex');
  const equal = (a, b) => crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  const fail = (status, error) => send(res, status, { error });

  if (route === 'login' && req.method === 'POST') {
    const { accessKey } = (await readBody()) ?? {};
    if (typeof accessKey !== 'string' || accessKey.length > 64 || !equal(signature(accessKey), signature(key))) {
      return fail(401, 'Invalid owner access key');
    }
    const session = `${Math.floor(Date.now() / 1000) + ownerSessionSeconds}.${crypto.randomBytes(16).toString('hex')}`;
    setCookie(`${session}.${signature(session)}`, ownerSessionSeconds);
    return send(res, 200, { ok: true });
  }
  if (route === 'logout' && req.method === 'POST') {
    setCookie('', 0);
    return send(res, 200, { ok: true });
  }
  const cookie = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`));
  const session = /^(\d{10,12}\.[a-f0-9]{32})\.([a-f0-9]{64})$/.exec(cookie?.slice(cookieName.length + 1) || '');
  if (!session || Number(session[1].split('.')[0]) <= Date.now() / 1000 || !equal(session[2], signature(session[1]))) {
    return fail(401, 'Sign in as the OPOS owner');
  }
  if (route === 'session' && req.method === 'GET') return send(res, 200, { ok: true });
  if (route === 'accounts' && req.method === 'GET') {
    const term = typeof actions.query.search === 'string' ? actions.query.search.trim().slice(0, 254) : '';
    const page = Math.min(Math.max(0, Number.parseInt(actions.query.page, 10) || 0), 100000);
    return send(res, 200, await actions.accounts(term, page));
  }
  const account = /^accounts\/([1-9]\d{0,9})(?:\/(branches\/([a-zA-Z0-9-]{1,64})|offers))?$/.exec(route);
  if (account) {
    const [, rawId, area, branchId] = account;
    const id = Number(rawId);
    if (id > 2147483647) return fail(404, 'Account not found');
    if (!area && req.method === 'GET') {
      const shop = await actions.shop(id);
      return shop ? send(res, 200, shop) : fail(404, 'Account not found');
    }
    if (!area && req.method === 'PATCH') {
      const { suspended } = (await readBody()) ?? {};
      if (typeof suspended !== 'boolean') return fail(400, 'Choose whether to suspend the account');
      return await actions.suspend(id, suspended)
        ? send(res, 200, { ok: true })
        : fail(404, 'Account not found');
    }
    let change;
    if (!area && req.method === 'PUT') change = (shop, input) => renameShop(shop, input.name);
    if (branchId && req.method === 'PATCH') change = (shop, input) => saveBranchDetails(shop, branchId, input);
    if (area === 'offers' && req.method === 'POST') change = grantShopOffer;
    if (change) {
      const input = (await readBody()) ?? {};
      const result = await actions.editShop(id, shop => change(shop, input));
      return send(res, result.status, result.value);
    }
  }
  if (route === 'codes' && req.method === 'GET') return send(res, 200, { codes: await actions.codes() });
  if (route === 'codes' && req.method === 'POST') {
    const input = await readBody();
    const code = normalizeCode(input?.code);
    const label = typeof input?.label === 'string' ? input.label.trim() : '';
    const percent = input?.percent;
    if (!code || !label || label.length > 80 || !Number.isInteger(percent) || percent < 1 || percent > 100) {
      return fail(400, 'Enter a code, an offer name, and a discount from 1 to 100 percent');
    }
    return await actions.createCode({ code, label, percent, active: true })
      ? send(res, 201, { ok: true })
      : fail(409, 'This discount code already exists');
  }
  const code = /^codes\/([A-Z0-9-]{4,32})$/.exec(route);
  if (code && req.method === 'PATCH') {
    const { active } = (await readBody()) ?? {};
    if (typeof active !== 'boolean') return fail(400, 'Choose whether to enable the code');
    return await actions.setCodeActive(code[1], active)
      ? send(res, 200, { ok: true })
      : fail(404, 'Discount code not found');
  }
  return fail(404, 'Not found');

}

function platformShopDetails(shop) {
  return { name: shop.shopName || '', branches: branchList(shop), grants: shop.platformGrants || [] };
}

function shopPublicIdentifiers(ids) {
  const { '': storePublicId, ...branchPublicIds } = ids;
  return { storePublicId, branchPublicIds };
}

function grantShopOffer(shop, input) {
  const label = typeof input.label === 'string' ? input.label.trim() : '';
  const { id, percent, branchId } = input;
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
      !label || label.length > 80 || !Number.isInteger(percent) || percent < 1 || percent > 100) {
    return { status: 400, value: { error: 'Enter an offer name and a discount from 1 to 100 percent' } };
  }
  const existing = shop.platformGrants?.find(offer => offer.id === id);
  if (existing) {
    if (existing.label !== label || existing.percent !== percent || existing.branchId !== branchId) {
      return { status: 409, value: { error: 'This grant already exists with different details' } };
    }
    return { status: 200, value: existing };
  }
  if (branchId !== null && !branchList(shop).some(branch => branch.id === branchId)) {
    return { status: 404, value: { error: 'Branch not found' } };
  }
  const grant = { id, label, percent, branchId, grantedAt: new Date().toISOString() };
  (shop.platformGrants ||= []).push(grant);
  return { status: 201, value: grant, save: true };
}

function normalizeCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(code) ? code : null;
}

function redeemCode(shop, offer) {
  const existing = shop.platformOffers?.find(item => item.code === offer?.code);
  if (existing) return { status: 200, value: existing };
  if (!offer?.active) return { status: 404, value: { error: 'Discount code is unavailable' } };
  const { code, label, percent } = offer;
  shop.platformOffers ||= [];
  const redeemed = { code, label, percent, redeemedAt: new Date().toISOString() };
  shop.platformOffers.push(redeemed);
  recordActivity(shop, 'offer');
  return { status: 201, value: redeemed, save: true };
}

function activityType(route, method) {
  if (method === 'GET' || method === 'HEAD') return;
  if (route === 'sales' && method === 'POST') return 'sale';
  const group = route.split('/')[0];
  const events = { products: 'menu', stock: 'stock', tables: 'table', restaurant: 'table', promotions: 'promotion', expenses: 'expense' };
  return Object.hasOwn(events, group) ? events[group] : undefined;
}

function recordActivity(shop, event) {
  if (!event) return;
  shop.platformActivity ||= {};
  shop.platformActivity[event] = {
    count: (shop.platformActivity[event]?.count || 0) + 1,
    lastAt: new Date().toISOString(),
  };
}

function validUsageEvent(event) {
  return typeof event === 'string' && Object.hasOwn(shopUsage, event);
}

const accountPageSize = 25;
const publicAccount = (id, { username, email }, shop) => ({
  id, username, email: email || '', name: shop.shopName || '', storePublicId: shop.publicIdentifiers[''], suspended: shop.platformSuspended === true,
  subscription: billingUi(shop.billing).state, activity: shop.platformActivity || {},
});
module.exports = { ownerRoute, platformShopDetails, shopPublicIdentifiers, normalizeCode, redeemCode, activityType, recordActivity, validUsageEvent, accountPageSize, publicAccount };
