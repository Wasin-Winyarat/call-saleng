// ฝั่ง Admin: login / Confirm / Reject (ต้องมีเหตุผล) / แก้วัน-เวลานัด / แชทกับลูกค้า
const { test, expect, loginUser, loginAdmin, openAdminCard, enableSelfPick, loginSaleng } = require('../lib/fixtures');
const { createRequest, futureDate, PASSWORD } = require('../lib/seed');
const emu = require('../lib/emulator');

test.describe('Admin login', () => {
  test('รหัสผ่านผิด → แจ้ง error', async ({ page, seed }) => {
    await page.goto('/admin/index.html');
    await page.locator('#login_identifier').fill('admin1');
    await page.locator('#password').fill('wrong');
    await page.locator('#submitBtn').click();
    await expect(page.locator('#errorBanner')).toContainText('ไม่ถูกต้อง');
  });

  test('บัญชีที่ไม่มีใน admin_accounts → ถูกเด้งออกจาก dashboard', async ({ page, seed }) => {
    // สร้างบัญชี auth โดเมน admin แต่ไม่มี doc ใน admin_accounts
    await emu.signUp('notadmin@callsaleng-admin.app', PASSWORD);
    await page.goto('/admin/index.html');
    await page.locator('#login_identifier').fill('notadmin');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await expect(page).toHaveURL(/\/admin\/index\.html/);
    await expect(page.locator('#requestList')).toHaveCount(0);
  });

  test('login สำเร็จ → เห็นจำนวนคำขอแยกตามสถานะ', async ({ page, seed }) => {
    await createRequest(seed.users.A);
    await createRequest(seed.users.B);
    await createRequest(seed.users.B, { status: 'cancelled' });
    await loginAdmin(page, seed.admin);
    await expect(page.locator('.chip-count[data-count="pending_admin_review"]')).toHaveText('2');
    await expect(page.locator('.chip-count[data-count="cancelled"]')).toHaveText('1');
    await expect(page.locator('.chip-count[data-count=""]')).toHaveText('3');
  });
});

