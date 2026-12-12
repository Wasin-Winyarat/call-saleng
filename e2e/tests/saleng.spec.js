// ฝั่งซาเล้ง + การจับคู่: สมัคร → Admin อนุมัติ/ไม่อนุมัติ/ระงับ, งานตามตำบล, โควตา,
// Admin มอบหมาย (ตำบลเดียวกันก่อน) → Confirm ทันที, ปฏิเสธ/ยกเลิก → กลับไปรอมอบหมาย, Admin ยกเลิกการจับคู่,
// แชท Admin↔ซาเล้ง + (self-pick ที่ปิดไว้ — เปิดด้วย enableSelfPick) กดรับเอง → Admin ยืนยัน → ปิดงาน
const { test, expect, loginUser, loginAdmin, loginSaleng, openAdminCard, pngFile, enableSelfPick } = require('../lib/fixtures');
const { createRequest, matchedTo, futureDate, PASSWORD } = require('../lib/seed');
const emu = require('../lib/emulator');

test.describe('สมัครและอนุมัติซาเล้ง', () => {
  test('สมัครครบ → รออนุมัติ → Admin อนุมัติ → หน้างานเปิดทันที (real-time)', async ({ page, newPage, seed }) => {
    const salengPage = await newPage();
    await salengPage.goto('/saleng/register/index.html');
    await salengPage.locator('#full_name').fill('ลุงใหม่ สมัครเอง');
    await salengPage.locator('#phone').fill('0867778888');
    await salengPage.locator('#password').fill(PASSWORD);
    await salengPage.locator('#confirm_password').fill(PASSWORD);
    await salengPage.locator('#vehicle_plate').fill('9กก 9999');
    await salengPage.locator('#areaGrid .area-item', { hasText: 'สันทราย' }).click();
    await salengPage.locator('#vehicle_photo').setInputFiles(pngFile('car.png'));
    await expect(salengPage.locator('#vehiclePreview img')).toBeVisible();
    await salengPage.locator('#id_card_photo').setInputFiles(pngFile('id.png'));
    await expect(salengPage.locator('#idCardPreview img')).toBeVisible();
    await salengPage.locator('#submitBtn').click();

    await salengPage.waitForURL('**/saleng/jobs/index.html');
    await expect(salengPage.locator('#gate')).toContainText('รอ Admin ตรวจสอบใบสมัคร');
    await expect(salengPage.locator('#workspace')).toBeHidden();

    const accounts = await emu.listDocs('saleng_accounts');
    const created = accounts.find((s) => s.phone_number === '0867778888');
    expect(created).toMatchObject({ approval_status: 'pending', account_status: 'active', service_sub_districts: ['สันทราย'] });
    const docs = (await emu.listDocs('saleng_documents')).filter((d) => d.saleng_id === created.id);
    expect(docs.map((d) => d.doc_type).sort()).toEqual(['id_card_photo', 'vehicle_photo']);

    await loginAdmin(page, seed.admin, '/admin/salengs/index.html');
    const card = page.locator('#salengList .s-card', { hasText: 'ลุงใหม่ สมัครเอง' });
    await card.locator('[data-act="approve"]').click();
    await expect(page.locator('#toast')).toContainText('อนุมัติ');

    await expect(salengPage.locator('#workspace')).toBeVisible();
    await expect(salengPage.locator('#gate')).toBeEmpty();
    expect(await emu.getDoc(`active_salengs/${created.id}`)).not.toBeNull();
  });

  test('สมัครไม่ครบ (ไม่มีรูป/ตำบล) → แจ้ง error', async ({ page, seed }) => {
    await page.goto('/saleng/register/index.html');
    await page.locator('#full_name').fill('ไม่ครบ');
    await page.locator('#phone').fill('0867778888');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm_password').fill(PASSWORD);
    await page.locator('#vehicle_plate').fill('1 กก');
    await page.locator('#submitBtn').click();
    await expect(page.locator('#errorBanner')).toContainText('กรุณากรอกข้อมูลให้ครบ');
    await expect(page.locator('#field-areas')).toHaveClass(/has-error/);
    await expect(page.locator('#field-vehicle_photo')).toHaveClass(/has-error/);
  });

  test('Admin ไม่อนุมัติพร้อมเหตุผล → ซาเล้งเห็นเหตุผล', async ({ page, newPage, seed }) => {
    const salengPage = await newPage();
    await loginSaleng(salengPage, seed.salengs.PENDING);
    await expect(salengPage.locator('#gate')).toContainText('รอ Admin ตรวจสอบ');

    await loginAdmin(page, seed.admin, '/admin/salengs/index.html');
    const card = page.locator('#salengList .s-card', { hasText: seed.salengs.PENDING.name });
    await card.locator('[data-act="reject"]').click();
    await card.locator('.s-reason-form input').fill('รูปบัตรไม่ชัด');
    await card.locator('[data-act="reason-submit"]').click();
    await expect(page.locator('#toast')).toContainText('ไม่อนุมัติ');

    await expect(salengPage.locator('#gate')).toContainText('ใบสมัครไม่ผ่านการอนุมัติ');
    await expect(salengPage.locator('#gate')).toContainText('รูปบัตรไม่ชัด');
  });

  test('Admin ระงับบัญชี → ซาเล้งถูกปิดหน้างานและหมดสิทธิ์รับงาน', async ({ page, newPage, seed }) => {
    const s1 = seed.salengs.S1;
    const salengPage = await newPage();
    await loginSaleng(salengPage, s1);
    await expect(salengPage.locator('#workspace')).toBeVisible();

    await loginAdmin(page, seed.admin, '/admin/salengs/index.html');
    await page.locator('#filterRow .chip[data-filter="active"]').click();
    const card = page.locator('#salengList .s-card', { hasText: s1.name });
    await card.locator('[data-act="suspend"]').click();
    await card.locator('.s-reason-form input').fill('ลูกค้าร้องเรียน');
    await card.locator('[data-act="reason-submit"]').click();
    await expect(page.locator('#toast')).toContainText('ระงับบัญชีแล้ว');

    await expect(salengPage.locator('#gate')).toContainText('ถูกระงับ');
    await expect(salengPage.locator('#workspace')).toBeHidden();
    expect(await emu.getDoc(`active_salengs/${s1.uid}`)).toBeNull();
  });

  test('บัญชีลูกค้าใช้ login หน้าซาเล้งไม่ได้', async ({ page, seed }) => {
    await page.goto('/saleng/login/index.html');
    await page.locator('#phone').fill(seed.users.A.phone);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#errorBanner')).toBeVisible();
    await expect(page).toHaveURL(/saleng\/login/);
  });
});

