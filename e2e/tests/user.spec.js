// ฝั่งลูกค้า: สมัคร / login / auth guard / สร้างคำขอ / ติดตาม / แก้ไข-ลบ / ที่อยู่ในโปรไฟล์
const { test, expect, loginUser, loginAdmin } = require('../lib/fixtures');
const { createRequest, futureDate, PASSWORD } = require('../lib/seed');
const emu = require('../lib/emulator');

test.describe('สมัครสมาชิก', () => {
  test('สมัครสำเร็จ → เข้าหน้าหลัก และสร้าง user_accounts', async ({ page, seed }) => {
    await page.goto('/register/index.html');
    await page.locator('#full_name').fill('ผู้ใช้ ใหม่');
    await page.locator('#phone').fill('095-111-2222');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm_password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await page.waitForURL('**/dashboard/index.html');

    const accounts = await emu.listDocs('user_accounts');
    const created = accounts.find((a) => a.phone_number === '0951112222');
    expect(created).toMatchObject({ full_name: 'ผู้ใช้ ใหม่', status: 'active', points: 0 });
    // แต้มสะสมของบัญชีใหม่เริ่มที่ 0 ทั้งหน้าหลักและโปรไฟล์
    await expect(page.locator('#pointsValue')).toHaveText('0');
    await page.goto('/profile/index.html');
    await expect(page.locator('#pointsValue')).toHaveText('0');
  });

  test('บัญชีที่สมัครก่อนมีแต้มในระบบ (ไม่มี field points) → ยังแสดง 120 แต้มเหมือนเดิม', async ({ page, seed }) => {
    await loginUser(page, seed.users.A);
    await expect(page.locator('#pointsValue')).toHaveText('120');
    await page.goto('/profile/index.html');
    await expect(page.locator('#pointsValue')).toHaveText('120');
    // แก้โปรไฟล์แล้วแต้มไม่หาย/ไม่ถูกตั้งใหม่
    await page.locator('#saveProfileBtn').click();
    await expect(page.locator('#toast')).toContainText('บันทึกข้อมูลสำเร็จ');
    expect((await emu.getDoc(`user_accounts/${seed.users.A.uid}`)).points).toBeUndefined();
  });

  test('รหัสผ่านไม่ตรงกัน → ขึ้น error และไม่สมัคร', async ({ page, seed }) => {
    await page.goto('/register/index.html');
    await page.locator('#full_name').fill('ผู้ใช้ ใหม่');
    await page.locator('#phone').fill('0951112222');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm_password').fill('ไม่ตรง123');
    await page.locator('#submitBtn').click();

    await expect(page.locator('#field-confirm_password')).toHaveClass(/has-error/);
    await expect(page).toHaveURL(/register/);
    expect((await emu.listDocs('user_accounts')).length).toBe(2);
  });

  test('เบอร์ที่มีบัญชีแล้ว → แจ้งให้เข้าสู่ระบบแทน', async ({ page, seed }) => {
    await page.goto('/register/index.html');
    await page.locator('#full_name').fill('ซ้ำ');
    await page.locator('#phone').fill(seed.users.A.phone);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm_password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#errorBanner')).toContainText('มีบัญชีอยู่แล้ว');
  });
});

test.describe('เข้าสู่ระบบ', () => {
  test('login สำเร็จ', async ({ page, seed }) => {
    await loginUser(page, seed.users.A);
    await expect(page).toHaveURL(/dashboard/);
  });

  test('รหัสผ่านผิด → แจ้ง error', async ({ page, seed }) => {
    await page.goto('/login/index.html');
    await page.locator('#phone').fill(seed.users.A.phone);
    await page.locator('#password').fill('wrong-password');
    await page.locator('#submitBtn').click();
    await expect(page.locator('#errorBanner')).toContainText('ไม่ถูกต้อง');
    await expect(page).toHaveURL(/login/);
  });

  test('บัญชีถูกระงับ → login ไม่ได้', async ({ page, seed }) => {
    const a = seed.users.A;
    await emu.setDoc(`user_accounts/${a.uid}`, { full_name: a.name, phone_number: a.phone, status: 'suspended' });
    await page.goto('/login/index.html');
    await page.locator('#phone').fill(a.phone);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#errorBanner')).toContainText('ถูกระงับ');
  });
});

