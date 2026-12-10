import test from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/language.ts'
import { pairingFailureMessage } from '../src/pairing-failure.ts'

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
  assert.equal(translate('Incorrect register PIN'), 'PIN เครื่องไม่ถูกต้อง ลองใหม่อีกครั้งครับ')
  assert.equal(translate('Couldn\u2019t get a pairing code.'), 'ขอรหัสเชื่อมต่อไม่สำเร็จครับ')
  assert.equal(translate('Too many pending pairings. Try again shortly.'), 'มีคำขอเชื่อมต่อมากเกินไป โปรดลองใหม่ในอีกสักครู่ครับ')
  assert.equal(translate('Try again'), 'ลองอีกครั้ง')
  assert.equal(translate('Wrong email or password'), 'อีเมลหรือรหัสผ่านไม่ถูกต้องครับ')
  assert.equal(translate('Device linked.'), 'เชื่อมต่ออุปกรณ์แล้วครับ')
  assert.equal(translate('To create another store with the same email, use your existing store password.'), 'หากต้องการสร้างร้านที่สองด้วยอีเมลเดียวกัน ให้ใช้รหัสผ่านของร้านเดิมครับ')
  assert.equal(translate('4 or 6 digits'), '4 หรือ 6 หลัก')
})

test('a pairing 500 JSON error uses the translated pairing message in English and Thai', () => {
  const payload = JSON.parse('{"error":"Server error"}')
  const shown = pairingFailureMessage(new Error(payload.error))
  assert.equal(shown, 'Couldn\u2019t get a pairing code.')
  assert.equal(translate(shown), 'ขอรหัสเชื่อมต่อไม่สำเร็จครับ')
  assert.notEqual(shown, 'Server error')
  const limited = pairingFailureMessage(new Error('Too many pending pairings. Try again shortly.'))
  assert.equal(limited, 'Too many pending pairings. Try again shortly.')
  assert.equal(translate(limited), 'มีคำขอเชื่อมต่อมากเกินไป โปรดลองใหม่ในอีกสักครู่ครับ')
})