// flow self-pick ปิดไว้ (SALENG_SELF_PICK_ENABLED) แต่ยังเก็บโค้ดไว้ — เปิดเฉพาะในเทสต์กลุ่มนี้
test.describe('(self-pick เปิด) งานใหม่ของซาเล้ง', () => {
  test.beforeEach(async ({ page }) => { await enableSelfPick(page); });

  test('เห็นเฉพาะงานเปิดในตำบลที่ลงทะเบียน', async ({ page, seed }) => {
    await createRequest(seed.users.A, { status: 'open_for_saleng', waste_types: ['กระดาษ'] }); // เวียง
    await createRequest(seed.users.B, { status: 'open_for_saleng', waste_types: ['พลาสติก'] }); // รอบเวียง
    await createRequest(seed.users.A, { status: 'open_for_saleng', sub_district: 'ริมกก', village_no: '3', waste_types: ['เหล็ก'] });
    await createRequest(seed.users.A, { status: 'pending_admin_review', waste_types: ['ขวดแก้ว'] });

    await loginSaleng(page, seed.salengs.S1);
    const list = page.locator('#openList');
    await expect(list.locator('.job')).toHaveCount(2);
    await expect(list).toContainText('กระดาษ');
    await expect(list).toContainText('พลาสติก');
    await expect(list).not.toContainText('เหล็ก');
    await expect(list).not.toContainText('ขวดแก้ว');
    // ก่อน Admin ยืนยันการจับคู่ ซาเล้งต้องไม่เห็นที่อยู่/เบอร์ลูกค้า
    await expect(list).not.toContainText(seed.users.A.address.address_text);
  });

  test('โควตา: รอบเดียวกันครบ 3 งาน → รับงานรอบนั้นเพิ่มไม่ได้ แต่รอบอื่นยังรับได้', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    const date = futureDate(4);
    for (let i = 0; i < 3; i++) {
      await createRequest(seed.users.B, { status: 'confirmed', requested_date: date, time_slot: '08:00-13:00', ...matchedTo(s1) });
    }
    await createRequest(seed.users.A, { status: 'open_for_saleng', requested_date: date, time_slot: '08:00-13:00', waste_types: ['กระดาษ'] });
    await createRequest(seed.users.A, { status: 'open_for_saleng', requested_date: date, time_slot: '13:00-18:00', waste_types: ['เหล็ก'] });

    await loginSaleng(page, s1);
    await expect(page.locator('#quotaValue')).toHaveText('3/6');
    const full = page.locator('#openList .job', { hasText: 'กระดาษ' });
    await expect(full).toContainText('เต็มแล้ว');
    await expect(full.locator('button')).toBeDisabled();
    await expect(page.locator('#openList .job', { hasText: 'เหล็ก' }).locator('button')).toBeEnabled();
  });

  test('โควตา: งานค้างครบ 6 งาน → รับงานใหม่ไม่ได้', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    for (let i = 0; i < 6; i++) {
      await createRequest(seed.users.B, { status: 'confirmed', requested_date: futureDate(10 + i), ...matchedTo(s1) });
    }
    await createRequest(seed.users.A, { status: 'open_for_saleng', requested_date: futureDate(3) });
    await loginSaleng(page, s1);
    await expect(page.locator('#quotaValue')).toHaveText('6/6');
    const job = page.locator('#openList .job').first();
    await expect(job).toContainText('งานค้างครบ 6 งาน');
    await expect(job.locator('button')).toBeDisabled();
  });
});

