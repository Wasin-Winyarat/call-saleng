// Password ตัวอย่างคงที่สำหรับทุกบัญชี seed — ใช้ทดสอบ login จริงได้ทันทีที่หน้า ../login/ และ ../admin/
const DEMO_PASSWORD = "Demo1234!";

const USERS = [
  { full_name: "สมหญิง ใจงาม", phone_number: "089-123-4567", status: "active" },
  { full_name: "วิชัย รักธรรม", phone_number: "082-345-6789", status: "active" },
  { full_name: "อรุณี พูลสวัสดิ์", phone_number: "089-876-5432", status: "active" },
  { full_name: "ประยุทธ ศรีสุข", phone_number: "086-555-1234", status: "active" },
  { full_name: "กนกวรรณ แซ่ตั้ง", phone_number: "091-222-3344", status: "suspended" },
];

const ADMIN = { login_identifier: "admin1", full_name: "ผู้ดูแลระบบ ทดสอบ" };

// ซาเล้งตัวอย่าง — ต้องตรงกับกล่องรหัสทดสอบในหน้า saleng/login/index.html
const SALENGS = [
  { full_name: "ลุงดำ ขยันเก็บ", phone_number: "081-111-1111", vehicle_plate: "1กข 1234", areas: ["เวียง", "รอบเวียง"], approved: true },
  { full_name: "ป้าแดง เก็บไว", phone_number: "082-222-2222", vehicle_plate: "2คง 5678", areas: ["ริมกก", "สันทราย"], approved: true },
  { full_name: "น้าเขียว รออนุมัติ", phone_number: "083-333-3333", vehicle_plate: "3จฉ 9999", areas: ["เวียง"], approved: false },
];

// ซาเล้งตัวอย่างตำบลละ 2 คน (ปุ่ม "สร้างซาเล้งตัวอย่าง" — สร้างเฉพาะซาเล้ง ไม่สร้างคำขอ) แต่ละคนรับงานตำบลเดียว
// ไว้ทดสอบการมอบหมายที่เรียงซาเล้งตำบลเดียวกับลูกค้าก่อน — ตำบลต้องตรงกับ SERVICE_SUB_DISTRICTS ใน area-helpers.js
const AREA_SALENGS = [
  { full_name: "สมชาย ใจดี", phone_number: "084-101-0001", vehicle_plate: "1กข 1101", areas: ["เวียง"], approved: true },
  { full_name: "มาลี ศรีเวียง", phone_number: "084-101-0002", vehicle_plate: "1กข 1102", areas: ["เวียง"], approved: true },
  { full_name: "บุญมา คำแสน", phone_number: "084-102-0001", vehicle_plate: "2กข 1201", areas: ["รอบเวียง"], approved: true },
  { full_name: "จันทร์ทิพย์ ปัญญา", phone_number: "084-102-0002", vehicle_plate: "2กข 1202", areas: ["รอบเวียง"], approved: true },
  { full_name: "ประเสริฐ ริมน้ำ", phone_number: "084-103-0001", vehicle_plate: "3กข 1301", areas: ["ริมกก"], approved: true },
  { full_name: "ทองใบ แก้วมูล", phone_number: "084-103-0002", vehicle_plate: "3กข 1302", areas: ["ริมกก"], approved: true },
  { full_name: "สุริยา อินต๊ะ", phone_number: "084-104-0001", vehicle_plate: "4กข 1401", areas: ["สันทราย"], approved: true },
  { full_name: "คำปุ่น ใจมา", phone_number: "084-104-0002", vehicle_plate: "4กข 1402", areas: ["สันทราย"], approved: true },
];

// ราคากลางตัวอย่าง (บาท/กก.) — Admin แก้ได้ที่ admin/prices/
const WASTE_TYPE_SEED = [
  { name: "กระดาษ", price_per_kg: 3 },
  { name: "พลาสติก", price_per_kg: 8.5 },
  { name: "เหล็ก", price_per_kg: 4.2 },
  { name: "อลูมิเนียม", price_per_kg: 45 },
  { name: "ขวดแก้ว", price_per_kg: 1.5 },
];

// แต่ละคำขอผูก user_id กับ user ด้านบน (ตามลำดับ index) ตั้งใจให้ status ต่างกันครบทุกค่าตาม enum ของ pickup_request.status
const REQUEST_TEMPLATES = [
  {
    id: "demo-request-1",
    sub_district: "รอบเวียง",
    village_no: "3",
    address_text: "45/2 ถ.บรรพปราการ",
    landmark: "ใกล้วัดพระแก้ว",
    waste_types: ["พลาสติก", "กระดาษ"],
    estimated_quantity_description: "กลาง (5–15 กก.)",
    requested_date: "2026-09-05",
    time_slot: "08:00-13:00",
    status: "pending_admin_review",
  },
  {
    id: "demo-request-2",
    sub_district: "เวียง",
    village_no: "",
    address_text: "12 ถ.อุตรกิจ",
    landmark: "ตรงข้ามตลาดสด",
    waste_types: ["เหล็ก", "อลูมิเนียม"],
    estimated_quantity_description: "น้อย (<5 กก.)",
    requested_date: "2026-09-06",
    time_slot: "13:00-18:00",
    status: "open_for_saleng",
  },
  {
    id: "demo-request-3",
    sub_district: "สันทราย",
    village_no: "13",
    address_text: "88 ซอย 4",
    landmark: "หลังโรงเรียน",
    waste_types: ["ขวดแก้ว", "พลาสติก"],
    estimated_quantity_description: "มาก (>15 กก.)",
    requested_date: "2026-09-07",
    time_slot: "08:00-13:00",
    status: "pending_match_confirm",
  },
  {
    id: "demo-request-4",
    sub_district: "รอบเวียง",
    village_no: "18",
    address_text: "9 ซอย 3",
    landmark: "",
    waste_types: ["กระดาษ"],
    estimated_quantity_description: "กลาง (5–15 กก.)",
    requested_date: "2026-09-08",
    time_slot: "13:00-18:00",
    status: "confirmed",
  },
  {
    id: "demo-request-5",
    sub_district: "ริมกก",
    village_no: "2",
    address_text: "21 ถ.ริมกก",
    landmark: "",
    waste_types: ["พลาสติก"],
    estimated_quantity_description: "น้อย (<5 กก.)",
    requested_date: "2026-09-04",
    time_slot: "08:00-13:00",
    status: "cancelled",
  },
];

