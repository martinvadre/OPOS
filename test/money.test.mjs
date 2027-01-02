import test from 'node:test'
import assert from 'node:assert/strict'
import { formatBaht } from '../src/money.ts'

const whole = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const frac = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 2, maximumFractionDigits: 2 })

test('whole baht amounts omit .00 while fractional amounts keep two decimals', () => {
  assert.equal(formatBaht(0), whole.format(0))
  assert.equal(formatBaht(4500), whole.format(45))
  assert.equal(formatBaht(-2000), whole.format(-20))
  assert.equal(formatBaht(4550), frac.format(45.5))
  assert.equal(formatBaht(1), frac.format(0.01))
  assert.doesNotMatch(formatBaht(4500), /[.,]00/)
  assert.match(formatBaht(4550), /50/)
})
