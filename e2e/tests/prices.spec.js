// ประเภทขยะ + ราคากลาง (Admin จัดการ) / หน้าราคาและฟอร์มเรียกรถของลูกค้า / ค่าเรียกเก็บขยะแบบขั้น / ใบเสร็จฝั่ง Admin
const { test, expect, loginUser, loginAdmin, loginSaleng, openAdminCard } = require('../lib/fixtures');
const { createRequest, matchedTo } = require('../lib/seed');
const emu = require('../lib/emulator');

async function seedTypes() {
  await emu.setDoc('waste_types/paper', { name: 'กระดาษ', is_active: true, price_per_kg: 3, display_order: 0 });
  await emu.setDoc('waste_types/plastic', { name: 'พลาสติก', is_active: true, price_per_kg: 8.5, display_order: 1 });
  await emu.setDoc('waste_types/glass', { name: 'ขวดแก้ว', is_active: false, price_per_kg: 1, display_order: 2 });
}

test('ค่าเรียกเก็บขยะตามน้ำหนักรวม: <10 = 20, 10–30 = 10, >30 = 5 และหักไม่เกินยอดรวม', async ({ page }) => {
  await page.goto('/prices/index.html');
  const results = await page.evaluate(() => [9.9, 10, 30, 30.1].map((kg) => receiptTotals([{ weight_kg: kg, line_amount: 100 }]))
    .concat([receiptTotals([{ weight_kg: 3, line_amount: 12 }])]));
  expect(results.map((r) => r.platform_fee_amount)).toEqual([20, 10, 10, 5, 12]);
  expect(results.map((r) => r.user_received_amount)).toEqual([80, 90, 90, 95, 0]);
  // หลายรายการรวมน้ำหนักกันก่อนเลือกขั้น
  const multi = await page.evaluate(() => receiptTotals([{ weight_kg: 6, line_amount: 18 }, { weight_kg: 5, line_amount: 40 }]));
  expect(multi).toMatchObject({ total_weight_kg: 11, total_amount: 58, platform_fee_amount: 10, user_received_amount: 48 });
});

test('Admin: ยังไม่มีประเภท → เพิ่มชุดเริ่มต้น → ตั้งราคา → เพิ่มประเภทใหม่ → ปิดใช้งาน', async ({ page, seed }) => {
  await loginAdmin(page, seed.admin);
  await page.locator('#adminMenu summary').click();
  await page.locator('.admin-nav-item', { hasText: 'ราคากลาง' }).click();
  await expect(page).toHaveURL(/\/admin\/prices\/index\.html/);

  await page.locator('#seedDefaultsBtn').click();
  const rows = page.locator('.type-table tbody tr');
  await expect(rows).toHaveCount(5);

  const paper = rows.filter({ hasText: 'กระดาษ' });
  await paper.locator('.price-input').fill('3.5');
  await paper.locator('[data-act="save"]').click();
  await expect(page.locator('#toast')).toContainText('บันทึกราคากระดาษแล้ว');

  await page.locator('#newName').fill('ทองแดง');
  await page.locator('#newPrice').fill('250');
  await page.locator('#addBtn').click();
  await expect(rows).toHaveCount(6);
  // ชื่อซ้ำเพิ่มไม่ได้
  await page.locator('#newName').fill('ทองแดง');
  await page.locator('#addBtn').click();
  await expect(page.locator('#toast')).toContainText('มีประเภท "ทองแดง" อยู่แล้ว');

  // ราคาเป็นข้อความได้ (ของที่ไม่ได้ซื้อเป็นกิโล)
  await page.locator('#newName').fill('เครื่องใช้ไฟฟ้าเก่า');
  await page.locator('#newPrice').fill('ตามสภาพ 50–300 บาท/ชิ้น');
  await page.locator('#addBtn').click();
  await expect(rows).toHaveCount(7);
  await expect(rows.filter({ hasText: 'เครื่องใช้ไฟฟ้าเก่า' }).locator('.price-input')).toHaveValue('ตามสภาพ 50–300 บาท/ชิ้น');
  // แก้ราคาตัวเลขเป็นข้อความ แล้วกลับเป็นตัวเลข
  const plastic = rows.filter({ hasText: 'พลาสติก' });
  await plastic.locator('.price-input').fill('รับซื้อตามชนิด');
  await plastic.locator('[data-act="save"]').click();
  await expect(page.locator('#toast')).toContainText('บันทึกราคาพลาสติกแล้ว');
  await expect.poll(async () => (await emu.listDocs('waste_types')).find((t) => t.name === 'พลาสติก').price_text).toBe('รับซื้อตามชนิด');
  await plastic.locator('.price-input').fill('1,200');
  await plastic.locator('[data-act="save"]').click();
  await expect.poll(async () => (await emu.listDocs('waste_types')).find((t) => t.name === 'พลาสติก').price_per_kg).toBe(1200);

  const glass = rows.filter({ hasText: 'ขวดแก้ว' });
  await glass.locator('[data-act="toggle"]').click(); // confirm() กดตกลงอัตโนมัติ
  await expect(glass.locator('.state-pill')).toHaveText('ปิดใช้งาน');

  const types = await emu.listDocs('waste_types');
  expect(types.find((t) => t.name === 'กระดาษ')).toMatchObject({ price_per_kg: 3.5, is_active: true, updated_by: seed.admin.uid });
  expect(types.find((t) => t.name === 'ทองแดง')).toMatchObject({ price_per_kg: 250, price_text: null, is_active: true });
  expect(types.find((t) => t.name === 'เครื่องใช้ไฟฟ้าเก่า')).toMatchObject({ price_per_kg: null, price_text: 'ตามสภาพ 50–300 บาท/ชิ้น' });
  expect(types.find((t) => t.name === 'พลาสติก')).toMatchObject({ price_per_kg: 1200, price_text: null });
  expect(types.find((t) => t.name === 'ขวดแก้ว')).toMatchObject({ is_active: false });
});

