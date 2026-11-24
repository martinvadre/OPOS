const { test } = require('node:test');
const assert = require('node:assert/strict');
const { promotionFields, validPromotion, promotionProductsAvailable, promotionDiscount } = require('../promotion');

test('promotion category scopes validate, normalize, and replace previous item scopes', () => {
  const base = { name: 'Special', effects: [{ type: 'fixed', value: 500 }] };
  assert.equal(validPromotion({ ...base, categories: [' Drinks ', ''] }), true);
  assert.deepEqual(promotionFields({ ...base, categories: [' Drinks ', ''] }).categories, ['Drinks', '']);
  assert.equal(promotionFields({ ...base, categories: null }).productIds, null);
  for (const categories of [[], ['Drinks', ' Drinks '], [1], {}, ['x'.repeat(61)]]) assert.equal(validPromotion({ ...base, categories }), false);
  assert.equal(validPromotion({ ...base, categories: ['Drinks'], productIds: [1] }), false);
  assert.equal(validPromotion({ ...base, categories: null, productIds: [1] }), false);
  assert.equal(validPromotion({ ...base, productIds: [1] }), true);
});

test('category discounts cover matching items, free add-ons and uncategorized items while legacy scopes stay intact', () => {
  const items = [
    { id: 1, category: 'Drinks', price: 5000, quantity: 2, addons: [{ name: 'Cream cheese', price: 500 }] },
    { id: 2, category: 'Desserts', price: 4000, quantity: 1, addons: [{ name: 'Cream cheese', price: 500 }] },
    { id: 3, price: 1000, quantity: 1, addons: [] },
  ];
  assert.equal(promotionDiscount({ categories: ['Drinks'], effects: [{ type: 'fixed', value: 500 }] }, items), 500);
  assert.equal(promotionDiscount({ categories: ['Drinks'], effects: [{ type: 'percent', value: 10 }] }, items), 1000);
  assert.equal(promotionDiscount({ categories: ['Drinks'], effects: [{ type: 'free_addon', addonName: 'Cream cheese' }, { type: 'fixed', value: 500 }] }, items), 1000);
  assert.equal(promotionDiscount({ categories: [''], effects: [{ type: 'percent', value: 10 }] }, items), 100);
  assert.equal(promotionDiscount({ productIds: [2], effects: [{ type: 'percent', value: 10 }] }, items), 400);
  assert.equal(promotionDiscount({ categories: ['Missing'], effects: [{ type: 'fixed', value: 500 }] }, items), 0);
  const products = items.map(item => ({ ...item, active: true }));
  assert.equal(promotionProductsAvailable({ categories: ['Drinks'], effects: [{ type: 'free_addon', addonName: 'Cream cheese' }] }, products), true);
  assert.equal(promotionProductsAvailable({ categories: ['Drinks'], effects: [{ type: 'fixed', value: 500 }] }, products.map(product => ({ ...product, hidden: true }))), false);
  assert.equal(promotionProductsAvailable({ categories: ['Missing'], effects: [{ type: 'fixed', value: 500 }] }, products), false);
});

test('buy two get one frees one cheapest eligible base item and charges add-ons', () => {
  const promotion = { name: 'Three drinks', categories: ['Drinks'], effects: [{ type: 'buy_two_get_one' }] };
  assert.equal(validPromotion(promotion), true);
  assert.deepEqual(promotionFields(promotion).effects, [{ type: 'buy_two_get_one' }]);
  const items = [
    { id: 1, category: 'Drinks', price: 5500, quantity: 2, addons: [{ name: 'Cheese', price: 500 }] },
    { id: 2, category: 'Drinks', price: 4000, quantity: 1, addons: [{ name: 'Cheese', price: 500 }] },
    { id: 3, category: 'Desserts', price: 1000, quantity: 1 },
  ];
  assert.equal(promotionDiscount(promotion, items), 3500);
  assert.equal(promotionDiscount(promotion, [items[0], items[2]]), 0);
  assert.equal(promotionDiscount(promotion, [{ ...items[0], quantity: 6 }]), 5000);
  assert.equal(promotionDiscount({ ...promotion, effects: [...promotion.effects, { type: 'fixed', value: 500 }] }, items), 4000);
  assert.equal(promotionDiscount({ ...promotion, effects: [{ type: 'fixed', value: 500 }, ...promotion.effects] }, [items[0]]), 0);
});

test('promotion limits validate and usage is calculated from saved sales', () => {
  const { promotionsWithUsage } = require('../promotion');
  const base = { id: 1, name: 'Prize', effects: [{ type: 'fixed', value: 1000 }] };
  assert.equal(validPromotion({ ...base, usageLimit: 16 }), true);
  assert.equal(validPromotion({ ...base, usageLimit: null }), true);
  for (const usageLimit of [0, -1, 1.5, '16', 1000001]) assert.equal(validPromotion({ ...base, usageLimit }), false);
  assert.equal(promotionFields({ ...base, usageLimit: 16 }).usageLimit, 16);
  assert.equal(Object.hasOwn(promotionFields(base), 'usageLimit'), false);
  assert.deepEqual(promotionsWithUsage({ promotions: [base], sales: [{ promotion: { id: 1 } }, { promotion: null }, { promotion: { id: 2 } }] }), [{ ...base, usedCount: 1 }]);
});

test('only completed checkouts consume a limited promotion and retries do not consume it again', () => {
  const { recordSale } = require('../sales');
  const crypto = require('node:crypto');
  const data = {
    products: [{ id: 1, active: true, name: 'Tea', price: 5000, addons: [] }],
    sales: [],
    promotions: [{ id: 1, active: true, name: 'Prize', usageLimit: 16, effects: [{ type: 'fixed', value: 1000 }] }],
  };
  const order = { requestId: crypto.randomUUID(), payment: 'cash', received: 4000, promotionId: 1, items: [{ id: 1, quantity: 1, addons: [] }] };
  assert.equal(recordSale(data, { ...order, received: 0 }).status, 409);
  assert.equal(data.sales.length, 0);
  data.products.push({ id: 2, active: true, name: 'Free water', price: 0, addons: [] });
  assert.equal(recordSale(data, { ...order, items: [{ id: 2, quantity: 1, addons: [] }] }).status, 409);
  assert.equal(data.sales.length, 0);
  assert.equal(recordSale(data, order).status, 201);
  assert.equal(recordSale(data, order).status, 200);
  assert.equal(data.sales.length, 1);
  for (let i = 1; i < 16; i++) assert.equal(recordSale(data, { ...order, requestId: crypto.randomUUID() }).status, 201);
  assert.equal(recordSale(data, { ...order, requestId: crypto.randomUUID() }).status, 409);
  assert.equal(data.sales.length, 16);
  assert.equal(recordSale(data, order).status, 200);
});
