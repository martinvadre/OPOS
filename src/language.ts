export type Language = 'en' | 'th'

export const thai: Record<string, string> = {
  'Email': 'อีเมล',
  'Email or username': 'อีเมลหรือชื่อผู้ใช้',
  'Email updated': 'อัปเดตอีเมลแล้ว',
  'Email verification': 'การยืนยันอีเมล',
  'Email verified': 'ยืนยันอีเมลแล้วครับ',
  'Your email is not verified yet. You can keep using OPOS. Verify it so we know this inbox is yours.': 'อีเมลของคุณยังไม่ได้รับการยืนยันครับ คุณยังใช้ OPOS ได้ตามปกติ ยืนยันอีเมลเพื่อให้เราทราบว่ากล่องจดหมายนี้เป็นของคุณครับ',
  'Resend verification email': 'ส่งอีเมลยืนยันอีกครั้งครับ',
  'Verification email sent. Open the link in that message. It works once and expires in 24 hours.': 'ส่งอีเมลยืนยันแล้วครับ เปิดลิงก์ในข้อความนั้น ลิงก์ใช้ได้ครั้งเดียวและหมดอายุใน 24 ชั่วโมงครับ',
  'This verification link is invalid or has already been used.': 'ลิงก์ยืนยันนี้ใช้ไม่ได้หรือถูกใช้ไปแล้วครับ',
  'This verification link has expired. Request a new one from Settings.': 'ลิงก์ยืนยันนี้หมดอายุแล้วครับ ขอลิงก์ใหม่ได้จากหน้าตั้งค่าครับ',
  'Wait a minute before requesting another verification email': 'โปรดรอสักครู่ก่อนขออีเมลยืนยันอีกครั้งครับ',
  'Too many verification emails. Try again later.': 'ขออีเมลยืนยันบ่อยเกินไปครับ โปรดลองใหม่ภายหลังครับ',
  'Add an email address before verifying it': 'กรอกอีเมลก่อนยืนยันครับ',
  'Verify your email to continue': 'โปรดยืนยันอีเมลเพื่อดำเนินการต่อครับ',
  'Verification email is not configured': 'ยังไม่ได้ตั้งค่าอีเมลยืนยันครับ',
  'Verifying your email…': 'กำลังยืนยันอีเมลครับ…',
  'Your email is verified. You can return to Settings.': 'ยืนยันอีเมลแล้วครับ คุณสามารถกลับไปที่หน้าตั้งค่าได้ครับ',
  'Back to Settings': 'กลับไปที่หน้าตั้งค่า',
  'Verify your OPOS email': 'ยืนยันอีเมล OPOS ของคุณครับ',
  'Open this link to verify the email address on your OPOS shop owner account. The link works once and expires in 24 hours.': 'เปิดลิงก์นี้เพื่อยืนยันอีเมลของบัญชีเจ้าของร้าน OPOS ครับ ลิงก์ใช้ได้ครั้งเดียวและหมดอายุใน 24 ชั่วโมงครับ',
  'If you did not create an OPOS account or change this email, you can ignore this message.': 'หากคุณไม่ได้สร้างบัญชี OPOS หรือไม่ได้เปลี่ยนอีเมลนี้ คุณสามารถเพิกเฉยต่อข้อความนี้ได้ครับ',
  'Enter a valid email address': 'กรอกอีเมลให้ถูกต้อง',
  'Username or email already exists': 'ชื่อผู้ใช้หรืออีเมลนี้มีอยู่แล้ว',
  'Density (g/ml)': 'ความหนาแน่น (กรัม/มล.)',
  'Required for g ↔ ml conversion': 'จำเป็นสำหรับแปลงกรัม ↔ มล.',
  'Set density in Stock for g ↔ ml conversions.': 'ตั้งความหนาแน่นในหน้าสต็อกเพื่อแปลงกรัม ↔ มล.',
  'Enter a density between 0.001 and 1,000 g/ml': 'กรอกความหนาแน่นระหว่าง 0.001 ถึง 1,000 กรัม/มล.',
  'Qty': 'จำนวน',
  "Quantity used": "ปริมาณที่ใช้",
  "Price (฿)": "ราคาขาย (฿)",
  "Cost": "ต้นทุน",
  "Additional ingredients": "วัตถุดิบเพิ่มเติม",
  'Set a stock item category to Add-on first.': 'ตั้งหมวดหมู่สินค้าในสต็อกเป็น Add-on ก่อน',
  'Add-ons use stock items in the Add-on category.': 'ของเพิ่มต้องผูกกับสต็อกหมวด Add-on',
  'Go to Stock': 'ไปที่หน้า Stock',
  'Discard unsaved changes?': 'ทิ้งการเปลี่ยนแปลงที่ยังไม่บันทึกหรือไม่?',
  'Discard': 'ทิ้ง',
  'Link each add-on to a stock item in the Add-on category': 'ผูกของเพิ่มแต่ละรายการกับสินค้าในสต็อกหมวด Add-on',
  'Choose stock items from the Add-on category for add-ons': 'เลือกของเพิ่มจากสินค้าในสต็อกหมวดหมู่ Add-on',
  'Use valid recipe quantities; add-on stock must be in the Add-on category': 'ใช้ปริมาณสูตรที่ถูกต้อง และเลือกสต็อกของเพิ่มจากหมวดหมู่ Add-on',
  'e.g. Ingredients': 'เช่น วัตถุดิบ',
  'Enter a stock category of up to 60 characters': 'กรอกหมวดหมู่สต็อกไม่เกิน 60 ตัวอักษร',
  'Choose stock item': 'เลือกสินค้าในสต็อก',
  'Dashboard views': 'มุมมองภาพรวม',
  "Net sales": "ยอดขายสุทธิ",
  "Ingredient cost": "ต้นทุนวัตถุดิบ",
  "Operating expenses": "ค่าใช้จ่ายดำเนินงาน",
  "Profit after expenses": "กำไรหลังหักค่าใช้จ่าย",
  "Gross profit": "กำไรขั้นต้น",
  "Margin": "อัตรากำไร",
  "Orders": "รายการขาย",
  "Order": "รายการขาย",
  "Menu profitability": "กำไรรายเมนู",
  "Expenses": "ค่าใช้จ่าย",
  "Add expense": "เพิ่มค่าใช้จ่าย",
  "Edit expense": "แก้ไขค่าใช้จ่าย",
  "Remove expense": "ลบค่าใช้จ่าย",
  "Remove expense?": "ลบค่าใช้จ่ายหรือไม่?",
  "Expense added": "เพิ่มค่าใช้จ่ายแล้ว",
  "Expense updated": "อัปเดตค่าใช้จ่ายแล้ว",
  "Expense removed": "ลบค่าใช้จ่ายแล้ว",
  "Expense not found": "ไม่พบค่าใช้จ่าย",
  "Enter a valid expense date, category, and amount": "กรอกวันที่ หมวดหมู่ และจำนวนเงินค่าใช้จ่ายให้ถูกต้อง",
  "Enter a valid expense amount": "กรอกจำนวนเงินค่าใช้จ่ายให้ถูกต้อง",
  "Description": "รายละเอียด",
  "Amount": "จำนวนเงิน",
  "Export CSV": "ส่งออก CSV",
  "Estimated": "ประมาณการ",
  "Missing costs": "ข้อมูลต้นทุนไม่ครบ",
  "Add-on stock recipe": "สูตรสต็อกของเพิ่ม",
  "No sales in this date range.": "ไม่มีรายการขายในช่วงวันที่นี้",
  "No expenses in this date range.": "ไม่มีค่าใช้จ่ายในช่วงวันที่นี้",
  "Orders containing this menu item": "รายการขายที่มีเมนูนี้",
  "e.g. Gas": "เช่น ค่าแก๊ส",
  "Order and menu profit is after discounts and ingredient costs. Shared expenses are deducted from the dashboard total.": "กำไรต่อรายการขายและเมนูหักส่วนลดและต้นทุนวัตถุดิบแล้ว ค่าใช้จ่ายส่วนกลางจะหักจากยอดรวมในภาพรวม",
  "Older sales use current recipe costs and are marked Estimated.": "รายการขายเก่าใช้ต้นทุนสูตรปัจจุบันและแสดงว่าเป็นประมาณการ",
  "Some items need stock recipes, including selected add-ons. Their profit is unavailable until costs are known.": "บางรายการยังไม่มีสูตรสต็อก รวมถึงของเพิ่มที่เลือก จะแสดงกำไรเมื่อมีข้อมูลต้นทุนครบ",
  "Stock purchases are reflected in recipe costs. Enter shared expenses such as gas here.": "ราคาซื้อสต็อกรวมอยู่ในต้นทุนสูตรแล้ว กรอกค่าใช้จ่ายส่วนกลาง เช่น ค่าแก๊ส ที่นี่",
  'Admin': 'จัดการร้าน', 'Back to register': 'กลับไปหน้าขาย', 'Edit stock item': 'แก้ไขสินค้าในสต็อก',
  'Changing the unit keeps the existing numbers. Adjust the on-hand quantity if needed.': 'เมื่อเปลี่ยนหน่วย ตัวเลขเดิมจะคงอยู่ ปรับยอดคงเหลือตามต้องการ',
  'Remove this item from its recipes before changing its unit': 'นำรายการนี้ออกจากสูตรก่อนเปลี่ยนหน่วย',
  'Stock quantity changed. Reopen the item and try again.': 'ยอดสต็อกเปลี่ยนแล้ว เปิดรายการอีกครั้งแล้วลองใหม่',
  'Enter a valid stock quantity': 'กรอกยอดสต็อกที่ถูกต้อง',
  'Settings': 'ตั้งค่า', 'Language': 'ภาษา', 'English': 'อังกฤษ', 'Thai': 'ไทย',
  'POS': 'ขายสินค้า', 'Tables': 'โต๊ะ', 'Reports': 'รายงาน', 'Menu': 'เมนู', 'Dashboard': 'ภาพรวม',
  'Operations': 'งานขาย', 'Management': 'จัดการร้าน',
  'Admin sign-in': 'เข้าสู่ระบบผู้ดูแล', 'Sign in with your register owner credentials.': 'เข้าสู่ระบบด้วยบัญชีเจ้าของร้าน', 'Open Admin': 'เปิดหน้าจัดการร้าน', 'Admin sign-in required': 'กรุณาเข้าสู่ระบบผู้ดูแล',
  'Welcome back': 'ยินดีต้อนรับกลับ', 'Create an account': 'สร้างบัญชี', 'Set up POS': 'ตั้งค่าเครื่องขาย',
  'Link this device': 'เชื่อมต่ออุปกรณ์นี้', 'Point of sale for your shop.': 'ระบบขายหน้าร้านของคุณ',
  'Scan with an owner’s device or share this code with the owner.': 'สแกนด้วยอุปกรณ์ของเจ้าของร้าน หรือแชร์รหัสนี้ให้เจ้าของร้าน',
  'Scan to approve this register': 'สแกนเพื่ออนุมัติเครื่องขายนี้', 'Waiting for approval': 'กำลังรอการอนุมัติ',
  'Approve on this browser': 'อนุมัติในเบราว์เซอร์นี้', 'Get pairing code': 'ขอรหัสเชื่อมต่อ',
  'Shop owner? Sign in or create an account': 'เจ้าของร้าน? เข้าสู่ระบบหรือสร้างบัญชี',
  'Sign in to a legacy account': 'เข้าสู่ระบบด้วยบัญชีเดิม', 'Sign in with email': 'เข้าสู่ระบบด้วยอีเมล',
  'Legacy username': 'ชื่อผู้ใช้บัญชีเดิม', 'Device PIN': 'รหัส PIN ของอุปกรณ์', 'Unlock': 'ปลดล็อก',
  'Sign in as shop owner': 'เข้าสู่ระบบสำหรับเจ้าของร้าน',
  'Incorrect register PIN': 'PIN เครื่องไม่ถูกต้อง ลองใหม่อีกครั้งครับ',
  'Couldn’t get a pairing code.': 'ขอรหัสเชื่อมต่อไม่สำเร็จครับ',
  'Too many pending pairings. Try again shortly.': 'มีคำขอเชื่อมต่อมากเกินไป โปรดลองใหม่ในอีกสักครู่ครับ',
  'Try again': 'ลองอีกครั้ง',
  'Wrong email or password': 'อีเมลหรือรหัสผ่านไม่ถูกต้องครับ',
  'Device linked.': 'เชื่อมต่ออุปกรณ์แล้วครับ',
  'To create another store with the same email, use your existing store password.': 'หากต้องการสร้างร้านที่สองด้วยอีเมลเดียวกัน ให้ใช้รหัสผ่านของร้านเดิมครับ',
  '4 or 6 digits': '4 หรือ 6 หลัก',
  'Sign in to open your register.': 'เข้าสู่ระบบเพื่อเริ่มขาย', 'Start your own register.': 'เริ่มใช้เครื่องคิดเงินของคุณ',
  'Username': 'ชื่อผู้ใช้', 'Password': 'รหัสผ่าน', 'Confirm password': 'ยืนยันรหัสผ่าน',
  'Terms and conditions': 'ข้อกำหนดและเงื่อนไข',
  'I agree to the': 'ฉันยอมรับ',
  'I agree to the Terms and conditions': 'ฉันยอมรับข้อกำหนดและเงื่อนไข',
  'Use OPOS only for registers you’re authorized to manage. Keep your sign-in details private. OPOS uses a session cookie to keep you signed in.': 'ใช้ OPOS เฉพาะกับระบบขายที่คุณได้รับอนุญาตให้จัดการ เก็บข้อมูลเข้าสู่ระบบไว้เป็นความลับ OPOS ใช้คุกกี้เซสชันเพื่อให้คุณคงสถานะเข้าสู่ระบบ',
  'I agree to the OPOS terms of use.': 'ฉันยอมรับข้อกำหนดการใช้งาน OPOS',
  'Accept the OPOS terms of use to sign up': 'โปรดยอมรับข้อกำหนดการใช้งาน OPOS เพื่อสมัครสมาชิก',
  'Username updated': 'อัปเดตชื่อผู้ใช้แล้ว', 'Password changed': 'เปลี่ยนรหัสผ่านแล้ว',
  'PromptPay ID updated': 'อัปเดต PromptPay ID แล้ว',
  'PromptPay enabled': 'เปิดใช้ PromptPay แล้ว', 'PromptPay disabled': 'ปิดใช้ PromptPay แล้ว',
  'Use PromptPay': 'ใช้ PromptPay', 'Other payment methods': 'วิธีชำระเงินอื่น',
  'Cash is always available. Add choices such as Scan or EDC.': 'ใช้เงินสดได้เสมอ เพิ่มตัวเลือก เช่น Scan หรือ EDC',
  'Add method': 'เพิ่มวิธีชำระเงิน', 'Save methods': 'บันทึกวิธีชำระเงิน',
  'Payment methods updated': 'อัปเดตวิธีชำระเงินแล้ว',
  'Use unique payment names of 1–30 characters, excluding Cash and PromptPay': 'ใช้ชื่อวิธีชำระเงินที่ไม่ซ้ำกัน ความยาว 1–30 ตัวอักษร และไม่ใช้ชื่อ Cash หรือ PromptPay',
  'Payment method unavailable. Refresh and try again.': 'วิธีชำระเงินนี้ใช้ไม่ได้แล้ว โปรดรีเฟรชแล้วลองอีกครั้ง',
  'Passwords do not match': 'รหัสผ่านไม่ตรงกัน', 'New passwords do not match': 'รหัสผ่านใหม่ไม่ตรงกัน',
  'Sign in': 'เข้าสู่ระบบ', 'Sign up': 'สมัครสมาชิก', "Don't have an account?": 'ยังไม่มีบัญชี?', 'Have an account?': 'มีบัญชีแล้ว?',
  'Loading OPOS…': 'กำลังโหลด OPOS…', 'Device access': 'การเข้าถึงอุปกรณ์', 'Lock device': 'ล็อกอุปกรณ์', 'Owner settings': 'การตั้งค่าเจ้าของร้าน',
  'Buy 2, get 1 free': 'ซื้อ 2 แถม 1',
  'Total uses': 'จำนวนสิทธิ์ทั้งหมด',
  'Uses': 'ใช้สิทธิ์แล้ว',
  'Unlimited': 'ไม่จำกัด',
  'remaining': 'สิทธิ์คงเหลือ',
  'No uses remaining': 'สิทธิ์หมดแล้ว',
  'Add at least 3 eligible items to use': 'เพิ่มสินค้าที่ร่วมรายการอย่างน้อย 3 ชิ้นเพื่อใช้สิทธิ์',
  'Add at least 3 eligible items to use this promotion.': 'เพิ่มสินค้าที่ร่วมรายการอย่างน้อย 3 ชิ้นเพื่อใช้โปรโมชันนี้',
  'Promotion has no uses remaining. Choose another promotion.': 'สิทธิ์โปรโมชันนี้หมดแล้ว กรุณาเลือกโปรโมชันอื่น',
  'Enter a total use limit from 1 to 1,000,000': 'กรอกจำนวนสิทธิ์ตั้งแต่ 1 ถึง 1,000,000',
  'Promotions': 'โปรโมชัน', 'Promotion': 'โปรโมชัน', 'Name': 'ชื่อ', 'Type': 'ประเภท',
  'Discounts and bundle offers applied at checkout': 'ส่วนลดและชุดโปรโมชันที่ใช้ตอนชำระเงิน',
  'Saved promotions': 'โปรโมชันที่บันทึกไว้', 'Save promotion': 'บันทึกโปรโมชัน',
  'Search menu': 'ค้นหาเมนู', 'Search menu…': 'ค้นหาเมนู…',
  'Ingredients and packaging tracked across recipes': 'วัตถุดิบและบรรจุภัณฑ์ที่ติดตามในสูตร',
  'Out of stock': 'หมด', 'In stock': 'มีของ',
  'Store account, payment methods, and language': 'บัญชีร้าน วิธีชำระเงิน และภาษา',
  'Account': 'บัญชี', 'Payments': 'การรับชำระเงิน', 'Preferences': 'การตั้งค่า',
  'Amount (฿)': 'จำนวนเงิน (฿)', 'Percent (%)': 'เปอร์เซ็นต์ (%)', 'Free add-on': 'ของเพิ่มฟรี',
  'Choose add-on': 'เลือกของเพิ่ม', 'Applies to': 'ใช้กับ', 'All categories': 'ทุกหมวดหมู่',
  'Choose categories': 'เลือกหมวดหมู่', 'Uncategorized': 'ไม่มีหมวดหมู่', 'None': 'ไม่มี',
  'Baht off': 'ลดเป็นบาท', 'Percent off': 'ลดเป็นเปอร์เซ็นต์', 'Add': 'เพิ่ม',
  'Save changes': 'บันทึกการเปลี่ยนแปลง', 'Cancel': 'ยกเลิก', 'Discount': 'ส่วนลด',
  'Actions': 'การจัดการ', 'Hidden': 'ซ่อนอยู่', 'No promotions yet.': 'ยังไม่มีโปรโมชัน',
  'Remove promotion?': 'ลบโปรโมชันหรือไม่?',
  'No promotion': 'ไม่มีโปรโมชัน', 'Selected items (previous scope)': 'สินค้าที่เลือกไว้ก่อนหน้า',
  'Add an eligible product to use': 'เพิ่มสินค้าที่ร่วมรายการเพื่อใช้โปรโมชัน',
  'Show': 'แสดง', 'Hide': 'ซ่อน', 'A to Z': 'ก ถึง ฮ', 'Z to A': 'ฮ ถึง ก',
  'Saving switches this promotion from selected items to the selected categories.': 'เมื่อบันทึก โปรโมชันนี้จะใช้กับหมวดหมู่ที่เลือกแทนสินค้าที่เคยเลือก',
  'Search products': 'ค้นหาสินค้า', 'Search your catalog...': 'ค้นหาในเมนู...',
  'Reload saved order': 'โหลดรายการที่บันทึกใหม่', 'No matching products': 'ไม่พบสินค้าที่ตรงกัน',
  'Try another search or category.': 'ลองค้นหาหรือเลือกหมวดหมู่อื่น',
  'READY WHEN YOU ARE': 'พร้อมเริ่มขาย', 'Start with your first product.': 'เริ่มด้วยสินค้าชิ้นแรก',
  'Add products to your catalog, then tap any item here to ring it up.': 'เพิ่มสินค้าในเมนู แล้วแตะสินค้าเพื่อเริ่มขาย',
  'Add a product': 'เพิ่มสินค้า', 'Add product': 'เพิ่มสินค้า', 'Import CSV': 'นำเข้า CSV',
  'Search stock': 'ค้นหาสต็อก', 'Search stock…': 'ค้นหาสต็อก…', 'No matching stock items': 'ไม่พบรายการสต็อกที่ตรงกัน',
  'Stock': 'สต็อก', 'Stock item': 'รายการสต็อก', 'Add stock item': 'เพิ่มรายการสต็อก',
  'Stock recipe': 'สูตรวัตถุดิบ', 'Add ingredient': 'เพิ่มวัตถุดิบ', 'Remove ingredient': 'ลบวัตถุดิบ',
  'Recipe cost': 'ต้นทุนต่อรายการ', 'Quantity per item': 'ปริมาณต่อรายการ',
  'Packs on hand': 'แพ็กคงเหลือ', 'ungrouped': 'ยังไม่ระบุขนาดแพ็ก',
  'On hand': 'คงเหลือ', 'Latest purchase': 'ซื้อล่าสุด', 'Restock': 'เติมสต็อก',
  'Pack size': 'ขนาดต่อแพ็ก', 'Number of packs': 'จำนวนแพ็ก', 'Total quantity': 'ปริมาณรวม',
  'Total purchase cost (฿)': 'ราคาซื้อรวม (฿)',
  'Enter a valid pack size and whole number of packs': 'กรอกขนาดต่อแพ็กและจำนวนแพ็กที่เป็นจำนวนเต็ม',
  'Unit': 'หน่วย', 'Purchase quantity': 'ปริมาณที่ซื้อ', 'Purchase cost (฿)': 'ราคาซื้อ (฿)',
  'Add ingredients and packaging on the Stock page first.': 'เพิ่มวัตถุดิบและบรรจุภัณฑ์ในหน้าสต็อกก่อน',
  'Add ingredients and packaging to start tracking stock.': 'เพิ่มวัตถุดิบและบรรจุภัณฑ์เพื่อเริ่มติดตามสต็อก',
  'Enter a valid stock quantity and purchase cost': 'กรอกปริมาณและราคาซื้อให้ถูกต้อง',
  'Enter valid recipe quantities and stock items': 'เลือกรายการสต็อกและกรอกปริมาณในสูตรให้ถูกต้อง',
  'Stock item already exists': 'มีรายการสต็อกนี้แล้ว',
  'A product with this name already exists': 'มีสินค้าชื่อนี้แล้ว',
  'Product': 'สินค้า', 'Category': 'หมวดหมู่', 'Price': 'ราคา', 'Add-ons': 'ของเพิ่ม',
  'Priority': 'ลำดับความสำคัญ', 'High': 'สูง', 'Medium': 'ปานกลาง', 'Low': 'ต่ำ',
  'High items appear first at checkout.': 'สินค้าที่มีลำดับสูงจะแสดงก่อนในหน้าขาย',
  '(optional)': '(ไม่บังคับ)', 'e.g. Drinks': 'เช่น เครื่องดื่ม', 'Existing categories': 'หมวดหมู่ที่มีอยู่',
  'No products in your catalog': 'ยังไม่มีสินค้าในเมนู',
  'Add a product to make it available at the register.': 'เพิ่มสินค้าเพื่อให้พร้อมขาย',
  'Edit product': 'แก้ไขสินค้า', 'Product name': 'ชื่อสินค้า', 'Add add-on': 'เพิ่มของเพิ่ม',
  'Picture': 'รูปภาพ', 'Remove': 'ลบ', 'Choose File': 'เลือกไฟล์', 'No file chosen': 'ยังไม่ได้เลือกไฟล์',
  'Preview': 'ตัวอย่าง', 'Remove product?': 'ลบสินค้าหรือไม่?',
  'The product will leave the catalog. Past sales remain available.': 'สินค้าจะถูกลบจากเมนู แต่ประวัติการขายยังอยู่',
  'It will no longer appear at checkout. Past sales remain available.': 'สินค้าจะไม่ปรากฏตอนขาย แต่ประวัติการขายยังอยู่',
  'Clear': 'ล้าง', 'No add-ons': 'ไม่มีของเพิ่ม', 'No items added yet': 'ยังไม่มีสินค้าในตะกร้า',
  'Basket': 'ตะกร้า', 'Clear basket': 'ล้างตะกร้า', 'Basket cleared': 'ล้างตะกร้าแล้ว', 'Undo': 'เลิกทำ',
  'Close basket': 'ปิดตะกร้า', 'Open basket': 'เปิดตะกร้า',
  'Select a product to start this sale.': 'เลือกสินค้าเพื่อเริ่มขาย', 'Subtotal': 'ยอดก่อนส่วนลด',
  'Total': 'รวม', 'Update order': 'อัปเดตรายการ', 'Checkout': 'ชำระเงิน',
  'Choose any add-ons for this item.': 'เลือกของเพิ่มสำหรับสินค้านี้',
  'Payment': 'การชำระเงิน', 'Cash': 'เงินสด', 'Amount received': 'จำนวนเงินที่รับ',
  'Insufficient': 'เงินไม่พอ', 'Delete last digit': 'ลบหลักสุดท้าย', 'Decimal point': 'จุดทศนิยม',
  'Could not display QR code': 'ไม่สามารถแสดงคิวอาร์โค้ด',
  'Change': 'เงินทอน', 'Record sale': 'บันทึกการขาย',
  'Confirm payment in your bank app before recording the sale.': 'ตรวจสอบการชำระเงินในแอปธนาคารก่อนบันทึกการขาย',
  'Confirm payment before recording the sale.': 'ตรวจสอบการชำระเงินก่อนบันทึกการขาย',
  'Generating QR code': 'กำลังสร้างคิวอาร์โค้ด',
  'Gross sales': 'ยอดขายรวม', 'Total sales': 'ยอดขายทั้งหมด', 'Sales (฿)': 'ยอดขาย (฿)',
  'Hourly sales': 'ยอดขายรายชั่วโมง', 'Daily sales': 'ยอดขายรายวัน',
  'Last refreshed': 'อัปเดตล่าสุด',
  'Refresh report': 'รีเฟรชรายงาน',
  'Refreshing…': 'กำลังรีเฟรช…',
  'Couldn’t refresh the report. Try again.': 'รีเฟรชรายงานไม่สำเร็จ ลองอีกครั้ง',
  'Total bills': 'จำนวนบิล', 'Avg. basket size': 'ยอดเฉลี่ยต่อบิล',
  'Dine-in guests': 'ลูกค้านั่งร้าน', 'Dine-in avg. per guest': 'ยอดเฉลี่ยต่อลูกค้านั่งร้าน',
  'Discounts given': 'ส่วนลดที่ให้', 'Items sold': 'จำนวนสินค้าที่ขาย',
  'No sales in the previous period': 'ไม่มีการขายในช่วงก่อนหน้า',
  'Sales report': 'รายงานการขาย', 'Menu report': 'รายงานเมนู', 'Today': 'วันนี้', 'Yesterday': 'เมื่อวาน',
  'Report views': 'มุมมองรายงาน', 'Key metrics': 'ตัวชี้วัดหลัก', 'Sales': 'รายการขาย',
  'Compared with': 'เทียบกับ',
  'Profit after discounts, ingredient costs, and shared expenses': 'กำไรหลังหักส่วนลด ต้นทุนวัตถุดิบ และค่าใช้จ่ายส่วนกลาง',
  'No matching sales': 'ไม่พบรายการขายที่ตรงกัน', 'No sales yet': 'ยังไม่มีรายการขาย',
  'Search sales': 'ค้นหารายการขาย', 'Search items or sale number...': 'ค้นหาสินค้าหรือเลขที่รายการ...',
  'All payments': 'ทุกวิธีชำระเงิน', 'Download sales report CSV': 'ดาวน์โหลดรายงานการขาย CSV',
  'Previous month': 'เดือนก่อนหน้า', 'Next month': 'เดือนถัดไป',
  'Sun': 'อา.', 'Mon': 'จ.', 'Tue': 'อ.', 'Wed': 'พ.', 'Thu': 'พฤ.', 'Fri': 'ศ.', 'Sat': 'ส.',
  'Items': 'รายการ', 'Menu item': 'สินค้า', 'Quantity sold': 'จำนวนที่ขาย',
  'Edited': 'แก้ไขแล้ว', 'Voided': 'ยกเลิกแล้ว',
  'Date': 'วันที่', 'Filter': 'กรอง', 'Select': 'เลือก',
  'Choose a date range of up to 366 days.': 'เลือกช่วงวันที่ได้สูงสุด 366 วัน',
  'No items sold in this date range.': 'ไม่มีสินค้าที่ขายในช่วงวันที่นี้',
  'Current password': 'รหัสผ่านปัจจุบัน', 'New password': 'รหัสผ่านใหม่',
  'Confirm new password': 'ยืนยันรหัสผ่านใหม่', 'Change password': 'เปลี่ยนรหัสผ่าน',
  'Phone or national ID': 'เบอร์โทรหรือเลขบัตรประชาชน',
  '10-digit phone or 13-digit ID': 'เบอร์โทร 10 หลัก หรือเลขบัตร 13 หลัก',
  'Not set': 'ยังไม่ได้ตั้งค่า', 'Loading…': 'กำลังโหลด…', 'Edit': 'แก้ไข', 'Save': 'บันทึก',
  'Restaurant': 'ร้านอาหาร', 'Restaurant with dine-in tables': 'ร้านอาหารที่มีโต๊ะนั่ง',
  'Sign out': 'ออกจากระบบ',
  'Store and register': 'ร้านและเครื่องขาย',
  'Store name': 'ชื่อร้าน',
  'Store name saved': 'บันทึกชื่อร้านแล้ว',
  'Manage branches': 'จัดการสาขา',
  'Edit branch': 'แก้ไขสาขา',
  'Add branch': 'เพิ่มสาขา',
  'Branches': 'สาขา',
  'Branch saved': 'บันทึกสาขาแล้ว',
  'Branch added': 'เพิ่มสาขาแล้ว',
  'Branch removed': 'ลบสาขาแล้ว',
  'Branch name': 'ชื่อสาขา',
  'Store code': 'รหัสร้าน',
  'Floor': 'ชั้น',
  'Location': 'ที่ตั้ง',
  'e.g. Asiatique, Bangkok': 'เช่น เอเชียทีค กรุงเทพฯ',
  'Save branch': 'บันทึกสาขา',
  'POS devices': 'เครื่องขาย',
  'Open pairing screen': 'เปิดหน้าจับคู่อุปกรณ์',
  'Pairing code': 'รหัสจับคู่',
  'Link device': 'เชื่อมต่ออุปกรณ์',
  'Remove branch': 'ลบสาขา',
  'Remove branch?': 'ลบสาขาหรือไม่?',
  'Removing': 'การลบ',
  'disconnects its POS devices. Its sales history is kept.': 'จะตัดการเชื่อมต่อเครื่องขายของสาขานั้น ประวัติการขายยังคงอยู่',
  'Owner password': 'รหัสผ่านเจ้าของร้าน',
  'Search branches': 'ค้นหาสาขา',
  'Choose a branch to link the device.': 'เลือกสาขาเพื่อเชื่อมต่ออุปกรณ์',
  'No matching branches': 'ไม่พบสาขาที่ตรงกัน',
  'Edit device': 'แก้ไขอุปกรณ์',
  'Device name': 'ชื่ออุปกรณ์',
  'New PIN (optional)': 'รหัส PIN ใหม่ (ไม่บังคับ)',
  'Device updated': 'อัปเดตอุปกรณ์แล้ว',
  'Disconnect device': 'ยกเลิกการเชื่อมต่ออุปกรณ์',
  'Device disconnected': 'ยกเลิกการเชื่อมต่ออุปกรณ์แล้ว',
  'Device role': 'บทบาทของอุปกรณ์',
  'Cashier': 'พนักงานขาย',
  'Manager': 'ผู้จัดการ',
  'Owner': 'เจ้าของร้าน',
  'Full POS access. Requires the shop owner to sign in before unlocking.': 'เข้าถึงระบบขายได้ทั้งหมด เจ้าของร้านต้องเข้าสู่ระบบก่อนปลดล็อก',
  'Operate the POS, view branch reports, and update existing stock.': 'ใช้งานระบบขาย ดูรายงานของสาขา และอัปเดตสต็อกที่มีอยู่',
  'Take orders and payments and manage open tables.': 'รับออเดอร์ รับชำระเงิน และจัดการโต๊ะที่เปิดอยู่',
  'Available': 'ว่าง', 'Occupied': 'ไม่ว่าง', 'Add table': 'เพิ่มโต๊ะ', 'No tables yet': 'ยังไม่มีโต๊ะ',
  'Table size': 'ขนาดโต๊ะ', 'Square': 'สี่เหลี่ยมจัตุรัส', 'Rectangle': 'สี่เหลี่ยมผืนผ้า', 'Joined squares': 'โต๊ะจัตุรัสต่อกัน',
  'Chair layout': 'การจัดเก้าอี้', 'Top': 'ด้านบน', 'Right': 'ด้านขวา', 'Bottom': 'ด้านล่าง', 'Left': 'ด้านซ้าย',
  'Rotate table': 'หมุนโต๊ะ',
  'Edit grid': 'แก้ไขขนาดผัง', 'Columns': 'คอลัมน์', 'Rows': 'แถว',
  'Move tables inside the new grid before resizing': 'ย้ายโต๊ะให้อยู่ในขนาดผังใหม่ก่อนปรับขนาด',
  'Table setup': 'ตั้งค่าโต๊ะ', 'Chairs': 'เก้าอี้', 'Row': 'แถว', 'Column': 'คอลัมน์',
  'Set the table names, chair counts, and positions on the floor.': 'ตั้งชื่อโต๊ะ จำนวนเก้าอี้ และตำแหน่งในผังร้าน',
  'Combine tables': 'รวมโต๊ะ', 'Combined': 'รวมโต๊ะแล้ว',
  'The selected tables will share one order and bill.': 'โต๊ะที่เลือกจะใช้รายการอาหารและบิลเดียวกัน',
  'Select a table': 'เลือกโต๊ะ', 'Guests': 'จำนวนลูกค้า', 'Edit guest count': 'แก้ไขจำนวนลูกค้า', 'Seats': 'ที่นั่ง',
  'Avg. per guest': 'ยอดเฉลี่ยต่อคน', 'Move table': 'ย้ายโต๊ะ', 'Destination table': 'โต๊ะปลายทาง',
  'The guests and saved order will move to the selected table.': 'ลูกค้าและรายการที่บันทึกจะย้ายไปยังโต๊ะที่เลือก',
  'Add an available table with enough seats to move this order.': 'เพิ่มโต๊ะว่างที่มีที่นั่งเพียงพอเพื่อย้ายรายการนี้',
  'No items yet': 'ยังไม่มีสินค้า', 'View order': 'ดูรายการ', 'Add items': 'เพิ่มสินค้า',
  'Close table': 'ปิดโต๊ะ', 'Open table': 'เปิดโต๊ะ', 'Edit table': 'แก้ไขโต๊ะ',
  'The table will be removed from the floor.': 'โต๊ะนี้จะถูกลบออก', 'Refresh tables': 'รีเฟรชโต๊ะ',
  'Import menu': 'นำเข้าเมนู', 'Download template': 'ดาวน์โหลดตัวอย่าง',
  'Drop your CSV file here': 'วางไฟล์ CSV ที่นี่', 'Choose another file': 'เลือกไฟล์อื่น',
  'Choose CSV': 'เลือก CSV', 'Please wait…': 'โปรดรอ…', 'Importing…': 'กำลังนำเข้า…',
  'Status': 'สถานะ', 'Duplicate name': 'ชื่อซ้ำ', 'New': 'ใหม่',
  'Menu CSV file': 'ไฟล์ CSV เมนู', 'Menu categories': 'หมวดหมู่เมนู', 'All': 'ทั้งหมด',
  'CSV · up to 500 items · 1 MB maximum': 'CSV · สูงสุด 500 รายการ · ไม่เกิน 1 MB',
  'Prices are in baht. Blank prices become ฿0. Existing item names are skipped.': 'ราคาเป็นบาท ช่องราคาที่ว่างจะเป็น ฿0 และข้ามชื่อสินค้าที่มีอยู่แล้ว',
  'Columns: Product, Category, Price, Add-ons. Product names are required; Price can be blank. Add-ons: Cream cheese:10|Pearls:5.': 'คอลัมน์: สินค้า หมวดหมู่ ราคา ของเพิ่ม ต้องใส่ชื่อสินค้า ส่วนราคาเว้นว่างได้ ตัวอย่างของเพิ่ม: Cream cheese:10|Pearls:5',
  'Billing': 'การชำระเงิน',
  'Monthly': 'รายเดือน',
  'Yearly': 'รายปี',
  'OPOS Monthly': 'OPOS รายเดือน',
  'OPOS Yearly': 'OPOS รายปี',
  'OPOS Weekly': 'OPOS รายสัปดาห์',
  'OPOS Daily': 'OPOS รายวัน',
  'Choose your plan': 'เลือกแพ็กเกจของคุณ',
  'One plan for your whole shop. Manage or cancel it any time from Settings → Billing.': 'แพ็กเกจเดียวสำหรับทั้งร้าน จัดการหรือยกเลิกได้ทุกเมื่อที่ ตั้งค่า → การชำระเงิน ครับ',
  'Subscribe': 'สมัครใช้งาน',
  "You'll be taken to Stripe's secure checkout. OPOS never sees your card details.": 'ระบบจะพาไปหน้าชำระเงินที่ปลอดภัยของ Stripe OPOS ไม่เห็นข้อมูลบัตรของคุณครับ',
  'Not now': 'ไว้ทีหลัง',
  "You're subscribed": 'สมัครใช้งานเรียบร้อยแล้ว',
  'Thanks! Your plan is active. It can take a few seconds to show up in Settings.': 'ขอบคุณครับ แพ็กเกจของคุณเปิดใช้งานแล้ว อาจใช้เวลาสักครู่กว่าจะแสดงในหน้าตั้งค่า',
  'Confirming your payment…': 'กำลังยืนยันการชำระเงิน…',
  'This usually takes a few seconds. You can keep this page open.': 'ปกติใช้เวลาไม่กี่วินาที เปิดหน้านี้ค้างไว้ได้เลยครับ',
  'Back to OPOS': 'กลับไปที่ OPOS',
  'View billing': 'ดูการชำระเงิน',
  'Checkout cancelled': 'ยกเลิกการชำระเงินแล้ว',
  "You haven't been charged. You can subscribe whenever you're ready.": 'ยังไม่มีการตัดเงินครับ พร้อมเมื่อไหร่ค่อยสมัครได้เลย',
  'Manage billing': 'จัดการการชำระเงิน',
  'Update payment': 'อัปเดตการชำระเงิน',
  'View plans': 'ดูแพ็กเกจ',
  'Resume plan': 'ใช้แพ็กเกจต่อ',
  'Subscribe again': 'สมัครใช้งานอีกครั้ง',
  'No plan': 'ยังไม่มีแพ็กเกจ',
  'Free trial': 'ทดลองใช้ฟรี',
  'Active': 'ใช้งานอยู่',
  'Payment failed': 'ชำระเงินไม่สำเร็จ',
  'Canceled': 'ยกเลิกแล้ว',
  'Expired': 'หมดอายุ',
  "Your shop doesn't have an active plan.": 'ร้านของคุณยังไม่มีแพ็กเกจที่ใช้งานอยู่',
  "Your last checkout wasn't completed. You haven't been charged.": 'การชำระเงินครั้งล่าสุดยังไม่เสร็จสมบูรณ์ ยังไม่มีการตัดเงินครับ',
  "We couldn't collect your last payment. Update your payment method to keep your plan active.": 'เก็บเงินงวดล่าสุดไม่สำเร็จ กรุณาอัปเดตวิธีชำระเงินเพื่อให้แพ็กเกจยังใช้งานต่อได้ครับ',
  'Payment failed. Update your payment method to keep your plan active.': 'ชำระเงินไม่สำเร็จ กรุณาอัปเดตวิธีชำระเงินเพื่อให้แพ็กเกจยังใช้งานต่อได้ครับ',
  'Your plan has expired. Subscribe to continue with OPOS.': 'แพ็กเกจหมดอายุแล้ว สมัครใช้งานเพื่อใช้ OPOS ต่อครับ',
  'Your free trial ends soon.': 'ช่วงทดลองใช้ฟรีจะสิ้นสุดเร็ว ๆ นี้',
  'Your plan ends soon. Resume it to keep your plan.': 'แพ็กเกจจะสิ้นสุดเร็ว ๆ นี้ ใช้แพ็กเกจต่อเพื่อไม่ให้หยุดชะงักครับ',
  'Dismiss': 'ปิด',
  'Your plan has expired': 'แพ็กเกจของคุณหมดอายุแล้ว',
  'Some parts of OPOS are paused until you subscribe again.': 'บางส่วนของ OPOS จะหยุดใช้งานชั่วคราวจนกว่าจะสมัครใช้งานอีกครั้งครับ',
  'Still works': 'ยังใช้ได้',
  'Paused': 'หยุดชั่วคราว',
  'TBD by Martin': 'รอ Martin ตัดสินใจ',
  'Loading price…': 'กำลังโหลดราคา…',
  "Couldn't load the price. Check your connection and try again.": 'โหลดราคาไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้งครับ',
  'Retry': 'ลองใหม่',
  'Opening secure checkout…': 'กำลังเปิดหน้าชำระเงินที่ปลอดภัย…',
  'Opening billing…': 'กำลังเปิดหน้าจัดการการชำระเงิน…',
  "Couldn't open checkout. Check your connection and try again.": 'เปิดหน้าชำระเงินไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้งครับ',
  "Couldn't open billing. Try again in a moment.": 'เปิดหน้าจัดการการชำระเงินไม่สำเร็จ ลองอีกครั้งในอีกสักครู่ครับ',
  'Taking you to Stripe…': 'กำลังพาไปที่ Stripe…',
  "Please don't close this page.": 'กรุณาอย่าปิดหน้านี้นะครับ',
  'Manage the current subscription instead': 'จัดการการสมัครปัจจุบันแทน',
  'Subscribe before managing billing': 'สมัครใช้งานก่อนจัดการการชำระเงิน',
  'Billing is managed by the shop owner': 'เจ้าของร้านเป็นผู้จัดการการเรียกเก็บเงิน',
  'Billing is not configured': 'ยังไม่ได้ตั้งค่าการเรียกเก็บเงิน',
  'Yearly billing is not available': 'ยังไม่มีแพ็กเกจรายปี',
  'Choose a monthly or yearly plan': 'เลือกแพ็กเกจรายเดือนหรือรายปี',
  'Choose a supported currency': 'เลือกสกุลเงินที่รองรับ',
  'Currency': 'สกุลเงิน',
  'Plan length': 'ระยะเวลาแพ็กเกจ',
  'THB': 'บาท',
  'USD': 'ดอลลาร์สหรัฐ',
  '/ month': '/ เดือน',
  '/ year': '/ ปี',
  '/ week': '/ สัปดาห์',
  '/ day': '/ วัน',
}