test.describe('auth guard — ยังไม่ login ต้องถูกพาไปหน้า login', () => {
  const cases = [
    ['/dashboard/index.html', /\/login\/index\.html/],
    ['/tracking/index.html', /\/login\/index\.html/],
    ['/profile/index.html', /\/login\/index\.html/],
    ['/pickup-request/index.html', /\/login\/index\.html/],
    ['/request-detail/index.html?id=x', /\/login\/index\.html/],
    ['/admin/dashboard/index.html', /\/admin\/index\.html/],
    ['/saleng/jobs/index.html', /\/saleng\/login\/index\.html/],
  ];
  for (const [path, target] of cases) {
    test(path, async ({ page, seed }) => {
      await page.goto(path);
      await expect(page).toHaveURL(target);
    });
  }
});

test.describe('สร้างคำขอเรียกรถ', () => {
  test('ปุ่มส่งจะกดได้เมื่อกรอกครบ → ส่งสำเร็จ → เห็นในหน้าติดตาม', async ({ page, seed }) => {
    const a = seed.users.A;
    await loginUser(page, a);
    await page.goto('/pickup-request/index.html');

    const submit = page.locator('#submitBtn');
    // ชื่อ/เบอร์ดึงจากโปรไฟล์ และเลือกที่อยู่ 1 ให้อัตโนมัติ
    await expect(page.locator('#contact_name')).toHaveValue(a.name);
    await expect(page.locator('.address-card-filled.selected')).toContainText(a.address.address_text);
    await expect(submit).toBeDisabled();

    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).click();
    await expect(submit).toBeDisabled();
    await page.locator('#requested_date').fill(futureDate(3));
    await expect(submit).toBeDisabled();
    await page.locator('#timeSlotRow .radio-item:has(input[value="13:00-18:00"])').click();
    await page.locator('#notes').fill('ฝากไว้ที่ รปภ.');
    await expect(submit).toBeEnabled();

    // รหัสคำขอ = ตัวย่อชื่อ (สมหญิง ใจงาม → SJ) + ddmmyy วันนี้เวลาไทย + ลำดับของวันทั้งระบบ
    const dateKey = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: '2-digit' })
      .format(new Date()).replace(/\//g, '');
    const code1 = `SJ${dateKey}01`;
    await submit.click();
    await expect(page.locator('#toast')).toContainText(`ส่งคำขอสำเร็จ — รหัสคำขอ ${code1}`);

    const requests = await emu.listDocs('pickup_requests');
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      request_code: code1,
      request_date_key: dateKey,
      request_seq: 1,
      user_id: a.uid,
      status: 'pending_admin_review',
      waste_types: ['พลาสติก'],
      time_slot: '13:00-18:00',
      requested_date: futureDate(3),
      sub_district: a.address.sub_district,
      notes: 'ฝากไว้ที่ รปภ.',
    });

    expect(await emu.getDoc(`request_counters/${dateKey}`)).toMatchObject({ count: 1, last_request_id: requests[0].id });

    // หลังส่งสำเร็จ ฟอร์มถูกล้าง: ต้องไม่ขึ้น "ยังส่งคำขอไม่ได้" แต่ค้างกล่องส่งสำเร็จพร้อมรหัส + ลิงก์ไปคำขอนั้น
    await expect(page.locator('#submitHint')).toBeHidden();
    const result = page.locator('#submitResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText(`ส่งคำขอสำเร็จแล้ว — รหัสคำขอ ${code1}`);
    await expect(result.locator(`a[href*="request-detail/index.html?id=${requests[0].id}"]`)).toBeVisible();
    await page.waitForTimeout(3500); // toast หายไปแล้ว กล่องยังอยู่
    await expect(result).toBeVisible();
    await expect(page.locator('#submitHint')).toBeHidden();

    // คำขอถัดไปของวันเดียวกันได้ลำดับ 02
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'กระดาษ' }).click();
    // เริ่มกรอกคำขอใหม่ → กล่องส่งสำเร็จหาย และเริ่มบอกช่องที่ยังขาด
    await expect(result).toBeHidden();
    await expect(page.locator('#submitHint')).toContainText('เลือกช่วงเวลา');
    await page.locator('#requested_date').fill(futureDate(4));
    await page.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click();
    await page.locator('#submitBtn').click();
    await expect(page.locator('#toast')).toContainText(`รหัสคำขอ SJ${dateKey}02`);

    await page.goto('/tracking/index.html');
    const card = page.locator('#requestList .request-card').filter({ hasText: 'พลาสติก' });
    await expect(page.locator('#requestList .request-card')).toHaveCount(2);
    await expect(card).toContainText('รอตรวจสอบ');
    await expect(card.locator('.req-code')).toHaveText(code1);
  });

  test('ประเภทขยะ "อื่นๆ": ติ๊กแล้วต้องพิมพ์ว่าคืออะไร → บันทึกและแสดงทุกฝั่ง', async ({ page, newPage, seed }) => {
    const a = seed.users.A;
    await loginUser(page, a);
    await page.goto('/pickup-request/index.html');
    const otherField = page.locator('#field-other_waste');
    await expect(otherField).toBeHidden();
    await page.locator('#requested_date').fill(futureDate(3));
    await page.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click();

    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'อื่นๆ' }).click();
    await expect(otherField).toBeVisible();
    await expect(page.locator('#other_waste_description')).toBeFocused();
    await expect(page.locator('#submitBtn')).toBeDisabled();
    await expect(page.locator('#submitHint')).toContainText('ระบุว่าขยะอื่นๆ คืออะไร');
    await page.locator('#other_waste_description').fill('   ');
    await expect(page.locator('#submitBtn')).toBeDisabled();
    await page.locator('#other_waste_description').fill('ยางรถยนต์');
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'กระดาษ' }).click();
    await expect(page.locator('#submitBtn')).toBeEnabled();
    await page.locator('#submitBtn').click();
    await expect(page.locator('#submitResult')).toBeVisible();
    // หลังส่ง ฟอร์มล้างและซ่อนช่องพิมพ์
    await expect(otherField).toBeHidden();
    await expect(page.locator('#other_waste_description')).toHaveValue('');

    const [req] = await emu.listDocs('pickup_requests');
    expect(req).toMatchObject({ waste_types: ['กระดาษ', 'อื่นๆ'], other_waste_description: 'ยางรถยนต์' });

    await page.goto('/tracking/index.html');
    await expect(page.locator('#requestList .request-card')).toContainText('กระดาษ, อื่นๆ (ยางรถยนต์)');
    await page.goto(`/request-detail/index.html?id=${req.id}`);
    await expect(page.locator('#detail')).toContainText('อื่นๆ (ยางรถยนต์)');

    // แก้ไข: ช่องพิมพ์ขึ้นพร้อมข้อความเดิม / เอาติ๊กออกแล้วข้อความถูกล้าง
    await page.goto(`/pickup-request/index.html?edit=${req.id}`);
    await expect(page.locator('#other_waste_description')).toHaveValue('ยางรถยนต์');
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'อื่นๆ' }).click();
    await expect(otherField).toBeHidden();
    await page.locator('#submitBtn').click();
    await page.waitForURL(/request-detail/);
    expect(await emu.getDoc(`pickup_requests/${req.id}`)).toMatchObject({ waste_types: ['กระดาษ'], other_waste_description: '' });

    // Admin เห็นรายละเอียดของ "อื่นๆ" บนการ์ด
    const other = await createRequest(seed.users.B, { waste_types: ['อื่นๆ'], other_waste_description: 'สายไฟ' });
    const adminPage = await newPage();
    await loginAdmin(adminPage, seed.admin);
    await expect(adminPage.locator(`#requestList .request-card[data-id="${other}"]`)).toContainText('อื่นๆ (สายไฟ)');
  });

  test('เบอร์ติดต่อผิดรูปแบบ → ส่งไม่ได้', async ({ page, seed }) => {
    await loginUser(page, seed.users.A);
    await page.goto('/pickup-request/index.html');
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'กระดาษ' }).click();
    await page.locator('#requested_date').fill(futureDate(3));
    await page.locator('#timeSlotRow .radio-item', { hasText: '08:00' }).click();
    await expect(page.locator('#submitBtn')).toBeEnabled();
    await page.locator('#contact_phone').fill('12345');
    await expect(page.locator('#submitBtn')).toBeDisabled();
  });

  test('ยังไม่มีที่อยู่ → ส่งไม่ได้และมีลิงก์ไปเพิ่มที่โปรไฟล์', async ({ page, seed }) => {
    await emu.setDoc(`user_addresses/${seed.users.A.uid}`, {});
    await loginUser(page, seed.users.A);
    await page.goto('/pickup-request/index.html');
    await expect(page.locator('#addressCardList')).toContainText('ยังไม่มีที่อยู่บันทึกไว้');
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'กระดาษ' }).click();
    await page.locator('#requested_date').fill(futureDate(3));
    await page.locator('#timeSlotRow .radio-item', { hasText: '08:00' }).click();
    await expect(page.locator('#submitBtn')).toBeDisabled();
  });

  test('แนบรูปขยะ → บันทึกลง request_photos', async ({ page, seed }) => {
    const { pngFile } = require('../lib/fixtures');
    await loginUser(page, seed.users.A);
    await page.goto('/pickup-request/index.html');
    await page.locator('#photoInput').setInputFiles([pngFile('a.png'), pngFile('b.png')]);
    await expect(page.locator('#photoCount')).toHaveText('2/5');
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'เหล็ก' }).click();
    await page.locator('#requested_date').fill(futureDate(3));
    await page.locator('#timeSlotRow .radio-item', { hasText: '08:00' }).click();
    await page.locator('#submitBtn').click();
    await expect(page.locator('#toast')).toContainText('ส่งคำขอสำเร็จ');

    const [request] = await emu.listDocs('pickup_requests');
    const photos = await emu.listDocs('request_photos');
    expect(photos).toHaveLength(2);
    for (const p of photos) {
      expect(p.request_id).toBe(request.id);
      expect(p.user_id).toBe(seed.users.A.uid);
      expect(p.image_data).toMatch(/^data:image\/jpeg;base64,/);
    }
  });
});

