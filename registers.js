const crypto = require('node:crypto');
const QRCode = require('qrcode');

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const token = () => crypto.randomBytes(32).toString('hex');
const minute = 60_000;
const fail = (status, error) => ({ status, value: { error } });
const ok = (value, save = false, cookies) => ({ status: 200, value, save, cookies });
const deviceCookie = 'opos_device';
const checkoutCookie = 'opos_checkout';
const validPin = pin => typeof pin === 'string' && /^[0-9]{4}(?:[0-9]{2})?$/.test(pin);
const registerRoles = new Set(['owner', 'manager', 'cashier']);
const checkoutSeconds = 12 * 60 * 60;
const deviceSeconds = 400 * 24 * 60 * 60;
const stockDefinition = ({ id, name, category, unit, density }) => ({ id, name, category, unit, density });

function nextStoreCode(used) {
  let number = 1;
  while (used.has(`STORE-${String(number).padStart(3, '0')}`)) number++;
  return `STORE-${String(number).padStart(3, '0')}`;
}

function allBranches(shop) {
  const branches = [{ ...shop.mainBranchDetails, id: 'main', name: shop.mainBranchName || 'Main branch' }, ...(shop.branches || [])];
  const used = new Set(branches.map(branch => branch.code).filter(Boolean));
  return branches.map(({ id, name, code, location = '', floor = '', archived = false }) => {
    code ||= nextStoreCode(used);
    used.add(code);
    return { id, name, code, location, floor, archived };
  });
}

function branchList(shop) {
  return allBranches(shop).filter(branch => !branch.archived).map(({ archived, ...branch }) => branch);
}

function shopSales(shop) {
  return [...(shop.sales || []), ...(shop.branches || []).flatMap(branch => branch.sales)];
}

function shopOverview(shop) {
  const branches = branchList(shop);
  return {
    name: shop.shopName || '',
    nextBranchCode: nextStoreCode(new Set(allBranches(shop).map(branch => branch.code))),
    branches: branches.map(branch => {
      const sales = (branch.id === 'main' ? shop.sales : shop.branches.find(entry => entry.id === branch.id).sales).filter(sale => !sale.voidedAt);
      return { ...branch, sales: sales.reduce((sum, sale) => sum + sale.total, 0), bills: sales.length };
    }),
  };
}

function renameShop(shop, name) {
  name = typeof name === 'string' ? name.trim() : '';
  if (!name || name.length > 60) return fail(400, 'Enter a shop name up to 60 characters');
  shop.shopName = name;
  return ok({ name }, true);
}

function branchState(shop, branchId) {
  if (branchId === 'main') return shop;
  const branch = shop.branches?.find(entry => entry.id === branchId);
  if (!branch || branch.archived) return null;
  const existingStock = new Map(branch.stock.map(item => [item.id, item]));
  return {
    ...branch,
    products: shop.products,
    promotions: shop.promotions || [],
    stock: (shop.stock || []).map(item => ({
      quantity: 0, unitCost: null, lastPurchase: { quantity: 0, cost: 0 }, packs: [],
      ...existingStock.get(item.id), ...stockDefinition(item),
    })),
  };
}

function saveBranch(shop, branchId, data) {
  if (branchId === 'main') return;
  const { products, promotions, ...branch } = data;
  shop.branches[shop.branches.findIndex(entry => entry.id === branchId)] = branch;
}

