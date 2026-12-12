// ชื่อสถานะฝั่ง Admin ตาม flow ใหม่: คำขอใหม่ → มอบหมายซาเล้ง → กด Confirm (ฝั่งลูกค้าใช้ชื่อใน request-helpers.js)
// ปิด self-pick: งานเก่าที่ค้างใน open_for_saleng มอบหมายได้เหมือนคำขอใหม่ จึงใช้ชื่อเดียวกันและรวมอยู่แท็บเดียวกัน
const STATUS_LABEL = {
  pending_admin_review: "รอมอบหมายซาเล้ง",
  cancelled: "ยกเลิกแล้ว",
  open_for_saleng: SALENG_SELF_PICK_ENABLED ? "เปิดให้สาเล้งรับงาน" : "รอมอบหมายซาเล้ง",
  pending_match_confirm: "รอ Confirm",
  confirmed: "ยืนยันแล้ว",
  completed: "เสร็จสิ้น",
};

const filterRow = document.getElementById("filterRow");
const requestList = document.getElementById("requestList");
const toast = document.getElementById("toast");
const confirmModal = document.getElementById("confirmModal");
const modalTitle = document.getElementById("modalTitle");
const modalDesc = document.getElementById("modalDesc");
const modalConfirmBtn = document.getElementById("modalConfirmBtn");
const modalCancelBtn = document.getElementById("modalCancelBtn");
const modalReasonInput = document.getElementById("modalReasonInput");
const modalReasonDropdown = document.getElementById("modalReasonDropdown");
const modalDraftReasonBtn = document.getElementById("modalDraftReasonBtn");
const summarizeAllBtn = document.getElementById("summarizeAllBtn");
const summarizeAllResult = document.getElementById("summarizeAllResult");
const unreadSummary = document.getElementById("unreadSummary");
const requestSearch = document.getElementById("requestSearch");
const searchNote = document.getElementById("searchNote");

let currentAdminUid = null;
let currentAdminName = "";
// ?status= มาจากแท็บสถานะในหัวของหน้า admin อื่น (admin-shell.js) — "all" = ทั้งหมด
const statusParam = new URLSearchParams(window.location.search).get("status");
let currentFilter = statusParam === "all" ? "" : (statusParam && document.querySelector(`#filterRow .chip[data-status="${CSS.escape(statusParam)}"]`) ? statusParam : "pending_admin_review");
let unsubscribeRequests = null;
let pendingAction = null;
let lastLoadedRequests = [];
const openCards = new Set();
const chatCache = new Map(); // requestId → ข้อความทั้งหมดของคำขอนั้น (จาก listener เดียวของ chat_messages)
let adminSeen = null; // สถานะ "อ่านแล้ว" ของ admin คนนี้ (notify-helpers.js, แยกตาม uid)
const BASE_TITLE = document.title;

// ---------- AI helpers: สรุปข้อมูลคำขอ 1 รายการให้กระชับสำหรับ prompt ----------
function requestToAiContext(data) {
  return JSON.stringify({
    ผู้แจ้ง: data.contact_name,
    ประเภทขยะ: wasteTypesText(data),
    พื้นที่: formatArea(data),
    ที่อยู่: data.address_text,
    จุดสังเกต: data.landmark || "",
    ปริมาณโดยประมาณ: data.estimated_quantity_description || "",
    หมายเหตุจากผู้แจ้ง: data.notes || "",
    วันเวลานัด: `${data.requested_date || ""} ${data.time_slot || ""}`,
    สถานะ: STATUS_LABEL[data.status] || data.status,
  });
}