test.describe('การจับคู่', () => {
  test('(self-pick เปิด) ซาเล้งกดรับเอง → Admin ยืนยัน → ลูกค้าเห็นซาเล้ง → ซาเล้งปิดงาน', async ({ page, newPage, seed }) => {
    const s1 = seed.salengs.S1;
    const a = seed.users.A;
    const id = await createRequest(a, { status: 'open_for_saleng', notes: 'โทรก่อนมา' });
    await emu.setDoc('waste_types/paper', { name: 'กระดาษ', is_active: true, price_per_kg: 3, display_order: 0 });

    const salengPage = await newPage();
    await enableSelfPick(salengPage);
    await loginSaleng(salengPage, s1);
    await salengPage.locator('#openList .job button', { hasText: 'รับงานนี้' }).click();
    await expect(salengPage.locator('#toast')).toContainText('รับงานแล้ว');

    let doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc).toMatchObject({ status: 'pending_match_confirm', assigned_saleng_id: s1.uid, match_channel: 'self_pick', saleng_accepted: true });
    const match = await emu.getDoc(`request_matches/${doc.active_match_id}`);
    expect(match).toMatchObject({ request_id: id, saleng_id: s1.uid, match_channel: 'self_pick' });

    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_match_confirm', text: a.name });
    await expect(card).toContainText('จับคู่แล้ว — รอคุณกด Confirm');
    await card.locator('[data-act="confirm-match"]').click();
    await expect(page.locator('#toast')).toContainText('สำเร็จ — ลูกค้าเห็นข้อมูลซาเล้งแล้ว');
    expect((await emu.getDoc(`pickup_requests/${id}`)).status).toBe('confirmed');
    expect((await emu.getDoc(`request_matches/${doc.active_match_id}`)).match_status).toBe('confirmed');

    // ซาเล้งเห็นข้อมูลติดต่อลูกค้าหลังยืนยัน (real-time)
    await salengPage.locator('.tab[data-tab="mine"]').click();
    const mine = salengPage.locator('#mineList .job').first();
    await expect(mine.locator('.pill')).toHaveText('งานใหม่');
    await expect(mine).toContainText(a.address.address_text);
    await expect(mine).toContainText('โทรก่อนมา');
    await expect(mine.locator('[data-act="complete"]')).toHaveCount(0); // ต้องกดรับทราบก่อน
    await mine.locator('[data-act="ack"]').click();
    await expect(mine.locator('.pill')).toHaveText('รับทราบแล้ว');

    const userPage = await newPage();
    await loginUser(userPage, a);
    await userPage.goto(`/request-detail/index.html?id=${id}`);
    await expect(userPage.locator('.saleng-card')).toContainText(s1.name);
    await expect(userPage.locator('.saleng-card')).toContainText(s1.plate);

    // ปิดงาน = แนบรูปใบเสร็จ (บังคับ)
    await mine.locator('[data-act="complete"]').click();
    const modal = salengPage.locator('#receiptModal');
    await expect(modal).toBeVisible();
    await expect(modal.locator('#receiptSubmitBtn')).toBeDisabled(); // ยังไม่แนบรูป → ส่งไม่ได้
    await modal.locator('#receiptPhotoInput').setInputFiles(pngFile('receipt.png'));
    await expect(modal.locator('#receiptPhotoPreview')).toBeVisible();
    await modal.locator('#receiptSubmitBtn').click();
    await expect(salengPage.locator('#toast')).toContainText('ส่งใบเสร็จและปิดงานแล้ว');

    doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc.status).toBe('completed');
    const receipt = await emu.getDoc(`receipts/${id}`);
    expect(receipt).toMatchObject({ request_id: id, user_id: a.uid, saleng_id: s1.uid, saleng_name: s1.name });
    expect(receipt.receipt_image).toMatch(/^data:image\/jpeg;base64,/);
    expect(receipt.items).toBeUndefined();

    // ลูกค้าเห็นรูปใบเสร็จ
    await expect(userPage.locator('#detail .status-pill')).toHaveText('เสร็จสิ้น');
    const userReceipt = userPage.locator('#detail .receipt');
    await expect(userReceipt.locator('.receipt-image')).toBeVisible();
    await expect(userReceipt).toContainText(s1.name);
  });

  test('คำขอใหม่ → Admin มอบหมายซาเล้ง (ตำบลเดียวกันขึ้นก่อน) → Confirm ได้ทันที → ลูกค้า/ซาเล้งเห็นกัน', async ({ page, newPage, seed }) => {
    const { S1, S2 } = seed.salengs;
    const a = seed.users.A; // ตำบลเวียง — S1 รับเวียง, S2 รับสันทราย
    const id = await createRequest(a, { notes: 'โทรก่อนมา' });

    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: a.name });
    // กลุ่มตำบลเดียวกับลูกค้าอยู่ก่อน แล้วตามด้วยนอกตำบล
    const groups = card.locator('.match-select optgroup');
    await expect(groups).toHaveCount(2);
    await expect(groups.nth(0)).toHaveAttribute('label', 'ตำบลเดียวกับลูกค้า (เวียง)');
    await expect(groups.nth(0).locator('option')).toHaveText([new RegExp(S1.name)]);
    await expect(groups.nth(1)).toHaveAttribute('label', 'นอกตำบล');
    await expect(groups.nth(1).locator('option')).toHaveText([new RegExp(`${S2.name}.*รับ สันทราย`)]);
    await expect(card.locator('.match-select')).toHaveValue(await groups.nth(0).locator('option').getAttribute('value'));

    // ในตำบลไม่ว่าง → เลือกซาเล้งนอกตำบลแทนได้
    await card.locator('.match-select').selectOption({ label: await groups.nth(1).locator('option').textContent() });
    await card.locator('.match-assign-btn').click();
    await expect(page.locator('#toast')).toContainText('ยืนยันรายการเรียบร้อย');

    // มอบหมาย = ยืนยันทันที ไม่มีขั้นรอ Confirm
    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc).toMatchObject({ status: 'confirmed', match_channel: 'admin_assign', saleng_accepted: true, assigned_saleng_id: S2.uid, admin_reviewed_by: seed.admin.uid });
    expect(doc.match_confirmed_at).toBeTruthy();
    expect(await emu.getDoc(`request_matches/${doc.active_match_id}`)).toMatchObject({ saleng_id: S2.uid, match_status: 'confirmed', confirmed_by: seed.admin.uid });
    await expect(page.locator('#filterRow .chip[data-status="pending_match_confirm"]')).toBeHidden();

    // ซาเล้งไม่มีแท็บงานใหม่ (ปิด self-pick) — เห็นงานที่ยืนยันแล้วพร้อมที่อยู่ลูกค้าทันที ไม่ต้องกดตอบรับ
    const salengPage = await newPage();
    await loginSaleng(salengPage, S2);
    await expect(salengPage.locator('#jobTabs')).toBeHidden();
    await expect(salengPage.locator('#openList')).toBeHidden();
    const mine = salengPage.locator('#mineList .job').first();
    await expect(salengPage.locator('#assignedList .job')).toHaveCount(0);

    await expect(mine.locator('.pill')).toHaveText('งานใหม่');
    await expect(mine).toContainText(a.address.address_text);
    await expect(mine).toContainText('โทรก่อนมา');
    await expect(await openAdminCard(page, { status: 'confirmed', text: a.name })).toContainText('ซาเล้งยังไม่รับทราบ');

    const userPage = await newPage();
    await loginUser(userPage, a);
    await userPage.goto(`/request-detail/index.html?id=${id}`);
    await expect(userPage.locator('.saleng-card')).toContainText(S2.name);
    await expect(userPage.locator('.progress-step.current')).toContainText('ยืนยันแล้ว');
  });

  test('Admin เปลี่ยนซาเล้งได้ในขั้นเดียว (หลังยืนยันแล้ว) — ไม่นับเป็นสถิติยกเลิกของซาเล้งคนเดิม', async ({ page, newPage, seed }) => {
    const { S1, S2 } = seed.salengs;
    await emu.setDoc('request_matches/m5', { request_id: 'r5', saleng_id: S1.uid, match_channel: 'admin_assign', match_status: 'confirmed' });
    const id = await createRequest(seed.users.A, { id: 'r5', status: 'confirmed', active_match_id: 'm5', ...matchedTo(S1, { channel: 'admin_assign' }) });

    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'confirmed', text: seed.users.A.name });
    await card.locator('[data-act="change"]').click();
    const options = card.locator('.match-change .match-select option');
    await expect(options).toHaveCount(1); // ไม่มีคนเดิม (S1) — เหลือ S2 (คนรออนุมัติ/ถูกระงับไม่อยู่ในรายการ)
    await expect(options.first()).toContainText(S2.name);
    await card.locator('.match-change .match-reason').fill('ลุงคนเดิมรถเสีย');
    await card.locator('.match-change-btn').click();
    await expect(page.locator('#toast')).toContainText(`เปลี่ยนเป็น ${S2.name} แล้ว`);

    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc).toMatchObject({ status: 'confirmed', assigned_saleng_id: S2.uid, assigned_saleng_name: S2.name, saleng_accepted: true });
    expect(doc.active_match_id).not.toBe('m5');
    const old = await emu.getDoc('request_matches/m5');
    expect(old).toMatchObject({ match_status: 'reassigned', end_reason: 'ลุงคนเดิมรถเสีย', ended_by: 'admin' });
    expect(old.cancelled_after_confirm).toBeUndefined();
    expect(await emu.getDoc(`request_matches/${doc.active_match_id}`)).toMatchObject({ saleng_id: S2.uid, match_status: 'confirmed' });

    // ซาเล้งคนใหม่เห็นงานพร้อมที่อยู่ คนเดิมไม่เห็นแล้ว และลูกค้าเห็นชื่อคนใหม่
    const newSaleng = await newPage();
    await loginSaleng(newSaleng, S2);
    await expect(newSaleng.locator('#mineList .job').first()).toContainText(seed.users.A.address.address_text);
    const oldSaleng = await newPage();
    await loginSaleng(oldSaleng, S1);
    await expect(oldSaleng.locator('#mineList .job')).toHaveCount(0);
    const userPage = await newPage();
    await loginUser(userPage, seed.users.A);
    await userPage.goto(`/request-detail/index.html?id=${id}`);
    await expect(userPage.locator('.saleng-card')).toContainText(S2.name);

    // ข้อความอัตโนมัติถึงลูกค้าในแชทของคำขอ: ชื่อ + เบอร์ (+ ทะเบียน) ของซาเล้งคนใหม่
    const autoMsgs = (await emu.listDocs('chat_messages')).filter((m) => m.request_id === id && m.auto_message === 'saleng_changed');
    expect(autoMsgs).toHaveLength(1);
    expect(autoMsgs[0]).toMatchObject({ sender_role: 'admin' });
    for (const part of [S2.name, doc.assigned_saleng_phone, S2.plate]) expect(autoMsgs[0].message_text).toContain(part);
    await userPage.goto(`/chat/index.html?id=${id}`);
    await expect(userPage.locator('.chat-bubble').last()).toContainText(doc.assigned_saleng_phone);
  });

  test('งานเก่าที่ซาเล้งยังไม่ตอบรับ → Admin กด Confirm ได้เลย', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    await emu.setDoc('request_matches/m6', { request_id: 'r6', saleng_id: s1.uid, match_channel: 'admin_assign', match_status: 'pending_saleng_accept' });
    const id = await createRequest(seed.users.A, { id: 'r6', status: 'pending_match_confirm', active_match_id: 'm6', ...matchedTo(s1, { channel: 'admin_assign', accepted: false }) });
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_match_confirm', text: seed.users.A.name });
    await expect(card).not.toContainText('รอซาเล้งตอบรับ');
    await card.locator('[data-act="confirm-match"]').click();
    await expect(page.locator('#toast')).toContainText('สำเร็จ');
    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'confirmed', saleng_accepted: true });
    expect((await emu.getDoc('request_matches/m6')).match_status).toBe('confirmed');
  });

  test('ไม่มีซาเล้งในตำบลของลูกค้า → แสดงเตือน และเลือกได้เฉพาะนอกตำบล', async ({ page, seed }) => {
    await createRequest(seed.users.A, { sub_district: 'ริมกก', village_no: '3' });
    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await expect(card).toContainText('ไม่มีซาเล้งในตำบลนี้');
    await expect(card.locator('.match-note').first()).toContainText('ยังไม่มีซาเล้งในตำบล ริมกก');
    await expect(card.locator('.match-select optgroup')).toHaveCount(1);
    await expect(card.locator('.match-select optgroup')).toHaveAttribute('label', 'นอกตำบล');
  });

  test('ซาเล้งปฏิเสธงานที่มอบหมาย (งานเก่าที่ยังรอตอบรับ) → งานกลับไปรอ Admin มอบหมายใหม่', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    await emu.setDoc('request_matches/m1', { request_id: 'r1', saleng_id: s1.uid, match_channel: 'admin_assign', match_status: 'pending_saleng_accept' });
    const id = await createRequest(seed.users.A, {
      id: 'r1', status: 'pending_match_confirm', active_match_id: 'm1', ...matchedTo(s1, { channel: 'admin_assign', accepted: false }),
    });

    await loginSaleng(page, s1);
    await page.locator('#assignedList [data-act="decline"]').click();
    await expect(page.locator('#reasonModal')).toHaveClass(/open/);
    await page.locator('#reasonList .reason-item', { hasText: 'อยู่ไกลเกินไป' }).click();
    await page.locator('#reasonSubmitBtn').click();
    await expect(page.locator('#toast')).toContainText('ปฏิเสธงานแล้ว');

    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc).toMatchObject({ status: 'pending_admin_review', assigned_saleng_id: null, saleng_accepted: null });
    expect(await emu.getDoc('request_matches/m1')).toMatchObject({ match_status: 'rejected', ended_by: 'saleng', end_reason: 'อยู่ไกลเกินไป' });
    await expect(page.locator('#assignedList .job')).toHaveCount(0);
  });

  test('ซาเล้งยกเลิกงานที่ยังไม่ยืนยัน → งานกลับไปรอ Admin มอบหมายใหม่', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    const id = await createRequest(seed.users.A, { status: 'pending_match_confirm', requested_date: futureDate(5), ...matchedTo(s1, { channel: 'admin_assign' }) });
    await loginSaleng(page, s1);
    await page.locator('#mineList [data-act="release"]').click();
    await expect(page.locator('#reasonDesc')).toContainText('Admin มอบหมายคนอื่น');
    await page.locator('#reasonSubmitBtn').click();
    await expect(page.locator('#toast')).toContainText('Admin จะมอบหมายคนอื่น');
    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'pending_admin_review', assigned_saleng_id: null });
  });

  test('Admin ยกเลิกการจับคู่หลังยืนยัน → ไม่นับเป็นสถิติของซาเล้ง และกลับไปเลือกซาเล้งใหม่', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    await emu.setDoc('request_matches/m2', { request_id: 'r2', saleng_id: s1.uid, match_channel: 'self_pick', match_status: 'confirmed' });
    const id = await createRequest(seed.users.A, { id: 'r2', status: 'confirmed', active_match_id: 'm2', ...matchedTo(s1) });

    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'confirmed', text: seed.users.A.name });
    await card.locator('[data-act="release"]').click();
    await card.locator('[data-act="release-confirm"]').click();
    await expect(page.locator('#toast')).toContainText('กรอกเหตุผลก่อน');
    expect((await emu.getDoc(`pickup_requests/${id}`)).status).toBe('confirmed');

    await card.locator('.match-reason').fill('ซาเล้งรถเสีย');
    await card.locator('[data-act="release-confirm"]').click();
    await expect(page.locator('#toast')).toContainText('เลือกซาเล้งคนใหม่ได้เลย');

    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'pending_admin_review', assigned_saleng_id: null });
    expect(await emu.getDoc('request_matches/m2')).toMatchObject({ match_status: 'cancelled', cancelled_after_confirm: false, ended_by: 'admin' });
    const again = await openAdminCard(page, { status: 'pending_admin_review', text: seed.users.A.name });
    await expect(again.locator('.match-assign-btn')).toBeVisible();
  });

  test('งานที่ Admin มอบหมาย: รับทราบ → กำลังไปรับ → ลูกค้าเห็น "กำลังไปรับ" + badge ไอคอนแอปบนหน้าจอมือถือจำลอง', async ({ page, newPage, seed }) => {
    const s1 = seed.salengs.S1;
    const a = seed.users.A;
    const id = await createRequest(a, { status: 'confirmed', ...matchedTo(s1, { channel: 'admin_assign' }) });
    await emu.setDoc('request_photos/ph1', { request_id: id, user_id: a.uid, image_data: 'data:image/jpeg;base64,/9j/AA==', display_order: 0 });

    // หน้าจอมือถือจำลอง: badge 1 = งานที่ยังไม่รับทราบ
    await loginSaleng(page, s1);
    await page.goto('/phone/index.html?app=saleng');
    await expect(page.locator('#appBadge')).toHaveText('1');

    // Admin ส่งข้อความ → แจ้งเตือนเด้ง + badge เพิ่มเป็น 2
    await emu.setDoc('saleng_chat_messages/msg1', {
      request_id: id, saleng_id: s1.uid, sender_role: 'admin', sender_id: seed.admin.uid, message_text: 'ลูกค้าขอให้โทรก่อน', sent_at: new Date(Date.now() + 1000),
    });
    await expect(page.locator('#notif')).toBeVisible();
    await expect(page.locator('#notifText')).toContainText('ลูกค้าขอให้โทรก่อน');
    await expect(page.locator('#appBadge')).toHaveText('2');

    // แตะไอคอน → เปิดหน้างาน (มีแถบ home กลับหน้าจอหลัก) ชื่อแท็บมีตัวเลข badge
    await page.locator('#salengApp').click();
    await page.waitForURL('**/saleng/jobs/index.html');
    await expect(page).toHaveTitle(/^\(2\)/);
    await expect(page.locator('a[aria-label="กลับหน้าจอหลักของมือถือ"]')).toBeVisible();

    const mine = page.locator('#mineList .job').first();
    await expect(mine.locator('[data-act="release"]')).toHaveText('ปฏิเสธงาน');
    // การ์ดกระชับ: ไม่มีป้ายตำบล/ปริมาณซ้ำใต้วันเวลา — ปริมาณและรูปขยะอยู่ในกล่องรายละเอียด
    await expect(mine.locator('.job-tags')).toHaveCount(0);
    await expect(mine.locator('.job-contact')).toContainText('ปริมาณ');
    await expect(mine.locator('.job-title')).toHaveCount(0);
    await expect(mine.locator('.job-contact .job-waste')).not.toBeEmpty();
    await expect(mine.locator('.job-photo-list img')).toHaveCount(1);
    await expect(mine).toContainText('กดรับงานก่อน');
    await expect(mine).not.toContainText('ไม่มีแชทตรงกับลูกค้า');
    await mine.locator('[data-act="ack"]').click();
    await expect(page.locator('#toast')).toContainText('รับทราบงานแล้ว');
    await expect(mine.locator('.pill')).toHaveText('รับทราบแล้ว');
    await expect(mine.locator('[data-act="release"]')).toHaveText('ยกเลิกงาน');
    await expect(mine).toContainText('ยกเลิกงานเองได้ถึง');
    expect((await emu.getDoc(`pickup_requests/${id}`)).saleng_acknowledged_at).toBeTruthy();
    await expect(page).toHaveTitle(/^\(1\)/); // เหลือข้อความที่ยังไม่อ่าน

    await mine.locator('[data-act="go"]').click();
    await expect(mine.locator('.pill')).toHaveText('กำลังไปรับ');
    const doc = await emu.getDoc(`pickup_requests/${id}`);
    expect(doc.status).toBe('confirmed');
    expect(doc.on_the_way_at).toBeTruthy();

    // ลูกค้า: ขั้น "กำลังไปรับ" + badge อัปเดตใหม่ในแถบเมนู
    const userPage = await newPage();
    await loginUser(userPage, a);
    await userPage.goto(`/request-detail/index.html?id=${id}`);
    await expect(userPage.locator('#detail .status-pill')).toHaveText('ซาเล้งกำลังไป');
    await expect(userPage.locator('.progress-step.current')).toContainText('กำลังไปรับ');
    await expect(userPage.locator('.detail-hint')).toContainText('ซาเล้งกำลังเดินทาง');

    // Admin เห็นความคืบหน้า
    const adminPage = await newPage();
    await loginAdmin(adminPage, seed.admin);
    const card = await openAdminCard(adminPage, { status: 'confirmed', text: a.name });
    await expect(card).toContainText('ซาเล้งรับทราบงานแล้ว');
    await expect(card).toContainText('ซาเล้งกำลังไปรับ');
  });

  test('ปฏิเสธงานได้ถึง 12 ชม.ก่อนรอบนัด — เลยแล้วต้องขอผ่าน Admin', async ({ page, seed }) => {
    const s1 = seed.salengs.S1;
    await emu.setDoc('request_matches/m7', { request_id: 'r7', saleng_id: s1.uid, match_channel: 'admin_assign', match_status: 'confirmed' });
    const id = await createRequest(seed.users.A, { id: 'r7', status: 'confirmed', active_match_id: 'm7', ...matchedTo(s1, { channel: 'admin_assign' }) });
    // รอบนัดเริ่มอีก ~6 ชม. (น้อยกว่า 12 ชม.) → ปฏิเสธเองไม่ได้
    const soon = new Date(Date.now() + 6 * 3600 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const soonDate = `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}`;
    const lateId = await createRequest(seed.users.A, { status: 'confirmed', requested_date: soonDate, time_slot: soon.getHours() < 13 ? '08:00-13:00' : '13:00-18:00', ...matchedTo(s1, { channel: 'admin_assign' }) });

    await loginSaleng(page, s1);
    const early = page.locator('#mineList .job').filter({ has: page.locator('[data-act="release"]') });
    await expect(early).toHaveCount(1);
    await expect(early).toContainText('กดรับงานก่อน');
    await expect(early).toContainText('ไม่เช่นนั้นจะถือว่าปฏิเสธงาน');
    const late = page.locator('#mineList .job').filter({ has: page.locator(`a[href*="id=${lateId}&draft=cancel"]`) });
    await expect(late).toContainText('ขอปฏิเสธงานผ่าน Admin');

    await early.locator('[data-act="release"]').click();
    await expect(page.locator('#reasonTitle')).toHaveText('ปฏิเสธงาน');
    await page.locator('#reasonList .reason-item', { hasText: 'ไม่ว่างช่วงเวลานั้น' }).click();
    await page.locator('#reasonSubmitBtn').click();
    await expect(page.locator('#toast')).toContainText('ปฏิเสธงานแล้ว');
    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'pending_admin_review', assigned_saleng_id: null, saleng_acknowledged_at: null });
    expect(await emu.getDoc('request_matches/m7')).toMatchObject({ match_status: 'rejected', ended_by: 'saleng', end_reason: 'ไม่ว่างช่วงเวลานั้น' });
    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ saleng_return_kind: 'decline', saleng_return_reason: 'ไม่ว่างช่วงเวลานั้น', saleng_return_by: s1.name });
  });

  test('ซาเล้งตีกลับงาน → Admin เห็น badge "ซาเล้งตีกลับ" + เหตุผลในรายละเอียด → มอบหมายใหม่แล้ว badge หาย', async ({ page, newPage, seed }) => {
    const s1 = seed.salengs.S1;
    await emu.setDoc('request_matches/m8', { request_id: 'r8', saleng_id: s1.uid, match_channel: 'admin_assign', match_status: 'confirmed' });
    const id = await createRequest(seed.users.A, { id: 'r8', status: 'confirmed', active_match_id: 'm8', ...matchedTo(s1, { channel: 'admin_assign' }) });

    await loginSaleng(page, s1);
    await page.locator('#mineList .job [data-act="release"]').click();
    await page.locator('#reasonList .reason-item', { hasText: 'อยู่ไกลเกินไป' }).click();
    await page.locator('#reasonSubmitBtn').click();
    await expect(page.locator('#toast')).toContainText('ปฏิเสธงานแล้ว');

    const adminPage = await newPage();
    await loginAdmin(adminPage, seed.admin);
    await expect(adminPage.locator('#unreadSummary')).toContainText('ซาเล้งตีกลับ 1 รายการ');
    await expect(adminPage).toHaveTitle(/^\(1\)/);
    const card = await openAdminCard(adminPage, { status: 'pending_admin_review', text: seed.users.A.name });
    await expect(card.locator('.return-chip')).toHaveText('🔙 ซาเล้งตีกลับ');
    const info = card.locator('.return-info');
    await expect(info).toContainText('ปฏิเสธงาน');
    await expect(info).toContainText(s1.name);
    await expect(info).toContainText('อยู่ไกลเกินไป');

    // มอบหมายซาเล้งคนใหม่ → field ตีกลับถูกล้าง badge หาย
    await card.locator('.match-assign-btn').click();
    await expect(adminPage.locator('#toast')).toContainText('ยืนยันรายการเรียบร้อย');
    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'confirmed', saleng_return_reason: null, saleng_return_kind: null });
    await expect(adminPage.locator('#unreadSummary')).toBeHidden();
    await expect(adminPage.locator('.return-chip')).toHaveCount(0);
  });

  test('ไปถึงแล้วลูกค้าไม่อยู่ → ซาเล้งแจ้งปัญหาหน้างาน → Admin เห็นป้ายเตือน + ข้อความ แล้วยกเลิกคำขอได้', async ({ page, newPage, seed }) => {
    const s1 = seed.salengs.S1;
    const a = seed.users.A;
    await emu.setDoc('request_matches/m8', { request_id: 'r8', saleng_id: s1.uid, match_channel: 'admin_assign', match_status: 'confirmed' });
    const id = await createRequest(a, { id: 'r8', status: 'confirmed', active_match_id: 'm8', saleng_acknowledged_at: new Date(), ...matchedTo(s1, { channel: 'admin_assign' }) });

    const salengPage = await newPage();
    await loginSaleng(salengPage, s1);
    const mine = salengPage.locator('#mineList .job').first();
    await mine.locator('[data-act="issue"]').click();
    await expect(salengPage.locator('#reasonTitle')).toHaveText('แจ้งปัญหาหน้างาน');
    await salengPage.locator('#reasonList .reason-item', { hasText: 'ลูกค้าไม่อยู่' }).click();
    await salengPage.locator('#reasonSubmitBtn').click();
    await expect(salengPage.locator('#toast')).toContainText('แจ้ง Admin แล้ว');
    await expect(mine.locator('.pill')).toHaveText('แจ้งปัญหาแล้ว');
    await expect(mine.locator('[data-act="complete"]')).toBeVisible(); // เจอลูกค้าภายหลังยังปิดงานได้

    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'confirmed', site_issue_reason: 'ลูกค้าไม่อยู่' });
    const msgs = (await emu.listDocs('saleng_chat_messages')).filter((m) => m.request_id === id);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ sender_role: 'saleng', auto_message: 'site_issue' });

    await loginAdmin(page, seed.admin);
    const card = await openAdminCard(page, { status: 'confirmed', text: a.name });
    await expect(card).toContainText('ซาเล้งแจ้งปัญหา: ลูกค้าไม่อยู่');
    await expect(card.locator(`#saleng-chat-${id}`)).toContainText('แจ้งปัญหาหน้างาน: ลูกค้าไม่อยู่');
    await card.locator('[data-action="reject"]').click();
    await expect(page.locator('#modalReasonInput')).toHaveValue('ซาเล้งแจ้งว่าลูกค้าไม่อยู่');
    await page.locator('#modalConfirmBtn').click();
    await expect(page.locator('#toast')).toContainText('แล้ว');
    expect(await emu.getDoc(`pickup_requests/${id}`)).toMatchObject({ status: 'cancelled', cancel_reason: 'ซาเล้งแจ้งว่าลูกค้าไม่อยู่' });
    expect(await emu.getDoc('request_matches/m8')).toMatchObject({ match_status: 'cancelled', cancelled_after_confirm: false, ended_by: 'admin' });
    await expect(salengPage.locator('#mineList .job')).toHaveCount(0);
  });

  test('แชท Admin ↔ ซาเล้ง ต่องาน', async ({ page, newPage, seed }) => {
    const s1 = seed.salengs.S1;
    const id = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(s1) });

    const salengPage = await newPage();
    await loginSaleng(salengPage, s1);
    await salengPage.goto(`/saleng/chat/index.html?id=${id}`);
    await expect(salengPage.locator('#chatInput')).toBeEnabled();
    await salengPage.locator('#chatInput').fill('ถึงหน้าบ้านแล้วครับ');
    await salengPage.locator('#chatSend').click();

    await loginAdmin(page, seed.admin);
    // ป้ายแดงมุมบนซ้ายของการ์ด (ก่อนเปิดอ่าน)
    await page.locator('#filterRow .chip[data-status="confirmed"]').click();
    const closed = page.locator('#requestList .request-card').filter({ hasText: seed.users.A.name }).first();
    await expect(closed.locator('.card-alerts')).toBeVisible();
    await expect(closed.locator(`#saleng-unread-${id}`)).toHaveText('🛺 ข้อความใหม่จากซาเล้ง (1)');
    await expect(closed.locator(`#chat-unread-${id}`)).toBeHidden();
    const card = await openAdminCard(page, { status: 'confirmed', text: seed.users.A.name });
    const chat = card.locator('.saleng-chat');
    await expect(chat.locator(`#saleng-chat-${id}`)).toContainText('ถึงหน้าบ้านแล้วครับ');
    await chat.locator('input').fill('รับทราบครับ');
    await chat.locator('button').click();

    await expect(salengPage.locator('#chatThread')).toContainText('รับทราบครับ');
    await expect(card.locator('.card-alerts')).toBeHidden(); // เปิดอ่านแล้วป้ายหาย
  });
});