function saveBranchDetails(shop, id, input) {
  const branches = allBranches(shop);
  const active = branches.filter(branch => !branch.archived);
  if (id && !active.some(branch => branch.id === id)) return fail(404, 'Branch not found');
  if (!id && active.length >= 20) return fail(409, 'This shop has reached the 20 branch limit');

  const clean = value => typeof value === 'string' ? value.trim() : '';
  const name = clean(input.name);
  const location = clean(input.location);
  const floor = clean(input.floor);
  const code = clean(input.code).toUpperCase() || branches.find(branch => branch.id === id)?.code
    || nextStoreCode(new Set(branches.map(branch => branch.code)));
  if (!name || name.length > 60) return fail(400, 'Enter a branch name up to 60 characters');
  if (!location || location.length > 200) return fail(400, 'Enter a location up to 200 characters');
  if (floor.length > 40) return fail(400, 'Enter a floor up to 40 characters');
  if (!/^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(code)) return fail(400, 'Use up to 24 letters, numbers, hyphens, or underscores for the store code');
  if (active.some(branch => branch.id !== id && branch.name.toLowerCase() === name.toLowerCase())) return fail(409, 'This branch name is already used');
  if (branches.some(branch => branch.id !== id && branch.code === code)) return fail(409, 'This store code is already used');

  shop.mainBranchDetails = { ...shop.mainBranchDetails, code: branches[0].code };
  for (const [index, branch] of (shop.branches || []).entries()) branch.code = branches[index + 1].code;

  const details = { code, location, floor };
  if (id === 'main') {
    shop.mainBranchName = name;
    shop.mainBranchDetails = details;
  } else if (id) {
    Object.assign(shop.branches.find(branch => branch.id === id), { name, ...details });
  } else {
    id = crypto.randomUUID();
    (shop.branches ||= []).push({ id, name, ...details, stock: [], sales: [], restaurantEnabled: !!shop.restaurantEnabled });
  }
  return ok({ id, name, ...details }, true);
}

function archiveBranch(shop, id) {
  if (id === 'main') return fail(409, 'The main branch cannot be removed');
  const branch = shop.branches?.find(entry => entry.id === id && !entry.archived);
  if (!branch) return fail(404, 'Branch not found');
  branch.archived = true;
  return ok({ ok: true }, true);
}

function disconnectBranchDevices(registry, accountId, branchId) {
  for (const [key, entry] of Object.entries(registry.devices || {})) {
    if (entry.accountId === accountId && entry.branchId === branchId) delete registry.devices[key];
  }
}

function registerCookie(name, value, secure, age) {
  return `${name}=${value}; HttpOnly; SameSite=Strict; Path=/api/register; Max-Age=${age}${secure ? '; Secure' : ''}`;
}

