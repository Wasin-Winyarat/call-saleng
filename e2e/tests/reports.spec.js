// ฝั่ง Admin: เมนูรายงาน + ค้นหา (spec 20261129-003) — อ่านข้อมูลอย่างเดียว
const fs = require('fs');
const { test, expect, loginUser, loginAdmin } = require('../lib/fixtures');
const { createRequest, matchedTo } = require('../lib/seed');
const emu = require('../lib/emulator');

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const statValue = (scope, label) => scope.locator('.stat-card', { has: scope.page().locator('.stat-label', { hasText: new RegExp(`^${label}$`) }) }).locator('.stat-value');

async function openReports(page, admin) {
  await loginAdmin(page, admin);
  await page.locator('#adminMenu summary').click();
  await page.locator('.admin-nav-item', { hasText: 'รายงาน' }).click();
  await expect(page).toHaveURL(/\/admin\/reports\/index\.html/);
  await expect(page.locator('#loadState')).toBeHidden();
}

test('ไม่ใช่ admin → เข้าหน้ารายงานไม่ได้', async ({ page, seed }) => {
  await loginUser(page, seed.users.A);
  await page.goto('/admin/reports/index.html');
  await expect(page).toHaveURL(/\/admin\/index\.html/);
});

test('ภาพรวม: นับตามสถานะในช่วงวันที่ + อัตราสำเร็จ + เปลี่ยนช่วงวันที่/ตัวกรอง', async ({ page, seed }) => {
  const { A, B } = seed.users;
  const s1 = seed.salengs.S1;
  await createRequest(A); // รอตรวจสอบ (เวียง)
  await createRequest(B, { status: 'completed', ...matchedTo(s1) }); // รอบเวียง
  await createRequest(B, { status: 'cancelled', cancel_reason: 'ที่อยู่นอกเขตเทศบาล' });
  await createRequest(A, { status: 'completed', created_at: daysAgo(40) }); // อยู่นอก 30 วัน

  await openReports(page, seed.admin);
  const tab = page.locator('#tab-overview');
  await expect(statValue(tab, 'รายการทั้งหมด')).toHaveText('3');
  await expect(statValue(tab, 'เสร็จสิ้น')).toHaveText('1');
  await expect(statValue(tab, 'ยกเลิก')).toHaveText('1');
  await expect(statValue(tab, 'อัตราสำเร็จ')).toHaveText('33%');
  // กล่องสถานะ flow เดิม (เปิดให้ซาเล้งรับเอง / รอ Confirm) ไม่แสดงเมื่อไม่มีงานค้าง
  await expect(tab.locator('.stat-label')).toHaveText(['รายการทั้งหมด', 'รอมอบหมายซาเล้ง', 'ยืนยันแล้ว', 'เสร็จสิ้น', 'ยกเลิก', 'อัตราสำเร็จ']);
  await expect(tab).toContainText('ที่อยู่นอกเขตเทศบาล');

  await page.locator('#rangeSelect').selectOption('90');
  await expect(statValue(tab, 'รายการทั้งหมด')).toHaveText('4');

  await page.locator('#areaSelect').selectOption('รอบเวียง');
  await expect(statValue(tab, 'รายการทั้งหมด')).toHaveText('2');
});

test('ภาพรวม: รายการด่วน — รอตรวจเกิน 24 ชม. แสดงและกดไปเปิดคำขอได้', async ({ page, seed }) => {
  const id = await createRequest(seed.users.A, { created_at: daysAgo(2) });
  await openReports(page, seed.admin);
  const urgent = page.locator('.urgent-item', { hasText: seed.users.A.name });
  await expect(urgent).toContainText('รอตรวจสอบนาน');
  await urgent.click();
  await expect(page.locator(`.request-card.open[data-id="${id}"]`)).toBeVisible();
  // ?open= ถูกลบออกจาก URL ทันที → refresh แล้วการ์ดย่อกลับหมด
  await expect(page).toHaveURL(/\/admin\/dashboard\/index\.html$/);
  await page.reload();
  await expect(page.locator(`.request-card[data-id="${id}"]`)).toBeVisible();
  await expect(page.locator('.request-card.open')).toHaveCount(0);
});

test('ตามตำบล: เลือกตำบล → จำนวนครั้งต่อลูกค้า → กดชื่อไปค้นหารายการของคนนั้น', async ({ page, seed }) => {
  const { A, B } = seed.users;
  await createRequest(A, { waste_types: ['กระดาษ'] });
  await createRequest(B, { waste_types: ['เหล็ก'] });
  // S2 ลงทะเบียนสันทราย แต่ Admin มอบหมายงานรอบเวียงให้ → นับใน "ซาเล้งที่รับงาน" ไม่นับใน "ที่ลงทะเบียน"
  await createRequest(B, { waste_types: ['ขวดแก้ว'], status: 'completed', ...matchedTo(seed.salengs.S2, { channel: 'admin_assign' }) });

  await openReports(page, seed.admin);
  await page.locator('#tabRow .chip', { hasText: 'ตามตำบล' }).click();

  const row = page.locator('#areaTable tr[data-area="รอบเวียง"]');
  await expect(row.locator('td').nth(1)).toHaveText('2');
  await expect(row.locator('td').nth(6)).toHaveText('1'); // ซาเล้งที่ลงทะเบียน: S1 (PENDING/SUSPENDED ไม่นับ)
  await expect(row.locator('td').nth(7)).toHaveText('1'); // ซาเล้งที่รับงาน: S2
  // เวียง: S1 + PENDING + SUSPENDED ลงทะเบียนไว้ แต่นับเฉพาะที่อนุมัติแล้วและไม่ถูกระงับ → 1
  await expect(page.locator('#areaTable tr[data-area="เวียง"] td').nth(6)).toHaveText('1');
  // ริมกกไม่มีซาเล้งลงทะเบียน → เลข 0 เน้นสีเตือน
  await expect(page.locator('#areaTable tr[data-area="ริมกก"] td').nth(6).locator('.tag-warn')).toHaveText('0');
  // ตำบลในเขตบริการแสดงครบ 4 ตำบลแม้ไม่มีคำขอ
  await expect(page.locator('#areaTable tbody tr')).toHaveCount(4);

  await row.click();
  await expect(page.locator('#areaSelect')).toHaveValue('รอบเวียง');
  const customer = page.locator('#customerTable tr[data-phone]');
  await expect(customer).toHaveCount(1);
  await expect(customer).toContainText(B.name);
  await expect(customer.locator('td').nth(2)).toHaveText('2');
  const detail = page.locator('#tab-area');
  await expect(statValue(detail, 'ซาเล้งที่ลงทะเบียน')).toHaveText('1 คน');
  await expect(statValue(detail, 'ซาเล้งที่รับงาน')).toHaveText('1 คน');

  await customer.click();
  await expect(page.locator('#searchInput')).toHaveValue(B.phone);
  await expect(page.locator('#searchTable tbody tr')).toHaveCount(2);
});

