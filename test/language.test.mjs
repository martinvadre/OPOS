import test from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/language.ts'
import { currencyChoiceVisible, currencyCodes, formatStripeAmount, formatStripePrice, segmentStep } from '../src/billing-money.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
  const trialDate = new Date(2026, 11, 24).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
  assert.equal(
    translate("Your free trial ends on 24 Dec 2026. After that it's ฿299 / month."),
    `ช่วงทดลองใช้ฟรีสิ้นสุดวันที่ ${trialDate} หลังจากนั้นเดือนละ ฿299 ครับ`,
  )
  const renewDate = new Date(2027, 0, 10).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
  assert.equal(translate('Renews on 10 Jan 2027'), `ต่ออายุวันที่ ${renewDate}`)
  assert.equal(translate('Your plan ended on 10 Jan 2027.'), `แพ็กเกจสิ้นสุดเมื่อวันที่ ${renewDate}`)
  assert.equal(
    translate('Your plan ends in 3 days (10 Jan 2027). Resume it to keep your plan.'),
    `แพ็กเกจจะสิ้นสุดใน 3 วัน (${renewDate}) ใช้แพ็กเกจต่อเพื่อไม่ให้หยุดชะงักครับ`,
  )
  assert.equal(translate('OPOS Monthly · ฿299 / month'), 'OPOS รายเดือน · ฿299 / เดือน')
  assert.equal(translate('OPOS · ฿2,990 / year'), 'OPOS · ฿2,990 / ปี')
  assert.equal(translate('Save ฿598 a year'), 'ประหยัด ฿598 ต่อปี')
  assert.equal(formatStripeAmount(59800, 'thb'), '฿598')
  const fractionalBaht = formatStripeAmount(59850, 'thb')
  assert.equal(fractionalBaht, '฿598.50')
  assert.match(fractionalBaht, /598\.50$/)
  assert.notEqual(fractionalBaht, '฿598.5')
  assert.equal(formatStripeAmount(1688, 'usd'), '$16.88')
  assert.equal(formatStripePrice({ amount: 29900, currency: 'thb', interval: 'month', intervalCount: 1 }), '฿299 / month')
  assert.equal(formatStripePrice({ amount: 299000, currency: 'thb', interval: 'year', intervalCount: 1 }), '฿2,990 / year')
  assert.equal(formatStripePrice({ amount: 799, currency: 'usd', interval: 'month', intervalCount: 1 }), '$7.99 / month')
  assert.equal(translate('OPOS · ฿299 / month'), 'OPOS · ฿299 / เดือน')
  assert.equal(translate('OPOS · $7.99 / month'), 'OPOS · $7.99 / เดือน')
  assert.deepEqual(currencyCodes({ amount: 29900, currency: 'thb', interval: 'month', intervalCount: 1 }), ['thb'])
  assert.deepEqual(currencyCodes({ amount: 29900, currency: 'thb', interval: 'month', intervalCount: 1, currencies: [{ currency: 'thb', amount: 29900 }, { currency: 'usd', amount: 799 }] }), ['thb', 'usd'])
  assert.deepEqual(currencyCodes({ amount: 900, currency: 'eur', interval: 'month', intervalCount: 1, currencies: [{ currency: 'eur', amount: 900 }, { currency: 'usd', amount: 799 }, { currency: 'thb', amount: 29900 }] }), ['usd', 'thb'])
  assert.equal(currencyChoiceVisible(['thb', 'usd']), true)
  assert.equal(currencyChoiceVisible(['thb']), false)
  assert.equal(currencyChoiceVisible(['usd']), false)
  assert.equal(segmentStep(0, 2, 'ArrowRight'), 1)
  assert.equal(segmentStep(1, 2, 'ArrowLeft'), 0)
  assert.equal(segmentStep(0, 2, 'Home'), 0)
  assert.equal(segmentStep(0, 2, 'End'), 1)
  assert.equal(translate('Plan length'), 'ระยะเวลาแพ็กเกจ')
  assert.equal(translate('Save ฿598.50 a year'), 'ประหยัด ฿598.50 ต่อปี')
  assert.equal(translate('Save $16.88 a year'), 'ประหยัด $16.88 ต่อปี')
  assert.equal(translate('THB'), 'บาท')
  assert.equal(translate('USD'), 'ดอลลาร์สหรัฐ')
  assert.equal(translate('Monthly'), 'รายเดือน')
  assert.equal(translate('Yearly'), 'รายปี')
  assert.equal(translate('Your free trial ends in 3 days (10 Jan 2027).'), `ช่วงทดลองใช้ฟรีจะสิ้นสุดใน 3 วัน (${renewDate})`)
  assert.equal(translate("Couldn't open checkout. Check your connection and try again."), 'เปิดหน้าชำระเงินไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้งครับ')
  assert.equal(translate("Couldn't open billing. Try again in a moment."), 'เปิดหน้าจัดการการชำระเงินไม่สำเร็จ ลองอีกครั้งในอีกสักครู่ครับ')
})