test.describe('ตรวจคำขอ', () => {
  test('คำขอใหม่: ไม่มีปุ่มเปิดให้ซาเล้งรับเอง (ปิด self-pick) — มีส่วนมอบหมายซาเล้ง + Reject / ซ่อนแท็บเปิดรับ', async ({ page, seed }) => {
    await createRequest(seed.users.A);
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await expect(card.locator('[data-action="confirm"]')).toHaveCount(0);
    await expect(card.locator('.match-assign-btn')).toBeVisible();
    await expect(card.locator('[data-action="reject"]')).toBeVisible();
    await expect(page.locator('#filterRow .chip[data-status="open_for_saleng"]')).toBeHidden();
  });

  test('หัวหน้า admin: แท็บสถานะเฉพาะหน้าคำขอ + เมนู "จัดการ" รวมจัดการคำสั่ง/ซาเล้ง/ราคากลาง/Banner/รายงาน', async ({ page, seed }) => {
    await createRequest(seed.users.A);
    await createRequest(seed.users.B, { status: 'completed' });
    await loginAdmin(page, seed.admin);
    // แท็บสถานะอยู่ในหัว (ย้ายจากเนื้อหา) และยังกรองได้
    await expect(page.locator('#adminHeader #filterRow .chip[data-status="pending_admin_review"]')).toBeVisible();
    await page.locator('#adminHeader #filterRow .chip[data-status="completed"]').click();
    await expect(page.locator('.request-card')).toHaveCount(1);
    await expect(page.locator('#adminMenu summary')).toContainText('จัดการคำสั่ง');
    // เมนูจัดการ: ปิดอยู่ → เปิดแล้วเห็น 5 หน้า
    await expect(page.locator('.admin-nav-item', { hasText: 'ราคากลาง' })).toBeHidden();
    await page.locator('#adminMenu summary').click();
    await expect(page.locator('#adminMenu .admin-nav-item')).toHaveText([/จัดการคำสั่ง/, /ซาเล้ง/, /ราคากลาง/, /Banner/, /รายงาน/]);
    await page.locator('#adminMenu .admin-nav-item', { hasText: /^🛺ซาเล้ง$/ }).click();
    await expect(page).toHaveURL(/\/admin\/salengs\//);
    await expect(page.locator('#adminMenu summary')).toContainText('ซาเล้ง');
    // หน้าอื่น: ไม่มีแถบสถานะ
    await expect(page.locator('#adminTabs')).toHaveCount(0);
    await expect(page.locator('#adminHeader a.chip')).toHaveCount(0);
    // เมนู "จัดการคำสั่ง" → กลับหน้าคำขอเรียกรถซาเล้ง
    await page.locator('#adminMenu summary').click();
    await page.locator('#adminMenu .admin-nav-item', { hasText: 'จัดการคำสั่ง' }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard\/index\.html/);
    await expect(page.locator('.page-head-title')).toHaveText('คำขอเรียกรถซาเล้ง');
    await expect(page.locator('#adminHeader #filterRow')).toBeVisible();
  });

  test('แท็บตาม flow ใหม่: งานเก่าที่ค้าง "เปิดให้สาเล้งรับงาน" รวมอยู่ในแท็บรอมอบหมายซาเล้ง และมอบหมายได้', async ({ page, seed }) => {
    await createRequest(seed.users.A);
    await createRequest(seed.users.B, { status: 'open_for_saleng' });
    await loginAdmin(page, seed.admin);
    const tab = page.locator('#filterRow .chip[data-status="pending_admin_review"]');
    await expect(tab).toContainText('รอมอบหมายซาเล้ง');
    await expect(page.locator('.chip-count[data-count="pending_admin_review"]')).toHaveText('2');
    await expect(page.locator('#filterRow .chip[data-status="open_for_saleng"]')).toBeHidden();
    await expect(page.locator('#filterRow .chip[data-status="pending_match_confirm"]')).toContainText('รอ Confirm');
    const old = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.B.name });
    await expect(old.locator('.status-pill')).toHaveText('รอมอบหมายซาเล้ง');
    await expect(old.locator('.match-assign-btn')).toBeVisible();
  });

  test('(self-pick เปิด) เปิดให้ซาเล้งรับเอง → สถานะเปลี่ยนเป็นเปิดให้ซาเล้งรับงาน', async ({ page, seed }) => {
    await enableSelfPick(page);
    const id = await createRequest(seed.users.A);
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await card.locator('[data-action="confirm"]').click();
    await expect(page.locator('#confirmModal')).toHaveClass(/open/);
    await expect(page.locator('#modalConfirmBtn')).toBeEnabled();
    await page.locator('#modalConfirmBtn').click();
    await expect(page.locator('#toast')).toContainText(`Confirm #${id.slice(-6).toUpperCase()} สำเร็จ`);

    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc.status).toBe('open_for_saleng');
    expect(doc.admin_reviewed_by).toBe(seed.admin.uid);
    expect(doc.opened_at).toBeInstanceOf(Date);
    await expect(page.locator('.chip-count[data-count="open_for_saleng"]')).toHaveText('1');
  });

  test('Reject ต้องกรอกเหตุผลก่อน → ลูกค้าเห็นเหตุผล', async ({ page, newPage, seed }) => {
    const id = await createRequest(seed.users.A);
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await card.locator('[data-action="reject"]').click();

    const confirmBtn = page.locator('#modalConfirmBtn');
    await expect(confirmBtn).toBeDisabled();
    await page.locator('#modalReasonInput').fill('   ');
    await expect(confirmBtn).toBeDisabled();
    await page.locator('#modalReasonDropdown').selectOption('ที่อยู่นอกเขตพื้นที่ให้บริการ');
    await expect(page.locator('#modalReasonInput')).toHaveValue(/นอกเขตพื้นที่/);
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();
    await expect(page.locator('#toast')).toContainText(`ปฏิเสธ #${id.slice(-6).toUpperCase()} แล้ว`);

    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc).toMatchObject({ status: 'cancelled', cancelled_by: 'admin' });
    expect(doc.cancel_reason).toContain('นอกเขตพื้นที่');

    const userPage = await newPage();
    await loginUser(userPage, seed.users.A);
    await userPage.goto(`/request-detail/index.html?id=${id}`);
    await expect(userPage.locator('#detail')).toContainText('นอกเขตพื้นที่');
  });

  test('คำขอที่ยกเลิกแล้ว → Admin เห็นเหตุผล/ผู้ยกเลิกทั้งบนการ์ดและในรายละเอียด', async ({ page, seed }) => {
    await createRequest(seed.users.A, { status: 'cancelled', cancel_reason: 'ลูกค้าแจ้งย้ายบ้าน', cancelled_by: 'admin' });
    await loginAdmin(page, seed.admin);
    await page.locator('#filterRow .chip[data-status="cancelled"]').click();
    const card = page.locator('#requestList .request-card').filter({ hasText: seed.users.A.name });
    await expect(card.locator('.cancel-preview')).toContainText('ลูกค้าแจ้งย้ายบ้าน');
    await card.locator('.request-card-header').click();
    await expect(card.locator('.cancel-box')).toContainText('เหตุผล: ลูกค้าแจ้งย้ายบ้าน');
    await expect(card.locator('.cancel-box')).toContainText('ยกเลิกโดย Admin');
  });

  test('การ์ดมีรหัสคำขอ และค้นหาด้วยรหัสได้จากทุกสถานะ', async ({ page, seed }) => {
    const code = 'SJ01012603';
    await createRequest(seed.users.A, { status: 'completed', request_code: code, request_date_key: '010126', request_seq: 3 });
    await createRequest(seed.users.B); // คำขอเก่าที่ยังไม่มี request_code → แสดงรหัสสำรอง #XXXXXX
    await loginAdmin(page, seed.admin);
    // แท็บเริ่มต้นคือ "รอตรวจสอบ" แต่ค้นหาแล้วต้องเจอคำขอที่เสร็จสิ้นด้วย
    await page.locator('#requestSearch').fill('sj0101');
    const cards = page.locator('#requestList .request-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first().locator('.request-card-title .req-code')).toHaveText(code);
    await expect(cards.first()).toContainText(seed.users.A.name);
    await expect(page.locator('#searchNote')).toContainText('1 รายการ');
    // ค้นด้วยเบอร์ก็ได้
    await page.locator('#requestSearch').fill(seed.users.B.phone);
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(seed.users.B.name);
    // กดแท็บสถานะ = ล้างคำค้น
    await page.locator('#filterRow .chip[data-status="pending_admin_review"]').click();
    await expect(page.locator('#requestSearch')).toHaveValue('');
    await expect(page.locator('#searchNote')).toBeHidden();
  });

  test('กดยกเลิกใน modal → ไม่เปลี่ยนสถานะ', async ({ page, seed }) => {
    const id = await createRequest(seed.users.A);
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await card.locator('[data-action="reject"]').click();
    await page.locator('#modalCancelBtn').click();
    await expect(page.locator('#confirmModal')).not.toHaveClass(/open/);
    expect((await emu.getDoc(`pickup_requests/${id}`)).status).toBe('pending_admin_review');
  });

  test('แก้ไขวัน-เวลานัดรับ โดยสถานะไม่เปลี่ยน', async ({ page, seed }) => {
    const id = await createRequest(seed.users.A, { status: 'pending_admin_review', time_slot: '08:00-13:00' });
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await card.locator('.datetime-toggle').click();
    await card.locator('.dt-date').fill(futureDate(9));
    await card.locator('.dt-slot[value="13:00-18:00"]').check();
    await card.locator('.dt-save').click();
    await expect(page.locator('#toast')).toContainText('บันทึกวัน-เวลาใหม่แล้ว');

    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc).toMatchObject({ requested_date: futureDate(9), time_slot: '13:00-18:00', status: 'pending_admin_review' });
  });

  test('คำขอที่จบแล้วไม่มีปุ่ม Confirm/Reject และแก้วันเวลาไม่ได้', async ({ page, seed }) => {
    await createRequest(seed.users.A, { status: 'completed' });
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'completed', text: seed.users.A.name });
    await expect(card.locator('[data-action="confirm"]')).toHaveCount(0);
    await expect(card.locator('.datetime-toggle')).toHaveCount(0);
  });
});

