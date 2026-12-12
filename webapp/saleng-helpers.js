// กติกาฝั่งซาเล้งที่ใช้ร่วมกันระหว่างหน้าซาเล้ง (saleng/) และหน้า admin
// อ้างอิง business rule ใน docs/01-requirements/01-spec/20260912-002-saleng-auto-matching.md

// ตำบลในพื้นที่ให้บริการอยู่ใน area-helpers.js (SERVICE_SUB_DISTRICTS) ใช้ร่วมกับหน้าโปรไฟล์ลูกค้า

const SLOT_START_HOUR = { "08:00-13:00": 8, "13:00-18:00": 13 };
const SLOT_LABEL = { "08:00-13:00": "รอบเช้า", "13:00-18:00": "รอบบ่าย" };

// โควตาคิวต่อซาเล้ง
const MAX_JOBS_PER_SLOT = 3; // วันเดียวกัน + รอบเดียวกัน
const MAX_ACTIVE_JOBS = 6; // รับแล้วยังไม่เสร็จ รวมทุกวัน

// ปฏิเสธ/ยกเลิกงานเองได้ถึง = เวลาเริ่มรอบนัด − 12 ชม. (เช่น รอบเช้า 08:00 → ถึง 20:00 ของคืนก่อนหน้า)
// งานที่ได้รับมอบหมายช้ากว่านั้นปฏิเสธเองไม่ได้ ต้องขอผ่าน Admin ทางแชท
const CANCEL_LEAD_MS = 12 * 60 * 60 * 1000;

// ซาเล้งกดรับงานเองจากแท็บ "งานใหม่" (self-pick) — ปิดไว้: Admin มอบหมายงานให้ซาเล้งเองทุกงาน
// (ตั้งแต่คำขอยัง "รอตรวจสอบ" แล้วกด Confirm หลังจับคู่) โค้ด self-pick ยังเก็บไว้ครบ เปิดกลับได้ด้วยค่านี้
// เปิดแล้ว: Admin มีปุ่ม "เปิดให้ซาเล้งรับเอง" อีกทาง, ซาเล้งเห็นแท็บงานใหม่ในตำบล, งานที่ถูกยกเลิกการจับคู่กลับไปเปิดรับ
// (window.__SALENG_SELF_PICK__ ใช้ใน e2e เพื่อทดสอบ flow self-pick ที่เก็บไว้ — ไม่ได้เพิ่มสิทธิ์ใดๆ เพราะ rules บังคับเหมือนเดิม)
const SALENG_SELF_PICK_ENABLED = window.__SALENG_SELF_PICK__ === true;

// สถานะที่งานกลับไปเมื่อยกเลิกการจับคู่ (ซาเล้งปฏิเสธ/ยกเลิก หรือ Admin ยกเลิก)
function releasedStatus() {
  return SALENG_SELF_PICK_ENABLED ? "open_for_saleng" : "pending_admin_review";
}

// สถานะที่ถือว่า "ซาเล้งถืองานนี้อยู่" (นับโควตา)
const SALENG_ACTIVE_STATUSES = ["pending_match_confirm", "confirmed"];

function salengPhoneToEmail(phone) {
  // แยก domain จาก user (phoneToEmail) — เบอร์เดียวกันเป็นได้ทั้งลูกค้าและซาเล้งคนละบัญชี
  return `${phone.replace(/[\s-]/g, "")}@callsaleng-saleng.app`;
}

function slotStartDate(requestedDate, timeSlot) {
  const hour = SLOT_START_HOUR[timeSlot];
  if (!requestedDate || hour === undefined) return null;
  const [y, m, d] = requestedDate.split("-").map(Number);
  return new Date(y, m - 1, d, hour, 0, 0);
}

function slotKey(data) {
  return `${data.requested_date}|${data.time_slot}`;
}

function slotText(data) {
  return `${data.requested_date || "-"} ${SLOT_LABEL[data.time_slot] || ""} (${data.time_slot || "-"})`;
}

function toDate(ts) {
  if (!ts) return null;
  if (ts.toDate) return ts.toDate();
  return ts instanceof Date ? ts : new Date(ts);
}

// เวลาสุดท้ายที่ซาเล้งปฏิเสธ/ยกเลิกงานที่ Admin ยืนยันแล้วได้เอง (null = คำนวณไม่ได้ → ต้องผ่าน Admin)
function cancelDeadline(data) {
  const start = slotStartDate(data.requested_date, data.time_slot);
  return start ? new Date(start.getTime() - CANCEL_LEAD_MS) : null;
}

// ซาเล้งยังไม่กด "รับทราบ" งานที่ยืนยันแล้ว (นับเป็น badge แจ้งเตือนบนไอคอนแอป)
function needsSalengAck(data) {
  return data.status === "confirmed" && !data.saleng_acknowledged_at;
}

