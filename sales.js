const { effectsOf, promotionDiscount } = require('./promotion');
const { tableForSale, releaseTable, validItems } = require('./tables');
const { deductStock, recipeUnitCost } = require('./stock');
const { validPaymentCode, paymentAvailable, manualPayments } = require('./payment-methods');

function validSale(order) {
  return order && typeof order.requestId === 'string' && /^[a-f0-9-]{36}$/.test(order.requestId)
    && validPaymentCode(order.payment) && validItems(order.items) && order.items.length > 0
    && (order.payment !== 'cash' || (Number.isSafeInteger(order.received) && order.received >= 0))
    && (order.promotionId == null || Number.isSafeInteger(order.promotionId))
    && order.discount === undefined;
}

function recordSale(data, order, promptpayId, promotionSales = data.sales) {
  const previous = data.sales.find(s => s.requestId === order.requestId);
  if (previous) return { status: 200, value: { id: previous.id, total: previous.total } };
  if (!paymentAvailable(data, promptpayId, order.payment)) return { status: 409, value: { error: 'Payment method unavailable. Refresh and try again.' } };
  const tableResult = tableForSale(data, order);
  if (tableResult.status) return tableResult;
  const table = tableResult.table;
  const items = [];
  const usage = new Map();
  for (const item of order.items) {
    const p = data.products.find(p => p.id === item.id && p.active);
    if (!p || p.hidden || item.addons.some(index => index >= (p.addons || []).length)) return { status: 409, value: { error: 'Product or add-on unavailable. Refresh and try again.' } };
    const addons = item.addons.map(index => p.addons[index]);
    const recipes = [p.recipe, ...addons.map(addon => addon.recipe)];
    for (const recipe of recipes) {
      for (const line of recipe || []) {
        usage.set(line.stockId, (usage.get(line.stockId) || 0) + line.quantity * item.quantity);
      }
    }
    const costs = recipes.map(recipe => recipeUnitCost(data, recipe));
    const totalCost = costs.some(value => value === null) ? null : Math.round(costs.reduce((sum, value) => sum + value, 0) * item.quantity);
    const cost = Number.isSafeInteger(totalCost) ? totalCost : null;
    items.push({ id: p.id, name: p.name, category: p.category || '', price: p.price + addons.reduce((sum, addon) => sum + addon.price, 0), quantity: item.quantity, addons, cost });
  }
  const subtotal = items.reduce((n, p) => n + p.price * p.quantity, 0);
  const promotion = order.promotionId == null ? null : (data.promotions || []).find(p => p.id === order.promotionId && p.active !== false && !p.hidden);
  if (order.promotionId != null && !promotion) return { status: 409, value: { error: 'Promotion unavailable. Refresh and try again.' } };
  if (promotion?.usageLimit != null && promotionSales.filter(sale => !sale.voidedAt && sale.promotion?.id === promotion.id).length >= promotion.usageLimit) {
    return { status: 409, value: { error: 'Promotion has no uses remaining. Choose another promotion.' } };
  }
  const discount = promotionDiscount(promotion, items);
  if (promotion && discount === 0 && effectsOf(promotion).some(effect => effect.type === 'buy_two_get_one')) {
    return { status: 409, value: { error: 'Add at least 3 eligible items to use this promotion.' } };
  }
  if (!Number.isSafeInteger(subtotal) || discount > subtotal || ((promotion?.categories || promotion?.productIds || promotion?.usageLimit != null) && discount === 0) || (order.payment === 'promptpay' && discount === subtotal)) return { status: 409, value: { error: 'Invalid discount' } };
  const total = subtotal - discount;
  if (order.payment === 'cash' && order.received < total) return { status: 409, value: { error: 'Insufficient payment' } };
  const id = data.sales.reduce((max, sale) => Math.max(max, sale.id), 0) + 1;
  data.sales.push({ id, table: table ? { id: table.id, name: table.name, guests: table.guests } : null, requestId: order.requestId, date: new Date().toISOString(), subtotal, discount, promotion: promotion ? { id: promotion.id, name: promotion.name, effects: effectsOf(promotion), categories: promotion.categories ?? null, productIds: promotion.productIds ?? null } : null, total, payment: order.payment, received: order.payment === 'cash' ? order.received : null, items });
  deductStock(data, usage);
  releaseTable(table);
  return { status: 201, value: { id, total }, save: true };
}

function editSale(data, id, input) {
  const fail = (status, error) => ({ status, value: { error } });
  const sale = data.sales.find(sale => sale.id === id);
  if (!sale) return fail(404, 'Sale not found');
  if (sale.voidedAt || (sale.editedAt ?? null) !== input?.editedAt) {
    return fail(409, 'Sale changed. Refresh and try again.');
  }

  if (input.action === 'void') {
    sale.voidedAt = new Date().toISOString();
  } else if (input.action === 'payment' && validPaymentCode(input.payment)) {
    if (sale.payment === input.payment) return { status: 200, value: { ok: true } };
    if (input.payment.startsWith('manual:') && !manualPayments(data).includes(input.payment.slice(7))) {
      return fail(400, 'Unknown payment method');
    }
    sale.originalPayment ??= { method: sale.payment, received: sale.received ?? null };
    sale.payment = input.payment;
    sale.received = null;
  } else {
    return fail(400, 'Invalid sale edit');
  }

  sale.editedAt = new Date().toISOString();
  return { status: 200, value: { ok: true }, save: true };
}

module.exports = { validSale, recordSale, editSale };
