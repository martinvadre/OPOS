const units = ['pcs', 'ml', 'g', 'oz'];
const fail = (status, error) => ({ status, value: { error } });
const roundQuantity = value => Math.round(value * 1000) / 1000;
const validQuantity = (value, max) => Number.isFinite(value) && value > 0 && value <= max && value === roundQuantity(value);

function stockPacks(item) {
  if (Array.isArray(item.packs)) return item.packs;
  const purchase = item.lastPurchase;
  if (!purchase?.packSize || !Number.isSafeInteger(purchase.packCount)) return [];
  const count = Math.min(purchase.packCount, Math.floor(Math.round(Math.max(0, item.quantity) * 1000) / Math.round(purchase.packSize * 1000)));
  return count > 0 ? [{ packSize: purchase.packSize, packCount: count }] : [];
}

function stockWithPacks(data) {
  return (data.stock || []).map(item => ({ ...item, packs: stockPacks(item) }));
}

function setStockQuantity(item, quantity) {
  let remaining = roundQuantity(Math.max(0, item.quantity) - Math.max(0, quantity));
  const packs = stockPacks(item);
  const packedQuantity = packs.reduce((sum, pack) => sum + pack.packSize * pack.packCount, 0);
  const ungroupedQuantity = Math.max(0, roundQuantity(Math.max(0, item.quantity) - packedQuantity));
  remaining = Math.max(0, roundQuantity(remaining - ungroupedQuantity));
  // Use open or ungrouped stock first, then open the smallest packs.
  for (const pack of [...packs].sort((a, b) => a.packSize - b.packSize)) {
    const opened = Math.min(pack.packCount, Math.ceil(Math.round(remaining * 1000) / Math.round(pack.packSize * 1000)));
    pack.packCount -= opened;
    remaining = Math.max(0, roundQuantity(remaining - opened * pack.packSize));
  }
  item.packs = packs.filter(pack => pack.packCount > 0);
  item.quantity = quantity;
}

function validRecipe(data, recipe) {
  if (recipe === undefined) return true;
  if (!Array.isArray(recipe) || recipe.length > 50) return false;
  const stock = new Map((data.stock || []).map(item => [item.id, item]));
  const seen = new Set();
  for (const line of recipe) {
    if (!line || !stock.has(line.stockId) || seen.has(line.stockId) || !validQuantity(line.quantity, 100000)) return false;
    const item = stock.get(line.stockId);
    if (line.displayUnit !== undefined && (!units.includes(line.displayUnit) || ((item.unit === 'pcs') !== (line.displayUnit === 'pcs')))) return false;
    if (item.unit === 'pcs' && !Number.isInteger(line.quantity)) return false;
    seen.add(line.stockId);
  }
  return true;
}

const addonLinkError = 'Link each add-on to a stock item in the Add-on category';

function addonRecipe(addon, current) {
  if (addon?.recipe !== undefined) return addon.recipe;
  const name = typeof addon?.name === 'string' ? addon.name.trim().toLowerCase() : '';
  return current?.addons?.find(saved => saved.name.toLowerCase() === name)?.recipe;
}

function addonLinkedToAddonStock(data, recipe) {
  return Array.isArray(recipe) && recipe.length > 0 && recipe.every(line => (data.stock || []).find(item => item.id === line.stockId)?.category?.trim().toLowerCase() === 'add-on');
}

function addonsLinkedToAddonStock(data, product, current) {
  return Array.isArray(product?.addons) && product.addons.every(addon => addonLinkedToAddonStock(data, addonRecipe(addon, current)));
}

function validProductRecipes(data, product, current) {
  const base = product.recipe === undefined ? current?.recipe : product.recipe;
  return validRecipe(data, base) && product.addons.every(addon => {
    const recipe = addonRecipe(addon, current);
    return validRecipe(data, recipe) && addonLinkedToAddonStock(data, recipe);
  });
}

function recipeUnitCost(data, recipe) {
  if (!recipe?.length) return null;
  let total = 0;
  for (const line of recipe) {
    const item = (data.stock || []).find(item => item.id === line.stockId);
    if (!item || !Number.isFinite(item.unitCost)) return null;
    total += item.unitCost * line.quantity;
  }
  return total;
}

function removeStockItem(data, id) {
  const stock = data.stock || [];
  if (!stock.some(item => item.id === id)) return fail(404, 'Stock item not found');
  for (const product of data.products || []) {
    for (const entry of [product, ...(product.addons || [])]) {
      if (entry.recipe) entry.recipe = entry.recipe.filter(line => line.stockId !== id);
    }
  }

  data.lastStockId = Math.max(data.lastStockId || 0, id);
  data.stock = stock.filter(item => item.id !== id);
  for (const branch of data.branches || []) {
    branch.stock = (branch.stock || []).filter(item => item.id !== id);
  }
  return { status: 200, value: { ok: true }, save: true };
}

