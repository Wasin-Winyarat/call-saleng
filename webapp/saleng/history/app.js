// ประวัติการรับงานของซาเล้ง — อ่านอย่างเดียว แก้ไขอะไรไม่ได้
// รายการ = คำขอที่ผูกกับซาเล้งคนนี้ (assigned_saleng_id) และจบแล้ว: เสร็จสิ้น / ยกเลิก (Admin ยกเลิกคำขอหลังมอบหมาย)
// งานที่ซาเล้งปฏิเสธ/ยกเลิกเอง ถูกล้าง assigned_saleng_id ไปแล้ว จึงไม่อยู่ในประวัตินี้
// ปิดไว้ = แสดงรหัสคำขอ + วันนัด + สถานะ / แตะขยาย = ชื่อลูกค้า ที่อยู่ รายการขยะ ใบเสร็จ (ไม่แสดงเบอร์โทรลูกค้า)

const historyList = document.getElementById("historyList");
const historySummary = document.getElementById("historySummary");
const toast = document.getElementById("toast");

const HISTORY_STATUSES = ["completed", "cancelled"];
const HISTORY_LABEL = { completed: "เสร็จสิ้น", cancelled: "ยกเลิก" };

let uid = null;
let jobs = [];
const expanded = new Set(); // id ที่ขยายอยู่ — เก็บในหน่วยความจำเท่านั้น (refresh/กลับมาหน้านี้แล้วย่อหมด)
const receipts = new Map(); // id → ข้อมูลใบเสร็จ (null = ไม่มี) โหลดตอนขยายครั้งแรก

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await auth.signOut();
  window.location.href = "../login/index.html";
});

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

auth.onAuthStateChanged(async (user) => {
  if (!user) {
    window.location.href = "../login/index.html";
    return;
  }
  uid = user.uid;
  try {
    const snap = await db.collection("saleng_accounts").doc(uid).get();
    if (!snap.exists) {
      historyList.innerHTML = '<div class="empty-note">บัญชีนี้ไม่ได้สมัครเป็นซาเล้ง</div>';
      return;
    }
    const profile = snap.data();
    document.getElementById("helloName").textContent = `สวัสดี ${profile.full_name}`;
    document.getElementById("areaText").textContent = `📍 ${(profile.service_sub_districts || []).join(" · ")} · ${profile.vehicle_plate || ""}`;
  } catch (err) {
    console.error(err);
  }

  db.collection("pickup_requests").where("assigned_saleng_id", "==", uid).onSnapshot((snap) => {
    jobs = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((j) => HISTORY_STATUSES.includes(j.status))
      .sort((a, b) => historyTime(b) - historyTime(a));
    render();
  }, (err) => {
    console.error(err);
    // ซาเล้งที่ยังไม่อนุมัติ/ถูกระงับ อ่านงานไม่ได้ตาม rules
    historyList.innerHTML = '<div class="empty-note">ดูประวัติไม่ได้ — บัญชียังไม่อนุมัติหรือถูกระงับ ติดต่อ Admin</div>';
  });
});

// เรียงล่าสุดก่อน: เวลาปิดงาน → วันนัด
function historyTime(job) {
  const ts = job.completed_at || job.admin_reviewed_at;
  if (ts && typeof ts.toDate === "function") return ts.toDate().getTime();
  return Date.parse(job.requested_date || "") || 0;
}

function render() {
  const done = jobs.filter((j) => j.status === "completed").length;
  historySummary.hidden = !jobs.length;
  historySummary.innerHTML = `ทั้งหมด <b>${jobs.length}</b> งาน · เสร็จสิ้น <b>${done}</b> · ยกเลิก <b>${jobs.length - done}</b>`;
  if (!jobs.length) {
    historyList.innerHTML = '<div class="empty-note">ยังไม่มีประวัติการรับงาน — งานที่ปิดแล้วจะขึ้นที่นี่</div>';
    return;
  }
  historyList.innerHTML = "";
  jobs.forEach((job) => historyList.appendChild(historyItem(job)));
}