test.describe('รายละเอียดคำขอ / แก้ไข / ลบ', () => {
  test('แก้ไขคำขอที่ยังรอตรวจสอบได้', async ({ page, seed }) => {
    const id = await createRequest(seed.users.A, { notes: 'เดิม' });
    await loginUser(page, seed.users.A);
    await page.goto(`/request-detail/index.html?id=${id}`);
    await page.locator('#editBtn').click();
    await page.waitForURL(/pickup-request\/index\.html\?edit=/);
    await expect(page.locator('#submitBtn')).toHaveText('บันทึกการแก้ไข');
    await page.locator('#notes').fill('แก้ใหม่แล้ว');
    await page.locator('#submitBtn').click();
    await page.waitForURL(/request-detail/);
    await expect(page.locator('#detail')).toContainText('แก้ใหม่แล้ว');
    expect((await emu.getDoc(`pickup_requests/${id}`)).notes).toBe('แก้ใหม่แล้ว');
  });

  test('การจับคู่ถูกยกเลิก (งานกลับมารอมอบหมาย) → ลูกค้าเห็นข้อความ "กำลังหาซาเล้งใหม่"', async ({ page, seed }) => {
    const fresh = await createRequest(seed.users.A, { time_slot: '08:00-13:00' });
    const released = await createRequest(seed.users.A, { time_slot: '13:00-18:00', created_at: new Date(), admin_reviewed_at: new Date(), admin_reviewed_by: seed.admin.uid, assigned_saleng_id: null, active_match_id: null });
    await loginUser(page, seed.users.A);
    await page.goto(`/request-detail/index.html?id=${released}`);
    await expect(page.locator('.detail-hint')).toContainText('กำลังหาซาเล้งใหม่');
    await page.goto(`/request-detail/index.html?id=${fresh}`);
    await expect(page.locator('.detail-hint')).toHaveText('Admin กำลังตรวจสอบคำขอของคุณ');
    await page.goto('/dashboard/index.html');
    await expect(page.locator('.active-card-hint')).toContainText('กำลังหาซาเล้งใหม่'); // หน้าหลักแสดงคำขอล่าสุด
  });

  test('ลบคำขอที่ยังรอตรวจสอบได้ (พร้อมรูปที่แนบ)', async ({ page, seed }) => {
    const id = await createRequest(seed.users.A);
    await emu.setDoc('request_photos/p1', { request_id: id, user_id: seed.users.A.uid, image_data: 'data:image/jpeg;base64,AAAA', display_order: 0 });
    await loginUser(page, seed.users.A);
    await page.goto(`/request-detail/index.html?id=${id}`);
    await page.locator('#deleteBtn').click(); // window.confirm ถูกกดตกลงอัตโนมัติ
    await page.waitForURL(/tracking/);
    expect(await emu.getDoc(`pickup_requests/${id}`)).toBeNull();
    expect(await emu.getDoc('request_photos/p1')).toBeNull();
  });

  test('คำขอที่ Admin ยืนยันแล้ว → ปุ่มแก้ไขพาไปแชทพร้อมข้อความร่าง', async ({ page, seed }) => {
    const id = await createRequest(seed.users.A, { status: 'open_for_saleng' });
    await loginUser(page, seed.users.A);
    await page.goto(`/request-detail/index.html?id=${id}`);
    await expect(page.locator('#deleteBtn')).toContainText('ยกเลิกคำขอ');
    await page.locator('#editBtn').click();
    await page.waitForURL(/chat\/index\.html/);
    await expect(page.locator('#chatInput')).not.toHaveValue('');
  });

  test('คำขอที่ถูกยกเลิก → เห็นเหตุผล และไม่มีปุ่มแก้ไข/ลบ', async ({ page, seed }) => {
    const id = await createRequest(seed.users.A, { status: 'cancelled', cancel_reason: 'อยู่นอกพื้นที่บริการ' });
    await loginUser(page, seed.users.A);
    await page.goto(`/request-detail/index.html?id=${id}`);
    await expect(page.locator('#detail')).toContainText('อยู่นอกพื้นที่บริการ');
    await expect(page.locator('#editBtn')).toHaveCount(0);
    await expect(page.locator('#deleteBtn')).toHaveCount(0);
  });

  test('เปิดคำขอของคนอื่น → ไม่พบคำขอ', async ({ page, seed }) => {
    const id = await createRequest(seed.users.B);
    await loginUser(page, seed.users.A);
    await page.goto(`/request-detail/index.html?id=${id}`);
    await expect(page.locator('#detail')).toContainText('ไม่พบคำขอนี้');
  });

  test('หน้าติดตามแสดงเฉพาะคำขอของตัวเอง', async ({ page, seed }) => {
    await createRequest(seed.users.A, { waste_types: ['ขวดแก้ว'] });
    await createRequest(seed.users.B, { waste_types: ['อลูมิเนียม'] });
    await loginUser(page, seed.users.A);
    await page.goto('/tracking/index.html');
    await expect(page.locator('#requestList .request-card')).toHaveCount(1);
    await expect(page.locator('#requestList')).toContainText('ขวดแก้ว');
    await expect(page.locator('#requestList')).not.toContainText('อลูมิเนียม');
  });

  test('หน้าติดตาม: แท็บกรองสถานะ + รหัสคำขอ + ค้นหาด้วยรหัส + เหตุผลยกเลิกบนการ์ด', async ({ page, seed }) => {
    const activeId = await createRequest(seed.users.A, { waste_types: ['ขวดแก้ว'] });
    const cancelledId = await createRequest(seed.users.A, { waste_types: ['กระดาษ'], status: 'cancelled', cancel_reason: 'อยู่นอกพื้นที่บริการ' });
    await createRequest(seed.users.A, { waste_types: ['เหล็ก'], status: 'completed' });
    await loginUser(page, seed.users.A);
    await page.goto('/tracking/index.html');

    const cards = page.locator('#requestList .request-card');
    // เริ่มที่ "กำลังดำเนินการ" เพราะมีคำขอที่ยังไม่จบ
    await expect(page.locator('.track-tab.active')).toHaveAttribute('data-group', 'active');
    await expect(cards).toHaveCount(1);
    await expect(cards.first().locator('.req-code')).toHaveText(`#${activeId.slice(-6).toUpperCase()}`);
    await expect(page.locator('.track-tab-count[data-count="all"]')).toHaveText('3');

    await page.locator('.track-tab[data-group="cancelled"]').click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first().locator('.cancel-note')).toContainText('อยู่นอกพื้นที่บริการ');

    await page.locator('.track-tab[data-group="active"]').click();
    await page.locator('#trackSearch').fill(cancelledId.slice(-6));
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('กระดาษ');
  });
});