test.describe('ประวัติการรับงาน', () => {
  test('เมนูประวัติ → รายการที่จบแล้วของฉัน แสดงรหัสคำขอ / ขยายดูลูกค้า ที่อยู่ ขยะ ใบเสร็จ (ไม่มีเบอร์โทร ไม่มีปุ่มแก้ไข)', async ({ page, seed }) => {
    const { S1, S2 } = seed.salengs;
    const a = seed.users.A;
    const done = await createRequest(a, { status: 'completed', waste_types: ['กระดาษ', 'เหล็ก'], landmark: 'หลังวัด', ...matchedTo(S1, { channel: 'admin_assign' }) });
    await emu.setDoc(`receipts/${done}`, { request_id: done, user_id: a.uid, saleng_id: S1.uid, saleng_name: S1.name, receipt_image: 'data:image/jpeg;base64,/9j/AA==', submitted_at: new Date() });
    const cancelled = await createRequest(a, { status: 'cancelled', cancel_reason: 'ลูกค้าไม่อยู่', ...matchedTo(S1, { channel: 'admin_assign' }) });
    await createRequest(a, { status: 'confirmed', ...matchedTo(S1, { channel: 'admin_assign' }) }); // ยังไม่จบ → ไม่อยู่ในประวัติ
    await createRequest(a, { status: 'completed', ...matchedTo(S2, { channel: 'admin_assign' }) }); // ของคนอื่น

    await loginSaleng(page, S1);
    await page.locator('.s-nav a', { hasText: 'ประวัติการรับงาน' }).click();
    await page.waitForURL('**/saleng/history/index.html');
    const items = page.locator('.history-item');
    await expect(items).toHaveCount(2);
    await expect(page.locator('#historySummary')).toContainText('ทั้งหมด 2 งาน');
    await expect(page.locator('.history-detail:visible')).toHaveCount(0); // ปิดไว้ทุกรายการ

    const doneItem = page.locator(`.history-item[data-id="${done}"]`);
    await expect(doneItem.locator('.history-code')).not.toBeEmpty();
    await expect(doneItem.locator('.pill')).toHaveText('เสร็จสิ้น');
    await doneItem.locator('.history-head').click();
    const detail = doneItem.locator('.history-detail');
    await expect(detail).toContainText(a.name);
    await expect(detail).toContainText('หลังวัด');
    await expect(detail).toContainText('กระดาษ, เหล็ก');
    await expect(detail.locator('.receipt-image')).toBeVisible();
    await expect(detail).not.toContainText(a.phone.replace(/-/g, '')); // ไม่แสดงเบอร์โทร
    await expect(detail.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(page.locator('.history-item input, .history-item textarea, .history-item [data-act]')).toHaveCount(0); // แก้ไขไม่ได้

    const cancelledItem = page.locator(`.history-item[data-id="${cancelled}"]`);
    await expect(cancelledItem.locator('.pill')).toHaveText('ยกเลิก');
    await cancelledItem.locator('.history-head').click();
    await expect(cancelledItem.locator('.history-detail')).toContainText('ลูกค้าไม่อยู่');

    // refresh → ย่อกลับหมด
    await page.reload();
    await expect(items).toHaveCount(2);
    await expect(page.locator('.history-detail:visible')).toHaveCount(0);

    // กลับไปหน้างานของฉันได้
    await page.locator('.s-nav a', { hasText: 'งานของฉัน' }).click();
    await page.waitForURL('**/saleng/jobs/index.html');
  });
});

test.describe('หน้า seed', () => {
  test('ปุ่ม "สร้างซาเล้งตัวอย่าง ตำบลละ 2 คน" → ซาเล้งอนุมัติแล้วครบทุกตำบล และไม่สร้างคำขอ', async ({ page, seed }) => {
    // admin ของ fixture ใช้รหัสผ่าน e2e — ให้หน้า seed ใช้รหัสเดียวกัน (production ใช้ DEMO_PASSWORD ในไฟล์)
    await page.route('**/seed/seed.js', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace('"Demo1234!"', JSON.stringify(PASSWORD)) });
    });
    await page.goto('/seed/index.html');
    await page.locator('#seedSalengsBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น', { timeout: 30000 });
    const docs = (await emu.listDocs('saleng_accounts')).filter((d) => /^08410/.test(d.phone_number));
    expect(docs).toHaveLength(8);
    for (const area of ['เวียง', 'รอบเวียง', 'ริมกก', 'สันทราย']) {
      expect(docs.filter((d) => d.service_sub_districts.includes(area) && d.approval_status === 'approved')).toHaveLength(2);
    }
    expect(await emu.listDocs('pickup_requests')).toHaveLength(0);
  });

  test('ปุ่ม "สร้างงานทดสอบซาเล้ง 8 รายการ" → คำขอ confirmed ที่ Admin มอบหมาย ลุงดำ 4 + ป้าแดง 4 ยังไม่รับทราบ', async ({ page, seed }) => {
    await page.route('**/seed/seed.js', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace('"Demo1234!"', JSON.stringify(PASSWORD)) });
    });
    await page.goto('/seed/index.html');
    await page.locator('#seedSalengJobsBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น', { timeout: 60000 });

    const requests = await emu.listDocs('pickup_requests');
    expect(requests).toHaveLength(8);
    for (const r of requests) {
      expect(r).toMatchObject({ status: 'confirmed', match_channel: 'admin_assign', saleng_accepted: true, saleng_acknowledged_at: null });
      expect(r.request_code).toBeTruthy();
    }
    const byName = (name) => requests.filter((r) => r.assigned_saleng_name === name);
    expect(byName('ลุงดำ ขยันเก็บ')).toHaveLength(4);
    expect(byName('ป้าแดง เก็บไว')).toHaveLength(4);
    const matches = await emu.listDocs('request_matches');
    expect(matches.filter((m) => m.match_status === 'confirmed')).toHaveLength(8);

    // รูปขยะตามประเภท: 1 รูปต่อประเภท เป็น JPEG ของเจ้าของคำขอ
    const photos = await emu.listDocs('request_photos');
    const typeCount = requests.reduce((n, r) => n + r.waste_types.length, 0);
    expect(photos).toHaveLength(typeCount);
    for (const p of photos) {
      const req = requests.find((r) => r.id === p.request_id);
      expect(p.image_data).toMatch(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
      expect(p.image_data.length).toBeLessThan(700000);
      expect(req && req.user_id).toBe(p.user_id);
    }

    // ปุ่มเติมรูป: คำขอที่มีรูปแล้วไม่ถูกเติมซ้ำ
    await page.locator('#seedPhotosBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น — เพิ่มรูปให้ 0 คำขอ', { timeout: 60000 });
    expect(await emu.listDocs('request_photos')).toHaveLength(typeCount);
  });

  test('ปุ่ม "สร้างที่อยู่ให้ลูกค้าตัวอย่าง" → ลูกค้า 5 คนมี user_addresses คนละ 1–2 ที่อยู่ ในพื้นที่ให้บริการทั้งหมด', async ({ page }) => {
    await page.route('**/seed/seed.js', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace('"Demo1234!"', JSON.stringify(PASSWORD)) });
    });
    await page.goto('/seed/index.html');
    await page.locator('#seedAddressesBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น', { timeout: 60000 });
    const docs = await emu.listDocs('user_addresses');
    const users = await emu.listDocs('user_accounts');
    const seedPhones = ['0891234567', '0823456789', '0898765432', '0865551234', '0912223344'];
    for (const phone of seedPhones) {
      const u = users.find((x) => x.phone_number === phone);
      expect(u, phone).toBeTruthy();
      const addr = docs.find((d) => d.id === u.id);
      expect(addr, phone).toBeTruthy();
      const list = [addr.address_1, addr.address_2].filter(Boolean);
      expect(list.length).toBeGreaterThanOrEqual(1);
      expect(list.length).toBeLessThanOrEqual(2);
      const problems = await page.evaluate((l) => l.map((a) => addressProblem(a)), list);
      expect(problems).toEqual(list.map(() => null));
    }
  });

  test('ปุ่ม "สร้างงานที่เสร็จแล้ว + รูปใบเสร็จ ซาเล้งละ 3" → completed + ใบเสร็จรูป ลุงดำ 3 + ป้าแดง 3 → ขึ้นในประวัติการรับงาน', async ({ page, seed }) => {
    await page.route('**/seed/seed.js', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace('"Demo1234!"', JSON.stringify(PASSWORD)) });
    });
    await page.goto('/seed/index.html');
    await page.locator('#seedCompletedJobsBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น', { timeout: 90000 });

    const requests = await emu.listDocs('pickup_requests');
    expect(requests).toHaveLength(6);
    for (const r of requests) {
      expect(r).toMatchObject({ status: 'completed', match_channel: 'admin_assign' });
      expect(r.saleng_acknowledged_at).toBeTruthy();
    }
    const byName = (name) => requests.filter((r) => r.assigned_saleng_name === name);
    expect(byName('ลุงดำ ขยันเก็บ')).toHaveLength(3);
    expect(byName('ป้าแดง เก็บไว')).toHaveLength(3);
    const receipts = await emu.listDocs('receipts');
    expect(receipts).toHaveLength(6);
    for (const r of receipts) {
      expect(r.receipt_image).toMatch(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
      expect(requests.find((q) => q.id === r.request_id).user_id).toBe(r.user_id);
    }
    expect((await emu.listDocs('request_photos')).length).toBeGreaterThanOrEqual(6);

    // ซาเล้งเห็นในประวัติการรับงาน 3 งาน พร้อมรูปใบเสร็จ
    const docs = await emu.listDocs('saleng_accounts');
    const lungDam = docs.find((d) => d.full_name === 'ลุงดำ ขยันเก็บ');
    await page.goto('/saleng/login/index.html');
    await page.locator('#phone').fill(lungDam.phone_number);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#loginBtn, button[type="submit"]').first().click();
    await page.waitForURL('**/saleng/jobs/index.html');
    await page.goto('/saleng/history/index.html');
    await expect(page.locator('.history-item')).toHaveCount(3);
    await page.locator('.history-item .history-head').first().click();
    await expect(page.locator('.history-detail .receipt-image')).toBeVisible();
  });

  test('ปุ่ม "เพิ่มรูปขยะให้คำขอตัวอย่างที่ยังไม่มีรูป" → เติมรูปตามประเภทให้คำขอที่ยังไม่มีรูป', async ({ page, seed }) => {
    await page.route('**/seed/seed.js', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace('"Demo1234!"', JSON.stringify(PASSWORD)) });
    });
    await page.goto('/seed/index.html');
    await page.locator('#seedBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น', { timeout: 60000 });
    const before = (await emu.listDocs('pickup_requests')).filter((r) => r.contact_phone && r.user_id);
    expect(await emu.listDocs('request_photos')).toHaveLength(0);

    await page.locator('#seedPhotosBtn').click();
    await expect(page.locator('#log')).toContainText('เสร็จสิ้น — เพิ่มรูปให้', { timeout: 60000 });
    const photos = await emu.listDocs('request_photos');
    const seedReqs = before.filter((r) => photos.some((p) => p.request_id === r.id));
    expect(seedReqs.length).toBeGreaterThan(0);
    for (const r of seedReqs) {
      expect(photos.filter((p) => p.request_id === r.id)).toHaveLength(Math.min(5, r.waste_types.length || 1));
    }
  });
});
