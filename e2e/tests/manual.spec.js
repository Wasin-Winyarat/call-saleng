// ปุ่ม "คู่มือการใช้งาน" ของแต่ละ role: มีทั้งหน้า login และเมนูหลัง login และลิงก์ไปไฟล์ PDF ที่มีอยู่จริง
const { test, expect, loginUser, loginAdmin, loginSaleng } = require('../lib/fixtures');

// เช็กว่าลิงก์เปิดแท็บใหม่ และไฟล์ปลายทางเป็น PDF จริง (ไม่ใช่ 404)
async function expectPdfLink(page, locator, fileName) {
  await expect(locator).toBeVisible();
  await expect(locator).toHaveAttribute('target', '_blank');
  const href = await locator.getAttribute('href');
  expect(href).toContain(`manual/${fileName}`);
  const res = await page.request.get(new URL(href, page.url()).href);
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');
}

test('ลูกค้า: คู่มือ PDF ที่หน้า login, หน้าหลัก และโปรไฟล์', async ({ page, seed }) => {
  await page.goto('/login/index.html');
  await expectPdfLink(page, page.locator('#manualLink'), 'user-manual.pdf');

  await loginUser(page, seed.users.A);
  await expectPdfLink(page, page.locator('#manualLink'), 'user-manual.pdf');

  await page.goto('/profile/index.html');
  await expectPdfLink(page, page.locator('#manualLink'), 'user-manual.pdf');
});

test('ซาเล้ง: คู่มือ PDF ที่หน้า login และหัวหน้างาน', async ({ page, seed }) => {
  await page.goto('/saleng/login/index.html');
  await expectPdfLink(page, page.locator('#manualLink'), 'saleng-manual.pdf');

  await loginSaleng(page, seed.salengs.S1);
  await expectPdfLink(page, page.locator('#manualLink'), 'saleng-manual.pdf');
});

test('Admin: คู่มือ PDF ที่หน้า login และแถบหัวทุกหน้า', async ({ page, seed }) => {
  await page.goto('/admin/index.html');
  await expectPdfLink(page, page.locator('#manualLink'), 'admin-manual.pdf');

  await loginAdmin(page, seed.admin);
  await expectPdfLink(page, page.locator('#adminManualLink'), 'admin-manual.pdf');

  for (const p of ['/admin/salengs/index.html', '/admin/banners/index.html']) {
    await page.goto(p);
    await expectPdfLink(page, page.locator('#adminManualLink'), 'admin-manual.pdf');
  }
});

test('กล่องรหัสทดสอบ: คลิกแถวแล้วกรอกฟอร์ม login ให้ (Admin / ซาเล้ง)', async ({ page }) => {
  await page.goto('/admin/index.html');
  await page.locator('#testCreds .test-cred-row', { hasText: 'admin1' }).click();
  await expect(page.locator('#login_identifier')).toHaveValue('admin1');
  await expect(page.locator('#password')).toHaveValue('Demo1234!');

  await page.goto('/saleng/login/index.html');
  await expect(page.locator('#testCreds .test-cred-row')).toHaveCount(11) // 3 คนเดิม + ตำบลละ 2 คน;
  await page.locator('#testCreds .test-cred-row', { hasText: 'ป้าแดง' }).click();
  await expect(page.locator('#phone')).toHaveValue('0822222222');
  await expect(page.locator('#password')).toHaveValue('Demo1234!');
});
