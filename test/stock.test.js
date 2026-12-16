const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stockMutation, deductStock, stockWithPacks } = require('../stock');

test('current stock groups matching packs across purchases and deducts open stock before smaller packs', () => {
  const data = { stock: [], products: [] };
  const first = stockMutation(data, 'stock', { name: 'Milk', unit: 'ml', packSize: 4000, packCount: 1, cost: 10000 });
  const item = first.value;
  assert.equal(first.status, 201);
  assert.equal(stockMutation(data, 'stock/1/restock', { packSize: 2000, packCount: 2, cost: 10000 }).status, 200);
  assert.equal(item.quantity, 8000);
  assert.deepEqual(item.packs, [{ packSize: 4000, packCount: 1 }, { packSize: 2000, packCount: 2 }]);

  deductStock(data, new Map([[1, 500]]));
  assert.equal(item.quantity, 7500);
  assert.deepEqual(item.packs, [{ packSize: 4000, packCount: 1 }, { packSize: 2000, packCount: 1 }]);
  deductStock(data, new Map([[1, 1000]]));
  assert.equal(item.quantity, 6500);
  assert.deepEqual(item.packs, [{ packSize: 4000, packCount: 1 }, { packSize: 2000, packCount: 1 }]);
  deductStock(data, new Map([[1, 500]]));
  assert.equal(item.quantity, 6000);
  assert.equal(stockMutation(data, 'stock/1/restock', { packSize: 2000, packCount: 1, cost: 0 }).status, 200);
  assert.equal(item.quantity, 8000);
  assert.deepEqual(item.packs, [{ packSize: 4000, packCount: 1 }, { packSize: 2000, packCount: 2 }]);
});

test('legacy quantities stay ungrouped and stock corrections preserve known packs when possible', () => {
  const item = { id: 1, name: 'Milk', unit: 'ml', quantity: 3000, unitCost: 1, lastPurchase: { quantity: 4000, cost: 4000 } };
  const data = { stock: [item], products: [] };
  assert.equal(stockMutation(data, 'stock/1/restock', { packSize: 2000, packCount: 2, cost: 4000 }).status, 200);
  assert.equal(item.quantity, 7000);
  assert.deepEqual(item.packs, [{ packSize: 2000, packCount: 2 }]);
  const edit = { name: item.name, unit: item.unit };
  assert.equal(stockMutation(data, 'stock/1', { ...edit, quantity: 6000, expectedQuantity: 7000 }).status, 200);
  assert.deepEqual(item.packs, [{ packSize: 2000, packCount: 2 }]);
  assert.equal(stockMutation(data, 'stock/1', { ...edit, quantity: 3000, expectedQuantity: 7000 }).status, 409);
  assert.equal(item.quantity, 6000);
  assert.equal(stockMutation(data, 'stock/1', { ...edit, quantity: 3000, expectedQuantity: 6000 }).status, 200);
  assert.deepEqual(item.packs, [{ packSize: 2000, packCount: 1 }]);
  assert.equal(stockMutation(data, 'stock/1', { ...edit, quantity: 5000, expectedQuantity: 3000 }).status, 200);
  assert.deepEqual(item.packs, [{ packSize: 2000, packCount: 1 }]);
});

test('negative balances consume incoming packs and decimal pack sizes avoid rounding up extra packs', () => {
  const data = { stock: [], products: [] };
  const item = stockMutation(data, 'stock', { name: 'Milk', unit: 'ml', packSize: 2000, packCount: 1, cost: 1000 }).value;
  deductStock(data, new Map([[1, 2500]]));
  assert.equal(item.quantity, -500);
  assert.deepEqual(item.packs, []);
  stockMutation(data, 'stock/1/restock', { packSize: 2000, packCount: 2, cost: 1000 });
  assert.equal(item.quantity, 3500);
  assert.deepEqual(item.packs, [{ packSize: 2000, packCount: 1 }]);

  const fractional = stockMutation(data, 'stock', { name: 'Small portions', unit: 'oz', packSize: 0.01, packCount: 20, cost: 100 }).value;
  deductStock(data, new Map([[fractional.id, 0.14]]));
  assert.equal(fractional.quantity, 0.06);
  assert.deepEqual(fractional.packs, [{ packSize: 0.01, packCount: 6 }]);
});