const logEl = document.getElementById("log");
const btn = document.getElementById("seedBtn");
const demoPasswordInline = document.getElementById("demoPasswordInline");
demoPasswordInline.textContent = DEMO_PASSWORD;

function log(message, kind = "") {
  const line = document.createElement("div");
  if (kind) line.className = kind;
  line.textContent = message;
  logEl.appendChild(line);
}

// สร้างบัญชี Auth ใหม่ ถ้ามีอยู่แล้ว (auth/email-already-in-use) ให้ sign in แทนเพื่อได้ uid เดิม
// ทำให้กด seed ซ้ำได้โดยไม่ error และไม่สร้างบัญชีซ้ำซ้อน
async function getOrCreateAuthUser(email, password) {
  try {
    const credential = await auth.createUserWithEmailAndPassword(email, password);
    return { uid: credential.user.uid, created: true };
  } catch (err) {
    if (err.code === "auth/email-already-in-use") {
      const credential = await auth.signInWithEmailAndPassword(email, password);
      return { uid: credential.user.uid, created: false };
    }
    throw err;
  }
}

// สร้างบัญชีซาเล้ง (Auth + saleng_accounts สถานะ pending) ในนามซาเล้งแต่ละคน — มีอยู่แล้วไม่ทับข้อมูล
async function createSalengAccounts(list) {
  const result = [];
  for (const s of list) {
    const email = `${normalizePhone(s.phone_number)}@callsaleng-saleng.app`; // ตรงกับ salengPhoneToEmail()
    const { uid, created } = await getOrCreateAuthUser(email, DEMO_PASSWORD);
    const ref = db.collection("saleng_accounts").doc(uid);
    if (!(await ref.get()).exists) {
      await ref.set({
        full_name: s.full_name,
        phone_number: normalizePhone(s.phone_number),
        vehicle_plate: s.vehicle_plate,
        service_sub_districts: s.areas,
        approval_status: "pending",
        account_status: "active",
        created_at: firebase.firestore.FieldValue.serverTimestamp(),
      });
    }
    result.push({ uid, full_name: s.full_name, approved: s.approved });
    log(`✔ saleng_accounts/${uid} (${s.full_name} · ${s.areas.join(", ")}) ${created ? "[สร้างใหม่]" : "[มีอยู่แล้ว]"}`, "ok");
    await auth.signOut();
  }
  return result;
}

// login เป็น admin ตัวอย่าง — คืน uid หรือ null ถ้ายังไม่มี admin_accounts doc
async function signInSeedAdmin() {
  const adminEmail = adminIdToEmail(ADMIN.login_identifier);
  const { uid: adminUid, created: adminCreated } = await getOrCreateAuthUser(adminEmail, DEMO_PASSWORD);
  // Security Rules ห้ามเขียน admin_accounts จากหน้าเว็บ — ถ้ายังไม่มี doc ต้องสร้างเองใน Firebase Console
  const adminDoc = await db.collection("admin_accounts").doc(adminUid).get();
  if (!adminDoc.exists) {
    log(`✖ ยังไม่มี admin_accounts/${adminUid} — สร้าง doc นี้เองใน Firebase Console (field: full_name, login_identifier = "${ADMIN.login_identifier}") แล้วกด seed ใหม่`, "err");
    await auth.signOut();
    return null;
  }
  log(`✔ admin_accounts/${adminUid} (${adminDoc.data().full_name}) ${adminCreated ? "[บัญชี Auth สร้างใหม่]" : "[มีอยู่แล้ว]"}`, "ok");
  return adminUid;
}

// อนุมัติซาเล้ง (ในนาม admin) + marker active_salengs ที่ rules ใช้เช็กสิทธิ์ซาเล้ง
async function approveSalengs(list, adminUid) {
  for (const s of list) {
    if (!s.approved) continue;
    await db.collection("saleng_accounts").doc(s.uid).update({
      approval_status: "approved", account_status: "active",
      approved_at: firebase.firestore.FieldValue.serverTimestamp(), approved_by: adminUid,
    });
    await db.collection("active_salengs").doc(s.uid).set({ since: firebase.firestore.FieldValue.serverTimestamp(), by: adminUid });
    log(`✔ อนุมัติซาเล้ง ${s.full_name}`, "ok");
  }
}

