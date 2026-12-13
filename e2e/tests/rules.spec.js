// Firestore Security Rules (firestore.rules ตัวจริงที่ emulator โหลด) — ยิง REST ในนามผู้ใช้แต่ละบทบาท
// ไม่เปิดเบราว์เซอร์ เพื่อทดสอบสิ่งที่ "คนยิง API เองโดยไม่ผ่านหน้าเว็บ" ทำได้/ไม่ได้
const { test, expect } = require('../lib/fixtures');
const { createRequest, matchedTo, PASSWORD, salengEmail } = require('../lib/seed');
const emu = require('../lib/emulator');

// ใบเสร็จ (รูปถ่ายใบเสร็จ) ที่ถูกต้อง + batch ปิดงาน (เหมือนที่หน้าซาเล้งส่ง)
function receiptData(requestId, user, saleng, extra = {}) {
  return {
    request_id: requestId, user_id: user.uid, saleng_id: saleng.uid, saleng_name: saleng.name,
    receipt_image: 'data:image/jpeg;base64,/9j/AA==', submitted_at: new Date(),
    ...extra,
  };
}
function closeWithReceipt(requestId, user, saleng, extra) {
  return [
    { path: `receipts/${requestId}`, data: receiptData(requestId, user, saleng, extra), create: true },
    { path: `pickup_requests/${requestId}`, data: { status: 'completed', completed_at: new Date() } },
  ];
}
const { asUser } = emu;

const ALLOWED = 200;
const expectDenied = (res) => expect(res.status, JSON.stringify(res.json)).toBe(403);
const expectAllowed = (res) => expect(res.status, JSON.stringify(res.json)).toBe(ALLOWED);

test.describe('ไม่ login', () => {
  test('อ่านคำขอ / บัญชี / แบนเนอร์ไม่ได้', async ({ seed }) => {
    const id = await createRequest(seed.users.A);
    await emu.setDoc('ad_banners/b1', { title: 'x', status: 'active', image_data: 'data:image/jpeg;base64,AA' });
    expectDenied(await asUser.get(null, `pickup_requests/${id}`));
    expectDenied(await asUser.get(null, `user_accounts/${seed.users.A.uid}`));
    expectDenied(await asUser.get(null, 'ad_banners/b1'));
    expectDenied(await asUser.create(null, 'pickup_requests/x', { user_id: 'x', status: 'pending_admin_review' }));
  });
});