test('โปรไฟล์: เพิ่มที่อยู่ 2 (ตำบล+หมู่) แล้วใช้ส่งคำขอได้ — หมู่ติดไปกับคำขอ', async ({ page, seed }) => {
  await loginUser(page, seed.users.A);
  await page.goto('/profile/index.html');
  await page.locator('.address-card-empty', { hasText: 'เพิ่มที่อยู่ 2' }).click();

  // เฉพาะ 4 ตำบลในเขตเทศบาลนครเชียงราย
  const subDistrictOptions = await page.locator('.addr-sub-district option:not([value=""])').evaluateAll((els) => els.map((e) => e.value));
  expect(subDistrictOptions).toEqual(['เวียง', 'รอบเวียง', 'ริมกก', 'สันทราย']);

  // ตำบลเวียงไม่มีหมู่ให้เลือก, ตัวเลือกหมู่เปลี่ยนตามตำบล
  const village = page.locator('.addr-village-no');
  await page.locator('.addr-sub-district').selectOption('เวียง');
  await expect(village).toBeHidden();
  await page.locator('.addr-sub-district').selectOption('สันทราย');
  await expect(village.locator('option:not([value=""])')).toHaveText(['หมู่ 6', 'หมู่ 13']);
  await page.locator('.addr-sub-district').selectOption('รอบเวียง');
  await expect(village.locator('option:not([value=""])')).toHaveCount(26);
  await page.locator('.addr-sub-district').selectOption('ริมกก');
  await expect(village.locator('option:not([value=""])')).toHaveCount(6);
  await expect(page.locator('.addr-area-hint')).toContainText('บางส่วน');

  // ไม่เลือกหมู่ → บันทึกไม่ได้
  await page.locator('.addr-address-text').fill('55 ซ.2');
  await page.locator('.addr-save').click();
  await expect(page.locator('#toast')).toContainText('กรุณาเลือกหมู่');

  await village.selectOption('2');
  await page.locator('.addr-save').click();
  await expect(page.locator('#addressCardList')).toContainText('ริมกก หมู่ 2 — 55 ซ.2');

  const saved = await emu.getDoc(`user_addresses/${seed.users.A.uid}`);
  expect(saved.address_2).toMatchObject({ sub_district: 'ริมกก', village_no: '2', address_text: '55 ซ.2' });

  await page.goto('/pickup-request/index.html');
  await page.locator('.address-card-filled', { hasText: '55 ซ.2' }).click();
  await expect(page.locator('.address-card-filled.selected')).toContainText('ริมกก หมู่ 2');
  await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).click();
  await page.locator('#requested_date').fill(futureDate(3));
  await page.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click();
  await page.locator('#submitBtn').click();
  await expect(page.locator('#toast')).toContainText('ส่งคำขอสำเร็จ');

  const requests = await emu.listDocs('pickup_requests');
  expect(requests[0]).toMatchObject({ sub_district: 'ริมกก', village_no: '2', address_text: '55 ซ.2' });
});