test('Admin แก้ค่าเรียกเก็บขยะ → หน้าราคา / ฟอร์มเรียกรถของลูกค้าแสดงค่าใหม่', async ({ page, seed }) => {
  await loginAdmin(page, seed.admin);
  await page.goto('/admin/prices/index.html');
  await expect(page.locator('#feeLowKg')).toHaveValue('10'); // ยังไม่เคยตั้ง = ค่าเริ่มต้น
  await expect(page.locator('#feeMeta')).toContainText('ค่าเริ่มต้น');
  // ขั้นสุดท้ายน้อยกว่าขั้นแรก → ไม่บันทึก
  await page.locator('#feeHighKg').fill('5');
  await page.locator('#feeSaveBtn').click();
  await expect(page.locator('#toast')).toContainText('น้ำหนักขั้นสุดท้ายต้องมากกว่า');
  await page.locator('#feeLowKg').fill('8');
  await page.locator('#feeHighKg').fill('25');
  await expect(page.locator('#feeMidLabel')).toHaveText('8–25');
  await page.locator('#feeLow').fill('25');
  await page.locator('#feeMid').fill('12');
  await page.locator('#feeHigh').fill('0');
  await page.locator('#feeSaveBtn').click();
  await expect(page.locator('#toast')).toContainText('บันทึกค่าเรียกเก็บขยะแล้ว');
  await expect.poll(async () => (await emu.getDoc('app_settings/fee_tiers'))).toMatchObject({ low_kg: 8, high_kg: 25, fee_low: 25, fee_mid: 12, fee_high: 0, updated_by: seed.admin.uid });
  await expect(page.locator('#feeMeta')).toContainText('แก้ไขล่าสุด');

  await page.goto('/prices/index.html');
  const tiers = page.locator('#priceList .fee-tiers li');
  await expect(tiers).toHaveText([/น้อยกว่า 8 กก.\s*25 บาท/, /8–25 กก.\s*12 บาท/, /มากกว่า 25 กก.\s*0 บาท/]);
  await expect(page.locator('#priceList')).toContainText('หักค่าเรียกเก็บ 12 บาท ได้รับ 158 บาท');

  await loginUser(page, seed.users.A);
  await page.goto('/pickup-request/index.html');
  await expect(page.locator('#feeBox .fee-tiers li').first()).toContainText('น้อยกว่า 8 กก.');
});