test.describe('ลูกค้า — แยกข้อมูลระหว่างบัญชี', () => {
  test('อ่านคำขอของตัวเองได้ แต่อ่านของคนอื่นไม่ได้', async ({ seed }) => {
    const { A, B } = seed.users;
    const id = await createRequest(A);
    expectAllowed(await asUser.get(A.idToken, `pickup_requests/${id}`));
    expectDenied(await asUser.get(B.idToken, `pickup_requests/${id}`));
    expectDenied(await asUser.queryEq(B.idToken, 'pickup_requests', 'user_id', A.uid));
  });

  test('แต้มสะสม: สมัครใหม่ได้แค่ 0 และแก้แต้มตัวเองไม่ได้', async ({ seed }) => {
    const { A } = seed.users;
    const fresh = await emu.signUp('0950000001@callsaleng.app', PASSWORD);
    const profile = { full_name: 'ใหม่ ทดสอบ', phone_number: '0950000001', status: 'active' };
    expectDenied(await asUser.create(fresh.idToken, `user_accounts/${fresh.uid}`, { ...profile, points: 500 }));
    expectAllowed(await asUser.create(fresh.idToken, `user_accounts/${fresh.uid}`, { ...profile, points: 0 }));
    expectDenied(await asUser.update(fresh.idToken, `user_accounts/${fresh.uid}`, { points: 99 }));
    expectAllowed(await asUser.update(fresh.idToken, `user_accounts/${fresh.uid}`, { full_name: 'แก้ชื่อได้' }));
    // บัญชีเดิม (ไม่มี points) เพิ่มแต้มให้ตัวเองไม่ได้ แต่แก้โปรไฟล์ได้
    expectDenied(await asUser.update(A.idToken, `user_accounts/${A.uid}`, { points: 1000 }));
    expectAllowed(await asUser.update(A.idToken, `user_accounts/${A.uid}`, { full_name: A.name }));
  });

  test('อ่านโปรไฟล์ / ที่อยู่ / admin_accounts ของคนอื่นไม่ได้', async ({ seed }) => {
    const { A, B } = seed.users;
    expectAllowed(await asUser.get(A.idToken, `user_accounts/${A.uid}`));
    expectDenied(await asUser.get(B.idToken, `user_accounts/${A.uid}`));
    expectDenied(await asUser.get(B.idToken, `user_addresses/${A.uid}`));
    expectDenied(await asUser.get(A.idToken, `admin_accounts/${seed.admin.uid}`));
    expectAllowed(await asUser.get(seed.admin.idToken, `admin_accounts/${seed.admin.uid}`));
  });

  test('ตั้งตัวเองเป็น admin ไม่ได้', async ({ seed }) => {
    const { A } = seed.users;
    expectDenied(await asUser.create(A.idToken, `admin_accounts/${A.uid}`, { login_identifier: 'hacker', full_name: 'x' }));
  });

  test('รูปขยะ / แชท ของคำขอคนอื่นอ่านไม่ได้', async ({ seed }) => {
    const { A, B } = seed.users;
    const id = await createRequest(A);
    await emu.setDoc('request_photos/p1', { request_id: id, user_id: A.uid, image_data: 'data:image/jpeg;base64,AA', display_order: 0 });
    await emu.setDoc('chat_messages/c1', { request_id: id, sender_role: 'user', sender_id: A.uid, message_text: 'hi' });
    expectAllowed(await asUser.get(A.idToken, 'request_photos/p1'));
    expectDenied(await asUser.get(B.idToken, 'request_photos/p1'));
    expectAllowed(await asUser.get(A.idToken, 'chat_messages/c1'));
    expectDenied(await asUser.get(B.idToken, 'chat_messages/c1'));
  });

  test('รูปขยะ: ซาเล้งที่ได้รับมอบหมายอ่านได้ (ทั้ง get และ query) ซาเล้งคนอื่นอ่านไม่ได้', async ({ seed }) => {
    const { A } = seed.users;
    const { S1, S2 } = seed.salengs;
    const id = await createRequest(A, { status: 'confirmed', ...matchedTo(S1, { channel: 'admin_assign' }) });
    await emu.setDoc('request_photos/sp1', { request_id: id, user_id: A.uid, image_data: 'data:image/jpeg;base64,AA', display_order: 0 });
    expectAllowed(await asUser.get(S1.idToken, 'request_photos/sp1'));
    expectAllowed(await asUser.queryEq(S1.idToken, 'request_photos', 'request_id', id));
    expectDenied(await asUser.get(S2.idToken, 'request_photos/sp1'));
    expectDenied(await asUser.queryEq(S2.idToken, 'request_photos', 'request_id', id));
  });

  test('ส่งแชทปลอมเป็น admin ไม่ได้', async ({ seed }) => {
    const { A } = seed.users;
    const id = await createRequest(A);
    expectDenied(await asUser.create(A.idToken, 'chat_messages/fake', { request_id: id, sender_role: 'admin', sender_id: A.uid, message_text: 'x' }));
    expectDenied(await asUser.create(A.idToken, 'chat_messages/fake2', { request_id: id, sender_role: 'user', sender_id: seed.users.B.uid, message_text: 'x' }));
    expectAllowed(await asUser.create(A.idToken, 'chat_messages/ok', { request_id: id, sender_role: 'user', sender_id: A.uid, message_text: 'x' }));
  });

  test('งานเสร็จสิ้นแล้วส่งแชทไม่ได้ทุกฝ่าย (ลูกค้า / ซาเล้ง / Admin) — งานที่ยังไม่เสร็จส่งได้', async ({ seed }) => {
    const { matchedTo } = require('../lib/seed');
    const { A } = seed.users;
    const { S1 } = seed.salengs;
    const admin = seed.admin;
    const done = await createRequest(A, { status: 'completed', ...matchedTo(S1, { channel: 'admin_assign' }) });
    const live = await createRequest(A, { status: 'confirmed', ...matchedTo(S1, { channel: 'admin_assign' }) });
    const userMsg = (id) => ({ request_id: id, sender_role: 'user', sender_id: A.uid, message_text: 'x' });
    const adminMsg = (id) => ({ request_id: id, sender_role: 'admin', sender_id: admin.uid, message_text: 'x' });
    const salengMsg = (id) => ({ request_id: id, saleng_id: S1.uid, sender_role: 'saleng', sender_id: S1.uid, message_text: 'x' });
    const adminToSaleng = (id) => ({ request_id: id, saleng_id: S1.uid, sender_role: 'admin', sender_id: admin.uid, message_text: 'x' });

    expectDenied(await asUser.create(A.idToken, 'chat_messages/d1', userMsg(done)));
    expectDenied(await asUser.create(admin.idToken, 'chat_messages/d2', adminMsg(done)));
    expectDenied(await asUser.create(S1.idToken, 'saleng_chat_messages/d3', salengMsg(done)));
    expectDenied(await asUser.create(admin.idToken, 'saleng_chat_messages/d4', adminToSaleng(done)));

    expectAllowed(await asUser.create(A.idToken, 'chat_messages/l1', userMsg(live)));
    expectAllowed(await asUser.create(admin.idToken, 'chat_messages/l2', adminMsg(live)));
    expectAllowed(await asUser.create(S1.idToken, 'saleng_chat_messages/l3', salengMsg(live)));
    expectAllowed(await asUser.create(admin.idToken, 'saleng_chat_messages/l4', adminToSaleng(live)));
  });
});