function cookieToken(req, name) {
  return new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})(?:;|$)`).exec(req.headers.cookie || '')?.[1];
}

function pairedDevice(registry, req) {
  const device = cookieToken(req, deviceCookie);
  return device && registry.devices?.[hash(device)];
}

function pairedRegisterAccount(registry, req) {
  return pairedDevice(registry, req)?.accountId;
}

function registerOwnerAccount(registry, req) {
  const entry = pairedDevice(registry, req);
  return entry?.role === 'owner' ? entry.accountId : undefined;
}

function registerMutation(registry, action, req, input, secure, owner) {
  const now = Date.now();
  const devices = (registry.devices ||= {});
  const device = cookieToken(req, deviceCookie);
  const entry = device ? devices[hash(device)] : undefined;
  const setDevice = (value, age) => registerCookie(deviceCookie, value, secure, age);
  const setCheckout = (value, age) => registerCookie(checkoutCookie, value, secure, age);

  if (action === 'list') {
    return ok({ registers: Object.values(devices).filter(item => item.accountId === owner.id)
      .map(({ id, name, branchId, role }) => ({ id, name, branchId, role: role ?? 'cashier' })) });
  }
  if (action === 'approve') {
    if (!owner.branches.some(branch => branch.id === input.branchId)) return fail(404, 'Branch not found');
    const { pin, role = 'cashier' } = input;
    if (!registerRoles.has(role)) return fail(400, 'Choose a valid device role');
    const customName = typeof input.name === 'string' ? input.name.trim() : '';
    if (!validPin(pin)) return fail(400, 'Enter a 4- or 6-digit PIN');
    if (customName.length > 60) return fail(400, 'Enter a device name up to 60 characters');
    const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
    const pending = Object.values(devices).find(item => item.code === code && item.expires > now);
    if (!pending) return fail(404, 'Pairing code expired or already used');
    const existing = Object.values(devices).filter(item => item.accountId === owner.id);
    if (existing.length >= 40) return fail(409, 'This shop has reached the 40 register limit');
    const usedNames = new Set(existing.map(item => item.name));
    let number = 1;
    while (usedNames.has(`Device ${number}`)) number++;
    const name = customName || `Device ${number}`;
    const salt = crypto.randomBytes(16).toString('hex');
    Object.assign(pending, { accountId: owner.id, branchId: input.branchId, name, role, salt, pinHash: crypto.scryptSync(pin, salt, 32).toString('hex') });
    delete pending.code;
    delete pending.expires;
    delete pending.ip;
    return ok({ ok: true }, true);
  }
  if (action === 'disconnect' || action === 'reset-pin' || action === 'edit') {
    const match = Object.entries(devices).find(([, item]) => item.id === input.id && item.accountId === owner.id);
    if (!match) return fail(404, 'Register not found');
    const [key, register] = match;
    if (action === 'disconnect') {
      delete devices[key];
    } else {
      const pin = input.pin;
      if ((action === 'reset-pin' || pin !== undefined) && !validPin(pin)) return fail(400, 'Enter a 4- or 6-digit PIN');
      if (action === 'edit') {
        const name = typeof input.name === 'string' ? input.name.trim() : '';
        if (!name || name.length > 60) return fail(400, 'Enter a device name up to 60 characters');
        if (!registerRoles.has(input.role)) return fail(400, 'Choose a valid device role');
        if (input.role !== (register.role ?? 'cashier') || pin !== undefined) {
          delete register.checkoutHash;
          delete register.checkoutExpires;
        }
        register.name = name;
        register.role = input.role;
      }
      if (pin !== undefined) {
        register.salt = crypto.randomBytes(16).toString('hex');
        register.pinHash = crypto.scryptSync(pin, register.salt, 32).toString('hex');
        delete register.checkoutHash;
        delete register.checkoutExpires;
        delete register.pinWindow;
      }
    }
    return ok({ ok: true }, true);
  }
  if ((action === 'status' || action === 'pair') && entry?.accountId) {
    return {
      ...ok({ paired: true, name: entry.name, role: entry.role ?? 'cashier' }),
      device: { accountId: entry.accountId, branchId: entry.branchId },
    };
  }
  if (action === 'status') {
    if (entry?.expires > now) return ok({ paired: false, code: entry.code, expires: entry.expires });
    return ok({ paired: false });
  }
  if (action === 'pair') {
    if (entry?.expires > now) return ok({ paired: false, code: entry.code, expires: entry.expires });
    for (const [key, item] of Object.entries(devices)) {
      if (!item.accountId && item.expires <= now) delete devices[key];
    }
    if (Object.values(devices).filter(item => !item.accountId).length >= 200) return fail(429, 'Too many pending pairings. Try again shortly.');
    const ip = String(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress || '').slice(0, 128);
    if (Object.values(devices).filter(item => item.ip === ip && !item.accountId).length >= 10) return fail(429, 'Too many pending pairings. Try again shortly.');
    const next = token();
    let code;
    do { code = crypto.randomBytes(5).toString('hex').toUpperCase(); }
    while (Object.values(devices).some(item => item.code === code));
    const expires = now + 10 * minute;
    devices[hash(next)] = { id: crypto.randomUUID(), code, expires, ip };
    return ok({ paired: false, code, expires }, true, [setDevice(next, deviceSeconds)]);
  }
  if (!entry?.accountId) return fail(401, 'Link this register to a branch');
  if (entry.role === 'owner' && ['unlock', 'access'].includes(action) && owner?.id !== entry.accountId) {
    return fail(401, 'Sign in as the owner of this shop to unlock this device');
  }
  if (action === 'unlock') {
    if (!validPin(input.pin)) return fail(400, 'Enter a 4- or 6-digit PIN');
    if (!(entry.pinWindow > now)) {
      entry.pinWindow = now + 15 * minute;
      entry.pinAttempts = 0;
    }
    if (entry.pinAttempts >= 5) return fail(429, 'Too many PIN attempts. Try again in 15 minutes.');
    const pinHash = crypto.scryptSync(input.pin, entry.salt, 32);
    if (!crypto.timingSafeEqual(pinHash, Buffer.from(entry.pinHash, 'hex'))) {
      entry.pinAttempts++;
      return { ...fail(403, 'Incorrect register PIN'), save: true };
    }
    entry.pinAttempts = 0;
    const checkout = token();
    entry.checkoutHash = hash(checkout);
    entry.checkoutExpires = now + checkoutSeconds * 1000;
    return ok({ ok: true }, true, [setDevice(device, deviceSeconds), setCheckout(checkout, checkoutSeconds)]);
  }
  if (action === 'lock') {
    delete entry.checkoutHash;
    delete entry.checkoutExpires;
    return ok({ ok: true }, true, [setCheckout('', 0)]);
  }
  const checkout = cookieToken(req, checkoutCookie);
  if (!checkout || !(entry.checkoutExpires > now) || hash(checkout) !== entry.checkoutHash) return fail(401, 'Unlock this register');
  return ok({ accountId: entry.accountId, branchId: entry.branchId, registerName: entry.name, registerId: entry.id, registerRole: entry.role ?? 'cashier' });
}

async function sendRegisterResult(result, req, res, send, secure, includeQr) {
  if (result.cookies) res.setHeader('Set-Cookie', result.cookies);
  const { value } = result;
  if (includeQr && value.code) {
    const url = new URL('/manage', `${secure ? 'https' : 'http'}://${req.headers.host}`);
    url.hash = `pair=${value.code}`;
    return send(res, result.status, { ...value, qr: await QRCode.toDataURL(url.href, { width: 240, margin: 2 }) });
  }
  return send(res, result.status, value);
}

