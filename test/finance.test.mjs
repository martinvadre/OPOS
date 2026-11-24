import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeFinance, financeCsv } from '../src/finance.ts'

test('discounted order and menu profits reconcile to sales and preserve recorded costs', () => {
  const sales = [{
    id: 1, date: '2026-11-07T05:00:00Z', payment: 'cash', total: 8000,
    promotion: { categories: ['Drinks'] },
    items: [
      { id: 1, name: 'Tea', category: 'Drinks', price: 5000, quantity: 1, cost: 1200 },
      { id: 2, name: 'Cake', category: 'Desserts', price: 4000, quantity: 1, cost: 1500 },
    ],
  }]
  const result = summarizeFinance(sales, [], [])
  assert.equal(result.revenue, 8000)
  assert.equal(result.cost, 2700)
  assert.equal(result.grossProfit, 5300)
  assert.equal(result.estimated, false)
  assert.equal(result.menu.find(item => item.id === 1).revenue, 4000)
  assert.equal(result.menu.find(item => item.id === 2).revenue, 4000)
  assert.equal(result.menu.reduce((sum, item) => sum + item.revenue, 0), result.revenue)
  assert.equal(result.menu.reduce((sum, item) => sum + item.profit, 0), result.grossProfit)
  const csv = financeCsv(result, [{ id: 1, date: '2026-11-07', category: 'Gas', description: '', amount: 2000 }], '2026-11-07', '2026-11-07')
  assert.ok(csv.includes('"Summary","","2026-11-07 to 2026-11-07","","","80","27","20","33","Recorded"'))
})

test('legacy cost estimates include selected add-ons and missing recipes never become zero-cost profit', () => {
  const stock = [{ id: 1, unitCost: 20 }, { id: 2, unitCost: 50 }]
  const products = [{ id: 1, name: 'Tea', recipe: [{ stockId: 1, quantity: 5 }], addons: [{ name: 'Cheese', price: 1000, recipe: [{ stockId: 2, quantity: 10 }] }] }]
  const sales = [{ id: 1, date: '2026-11-07', payment: 'cash', total: 11000, items: [{ id: 1, name: 'Tea', price: 5500, quantity: 2, addons: [{ name: 'Cheese', price: 1000 }] }] }]
  const result = summarizeFinance(sales, products, stock)
  assert.equal(result.cost, 1200)
  assert.equal(result.estimated, true)
  assert.equal(result.grossProfit, 9800)
  const missing = summarizeFinance(sales, [{ ...products[0], addons: [] }], stock)
  assert.equal(missing.cost, null)
  assert.equal(missing.grossProfit, null)
  assert.equal(missing.menu[0].profit, null)
  assert.equal(missing.missing, 1)
})

test('discount rounding conserves every satang and exports quote text safely', () => {
  const sale = { id: 1, date: '2026-11-07', payment: 'cash', total: 299, items: [1, 2, 3].map(id => ({ id, name: '=SUM(1,2)', price: 100, quantity: 1, cost: 20 })) }
  const result = summarizeFinance([sale], [], [])
  assert.deepEqual(result.orders[0].lines.map(item => item.revenue), [99, 100, 100])
  assert.equal(result.grossProfit, 239)
  assert.ok(financeCsv(result, [], '2026-11-07', '2026-11-07').includes('"' + "'" + '=SUM(1,2)"'))
  const unknown = summarizeFinance([{ ...sale, items: [{ id: 1, name: 'Tea', price: 299, quantity: 1 }] }], [], [])
  assert.equal(unknown.cost, null)
  assert.equal(unknown.grossProfit, null)
})