test('previous stock recovers only the saved latest packs and displays them immediately', () => {
  const first = { id: 1, name: 'Milk', unit: 'ml', quantity: 4000, unitCost: 1, lastPurchase: { quantity: 4000, cost: 4000, packSize: 2000, packCount: 2 } };
  const partial = { ...first, id: 2, quantity: 3500 };
  const restocked = { ...first, id: 3, quantity: 10000 };
  const tracked = { ...first, id: 4, packs: [] };
  const data = { stock: [first, partial, restocked, tracked], products: [] };
  const result = stockWithPacks(data);
  assert.deepEqual(result[0].packs, [{ packSize: 2000, packCount: 2 }]);
  assert.deepEqual(result[1].packs, [{ packSize: 2000, packCount: 1 }]);
  assert.deepEqual(result[2].packs, [{ packSize: 2000, packCount: 2 }]);
  assert.deepEqual(result[3].packs, []);
  assert.equal(first.packs, undefined);

  stockMutation(data, 'stock/1/restock', { packSize: 4000, packCount: 1, cost: 4000 });
  assert.equal(first.quantity, 8000);
  assert.deepEqual(first.packs, [{ packSize: 2000, packCount: 2 }, { packSize: 4000, packCount: 1 }]);
  deductStock(data, new Map([[1, 8000]]));
  assert.equal(first.quantity, 0);
  assert.deepEqual(first.packs, []);
  stockMutation(data, 'stock/1/restock', { packSize: 1000, packCount: 3, cost: 3000 });
  assert.equal(first.quantity, 3000);
  assert.deepEqual(first.packs, [{ packSize: 1000, packCount: 3 }]);
});

test('deductions persist recovered packs without counting the latest purchase again', () => {
  const item = { id: 1, quantity: 4000, lastPurchase: { packSize: 2000, packCount: 2, quantity: 4000 } };
  const data = { stock: [item] };
  deductStock(data, new Map([[1, 500]]));
  assert.deepEqual(item.packs, [{ packSize: 2000, packCount: 1 }]);
  deductStock(data, new Map([[1, 500]]));
  assert.equal(item.quantity, 3000);
  assert.deepEqual(stockWithPacks(data)[0].packs, [{ packSize: 2000, packCount: 1 }]);
});

test('selected add-on recipes contribute stock usage and snapshot costs before prices change', () => {
  const { recordSale } = require('../sales');
  const { validProductRecipes } = require('../stock');
  const crypto = require('node:crypto');
  const data = { stock: [
    { id: 1, name: 'Tea leaves', unit: 'g', quantity: 100, unitCost: 20, packs: [], lastPurchase: { quantity: 100, cost: 2000 } },
    { id: 2, name: 'Cream cheese', category: 'Add-on', unit: 'g', quantity: 100, unitCost: 50, packs: [], lastPurchase: { quantity: 100, cost: 5000 } },
  ], products: [{ id: 1, name: 'Tea', active: true, price: 4500, recipe: [{ stockId: 1, quantity: 5 }], addons: [{ name: 'Cheese', price: 1000, recipe: [{ stockId: 2, quantity: 10 }] }] }], sales: [] };
  assert.equal(validProductRecipes(data, data.products[0]), true);
  assert.equal(validProductRecipes(data, { ...data.products[0], addons: [{ name: 'Cheese', price: 1000, recipe: [{ stockId: 999, quantity: 1 }] }] }), false);
  const order = { requestId: crypto.randomUUID(), payment: 'cash', received: 11000, items: [{ id: 1, quantity: 2, addons: [0] }] };
  assert.equal(recordSale(data, order).status, 201);
  assert.equal(recordSale(data, order).status, 200);
  assert.deepEqual(data.stock.map(item => item.quantity), [90, 80]);
  assert.equal(data.sales[0].items[0].cost, 1200);
  assert.equal(stockMutation(data, 'stock/2', { name: 'Cream cheese', unit: 'ml' }).status, 409);
  stockMutation(data, 'stock/1/restock', { quantity: 100, cost: 4000 });
  assert.equal(data.sales[0].items[0].cost, 1200);
});

test('stock categories save, trim, edit, clear, and survive restocks or older requests', () => {
  const data = { products: [] };
  const input = { name: 'Milk', category: ' Dairy ', unit: 'ml', packSize: 2000, packCount: 1, cost: 10000 };
  const item = stockMutation(data, 'stock', input).value;
  assert.equal(item.category, 'Dairy');
  assert.equal(stockMutation(data, 'stock/1', { name: 'Milk', unit: 'ml', category: ' Ingredients ' }).status, 200);
  assert.equal(item.category, 'Ingredients');
  stockMutation(data, 'stock/1/restock', { packSize: 1000, packCount: 2, cost: 10000 });
  assert.equal(item.category, 'Ingredients');
  stockMutation(data, 'stock/1', { name: 'Milk', unit: 'ml' });
  assert.equal(item.category, 'Ingredients');
  const before = structuredClone(item);
  for (const category of [null, 123, [], 'x'.repeat(61)]) {
    assert.equal(stockMutation(data, 'stock/1', { name: 'Milk', unit: 'ml', category }).status, 400);
    assert.equal(stockMutation({ products: [] }, 'stock', { ...input, category }).status, 400);
  }
  assert.deepEqual(item, before);
  assert.equal(stockMutation(data, 'stock/1', { name: 'Milk', unit: 'ml', category: '' }).status, 200);
  assert.equal(item.category, '');
  const legacy = stockMutation(data, 'stock', { name: 'Cups', unit: 'pcs', quantity: 50, cost: 10000 }).value;
  assert.equal(legacy.category, '');
});


