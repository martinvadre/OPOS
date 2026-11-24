const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { expenseMutation } = require('../expenses');

test('expenses validate dates and money, retry safely, edit, and remove', () => {
  const data = {};
  const input = { requestId: crypto.randomUUID(), date: '2026-11-07', category: ' Gas ', description: 'Refill', amount: 25000 };
  for (const invalid of [{ date: '2026-02-30' }, { amount: -1 }, { amount: 1.5 }, { category: '' }, { description: 'x'.repeat(201) }]) {
    assert.equal(expenseMutation(data, 'expenses', 'POST', { ...input, ...invalid }).status, 400);
  }
  assert.equal(expenseMutation(data, 'expenses', 'POST', input).status, 201);
  assert.equal(expenseMutation(data, 'expenses', 'POST', input).status, 200);
  assert.equal(data.expenses.length, 1);
  assert.equal(data.expenses[0].category, 'Gas');
  assert.equal(expenseMutation(data, 'expenses/1', 'PUT', { ...input, amount: 20000 }).status, 200);
  assert.equal(data.expenses[0].amount, 20000);
  assert.equal(expenseMutation(data, 'expenses/1', 'DELETE', {}).status, 200);
  assert.equal(data.expenses[0].active, false);
  assert.equal(expenseMutation(data, 'expenses', 'POST', input).status, 200);
  assert.equal(data.expenses.length, 1);
});
