import test from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/language.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
  const trialDate = new Date(2026, 11, 24).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
  assert.equal(
    translate("Your free trial ends on 24 Dec 2026. After that it's ฿400.00 / month."),
    `ช่วงทดลองใช้ฟรีสิ้นสุดวันที่ ${trialDate} หลังจากนั้นเดือนละ ฿400.00 ครับ`,
  )
  const renewDate = new Date(2027, 0, 10).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
  assert.equal(translate('Renews on 10 Jan 2027'), `ต่ออายุวันที่ ${renewDate}`)
  assert.equal(translate('Your plan ended on 10 Jan 2027.'), `แพ็กเกจสิ้นสุดเมื่อวันที่ ${renewDate}`)
  assert.equal(
    translate('Your plan ends in 3 days (10 Jan 2027). Resume it to keep your plan.'),
    `แพ็กเกจจะสิ้นสุดใน 3 วัน (${renewDate}) ใช้แพ็กเกจต่อเพื่อไม่ให้หยุดชะงักครับ`,
  )
  assert.equal(translate('OPOS Monthly · ฿400.00 / month'), 'OPOS รายเดือน · ฿400.00 / เดือน')
  assert.equal(translate('OPOS · ฿400.00 / year'), 'OPOS · ฿400.00 / ปี')
  assert.equal(translate('Save ฿678.00 a year'), 'ประหยัด ฿678.00 ต่อปี')
  assert.equal(translate('Monthly'), 'รายเดือน')
  assert.equal(translate('Yearly'), 'รายปี')
  assert.equal(translate('Your free trial ends in 3 days (10 Jan 2027).'), `ช่วงทดลองใช้ฟรีจะสิ้นสุดใน 3 วัน (${renewDate})`)
  assert.equal(translate("Couldn't open checkout. Check your connection and try again."), 'เปิดหน้าชำระเงินไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้งครับ')
  assert.equal(translate("Couldn't open billing. Try again in a moment."), 'เปิดหน้าจัดการการชำระเงินไม่สำเร็จ ลองอีกครั้งในอีกสักครู่ครับ')
})