test('ที่อยู่เก่านอกเขตเทศบาล (ตำบลที่ตัดออก) → ส่งคำขอไม่ได้จนกว่าจะแก้ที่โปรไฟล์', async ({ page, seed }) => {
  const a = seed.users.A;
  await emu.setDoc(`user_addresses/${a.uid}`, { address_1: { sub_district: 'แม่ยาว', address_text: '88 หมู่ 4', landmark: '' } });
  await loginUser(page, a);
  await page.goto('/pickup-request/index.html');
  await expect(page.locator('.address-card-filled.selected')).toContainText('นอกพื้นที่ให้บริการ');
  await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).click();
  await page.locator('#requested_date').fill(futureDate(3));
  await page.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click();
  await expect(page.locator('#submitBtn')).toBeDisabled();
  // ใต้ปุ่มบอกเหตุผลที่ส่งไม่ได้ พร้อมลิงก์ไปแก้
  await expect(page.locator('#submitHint')).toBeVisible();
  await expect(page.locator('#submitHint')).toContainText('ต.แม่ยาว อยู่นอกพื้นที่ให้บริการ');
  await expect(page.locator('#submitHint a[href*="profile"]')).toBeVisible();
});

test('ตำบลที่ต้องระบุหมู่แต่ยังไม่เลือกหมู่ (เขียนหมู่ไว้ในบ้านเลขที่) → บอกให้เลือกหมู่ และบอกช่องที่ยังขาด', async ({ page, seed }) => {
  const a = seed.users.A;
  await emu.setDoc(`user_addresses/${a.uid}`, { address_1: { sub_district: 'รอบเวียง', village_no: '', address_text: '123/4 หมู่ 12 ถ.สันโค้งหลวง', landmark: '' } });
  await loginUser(page, a);
  await page.goto('/pickup-request/index.html');
  await expect(page.locator('.address-card-filled.selected .address-problem')).toContainText('ยังไม่ได้เลือกหมู่');
  await expect(page.locator('.address-card-filled.selected .address-problem')).toContainText('หมู่ 1–26');

  const hint = page.locator('#submitHint');
  await expect(hint).toContainText('ยังไม่ได้เลือกหมู่');
  await expect(hint).toContainText('เลือกประเภทขยะ');
  await expect(hint).toContainText('เลือกช่วงเวลา');
  await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).click();
  await page.locator('#requested_date').fill(futureDate(3));
  await page.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click();
  // ช่องอื่นครบแล้ว เหลือแค่เรื่องหมู่
  await expect(hint).not.toContainText('เลือกประเภทขยะ');
  await expect(hint).not.toContainText('เลือกช่วงเวลา');
  await expect(hint).toContainText('ยังไม่ได้เลือกหมู่');
  await expect(page.locator('#submitBtn')).toBeDisabled();

  // แก้ที่โปรไฟล์ (ตั้งหมู่ 12) แล้วกลับมา → ส่งได้ และไม่มีกล่องเตือน
  await emu.setDoc(`user_addresses/${a.uid}`, { address_1: { sub_district: 'รอบเวียง', village_no: '12', address_text: '123/4 ถ.สันโค้งหลวง', landmark: '' } });
  await page.reload();
  await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).click();
  await page.locator('#requested_date').fill(futureDate(3));
  await page.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click();
  await expect(page.locator('#submitBtn')).toBeEnabled();
  await expect(hint).toBeHidden();
});

