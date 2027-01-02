import test from 'node:test'
import assert from 'node:assert/strict'
import { dateLocale, formatDate, translate } from '../src/language.ts'
import { pairingFailureMessage } from '../src/pairing-failure.ts'
import { currencyChoiceVisible, currencyCodes, formatStripeAmount, formatStripePrice, segmentStep } from '../src/billing-money.ts'

test('Thai UI labels translate without changing customer product names', () => {
  assert.equal(translate('  Settings  '), '  ตั้งค่า  ')
  assert.equal(translate('3 guests'), '3 คน')
  assert.equal(translate('Thai tea'), 'Thai tea')
  assert.equal(translate('A product with this name already exists'), 'มีสินค้าชื่อนี้แล้ว')
  assert.equal(translate('Stock item already exists'), 'มีรายการสต็อกนี้แล้ว')
  assert.equal(translate('Add-ons use stock items in the Add-on category.'), 'ของเพิ่มต้องผูกกับสต็อกหมวด Add-on')
  assert.equal(translate('Go to Stock'), 'ไปที่หน้า Stock')
  assert.equal(translate('Discard unsaved changes?'), 'ทิ้งการเปลี่ยนแปลงที่ยังไม่บันทึกหรือไม่?')
  assert.equal(translate('Link each add-on to a stock item in the Add-on category'), 'ผูกของเพิ่มแต่ละรายการกับสินค้าในสต็อกหมวด Add-on')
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

test('Thai POS basket, checkout, and sale copy translate dynamic labels', () => {
  assert.equal(translate('Basket'), 'ตะกร้า')
  assert.equal(translate('Close basket'), 'ปิดตะกร้า')
  assert.equal(translate('Clear basket'), 'ล้างตะกร้า')
  assert.equal(translate('Basket cleared'), 'ล้างตะกร้าแล้ว')
  assert.equal(translate('Undo'), 'เลิกทำ')
  assert.equal(translate('Remove Thai tea'), 'ลบ Thai tea')
  assert.equal(translate('Remove one Thai tea'), 'ลด Thai tea ลง 1')
  assert.equal(translate('Add one Cocoa'), 'เพิ่ม Cocoa อีก 1')
  assert.equal(translate('2 in basket'), 'ในตะกร้า 2')
  assert.equal(translate('Total: ฿45'), 'รวม: ฿45')
  assert.equal(translate('Sale #12 recorded: ฿45'), 'บันทึกการขาย #12 แล้ว: ฿45')
  assert.equal(translate('Add to basket · ฿50.50'), 'เพิ่มลงตะกร้า · ฿50.50')
  assert.equal(translate('Remove'), 'ลบ')
})