test('แชท Admin ↔ ลูกค้า ต่อคำขอ (real-time ทั้งสองฝั่ง)', async ({ page, newPage, seed }) => {
  const id = await createRequest(seed.users.A);

  const userPage = await newPage();
  await loginUser(userPage, seed.users.A);
  await userPage.goto(`/chat/index.html?id=${id}`);
  await expect(userPage.locator('#chatInput')).toBeEnabled();
  await userPage.locator('#chatInput').fill('สวัสดีค่ะ ขอเลื่อนเวลาได้ไหม');
  await userPage.locator('#chatSend').click();

  await loginAdmin(page, seed.admin);
  const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
  await expect(card.locator(`#chat-messages-${id}`)).toContainText('ขอเลื่อนเวลาได้ไหม');
  await card.locator(`#chat-input-${id}`).fill('ได้ครับ เดี๋ยวแก้ให้');
  await card.locator(`#chat-send-${id}`).click();

  await expect(userPage.locator('#chatThread')).toContainText('ได้ครับ เดี๋ยวแก้ให้');

  const messages = await emu.listDocs('chat_messages');
  expect(messages.map((m) => m.sender_role).sort()).toEqual(['admin', 'user']);
});

test('การ์ดคำขอที่ขยายไว้ ย่อกลับหมดเมื่อ refresh หรือไปหน้าอื่นแล้วกด back', async ({ page, seed }) => {
  await createRequest(seed.users.A);
  await loginAdmin(page, seed.admin);
  await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
  await expect(page.locator('.request-card.open')).toHaveCount(1);

  await page.reload();
  await expect(page.locator('#requestList .request-card').first()).toBeVisible();
  await expect(page.locator('.request-card.open')).toHaveCount(0);

  await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
  await page.goto('/admin/prices/index.html');
  await page.goBack();
  await expect(page.locator('#requestList .request-card').first()).toBeVisible();
  await expect(page.locator('.request-card.open')).toHaveCount(0);
});