// ---------- บันทึกทุกครั้งที่เรียก AI ลง subcollection pickup_requests/{id}/aiLog (audit trail) ----------
// สำคัญ: ฟังก์ชันนี้ไม่แตะ field `status` ของคำขอเลย — สถานะจริงเปลี่ยนได้เฉพาะตอนคนกด "ยืนยัน" ใน modalConfirmBtn เท่านั้น
async function logAiCall(requestId, type, input, output) {
  try {
    await db.collection("pickup_requests").doc(requestId).collection("aiLog").add({
      type,
      input,
      output,
      model: getAiConfig().model,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.error("บันทึก aiLog ไม่สำเร็จ", err);
  }
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

// ---------- auth guard: ต้อง login และมี doc ใน admin_accounts ----------
auth.onAuthStateChanged(async (user) => {
  if (!user) {
    window.location.href = "../index.html";
    return;
  }

  try {
    const profileSnap = await db.collection("admin_accounts").doc(user.uid).get();
    if (!profileSnap.exists) {
      await auth.signOut();
      window.location.href = "../index.html";
      return;
    }

    currentAdminUid = user.uid;
    currentAdminName = profileSnap.data().full_name;
    renderAdminHeader({
      active: "requests",
      name: currentAdminName,
      onAiSettings: openAiSettings,
      onLogout: async () => {
        await auth.signOut();
        window.location.href = "../index.html";
      },
    });

    adminSeen = loadSeenState(currentAdminUid);
    loadFeeSettings(); // ค่าเรียกเก็บที่ Admin ตั้ง — ใช้คำนวณตอนบันทึกยอดขาย (sales-record.js)
    subscribeRequests();
    subscribeAllChats();
    subscribeSalengs(); // matching.js
    subscribeReceipts();
    subscribeSalengChats();
  } catch (err) {
    console.error(err);
    showToast("โหลดข้อมูล admin ไม่สำเร็จ", true);
  }
});

// ---------- filter chips ----------
filterRow.querySelectorAll(".chip").forEach((chip) => {
  chip.classList.toggle("active", chip.dataset.status === currentFilter);
  chip.addEventListener("click", () => {
    currentFilter = chip.dataset.status;
    filterRow.querySelectorAll(".chip").forEach((el) => {
      el.classList.toggle("active", el === chip);
      el.setAttribute("aria-selected", el === chip ? "true" : "false");
    });
    summarizeAllResult.hidden = true;
    requestSearch.value = ""; // กดแท็บสถานะ = เลิกค้นหา กลับมาดูตามสถานะ
    renderRequestList();
  });
});

// ---------- ค้นหา: รหัสคำขอ / ชื่อ / เบอร์ — ค้นจากทุกสถานะ (ไม่สนแท็บที่เลือก) ----------
requestSearch.addEventListener("input", renderRequestList);

function matchesRequestSearch(r, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (matchesRequestCode(r.id, q, r.data)) return true;
  const digits = q.replace(/[\s-]/g, "");
  if (/^\d+$/.test(digits) && String(r.data.contact_phone || "").replace(/[\s-]/g, "").includes(digits)) return true;
  return String(r.data.contact_name || "").toLowerCase().includes(q);
}

// ---------- AI: สรุปรายการคำขอที่กำลังแสดงอยู่ทั้งหมด ----------
summarizeAllBtn.addEventListener("click", async () => {
  if (!lastLoadedRequests.length) {
    showToast("ไม่มีรายการให้สรุปในหมวดนี้", true);
    return;
  }
  summarizeAllBtn.disabled = true;
  summarizeAllBtn.classList.add("btn-ai-loading");
  summarizeAllResult.hidden = false;
  summarizeAllResult.textContent = "กำลังสรุป...";
  try {
    const context = JSON.stringify(lastLoadedRequests.map(requestToAiContextRaw));
    const summary = await askAI(
      "คุณเป็นผู้ช่วย admin ของระบบเรียกรถซาเล้งเก็บขยะ จะได้รับ list คำขอเป็น JSON " +
      "ช่วยสรุปภาพรวมเป็นภาษาไทยแบบกระชับ (bullet สั้นๆ) เพื่อให้ admin ตัดสินใจตรวจสอบได้เร็วขึ้น " +
      "เน้นจำนวนรายการ พื้นที่ที่ซ้ำกันบ่อย และรายการที่มีปริมาณ/หมายเหตุน่าสังเกตเป็นพิเศษ อย่าแต่งข้อมูลที่ไม่มีใน JSON ตอบเป็นข้อความธรรมดา ห้ามใช้ markdown syntax เช่น ** หรือ #",
      context,
    );
    summarizeAllResult.textContent = summary;
  } catch (err) {
    console.error(err);
    summarizeAllResult.textContent = `สรุปไม่สำเร็จ: ${err.message}`;
  } finally {
    summarizeAllBtn.disabled = false;
    summarizeAllBtn.classList.remove("btn-ai-loading");
  }
});

function requestToAiContextRaw(data) {
  return {
    ผู้แจ้ง: data.contact_name,
    ประเภทขยะ: wasteTypesText(data),
    พื้นที่: formatArea(data),
    ปริมาณโดยประมาณ: data.estimated_quantity_description || "",
    หมายเหตุ: data.notes || "",
    วันเวลานัด: `${data.requested_date || ""} ${data.time_slot || ""}`,
  };
}

// ---------- request list (real-time) ----------
// ฟังคำขอทั้งหมดครั้งเดียว แล้วกรองตาม currentFilter ฝั่ง client — ได้ตัวเลขนับต่อสถานะบนแท็บด้วย
// และสลับแท็บได้ทันทีโดยไม่ต้องสร้าง listener ใหม่
let allRequests = []; // [{ id, data }] เรียงใหม่สุดก่อน

// ใบเสร็จทั้งหมด (receipts/{requestId}) — แสดงในรายละเอียดคำขอที่เสร็จสิ้น
const receiptsById = new Map();
function subscribeReceipts() {
  db.collection("receipts").onSnapshot((snap) => {
    receiptsById.clear();
    snap.docs.forEach((d) => receiptsById.set(d.id, d.data()));
    if (allRequests.length) renderRequestList();
  }, (err) => console.error("โหลดใบเสร็จไม่สำเร็จ", err));
}

// ?open=<request_id> (มาจากหน้ารายงาน) — สลับไปแท็บสถานะของคำขอนั้น เปิดการ์ด แล้วเลื่อนไปหา ทำครั้งเดียวตอนโหลดครั้งแรก
let deepLinkId = new URLSearchParams(window.location.search).get("open");
// ลบ ?open= ออกจาก URL ทันที — refresh แล้วการ์ดต้องย่อกลับหมด ไม่เปิดค้างตามลิงก์เดิม
if (deepLinkId) window.history.replaceState(null, "", window.location.pathname);

// refresh / เปลี่ยนหน้าแล้วกด back → การ์ดทุกใบย่อกลับ (browser อาจคืนหน้าเดิมจาก back-forward cache
// พร้อมการ์ดที่ขยายค้างไว้ — event pageshow.persisted บอกว่าเป็นหน้าที่คืนมาจาก cache)
function collapseAllCards() {
  openCards.clear();
  if (typeof salesDrafts !== "undefined") salesDrafts.clear(); // sales-record.js
  document.querySelectorAll(".request-card.open, .datetime-form.open").forEach((el) => el.classList.remove("open"));
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) collapseAllCards();
});

function applyDeepLink() {
  if (!deepLinkId) return null;
  const id = deepLinkId;
  deepLinkId = null;
  const target = allRequests.find((r) => r.id === id);
  if (!target) {
    showToast("ไม่พบคำขอที่เปิดจากรายงาน", true);
    return null;
  }
  currentFilter = target.data.status;
  filterRow.querySelectorAll(".chip").forEach((el) => {
    const active = el.dataset.status === currentFilter;
    el.classList.toggle("active", active);
    el.setAttribute("aria-selected", active ? "true" : "false");
  });
  openCards.add(id);
  return id;
}

function subscribeRequests() {
  if (unsubscribeRequests) unsubscribeRequests();

  unsubscribeRequests = db.collection("pickup_requests").orderBy("created_at", "desc").onSnapshot(
    (snapshot) => {
      summarizeAllResult.hidden = true;
      allRequests = snapshot.docs.map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }));
      const linkedId = applyDeepLink();
      renderStatusCounts();
      renderRequestList();
      updateChatBadges(); // แถบสรุป (เช่น ซาเล้งตีกลับ) ต้องอัปเดตแม้แท็บที่เปิดอยู่ไม่มีการ์ด
      if (linkedId) {
        const card = requestList.querySelector(`.request-card[data-id="${CSS.escape(linkedId)}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
        renderChat(linkedId);
        renderSalengChat(linkedId);
      }
    },
    (err) => {
      console.error(err);
      requestList.innerHTML = `<div class="empty-note">โหลดรายการไม่สำเร็จ (${err.code === "permission-denied" ? "บัญชีนี้ไม่มีสิทธิ์ admin" : "ลองรีเฟรชหน้าใหม่"})</div>`;
    },
  );
}

// สถานะที่อยู่ในแท็บนั้น — ปิด self-pick: แท็บ "รอมอบหมายซาเล้ง" รวมงานเก่าที่ค้างใน open_for_saleng ด้วย
function tabStatuses(status) {
  if (status === "pending_admin_review" && !SALENG_SELF_PICK_ENABLED) return ["pending_admin_review", "open_for_saleng"];
  return [status];
}

function renderStatusCounts() {
  filterRow.querySelectorAll(".chip-count").forEach((el) => {
    const status = el.dataset.count;
    const count = status ? allRequests.filter((r) => tabStatuses(status).includes(r.data.status)).length : allRequests.length;
    el.textContent = count;
    // ปิด self-pick: ไม่มีแท็บ "เปิดให้สาเล้งรับงาน" (งานเก่าในสถานะนี้อยู่ในแท็บ "รอมอบหมายซาเล้ง")
    if (status === "open_for_saleng") el.closest(".chip").hidden = !SALENG_SELF_PICK_ENABLED;
    // มอบหมาย = ยืนยันทันที — แท็บ "รอ Confirm" เหลือไว้เฉพาะงานเก่า/งานที่ซาเล้งกดรับเอง (ซ่อนเมื่อไม่มี และไม่ได้เลือกอยู่)
    if (status === "pending_match_confirm") el.closest(".chip").hidden = count === 0 && currentFilter !== status;
  });
}

function renderRequestList() {
  const query = requestSearch.value.trim();
  const visible = query
    ? allRequests.filter((r) => matchesRequestSearch(r, query))
    : (currentFilter ? allRequests.filter((r) => tabStatuses(currentFilter).includes(r.data.status)) : allRequests);
  filterRow.classList.toggle("searching", !!query);
  searchNote.hidden = !query;
  searchNote.textContent = query ? `ผลการค้นหาจากทุกสถานะ: ${visible.length} รายการ — ลบคำค้นหรือกดแท็บสถานะเพื่อกลับ` : "";
  lastLoadedRequests = visible.map((r) => r.data);
  if (!visible.length) {
    requestList.innerHTML = `<div class="empty-note">${query ? "ไม่พบคำขอที่ตรงกับคำค้น" : "ไม่มีคำขอในหมวดนี้"}</div>`;
    return;
  }
  requestList.innerHTML = "";
  visible.forEach((r) => requestList.appendChild(renderRequestCard(r.id, r.data)));
}

function renderRequestCard(id, data) {
  const card = document.createElement("div");
  card.className = "request-card";
  card.dataset.id = id;
  if (openCards.has(id)) card.classList.add("open");

  const header = document.createElement("div");
  header.className = "request-card-header";

  const thumb = document.createElement("div");
  thumb.className = "request-card-thumb";
  if (data.photo_urls && data.photo_urls.length) {
    const img = document.createElement("img");
    img.src = data.photo_urls[0];
    thumb.appendChild(img);
  } else {
    thumb.textContent = "♻️";
  }

  const headerBody = document.createElement("div");
  headerBody.className = "request-card-header-body";
  headerBody.innerHTML = `
    <div class="request-card-title">${requestCodeHtml(id, data)} ${escapeHtml(data.contact_name)} · ${escapeHtml(data.contact_phone)}</div>
    <div class="request-card-meta">${escapeHtml(wasteTypesText(data))} · ${escapeHtml(formatArea(data))} · นัด ${escapeHtml(data.requested_date)} ${escapeHtml(data.time_slot)}</div>
    ${data.status === "cancelled" ? `<div class="cancel-preview">❌ ${escapeHtml(data.cancel_reason || "ไม่ได้ระบุเหตุผล")}</div>` : ""}
    <div class="status-row">
      <div class="status-pill ${data.status}">${STATUS_LABEL[data.status] || data.status}</div>
      ${matchWarningsHtml(data)}
    </div>
  `;

  const chevron = document.createElement("div");
  chevron.className = "request-card-chevron";
  chevron.textContent = "›";

  header.appendChild(thumb);
  header.appendChild(headerBody);
  header.appendChild(chevron);
  header.addEventListener("click", () => {
    card.classList.toggle("open");
    if (card.classList.contains("open")) {
      openCards.add(id);
      renderChat(id);
      renderSalengChat(id);
    } else {
      openCards.delete(id);
    }
  });

  // ป้ายแดงมุมบนซ้ายของการ์ด: ข้อความใหม่จากลูกค้า / ซาเล้ง (updateChatBadges เติมตัวเลข แล้วซ่อนแถบถ้าไม่มี)
  const alerts = document.createElement("div");
  alerts.className = "card-alerts";
  alerts.id = `card-alerts-${id}`;
  alerts.hidden = true;
  alerts.innerHTML = `
    <span class="chat-unread" id="chat-unread-${id}" hidden></span>
    <span class="chat-unread saleng" id="saleng-unread-${id}" hidden></span>`;

  card.appendChild(alerts);
  card.appendChild(header);
  card.appendChild(buildDetail(id, data));

  // วาดแชท/badge จาก cache ทันทีหลังการ์ดเข้า DOM (การ์ดถูกสร้างใหม่ทุกครั้งที่รายการคำขอเปลี่ยน)
  setTimeout(() => {
    if (openCards.has(id)) {
      renderChat(id);
      renderSalengChat(id);
    }
    updateChatBadges();
  }, 0);

  return card;
}

function buildDetail(id, data) {
  const detail = document.createElement("div");
  detail.className = "request-card-detail";

  const photosHtml = (data.photo_urls || []).length
    ? `<div class="photo-row">${data.photo_urls.map((url) => `<div class="photo-thumb"><img src="${url}"></div>`).join("")}</div>`
    : "";

  detail.innerHTML = `
    ${data.status === "cancelled" ? cancelInfoHtml(data) : ""}
    ${salengReturnHtml(data)}
    <div class="detail-row"><b>รหัสคำขอ:</b> ${requestCodeHtml(id, data)}</div>
    <div class="detail-row"><b>ที่อยู่:</b> ${escapeHtml(data.address_text)} · ${escapeHtml(formatArea(data))} ${data.landmark ? `(${escapeHtml(data.landmark)})` : ""}</div>
    <div class="detail-row"><b>ปริมาณโดยประมาณ:</b> ${escapeHtml(data.estimated_quantity_description)}</div>
    ${data.notes ? `<div class="detail-row"><b>หมายเหตุ:</b> ${escapeHtml(data.notes)}</div>` : ""}
    ${photosHtml}
    ${data.status === "completed" ? (receiptsById.has(id) ? receiptHtml(receiptsById.get(id), { escape: escapeHtml }) : '<div class="detail-row text-secondary">ไม่มีใบเสร็จสำหรับงานนี้</div>') : ""}
  `;
  detail.appendChild(buildRequestPhotos(id, data));
  if (data.status === "completed") detail.appendChild(buildSalesRecord(id, data)); // sales-record.js

  detail.appendChild(buildSummarizeOne(id, data));

  // คำขอใหม่: เลือกซาเล้งในส่วน "มอบหมายซาเล้ง" (matching.js) แล้วกด Confirm หลังจับคู่ — ปุ่มที่นี่เหลือ Reject
  // ("เปิดให้ซาเล้งรับเอง" แสดงเฉพาะเมื่อเปิด SALENG_SELF_PICK_ENABLED ใน saleng-helpers.js)
  let rejectRow = null;
  // ซาเล้งแจ้งปัญหาหน้างาน (ลูกค้าไม่อยู่/ไม่มีขยะ): Admin ยกเลิกคำขอได้จากสถานะ confirmed ด้วย
  if (data.status === "confirmed" && data.site_issue_reason) {
    rejectRow = document.createElement("div");
    rejectRow.className = "action-row";
    rejectRow.innerHTML = '<button type="button" class="btn btn-danger" data-action="reject">ยกเลิกคำขอ (ตามที่ซาเล้งแจ้ง)</button>';
    rejectRow.querySelector('[data-action="reject"]').addEventListener("click", () => {
      openActionModal(id, "reject", data);
      modalReasonInput.value = `ซาเล้งแจ้งว่า${data.site_issue_reason}`;
      modalReasonInput.dispatchEvent(new Event("input")); // เปิดปุ่มยืนยัน (ต้องมีเหตุผล)
    });
  } else if (data.status === "pending_admin_review") {
    rejectRow = document.createElement("div");
    rejectRow.className = "action-row";
    rejectRow.innerHTML = `
      ${SALENG_SELF_PICK_ENABLED ? '<button type="button" class="btn btn-secondary" data-action="confirm">เปิดให้ซาเล้งรับเอง</button>' : ""}
      <button type="button" class="btn btn-danger" data-action="reject">ปฏิเสธคำขอ (Reject)</button>
    `;
    const openBtn = rejectRow.querySelector('[data-action="confirm"]');
    if (openBtn) openBtn.addEventListener("click", () => openActionModal(id, "confirm", data));
    rejectRow.querySelector('[data-action="reject"]').addEventListener("click", () => openActionModal(id, "reject", data));
  }

  // แก้ไขวัน-เวลานัดรับ: admin ทำได้ทันทีโดยไม่เปลี่ยน status ตาม business rule (ยกเว้นงานที่จบไปแล้ว)
  if (data.status !== "cancelled" && data.status !== "completed") {
    detail.appendChild(buildDateTimeEditor(id, data));
  }

  detail.appendChild(buildMatchSection(id, data)); // matching.js
  if (rejectRow) detail.appendChild(rejectRow);
  // งานที่เสร็จแล้วไม่มีแชท (ทั้งกับลูกค้าและซาเล้ง) — ไม่นับข้อความใหม่ของงานนั้นด้วย (updateChatBadges)
  if (data.status !== "completed") detail.appendChild(buildChatSection(id));
  return detail;
}

// ---------- กล่องสรุปการยกเลิก: เหตุผล ใครยกเลิก เมื่อไหร่ (แสดงบนสุดของการ์ดที่ยกเลิกแล้ว) ----------
const CANCELLED_BY_LABEL = { admin: "Admin", user: "ลูกค้า", saleng: "ซาเล้ง" };

function formatTs(ts) {
  const d = ts && typeof ts.toDate === "function" ? ts.toDate() : null;
  return d ? d.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }) : "";
}

function cancelInfoHtml(data) {
  const by = CANCELLED_BY_LABEL[data.cancelled_by] || data.cancelled_by || "";
  const when = formatTs(data.cancelled_at);
  const meta = [by && `ยกเลิกโดย ${by}`, when].filter(Boolean).join(" · ");
  return `
    <div class="cancel-box">
      <div class="cancel-box-title">❌ คำขอนี้ถูกยกเลิก</div>
      <div><b>เหตุผล:</b> ${escapeHtml(data.cancel_reason || "ไม่ได้ระบุเหตุผล")}</div>
      ${meta ? `<div class="cancel-box-meta">${escapeHtml(meta)}</div>` : ""}
    </div>`;
}

// ---------- รูปถ่ายขยะที่ user แนบ (request_photos, base64 data URL) ----------
// กรองเฉพาะรูปที่ user_id ตรงกับเจ้าของคำขอ — rule ฝั่ง create ไม่ได้เช็ก ownership ของ request_id ผ่าน get()
// (ดูหมายเหตุใน firestore.rules) จึงกันไม่ให้รูปที่ user อื่นแนบผิด request_id มาโผล่ในคำขอนี้
function buildRequestPhotos(id, data) {
  const row = document.createElement("div");
  row.className = "photo-row";
  row.style.display = "none";

  db.collection("request_photos").where("request_id", "==", id).get()
    .then((snap) => {
      const docs = snap.docs
        .map((doc) => doc.data())
        .filter((photo) => photo.user_id === data.user_id && SAFE_IMAGE_DATA.test(photo.image_data || ""))
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
      if (!docs.length) return;

      docs.forEach((photo, index) => {
        const thumb = document.createElement("button");
        thumb.type = "button";
        thumb.className = "photo-thumb";
        thumb.innerHTML = `<img src="${photo.image_data}" alt="รูปถ่ายขยะ ${index + 1}">`;
        thumb.addEventListener("click", () => openPhotoViewer(photo.image_data));
        row.appendChild(thumb);
      });
      row.style.display = "";
    })
    .catch((err) => console.error("โหลดรูปถ่ายขยะไม่สำเร็จ", err));

  return row;
}

function openPhotoViewer(src) {
  const overlay = document.createElement("div");
  overlay.className = "photo-viewer";
  overlay.innerHTML = `<img src="${src}" alt="รูปถ่ายขยะ">`;
  overlay.addEventListener("click", () => overlay.remove());
  document.body.appendChild(overlay);
}

// ---------- แสดงผลสรุปของ AI แบบแยกบรรทัด "หัวข้อ: ค่า" ----------
function renderSummaryLines(container, text) {
  container.innerHTML = "";
  const lines = (text || "").split("\n").map((l) => l.trim()).filter(Boolean);

  if (!lines.length) {
    container.textContent = text;
    return;
  }

  lines.forEach((line) => {
    const row = document.createElement("div");
    row.className = "ai-summary-line";
    const sepIdx = line.indexOf(":");
    if (sepIdx > -1) {
      const label = line.slice(0, sepIdx).trim();
      const value = line.slice(sepIdx + 1).trim();
      row.innerHTML = `<span class="ai-summary-label">${escapeHtml(label)}</span>${escapeHtml(value)}`;
    } else {
      row.textContent = line;
    }
    container.appendChild(row);
  });
}

// ---------- AI: สรุปคำร้องรายการเดียว ----------
// ผลลัพธ์เก็บที่ field `aiSuggestion` ของ pickup_requests/{id} (แคชไว้แสดงซ้ำได้โดยไม่ต้อง gen ใหม่)
// ทุกครั้งที่เรียก AI จะถูก log ไว้ที่ subcollection pickup_requests/{id}/aiLog ด้วย (ดู logAiCall)
// หมายเหตุ: ไม่แตะ field `status` เด็ดขาด — สถานะจริงเปลี่ยนได้เฉพาะตอนคนกด "ยืนยัน" เท่านั้น
function buildSummarizeOne(id, data) {
  const wrap = document.createElement("div");
  wrap.className = "ai-summary-row";
  wrap.innerHTML = `
    <button type="button" class="btn btn-secondary ai-summarize-btn">🤖 สรุปคำร้องนี้</button>
    <div class="ai-output" hidden></div>
  `;

  const btn = wrap.querySelector(".ai-summarize-btn");
  const output = wrap.querySelector(".ai-output");

  if (data.aiSuggestion) {
    output.hidden = false;
    renderSummaryLines(output, data.aiSuggestion);
  }

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.classList.add("btn-ai-loading");
    output.hidden = false;
    output.textContent = "กำลังสรุป...";
    const input = requestToAiContext(data);
    try {
      const summary = await askAI(
        "คุณเป็นผู้ช่วย admin ของระบบเรียกรถซาเล้งเก็บขยะ จะได้รับข้อมูลคำขอ 1 รายการเป็น JSON " +
        "จัดเรียงข้อมูลสำคัญให้ admin อ่านได้เร็ว โดยตอบกลับเป็นบรรทัดแยกทีละหัวข้อ รูปแบบ \"หัวข้อ: ค่า\" หนึ่งบรรทัดต่อหนึ่งหัวข้อเท่านั้น เช่น\n" +
        "พื้นที่: รอบเวียง\n" +
        "ประเภทขยะ: กระดาษ, พลาสติก\n" +
        "ปริมาณ: ปานกลาง (5-15 กก.)\n" +
        "ปิดท้ายด้วยบรรทัด \"ข้อสังเกต: ...\" สั้นๆ ถ้ามีสิ่งที่ admin ควรระวังก่อนตัดสินใจ confirm/reject (ถ้าไม่มีให้เขียน \"ข้อสังเกต: ไม่มี\") " +
        "ใช้เฉพาะข้อมูลที่มีใน JSON ห้ามใช้ markdown syntax เช่น ** หรือ # และห้ามเขียนเป็นย่อหน้าต่อเนื่อง",
        input,
      );
      renderSummaryLines(output, summary);

      try {
        await db.collection("pickup_requests").doc(id).update({ aiSuggestion: summary });
      } catch (saveErr) {
        console.error("บันทึก aiSuggestion ไม่สำเร็จ", saveErr);
      }
      await logAiCall(id, "summary", input, summary);
    } catch (err) {
      console.error(err);
      output.textContent = `สรุปไม่สำเร็จ: ${err.message}`;
    } finally {
      btn.disabled = false;
      btn.classList.remove("btn-ai-loading");
    }
  });

  return wrap;
}

// ---------- แก้ไขวัน-เวลานัดรับ (ไม่เปลี่ยนสถานะคำขอ) ----------
function buildDateTimeEditor(id, data) {
  const wrap = document.createElement("div");
  wrap.className = "datetime-editor";
  wrap.innerHTML = `
    <button type="button" class="btn btn-secondary datetime-toggle">🗓️ แก้ไขวัน-เวลานัดรับ</button>
    <div class="datetime-form">
      <input type="date" class="dt-date" value="${data.requested_date || ""}">
      <div class="datetime-slot-row">
        <label><input type="radio" name="dt-slot-${id}" class="dt-slot" value="08:00-13:00" ${data.time_slot === "08:00-13:00" ? "checked" : ""}> 08:00–13:00</label>
        <label><input type="radio" name="dt-slot-${id}" class="dt-slot" value="13:00-18:00" ${data.time_slot === "13:00-18:00" ? "checked" : ""}> 13:00–18:00</label>
      </div>
      <div class="action-row">
        <button type="button" class="btn btn-primary dt-save">บันทึก</button>
        <button type="button" class="btn btn-secondary dt-cancel">ปิด</button>
      </div>
    </div>
  `;

  const form = wrap.querySelector(".datetime-form");
  wrap.querySelector(".datetime-toggle").addEventListener("click", () => form.classList.toggle("open"));
  wrap.querySelector(".dt-cancel").addEventListener("click", () => form.classList.remove("open"));

  wrap.querySelector(".dt-save").addEventListener("click", async () => {
    const newDate = wrap.querySelector(".dt-date").value;
    const slotInput = wrap.querySelector(".dt-slot:checked");
    if (!newDate || !slotInput) {
      showToast("กรุณาเลือกวันที่และช่วงเวลาให้ครบ", true);
      return;
    }
    try {
      // งานที่ยืนยันแล้ว: นัดใหม่ = ซาเล้งต้องกดรับทราบเวลาใหม่อีกครั้ง และล้างป้ายกำลังไปรับ/แจ้งปัญหาหน้างาน
      const changed = newDate !== data.requested_date || slotInput.value !== data.time_slot;
      await db.collection("pickup_requests").doc(id).update({
        requested_date: newDate,
        time_slot: slotInput.value,
        ...(changed && data.status === "confirmed" ? CLEARED_PROGRESS : {}),
      });
      showToast("บันทึกวัน-เวลาใหม่แล้ว");
      form.classList.remove("open");
    } catch (err) {
      console.error(err);
      showToast("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", true);
    }
  });

  return wrap;
}

// ---------- confirm / reject (reject = ยกเลิกคำขอ ต้องกรอกเหตุผลก่อนเสมอ) modal ----------
function openActionModal(requestId, action, data) {
  pendingAction = { requestId, action, data };
  modalReasonInput.value = "";
  modalReasonDropdown.value = "";
  if (action === "confirm") {
    modalTitle.textContent = `ยืนยัน Confirm คำขอ ${requestCode(requestId, data)}?`;
    modalDesc.textContent = "สถานะจะเปลี่ยนเป็น \"เปิดให้สาเล้งรับงาน\" ทันที";
    modalReasonDropdown.style.display = "none";
    modalReasonInput.style.display = "none";
    modalDraftReasonBtn.style.display = "none";
  } else {
    modalTitle.textContent = `ปฏิเสธคำขอ ${requestCode(requestId, data)}?`;
    modalDesc.textContent = "สถานะจะเปลี่ยนเป็น \"ยกเลิกแล้ว\" ทันที — ต้องระบุเหตุผลก่อนจึงจะยืนยันได้ (ลูกค้าจะเห็นเหตุผลนี้ และดูย้อนหลังได้ในแท็บ \"ยกเลิกแล้ว\")";
    modalReasonDropdown.style.display = "block";
    modalReasonInput.style.display = "block";
    modalDraftReasonBtn.style.display = "flex";
  }
  updateModalConfirmState();
  confirmModal.classList.add("open");
}

async function draftReasonFromSeed(seed) {
  if (!pendingAction || !pendingAction.data) return;
  if (!seed) {
    showToast("พิมพ์เหตุผลคร่าวๆ ในช่องก่อน (เช่น \"ที่อยู่นอกเขตบริการ\") แล้วกดปุ่มนี้เพื่อให้ AI ช่วยเรียบเรียงให้สุภาพ", true);
    return;
  }

  modalDraftReasonBtn.disabled = true;
  modalDraftReasonBtn.classList.add("btn-ai-loading");
  const originalLabel = modalDraftReasonBtn.textContent;
  modalDraftReasonBtn.textContent = "กำลังเรียบเรียง...";
  const input = JSON.stringify({
    เหตุผลที่_admin_พิมพ์มา: seed,
    ข้อมูลคำขอ: JSON.parse(requestToAiContext(pendingAction.data)),
  });
  try {
    const drafted = await askAI(
      "คุณช่วย admin เรียบเรียงเหตุผลการยกเลิกคำขอเรียกรถซาเล้งที่ admin พิมพ์มาแบบคร่าวๆ ให้เป็นประโยคสุภาพสมบูรณ์ 1 ประโยคภาษาไทย สำหรับส่งแจ้งลูกค้าโดยตรง " +
      "ห้ามเพิ่มเหตุผลอื่นหรือรายละเอียดใดๆ ที่ admin ไม่ได้พิมพ์มา ห้ามเดาสาเหตุเอง หน้าที่ของคุณคือปรับสำนวนให้สุภาพ+กระชับเท่านั้น ไม่ใช่คิดเหตุผลใหม่ " +
      "ข้อมูลคำขอที่แนบมาให้ใช้แค่เพื่ออ้างอิงชื่อ/บริบทเท่านั้น ห้ามหยิบมาเป็นเหตุผลเพิ่มเติมเอง " +
      "ตอบกลับเฉพาะประโยคเหตุผล ห้ามมีคำอธิบายอื่นปน ตอบเป็นข้อความธรรมดา ห้ามใช้ markdown syntax เช่น ** หรือ #",
      input,
    );
    modalReasonInput.value = drafted;
    await logAiCall(pendingAction.requestId, "cancel_reason", input, drafted);
    updateModalConfirmState();
  } catch (err) {
    console.error(err);
    showToast(`เรียบเรียงเหตุผลไม่สำเร็จ: ${err.message}`, true);
  } finally {
    modalDraftReasonBtn.disabled = false;
    modalDraftReasonBtn.classList.remove("btn-ai-loading");
    modalDraftReasonBtn.textContent = originalLabel;
  }
}

modalDraftReasonBtn.addEventListener("click", () => draftReasonFromSeed(modalReasonInput.value.trim()));

// ข้อความสำเร็จรูปสำหรับสาเหตุที่พบบ่อย — ใส่ตรงๆ ไม่เรียก AI (เร็วกว่า และไม่เสี่ยง AI แต่งเกิน)
const REASON_TEMPLATES = {
  "ที่อยู่นอกเขตพื้นที่ให้บริการ": "ขออภัยค่ะ ที่อยู่ที่ท่านแจ้งอยู่นอกเขตพื้นที่ที่เราให้บริการในขณะนี้ ทางเราจึงไม่สามารถดำเนินการตามคำขอนี้ได้",
  "ติดต่อลูกค้าไม่ได้ หรือเบอร์โทรไม่ถูกต้อง": "ขออภัยค่ะ เจ้าหน้าที่ไม่สามารถติดต่อท่านตามเบอร์โทรศัพท์ที่แจ้งไว้ได้ จึงขอยกเลิกคำขอนี้",
  "ข้อมูลคำขอไม่ครบถ้วนหรือไม่ชัดเจน": "ขออภัยค่ะ ข้อมูลในคำขอของท่านไม่ครบถ้วน ทางเราจึงไม่สามารถดำเนินการต่อได้ในขณะนี้",
  "ลูกค้าแจ้งขอยกเลิกเอง": "ยกเลิกคำขอนี้ตามที่ลูกค้าแจ้งความประสงค์ขอยกเลิกด้วยตนเอง",
  "คำขอนี้ซ้ำกับคำขออื่นของลูกค้าคนเดียวกัน": "คำขอนี้ซ้ำกับคำขออื่นของท่านที่มีอยู่แล้วในระบบ จึงขอยกเลิกรายการนี้",
  "ช่วงเวลานัดหมายไม่สามารถให้บริการได้": "ขออภัยค่ะ ช่วงเวลาที่ท่านนัดหมายไม่สามารถให้บริการได้ในขณะนี้ จึงขอยกเลิกคำขอนี้",
};

modalReasonDropdown.addEventListener("change", () => {
  const picked = modalReasonDropdown.value;
  modalReasonDropdown.value = "";
  if (!picked) return;
  modalReasonInput.value = REASON_TEMPLATES[picked] || picked;
  updateModalConfirmState();
});

function updateModalConfirmState() {
  const needsReason = pendingAction && pendingAction.action === "reject";
  modalConfirmBtn.disabled = needsReason && !modalReasonInput.value.trim();
}

modalReasonInput.addEventListener("input", updateModalConfirmState);

modalCancelBtn.addEventListener("click", () => {
  confirmModal.classList.remove("open");
  pendingAction = null;
});

modalConfirmBtn.addEventListener("click", async () => {
  if (!pendingAction) return;
  const { requestId, action, data } = pendingAction;
  const reason = modalReasonInput.value.trim();

  if (action === "reject" && !reason) {
    showToast("กรุณากรอกเหตุผลก่อนยืนยัน", true);
    return;
  }

  try {
    const updateData = {
      status: action === "confirm" ? "open_for_saleng" : "cancelled",
      admin_reviewed_at: firebase.firestore.FieldValue.serverTimestamp(),
      admin_reviewed_by: currentAdminUid,
    };
    if (action === "confirm") updateData.opened_at = firebase.firestore.FieldValue.serverTimestamp();
    if (action === "reject") {
      updateData.cancelled_at = firebase.firestore.FieldValue.serverTimestamp();
      updateData.cancelled_by = "admin";
      updateData.cancel_reason = reason;
    }

    // status เปลี่ยนที่นี่ (อนุมัติ/ปฏิเสธคำขอ) และใน matching.js (มอบหมาย/ยืนยัน/ยกเลิกการจับคู่) — ทุกจุดเกิดจากคนกดปุ่มเท่านั้น ไม่มี AI call ใดแตะ field นี้
    // ยกเลิกคำขอที่มีซาเล้งถืออยู่ (กรณีแจ้งปัญหาหน้างาน): ปิดรอบจับคู่ด้วย — ไม่นับสถิติยกเลิกของซาเล้ง
    const batch = db.batch();
    batch.update(db.collection("pickup_requests").doc(requestId), updateData);
    if (action === "reject" && data.status === "confirmed" && data.active_match_id) {
      batch.update(db.collection("request_matches").doc(data.active_match_id), {
        match_status: "cancelled",
        ended_by: "admin",
        end_reason: reason,
        ended_at: firebase.firestore.FieldValue.serverTimestamp(),
        cancelled_after_confirm: false,
      });
    }
    await batch.commit();
    showToast(action === "confirm" ? `Confirm ${requestCode(requestId, data)} สำเร็จ` : `ปฏิเสธ ${requestCode(requestId, data)} แล้ว — ดูได้ในแท็บ "ยกเลิกแล้ว"`);
  } catch (err) {
    console.error(err);
    showToast("ทำรายการไม่สำเร็จ — สถานะคำขออาจเปลี่ยนไปแล้ว ลองรีเฟรชหน้าแล้วทำใหม่", true);
  } finally {
    confirmModal.classList.remove("open");
    pendingAction = null;
  }
});

// ---------- chat thread ต่อคำขอ (chat_messages, sender_role: "admin") ----------
function buildChatSection(requestId) {
  const wrap = document.createElement("div");
  wrap.className = "chat-section";
  wrap.innerHTML = `
    <div class="chat-section-title">💬 ข้อความกับลูกค้า</div>
    <div class="chat-messages" id="chat-messages-${requestId}">
      <div class="chat-empty">ยังไม่มีข้อความ</div>
    </div>
    <div class="chat-input-row">
      <input type="text" id="chat-input-${requestId}" placeholder="พิมพ์ข้อความถึงลูกค้า...">
      <button type="button" id="chat-send-${requestId}">ส่ง</button>
    </div>
  `;

  const sendMessage = async () => {
    const input = document.getElementById(`chat-input-${requestId}`);
    const text = input.value.trim();
    if (!text || !currentAdminUid) return;
    input.value = "";
    try {
      await db.collection("chat_messages").doc().set({
        request_id: requestId,
        sender_role: "admin",
        sender_id: currentAdminUid,
        message_text: text,
        sent_at: firebase.firestore.FieldValue.serverTimestamp(),
      });
    } catch (err) {
      console.error(err);
      showToast("ส่งข้อความไม่สำเร็จ", true);
    }
  };

  wrap.querySelector(`#chat-send-${requestId}`).addEventListener("click", sendMessage);
  wrap.querySelector(`#chat-input-${requestId}`).addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMessage();
  });

  return wrap;
}