btn.addEventListener("click", async () => {
  btn.disabled = true;
  logEl.innerHTML = "";
  log("เริ่มสร้างข้อมูล...");

  try {
    // สำคัญ: เขียน pickup_requests ของ user แต่ละคน "ระหว่าง" ที่ยังล็อกอินเป็นคนนั้นอยู่ (ก่อน signOut)
    // เพราะ Firestore Security Rules ที่แนะนำใน README ผูก create ไว้กับ request.auth.uid == user_id ของ doc นั้น
    const newRequests = []; // คำขอที่เพิ่งสร้าง — admin ตั้งสถานะตามตัวอย่างหลังจากนี้
    for (let i = 0; i < USERS.length; i += 1) {
      const user = USERS[i];
      const email = phoneToEmail(user.phone_number);
      const { uid, created } = await getOrCreateAuthUser(email, DEMO_PASSWORD);

      await db.collection("user_accounts").doc(uid).set({
        full_name: user.full_name,
        phone_number: normalizePhone(user.phone_number),
        status: user.status,
        created_at: firebase.firestore.FieldValue.serverTimestamp(),
      });
      log(`✔ user_accounts/${uid} (${user.full_name}, ${user.status}) ${created ? "[สร้างใหม่]" : "[มีอยู่แล้ว]"}`, "ok");

      // Security Rules: ลูกค้าสร้างคำขอได้เฉพาะสถานะ pending_admin_review และแก้คำขอที่ Admin ตรวจแล้วไม่ได้
      // → สร้างเฉพาะคำขอที่ยังไม่มี (ไม่ทับคำขอเดิมที่อาจถูกใช้งานต่อไปแล้ว) แล้วให้ admin ตั้งสถานะตามตัวอย่างด้านล่าง
      const { id, ...fields } = REQUEST_TEMPLATES[i];
      const requestRef = db.collection("pickup_requests").doc(id);
      let requestExists = false;
      try {
        requestExists = (await requestRef.get()).exists;
      } catch (err) {
        if (err.code !== "permission-denied") throw err; // doc ที่ไม่มีอยู่ rules อ่านไม่ได้ = ยังไม่มี
      }
      if (requestExists) {
        log(`• pickup_requests/${id} มีอยู่แล้ว — ข้าม (ไม่ทับข้อมูลเดิม)`);
      } else {
        await createPickupRequest(requestRef, { // ออกรหัสคำขอแบบเดียวกับหน้าส่งคำขอ (request-code.js)
          ...fields,
          status: "pending_admin_review",
          user_id: uid,
          contact_name: user.full_name,
          contact_phone: normalizePhone(user.phone_number),
          photo_urls: [],
          created_at: firebase.firestore.FieldValue.serverTimestamp(),
        });
        newRequests.push({ id, status: fields.status });
        log(`✔ pickup_requests/${id} → user_id: ${uid}`, "ok");
      }

      await auth.signOut();
    }

    // ซาเล้งตัวอย่าง: สร้างบัญชี + saleng_accounts (pending) ในนามซาเล้งเอง แล้วให้ admin อนุมัติด้านล่าง
    const salengUids = await createSalengAccounts(SALENGS);

    const adminUid = await signInSeedAdmin();
    if (!adminUid) return;
    await approveSalengs(salengUids, adminUid);

    // ประเภทขยะ + ราคากลาง (เขียนในนาม admin — rules ให้เฉพาะ admin เขียน waste_types) doc id คงที่ seed ซ้ำได้
    // สร้างเฉพาะที่ยังไม่มี — ไม่ทับราคาที่ Admin แก้ไปแล้ว
    for (const [i, t] of WASTE_TYPE_SEED.entries()) {
      const typeRef = db.collection("waste_types").doc(`demo-waste-${i + 1}`);
      if ((await typeRef.get()).exists) continue;
      await typeRef.set({
        name: t.name, price_per_kg: t.price_per_kg, is_active: true, display_order: i,
        created_at: firebase.firestore.FieldValue.serverTimestamp(),
        updated_at: firebase.firestore.FieldValue.serverTimestamp(),
        updated_by: adminUid,
      });
    }
    log(`✔ waste_types ${WASTE_TYPE_SEED.length} ประเภท พร้อมราคากลาง`, "ok");

    // ตั้งสถานะคำขอตัวอย่างที่เพิ่งสร้าง (ในนาม admin) — สถานะที่มีซาเล้งรับงานผูกกับซาเล้งตัวอย่างคนแรก
    const demoSaleng = SALENGS[0];
    const demoSalengUid = salengUids[0] && salengUids[0].uid;
    for (const r of newRequests) {
      if (r.status === "pending_admin_review") continue;
      const update = { status: r.status, admin_reviewed_at: firebase.firestore.FieldValue.serverTimestamp(), admin_reviewed_by: adminUid };
      if (r.status !== "cancelled") update.opened_at = firebase.firestore.FieldValue.serverTimestamp();
      if (r.status === "cancelled") Object.assign(update, { cancel_reason: "ตัวอย่าง: ช่วงเวลาที่นัดไม่สามารถให้บริการได้", cancelled_by: "admin" });
      if (["pending_match_confirm", "confirmed"].includes(r.status) && demoSalengUid) {
        Object.assign(update, {
          assigned_saleng_id: demoSalengUid,
          assigned_saleng_name: demoSaleng.full_name,
          assigned_saleng_phone: normalizePhone(demoSaleng.phone_number),
          assigned_saleng_plate: demoSaleng.vehicle_plate,
          match_channel: "self_pick",
          saleng_accepted: true,
          assigned_at: firebase.firestore.FieldValue.serverTimestamp(),
          accepted_at: firebase.firestore.FieldValue.serverTimestamp(),
        });
      }
      await db.collection("pickup_requests").doc(r.id).update(update);
      log(`✔ pickup_requests/${r.id} → ${r.status}`, "ok");
    }
    await auth.signOut();

    log(`เสร็จสิ้น — login ทดสอบด้วยเบอร์โทรของ user ด้านบน + password "${DEMO_PASSWORD}"`, "ok");
  } catch (err) {
    console.error(err);
    log(seedErrorMessage(err), "err");
  } finally {
    btn.disabled = false;
  }
});

function seedErrorMessage(err) {
    const SEED_ERROR_MESSAGE = {
      "permission-denied": "ล้มเหลว: Firestore ปฏิเสธสิทธิ์ — ตั้งค่า Security Rules ตามที่ระบุใน README ก่อน",
      "auth/operation-not-allowed": "ล้มเหลว: ยังไม่ได้เปิด Email/Password provider ใน Firebase Console → Authentication → Sign-in method",
      "auth/configuration-not-found": "ล้มเหลว: ยังไม่ได้เปิดใช้งาน Firebase Authentication เลย — ไปที่ Firebase Console → Authentication → Get started ก่อน",
    };
    return SEED_ERROR_MESSAGE[err.code] || `ล้มเหลว: ${err.message}`;
}

// ปุ่ม "สร้างซาเล้งตัวอย่าง ตำบลละ 2 คน" — สร้างเฉพาะบัญชีซาเล้ง (อนุมัติแล้ว) ไม่สร้างคำขอ/ประเภทขยะ
const salengBtn = document.getElementById("seedSalengsBtn");
salengBtn.addEventListener("click", async () => {
  salengBtn.disabled = true;
  btn.disabled = true;
  logEl.innerHTML = "";
  log(`เริ่มสร้างซาเล้งตัวอย่าง ${AREA_SALENGS.length} คน...`);
  try {
    const salengUids = await createSalengAccounts(AREA_SALENGS);
    const adminUid = await signInSeedAdmin();
    if (!adminUid) return;
    await approveSalengs(salengUids, adminUid);
    await auth.signOut();
    log(`เสร็จสิ้น — ซาเล้ง login ด้วยเบอร์โทรด้านบน + password "${DEMO_PASSWORD}"`, "ok");
  } catch (err) {
    console.error(err);
    log(seedErrorMessage(err), "err");
  } finally {
    salengBtn.disabled = false;
    btn.disabled = false;
  }
});