test('ลูกค้า: ราคากลางแบบข้อความ (ไม่ได้ซื้อเป็นกิโล) แสดงข้อความนั้นในหน้าราคา', async ({ page }) => {
  await seedTypes();
  await emu.setDoc('waste_types/appliance', { name: 'เครื่องใช้ไฟฟ้าเก่า', is_active: true, price_per_kg: null, price_text: 'ตามสภาพ 50–300 บาท/ชิ้น', display_order: 3 });
  await page.goto('/prices/index.html');
  const row = page.locator('#priceList .price-row', { has: page.locator('.price-row-name', { hasText: /^เครื่องใช้ไฟฟ้าเก่า$/ }) }).first(); // เทสต์ Admin ในไฟล์เดียวกันอาจเพิ่มชื่อเดียวกันไว้แล้ว
  await expect(row).toContainText('ตามสภาพ 50–300 บาท/ชิ้น');
  await expect(row).not.toContainText('บาท/กก.');
});

test('ลูกค้า: หน้าราคาและฟอร์มเรียกรถแสดงเฉพาะประเภทที่เปิดใช้งาน พร้อมราคาและเงื่อนไขค่าเรียกเก็บ', async ({ page, seed }) => {
  await seedTypes();
  await page.goto('/prices/index.html');
  const list = page.locator('#priceList');
  await expect(list).toContainText('กระดาษ');
  await expect(list).toContainText('3 บาท/กก.');
  await expect(list).toContainText('8.5 บาท/กก.');
  await expect(list).not.toContainText('ขวดแก้ว');
  await expect(list.locator('.fee-tiers li')).toHaveText([/น้อยกว่า 10 กก.\s*20 บาท/, /10–30 กก.\s*10 บาท/, /มากกว่า 30 กก.\s*5 บาท/]);
  await expect(list).toContainText('ไม่ต้องจ่ายล่วงหน้า');

  await loginUser(page, seed.users.A);
  await page.goto('/pickup-request/index.html');
  // ประเภทที่เปิดใช้งาน 2 อย่าง + "อื่นๆ" — ในกล่องไม่แสดงราคา (ดูได้ที่หน้าราคา)
  const grid = page.locator('#wasteTypeGrid .checkbox-item');
  await expect(grid).toHaveText([/กระดาษ/, /พลาสติก/, /อื่นๆ/]);
  await expect(page.locator('#wasteTypeGrid')).not.toContainText('บาท/กก.');
  await expect(page.locator('#feeBox')).toContainText('ไม่ต้องจ่ายล่วงหน้า');
});

test('ลูกค้า: แก้ไขคำขอเดิมที่เลือกประเภทที่ถูกปิดใช้งานไปแล้ว ยังเห็นประเภทนั้น', async ({ page, seed }) => {
  await seedTypes();
  const id = await createRequest(seed.users.A, { waste_types: ['ขวดแก้ว'] });
  await loginUser(page, seed.users.A);
  await page.goto(`/pickup-request/index.html?edit=${id}`);
  await expect(page.locator('#wasteTypeGrid .checkbox-item.checked')).toHaveText(/ขวดแก้ว/);
});

test('ยังไม่มีประเภทใน Firestore → ฟอร์มเรียกรถใช้ชุดเริ่มต้น 5 ประเภท', async ({ page, seed }) => {
  await loginUser(page, seed.users.A);
  await page.goto('/pickup-request/index.html');
  await expect(page.locator('#wasteTypeGrid .checkbox-item')).toHaveCount(6); // 5 + อื่นๆ
});

test('Admin เห็นใบเสร็จแบบรายการ (ใบเสร็จเก่า) ในรายละเอียดคำขอที่เสร็จสิ้น / งานเก่าที่ไม่มีใบเสร็จแสดงข้อความแทน', async ({ page, seed }) => {
  const s1 = seed.salengs.S1;
  const withReceipt = await createRequest(seed.users.A, { status: 'completed', ...matchedTo(s1) });
  await emu.setDoc(`receipts/${withReceipt}`, {
    request_id: withReceipt, user_id: seed.users.A.uid, saleng_id: s1.uid, saleng_name: s1.name,
    items: [{ waste_type: 'เหล็ก', weight_kg: 35, line_amount: 140 }],
    total_weight_kg: 35, total_amount: 140, platform_fee_amount: 5, user_received_amount: 135, fee_tier_label: 'มากกว่า 30 กก.', submitted_at: new Date(),
  });
  await createRequest(seed.users.B, { status: 'completed', ...matchedTo(s1) });

  await loginAdmin(page, seed.admin);
  const card = await openAdminCard(page, { status: 'completed', text: seed.users.A.name });
  await expect(card.locator('.receipt')).toContainText('เหล็ก');
  await expect(card.locator('.receipt-fee')).toContainText('มากกว่า 30 กก.');
  await expect(card.locator('.receipt-net')).toContainText('135 บาท');

  const oldCard = await openAdminCard(page, { status: 'completed', text: seed.users.B.name });
  await expect(oldCard).toContainText('ไม่มีใบเสร็จสำหรับงานนี้');
});

