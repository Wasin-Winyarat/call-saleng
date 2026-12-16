// อัดวิดีโอสาธิตกรีนซาเล้ง ตาม pitch/video/steps.md (ช่วงจอจริง 0:09–0:56 ของ storyboard)
// - 1920×1080, Playwright recordVideo, หน่วงระหว่างการกระทำ (STEP_DELAY), พิมพ์ทีละตัว 60 ms
// - ภาพหน้าจอทุกขั้น → pitch/video/screenshots/
// - ตัดเฉพาะช่วงที่อยู่ใน steps.md จาก 3 บทบาท (ลูกค้า / Admin / ซาเล้ง) มาต่อกันเป็น pitch/video/demo.mp4 ด้วย ffmpeg
// - เวลาของแต่ละช่วง (รวมจุดแชท/มอบหมาย/เปลี่ยนซาเล้งของ Admin) → pitch/video/timeline.json ให้ build_video.js ใช้
//
// รัน (ค่าเริ่มต้น = Firebase Emulator + ข้อมูลตัวอย่างจาก lib/seed.js — ไม่แตะ production):
//   cd e2e; node record_demo.js
//
// รันกับเว็บจริง (ต้องมีบัญชีทดสอบ 3 บทบาทอยู่แล้ว — สคริปต์ไม่ seed ข้อมูลบนเว็บจริง):
//   $env:DEMO_BASE_URL="https://callsaleng.web.app"; $env:DEMO_USER_PHONE="..."; $env:DEMO_ADMIN_ID="...";
//   $env:DEMO_SALENG_PHONE="..."; $env:DEMO_SALENG_NAME="..."; $env:DEMO_FIRST_SALENG_NAME="..."; $env:DEMO_PASSWORD="..."; node record_demo.js
//   (DEMO_FIRST_SALENG_NAME = ซาเล้งคนแรกที่ Admin มอบหมายก่อนเปลี่ยนเป็น DEMO_SALENG_NAME)
// ffmpeg: ใช้จาก PATH หรือ env FFMPEG ถ้าไม่มี จะเก็บไฟล์ .webm ไว้และพิมพ์คำสั่งแปลงให้

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'pitch', 'video');
const SHOTS = path.join(OUT, 'screenshots');
const RAW = path.join(OUT, 'raw');
const EMULATOR_URL = 'http://127.0.0.1:5050';
const BASE = (process.env.DEMO_BASE_URL || EMULATOR_URL).replace(/\/$/, '');
const IS_EMULATOR = BASE === EMULATOR_URL;

const STEP_DELAY = 1000; // ms ระหว่างแต่ละการกระทำ (ช้าพอให้คนดูตามทัน)
const HOLD = 1200; // ms ค้างภาพตอนจบแต่ละช่วง
const TYPE_DELAY = 60; // ms ต่อตัวอักษร
const VIEW = { width: 1920, height: 1080 };
const PHONE = { width: 430, height: 932 }; // จอมือถือในกรอบ (กลางเฟรม 1920×1080)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- emulator ----------
async function isUp(url) {
  try { return (await fetch(`${url}/index.html`)).ok; } catch { return false; }
}

async function ensureEmulator() {
  if (await isUp(EMULATOR_URL)) return null;
  console.log('… เปิด Firebase Emulator');
  const proc = spawn('firebase', ['emulators:start', '--only', 'auth,firestore,hosting', '--project', 'demo-callsaleng'], {
    cwd: ROOT, shell: true, stdio: 'ignore',
  });
  for (let i = 0; i < 120; i += 1) {
    if (await isUp(EMULATOR_URL)) return proc;
    await sleep(1000);
  }
  throw new Error('เปิด emulator ไม่สำเร็จภายใน 2 นาที (ต้องมี Java JDK + firebase CLI)');
}

function stopEmulator(proc) {
  if (!proc) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
  else proc.kill('SIGINT');
}