// ---------- งานทดสอบฝั่งซาเล้ง: คำขอใหม่ 8 รายการ ที่ Admin มอบหมายแล้ว (confirmed, ยังไม่รับทราบ) ----------
// แบ่งให้ซาเล้งตัวอย่าง 2 คนแรก คนละ 4 งานตามตำบลที่รับ (โควตางานค้างคนละ 6 — ดู MAX_ACTIVE_JOBS ใน saleng-helpers.js)
// แต่ละคนมี 1 งานที่เหลือเวลาไม่ถึง 12 ชม. (ปฏิเสธเองไม่ได้ ต้องขอผ่าน Admin) + 3 งานวันถัดไป
// กดซ้ำได้ — ได้คำขอชุดใหม่ทุกครั้ง (doc id สุ่ม) ไม่ทับของเดิม
const SALENG_TEST_JOBS = [
  // ลุงดำ (เวียง, รอบเวียง)
  { saleng: 0, user: 0, day: "soon", sub_district: "เวียง", village_no: "", address_text: "101 ถ.ธนาลัย", landmark: "ข้างร้านกาแฟ", waste_types: ["พลาสติก", "ขวดแก้ว"], estimated_quantity_description: "กลาง (5–15 กก.)" },
  { saleng: 0, user: 1, day: 1, time_slot: "08:00-13:00", sub_district: "รอบเวียง", village_no: "5", address_text: "22/7 ซอยแม่กรณ์", landmark: "หน้าหมู่บ้าน", waste_types: ["กระดาษ"], estimated_quantity_description: "มาก (>15 กก.)" },
  { saleng: 0, user: 2, day: 2, time_slot: "13:00-18:00", sub_district: "เวียง", village_no: "", address_text: "56 ถ.พหลโยธิน", landmark: "ตรงข้ามธนาคาร", waste_types: ["เหล็ก", "อลูมิเนียม"], estimated_quantity_description: "น้อย (<5 กก.)" },
  { saleng: 0, user: 3, day: 3, time_slot: "08:00-13:00", sub_district: "รอบเวียง", village_no: "12", address_text: "8 ซอย 2", landmark: "", waste_types: ["พลาสติก", "กระดาษ"], estimated_quantity_description: "กลาง (5–15 กก.)" },
  // ป้าแดง (ริมกก, สันทราย)
  { saleng: 1, user: 1, day: "soon", sub_district: "ริมกก", village_no: "4", address_text: "77 ถ.ริมกก", landmark: "ใกล้สะพาน", waste_types: ["ขวดแก้ว"], estimated_quantity_description: "มาก (>15 กก.)" },
  { saleng: 1, user: 0, day: 1, time_slot: "13:00-18:00", sub_district: "สันทราย", village_no: "6", address_text: "15/3 ซอยสันทราย", landmark: "หลังวัด", waste_types: ["พลาสติก"], estimated_quantity_description: "น้อย (<5 กก.)" },
  { saleng: 1, user: 3, day: 2, time_slot: "08:00-13:00", sub_district: "ริมกก", village_no: "9", address_text: "3 ถ.เด่นห้า", landmark: "", waste_types: ["กระดาษ", "เหล็ก"], estimated_quantity_description: "กลาง (5–15 กก.)" },
  { saleng: 1, user: 2, day: 3, time_slot: "13:00-18:00", sub_district: "สันทราย", village_no: "13", address_text: "40 ซอยร่วมใจ", landmark: "ข้างตลาดนัด", waste_types: ["อลูมิเนียม", "ขวดแก้ว"], estimated_quantity_description: "น้อย (<5 กก.)" },
];

