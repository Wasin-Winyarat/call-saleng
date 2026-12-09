// รหัสคำขอ (request_code) ใช้อ้างอิงคำขอเดียวกันระหว่างลูกค้า / Admin / ซาเล้ง
//
// รูปแบบ: [ตัวย่อชื่อลูกค้า 2 ตัว][ddmmyy วันที่ส่งคำขอ เวลาไทย][ลำดับของวันนั้นทั้งระบบ 2 หลักขึ้นไป]
//   เช่น สมหญิง ใจงาม ส่งเป็นคำขอที่ 1 ของวันที่ 9 ธ.ค. 2026 → SJ09122601
//   - ตัวย่อ: พยัญชนะตัวแรกของชื่อ + นามสกุล (contact_name) แปลงเป็นอักษรอังกฤษ (nameInitials) — ซ้ำกันได้ ไม่ได้ใช้แยกคน
//   - ลำดับ: นับจาก request_counters/{ddmmyy} ทั้งระบบ จึงไม่ซ้ำกันแม้ตัวย่อเหมือนกัน (เกิน 99 ต่อวันจะเป็น 3 หลัก)
//   - ออกรหัสครั้งเดียวตอนสร้าง (createPickupRequest) และไม่เปลี่ยนอีก แม้แก้ชื่อผู้ติดต่อหรือวันนัด (rules ห้ามแก้)
//
// คำขอเก่าที่สร้างก่อนมี request_code ใช้รหัสสำรอง #XXXXXX (6 ตัวท้ายของ doc id) แทน — ดู requestCode()

const LEGACY_CODE_LENGTH = 6;
const REQUEST_TIME_ZONE = "Asia/Bangkok";

// ---------- ตัวย่อชื่อ (ไทย → อังกฤษ) ----------
// อักษรตัวแรกตามการถอดเสียงที่คนไทยใช้เขียนชื่อภาษาอังกฤษทั่วไป (เช่น จ → J ตาม Jaingam, ช → C ตาม Chai)
const THAI_INITIAL = {
  "ก": "K", "ข": "K", "ฃ": "K", "ค": "K", "ฅ": "K", "ฆ": "K", "ง": "N",
  "จ": "J", "ฉ": "C", "ช": "C", "ซ": "S", "ฌ": "C", "ญ": "Y",
  "ฎ": "D", "ฏ": "T", "ฐ": "T", "ฑ": "T", "ฒ": "T", "ณ": "N",
  "ด": "D", "ต": "T", "ถ": "T", "ท": "T", "ธ": "T", "น": "N",
  "บ": "B", "ป": "P", "ผ": "P", "ฝ": "F", "พ": "P", "ฟ": "F", "ภ": "P", "ม": "M",
  "ย": "Y", "ร": "R", "ฤ": "R", "ล": "L", "ฦ": "L", "ว": "W",
  "ศ": "S", "ษ": "S", "ส": "S", "ห": "H", "ฬ": "L", "ฮ": "H",
};
const THAI_LEADING_VOWEL = { "เ": "E", "แ": "A", "โ": "O", "ใ": "A", "ไ": "A" };
const THAI_FOLLOWING_VOWEL = { "ุ": "U", "ู": "U", "ิ": "I", "ี": "I", "ึ": "U", "ื": "U", "ั": "A", "า": "A", "ะ": "A", "ำ": "A", "อ": "O" };

// อักษรอังกฤษตัวแรกของคำ 1 คำ (null ถ้าหาไม่ได้)
function wordInitial(word) {
  const chars = Array.from(word);
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (/[A-Za-z]/.test(c)) return c.toUpperCase();
    if (THAI_LEADING_VOWEL[c]) continue; // เ แ โ ใ ไ เขียนก่อนพยัญชนะ — ข้ามไปหาพยัญชนะ
    if (c === "อ") {
      // อ เป็นพยัญชนะไม่ออกเสียง ใช้เสียงสระแทน: เอกชัย → E, อุดม → U, อรุณ → A
      const before = THAI_LEADING_VOWEL[chars[i - 1]];
      return before || THAI_FOLLOWING_VOWEL[chars[i + 1]] || "A";
    }
    if (THAI_INITIAL[c]) return THAI_INITIAL[c];
  }
  return null;
}

