import test from 'node:test'
import assert from 'node:assert/strict'
import { convertQuantity, unitLabel, ML_PER_FLUID_OUNCE } from '../unit-conversion.mjs'

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' ≠ ' + expected)

test('fluid ounces convert to milliliters and grams use the supplied ingredient density', () => {
  near(convertQuantity(1, 'oz', 'ml'), 29.5735295625)
  near(convertQuantity(ML_PER_FLUID_OUNCE, 'ml', 'oz'), 1)
  near(convertQuantity(25, 'g', 'ml', 1.25), 20)
  near(convertQuantity(20, 'ml', 'g', 1.25), 25)
  near(convertQuantity(1, 'oz', 'g', 1.25), ML_PER_FLUID_OUNCE * 1.25)
  near(convertQuantity(25, 'g', 'oz', 1.25), 20 / ML_PER_FLUID_OUNCE)
  near(convertQuantity(convertQuantity(25, 'g', 'oz', 1.25), 'oz', 'g', 1.25), 25)
  assert.equal(unitLabel('oz'), 'fl oz')
})

test('conversion needs density across mass and volume and never converts pieces', () => {
  for (const density of [undefined, null, 0, -1, NaN]) {
    assert.equal(convertQuantity(25, 'g', 'ml', density), null)
    assert.equal(convertQuantity(25, 'ml', 'g', density), null)
  }
  assert.equal(convertQuantity(1, 'pcs', 'g', 1), null)
  assert.equal(convertQuantity(1, 'g', 'pcs', 1), null)
  assert.equal(convertQuantity(2, 'pcs', 'pcs'), 2)
  assert.equal(convertQuantity(25, 'g', 'g'), 25)
  assert.equal(convertQuantity(Infinity, 'g', 'ml', 1), null)
})