// วันที่เวลาไทย YYYY-MM-DD ของ "วันนี้ + n วัน"
function thaiDate(offsetDays) {
  const t = new Date(Date.now() + 7 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return t.toISOString().slice(0, 10);
}

// รอบนัดถัดไปที่เริ่มภายใน 12 ชม. (ใช้ทดสอบ "เลยกำหนดปฏิเสธเอง") — ไม่มีก็ใช้พรุ่งนี้รอบเช้า
function soonSlot() {
  const thaiHour = new Date(Date.now() + 7 * 3600 * 1000).getUTCHours();
  if (thaiHour < 13) return { requested_date: thaiDate(0), time_slot: "13:00-18:00" };
  return { requested_date: thaiDate(1), time_slot: "08:00-13:00" };
}

// ---------- รูปขยะตัวอย่าง (request_photos) ----------
// วาดภาพประกอบตามประเภทขยะด้วย canvas (กองไอคอน emoji บนพื้นสีของประเภทนั้น + ป้าย "รูปตัวอย่าง")
// ไม่ใช้รูปจากอินเทอร์เน็ต — เป็น JPEG base64 แบบเดียวกับที่ลูกค้าแนบจริง (SAFE_IMAGE_DATA) ขนาดเล็กกว่าลิมิตมาก
const WASTE_PHOTO_STYLE = {
  "พลาสติก": { bg: ["#D8EEF7", "#A9D3E6"], icons: ["🧴", "🥤", "🛍️", "🧃"] },
  "กระดาษ": { bg: ["#F3E7D3", "#DCC5A0"], icons: ["📦", "📰", "📄", "🗞️"] },
  "ขวดแก้ว": { bg: ["#DDEFE0", "#A8D5B0"], icons: ["🍾", "🍶", "🫙", "🍷"] },
  "เหล็ก": { bg: ["#E3E5E8", "#B7BCC3"], icons: ["🔩", "⚙️", "🔧", "⛓️"] },
  "อลูมิเนียม": { bg: ["#EEF0F3", "#C9CED6"], icons: ["🥫", "🥫", "🥤", "🥫"] },
};
const DEFAULT_PHOTO_STYLE = { bg: ["#E8F3EA", "#BFDCC4"], icons: ["♻️", "🗑️", "📦", "🧴"] };

function wastePhotoDataUrl(type, variant = 0) {
  const style = WASTE_PHOTO_STYLE[type] || DEFAULT_PHOTO_STYLE;
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 480;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, style.bg[0]);
  g.addColorStop(1, style.bg[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, c.width, c.height);

  // สุ่มแบบกำหนดค่าเริ่ม (seed ตามประเภท+variant) ให้รูปเดิมทุกครั้ง — กองขยะหนาแน่นด้านล่าง
  let seed = [...type].reduce((n, ch) => n + ch.charCodeAt(0), 0) + variant * 97;
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  x.textAlign = "center";
  x.textBaseline = "middle";
  for (let i = 0; i < 26; i += 1) {
    const size = 60 + rand() * 60;
    const px = 40 + rand() * (c.width - 80);
    const py = 150 + Math.pow(rand(), 0.6) * 250;
    x.save();
    x.translate(px, py);
    x.rotate((rand() - 0.5) * 1.2);
    x.font = `${Math.round(size)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
    x.fillText(style.icons[Math.floor(rand() * style.icons.length)], 0, 0);
    x.restore();
  }

  x.fillStyle = "rgba(0,0,0,0.55)";
  x.fillRect(0, c.height - 56, c.width, 56);
  x.fillStyle = "#fff";
  x.font = 'bold 26px "Noto Sans Thai","Leelawadee UI","Tahoma",sans-serif';
  x.fillText(`รูปตัวอย่าง · ${type}`, c.width / 2, c.height - 28);
  return c.toDataURL("image/jpeg", 0.8);
}

// เพิ่มรูปให้คำขอ 1 รายการ (ในนามเจ้าของคำขอที่ login อยู่ — rules ให้เจ้าของสร้างเท่านั้น) 1 รูปต่อประเภท สูงสุด 5 รูป
async function addWastePhotos(requestId, uid, wasteTypes) {
  const types = (wasteTypes && wasteTypes.length ? wasteTypes : ["อื่นๆ"]).slice(0, 5);
  const batch = db.batch();
  types.forEach((type, index) => {
    batch.set(db.collection("request_photos").doc(), {
      request_id: requestId,
      user_id: uid,
      image_data: wastePhotoDataUrl(type, index),
      display_order: index,
      uploaded_at: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();
  return types.length;
}

const salengJobsBtn = document.getElementById("seedSalengJobsBtn");
salengJobsBtn.addEventListener("click", async () => {
  [salengJobsBtn, salengBtn, btn].forEach((b) => { b.disabled = true; });
  logEl.innerHTML = "";
  log(`เริ่มสร้างงานทดสอบซาเล้ง ${SALENG_TEST_JOBS.length} รายการ...`);
  try {
    // 1) ซาเล้ง 2 คนแรก (มีแล้วไม่ทับ) — ได้ uid ไว้มอบหมาย
    const salengs = SALENGS.slice(0, 2);
    const salengUids = await createSalengAccounts(salengs);

    // 2) ลูกค้าสร้างคำขอเอง (rules: สร้างได้เฉพาะ pending_admin_review ในนามเจ้าของ)
    const created = [];
    for (let u = 0; u < 4; u += 1) {
      const user = USERS[u];
      const { uid } = await getOrCreateAuthUser(phoneToEmail(user.phone_number), DEMO_PASSWORD);
      for (const job of SALENG_TEST_JOBS.filter((j) => j.user === u)) {
        const { saleng, user: _u, day, ...fields } = job;
        const when = day === "soon" ? soonSlot() : { requested_date: thaiDate(day), time_slot: job.time_slot };
        const ref = db.collection("pickup_requests").doc();
        await createPickupRequest(ref, {
          ...fields,
          ...when,
          status: "pending_admin_review",
          user_id: uid,
          contact_name: user.full_name,
          contact_phone: normalizePhone(user.phone_number),
          photo_urls: [],
          created_at: firebase.firestore.FieldValue.serverTimestamp(),
        });
        const photoCount = await addWastePhotos(ref.id, uid, fields.waste_types);
        created.push({ id: ref.id, saleng, when });
        log(`✔ ${user.full_name}: คำขอ ${ref.id} · ${fields.sub_district} · ${when.requested_date} ${when.time_slot} · รูป ${photoCount}`, "ok");
      }
      await auth.signOut();
    }

    // 3) Admin มอบหมาย = ยืนยันทันที (field เดียวกับ admin/dashboard/matching.js assignedFields + request_matches)
    const adminUid = await signInSeedAdmin();
    if (!adminUid) return;
    await approveSalengs(salengUids, adminUid);
    const now = () => firebase.firestore.FieldValue.serverTimestamp();
    for (const job of created) {
      const s = salengs[job.saleng];
      const sUid = salengUids[job.saleng].uid;
      const matchRef = db.collection("request_matches").doc();
      const batch = db.batch();
      batch.update(db.collection("pickup_requests").doc(job.id), {
        admin_reviewed_at: now(), admin_reviewed_by: adminUid,
        status: "confirmed",
        assigned_saleng_id: sUid,
        assigned_saleng_name: s.full_name,
        assigned_saleng_phone: normalizePhone(s.phone_number),
        assigned_saleng_plate: s.vehicle_plate,
        match_channel: "admin_assign",
        saleng_accepted: true,
        assigned_at: now(), accepted_at: now(), match_confirmed_at: now(),
        active_match_id: matchRef.id,
        saleng_acknowledged_at: null, on_the_way_at: null, site_issue_reason: null, site_issue_at: null,
      });
      batch.set(matchRef, {
        request_id: job.id, saleng_id: sUid, match_channel: "admin_assign", match_status: "confirmed",
        created_at: now(), created_by: adminUid, confirmed_at: now(), confirmed_by: adminUid,
      });
      await batch.commit();
      log(`✔ มอบหมาย ${job.id} → ${s.full_name}`, "ok");
    }
    await auth.signOut();
    log(`เสร็จสิ้น — ซาเล้ง login: ${salengs.map((s) => `${s.full_name} ${s.phone_number}`).join(" / ")} + password "${DEMO_PASSWORD}"`, "ok");
  } catch (err) {
    console.error(err);
    log(seedErrorMessage(err), "err");
  } finally {
    [salengJobsBtn, salengBtn, btn].forEach((b) => { b.disabled = false; });
  }
});

// ปุ่ม "เพิ่มรูปขยะให้คำขอตัวอย่างที่ยังไม่มีรูป" — login เป็นลูกค้าตัวอย่างทีละคน แล้วเติมรูปตามประเภทขยะ
// ให้คำขอของคนนั้นที่ยังไม่มีรูปเลย (คำขอที่มีรูปแล้วไม่แตะ) กดซ้ำได้ไม่เพิ่มรูปซ้ำ
const photosBtn = document.getElementById("seedPhotosBtn");
photosBtn.addEventListener("click", async () => {
  const all = [photosBtn, salengJobsBtn, salengBtn, btn];
  all.forEach((b) => { b.disabled = true; });
  logEl.innerHTML = "";
  log("เริ่มเพิ่มรูปขยะให้คำขอตัวอย่าง...");
  let total = 0;
  try {
    for (const user of USERS) {
      let uid;
      try {
        uid = (await auth.signInWithEmailAndPassword(phoneToEmail(user.phone_number), DEMO_PASSWORD)).user.uid;
      } catch (err) {
        log(`• ${user.full_name}: ยังไม่มีบัญชี / login ไม่ได้ — ข้าม`);
        continue;
      }
      const [reqSnap, photoSnap] = await Promise.all([
        db.collection("pickup_requests").where("user_id", "==", uid).get(),
        db.collection("request_photos").where("user_id", "==", uid).get(),
      ]);
      const hasPhoto = new Set(photoSnap.docs.map((d) => d.data().request_id));
      for (const doc of reqSnap.docs) {
        if (hasPhoto.has(doc.id)) continue;
        const data = doc.data();
        const count = await addWastePhotos(doc.id, uid, data.waste_types);
        total += 1;
        log(`✔ ${user.full_name}: ${data.request_code || doc.id} (${(data.waste_types || []).join(", ") || "-"}) · รูป ${count}`, "ok");
      }
      await auth.signOut();
    }
    log(`เสร็จสิ้น — เพิ่มรูปให้ ${total} คำขอ`, "ok");
  } catch (err) {
    console.error(err);
    log(seedErrorMessage(err), "err");
  } finally {
    all.forEach((b) => { b.disabled = false; });
  }
});

// ---------- งานที่เสร็จแล้ว + รูปใบเสร็จ ซาเล้งละ 3 งาน (ไว้ดูหน้า "ประวัติการรับงาน" / ใบเสร็จฝั่งลูกค้า-Admin) ----------
// ทำตาม flow จริง: ลูกค้าส่งคำขอ (+รูปขยะ) → Admin มอบหมาย → ซาเล้งรับทราบ → ปิดงานพร้อมรูปใบเสร็จ (batch เดียว)
// รูปใบเสร็จเป็นภาพวาดจำลอง (canvas) ของใบเสร็จกระดาษที่ซาเล้งเขียนมือ — กดซ้ำได้ ได้ชุดใหม่ทุกครั้ง
const COMPLETED_TEST_JOBS = [
  // ลุงดำ (เวียง, รอบเวียง)
  { saleng: 0, user: 0, day: -1, time_slot: "08:00-13:00", sub_district: "เวียง", village_no: "", address_text: "101 ถ.ธนาลัย", landmark: "ข้างร้านกาแฟ", items: [["พลาสติก", 4.5, 38], ["ขวดแก้ว", 6, 9]], estimated_quantity_description: "กลาง (5–15 กก.)" },
  { saleng: 0, user: 2, day: -3, time_slot: "13:00-18:00", sub_district: "รอบเวียง", village_no: "5", address_text: "22/7 ซอยแม่กรณ์", landmark: "หน้าหมู่บ้าน", items: [["กระดาษ", 18, 54]], estimated_quantity_description: "มาก (>15 กก.)" },
  { saleng: 0, user: 3, day: -6, time_slot: "08:00-13:00", sub_district: "เวียง", village_no: "", address_text: "56 ถ.พหลโยธิน", landmark: "ตรงข้ามธนาคาร", items: [["เหล็ก", 12, 50], ["อลูมิเนียม", 1.5, 68]], estimated_quantity_description: "กลาง (5–15 กก.)" },
  // ป้าแดง (ริมกก, สันทราย)
  { saleng: 1, user: 1, day: -2, time_slot: "13:00-18:00", sub_district: "ริมกก", village_no: "4", address_text: "77 ถ.ริมกก", landmark: "ใกล้สะพาน", items: [["ขวดแก้ว", 20, 30]], estimated_quantity_description: "มาก (>15 กก.)" },
  { saleng: 1, user: 0, day: -4, time_slot: "08:00-13:00", sub_district: "สันทราย", village_no: "6", address_text: "15/3 ซอยสันทราย", landmark: "หลังวัด", items: [["พลาสติก", 3, 25], ["กระดาษ", 5, 15]], estimated_quantity_description: "น้อย (<5 กก.)" },
  { saleng: 1, user: 2, day: -7, time_slot: "13:00-18:00", sub_district: "สันทราย", village_no: "13", address_text: "40 ซอยร่วมใจ", landmark: "ข้างตลาดนัด", items: [["อลูมิเนียม", 2, 90], ["เหล็ก", 8, 33]], estimated_quantity_description: "กลาง (5–15 กก.)" },
];

// วาดใบเสร็จกระดาษเขียนมือ (ภาพจำลอง) → JPEG data URL
function receiptPhotoDataUrl(saleng, dateText, items, variant = 0) {
  const c = document.createElement("canvas");
  c.width = 600;
  c.height = 820;
  const x = c.getContext("2d");
  x.fillStyle = ["#d9d4c7", "#cfd6cf", "#d8cfc4"][variant % 3];
  x.fillRect(0, 0, c.width, c.height);
  x.save();
  x.translate(300, 410);
  x.rotate([-0.03, 0.02, -0.015][variant % 3]);
  x.shadowColor = "rgba(0,0,0,.25)";
  x.shadowBlur = 18;
  x.fillStyle = "#fffdf6";
  x.fillRect(-240, -370, 480, 740);
  x.shadowBlur = 0;

  const print = (size, bold = false) => `${bold ? "bold " : ""}${size}px "Leelawadee UI","Noto Sans Thai","Tahoma",sans-serif`;
  const hand = (size, bold = false) => `italic ${bold ? "bold " : ""}${size}px "Segoe Print","Comic Sans MS","Leelawadee UI",cursive`;
  const ink = "#1b3b8c";
  const line = (y) => { x.strokeStyle = "#999"; x.beginPath(); x.moveTo(-210, y); x.lineTo(210, y); x.stroke(); };

  x.fillStyle = "#222";
  x.textAlign = "center";
  x.font = print(30, true);
  x.fillText("ใบเสร็จรับซื้อของเก่า", 0, -310);
  x.font = print(20);
  x.fillText(`${saleng.full_name} · ${saleng.vehicle_plate}`, 0, -275);
  x.textAlign = "left";
  x.font = print(22);
  x.fillText("วันที่", -200, -225);
  x.fillStyle = ink;
  x.font = hand(24);
  x.fillText(dateText, -130, -225);
  line(-200);

  x.fillStyle = "#222";
  x.font = print(22, true);
  x.fillText("รายการ", -200, -165);
  x.fillText("น้ำหนัก", -20, -165);
  x.fillText("บาท", 140, -165);
  x.fillStyle = ink;
  x.font = hand(26);
  items.forEach(([type, kg, baht], i) => {
    const y = -115 + i * 52;
    x.fillText(type, -200, y);
    x.fillText(`${kg} กก.`, -20, y);
    x.fillText(String(baht), 140, y);
  });
  const total = items.reduce((sum, it) => sum + it[2], 0);
  x.fillStyle = "#222";
  line(40);
  x.font = print(24, true);
  x.fillText("รวม", -200, 80);
  x.fillStyle = ink;
  x.font = hand(28, true);
  x.fillText(String(total), 140, 80);

  x.fillStyle = "#222";
  x.font = print(20);
  x.fillText("ผู้รับซื้อ", -200, 250);
  x.fillText("ผู้ขาย", -200, 300);
  x.fillStyle = ink;
  x.font = hand(24);
  x.fillText(saleng.full_name.split(" ")[0], -90, 250);
  x.restore();
  return c.toDataURL("image/jpeg", 0.8);
}

function thaiDateText(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${d}/${m}/${String(y + 543).slice(2)}`;
}

const completedJobsBtn = document.getElementById("seedCompletedJobsBtn");
completedJobsBtn.addEventListener("click", async () => {
  const all = [completedJobsBtn, photosBtn, salengJobsBtn, salengBtn, btn];
  all.forEach((b) => { b.disabled = true; });
  logEl.innerHTML = "";
  log(`เริ่มสร้างงานที่เสร็จแล้ว ${COMPLETED_TEST_JOBS.length} รายการ (ซาเล้งละ 3)...`);
  const now = () => firebase.firestore.FieldValue.serverTimestamp();
  try {
    const salengs = SALENGS.slice(0, 2);
    const salengUids = await createSalengAccounts(salengs);

    // 1) ลูกค้าส่งคำขอ + รูปขยะตามประเภท
    const created = [];
    for (let u = 0; u < 4; u += 1) {
      const jobsOfUser = COMPLETED_TEST_JOBS.filter((j) => j.user === u);
      if (!jobsOfUser.length) continue;
      const user = USERS[u];
      const { uid } = await getOrCreateAuthUser(phoneToEmail(user.phone_number), DEMO_PASSWORD);
      for (const job of jobsOfUser) {
        const { saleng, user: _u, day, items, ...fields } = job;
        const ref = db.collection("pickup_requests").doc();
        const wasteTypes = items.map((it) => it[0]);
        await createPickupRequest(ref, {
          ...fields,
          waste_types: wasteTypes,
          requested_date: thaiDate(day),
          status: "pending_admin_review",
          user_id: uid,
          contact_name: user.full_name,
          contact_phone: normalizePhone(user.phone_number),
          photo_urls: [],
          created_at: now(),
        });
        await addWastePhotos(ref.id, uid, wasteTypes);
        created.push({ id: ref.id, userUid: uid, job });
        log(`✔ ${user.full_name}: คำขอ ${ref.id} · ${fields.sub_district} · ${thaiDate(day)}`, "ok");
      }
      await auth.signOut();
    }

    // 2) Admin มอบหมาย = ยืนยันทันที (เหมือนปุ่มงานทดสอบ 8 รายการ)
    const adminUid = await signInSeedAdmin();
    if (!adminUid) return;
    await approveSalengs(salengUids, adminUid);
    for (const c of created) {
      const s = salengs[c.job.saleng];
      const sUid = salengUids[c.job.saleng].uid;
      const matchRef = db.collection("request_matches").doc();
      const batch = db.batch();
      batch.update(db.collection("pickup_requests").doc(c.id), {
        admin_reviewed_at: now(), admin_reviewed_by: adminUid,
        status: "confirmed",
        assigned_saleng_id: sUid,
        assigned_saleng_name: s.full_name,
        assigned_saleng_phone: normalizePhone(s.phone_number),
        assigned_saleng_plate: s.vehicle_plate,
        match_channel: "admin_assign",
        saleng_accepted: true,
        assigned_at: now(), accepted_at: now(), match_confirmed_at: now(),
        active_match_id: matchRef.id,
        saleng_acknowledged_at: null, on_the_way_at: null, site_issue_reason: null, site_issue_at: null,
      });
      batch.set(matchRef, {
        request_id: c.id, saleng_id: sUid, match_channel: "admin_assign", match_status: "confirmed",
        created_at: now(), created_by: adminUid, confirmed_at: now(), confirmed_by: adminUid,
      });
      await batch.commit();
    }
    await auth.signOut();
    log("✔ Admin มอบหมายครบ", "ok");

    // 3) ซาเล้งรับทราบ → ปิดงานพร้อมรูปใบเสร็จ (ในนามซาเล้งเอง ตาม rules)
    for (let si = 0; si < salengs.length; si += 1) {
      const s = salengs[si];
      const mine = created.filter((c) => c.job.saleng === si);
      if (!mine.length) continue;
      const { uid: sUid } = await getOrCreateAuthUser(`${normalizePhone(s.phone_number)}@callsaleng-saleng.app`, DEMO_PASSWORD);
      for (const [i, c] of mine.entries()) {
        const reqRef = db.collection("pickup_requests").doc(c.id);
        await reqRef.update({ saleng_acknowledged_at: now(), on_the_way_at: now() });
        const batch = db.batch();
        batch.set(db.collection("receipts").doc(c.id), {
          request_id: c.id,
          user_id: c.userUid,
          saleng_id: sUid,
          saleng_name: s.full_name,
          receipt_image: receiptPhotoDataUrl(s, thaiDateText(thaiDate(c.job.day)), c.job.items, i),
          submitted_at: now(),
        });
        batch.update(reqRef, { status: "completed", completed_at: now() });
        await batch.commit();
        log(`✔ ${s.full_name} ปิดงาน ${c.id} พร้อมรูปใบเสร็จ`, "ok");
      }
      await auth.signOut();
    }
    log(`เสร็จสิ้น — ซาเล้ง login: ${salengs.map((s) => `${s.full_name} ${s.phone_number}`).join(" / ")} + password "${DEMO_PASSWORD}" แล้วดูเมนู "ประวัติการรับงาน"`, "ok");
  } catch (err) {
    console.error(err);
    log(seedErrorMessage(err), "err");
  } finally {
    all.forEach((b) => { b.disabled = false; });
  }
});

// ---------- ที่อยู่ที่บันทึกไว้ของลูกค้าตัวอย่าง (user_addresses/{uid}) คนละ 1–2 ที่อยู่ ----------
// rules ให้เขียนได้เฉพาะเจ้าของ → login เป็นลูกค้าแต่ละคนแล้วเขียนเอง (เหมือนบันทึกจากหน้าโปรไฟล์)
// ทุกที่อยู่อยู่ในพื้นที่ให้บริการ (ตำบล/หมู่ตาม SERVICE_AREAS) ใช้ส่งคำขอได้ทันที — กดซ้ำ = เขียนทับชุดเดิม
const USER_ADDRESS_SEED = [
  { address_1: { sub_district: "เวียง", village_no: "", address_text: "99/1 ถ.พหลโยธิน", landmark: "ใกล้ตลาดสดเทศบาล" },
    address_2: { sub_district: "รอบเวียง", village_no: "3", address_text: "45 ซ.แม่กรณ์ 2", landmark: "บ้านแม่ (ประตูสีเขียว)" } },
  { address_1: { sub_district: "ริมกก", village_no: "4", address_text: "77 ถ.ริมกก", landmark: "ใกล้สะพาน" } },
  { address_1: { sub_district: "รอบเวียง", village_no: "12", address_text: "22/7 ซ.สันโค้ง", landmark: "หน้าหมู่บ้าน" },
    address_2: { sub_district: "สันทราย", village_no: "13", address_text: "8 ถ.เชียงราย-แม่จัน", landmark: "ร้านค้า (ที่ทำงาน)" } },
  { address_1: { sub_district: "เวียง", village_no: "", address_text: "56 ถ.ธนาลัย", landmark: "ตรงข้ามธนาคาร" } },
  { address_1: { sub_district: "สันทราย", village_no: "6", address_text: "15/3 ซ.สันทราย 1", landmark: "หลังวัด" },
    address_2: { sub_district: "ริมกก", village_no: "2", address_text: "120 หมู่บ้านริมน้ำ", landmark: "ซอยข้างโรงเรียน" } },
];

const addressesBtn = document.getElementById("seedAddressesBtn");
addressesBtn.addEventListener("click", async () => {
  addressesBtn.disabled = true;
  logEl.innerHTML = "";
  log(`เริ่มสร้างที่อยู่ให้ลูกค้าตัวอย่าง ${USERS.length} คน...`);
  try {
    for (let i = 0; i < USERS.length; i += 1) {
      const user = USERS[i];
      const { uid } = await getOrCreateAuthUser(phoneToEmail(user.phone_number), DEMO_PASSWORD);
      const profileRef = db.collection("user_accounts").doc(uid);
      if (!(await profileRef.get()).exists) { // ยังไม่มีโปรไฟล์ (ยังไม่เคยกด seed หลัก) — สร้างแบบเดียวกับปุ่มหลัก
        await profileRef.set({
          full_name: user.full_name,
          phone_number: normalizePhone(user.phone_number),
          status: user.status,
          created_at: firebase.firestore.FieldValue.serverTimestamp(),
        });
      }
      const addr = USER_ADDRESS_SEED[i];
      // เขียนทั้ง doc (ไม่ merge) — ชุดที่มีแค่ 1 ที่อยู่จะล้างช่องที่ 2 เดิมออก
      await db.collection("user_addresses").doc(uid).set({ address_1: addr.address_1, ...(addr.address_2 ? { address_2: addr.address_2 } : {}) });
      const text = [addr.address_1, addr.address_2].filter(Boolean).map((a) => `${a.address_text} · ${formatArea(a)}`).join(" | ");
      log(`✔ ${user.full_name}: ${text}`, "ok");
      await auth.signOut();
    }
    log(`เสร็จสิ้น — login ลูกค้าด้วยเบอร์ข้างบน + password "${DEMO_PASSWORD}" แล้วดูที่หน้าโปรไฟล์ / ฟอร์มเรียกรถ`, "ok");
  } catch (err) {
    console.error(err);
    log(seedErrorMessage(err), "err");
  } finally {
    addressesBtn.disabled = false;
  }
});

