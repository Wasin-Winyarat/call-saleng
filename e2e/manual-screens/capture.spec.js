// ถ่ายภาพหน้าจอประกอบคู่มือการใช้งาน 3 ฉบับ (ลูกค้า / Admin / ซาเล้ง) จาก Firebase Emulator
// seed ข้อมูลตัวอย่างชุดเดียว แล้วไล่เปิดทีละหน้า — บันทึกเป็น PNG ที่ docs/06-user-manual/images/
// ไม่กดปุ่มที่เปลี่ยนข้อมูล (ส่งฟอร์ม/ยืนยัน) ยกเว้นที่จำเป็น เพื่อให้ภาพทุกภาพมาจากข้อมูลชุดเดียวกัน
const path = require('path');
const fs = require('fs');
const { test } = require('@playwright/test');
const { loginUser, loginAdmin, loginSaleng, openAdminCard } = require('../lib/fixtures');
const { seedBase, createRequest, matchedTo, futureDate, PASSWORD } = require('../lib/seed');
const emu = require('../lib/emulator');

// รูปใบเสร็จตัวอย่าง (ภาพวาดจำลอง ไม่ใช่ใบเสร็จจริง) — ใช้ทั้งใบเสร็จที่ seed และตอนถ่ายหน้าปิดงาน
const RECEIPT_SAMPLE = path.join(__dirname, 'receipt-sample.jpg');

const OUT = path.resolve(__dirname, '../../docs/06-user-manual/images');
const BASE_URL = 'http://127.0.0.1:5050';
const HOUR = 60 * 60 * 1000;

const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const DESKTOP = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 };

// ซ่อนกล่อง test-only และ toast ให้ภาพสะอาด
const CLEAN_CSS = '#testCreds{display:none!important} .toast{visibility:hidden!important}';

async function newPage(browser, device) {
  const context = await browser.newContext({ ...device, baseURL: BASE_URL, locale: 'th-TH', timezoneId: 'Asia/Bangkok' });
  const page = await context.newPage();
  page.on('dialog', (d) => d.accept());
  return page;
}