// ---------- บัญชี + ข้อมูลตัวอย่าง ----------
async function prepareAccounts() {
  if (!IS_EMULATOR) {
    const need = ['DEMO_USER_PHONE', 'DEMO_ADMIN_ID', 'DEMO_SALENG_PHONE', 'DEMO_PASSWORD'];
    const missing = need.filter((k) => !process.env[k]);
    if (missing.length) throw new Error(`รันกับ ${BASE} ต้องตั้ง env: ${missing.join(', ')} (บัญชีทดสอบเท่านั้น)`);
    return {
      user: { phone: process.env.DEMO_USER_PHONE },
      admin: { id: process.env.DEMO_ADMIN_ID },
      saleng: { phone: process.env.DEMO_SALENG_PHONE, name: process.env.DEMO_SALENG_NAME || '' },
      firstSaleng: { name: process.env.DEMO_FIRST_SALENG_NAME || '' },
      password: process.env.DEMO_PASSWORD,
    };
  }
  // emulator: ล้างแล้ว seed บัญชีตัวอย่าง (ชื่อ/เบอร์สมมติทั้งหมด — lib/seed.js)
  const { seedBase, PASSWORD } = require('./lib/seed');
  const emu = require('./lib/emulator');
  const seed = await seedBase();
  // ซาเล้งคนแรกที่ Admin มอบหมาย (ตำบลเดียวกับลูกค้า) ก่อนเปลี่ยนเป็นลุงดำ — ข้อมูลสมมติ
  const { uid } = await emu.signUp('0855555555@callsaleng-saleng.app', PASSWORD);
  const first = { name: 'พี่หมู ใจดี', phone: '0855555555', plate: '5ญฎ 2468' };
  await emu.setDoc(`saleng_accounts/${uid}`, {
    full_name: first.name, phone_number: first.phone, vehicle_plate: first.plate, service_sub_districts: ['เวียง'],
    approval_status: 'approved', account_status: 'active', created_at: new Date(),
  });
  await emu.setDoc(`active_salengs/${uid}`, { since: new Date(), by: seed.admin.uid });
  await seedReportHistory(seed);
  return { user: seed.users.A, admin: seed.admin, saleng: seed.salengs.S1, firstSaleng: first, password: PASSWORD };
}

// ประวัติรายการย้อนหลัง ~4 สัปดาห์ (ข้อมูลสมมติ บน emulator เท่านั้น) ให้กราฟในหน้ารายงานของ Admin มีข้อมูล
// เฉพาะสถานะจบแล้ว (เสร็จสิ้น/ยกเลิก) และไม่ใช่วันนี้ — ไม่ปนกับงานในคลิป (แท็บรอมอบหมาย, งานของซาเล้ง, ตัวนับรหัสคำขอของวันนี้)
async function seedReportHistory(seed) {
  const { createRequest, matchedTo } = require('./lib/seed');
  const areas = [['เวียง', ''], ['รอบเวียง', '3'], ['รอบเวียง', '12'], ['ริมกก', '2'], ['สันทราย', '6']];
  const wastes = [['กระดาษ'], ['กระดาษ', 'พลาสติก'], ['พลาสติก'], ['เหล็ก'], ['กระดาษ', 'อลูมิเนียม'], ['ขวดแก้ว', 'พลาสติก']];
  const slots = ['08:00-13:00', '13:00-17:00'];
  const reasons = ['ลูกค้ายกเลิกเอง', 'ไม่มีซาเล้งว่างในรอบนั้น'];
  const salengs = [seed.salengs.S1, seed.salengs.S2];
  const users = [seed.users.A, seed.users.B];
  const pad = (n) => String(n).padStart(2, '0');
  let n = 0;
  for (let day = 27; day >= 1; day -= 1) {
    const perDay = [1, 2, 1, 3, 2, 0, 2, 3, 4, 2, 3][day % 11] + (day < 10 ? 1 : 0); // ค่อยๆ เพิ่มขึ้นช่วงหลัง
    for (let k = 0; k < perDay; k += 1) {
      n += 1;
      const created = new Date(Date.now() - day * 86400000);
      created.setHours(8 + ((n * 3) % 10), (n * 17) % 60, 0, 0);
      const opened = new Date(created.getTime() + (20 + (n % 5) * 15) * 60000);
      const accepted = new Date(opened.getTime() + (30 + (n % 4) * 25) * 60000);
      const req = new Date(created.getTime() + 2 * 86400000);
      const [sub, village] = areas[n % areas.length];
      const user = users[n % 2];
      const cancelled = n % 7 === 0;
      await createRequest({ ...user, address: { ...user.address, sub_district: sub, village_no: village } }, {
        waste_types: wastes[n % wastes.length],
        time_slot: slots[n % 2],
        requested_date: `${req.getFullYear()}-${pad(req.getMonth() + 1)}-${pad(req.getDate())}`,
        created_at: created,
        opened_at: opened,
        ...(cancelled
          ? { status: 'cancelled', cancel_reason: reasons[n % 2] }
          : { ...matchedTo(salengs[n % 2], { channel: 'admin_assign' }), status: 'completed', accepted_at: accepted }),
      });
    }
  }
}

