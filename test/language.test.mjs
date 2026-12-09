import test from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/language.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
  assert.equal(translate('Add-ons use stock items in the Add-on category.'), 'ของเพิ่มต้องผูกกับสต็อกหมวด Add-on')
  assert.equal(translate('Go to Stock'), 'ไปที่หน้า Stock')
  assert.equal(translate('Discard unsaved changes?'), 'ทิ้งการเปลี่ยนแปลงที่ยังไม่บันทึกหรือไม่?')
  assert.equal(translate('Link each add-on to a stock item in the Add-on category'), 'ผูกของเพิ่มแต่ละรายการกับสินค้าในสต็อกหมวด Add-on')
})