test('งานที่เสร็จแล้วไม่มีปุ่ม/ช่องแชท ทั้งฝั่งลูกค้าและ Admin และไม่นับข้อความค้างเป็นแจ้งเตือน', async ({ page, seed }) => {
  const { matchedTo } = require('../lib/seed');
  const A = seed.users.A;
  const done = await createRequest(A, { status: 'completed', ...matchedTo(seed.salengs.S1, { channel: 'admin_assign' }) });
  const open = await createRequest(A);
  // ข้อความค้างจากลูกค้า/Admin ในงานที่เสร็จแล้ว
  await emu.setDoc(`chat_messages/m1`, { request_id: done, sender_role: 'user', sender_id: A.uid, message_text: 'ขอบคุณครับ', sent_at: new Date() });
  await emu.setDoc(`chat_messages/m2`, { request_id: done, sender_role: 'admin', sender_id: seed.admin.uid, message_text: 'ยินดีครับ', sent_at: new Date() });

  await loginAdmin(page, seed.admin);
  const card = await openAdminCard(page, { status: 'completed', text: A.name });
  await expect(card.locator('.chat-section')).toHaveCount(0);
  await expect(card.locator('.card-alerts')).toBeHidden();
  const openCard = await openAdminCard(page, { status: 'pending_admin_review', text: A.name });
  await expect(openCard.locator('.chat-section')).toHaveCount(1);

  await loginUser(page, A);
  await page.goto('/tracking/index.html');
  await expect(page.locator(`#chat-badge-${open}`)).toHaveCount(1);
  await expect(page.locator(`#chat-badge-${done}`)).toHaveCount(0);
  await expect(page.locator(`a[href*="chat/index.html?id=${done}"]`)).toHaveCount(0);
  await page.goto(`/request-detail/index.html?id=${done}`);
  await expect(page.locator('.receipt-box, .detail-card').first()).toBeVisible();
  await expect(page.locator('#chatCta')).toHaveCount(0);
  await page.goto(`/request-detail/index.html?id=${open}`);
  await expect(page.locator('#chatCta')).toBeVisible();

  // เปิด URL แชทของงานที่เสร็จแล้วตรงๆ: อ่านข้อความเก่าได้ แต่ไม่มีช่องพิมพ์
  await page.goto(`/chat/index.html?id=${done}`);
  await expect(page.locator('#chatThread .chat-bubble')).toHaveCount(2);
  await expect(page.locator('#chatClosed')).toContainText('เสร็จสิ้นแล้ว');
  await expect(page.locator('#chatForm')).toBeHidden();
  await page.goto(`/chat/index.html?id=${open}`);
  await expect(page.locator('#chatForm')).toBeVisible();
  await expect(page.locator('#chatClosed')).toHaveCount(0);

  // ซาเล้งเปิดแชทของงานที่ปิดแล้วตรงๆ ก็ไม่มีช่องพิมพ์
  await loginSaleng(page, seed.salengs.S1);
  await page.goto(`/saleng/chat/index.html?id=${done}`);
  await expect(page.locator('#chatClosed')).toContainText('ประวัติการรับงาน');
  await expect(page.locator('#chatForm')).toBeHidden();
});
