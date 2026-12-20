import test from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/language.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
})

test('Thai POS basket, checkout, and sale copy translate dynamic labels', () => {
  assert.equal(translate('Basket'), 'ตะกร้า')
  assert.equal(translate('Close basket'), 'ปิดตะกร้า')
  assert.equal(translate('Clear basket'), 'ล้างตะกร้า')
  assert.equal(translate('Basket cleared'), 'ล้างตะกร้าแล้ว')
  assert.equal(translate('Undo'), 'เลิกทำ')
  assert.equal(translate('Remove Thai tea'), 'ลบ Thai tea')
  assert.equal(translate('Remove one Thai tea'), 'ลบ Thai tea หนึ่งชิ้น')
  assert.equal(translate('Add one Cocoa'), 'เพิ่ม Cocoa หนึ่งชิ้น')
  assert.equal(translate('2 in basket'), 'ในตะกร้า 2')
  assert.equal(translate('Total: ฿45'), 'รวม: ฿45')
  assert.equal(translate('Sale #12 recorded: ฿45'), 'บันทึกการขาย #12 แล้ว: ฿45')
  assert.equal(translate('Add to basket · ฿50.50'), 'เพิ่มลงตะกร้า · ฿50.50')
  assert.equal(translate('Remove'), 'ลบ')
})