// ตัวเลข badge บนไอคอนแอปซาเล้ง = งานที่ยังไม่กดรับทราบ + งานเก่าที่รอตอบรับ + ข้อความใหม่จาก Admin ของงานที่ถืออยู่
// ใช้ร่วมกันระหว่างหน้างาน (saleng/jobs/ → document.title + navigator.setAppBadge) และหน้าจอมือถือจำลอง (saleng/phone/)
// chats = Map requestId → ข้อความ saleng_chat_messages, seen = loadSeenState(uid) จาก notify-helpers.js
function salengBadgeCount(jobs, chats, seen) {
  return jobs.reduce((sum, job) => {
    if (!SALENG_ACTIVE_STATUSES.includes(job.status)) return sum;
    const needsReply = needsSalengAck(job) || (job.status === "pending_match_confirm" && job.match_channel === "admin_assign" && !job.saleng_accepted);
    return sum + (needsReply ? 1 : 0) + countUnreadMessages(seen, job.id, chats.get(job.id) || [], "admin");
  }, 0);
}

// หน้าจอมือถือจำลอง (saleng/phone/) สำหรับถ่ายวิดีโอ demo: เปิดแอปจากไอคอนแล้ว ทุกหน้าของซาเล้งมีแถบ home ด้านล่าง
// แตะเพื่อกลับหน้าจอหลัก (จำใน sessionStorage ของแท็บนี้ — เปิดหน้าซาเล้งตรงๆ จะไม่มีแถบ)
const PHONE_DEMO_KEY = "greensaleng_phone_demo";
function inPhoneDemo() {
  try {
    return sessionStorage.getItem(PHONE_DEMO_KEY) === "1";
  } catch (err) {
    return false;
  }
}
if (/\/saleng\/(jobs|chat)\//.test(window.location.pathname) && inPhoneDemo()) {
  window.addEventListener("DOMContentLoaded", () => {
    const bar = document.createElement("a");
    bar.href = "../phone/index.html";
    bar.setAttribute("aria-label", "กลับหน้าจอหลักของมือถือ");
    // padding + background-clip: แถบบาง 5px แต่พื้นที่แตะสูง ~29px
    bar.style.cssText = "position:fixed;left:50%;bottom:0;transform:translateX(-50%);width:134px;height:5px;" +
      "padding:12px 0;background:rgba(0,0,0,.55);background-clip:content-box;border-radius:14px;z-index:60;";
    document.body.appendChild(bar);
  });
}

// ข้อความแจ้งปัญหาหน้างาน (ซาเล้งไปถึงแล้วลูกค้าไม่อยู่ / ไม่มีขยะ) — Admin ตัดสินใจต่อ (ยกเลิกคำขอ/นัดใหม่)
const SITE_ISSUE_REASONS = ["ลูกค้าไม่อยู่", "ติดต่อลูกค้าไม่ได้", "ไม่มีขยะให้รับ", "ขยะไม่ตรงกับที่แจ้งไว้"];

// ซาเล้งยกเลิกเองได้ไหม: ก่อน Admin ยืนยัน = ได้เสมอ / หลังยืนยัน = ก่อนเวลาสุดท้ายเท่านั้น
function canSalengSelfCancel(data, now = new Date()) {
  if (data.status === "pending_match_confirm") return true;
  if (data.status !== "confirmed") return false;
  const deadline = cancelDeadline(data);
  return !!deadline && now <= deadline;
}

function formatDateTime(date) {
  if (!date) return "-";
  return date.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}

// นับงานที่ซาเล้งถืออยู่: รวมทั้งหมด + แยกตามรอบ (key = "YYYY-MM-DD|slot")
function salengLoad(jobs) {
  const perSlot = new Map();
  let active = 0;
  jobs.forEach((job) => {
    if (!SALENG_ACTIVE_STATUSES.includes(job.status)) return;
    active++;
    perSlot.set(slotKey(job), (perSlot.get(slotKey(job)) || 0) + 1);
  });
  return { active, perSlot };
}

// เหตุผลที่รับงานนี้ไม่ได้เพราะโควตาเต็ม (null = รับได้)
function quotaBlockReason(load, job) {
  if (load.active >= MAX_ACTIVE_JOBS) return `งานค้างครบ ${MAX_ACTIVE_JOBS} งานแล้ว — ปิดงานเก่าก่อน`;
  const inSlot = load.perSlot.get(slotKey(job)) || 0;
  if (inSlot >= MAX_JOBS_PER_SLOT) return `คิว${SLOT_LABEL[job.time_slot] || "รอบนี้"}วันที่ ${job.requested_date} เต็มแล้ว (${inSlot}/${MAX_JOBS_PER_SLOT})`;
  return null;
}