async function settle(page) {
  await page.addStyleTag({ content: CLEAN_CSS });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

// fullPage: ขยาย viewport ให้สูงเท่าเนื้อหา (แทน fullPage ของ Playwright ที่ทำให้แถบเมนูด้านล่างแบบ fixed ไปค้างกลางภาพ)
async function shot(page, name, { fullPage = false } = {}) {
  await settle(page);
  const original = page.viewportSize();
  if (fullPage) {
    const height = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
    await page.setViewportSize({ width: original.width, height: Math.max(height, original.height) });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  if (fullPage) await page.setViewportSize(original);
}

// ถ่ายเฉพาะบริเวณรอบ element (เผื่อขอบ pad px) — ใช้กับหน้าจอคอมที่ส่วนสำคัญอยู่ตรงกลาง (ฟอร์ม login, modal)
// เพื่อไม่ให้ภาพในคู่มือมีพื้นที่ว่างเยอะ แต่ยังเห็นพื้นหลังรอบๆ ว่าอยู่หน้าไหน
async function shotAround(locator, name, pad = 48) {
  const page = locator.page();
  await settle(page);
  const box = await locator.boundingBox();
  const vp = page.viewportSize();
  const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
  const clip = { x, y, width: Math.min(vp.width, box.x + box.width + pad) - x, height: Math.min(vp.height, box.y + box.height + pad) - y };
  await page.screenshot({ path: path.join(OUT, `${name}.png`), clip });
}

async function shotEl(locator, name) {
  await settle(locator.page());
  await locator.page().addStyleTag({ content: '.bottom-nav{display:none!important}' }); // แถบเมนู fixed จะบังส่วนล่างของ element
  await locator.scrollIntoViewIfNeeded();
  await locator.screenshot({ path: path.join(OUT, `${name}.png`) });
}

// สร้างรูป JPEG ตัวอย่างจาก HTML (รูปขยะ / banner / เอกสารซาเล้ง) — เป็น data URL ตามรูปแบบที่ webapp เก็บ
async function makeJpeg(browser, html, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<body style="margin:0;font-family:'Noto Sans Thai','Leelawadee UI',sans-serif">${html}</body>`);
  const buf = await page.screenshot({ type: 'jpeg', quality: 80 });
  await page.close();
  return buf;
}
const dataUrl = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;
const tile = (bg, emoji, label) => `<div style="width:100vw;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:${bg};color:#fff">
  <div style="font-size:120px;line-height:1">${emoji}</div><div style="font-size:28px;font-weight:700;margin-top:12px">${label}</div></div>`;

async function mergeDoc(docPath, data) {
  await emu.setDoc(docPath, { ...(await emu.getDoc(docPath)), ...data });
}

// ---------- ข้อมูลตัวอย่าง ----------
async function seedDemo(browser) {
  const ctx = await seedBase();
  const { A, B } = ctx.users;
  const { S1, S2, PENDING, SUSPENDED } = ctx.salengs;
  const admin = ctx.admin;
  const now = Date.now();

  const img = {
    paper: await makeJpeg(browser, tile('linear-gradient(135deg,#8d6e63,#5d4037)', '📦', 'กล่องกระดาษ'), 600, 600),
    plastic: await makeJpeg(browser, tile('linear-gradient(135deg,#29b6f6,#0277bd)', '🧴', 'ขวดพลาสติก'), 600, 600),
    banner: await makeJpeg(browser, `<div style="width:100vw;height:100vh;display:flex;align-items:center;gap:40px;padding:0 70px;box-sizing:border-box;background:linear-gradient(120deg,#2e7d32,#66bb6a);color:#fff">
      <div style="font-size:200px">♻️</div><div><div style="font-size:64px;font-weight:800">รับซื้อขวด PET</div><div style="font-size:40px;margin-top:10px">ราคาพิเศษ เดือนนี้เท่านั้น!</div></div></div>`, 1200, 600),
    car: await makeJpeg(browser, tile('linear-gradient(135deg,#ffa726,#ef6c00)', '🛺', 'ทะเบียน 3จฉ 9999'), 800, 600),
    idCard: await makeJpeg(browser, `<div style="width:100vw;height:100vh;background:#e3f2fd;display:flex;align-items:center;justify-content:center">
      <div style="width:86%;height:78%;background:#fff;border-radius:24px;border:4px dashed #90caf9;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#1565c0">
      <div style="font-size:110px">🪪</div><div style="font-size:34px;font-weight:700">บัตรจำลอง — ไม่ใช่บัตรจริง</div></div></div>`, 800, 500),
  };

  // banner หน้าหลักลูกค้า
  await emu.setDoc('ad_banners/demo_banner_1', {
    title: 'รับซื้อขวด PET ราคาพิเศษ เดือนนี้เท่านั้น', image_data: dataUrl(img.banner), link_url: '../prices/index.html',
    start_date: '', end_date: '', status: 'active', placement_area: 'user_home', display_order: 1, created_at: new Date(),
  });
  await emu.setDoc('ad_banners/demo_banner_2', {
    title: 'ชวนเพื่อนแยกขยะ รับแต้มสะสม', image_data: dataUrl(img.banner), link_url: '',
    start_date: '', end_date: '', status: 'draft', placement_area: 'user_home', display_order: 2, created_at: new Date(),
  });

  // ประเภทขยะ + ราคากลาง (Admin ตั้งที่ admin/prices/)
  const WASTE = [['กระดาษ', 3], ['พลาสติก', 8.5], ['เหล็ก', 4.2], ['อลูมิเนียม', 45], ['ขวดแก้ว', 1.5], ['ทองแดง', 250]];
  for (const [i, [name, price]] of WASTE.entries()) {
    await emu.setDoc(`waste_types/demo_wt_${i}`, {
      name, price_per_kg: price, is_active: name !== 'ทองแดง', display_order: i, created_at: new Date(), updated_at: new Date(now - i * HOUR),
    });
  }
  // ของที่ไม่ได้ซื้อเป็นกิโล → ราคาเป็นข้อความ
  await emu.setDoc('waste_types/demo_wt_text', {
    name: 'เครื่องใช้ไฟฟ้าเก่า', price_per_kg: null, price_text: 'ตามสภาพ 50–300 บาท/ชิ้น', is_active: true, display_order: WASTE.length, created_at: new Date(), updated_at: new Date(now - 8 * HOUR),
  });

  // ---- คำขอของลูกค้า A (สมหญิง) ----
  const r1 = await createRequest(A, {
    id: 'demo_r1_pending', waste_types: ['กระดาษ', 'พลาสติก'], estimated_quantity_description: 'มาก (>15 กก.)',
    notes: 'ช่วยโทรก่อนถึง 10 นาที', requested_date: futureDate(3), time_slot: '08:00-13:00', created_at: new Date(now - 10 * 60 * 1000),
  });
  await emu.setDoc('request_photos/demo_p1', { request_id: r1, user_id: A.uid, image_data: dataUrl(img.paper), display_order: 0 });
  await emu.setDoc('request_photos/demo_p2', { request_id: r1, user_id: A.uid, image_data: dataUrl(img.plastic), display_order: 1 });

  const r2 = await createRequest(A, {
    id: 'demo_r2_confirmed', waste_types: ['เหล็ก', 'อลูมิเนียม'], requested_date: futureDate(2), time_slot: '13:00-18:00',
    status: 'confirmed', ...matchedTo(S1), accepted_at: new Date(now - 24 * HOUR), assigned_at: new Date(now - 24 * HOUR),
    match_confirmed_at: new Date(now - 20 * HOUR), opened_at: new Date(now - 26 * HOUR), active_match_id: 'demo_m2',
    created_at: new Date(now - 30 * HOUR),
  });
  await emu.setDoc('request_matches/demo_m2', { request_id: r2, saleng_id: S1.uid, match_channel: 'self_pick', match_status: 'confirmed', created_at: new Date(now - 24 * HOUR) });

  const r3 = await createRequest(A, {
    id: 'demo_r3_completed', waste_types: ['ขวดแก้ว'], requested_date: futureDate(-3), status: 'completed',
    ...matchedTo(S1), completed_at: new Date(now - 72 * HOUR), created_at: new Date(now - 120 * HOUR),
  });
  await emu.setDoc('request_matches/demo_m3', { request_id: r3, saleng_id: S1.uid, match_channel: 'self_pick', match_status: 'completed', created_at: new Date(now - 100 * HOUR) });
  await emu.setDoc(`receipts/${r3}`, {
    request_id: r3, user_id: A.uid, saleng_id: S1.uid, saleng_name: S1.name,
    receipt_image: `data:image/jpeg;base64,${fs.readFileSync(RECEIPT_SAMPLE).toString('base64')}`,
    submitted_at: new Date(now - 72 * HOUR),
  });

  await createRequest(A, {
    id: 'demo_r4_cancelled', waste_types: ['กระดาษ'], requested_date: futureDate(-1), status: 'cancelled',
    cancel_reason: 'ขออภัยค่ะ ช่วงเวลาที่ท่านนัดหมายไม่สามารถให้บริการได้ กรุณาส่งคำขอใหม่โดยเลือกช่วงเวลาอื่นค่ะ',
    created_at: new Date(now - 96 * HOUR),
  });

  // แชทลูกค้า ↔ Admin ของคำขอ r2
  const chat = [
    ['user', A.uid, 'สวัสดีค่ะ ขยะเป็นเหล็กเส้นยาวประมาณ 2 เมตร รถเข้ามาได้ไหมคะ', 26],
    ['admin', admin.uid, 'ได้ค่ะ ซาเล้งที่รับงานใช้รถพ่วงข้าง ขนได้สบายค่ะ', 25.5],
    ['user', A.uid, 'ขอบคุณค่ะ 🙏', 25],
    ['admin', admin.uid, 'ยืนยันซาเล้งให้แล้วนะคะ เป็นลุงดำ จะเข้ารับช่วงบ่ายตามนัดค่ะ', 20],
  ];
  for (const [i, [role, uid, text, hAgo]] of chat.entries()) {
    await emu.setDoc(`chat_messages/demo_c${i}`, { request_id: r2, sender_role: role, sender_id: uid, message_text: text, sent_at: new Date(now - hAgo * HOUR) });
  }
  // แชทซาเล้ง ↔ Admin ของคำขอ r2
  const sChat = [
    ['saleng', S1.uid, 'งานเหล็กเส้นของคุณสมหญิง มีกี่ชิ้นครับ', 19],
    ['admin', admin.uid, 'ประมาณ 10 เส้นค่ะ ลูกค้าฝากไว้หน้าบ้าน ถ้าถึงแล้วโทรหาลูกค้าได้เลยค่ะ', 18.5],
  ];
  for (const [i, [role, uid, text, hAgo]] of sChat.entries()) {
    await emu.setDoc(`saleng_chat_messages/demo_s${i}`, { request_id: r2, saleng_id: S1.uid, sender_role: role, sender_id: uid, message_text: text, sent_at: new Date(now - hAgo * HOUR) });
  }

  // ---- คำขอของลูกค้า B (สมชาย) ----
  await createRequest(B, {
    id: 'demo_b1_open', waste_types: ['พลาสติก', 'กระดาษ'], estimated_quantity_description: 'กลาง (5–15 กก.)',
    requested_date: futureDate(4), time_slot: '08:00-13:00', created_at: new Date(now - 4 * HOUR),
  });
  await createRequest(B, {
    id: 'demo_b2_assigned', waste_types: ['อลูมิเนียม'], requested_date: futureDate(5), time_slot: '13:00-18:00',
    status: 'confirmed', ...matchedTo(S1, { channel: 'admin_assign' }), match_confirmed_at: new Date(now - HOUR), active_match_id: 'demo_mb2',
    created_at: new Date(now - 5 * HOUR),
  });
  await emu.setDoc('request_matches/demo_mb2', { request_id: 'demo_b2_assigned', saleng_id: S1.uid, match_channel: 'admin_assign', match_status: 'confirmed', created_at: new Date(now - HOUR) });
  await createRequest(B, {
    id: 'demo_b3_picked', waste_types: ['ขวดแก้ว'], estimated_quantity_description: 'น้อย (<5 กก.)',
    requested_date: futureDate(6), time_slot: '08:00-13:00', status: 'confirmed', ...matchedTo(S1, { channel: 'admin_assign' }), match_confirmed_at: new Date(now - HOUR / 2),
    accepted_at: new Date(now - 30 * 60 * 1000), active_match_id: 'demo_mb3', created_at: new Date(now - 6 * HOUR),
  });
  await emu.setDoc('request_matches/demo_mb3', { request_id: 'demo_b3_picked', saleng_id: S1.uid, match_channel: 'admin_assign', match_status: 'confirmed', created_at: new Date(now - HOUR / 2) });
  await createRequest(B, {
    id: 'demo_b4_nosaleng', waste_types: ['กระดาษ'], sub_district: 'ริมกก', village_no: '2', address_text: '45 ซ.2', landmark: 'ข้างวัด',
    requested_date: futureDate(4), time_slot: '13:00-18:00', created_at: new Date(now - 7 * HOUR),
  });
  await createRequest(B, {
    id: 'demo_b5_pending', waste_types: ['เหล็ก'], requested_date: futureDate(7), time_slot: '13:00-18:00', created_at: new Date(now - 20 * 60 * 1000),
  });

  // สถิติซาเล้ง S1: เคยยกเลิกหลังยืนยัน 1 ครั้ง
  await emu.setDoc('request_matches/demo_mx', { request_id: 'old', saleng_id: S1.uid, match_channel: 'self_pick', match_status: 'cancelled', cancelled_after_confirm: true, created_at: new Date(now - 200 * HOUR) });
  await emu.setDoc('request_matches/demo_my', { request_id: 'old2', saleng_id: S2.uid, match_channel: 'admin_assign', match_status: 'rejected', created_at: new Date(now - 150 * HOUR) });

  // เอกสารสมัครของซาเล้งที่รออนุมัติ + เหตุผลระงับ
  await emu.setDoc(`saleng_documents/${PENDING.uid}_vehicle_photo`, { saleng_id: PENDING.uid, doc_type: 'vehicle_photo', image_data: dataUrl(img.car), uploaded_at: new Date() });
  await emu.setDoc(`saleng_documents/${PENDING.uid}_id_card_photo`, { saleng_id: PENDING.uid, doc_type: 'id_card_photo', image_data: dataUrl(img.idCard), uploaded_at: new Date() });
  await mergeDoc(`saleng_accounts/${SUSPENDED.uid}`, { suspend_reason: 'ยกเลิกงานหลังยืนยันบ่อยครั้ง กรุณาติดต่อ Admin' });

  // รหัสคำขอแบบจริง (ตัวย่อชื่อ + ddmmyy เวลาไทย + ลำดับของวัน) — ไม่งั้นการ์ดแสดง #XXXXXX จาก doc id
  const INITIALS = { [A.uid]: 'SJ', [B.uid]: 'SR' };
  const perDay = {};
  const reqs = (await emu.listDocs('pickup_requests'))
    .map((r) => ({ ...r, t: new Date(r.created_at).getTime() }))
    .sort((a, b) => a.t - b.t);
  for (const r of reqs) {
    const th = new Date(r.t + 7 * HOUR);
    const key = `${String(th.getUTCDate()).padStart(2, '0')}${String(th.getUTCMonth() + 1).padStart(2, '0')}${String(th.getUTCFullYear()).slice(2)}`;
    perDay[key] = (perDay[key] || 0) + 1;
    await mergeDoc(`pickup_requests/${r.id}`, { request_code: `${INITIALS[r.user_id] || 'XX'}${key}${String(perDay[key]).padStart(2, '0')}`, request_date_key: key, request_seq: perDay[key] });
  }

  return { ...ctx, img };
}

test('ถ่ายภาพหน้าจอประกอบคู่มือ', async ({ browser }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const seed = await seedDemo(browser);
  const { A } = seed.users;
  const { S1, PENDING, SUSPENDED } = seed.salengs;
  const photoFiles = [
    { name: 'paper.jpg', mimeType: 'image/jpeg', buffer: seed.img.paper },
    { name: 'plastic.jpg', mimeType: 'image/jpeg', buffer: seed.img.plastic },
  ];

  // =================== ลูกค้า ===================
  {
    const page = await newPage(browser, MOBILE);
    await page.goto('/index.html');
    await shot(page, 'user-01-landing');

    await page.goto('/register/index.html');
    await page.locator('#full_name').fill('สมใจ รักษ์โลก');
    await page.locator('#phone').fill('0812345678');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm_password').fill(PASSWORD);
    await shot(page, 'user-02-register');

    await page.goto('/login/index.html');
    await page.locator('#phone').fill(A.phone);
    await page.locator('#password').fill(PASSWORD);
    await shot(page, 'user-03-login');

    await loginUser(page, A);
    await page.locator('#activeRequest .active-card').first().waitFor();
    await shot(page, 'user-04-dashboard', { fullPage: true });

    await page.goto('/profile/index.html');
    await page.locator('#addressCardList .address-card-filled').first().waitFor();
    await shot(page, 'user-05-profile', { fullPage: true });
    await page.locator('#addressCardList button', { hasText: 'เพิ่มที่อยู่ 2' }).click();
    await page.locator('.addr-sub-district').selectOption('ริมกก');
    await page.locator('.addr-address-text').fill('55/8 ซ.ร่มเย็น ถ.สนามบิน');
    await page.locator('.addr-landmark').fill('ตรงข้ามร้านกาแฟ');
    await shotEl(page.locator('#addressCardList'), 'user-06-address-form');

    await page.goto('/pickup-request/index.html');
    await page.locator('#addressCardList .address-card-filled').first().click();
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'กระดาษ' }).click();
    await page.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).click();
    await page.locator('#photoInput').setInputFiles(photoFiles);
    await page.locator('#photoGrid img').nth(1).waitFor();
    await page.locator('#requested_date').fill(futureDate(3));
    await page.locator('#timeSlotRow .radio-item', { hasText: '08:00' }).click();
    await page.locator('#notes').fill('ช่วยโทรก่อนถึง 10 นาที');
    await shot(page, 'user-07-request-form', { fullPage: true });

    await page.goto('/tracking/index.html');
    await page.locator('#requestList .request-card').first().waitFor(); // แท็บเริ่มต้น = กำลังดำเนินการ
    await shot(page, 'user-08-tracking', { fullPage: true });
    await page.locator('.track-tab[data-group="all"]').click(); // แท็บประวัติ = การ์ดย่อทุกรายการ
    await page.locator('#requestList .request-card.compact').first().waitFor();
    await shot(page, 'user-15-tracking-history');

    await page.goto('/request-detail/index.html?id=demo_r1_pending');
    await page.locator('#editBtn').waitFor();
    await shot(page, 'user-09-detail-pending', { fullPage: true });

    await page.goto('/request-detail/index.html?id=demo_r2_confirmed');
    await page.locator('#detail', { hasText: 'ทะเบียนรถ' }).waitFor();
    await shot(page, 'user-10-detail-confirmed', { fullPage: true });

    await page.goto('/request-detail/index.html?id=demo_r4_cancelled');
    await page.locator('#detail', { hasText: 'เหตุผล' }).waitFor();
    await shot(page, 'user-11-detail-cancelled');

    await page.goto('/chat/index.html?id=demo_r2_confirmed');
    await page.locator('#chatThread .chat-bubble').nth(3).waitFor();
    await shot(page, 'user-12-chat');

    await page.goto('/request-detail/index.html?id=demo_r3_completed');
    await page.locator('#detail .receipt').waitFor();
    await shotEl(page.locator('#detail .receipt'), 'user-14-receipt');

    await page.goto('/prices/index.html');
    await page.locator('#priceList .fee-tiers').waitFor();
    await shot(page, 'user-13-prices', { fullPage: true });
    await page.context().close();
  }

  // =================== Admin ===================
  {
    const page = await newPage(browser, DESKTOP);
    await page.goto('/admin/index.html');
    await page.locator('#login_identifier').fill('admin1');
    await page.locator('#password').fill(PASSWORD);
    await shotAround(page.locator('.page'), 'admin-01-login', 24);

    await loginAdmin(page, seed.admin);
    await page.locator('#adminMenu summary').click();
    await page.locator('#adminMenu .admin-menu-list').waitFor();
    await settle(page);
    await page.screenshot({ path: path.join(OUT, 'admin-20-menu.png'), clip: { x: 0, y: 0, width: 760, height: 360 } });
    await page.locator('#adminMenu summary').click();
    await page.locator('#filterRow .chip[data-status=""]').click();
    await page.locator('#requestList .request-card').nth(8).waitFor();
    await shot(page, 'admin-02-dashboard', { fullPage: true });

    let card = await openAdminCard(page, { status: 'pending_admin_review', text: 'สมหญิง' });
    await card.locator('.request-card-photos img, img').first().waitFor().catch(() => {});
    await shotEl(card, 'admin-03-pending-detail');

    await card.locator('.datetime-toggle').click();
    await shotEl(card.locator('.datetime-editor'), 'admin-05-datetime');
    await card.locator('.dt-cancel').click();

    await card.locator('[data-action="reject"]').click();
    await page.locator('#modalReasonDropdown').selectOption({ index: 6 });
    await shotAround(page.locator('#confirmModal .modal-box'), 'admin-04-reject-modal', 140);
    await page.locator('#modalCancelBtn').click();

    card = await openAdminCard(page, { status: 'pending_admin_review', text: 'พลาสติก, กระดาษ' });
    await shotEl(card, 'admin-06-assign');

    card = await openAdminCard(page, { status: 'confirmed', text: 'ขวดแก้ว' });
    await card.locator('[data-act="change"]').click();
    await card.locator('.match-change .match-reason').fill('ลุงดำแจ้งว่าวันนั้นไม่ว่าง');
    await shotEl(card.locator('.match-section'), 'admin-07-change-saleng');
    await card.locator('[data-act="change"]').click(); // ปิดกล่องเปลี่ยนซาเล้ง
    await card.locator('[data-act="release"]').click();
    await card.locator('.match-release .match-reason').fill('ซาเล้งแจ้งว่ารถเสีย');
    await shotEl(card.locator('.match-section'), 'admin-08-release');

    card = await openAdminCard(page, { status: 'confirmed', text: 'สมหญิง' });
    await card.locator('.chat-messages .chat-bubble').first().waitFor().catch(() => {});
    await shotEl(card, 'admin-09-confirmed-chat');

    await page.goto('/admin/salengs/index.html');
    let sCard = page.locator('#salengList .s-card', { hasText: PENDING.name });
    await sCard.locator('[data-act="docs"]').click();
    await sCard.locator('img').nth(1).waitFor();
    await shot(page, 'admin-10-saleng-pending', { fullPage: true });

    await page.locator('#filterRow .chip[data-filter="active"]').click();
    sCard = page.locator('#salengList .s-card', { hasText: S1.name });
    await sCard.waitFor();
    await shot(page, 'admin-11-saleng-active', { fullPage: true });
    await sCard.locator('[data-act="suspend"]').click();
    await shotEl(sCard, 'admin-12-saleng-suspend');

    await page.goto('/admin/banners/index.html');
    await page.locator('#bannerList img').first().waitFor();
    await shot(page, 'admin-13-banners', { fullPage: true });

    await page.goto('/admin/prices/index.html');
    await page.locator('.type-table').waitFor();
    await shot(page, 'admin-18-prices', { fullPage: true });
    await shotEl(page.locator('#feeForm'), 'admin-22-fee-settings');

    await page.goto('/admin/dashboard/index.html');
    card = await openAdminCard(page, { status: 'completed', text: 'ขวดแก้ว' });
    await shotEl(card.locator('.receipt'), 'admin-19-receipt');
    await card.locator('.sales-open-btn').click();
    await card.locator('.sales-rows .r-weight').first().fill('25');
    await card.locator('.sales-rows .r-amount').first().fill('38');
    await shotEl(card.locator('.sales-record'), 'admin-21-sales-record');
    await card.locator('.sales-cancel').click();

    await page.goto('/admin/reports/index.html');
    await page.locator('#loadState').waitFor({ state: 'hidden' });
    await shot(page, 'admin-15-reports-overview', { fullPage: true });
    await page.locator('#tabRow .chip', { hasText: 'ตามตำบล' }).click();
    await page.locator('#areaTable tr[data-area="รอบเวียง"]').click();
    await page.locator('#customerTable').waitFor();
    await shot(page, 'admin-16-reports-area', { fullPage: true });
    await page.locator('#tabRow .chip', { hasText: 'ค้นหารายการ' }).click();
    await page.locator('#searchInput').fill('รอบเวียง');
    await shot(page, 'admin-17-reports-search', { fullPage: true });

    await page.goto('/admin/dashboard/index.html');
    await page.locator('#adminAiSettingsBtn').click();
    await shotAround(page.locator('#aiSettingsModal .modal-box'), 'admin-14-ai-settings', 140);
    await page.context().close();
  }

  // =================== ซาเล้ง ===================
  {
    const page = await newPage(browser, MOBILE);
    await page.goto('/saleng/register/index.html');
    await page.locator('#full_name').fill('ลุงใหม่ สมัครเอง');
    await page.locator('#phone').fill('0867778888');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm_password').fill(PASSWORD);
    await page.locator('#vehicle_plate').fill('9กก 9999 เชียงราย');
    await page.locator('#areaGrid .area-item', { hasText: 'เวียง' }).first().click();
    await page.locator('#areaGrid .area-item', { hasText: 'ริมกก' }).click();
    await page.locator('#vehicle_photo').setInputFiles({ name: 'car.jpg', mimeType: 'image/jpeg', buffer: seed.img.car });
    await page.locator('#vehiclePreview img').waitFor();
    await page.locator('#id_card_photo').setInputFiles({ name: 'id.jpg', mimeType: 'image/jpeg', buffer: seed.img.idCard });
    await page.locator('#idCardPreview img').waitFor();
    await shot(page, 'saleng-01-register', { fullPage: true });

    await page.goto('/saleng/login/index.html');
    await page.locator('#phone').fill(S1.phone);
    await page.locator('#password').fill(PASSWORD);
    await shot(page, 'saleng-02-login');

    // แต่ละบัญชีใช้ browser context แยก (session ไม่ปนกัน)
    for (const [account, text, name] of [[PENDING, 'รอ Admin', 'saleng-03-gate-pending'], [SUSPENDED, 'ระงับ', 'saleng-04-gate-suspended']]) {
      const gatePage = await newPage(browser, MOBILE);
      await loginSaleng(gatePage, account);
      await gatePage.locator('#gate', { hasText: text }).waitFor();
      await shot(gatePage, name);
      await gatePage.context().close();
    }

    await loginSaleng(page, S1);
    // ปิด self-pick: ไม่มีแท็บงานใหม่ — หน้างานแสดงงานที่ Admin มอบหมายให้เลย
    // งานที่ Admin เพิ่งมอบหมาย: กด "รับทราบ" ก่อน แล้วจึงมีปุ่มกำลังไปรับ / แจ้งปัญหาหน้างาน / ปิดงาน
    // กดรับทราบงาน demo_r2 (2 ประเภท — ใช้ถ่ายใบเสร็จ) งานอื่นคงเป็น "งานใหม่" ให้เห็นทั้งสองแบบในภาพ
    const ackedJob = page.locator('#mineList .job', { hasText: 'เหล็ก, อลูมิเนียม' }).first();
    await ackedJob.locator('[data-act="ack"]').click();
    await ackedJob.locator('[data-act="complete"]').waitFor();
    await shot(page, 'saleng-06-my-jobs', { fullPage: true });

    await ackedJob.locator('[data-act="complete"]').click();
    await page.locator('#receiptPhotoInput').setInputFiles(RECEIPT_SAMPLE); // ปิดงาน = แนบรูปใบเสร็จ
    await page.locator('#receiptPhotoPreview').waitFor();
    await shotAround(page.locator('#receiptForm'), 'saleng-09-receipt', 16);
    await page.locator('#receiptCancelBtn').click();

    await page.locator('#mineList [data-act="release"]').first().click();
    await page.locator('#reasonList .reason-item').first().waitFor();
    await shot(page, 'saleng-07-cancel-modal');
    await page.locator('#reasonCancelBtn').click();

    await page.goto('/saleng/history/index.html');
    await page.locator('.history-item').first().waitFor();
    await page.locator('.history-item .history-head').first().click();
    await page.locator('.history-detail .receipt-image').first().waitFor();
    await shot(page, 'saleng-10-history', { fullPage: true });

    await page.goto('/saleng/chat/index.html?id=demo_r2_confirmed');
    await page.locator('.chat-bubble').nth(1).waitFor();
    await shot(page, 'saleng-08-chat');
    await page.context().close();
  }
});