test.describe('หน้าจอมือถือจำลอง (demo) ฝั่งลูกค้า', () => {
  test('badge ไอคอนแอป = สถานะเปลี่ยน + ข้อความ Admin → แจ้งเตือนเด้ง → แตะไอคอนเปิดแอปพร้อมแถบ home', async ({ page, seed }) => {
    const a = seed.users.A;
    const id = await createRequest(a, { status: 'pending_admin_review' });

    await loginUser(page, a);
    await page.goto('/phone/index.html?app=user');
    await expect(page.locator('#hint')).toHaveText('ยังไม่มีอัปเดตคำขอหรือข้อความใหม่');
    await expect(page.locator('#appBadge')).toBeHidden();

    // Admin ยืนยันคำขอ → เด้งแจ้งสถานะใหม่ + badge 1
    await emu.setDoc(`pickup_requests/${id}`, { ...(await emu.getDoc(`pickup_requests/${id}`)), status: 'confirmed' });
    await expect(page.locator('#notif')).toBeVisible();
    await expect(page.locator('#notifTitle')).toContainText('ยืนยันแล้ว');
    await expect(page.locator('#appBadge')).toHaveText('1');

    // Admin ส่งข้อความ → เด้ง + badge 2
    await emu.setDoc('chat_messages/m1', {
      request_id: id, user_id: a.uid, sender_role: 'admin', sender_id: seed.admin.uid, message_text: 'พรุ่งนี้ซาเล้งเข้ารับช่วงเช้านะคะ', sent_at: new Date(Date.now() + 1000),
    });
    await expect(page.locator('#notifText')).toContainText('พรุ่งนี้ซาเล้งเข้ารับ');
    await expect(page.locator('#appBadge')).toHaveText('2');

    // แตะไอคอน → หน้าหลักลูกค้า มีแถบ home กลับหน้าจอมือถือ
    await page.locator('#salengApp').click();
    await page.waitForURL('**/dashboard/index.html');
    const homeBar = page.locator('a[aria-label="กลับหน้าจอหลักของมือถือ"]');
    await expect(homeBar).toBeVisible();
    await homeBar.click();
    await page.waitForURL('**/phone/index.html?app=user');
  });

  test('ยังไม่ login → แตะไอคอนไปหน้าเข้าสู่ระบบ / login ค้างด้วยบัญชีลูกค้าแต่เปิดจอซาเล้ง → ไปหน้าเข้าสู่ระบบซาเล้ง', async ({ page, seed }) => {
    await page.goto('/phone/index.html?app=user');
    await expect(page.locator('#hint')).toContainText('ยังไม่ได้เข้าสู่ระบบ');
    await page.locator('#salengApp').click();
    await page.waitForURL('**/login/index.html');

    await loginUser(page, seed.users.A);
    await page.goto('/phone/index.html?app=saleng');
    await expect(page.locator('#hint')).toContainText('ไม่ใช่ซาเล้ง');
    await page.locator('#salengApp').click();
    await page.waitForURL('**/saleng/login/index.html');
  });
});

