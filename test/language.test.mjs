import test from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/language.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
})

test('pairing screen and legacy sign-in translate into Thai', () => {
  assert.equal(translate('Link this device'), 'เชื่อมต่ออุปกรณ์นี้')
  assert.equal(translate('Point of sale for your shop.'), 'ระบบขายหน้าร้านของคุณ')
  assert.equal(translate('Scan with an owner\u2019s device or share this code with the owner.'), 'สแกนด้วยอุปกรณ์ของเจ้าของร้าน หรือแชร์รหัสนี้ให้เจ้าของร้าน')
  assert.equal(translate('Scan to approve this register'), 'สแกนเพื่ออนุมัติเครื่องขายนี้')
  assert.equal(translate('Waiting for approval'), 'กำลังรอการอนุมัติ')
  assert.equal(translate('Approve on this browser'), 'อนุมัติในเบราว์เซอร์นี้')
  assert.equal(translate('Get pairing code'), 'ขอรหัสเชื่อมต่อ')
  assert.equal(translate('Shop owner? Sign in or create an account'), 'เจ้าของร้าน? เข้าสู่ระบบหรือสร้างบัญชี')
  assert.equal(translate('Sign in to a legacy account'), 'เข้าสู่ระบบด้วยบัญชีเดิม')
  assert.equal(translate('Sign in with email'), 'เข้าสู่ระบบด้วยอีเมล')
  assert.equal(translate('Device PIN'), 'รหัส PIN ของอุปกรณ์')
  assert.equal(translate('Unlock'), 'ปลดล็อก')
})