test('Admin เห็นรูปใบเสร็จ (ใบเสร็จแบบใหม่ที่ซาเล้งถ่ายรูปแนบ)', async ({ page, seed }) => {
  const s1 = seed.salengs.S1;
  const id = await createRequest(seed.users.A, { status: 'completed', ...matchedTo(s1) });
  await emu.setDoc(`receipts/${id}`, {
    request_id: id, user_id: seed.users.A.uid, saleng_id: s1.uid, saleng_name: s1.name,
    receipt_image: 'data:image/jpeg;base64,/9j/AA==', submitted_at: new Date(),
  });
  await loginAdmin(page, seed.admin);
  const card = await openAdminCard(page, { status: 'completed', text: seed.users.A.name });
  await expect(card.locator('.receipt .receipt-image')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await expect(card.locator('.receipt')).toContainText(s1.name);
  await expect(card.locator('.receipt-table')).toHaveCount(0);
});

test('Admin บันทึกยอดขายของงานที่เสร็จสิ้นได้ (ไม่บังคับ) — ค่าเรียกเก็บตั้งต้นตามขั้นน้ำหนัก แก้ได้', async ({ page, seed }) => {
  await seedTypes();
  const s1 = seed.salengs.S1;
  const id = await createRequest(seed.users.A, { status: 'completed', waste_types: ['กระดาษ'], ...matchedTo(s1) });
  await loginAdmin(page, seed.admin);
  const card = await openAdminCard(page, { status: 'completed', text: seed.users.A.name });
  const box = card.locator('.sales-record');
  await expect(box).toContainText('ยังไม่ได้บันทึก');
  await box.locator('.sales-open-btn').click();

  const row = box.locator('.receipt-row').first();
  await expect(row.locator('.r-type')).toHaveValue('กระดาษ'); // ตั้งต้นจากประเภทในคำขอ
  // ยังไม่กรอก → บันทึกไม่ได้
  await box.locator('.sales-save').click();
  await expect(page.locator('#toast')).toContainText('กรอกน้ำหนัก');
  await row.locator('.r-weight').fill('12');
  await row.locator('.r-amount').fill('40');
  await box.locator('.sales-add').click();
  const row2 = box.locator('.receipt-row').nth(1);
  await row2.locator('.r-type').selectOption('พลาสติก');
  await row2.locator('.r-weight').fill('5');
  await row2.locator('.r-amount').fill('21');
  await expect(box.locator('.sales-fee-input')).toHaveValue('10'); // 17 กก. → ขั้น 10–30 กก. = 10 บาท
  await expect(box.locator('.sales-summary .net')).toContainText('51 บาท'); // 61 − 10
  await box.locator('.sales-fee-input').fill('15'); // แก้ค่าเรียกเก็บเอง
  await expect(box.locator('.sales-summary .net')).toContainText('46 บาท');
  await box.locator('.sales-save').click();
  await expect(page.locator('#toast')).toContainText('บันทึกยอดขายแล้ว');

  const doc = await emu.getDoc(`pickup_requests/${id}`);
  expect(doc.sales_record).toMatchObject({
    items: [{ waste_type: 'กระดาษ', weight_kg: 12, line_amount: 40 }, { waste_type: 'พลาสติก', weight_kg: 5, line_amount: 21 }],
    total_weight_kg: 17, total_amount: 61, platform_fee_amount: 15, user_received_amount: 46, recorded_by: seed.admin.uid,
  });
  await expect(card.locator('.sales-table')).toContainText('พลาสติก');
  await expect(card.locator('.sales-table .receipt-net')).toContainText('46 บาท');

  // แก้ไขได้ภายหลัง (ค่าเดิมเติมให้)
  await card.locator('.sales-open-btn').click();
  await expect(card.locator('.sales-record .receipt-row')).toHaveCount(2);
  await expect(card.locator('.sales-fee-input')).toHaveValue('15');
  await card.locator('.sales-cancel').click();
  await expect(card.locator('.sales-table')).toBeVisible();
});