test('หน้าติดตาม: แท็บ "ประวัติ" แสดงทุกรายการแบบย่อ (รหัส · วันเวลานัด · สถานะ) พร้อมปุ่มรายละเอียด/แชท', async ({ page, seed }) => {
  const A = seed.users.A;
  const open = await createRequest(A, { notes: 'ไม่ควรเห็นในการ์ดย่อ' });
  const done = await createRequest(A, { status: 'completed' });
  await loginUser(page, A);
  await page.goto('/tracking/index.html');
  const tab = page.locator('.track-tab[data-group="all"]');
  await expect(tab).toContainText('ประวัติ');
  await expect(tab.locator('.track-tab-count')).toHaveText('2');
  await tab.click();
  const cards = page.locator('#requestList .request-card.compact');
  await expect(cards).toHaveCount(2);
  const openCard = cards.filter({ has: page.locator(`a[href*="id=${open}"]`) }).first();
  await expect(openCard.locator('.request-card-code')).not.toBeEmpty();
  await expect(openCard.locator('.compact-date')).toContainText('·');
  await expect(openCard.locator('.request-card-thumb, .request-card-title')).toHaveCount(0);
  await expect(openCard.locator('.action-row a', { hasText: 'ดูรายละเอียด' })).toBeVisible();
  await expect(openCard.locator('.action-row a', { hasText: 'แชทกับ Admin' })).toBeVisible();
  const doneCard = cards.filter({ has: page.locator(`a[href*="id=${done}"]`) }).first();
  await expect(doneCard.locator('.action-row a', { hasText: 'แชทกับ Admin' })).toHaveCount(0);
  // แท็บอื่นยังเป็นการ์ดเต็ม
  await page.locator('.track-tab[data-group="active"]').click();
  await expect(page.locator('#requestList .request-card.compact')).toHaveCount(0);
  await expect(page.locator('#requestList .request-card-title').first()).toBeVisible();
});