function historyItem(job) {
  const item = document.createElement("div");
  item.className = "history-item";
  item.dataset.id = job.id;
  item.innerHTML = `
    <button type="button" class="history-head" aria-expanded="false">
      <span class="history-code">${requestCodeHtml(job.id, job)}</span>
      <span class="history-date">${escapeHtml(slotText(job))}</span>
      <span class="pill ${job.status === "completed" ? "ok" : "issue"}">${HISTORY_LABEL[job.status]}</span>
      <span class="history-chevron" aria-hidden="true">›</span>
    </button>
    <div class="history-detail" hidden></div>`;
  const head = item.querySelector(".history-head");
  const detail = item.querySelector(".history-detail");
  const setOpen = (open) => {
    item.classList.toggle("open", open);
    head.setAttribute("aria-expanded", open ? "true" : "false");
    detail.hidden = !open;
    if (open) {
      expanded.add(job.id);
      fillDetail(job, detail);
    } else {
      expanded.delete(job.id);
    }
  };
  head.addEventListener("click", () => setOpen(!item.classList.contains("open")));
  if (expanded.has(job.id)) setOpen(true);
  return item;
}

function fillDetail(job, detail) {
  detail.innerHTML = `
    <div class="job-contact-row"><b>ลูกค้า</b><span>${escapeHtml(job.contact_name || "-")}</span></div>
    <div class="job-contact-row"><b>ที่อยู่</b><span>${escapeHtml(job.address_text || "-")} · ${escapeHtml(formatArea(job))}${job.landmark ? ` (${escapeHtml(job.landmark)})` : ""}</span></div>
    <div class="job-contact-row"><b>ขยะ</b><span>${escapeHtml(wasteTypesText(job) || "-")} · ${escapeHtml(job.estimated_quantity_description || "-")}</span></div>
    ${job.status === "cancelled" ? `<div class="job-contact-row"><b>เหตุผล</b><span>${escapeHtml(job.cancel_reason || "-")}</span></div>` : ""}
    <div class="history-receipt"></div>`;
  const box = detail.querySelector(".history-receipt");
  if (job.status !== "completed") return;
  if (receipts.has(job.id)) {
    showReceipt(box, receipts.get(job.id));
    return;
  }
  box.innerHTML = '<div class="job-hint">กำลังโหลดใบเสร็จ...</div>';
  db.collection("receipts").doc(job.id).get()
    .then((snap) => { receipts.set(job.id, snap.exists ? snap.data() : null); })
    .catch((err) => { console.error(err); receipts.set(job.id, null); })
    .finally(() => showReceipt(box, receipts.get(job.id)));
}

function showReceipt(box, receipt) {
  if (!receipt) {
    box.innerHTML = '<div class="job-hint">ไม่มีใบเสร็จสำหรับงานนี้</div>';
    return;
  }
  box.innerHTML = receiptHtml(receipt, { escape: escapeHtml });
  const img = box.querySelector(".receipt-image");
  if (img) img.addEventListener("click", () => showPhoto(img.src));
}

// แตะรูปใบเสร็จ → ขยายเต็มจอ (browser ไม่ให้เปิด data: URL ในแท็บใหม่)
function showPhoto(url) {
  const zoom = document.createElement("div");
  zoom.className = "photo-zoom";
  const img = document.createElement("img");
  img.src = url;
  img.alt = "รูปใบเสร็จ";
  zoom.appendChild(img);
  zoom.addEventListener("click", () => zoom.remove());
  document.body.appendChild(zoom);
}

// กลับมาหน้านี้ด้วยปุ่ม back (คืนจาก back-forward cache) → ย่อทุกรายการ
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  expanded.clear();
  document.querySelectorAll(".photo-zoom").forEach((el) => el.remove());
  render();
});