const registerActions = { 'GET status': 'status', 'POST pair': 'pair', 'POST unlock': 'unlock', 'POST lock': 'lock' };
const ownerRegisterActions = { 'GET registers': 'list', 'POST registers/approve': 'approve', 'POST registers/disconnect': 'disconnect', 'POST registers/reset-pin': 'reset-pin', 'PATCH registers/device': 'edit' };
const registerRoutes = new Set(['GET state', 'GET session', 'GET promptpay', 'POST sales', 'POST usage']);
const tableActions = new Set(['open', 'order', 'guests', 'combine', 'move', 'close']);
function canUseRegisterRoute(method, route, input, role) {
  if (registerRoutes.has(`${method} ${route}`)) return true;
  const table = /^tables\/\d+$/.test(route);
  if (method === 'PATCH' && table && tableActions.has(input?.action)) return true;
  if (role !== 'manager' && role !== 'owner') return false;
  if ((method === 'POST' && /^stock\/\d+\/restock$/.test(route)) || (method === 'PATCH' && /^stock\/\d+$/.test(route))) return true;
  if (role !== 'owner') return false;
  return (method === 'POST' && ['stock', 'products', 'products/import', 'promotions', 'expenses', 'tables'].includes(route))
    || (method === 'PUT' && ['tables/grid'].includes(route))
    || (method === 'PUT' && /^(products|promotions|expenses)\/\d+$/.test(route))
    || (method === 'PATCH' && (table || /^(products|promotions|sales)\/\d+$/.test(route)))
    || (method === 'DELETE' && (table || /^(stock|products|promotions|expenses)\/\d+$/.test(route)));
}

module.exports = { shopSales, shopOverview, renameShop, branchList, branchState, saveBranch, saveBranchDetails, archiveBranch, disconnectBranchDevices, pairedRegisterAccount, registerOwnerAccount, registerMutation, sendRegisterResult, registerActions, ownerRegisterActions, canUseRegisterRoute };