test.describe('ลูกค้า — สร้าง/แก้/ลบคำขอ', () => {
  const base = (uid) => ({ user_id: uid, status: 'pending_admin_review', sub_district: 'เวียง', waste_types: ['กระดาษ'], created_at: new Date() });

  // สร้างคำขอพร้อมเพิ่มตัวนับของวันใน commit เดียว (เหมือน createPickupRequest ใน request-code.js)
  const DAY = '010126';
  const withCode = (uid, seq, extra = {}) => ({
    ...base(uid), request_date_key: DAY, request_seq: seq, request_code: `SJ${DAY}${String(seq).padStart(2, '0')}`, ...extra,
  });
  const createWithCounter = (token, id, data, count, counterExists) => asUser.commit(token, [
    { path: `request_counters/${DAY}`, data: { count, last_request_id: id }, create: !counterExists },
    { path: `pickup_requests/${id}`, data, create: true },
  ]);

  test('สร้างคำขอได้เฉพาะของตัวเอง และต้องเริ่มที่ pending_admin_review', async ({ seed }) => {
    const { A, B } = seed.users;
    expectAllowed(await createWithCounter(A.idToken, 'ok', withCode(A.uid, 1), 1, false));
    expectDenied(await createWithCounter(A.idToken, 'skip', withCode(A.uid, 2, { status: 'open_for_saleng' }), 2, true));
    expectDenied(await createWithCounter(A.idToken, 'done', withCode(A.uid, 2, { status: 'completed' }), 2, true));
    expectDenied(await createWithCounter(A.idToken, 'other', withCode(B.uid, 2), 2, true));
  });

  test('รหัสคำขอ: ลำดับต้องมาจากตัวนับของวัน เพิ่มทีละ 1 และผูกกับคำขอ', async ({ seed }) => {
    const { A, B } = seed.users;
    // ไม่มีรหัส / ไม่แตะตัวนับ → ไม่ได้
    expectDenied(await asUser.create(A.idToken, 'pickup_requests/nocode', base(A.uid)));
    expectDenied(await asUser.create(A.idToken, 'pickup_requests/nocounter', withCode(A.uid, 1)));
    // ตัวนับเริ่มที่ 1 เท่านั้น
    expectDenied(await createWithCounter(A.idToken, 'start5', withCode(A.uid, 5), 5, false));
    expectAllowed(await createWithCounter(A.idToken, 'r1', withCode(A.uid, 1), 1, false));
    // คนต่อไปได้ลำดับ 2 (ลูกค้าคนละคนนับร่วมกัน)
    expectAllowed(await createWithCounter(B.idToken, 'r2', withCode(B.uid, 2), 2, true));
    // ใช้ลำดับซ้ำ / ข้ามลำดับไม่ได้
    expectDenied(await createWithCounter(A.idToken, 'dup', withCode(A.uid, 2), 2, true));
    expectDenied(await createWithCounter(A.idToken, 'jump', withCode(A.uid, 4), 4, true));
    // รหัสต้องตรงกับวัน + ลำดับ และตัวย่อเป็น A–Z 2 ตัว
    expectDenied(await createWithCounter(A.idToken, 'badseq', withCode(A.uid, 3, { request_code: `SJ${DAY}07` }), 3, true));
    expectDenied(await createWithCounter(A.idToken, 'baddate', withCode(A.uid, 3, { request_code: 'SJ31122503' }), 3, true));
    expectDenied(await createWithCounter(A.idToken, 'lower', withCode(A.uid, 3, { request_code: `sj${DAY}03` }), 3, true));
    // เพิ่มตัวนับลอยๆ (ชี้ไปคำขอเดิม) ไม่ได้
    expectDenied(await asUser.update(A.idToken, `request_counters/${DAY}`, { count: 3, last_request_id: 'r1' }));
    expectDenied(await asUser.delete(A.idToken, `request_counters/${DAY}`));
    expect(await emu.getDoc(`request_counters/${DAY}`)).toMatchObject({ count: 2, last_request_id: 'r2' });
    // ลำดับถัดไปยังได้ 3
    expectAllowed(await createWithCounter(A.idToken, 'r3', withCode(A.uid, 3), 3, true));
    // แก้รหัสของคำขอตัวเองภายหลังไม่ได้ (แม้ยังรอตรวจสอบ)
    expectDenied(await asUser.update(A.idToken, 'pickup_requests/r1', { request_code: `SJ${DAY}99` }));
    expectDenied(await asUser.update(A.idToken, 'pickup_requests/r1', { request_seq: 9 }));
    expectAllowed(await asUser.update(A.idToken, 'pickup_requests/r1', { notes: 'แก้ได้' }));
    // ไม่ login อ่านตัวนับไม่ได้
    expectDenied(await asUser.get(null, `request_counters/${DAY}`));
  });

  test('แก้ไขได้ตอนรอตรวจสอบ แต่เปลี่ยนสถานะเอง/ย้ายเจ้าของไม่ได้', async ({ seed }) => {
    const { A, B } = seed.users;
    const id = await createRequest(A);
    expectAllowed(await asUser.update(A.idToken, `pickup_requests/${id}`, { notes: 'แก้ได้' }));
    expectDenied(await asUser.update(A.idToken, `pickup_requests/${id}`, { status: 'open_for_saleng' }));
    expectDenied(await asUser.update(A.idToken, `pickup_requests/${id}`, { user_id: B.uid }));
    expectDenied(await asUser.update(B.idToken, `pickup_requests/${id}`, { notes: 'แก้ของคนอื่น' }));
  });

  test('หลัง Admin ยืนยันแล้ว แก้ไข/ลบเองไม่ได้', async ({ seed }) => {
    const { A } = seed.users;
    const id = await createRequest(A, { status: 'open_for_saleng' });
    expectDenied(await asUser.update(A.idToken, `pickup_requests/${id}`, { notes: 'แก้หลังยืนยัน' }));
    expectDenied(await asUser.delete(A.idToken, `pickup_requests/${id}`));
    expectDenied(await asUser.update(A.idToken, `pickup_requests/${id}`, { status: 'cancelled' }));
  });

  test('ลบคำขอที่รอตรวจสอบของตัวเองได้ แต่ลบของคนอื่นไม่ได้', async ({ seed }) => {
    const { A, B } = seed.users;
    const id = await createRequest(A);
    expectDenied(await asUser.delete(B.idToken, `pickup_requests/${id}`));
    expectAllowed(await asUser.delete(A.idToken, `pickup_requests/${id}`));
  });

  test('แบนเนอร์: เห็นเฉพาะ active และแก้ไขไม่ได้', async ({ seed }) => {
    const { A } = seed.users;
    const banner = { title: 'x', image_data: 'data:image/jpeg;base64,AA' };
    await emu.setDoc('ad_banners/live', { ...banner, status: 'active' });
    await emu.setDoc('ad_banners/draft', { ...banner, status: 'draft' });
    expectAllowed(await asUser.get(A.idToken, 'ad_banners/live'));
    expectDenied(await asUser.get(A.idToken, 'ad_banners/draft'));
    expectDenied(await asUser.update(A.idToken, 'ad_banners/live', { title: 'hacked' }));
  });
});