// ตัวย่อ 2 ตัว จากชื่อ + นามสกุล (คำแรกและคำที่สอง) — มีคำเดียว/อ่านไม่ได้ เติม X
function nameInitials(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  const first = words[0] ? wordInitial(words[0]) : null;
  const last = words[1] ? wordInitial(words[1]) : null;
  return `${first || "X"}${last || "X"}`;
}

// ---------- วันที่ ddmmyy ตามเวลาไทย (ใช้เป็นทั้งส่วนกลางของรหัสและ doc id ของตัวนับ) ----------
function requestDateKey(date = new Date()) {
  const parts = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: REQUEST_TIME_ZONE, day: "2-digit", month: "2-digit", year: "2-digit" })
    .formatToParts(date)
    .forEach((p) => { parts[p.type] = p.value; });
  return `${parts.day}${parts.month}${parts.year}`;
}

function formatRequestCode(initials, dateKey, seq) {
  return `${initials}${dateKey}${String(seq).padStart(2, "0")}`;
}

// ---------- สร้างคำขอพร้อมออกรหัส ----------
// transaction เดียว: อ่านตัวนับของวัน → +1 → เขียนตัวนับ (พร้อม last_request_id) และคำขอ
// rules ตรวจว่าตัวนับกับคำขอผูกกัน (request_seq == count, last_request_id == id ของคำขอ) — ดู firestore.rules
// ถ้ามีคนส่งพร้อมกัน transaction จะ retry เองจนได้ลำดับที่ไม่ซ้ำ
async function createPickupRequest(requestRef, data) {
  const dateKey = requestDateKey();
  const counterRef = db.collection("request_counters").doc(dateKey);
  const initials = nameInitials(data.contact_name);
  let code = null;
  await db.runTransaction(async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const seq = (counterSnap.exists ? counterSnap.data().count || 0 : 0) + 1;
    code = formatRequestCode(initials, dateKey, seq);
    tx.set(counterRef, { count: seq, last_request_id: requestRef.id });
    tx.set(requestRef, { ...data, request_code: code, request_date_key: dateKey, request_seq: seq });
  });
  return code;
}

// ---------- แสดงผล / ค้นหา ----------
// รับ id + data ของคำขอ — ใช้ request_code ถ้ามี ไม่งั้นใช้รหัสสำรองจาก doc id (คำขอเก่า)
function requestCode(id, data) {
  if (data && data.request_code) return String(data.request_code);
  return `#${String(id || "").slice(-LEGACY_CODE_LENGTH).toUpperCase()}`;
}

// ป้ายรหัสสำหรับใส่ใน innerHTML (ตัดทุกอย่างที่ไม่ใช่ตัวอักษร/ตัวเลข/#/-/_ ทิ้ง จึงไม่ต้อง escape เพิ่ม)
function requestCodeHtml(id, data) {
  const code = requestCode(id, data).toUpperCase().replace(/[^#A-Z0-9_-]/g, "");
  return `<span class="req-code" title="รหัสคำขอ">${code}</span>`;
}

// query ตรงกับคำขอนี้ไหม: เป็นส่วนหนึ่งของรหัส (อย่างน้อย 3 ตัว) หรือเป็น doc id เต็ม (เช่น คัดลอกมาจาก CSV รายงาน)
function matchesRequestCode(id, query, data) {
  const q = String(query || "").trim().replace(/^#/, "").toUpperCase();
  if (q.length < 3) return false;
  return requestCode(id, data).toUpperCase().includes(q) || String(id || "").toUpperCase() === q;
}

// สไตล์ป้ายรหัส ใส่ครั้งเดียวจากที่นี่ — ไม่ต้องเพิ่มใน CSS ของทุกหน้า
(function injectRequestCodeStyle() {
  if (typeof document === "undefined" || document.getElementById("req-code-style")) return;
  const style = document.createElement("style");
  style.id = "req-code-style";
  style.textContent = `
    .req-code {
      display: inline-block; font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
      font-size: 12px; font-weight: 700; letter-spacing: .5px; line-height: 1.4;
      padding: 1px 7px; border-radius: 6px; background: #EEF0EC; color: #3D4A41;
      vertical-align: middle; white-space: nowrap;
    }
  `;
  document.head.appendChild(style);
})();