// ---------- รูปตัวอย่าง (สร้างเอง ไม่ใช่รูปจริงของใคร) ----------
async function makeAssets(browser) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'greensaleng-demo-'));
  const page = await browser.newPage({ viewport: { width: 800, height: 800 } });
  const tile = (bg, emoji, label) => `<body style="margin:0"><div style="width:100vw;height:100vh;background:${bg};
    display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:600 54px 'Leelawadee UI',sans-serif">
    <div style="font-size:300px;line-height:1">${emoji}</div>${label}</div></body>`;
  const files = {};
  for (const [name, html] of Object.entries({
    paper: tile('linear-gradient(135deg,#8d6e63,#5d4037)', '📦', 'กล่องกระดาษ'),
    plastic: tile('linear-gradient(135deg,#29b6f6,#0277bd)', '🧴', 'ขวดพลาสติก'),
  })) {
    await page.setContent(html);
    files[name] = path.join(dir, `${name}.jpg`);
    await page.screenshot({ path: files[name], type: 'jpeg', quality: 85 });
  }
  await page.close();
  files.receipt = path.join(__dirname, 'manual-screens', 'receipt-sample.jpg'); // ใบเสร็จตัวอย่างที่ใช้ในคู่มือ
  return files;
}

// ---------- กรอบมือถือ (หน้า HTML ที่ดักไว้ในเครื่อง ไม่ได้ส่งขึ้นเว็บ) ----------
const FRAME_PATH = '/__demo_phone_frame.html';
const frameHtml = (src) => `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;overflow:hidden}
  body{display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#FAF9F6 55%,#DCEEE1)}
  .phone{padding:16px;border-radius:64px;background:#1d1f1e;box-shadow:0 40px 80px rgba(0,0,0,.25)}
  iframe{display:block;width:${PHONE.width}px;height:${PHONE.height}px;border:0;border-radius:48px;background:#fff}
</style></head><body><div class="phone"><iframe id="screen" name="screen" src="${src}"></iframe></div></body></html>`;

// ---------- ตัวช่วยจังหวะ ----------
class Recorder {
  constructor(name, page, t0) {
    Object.assign(this, { name, page, t0, segments: [], marks: {} });
    this.shotNo = 0;
  }
  now() { return (Date.now() - this.t0) / 1000; }
  begin(label) { this.current = { label, start: this.now() }; }
  end() { this.current.end = this.now(); this.segments.push(this.current); this.current = null; }
  mark(key) { this.marks[key] = this.now(); }
}

let shotCounter = 0;
async function shot(rec, label) {
  shotCounter += 1;
  const file = path.join(SHOTS, `${String(shotCounter).padStart(2, '0')}-${label}.png`);
  await rec.page.screenshot({ path: file });
}

// ทำ 1 การกระทำ → รอ 700 ms → เก็บภาพหน้าจอ
async function act(rec, label, fn) {
  await fn();
  await sleep(STEP_DELAY);
  await shot(rec, label);
}

// เลื่อนแบบนุ่มให้ element อยู่กลางจอ (คนดูเห็นชัดกว่า scrollIntoViewIfNeeded ที่ชิดขอบ)
async function focusOn(locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  await sleep(700);
}

// วงแหวนกะพริบรอบปุ่มก่อนแตะ (วิดีโอไม่มีเคอร์เซอร์ — ให้คนดูรู้ว่ากำลังจะแตะปุ่มไหน)
async function tapHint(locator, ms = 1300) {
  await locator.evaluate((el, dur) => {
    el.animate([
      { boxShadow: '0 0 0 0 rgba(47,122,77,.0)', transform: 'scale(1)' },
      { boxShadow: '0 0 0 10px rgba(47,122,77,.45)', transform: 'scale(1.06)', offset: 0.5 },
      { boxShadow: '0 0 0 0 rgba(47,122,77,.0)', transform: 'scale(1)' },
    ], { duration: dur / 2, iterations: 2 });
  }, ms);
  await sleep(ms);
}