// ---------- ข้อความทั้งหมด (listener เดียว) → แสดงในการ์ดที่เปิดอยู่ + badge ข้อความใหม่จากลูกค้า ----------
function subscribeAllChats() {
  db.collection("chat_messages")
    .orderBy("sent_at", "asc")
    .onSnapshot((snapshot) => {
      chatCache.clear();
      snapshot.forEach((docSnap) => {
        const msg = docSnap.data();
        if (!chatCache.has(msg.request_id)) chatCache.set(msg.request_id, []);
        chatCache.get(msg.request_id).push(msg);
      });
      openCards.forEach((id) => renderChat(id));
      updateChatBadges();
    }, (err) => console.error("โหลดแชทไม่สำเร็จ", err));
}

function renderChat(requestId) {
  const container = document.getElementById(`chat-messages-${requestId}`);
  const messages = chatCache.get(requestId) || [];

  // เปิดการ์ดดูแชทอยู่ = อ่านข้อความของคำขอนี้แล้ว
  if (adminSeen && messages.length) {
    adminSeen.chat[requestId] = Math.max(adminSeen.chat[requestId] || 0, latestMessageMillis(messages));
    saveSeenState(currentAdminUid, adminSeen);
  }
  updateChatBadges();

  if (!container) return;
  if (!messages.length) {
    container.innerHTML = '<div class="chat-empty">ยังไม่มีข้อความ</div>';
    return;
  }

  container.innerHTML = "";
  messages.forEach((msg) => {
    const isMine = msg.sender_role === "admin";
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${isMine ? "mine" : "theirs"}`;
    bubble.innerHTML = `<div class="who">${isMine ? "คุณ (Admin)" : "ลูกค้า"}</div>${escapeHtml(msg.message_text)}`;
    container.appendChild(bubble);
  });
  container.scrollTop = container.scrollHeight;
}

// badge ต่อการ์ด + แถบสรุปรวมด้านบน (นับทุกคำขอ ไม่ใช่เฉพาะที่ผ่าน filter) + ตัวเลขในชื่อแท็บ
function updateChatBadges() {
  if (!adminSeen) return;
  let total = 0;
  let requestsWithNew = 0;
  const completedIds = new Set(allRequests.filter((r) => r.data.status === "completed").map((r) => r.id));
  chatCache.forEach((messages, requestId) => {
    const unread = completedIds.has(requestId) ? 0 : countUnreadMessages(adminSeen, requestId, messages, "user");
    if (unread) {
      total += unread;
      requestsWithNew++;
    }
    const badge = document.getElementById(`chat-unread-${requestId}`);
    if (badge) {
      badge.textContent = `💬 ข้อความใหม่จากลูกค้า (${unread})`;
      badge.hidden = unread === 0;
    }
  });

  // ข้อความใหม่จากซาเล้ง (matching.js) — badge แยกสีบนการ์ดเดียวกัน
  let salengTotal = 0;
  allRequests.forEach(({ id, data }) => {
    const unread = data.status === "completed" ? 0 : salengUnread(id);
    salengTotal += unread;
    const badge = document.getElementById(`saleng-unread-${id}`);
    if (badge) {
      badge.textContent = `🛺 ข้อความใหม่จากซาเล้ง (${unread})`;
      badge.hidden = unread === 0;
    }
  });
  document.querySelectorAll(".card-alerts").forEach((el) => {
    el.hidden = !el.querySelector(".chat-unread:not([hidden])");
  });

  const returned = allRequests.filter((r) => isSalengReturned(r.data)).length;

  const parts = [];
  if (returned) parts.push(`🔙 ซาเล้งตีกลับ <b>${returned}</b> รายการ รอมอบหมายใหม่`);
  if (total) parts.push(`💬 ข้อความใหม่จากลูกค้า <b>${total}</b> ข้อความ ใน ${requestsWithNew} คำขอ`);
  if (salengTotal) parts.push(`🛺 ข้อความใหม่จากซาเล้ง <b>${salengTotal}</b> ข้อความ`);
  unreadSummary.hidden = parts.length === 0;
  unreadSummary.innerHTML = `${parts.join(" · ")}${currentFilter ? " — <u>ดูทุกสถานะ</u>" : ""}`;
  const titleCount = total + salengTotal + returned;
  document.title = titleCount ? `(${titleCount}) ${BASE_TITLE}` : BASE_TITLE;
}

// กดแถบสรุปข้อความใหม่ → สลับไปดูทุกสถานะ เพื่อให้เห็นการ์ดที่มี badge ครบ
unreadSummary.addEventListener("click", () => {
  if (!currentFilter) return;
  filterRow.querySelector('.chip[data-status=""]').click();
});

// ---------- ตั้งค่า API key ของ AI (เก็บใน browser ของ admin คนนี้เท่านั้น — ดู ai-helpers.js) ----------
// ใช้ modal ในหน้าแทน window.prompt — บาง browser (เช่น in-app browser หรือเคยติ๊ก "ไม่ต้องแสดง dialog อีก")
// ปิด prompt ทิ้งทันทีโดยไม่แสดงอะไร ทำให้ดูเหมือนกดแล้วไม่เกิดอะไรขึ้น
const aiSettingsModal = document.getElementById("aiSettingsModal");
const aiSettingsForm = document.getElementById("aiSettingsForm");
const aiSettingsStatus = document.getElementById("aiSettingsStatus");
const aiKeyInput = document.getElementById("aiKeyInput");
const aiKeyClearBtn = document.getElementById("aiKeyClearBtn");

function openAiSettings() {
  const config = getAiConfig();
  aiKeyInput.value = "";
  if (config.source === "file") {
    aiSettingsStatus.textContent = "ตอนนี้ใช้ key จากไฟล์ ai-config.js ในเครื่องอยู่แล้ว (โหมดพัฒนา) — ไม่ต้องตั้งค่าเพิ่ม";
  } else if (config.apiKey) {
    aiSettingsStatus.textContent = `ตั้งค่าไว้แล้วใน browser นี้ (key ลงท้าย ...${config.apiKey.slice(-4)}) — วาง key ใหม่เพื่อเปลี่ยน`;
  } else {
    aiSettingsStatus.textContent = "ยังไม่ได้ตั้งค่า — วาง key เพื่อใช้ปุ่ม AI บน browser นี้";
  }
  aiKeyClearBtn.hidden = config.source !== "browser";
  aiSettingsModal.classList.add("open");
  aiKeyInput.focus();
}

function closeAiSettings() {
  aiKeyInput.value = "";
  aiSettingsModal.classList.remove("open");
}

aiSettingsForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const key = aiKeyInput.value.trim();
  if (!key) {
    showToast("วาง API key ก่อนกดบันทึก", true);
    return;
  }
  if (!key.startsWith("sk-or-")) {
    showToast("key ของ OpenRouter ต้องขึ้นต้นด้วย sk-or- — ตรวจว่าคัดลอกมาครบ", true);
    return;
  }
  if (!saveAiKey(key)) {
    showToast("บันทึกไม่สำเร็จ — browser นี้ไม่อนุญาตให้เก็บข้อมูล", true);
    return;
  }
  closeAiSettings();
  showToast("บันทึก API key แล้ว ลองกดปุ่ม AI ได้เลย");
});

aiKeyClearBtn.addEventListener("click", () => {
  saveAiKey("");
  closeAiSettings();
  showToast("ลบ API key ออกจากเครื่องนี้แล้ว");
});

document.getElementById("aiKeyCancelBtn").addEventListener("click", closeAiSettings);
aiSettingsModal.addEventListener("click", (e) => {
  if (e.target === aiSettingsModal) closeAiSettings();
});