const originalText = new WeakMap<Text, string>()
const originalAttributes = new WeakMap<Element, Map<string, string>>()
const attributes = ['aria-label', 'placeholder', 'title', 'alt'] as const

const shortDateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

export function dateLocale(language: Language) {
  // Buddhist calendar. Switch to th-TH-u-ca-gregory for Gregorian years.
  return language === 'th' ? 'th-TH' : 'en-US'
}

export function formatDate(value: string | number | Date, language: Language) {
  return new Intl.DateTimeFormat(dateLocale(language), shortDateOptions).format(new Date(value))
}

export function translate(value: string) {
  const match = /^(\s*)(.*?)(\s*)$/s.exec(value)
  if (!match) return value
  const translated = thai[match[2]] ?? billingPhrase(match[2])
    ?? match[2].replace(/^(\d+) guests?$/, '$1 คน')
      .replace(/^(\d+) seats$/, '$1 ที่นั่ง')
      .replace(/^(\d+) new items? · (\d+) skipped$/, 'ใหม่ $1 รายการ · ข้าม $2 รายการ')
      .replace(/^Add (\d+) items?$/, 'เพิ่ม $1 รายการ')
      .replace(/^Payment method (\d+)$/, 'วิธีชำระเงินที่ $1')
      .replace(/^Remove payment method (\d+)$/, 'ลบวิธีชำระเงินที่ $1')
      .replace(/^Total: (.+)$/, 'รวม: $1')
      .replace(/^Sale #(\d+) recorded: (.+)$/, 'บันทึกการขาย #$1 แล้ว: $2')
      .replace(/^Add to basket · (.+)$/, 'เพิ่มลงตะกร้า · $1')
      .replace(/^Remove one (.+)$/, 'ลด $1 ลง 1')
      .replace(/^Add one (.+)$/, 'เพิ่ม $1 อีก 1')
      .replace(/^Remove (.+)$/, 'ลบ $1')
      .replace(/^(\d+) in basket$/, 'ในตะกร้า $1')
      .replace(/^(\d+) products$/, '$1 รายการ')
      .replace(/^(\d+) remaining$/, 'เหลือ $1')
      .replace(/^Compared with (.+)$/, 'เทียบกับ $1')
  return match[1] + translated + match[3]
}

const billingMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function billingThaiDate(value: string) {
  const match = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})$/.exec(value)
  if (!match) return value
  const date = new Date(Number(match[3]), billingMonths.indexOf(match[2]), Number(match[1]))
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
}