async function typeSlow(locator, text) {
  await locator.click();
  await locator.pressSequentially(text, { delay: TYPE_DELAY });
}

// ---------- context ต่อบทบาท ----------
// login ใน context ที่ไม่อัด แล้วเก็บ session (รวม IndexedDB ของ Firebase Auth) ไปใช้ใน context ที่อัดทีละช่วง
// เหตุผล: วิดีโอของ Playwright ไม่ได้เริ่มตรงเวลาสร้าง context (หน้าว่างไม่มีเฟรม) จึงตัดด้วยเวลานาฬิกาไม่แม่น
// — อัด 1 ช่วง = 1 context ที่ปิดทันทีเมื่อจบช่วง แล้วตัดจาก "ท้ายไฟล์" ซึ่งตรงกับเวลาปิดเสมอ
async function newRole(browser, name, { phone = false, video = true, storageState } = {}) {
  const context = await browser.newContext({
    viewport: VIEW,
    ...(video ? { recordVideo: { dir: path.join(RAW, name), size: VIEW } } : {}),
    ...(storageState ? { storageState } : {}),
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
  });
  await context.route(`${BASE}${FRAME_PATH}*`, (route) => {
    const src = new URL(route.request().url()).searchParams.get('src') || '/index.html';
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: frameHtml(src) });
  });
  if (!phone) {
    // จอ Admin เต็มเฟรม 1920 ตัวหนังสือเล็ก → ขยายหน้า 1.4 เท่าให้อ่านทันในวิดีโอ
    await context.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.zoom = '1.4';
        // เว้นที่ท้ายหน้าให้เลื่อนช่องแชท (อยู่ท้ายการ์ด) ขึ้นมากลางจอได้ ไม่ให้ป้ายขั้นตอนบัง
        document.body.style.paddingBottom = '60vh';
      });
    });
  }
  const page = await context.newPage();
  const t0 = Date.now(); // เวลาเริ่มวิดีโอของ context นี้ (ใช้ตัดช่วง)
  page.on('dialog', (d) => d.accept());
  const rec = new Recorder(name, page, t0);
  rec.context = context;
  if (phone) {
    await page.goto(`${BASE}${FRAME_PATH}?src=${encodeURIComponent('/index.html')}`);
    rec.app = page.frameLocator('#screen');
    rec.frame = () => page.frame({ name: 'screen' });
  } else {
    rec.app = page;
    rec.frame = () => page.mainFrame();
  }
  return rec;
}

async function gotoApp(rec, p) {
  await rec.frame().goto(`${BASE}${p}`);
  // หน้า login มีกล่อง "บัญชีทดสอบ" (TEST ONLY) ลอยทับช่องกรอกบนจอแคบ — ซ่อนตอนอัด (login อยู่นอกช่วงที่ตัดเข้าคลิป)
  if (p.includes('login') || p.startsWith('/admin/index')) {
    await rec.frame().addStyleTag({ content: '#testCreds{display:none!important}' });
  }
}

// ---------- login (นอกช่วงที่ตัดเข้าคลิป) ----------
async function loginUser(rec, acc) {
  await gotoApp(rec, '/login/index.html');
  await typeSlow(rec.app.locator('#phone'), acc.user.phone);
  await typeSlow(rec.app.locator('#password'), acc.password);
  await rec.app.locator('#submitBtn').click();
  await rec.frame().waitForURL('**/dashboard/index.html');
}

async function loginAdmin(rec, acc) {
  await gotoApp(rec, '/admin/index.html');
  await typeSlow(rec.app.locator('#login_identifier'), acc.admin.id);
  await typeSlow(rec.app.locator('#password'), acc.password);
  await rec.app.locator('#submitBtn').click();
  await rec.frame().waitForURL('**/admin/dashboard/index.html');
}

async function loginSaleng(rec, acc) {
  await gotoApp(rec, '/saleng/login/index.html');
  await typeSlow(rec.app.locator('#phone'), acc.saleng.phone);
  await typeSlow(rec.app.locator('#password'), acc.password);
  await rec.app.locator('#submitBtn').click();
  await rec.frame().waitForURL('**/saleng/jobs/index.html');
}