test('ค้นหา: เบอร์มีขีด / ทะเบียนซาเล้ง / หลายคำ + เรียงคอลัมน์ + กดแถวไปหน้าจัดการคำขอ', async ({ page, seed }) => {
  const { A, B } = seed.users;
  const s1 = seed.salengs.S1;
  await createRequest(A, { notes: 'ฝากไว้หน้าบ้าน' });
  const matchedId = await createRequest(B, { status: 'confirmed', ...matchedTo(s1) });
  await createRequest(B, { landmark: 'ข้างร้านกาแฟ' });

  await openReports(page, seed.admin);
  await page.locator('#tabRow .chip', { hasText: 'ค้นหารายการ' }).click();
  const rows = page.locator('#searchTable tbody tr');
  await expect(rows).toHaveCount(3);

  await page.locator('#searchInput').fill('082-345-6789');
  await expect(rows).toHaveCount(2);

  await page.locator('#searchInput').fill(s1.plate);
  await expect(rows).toHaveCount(1);

  await page.locator('#searchInput').fill('ร้านกาแฟ รอบเวียง');
  await expect(rows).toHaveCount(1);

  await page.locator('#searchInput').fill('ไม่มีคำนี้แน่นอน');
  await expect(page.locator('#searchResult')).toContainText('ไม่พบรายการ');

  await page.locator('#searchInput').fill('');
  await page.locator('#searchTable th[data-key="contact_name"]').click();
  await expect(rows.first()).toContainText(B.name); // สมชาย < สมหญิง
  await page.locator('#searchTable th[data-key="contact_name"]').click();
  await expect(rows.first()).toContainText(A.name);

  await page.locator('#statusSelect').selectOption('confirmed');
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  await expect(page.locator(`.request-card.open[data-id="${matchedId}"]`)).toBeVisible();
});

test('ค้นหา: Export CSV มี BOM + หัวตาราง + เฉพาะรายการที่ค้นเจอ', async ({ page, seed }) => {
  await createRequest(seed.users.A, { notes: 'มีคำว่า "อัญประกาศ", และจุลภาค' });
  await createRequest(seed.users.B);
  await openReports(page, seed.admin);
  await page.locator('#tabRow .chip', { hasText: 'ค้นหารายการ' }).click();
  await page.locator('#searchInput').fill(seed.users.A.name);

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#searchCsvBtn').click()]);
  expect(download.suggestedFilename()).toMatch(/^report-requests-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  const lines = csv.slice(1).split('\r\n');
  expect(lines[0]).toContain('รหัสรายการ,สร้างเมื่อ,ลูกค้า,เบอร์โทร,ตำบล,หมู่');
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain(seed.users.A.name);
  expect(lines[1]).toContain('"มีคำว่า ""อัญประกาศ"", และจุลภาค"');
});

test('ซาเล้ง: งานที่ปิดได้ + ยกเลิกหลังยืนยัน (จาก request_matches)', async ({ page, seed }) => {
  const { A, B } = seed.users;
  const s1 = seed.salengs.S1;
  await createRequest(A, { status: 'completed', ...matchedTo(s1) });
  await createRequest(B, { status: 'completed', ...matchedTo(s1) });
  await createRequest(B, { status: 'confirmed', ...matchedTo(s1) });
  await emu.setDoc('request_matches/m1', {
    request_id: 'x', saleng_id: s1.uid, match_channel: 'self_pick', match_status: 'cancelled',
    ended_by: 'saleng', end_reason: 'รถเสีย', ended_at: new Date(), cancelled_after_confirm: true,
  });

  await openReports(page, seed.admin);
  await page.locator('#tabRow .chip', { hasText: 'ซาเล้ง' }).click();
  const first = page.locator('#salengTable tbody tr').first();
  await expect(first).toContainText(s1.name);
  const cells = first.locator('td');
  await expect(cells.nth(5)).toHaveText('2'); // งานที่ปิดได้
  await expect(cells.nth(6)).toHaveText('1'); // ถืองานอยู่
  await expect(cells.nth(8)).toHaveText('1'); // ยกเลิกหลังยืนยัน
  await expect(page.locator('#salengTable tbody tr')).toHaveCount(Object.keys(seed.salengs).length);
});