function billingThaiPrice(value: string) {
  return value.replace(/ \/ month\b/g, ' / เดือน').replace(/ \/ year\b/g, ' / ปี').replace(/ \/ week\b/g, ' / สัปดาห์').replace(/ \/ day\b/g, ' / วัน').replace(/ months\b/g, ' เดือน').replace(/ years\b/g, ' ปี').replace(/ weeks\b/g, ' สัปดาห์').replace(/ days\b/g, ' วัน')
}

function billingDayWords(value: string) {
  if (value === 'today') return 'วันนี้'
  if (value === '1 day') return '1 วัน'
  const many = /^(\d+) days$/.exec(value)
  return many ? `${many[1]} วัน` : value
}

function billingPhrase(text: string) {
  if (text === 'Ends today') return 'สิ้นสุดวันนี้'
  const daysLeft = /^(\d+) days? left$/.exec(text)
  if (daysLeft) return `เหลืออีก ${daysLeft[1]} วัน`
  const trialBody = /^Your free trial ends on (.+)\. After that it's (.+)\.$/.exec(text)
  if (trialBody) return `ช่วงทดลองใช้ฟรีสิ้นสุดวันที่ ${billingThaiDate(trialBody[1])} หลังจากนั้นเดือนละ ${trialBody[2].replace(/ \/ (?:\d+ )?(?:month|year|week|day)s?$/, '')} ครับ`
  const renews = /^Renews on (.+)$/.exec(text)
  if (renews) return `ต่ออายุวันที่ ${billingThaiDate(renews[1])}`
  const ending = /^Your plan ends on (.+)\. You can keep using OPOS until then\.$/.exec(text)
  if (ending) return `แพ็กเกจจะสิ้นสุดวันที่ ${billingThaiDate(ending[1])} ใช้งาน OPOS ได้ถึงวันนั้นครับ`
  const ended = /^Your plan ended on (.+)\.$/.exec(text)
  if (ended) return `แพ็กเกจสิ้นสุดเมื่อวันที่ ${billingThaiDate(ended[1])}`
  const bannerEnding = /^Your plan ends in (.+) \((.+)\)\. Resume it to keep your plan\.$/.exec(text)
  if (bannerEnding) return `แพ็กเกจจะสิ้นสุดใน ${billingDayWords(bannerEnding[1])} (${billingThaiDate(bannerEnding[2])}) ใช้แพ็กเกจต่อเพื่อไม่ให้หยุดชะงักครับ`
  const bannerEndingToday = /^Your plan ends today \((.+)\)\. Resume it to keep your plan\.$/.exec(text)
  if (bannerEndingToday) return `แพ็กเกจจะสิ้นสุดวันนี้ (${billingThaiDate(bannerEndingToday[1])}) ใช้แพ็กเกจต่อเพื่อไม่ให้หยุดชะงักครับ`
  const bannerTrial = /^Your free trial ends in (.+) \((.+)\)\.$/.exec(text)
  if (bannerTrial) return `ช่วงทดลองใช้ฟรีจะสิ้นสุดใน ${billingDayWords(bannerTrial[1])} (${billingThaiDate(bannerTrial[2])})`
  const bannerTrialToday = /^Your free trial ends today \((.+)\)\.$/.exec(text)
  if (bannerTrialToday) return `ช่วงทดลองใช้ฟรีจะสิ้นสุดวันนี้ (${billingThaiDate(bannerTrialToday[1])})`
  const save = /^Save (.+) a year$/.exec(text)
  if (save) return `ประหยัด ${save[1]} ต่อปี`
  const oposLine = /^OPOS · (.+)$/.exec(text)
  if (oposLine) return `OPOS · ${billingThaiPrice(oposLine[1])}`
  const planLine = /^(OPOS Monthly|OPOS Yearly|OPOS Weekly|OPOS Daily) · (.+)$/.exec(text)
  if (planLine) {
    const names: Record<string, string> = { 'OPOS Monthly': 'OPOS รายเดือน', 'OPOS Yearly': 'OPOS รายปี', 'OPOS Weekly': 'OPOS รายสัปดาห์', 'OPOS Daily': 'OPOS รายวัน' }
    return `${names[planLine[1]]} · ${billingThaiPrice(planLine[2])}`
  }
  const price = /^(.+ )?\/ (\d+ )?(month|year|week|day)s?$/.exec(text)
  if (price) return billingThaiPrice(text)
  return null
}