test.describe('ซาเล้ง', () => {
  const selfPick = (s) => ({
    status: 'pending_match_confirm',
    assigned_saleng_id: s.uid,
    assigned_saleng_name: s.name,
    assigned_saleng_phone: s.phone,
    assigned_saleng_plate: s.plate,
    match_channel: 'self_pick',
    saleng_accepted: true,
  });

  test('ซาเล้งที่ยังไม่อนุมัติ / ถูกระงับ อ่านและรับงานไม่ได้', async ({ seed }) => {
    const id = await createRequest(seed.users.A, { status: 'open_for_saleng' });
    for (const key of ['PENDING', 'SUSPENDED']) {
      const s = seed.salengs[key];
      expectDenied(await asUser.get(s.idToken, `pickup_requests/${id}`));
      expectDenied(await asUser.update(s.idToken, `pickup_requests/${id}`, selfPick(s)));
    }
  });

  test('ซาเล้งอนุมัติแล้ว อ่านได้เฉพาะงานเปิดและงานของตัวเอง', async ({ seed }) => {
    const { S1, S2 } = seed.salengs;
    const open = await createRequest(seed.users.A, { status: 'open_for_saleng' });
    const pending = await createRequest(seed.users.A);
    const othersJob = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(S2) });
    const mine = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(S1) });
    expectAllowed(await asUser.get(S1.idToken, `pickup_requests/${open}`));
    expectAllowed(await asUser.get(S1.idToken, `pickup_requests/${mine}`));
    expectDenied(await asUser.get(S1.idToken, `pickup_requests/${pending}`));
    expectDenied(await asUser.get(S1.idToken, `pickup_requests/${othersJob}`));
    expectDenied(await asUser.get(S1.idToken, `user_accounts/${seed.users.A.uid}`));
  });

  test('กดรับงานเองได้ แต่ต้องผูกกับตัวเองและแก้เฉพาะ field การจับคู่', async ({ seed }) => {
    const { S1, S2 } = seed.salengs;
    const id = await createRequest(seed.users.A, { status: 'open_for_saleng' });
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${id}`, selfPick(S2)));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${id}`, { ...selfPick(S1), match_channel: 'admin_assign' }));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${id}`, { ...selfPick(S1), contact_phone: '0000000000' }));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${id}`, { ...selfPick(S1), status: 'confirmed' }));
    expectAllowed(await asUser.update(S1.idToken, `pickup_requests/${id}`, selfPick(S1)));
  });

  test('ปิดงาน/ยกเลิกงานของซาเล้งคนอื่นไม่ได้ และปิดงานที่ Admin ยังไม่ยืนยันไม่ได้', async ({ seed }) => {
    const { S1, S2 } = seed.salengs;
    const othersJob = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(S2) });
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${othersJob}`, { status: 'completed' }));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${othersJob}`, { status: 'open_for_saleng', assigned_saleng_id: null }));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${othersJob}`, { status: 'pending_admin_review', assigned_saleng_id: null }));

    const notConfirmed = await createRequest(seed.users.A, { status: 'pending_match_confirm', ...matchedTo(S1) });
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${notConfirmed}`, { status: 'completed' }));

    // ปิดงานต้องส่งใบเสร็จใน batch เดียวกัน — ปิดเฉยๆ ไม่ได้
    const confirmed = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(S1) });
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${confirmed}`, { status: 'completed', completed_at: new Date() }));
    expectAllowed(await asUser.commit(S1.idToken, closeWithReceipt(confirmed, seed.users.A, S1)));
  });

  test('รับทราบ / กำลังไปรับ / แจ้งปัญหาหน้างาน: เฉพาะงานที่ยืนยันแล้วของตัวเอง และแก้ได้เฉพาะ field ความคืบหน้า', async ({ seed }) => {
    const { S1, S2 } = seed.salengs;
    const mine = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(S1) });
    const othersJob = await createRequest(seed.users.A, { status: 'confirmed', ...matchedTo(S2) });
    const notConfirmed = await createRequest(seed.users.A, { status: 'pending_match_confirm', ...matchedTo(S1) });
    expectAllowed(await asUser.update(S1.idToken, `pickup_requests/${mine}`, { saleng_acknowledged_at: new Date() }));
    expectAllowed(await asUser.update(S1.idToken, `pickup_requests/${mine}`, { on_the_way_at: new Date() }));
    expectAllowed(await asUser.update(S1.idToken, `pickup_requests/${mine}`, { site_issue_reason: 'ลูกค้าไม่อยู่', site_issue_at: new Date() }));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${othersJob}`, { saleng_acknowledged_at: new Date() }));
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${notConfirmed}`, { on_the_way_at: new Date() }));
    // ปนกับ field อื่น (เช่น แก้วันนัด) ไม่ได้
    expectDenied(await asUser.update(S1.idToken, `pickup_requests/${mine}`, { on_the_way_at: new Date(), requested_date: '2030-01-01' }));
    // ลูกค้าแก้ field ความคืบหน้าเองไม่ได้
    expectDenied(await asUser.update(seed.users.A.idToken, `pickup_requests/${mine}`, { on_the_way_at: new Date() }));
  });

  test('ใบเสร็จ: ส่งได้เฉพาะงานของตัวเองพร้อมปิดงาน, แก้ไม่ได้, ลูกค้าอ่านได้เฉพาะของตัวเอง', async ({ seed }) => {
    const { S1, S2 } = seed.salengs;
    const { A, B } = seed.users;
    // งานของ S2 → S1 ส่งใบเสร็จแทนไม่ได้
    const othersJob = await createRequest(A, { status: 'confirmed', ...matchedTo(S2) });
    expectDenied(await asUser.commit(S1.idToken, closeWithReceipt(othersJob, A, S1)));
    // ใบเสร็จเดี่ยวๆ โดยไม่ปิดงานไม่ได้
    const job = await createRequest(A, { status: 'confirmed', ...matchedTo(S1) });
    expectDenied(await asUser.create(S1.idToken, `receipts/${job}`, receiptData(job, A, S1)));
    // ไม่แนบรูปใบเสร็จไม่ได้
    expectDenied(await asUser.commit(S1.idToken, closeWithReceipt(job, A, S1, { receipt_image: null })));
    // ลูกค้าสร้างใบเสร็จเองไม่ได้
    expectDenied(await asUser.create(A.idToken, `receipts/${job}`, receiptData(job, A, S1)));

    expectAllowed(await asUser.commit(S1.idToken, closeWithReceipt(job, A, S1)));
    expectDenied(await asUser.update(S1.idToken, `receipts/${job}`, { receipt_image: 'data:image/jpeg;base64,AA' }));
    expectAllowed(await asUser.get(A.idToken, `receipts/${job}`));
    expectAllowed(await asUser.get(S1.idToken, `receipts/${job}`));
    expectDenied(await asUser.get(B.idToken, `receipts/${job}`));
    expectDenied(await asUser.get(S2.idToken, `receipts/${job}`));
  });

  test('ใบเสร็จ: ต้องเป็นรูป JPEG และไม่มี field อื่น (ใบเสร็จแบบกรอกรายการสร้างใหม่ไม่ได้แล้ว)', async ({ seed }) => {
    const { S1 } = seed.salengs;
    const { A } = seed.users;
    const job = await createRequest(A, { status: 'confirmed', ...matchedTo(S1) });
    const close = (extra) => asUser.commit(S1.idToken, closeWithReceipt(job, A, S1, extra));

    expectDenied(await close({ receipt_image: '' }));
    expectDenied(await close({ receipt_image: 'data:image/png;base64,AA' })); // ไม่ใช่ JPEG
    expectDenied(await close({ receipt_image: 'https://example.com/r.jpg' }));
    expectDenied(await close({ is_paid: true })); // field แปลกปลอม
    expectDenied(await close({ items: [{ waste_type: 'กระดาษ', weight_kg: 12, line_amount: 36 }] })); // แบบรายการเดิม
    expectAllowed(await close({}));
  });

  test('ประเภทขยะ/ราคากลาง: ใครก็อ่านได้ (แม้ยังไม่ login) แต่แก้ได้เฉพาะ admin', async ({ seed }) => {
    await emu.setDoc('waste_types/paper', { name: 'กระดาษ', is_active: true, price_per_kg: 3 });
    expectAllowed(await asUser.get(null, 'waste_types/paper'));
    expectDenied(await asUser.update(seed.users.A.idToken, 'waste_types/paper', { price_per_kg: 100 }));
    expectDenied(await asUser.update(seed.salengs.S1.idToken, 'waste_types/paper', { price_per_kg: 100 }));
    expectDenied(await asUser.create(seed.users.A.idToken, 'waste_types/new', { name: 'ทอง', is_active: true }));
    expectAllowed(await asUser.update(seed.admin.idToken, 'waste_types/paper', { price_per_kg: 4 }));
  });

  test('ค่าเรียกเก็บขยะ (app_settings/fee_tiers): ใครก็อ่านได้ แก้ได้เฉพาะ admin และต้องเป็นตัวเลขที่สมเหตุผล', async ({ seed }) => {
    const ok = { low_kg: 8, high_kg: 25, fee_low: 25, fee_mid: 12, fee_high: 0, updated_by: seed.admin.uid };
    expectDenied(await asUser.create(seed.users.A.idToken, 'app_settings/fee_tiers', { ...ok, updated_by: seed.users.A.uid }));
    expectDenied(await asUser.create(seed.salengs.S1.idToken, 'app_settings/fee_tiers', { ...ok, updated_by: seed.salengs.S1.uid }));
    expectDenied(await asUser.create(seed.admin.idToken, 'app_settings/fee_tiers', { ...ok, high_kg: 5 })); // ขั้นสุดท้ายต้องมากกว่าขั้นแรก
    expectDenied(await asUser.create(seed.admin.idToken, 'app_settings/fee_tiers', { ...ok, fee_low: -1 }));
    expectDenied(await asUser.create(seed.admin.idToken, 'app_settings/fee_tiers', { ...ok, fee_mid: '12' }));
    expectDenied(await asUser.create(seed.admin.idToken, 'app_settings/fee_tiers', { ...ok, extra: 1 }));
    expectAllowed(await asUser.create(seed.admin.idToken, 'app_settings/fee_tiers', ok));
    expectAllowed(await asUser.get(null, 'app_settings/fee_tiers'));
    expectDenied(await asUser.get(null, 'app_settings/other'));
  });

  test('อนุมัติตัวเอง / สมัครแบบอนุมัติแล้ว ไม่ได้', async ({ seed }) => {
    const p = seed.salengs.PENDING;
    expectDenied(await asUser.update(p.idToken, `saleng_accounts/${p.uid}`, { approval_status: 'approved' }));
    expectDenied(await asUser.create(p.idToken, `active_salengs/${p.uid}`, { since: new Date() }));

    const fresh = await emu.signUp(salengEmail('0899990000'), PASSWORD);
    const account = { full_name: 'x', phone_number: '0899990000', service_sub_districts: ['เวียง'], account_status: 'active' };
    expectDenied(await asUser.create(fresh.idToken, `saleng_accounts/${fresh.uid}`, { ...account, approval_status: 'approved' }));
    expectDenied(await asUser.create(fresh.idToken, `saleng_accounts/${seed.users.A.uid}`, { ...account, approval_status: 'pending' }));
    expectAllowed(await asUser.create(fresh.idToken, `saleng_accounts/${fresh.uid}`, { ...account, approval_status: 'pending' }));
  });

  test('เอกสารสมัคร (รูปบัตรประชาชน) อ่านได้เฉพาะเจ้าของและ admin', async ({ seed }) => {
    const { S1, S2 } = seed.salengs;
    await emu.setDoc('saleng_documents/d1', { saleng_id: S1.uid, doc_type: 'id_card_photo', image_data: 'data:image/jpeg;base64,AA' });
    expectAllowed(await asUser.get(S1.idToken, 'saleng_documents/d1'));
    expectAllowed(await asUser.get(seed.admin.idToken, 'saleng_documents/d1'));
    expectDenied(await asUser.get(S2.idToken, 'saleng_documents/d1'));
    expectDenied(await asUser.get(seed.users.A.idToken, 'saleng_documents/d1'));
  });
});

test('Admin เปลี่ยนสถานะคำขอได้', async ({ seed }) => {
  const id = await createRequest(seed.users.A);
  expectAllowed(await asUser.update(seed.admin.idToken, `pickup_requests/${id}`, { status: 'open_for_saleng' }));
});