function stockMutation(data, route, input, sharedItems = false) {
  const stock = data.stock || [];
  if (input?.category !== undefined && (typeof input.category !== 'string' || input.category.trim().length > 60)) {
    return fail(400, 'Enter a stock category of up to 60 characters');
  }
  if (input?.density != null && (!Number.isFinite(input.density) || input.density < 0.001 || input.density > 1000)) {
    return fail(400, 'Enter a density between 0.001 and 1,000 g/ml');
  }
  const edit = /^stock\/(\d+)$/.exec(route);
  if (edit) {
    const item = stock.find(entry => entry.id === Number(edit[1]));
    if (!item) return fail(404, 'Stock item not found');
    if (sharedItems) {
      input = { name: item.name, unit: item.unit, quantity: input?.quantity, expectedQuantity: input?.expectedQuantity };
    }
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const unit = input?.unit;
    if (!name || name.length > 100 || !units.includes(unit)) return fail(400, 'Enter a stock name and unit');
    if (stock.some(entry => entry !== item && entry.name.toLowerCase() === name.toLowerCase())) return fail(409, 'Stock item already exists');
    if (unit !== item.unit && (data.products || []).some(product => product.active && [product.recipe || [], ...(product.addons || []).map(addon => addon.recipe || [])].some(recipe => recipe.some(line => line.stockId === item.id)))) {
      return fail(409, 'Remove this item from its recipes before changing its unit');
    }
    const quantity = input.quantity === undefined ? item.quantity : input.quantity;
    if (input.quantity !== undefined && input.expectedQuantity !== item.quantity) return fail(409, 'Stock quantity changed. Reopen the item and try again.');
    if (!Number.isFinite(quantity) || Math.abs(quantity) > 1000000000 || quantity !== roundQuantity(quantity)) return fail(400, 'Enter a valid stock quantity');
    if (unit === 'pcs' && [quantity, item.lastPurchase.quantity, item.lastPurchase.packSize ?? 1].some(value => !Number.isInteger(value))) {
      return fail(400, 'Enter a whole number of pieces');
    }
    setStockQuantity(item, quantity);
    Object.assign(item, { name, unit, ...(input.density !== undefined || unit === 'pcs' ? { density: unit === 'pcs' ? null : input.density } : {}), ...(input.category !== undefined ? { category: input.category.trim() } : {}) });
    return { status: 200, value: item, save: true };
  }
  const hasPacks = input?.packSize !== undefined || input?.packCount !== undefined;
  if (hasPacks && (!validQuantity(input.packSize, 1000000000) || !Number.isSafeInteger(input.packCount) || input.packCount < 1)) {
    return fail(400, 'Enter a valid pack size and whole number of packs');
  }
  const quantity = hasPacks ? roundQuantity(input.packSize * input.packCount) : input?.quantity;
  if (!validQuantity(quantity, 1000000000) || !Number.isSafeInteger(input.cost) || input.cost < 0 || input.cost > 100000000) {
    return fail(400, 'Enter a valid stock quantity and purchase cost');
  }

  const { cost } = input;
  const lastPurchase = { quantity, cost };
  if (hasPacks) Object.assign(lastPurchase, { packSize: input.packSize, packCount: input.packCount });
  const pieces = hasPacks ? input.packSize : quantity;
  if (route === 'stock') {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 100 || !units.includes(input.unit)) return fail(400, 'Enter a stock name and unit');
    if (stock.some(item => item.name.toLowerCase() === name.toLowerCase())) return fail(409, 'Stock item already exists');
    if (input.unit === 'pcs' && !Number.isInteger(pieces)) return fail(400, 'Enter a whole number of pieces');
    const item = {
      id: stock.reduce((max, item) => Math.max(max, item.id), data.lastStockId || 0) + 1,
      name, category: input.category?.trim() || '', unit: input.unit, density: input.unit === 'pcs' ? null : input.density ?? null, quantity, unitCost: cost / quantity, lastPurchase,
      packs: hasPacks ? [{ packSize: input.packSize, packCount: input.packCount }] : [],
    };
    data.stock = [...stock, item];
    return { status: 201, value: item, save: true };
  }

  const id = Number(/^stock\/(\d+)\/restock$/.exec(route)?.[1]);
  const item = stock.find(item => item.id === id);
  if (!item) return fail(404, 'Stock item not found');
  if (item.unit === 'pcs' && !Number.isInteger(pieces)) return fail(400, 'Enter a whole number of pieces');
  const onHand = Math.max(0, item.quantity);
  item.unitCost = (onHand * item.unitCost + cost) / (onHand + quantity);
  const nextQuantity = roundQuantity(item.quantity + quantity);
  item.packs = onHand > 0 ? stockPacks(item) : [];
  item.quantity = onHand + quantity;
  if (hasPacks) {
    const pack = item.packs.find(pack => pack.packSize === input.packSize);
    if (pack) pack.packCount += input.packCount;
    else item.packs.push({ packSize: input.packSize, packCount: input.packCount });
  }
  setStockQuantity(item, nextQuantity);
  item.lastPurchase = lastPurchase;
  return { status: 200, value: item, save: true };
}

function deductStock(data, usage) {
  for (const item of data.stock || []) {
    if (usage.has(item.id)) setStockQuantity(item, roundQuantity(item.quantity - usage.get(item.id)));
  }
}

module.exports = { validRecipe, stockMutation, removeStockItem, deductStock, stockWithPacks, validProductRecipes, addonsLinkedToAddonStock, addonLinkError, recipeUnitCost };
