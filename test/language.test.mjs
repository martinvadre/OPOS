import test from 'node:test'
import assert from 'node:assert/strict'
import { dateLocale, formatDate, translate } from '../src/language.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
})

test('dashboard dates follow the selected language', () => {
  const value = '2026-12-09T10:55:05'
  const date = new Date(value)
  assert.equal(dateLocale('th'), 'th-TH')
  assert.equal(dateLocale('en'), 'en-US')
  assert.equal(formatDate(value, 'th'), new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }).format(date))
  assert.equal(formatDate(value, 'en'), new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' }).format(date))
  assert.equal(formatDate(value, 'th'), '9 ธ.ค. 2569')
  assert.equal(formatDate(value, 'en'), 'Dec 9, 2026')
})

test('settings card labels have Thai translations', () => {
  const labels = [
    'Store and register',
    'Store name',
    'Store name saved',
    'Manage branches',
    'Edit branch',
    'Add branch',
    'Device role',
    'Cashier',
    'Manager',
    'Owner',
    'Search branches',
    'Payment method 1',
    'Remove payment method 2',
  ]
  for (const label of labels) {
    const thai = translate(label)
    assert.notEqual(thai, label, label)
    assert.match(thai, /[\u0E00-\u0E7F]/, label)
  }
})