export function applyLanguage(language: Language) {
  document.documentElement.lang = language === 'th' ? 'th' : 'en'
  const visit = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE) {
      const node = root as Text
      if (node.parentElement?.closest('[translate="no"]')) return
      const current = node.nodeValue || ''
      const previous = originalText.get(node)
      if (language === 'th') {
        if (previous !== undefined && current === translate(previous)) return
        originalText.set(node, current)
        const next = translate(current)
        if (next !== current) node.nodeValue = next
      } else if (previous !== undefined && current === translate(previous)) {
        node.nodeValue = previous
      }
      return
    }
    if (root.nodeType !== Node.ELEMENT_NODE) return
    const element = root as Element
    if (element.closest('[translate="no"]')) return
    for (const attribute of attributes) {
      const current = element.getAttribute(attribute)
      if (current === null) continue
      let originals = originalAttributes.get(element)
      const previous = originals?.get(attribute)
      if (language === 'th') {
        if (previous !== undefined && current === translate(previous)) continue
        if (!originals) { originals = new Map(); originalAttributes.set(element, originals) }
        originals.set(attribute, current)
        const next = translate(current)
        if (next !== current) element.setAttribute(attribute, next)
      } else if (previous !== undefined && current === translate(previous)) {
        element.setAttribute(attribute, previous)
      }
    }
    for (const child of element.childNodes) visit(child)
  }
  visit(document.body)
  const observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') visit(mutation.target)
      else if (mutation.type === 'attributes') visit(mutation.target)
      else for (const node of mutation.addedNodes) visit(node)
    }
  })
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...attributes] })
  return () => observer.disconnect()
}