async function loginSession(browser, name, opts, loginFn, acc) {
  const rec = await newRole(browser, name, { ...opts, video: false });
  await loginFn(rec, acc);
  const state = await rec.context.storageState({ indexedDB: true });
  await rec.context.close();
  return state;
}

// อัด 1 ช่วง: เปิด context ใหม่ (มี session แล้ว) → fn ทำตาม steps.md → ปิดทันที
async function recordSegment(browser, name, opts, state, fn) {
  const rec = await newRole(browser, name, { ...opts, storageState: state });
  const result = await fn(rec);
  const seg = rec.segments[0];
  const closeAt = rec.now();
  await rec.context.close();
  return {
    role: name,
    label: seg.label,
    src: await rec.page.video().path(),
    duration: seg.end - seg.start,
    tail: closeAt - seg.start, // ช่วงเริ่มที่ "tail วินาทีก่อนท้ายไฟล์"
    marks: Object.fromEntries(Object.entries(rec.marks).map(([k, v]) => [k, v - seg.start])),
    result,
  };
}

function futureDate(days) {
  const d = new Date(Date.now() + days * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------- ช่วงตาม steps.md ----------
// เริ่มจากหน้าจอโฮมของมือถือจำลอง (webapp/phone/) แล้วแตะไอคอน "เรียกรถซาเล้ง" เปิดแอป — เหมือนผู้ใช้เปิดแอปจริง
async function phoneHome(rec, appKind) {
  await gotoApp(rec, `/phone/index.html?app=${appKind}`);
  await rec.app.locator('#salengApp').waitFor();
  await sleep(800); // ให้ badge/นาฬิกาโหลดก่อนเริ่มช่วง
}
async function tapAppIcon(rec, label, readyLocator) {
  await shot(rec, `${label}-home`);
  await sleep(1500); // วิดีโอช้ากว่านาฬิกาจริงราว 0.7 วินาที — ค้างให้เห็นหน้าจอโฮมในคลิปจริงราว 1 วินาที
  await act(rec, `${label}-open-app`, async () => {
    await rec.app.locator('#salengApp').click();
    await readyLocator.waitFor();
  });
}

async function userSubmitsRequest(rec, assets) {
  const app = rec.app;
  await phoneHome(rec, 'user');
  rec.begin('1 User สร้างรายการ');
  await tapAppIcon(rec, 'user', app.locator('.hero-cta'));
  await act(rec, 'user-open-form', () => app.locator('.hero-cta').click());
  await app.locator('.address-card-filled.selected').waitFor(); // ที่อยู่ที่บันทึกไว้ถูกเลือกให้อัตโนมัติ
  await act(rec, 'user-waste-paper', () => app.locator('#wasteTypeGrid .checkbox-item', { hasText: 'กระดาษ' }).first().click());
  await act(rec, 'user-waste-plastic', () => app.locator('#wasteTypeGrid .checkbox-item', { hasText: 'พลาสติก' }).first().click());
  await act(rec, 'user-photos', async () => {
    await app.locator('#photoInput').setInputFiles([assets.paper, assets.plastic]);
    await app.locator('#photoCount').filter({ hasText: '2/5' }).waitFor();
    await app.locator('#photoGrid').scrollIntoViewIfNeeded();
  });
  await act(rec, 'user-date', () => app.locator('#requested_date').fill(futureDate(3)));
  await act(rec, 'user-slot', () => app.locator('#timeSlotRow .radio-item:has(input[value="08:00-13:00"])').click());
  await act(rec, 'user-fee-box', () => app.locator('#submitBtn').scrollIntoViewIfNeeded()); // เลื่อนผ่านกล่องค่าเรียกเก็บ
  await act(rec, 'user-submitted', async () => {
    await app.locator('#submitBtn').click();
    await app.locator('#toast').filter({ hasText: 'ส่งคำขอสำเร็จ' }).waitFor();
  });
  const toastText = await app.locator('#toast').textContent();
  await sleep(HOLD);
  rec.end();
  return (toastText.match(/รหัสคำขอ\s+(\S+)/) || [])[1] || '';
}

async function pickOption(select, name) {
  const byName = name ? select.locator('option', { hasText: name }).first() : null;
  const value = (byName && await byName.count()) ? await byName.getAttribute('value')
    : await select.locator('option:not([value=""])').first().getAttribute('value');
  await select.selectOption(value);
}

async function openCard(page, status, requestCode) {
  await page.locator(`#filterRow .chip[data-status="${status}"]`).click();
  const card = page.locator('#requestList .request-card').filter({ hasText: requestCode }).first();
  await card.waitFor();
  if (!/\bopen\b/.test((await card.getAttribute('class')) || '')) await card.locator('.request-card-header').click();
  return card;
}

// Admin: เห็นคำขอ → แชทกับลูกค้า → เลือกซาเล้ง + มอบหมาย → เปลี่ยนซาเล้ง
async function adminFlow(rec, requestCode, firstName, finalName) {
  const page = rec.page;
  await gotoApp(rec, '/admin/dashboard/index.html');
  await page.locator('#requestList .request-card').first().waitFor();
  await sleep(STEP_DELAY);
  rec.begin('Admin');
  await shot(rec, 'admin-dashboard');
  let card;
  await act(rec, 'admin-open-card', async () => {
    card = await openCard(page, 'pending_admin_review', requestCode);
    await focusOn(card.locator('.request-card-header'));
  });
  await sleep(HOLD / 2); // ให้เห็นรายละเอียดคำขอ + รูปขยะ

  // ---- แชทกับลูกค้า ----
  rec.mark('chat');
  const chatInput = card.locator('input[id^="chat-input-"]');
  await act(rec, 'admin-chat-scroll', () => focusOn(chatInput));
  await act(rec, 'admin-chat-type', () => typeSlow(chatInput, 'กำลังจัดซาเล้งให้นะคะ'));
  await act(rec, 'admin-chat-sent', async () => {
    await card.locator('button[id^="chat-send-"]').click();
    await card.locator('.chat-messages').filter({ hasText: 'กำลังจัดซาเล้ง' }).waitFor();
  });

  // ---- เลือกซาเล้ง + มอบหมาย ----
  rec.mark('assign');
  await act(rec, 'admin-choose-saleng', async () => {
    await focusOn(card.locator('.match-select'));
    await pickOption(card.locator('.match-select'), firstName);
  });
  await act(rec, 'admin-assigned', async () => {
    await card.locator('.match-assign-btn').click();
    await card.waitFor({ state: 'detached' }).catch(() => {});
  });

  // ---- เปลี่ยนซาเล้ง ----
  rec.mark('change');
  await act(rec, 'admin-tab-confirmed', async () => {
    card = await openCard(page, 'confirmed', requestCode);
    await focusOn(card.locator('[data-act="change"]'));
  });
  await act(rec, 'admin-change-open', async () => {
    await card.locator('[data-act="change"]').click();
    await focusOn(card.locator('.match-change-btn'));
  });
  await act(rec, 'admin-change-pick', () => pickOption(card.locator('.match-change .match-select, .match-select').last(), finalName));
  await act(rec, 'admin-change-reason', () => typeSlow(card.locator('.match-reason[placeholder*="ซาเล้งคนเดิมไม่ว่าง"]'), 'ซาเล้งคนเดิมไม่ว่าง'));
  await act(rec, 'admin-changed', async () => {
    await card.locator('.match-change-btn').click();
    if (finalName) await page.locator('#requestList .request-card').filter({ hasText: requestCode }).filter({ hasText: finalName }).first().waitFor();
  });
  await sleep(HOLD / 2);
  rec.end();
}

async function salengDoesJob(rec, assets) {
  const app = rec.app;
  await phoneHome(rec, 'saleng');
  rec.begin('5 ซาเล้งรับและปิดงาน');
  await tapAppIcon(rec, 'saleng', app.locator('#mineList .job').first());
  // แท็บ "งานของฉัน" แสดงเฉพาะตอนเปิด self-pick — ปกติหน้าแสดงรายการงานของฉันเลย
  const mineTab = app.locator('.tab[data-tab="mine"]');
  if (await mineTab.isVisible()) await act(rec, 'saleng-tab-mine', () => mineTab.click());
  const job = app.locator('#mineList .job').first();
  await job.waitFor();
  await shot(rec, 'saleng-my-jobs');
  await act(rec, 'saleng-ack', async () => {
    await job.locator('[data-act="ack"]').click();
    await job.locator('[data-act="go"]').waitFor();
  });
  // กำลังไปรับ — ไฮไลต์ปุ่มให้เห็นก่อนแตะ แล้วค้างให้เห็นป้าย "กำลังไปรับ" + ข้อความแจ้งลูกค้า
  await tapHint(job.locator('[data-act="go"]'));
  await act(rec, 'saleng-on-the-way', async () => {
    await job.locator('[data-act="go"]').click();
    await job.locator('[data-act="go"]').waitFor({ state: 'detached' });
    await job.locator('.pill.go').waitFor();
  });
  await sleep(HOLD);
  const modal = app.locator('#receiptModal');
  await act(rec, 'saleng-complete', async () => {
    await job.locator('[data-act="complete"]').click();
    await modal.waitFor();
  });
  await act(rec, 'saleng-receipt-photo', async () => {
    await modal.locator('#receiptPhotoInput').setInputFiles(assets.receipt);
    await modal.locator('#receiptPhotoPreview').waitFor();
  });
  await act(rec, 'saleng-closed', async () => {
    await modal.locator('#receiptSubmitBtn').click();
    await app.locator('#toast').filter({ hasText: 'ปิดงานแล้ว' }).waitFor();
  });
  await sleep(HOLD);
  rec.end();
}

// Admin ดูรายงาน: ภาพรวม → ค้นหารายการด้วยรหัสคำขอ → เห็นรายการที่ปิดงานแล้ว
async function adminSeesReport(rec, requestCode) {
  const page = rec.page;
  await gotoApp(rec, '/admin/reports/index.html');
  await page.locator('#loadState').waitFor({ state: 'hidden' });
  await page.locator('#tab-overview .status-donut').waitFor();
  await sleep(STEP_DELAY);
  rec.begin('6 Admin ดู Report ได้');
  // เปิดที่หน้าภาพรวม (กราฟสถานะ + จำนวนรายวัน) ค้างให้เห็นกราฟก่อน — วิดีโอช้ากว่านาฬิกาจริงราว 0.7 วินาที จึงค้างนานพอ
  await shot(rec, 'admin-report-overview');
  await sleep(3500);
  await act(rec, 'admin-report-search-tab', async () => {
    await page.locator('#tabRow .chip[data-tab="search"]').click();
    await page.locator('#searchInput').waitFor();
  });
  await act(rec, 'admin-report-search', async () => {
    await typeSlow(page.locator('#searchInput'), requestCode);
    await page.locator('#searchResult').filter({ hasText: requestCode }).waitFor();
  });
  await sleep(HOLD);
  await shot(rec, 'admin-report-hold');
  rec.end();
}

// ---------- ตัด + ต่อวิดีโอ ----------
function findFfmpeg() {
  const candidates = [process.env.FFMPEG, 'ffmpeg'].filter(Boolean);
  // winget (Gyan.FFmpeg) ติดตั้งแล้วแต่ shell เดิมยังไม่เห็น PATH ใหม่ → หาในโฟลเดอร์แพ็กเกจ
  const pkgRoot = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(pkgRoot)) {
    for (const d of fs.readdirSync(pkgRoot).filter((n) => n.startsWith('Gyan.FFmpeg'))) {
      for (const sub of fs.readdirSync(path.join(pkgRoot, d))) {
        const exe = path.join(pkgRoot, d, sub, 'bin', 'ffmpeg.exe');
        if (fs.existsSync(exe)) candidates.push(exe);
      }
    }
  }
  for (const c of candidates) {
    const r = spawnSync(c, ['-version'], { stdio: 'ignore', shell: false });
    if (r.status === 0) return c;
  }
  return null;
}

function fmt(t) {
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`;
}

async function main() {
  fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.rmSync(RAW, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(RAW, { recursive: true });

  const emulatorProc = IS_EMULATOR ? await ensureEmulator() : null;
  const browser = await chromium.launch();
  const parts = [];
  try {
    const acc = await prepareAccounts();
    const assets = await makeAssets(browser);

    console.log(`▶ อัดจาก ${BASE}`);
    const PHONE_ROLE = { phone: true };
    const userState = await loginSession(browser, 'user', PHONE_ROLE, loginUser, acc);
    const adminState = await loginSession(browser, 'admin', {}, loginAdmin, acc);
    const salengState = await loginSession(browser, 'saleng', PHONE_ROLE, loginSaleng, acc);

    const p1 = await recordSegment(browser, 'user', PHONE_ROLE, userState, (rec) => userSubmitsRequest(rec, assets));
    const code = p1.result;
    parts.push(p1);
    console.log(`  ✓ ลูกค้าส่งคำขอ ${code}`);

    parts.push(await recordSegment(browser, 'admin', {}, adminState, (rec) => adminFlow(rec, code, acc.firstSaleng.name, acc.saleng.name)));
    console.log('  ✓ Admin แชท + มอบหมาย + เปลี่ยนซาเล้ง');

    parts.push(await recordSegment(browser, 'saleng', PHONE_ROLE, salengState, (rec) => salengDoesJob(rec, assets)));
    console.log('  ✓ ซาเล้งปิดงานพร้อมใบเสร็จ');

    parts.push(await recordSegment(browser, 'admin', {}, adminState, (rec) => adminSeesReport(rec, code)));
    console.log('  ✓ Admin ดูรายงาน');
  } finally {
    await browser.close();
    stopEmulator(emulatorProc);
  }

  // ---------- timeline ในคลิปที่ต่อแล้ว ----------
  let cursor = 0;
  for (const p of parts) {
    p.clipStart = cursor;
    cursor += p.duration;
    p.clipEnd = cursor;
  }
  const adminPart = parts.find((p) => p.label === 'Admin');
  const admin = Object.fromEntries(Object.entries(adminPart.marks).map(([k, v]) => [k, adminPart.clipStart + v]));
  const timeline = {
    total: cursor,
    parts: parts.map((p) => ({ role: p.role, label: p.label, clipStart: p.clipStart, clipEnd: p.clipEnd })),
    admin, // จุดเริ่ม แชท / มอบหมาย / เปลี่ยนซาเล้ง (วินาทีใน demo.mp4)
  };
  fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify(timeline, null, 2));

  // ---------- ffmpeg ----------
  const filters = parts.map((p, k) =>
    `[${k}:v]trim=duration=${p.duration.toFixed(3)},setpts=PTS-STARTPTS,fps=30,scale=1920:1080[v${k}]`);
  const concat = `${parts.map((_, k) => `[v${k}]`).join('')}concat=n=${parts.length}:v=1:a=0[out]`;
  const mp4 = path.join(OUT, 'demo.mp4');
  const args = ['-y', ...parts.flatMap((p) => ['-sseof', `-${p.tail.toFixed(3)}`, '-i', p.src]), '-filter_complex', [...filters, concat].join(';'),
    '-map', '[out]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4];
  const ffmpeg = findFfmpeg();
  if (ffmpeg) {
    const r = spawnSync(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    if (r.status !== 0) throw new Error(`ffmpeg ล้มเหลว:\n${r.stderr.toString().slice(-2000)}`);
    console.log(`\n🎬 ${path.relative(ROOT, mp4)} (${fmt(cursor)})`);
  } else {
    const cmdFile = path.join(OUT, 'ffmpeg-args.json');
    fs.writeFileSync(cmdFile, JSON.stringify(args));
    console.log(`\n⚠️ ไม่พบ ffmpeg — วิดีโอดิบอยู่ที่ ${path.relative(ROOT, RAW)} และเก็บ argument ไว้ที่ ${path.relative(ROOT, cmdFile)}`);
  }

  console.log('\nช่วงในคลิป:');
  for (const p of timeline.parts) console.log(`  ${fmt(p.clipStart)}–${fmt(p.clipEnd)}  ${p.label}`);
  console.log(`  Admin: แชท ${fmt(admin.chat)} · มอบหมาย ${fmt(admin.assign)} · เปลี่ยนซาเล้ง ${fmt(admin.change)}`);
  console.log(`📸 ภาพหน้าจอ ${fs.readdirSync(SHOTS).length} ภาพ ใน ${path.relative(ROOT, SHOTS)}`);
}

main().catch((err) => {
  console.error(`\n✖ ${err.message}`);
  process.exit(1);
});
