// ข้อมูล/ฟังก์ชันของคำขอ (pickup_requests) ที่ใช้ร่วมกันหลายหน้าฝั่ง user:
// หน้าหลัก (การ์ดคำขอที่กำลังดำเนินการ), หน้ารายละเอียดคำขอ, หน้าแชทต่อคำขอ, หน้าติดตาม
// แถบขั้นตอนใช้ CSS จาก request-progress.css

const STATUS_LABEL = {
  pending_admin_review: "รอตรวจสอบ",
  cancelled: "ยกเลิกแล้ว",
  open_for_saleng: "รอสาเล้งรับงาน",
  pending_match_confirm: "รอยืนยันการจับคู่",
  confirmed: "ยืนยันแล้ว",
  on_the_way: "ซาเล้งกำลังไป",
  completed: "เสร็จสิ้น",
};

// progressKey(data) — สถานะที่ลูกค้าเห็น (รวม "on_the_way") อยู่ใน notify-helpers.js เพราะ bottom-nav.js ใช้ด้วย

// Admin จับคู่ซาเล้งให้ (pending_match_confirm; open_for_saleng = งานเปิดให้ซาเล้งรับเอง ถ้าเปิด self-pick)
// แล้วกด Confirm → ยืนยันแล้ว (ลูกค้าเห็นข้อมูลซาเล้ง)
const PROGRESS_STEPS = [
  { label: "ส่งคำขอ", statuses: ["pending_admin_review"] },
  { label: "จับคู่ซาเล้ง", statuses: ["open_for_saleng", "pending_match_confirm"] },
  { label: "ยืนยันแล้ว", statuses: ["confirmed"] },
  { label: "กำลังไปรับ", statuses: ["on_the_way"] },
  { label: "เสร็จสิ้น", statuses: ["completed"] },
];

const STATUS_HINT = {
  pending_admin_review: "Admin กำลังตรวจสอบคำขอของคุณ",
  open_for_saleng: "Admin ยืนยันแล้ว กำลังหาสาเล้งมารับงาน",
  pending_match_confirm: "Admin จับคู่สาเล้งให้แล้ว รอยืนยันรายการ",
  confirmed: "สาเล้งจะเข้ารับตามวันเวลาที่นัดไว้",
  on_the_way: "🛺 ซาเล้งกำลังเดินทางไปรับขยะ — เตรียมขยะไว้ได้เลย",
  completed: "เข้ารับขยะเรียบร้อยแล้ว ขอบคุณที่ช่วยรีไซเคิล",
};

// คำขอที่ Admin เคยมอบหมายซาเล้งแล้ว (admin_reviewed_at มีค่า) แต่การจับคู่ถูกยกเลิก (Admin ยกเลิก / ซาเล้งยกเลิกหรือปฏิเสธ)
// งานจะกลับมาเป็น pending_admin_review — บอกลูกค้าว่ากำลังหาซาเล้งใหม่ แทนข้อความของคำขอใหม่
function isRematching(data) {
  return !!data && data.status === "pending_admin_review" && !!data.admin_reviewed_at;
}

function statusHint(data) {
  if (isRematching(data)) return "กำลังหาซาเล้งใหม่ให้คุณ — Admin จะมอบหมายซาเล้งคนใหม่โดยเร็ว";
  return STATUS_HINT[progressKey(data)] || "";
}

const FINISHED_STATUSES = ["cancelled", "completed"];

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

function statusPillHtml(status) {
  return `<span class="status-pill ${escapeHtml(status)}">${escapeHtml(STATUS_LABEL[status] || status || "-")}</span>`;
}

// <ol> แถบ 5 ขั้น (รับ progressKey(data)) — สถานะ cancelled ไม่มีขั้นที่ตรงกัน จึงไม่ highlight ขั้นใดเลย
function progressStepsHtml(status) {
  const currentStep = PROGRESS_STEPS.findIndex((step) => step.statuses.includes(status));
  const steps = PROGRESS_STEPS.map((step, i) => {
    const done = i < currentStep || status === "completed";
    const state = done ? "done" : (i === currentStep ? "current" : "");
    return `<li class="progress-step ${state}"><span class="progress-dot">${done ? "✓" : i + 1}</span><span class="progress-label">${step.label}</span></li>`;
  }).join("");
  return `<ol class="progress-steps">${steps}</ol>`;
}

function detailUrl(requestId) {
  return `../request-detail/index.html?id=${encodeURIComponent(requestId)}`;
}

function chatUrl(requestId) {
  return `../chat/index.html?id=${encodeURIComponent(requestId)}`;
}

// ลบรูปถ่ายขยะที่แนบไว้ (request_photos) แล้วลบตัวคำขอ ใน batch เดียวกัน — ทำได้เฉพาะตอนยัง pending_admin_review ตาม rules
async function deleteRequestWithPhotos(requestId, uid) {
  const photoSnap = await db.collection("request_photos")
    .where("request_id", "==", requestId)
    .where("user_id", "==", uid)
    .get();
  const batch = db.batch();
  photoSnap.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(db.collection("pickup_requests").doc(requestId));
  await batch.commit();
}