test('add-on recipes only accept Add-on stock, including preserved recipes on older updates', () => {
  const { validProductRecipes, addonsLinkedToAddonStock, addonLinkError } = require('../stock');
  const data = { stock: [{ id: 1, category: 'Ingredient', unit: 'g' }, { id: 2, category: 'Add-on', unit: 'g' }, { id: 3, category: 'Supply', unit: 'pcs' }] };
  const product = { recipe: [{ stockId: 1, quantity: 5 }], addons: [{ name: 'Cheese', price: 1000, recipe: [{ stockId: 2, quantity: 10 }] }] };
  assert.equal(addonLinkError, 'Link each add-on to a stock item in the Add-on category');
  assert.equal(validProductRecipes(data, product), true);
  assert.equal(addonsLinkedToAddonStock(data, { addons: [] }), true);
  assert.equal(validProductRecipes(data, { recipe: [], addons: [] }), true);
  for (const stockId of [1, 3]) {
    const unlinked = { ...product, addons: [{ ...product.addons[0], recipe: [{ stockId, quantity: 1 }] }] };
    assert.equal(validProductRecipes(data, unlinked), false);
    assert.equal(addonsLinkedToAddonStock(data, unlinked), false);
  }
  for (const addons of [[{ name: 'Cheese', price: 1000, recipe: [] }], [{ name: 'Syrup', price: 500 }], [{ name: 'Cheese', price: 1000, recipe: [{ stockId: 999, quantity: 1 }] }]]) {
    assert.equal(validProductRecipes(data, { ...product, addons }), false);
    assert.equal(addonsLinkedToAddonStock(data, { addons }), false);
  }
  const oldUpdate = { addons: [{ name: 'Cheese', price: 1500 }] };
  assert.equal(validProductRecipes(data, oldUpdate, product), true);
  assert.equal(addonsLinkedToAddonStock(data, oldUpdate, product), true);
  data.stock[1].category = 'Ingredient';
  assert.equal(validProductRecipes(data, oldUpdate, product), false);
  assert.equal(addonsLinkedToAddonStock(data, oldUpdate, product), false);
  data.stock[1].category = ' add-on ';
  assert.equal(addonsLinkedToAddonStock(data, oldUpdate, product), true);
});

test('ingredient density persists and display units do not alter canonical recipe quantities', () => {
  const { validRecipe, recipeUnitCost } = require('../stock');
  const data = { products: [] };
  const item = stockMutation(data, 'stock', { name: 'Condensed milk', unit: 'g', density: 1.25, packSize: 1000, packCount: 1, cost: 10000 }).value;
  assert.equal(item.density, 1.25);
  const recipe = [{ stockId: item.id, quantity: 25, displayUnit: 'ml' }];
  assert.equal(validRecipe(data, recipe), true);
  assert.equal(recipeUnitCost(data, recipe), 250);
  assert.equal(validRecipe(data, [{ ...recipe[0], displayUnit: 'pcs' }]), false);
  assert.equal(validRecipe(data, [{ ...recipe[0], displayUnit: 'invalid' }]), false);
  for (const density of [0, -1, 1001, '1.25']) {
    assert.equal(stockMutation(data, 'stock/1', { name: item.name, unit: 'g', density }).status, 400);
  }
  assert.equal(item.density, 1.25);
  stockMutation(data, 'stock/1', { name: item.name, unit: 'g' });
  assert.equal(item.density, 1.25);
  stockMutation(data, 'stock/1', { name: item.name, unit: 'g', density: null });
  assert.equal(item.density, null);
  assert.equal(recipeUnitCost(data, recipe), 250);
});

test('stock removal unlinks menu and add-on recipes across shared inventory while preserving sales', () => {
  const { removeStockItem } = require('../stock');
  const ingredient = { stockId: 1, quantity: 2 };
  const other = { stockId: 2, quantity: 1 };
  const sales = [{ items: [{ cost: 100 }] }];
  const data = {
    stock: [{ id: 1 }, { id: 2 }],
    branches: [{ stock: [{ id: 1 }, { id: 2 }] }],
    products: [{ recipe: [ingredient, other], addons: [{ recipe: [ingredient] }] }],
    sales: structuredClone(sales),
  };
  assert.equal(removeStockItem(data, 1).status, 200);
  assert.deepEqual(data.stock, [{ id: 2 }]);
  assert.deepEqual(data.branches[0].stock, [{ id: 2 }]);
  assert.deepEqual(data.products, [{ recipe: [other], addons: [{ recipe: [] }] }]);
  assert.deepEqual(data.sales, sales);
});
