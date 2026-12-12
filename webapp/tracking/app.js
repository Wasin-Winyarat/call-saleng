// หน้าติดตาม: รายการคำขอทั้งหมดของฉัน (real-time) — แต่ละการ์ดลิงก์ไปหน้ารายละเอียด (request-detail/)
// และหน้าแชทของคำขอนั้น (chat/) — แก้ไข/ลบคำขอย้ายไปทำที่หน้ารายละเอียด
// STATUS_LABEL / escapeHtml / detailUrl / chatUrl มาจาก request-helpers.js

const requestList = document.getElementById("requestList");
const trackTabs = document.getElementById("trackTabs");
const trackSearch = document.getElementById("trackSearch");
let currentDocs = []; // คำขอทั้งหมดของฉันจาก snapshot ล่าสุด (กรองแท็บ/ค้นหาฝั่ง client)
let currentGroup = null; // null = ยังไม่เลือก → ตอนโหลดครั้งแรกเลือก "กำลังดำเนินการ" ถ้ามี ไม่งั้น "ประวัติ" (all)

// แท็บกรอง: กำลังดำเนินการ / เสร็จสิ้น / ยกเลิก / ประวัติ (= ทุกรายการ แสดงการ์ดแบบย่อ)
const GROUP_FILTER = {
  active: (status) => !FINISHED_STATUSES.includes(status),
  completed: (status) => status === "completed",
  cancelled: (status) => status === "cancelled",
  all: () => true,
};
let currentUserId = null;
let unsubscribeRequests = null;
let chatListeners = new Map(); // requestId → unsubscribe ของ listener แชท (ใช้นับข้อความที่ยังไม่อ่าน)
let chatCache = new Map(); // requestId → ข้อความทั้งหมด (คงไว้ตอนการ์ดถูกสร้างใหม่)
let seen = null; // สถานะ "เห็นแล้ว" ปัจจุบัน (notify-helpers.js) — อัปเดตทันทีที่ render
let seenAtLoad = null; // ภาพตอนเปิดหน้า — ใช้ตัดสินว่าสถานะไหน "ใหม่" ระหว่างที่เปิดหน้านี้อยู่

// ---------- auth guard ----------
auth.onAuthStateChanged((user) => {
  if (!user) {
    window.location.href = "../login/index.html";
    return;
  }
  // ปิด listener ของบัญชีก่อนหน้าทั้งหมด (กรณีสลับบัญชีใน browser เดียวกันโดยไม่ reload หน้า)
  // ไม่งั้น listener เก่ากับใหม่จะเขียนลง requestList เดียวกันจนเห็นคำขอปนกัน
  if (unsubscribeRequests) unsubscribeRequests();
  chatListeners.forEach((unsubscribe) => unsubscribe());
  chatListeners = new Map();
  chatCache = new Map();
  requestList.innerHTML = '<div class="empty-note">กำลังโหลด...</div>';

  currentUserId = user.uid;
  currentDocs = [];
  currentGroup = null;
  seen = loadSeenState(currentUserId);
  seenAtLoad = JSON.parse(JSON.stringify(seen));
  subscribeMyRequests();
});

// ---------- รายการคำขอของฉันเท่านั้น (real-time) ----------
function subscribeMyRequests() {
  const uid = currentUserId;
  unsubscribeRequests = db.collection("pickup_requests")
    .where("user_id", "==", currentUserId)
    .orderBy("created_at", "desc")
    .onSnapshot(
      (snapshot) => {
        if (uid !== currentUserId) return;
        // กันซ้ำฝั่ง client: แสดงเฉพาะ doc ที่ user_id ตรงกับผู้ login จริง
        const docs = snapshot.docs.filter((docSnap) => docSnap.data().user_id === uid);
        currentDocs = docs.map((docSnap) => ({ id: docSnap.id, data: docSnap.data() }));
        if (!currentGroup) {
          currentGroup = currentDocs.some((r) => GROUP_FILTER.active(r.data.status)) ? "active" : "all";
        }
        renderList();
        currentDocs.forEach((r) => {
          seen.status[r.id] = progressKey(r.data);
          subscribeChat(r.id);
        });
        saveSeenState(uid, seen);
      },
      (err) => {
        console.error(err);
        requestList.innerHTML = `<div class="empty-note">โหลดรายการไม่สำเร็จ — ลองรีเฟรชหน้าใหม่</div>`;
      },
    );
}

// ---------- แท็บ + ค้นหา (ค้นหาจากทุกแท็บ) ----------
trackTabs.querySelectorAll(".track-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    currentGroup = tab.dataset.group;
    trackSearch.value = "";
    renderList();
  });
});
trackSearch.addEventListener("input", renderList);

function matchesTrackSearch(r, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return matchesRequestCode(r.id, q, r.data) || wasteTypesText(r.data, " ").toLowerCase().includes(q);
}

function renderList() {
  trackTabs.querySelectorAll(".track-tab-count").forEach((el) => {
    el.textContent = currentDocs.filter((r) => GROUP_FILTER[el.dataset.count](r.data.status)).length;
  });
  const query = trackSearch.value.trim();
  trackTabs.classList.toggle("searching", !!query);
  trackTabs.querySelectorAll(".track-tab").forEach((tab) => {
    const active = tab.dataset.group === currentGroup;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });

  if (!currentDocs.length) {
    requestList.innerHTML = '<div class="empty-note">ยังไม่มีคำขอ — <a href="../pickup-request/index.html">ส่งคำร้องแรกของคุณได้ที่นี่</a></div>';
    return;
  }
  const visible = query
    ? currentDocs.filter((r) => matchesTrackSearch(r, query))
    : currentDocs.filter((r) => GROUP_FILTER[currentGroup || "all"](r.data.status));
  if (!visible.length) {
    requestList.innerHTML = `<div class="empty-note">${query ? "ไม่พบคำขอที่ตรงกับคำค้น" : "ไม่มีคำขอในหมวดนี้"}</div>`;
    return;
  }
  requestList.innerHTML = "";
  const compact = !query && currentGroup === "all"; // แท็บประวัติ: การ์ดย่อ (รหัส · วันเวลานัด · สถานะ + ปุ่ม)
  visible.forEach((r) => {
    requestList.appendChild(compact ? renderCompactCard(r.id, r.data) : renderRequestCard(r.id, r.data));
    renderChatBadge(r.id);
  });
}

// ปุ่มรายละเอียด + แชท (งานที่เสร็จแล้วไม่มีแชท) — ใช้ทั้งการ์ดเต็มและการ์ดย่อ
function actionRowHtml(id, data) {
  return `
    <div class="action-row">
      <a class="btn btn-secondary" href="${detailUrl(id)}">ดูรายละเอียด</a>
      ${data.status === "completed" ? "" : `<a class="btn btn-secondary" href="${chatUrl(id)}">💬 แชทกับ Admin <span class="count-badge" id="chat-badge-${id}" hidden></span></a>`}
    </div>`;
}

// "2026-12-17" → "17 ธ.ค. 69"
function shortDate(ymd) {
  const d = ymd ? new Date(`${ymd}T00:00:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" }) : "-";
}

// การ์ดย่อในแท็บ "ประวัติ": รหัสคำขอ · วัน-เวลานัด · สถานะ
function renderCompactCard(id, data) {
  const card = document.createElement("div");
  card.className = "request-card compact";
  card.innerHTML = `
    <a class="request-card-link compact-row" href="${detailUrl(id)}">
      <span class="request-card-code">${requestCodeHtml(id, data)}${hasStatusUpdate(seenAtLoad, id, progressKey(data)) ? '<span class="new-dot" title="อัปเดตใหม่" aria-label="อัปเดตใหม่"></span>' : ""}</span>
      <span class="compact-date">🗓️ ${escapeHtml(shortDate(data.requested_date))} · ${escapeHtml(data.time_slot || "-")}</span>
      ${statusPillHtml(progressKey(data))}
    </a>
    ${actionRowHtml(id, data)}
  `;
  return card;
}

function renderRequestCard(id, data) {
  const card = document.createElement("div");
  card.className = "request-card";
  card.innerHTML = `
    <a class="request-card-top request-card-link" href="${detailUrl(id)}">
      <div class="request-card-thumb">♻️</div>
      <div class="request-card-body">
        <div class="request-card-code">${requestCodeHtml(id, data)}</div>
        <div class="request-card-title">${escapeHtml(wasteTypesText(data) || "-")}</div>
        <div class="request-card-meta">📍 ${escapeHtml(formatArea(data))} — ${escapeHtml(data.address_text || "-")}</div>
        <div class="request-card-meta">🗓️ นัด ${escapeHtml(data.requested_date || "-")} · ${escapeHtml(data.time_slot || "-")}</div>
        <div class="status-row">
          ${statusPillHtml(progressKey(data))}
          ${hasStatusUpdate(seenAtLoad, id, progressKey(data)) ? '<span class="new-badge">อัปเดตใหม่</span>' : ""}
        </div>
      </div>
      <span class="request-card-chevron" aria-hidden="true">›</span>
    </a>
    ${data.status === "cancelled" ? `<div class="cancel-note"><b>เหตุผลที่ยกเลิก:</b> ${escapeHtml(data.cancel_reason || "ไม่ได้ระบุเหตุผล")}</div>` : ""}
    ${actionRowHtml(id, data)}
  `;
  return card;
}

// ---------- นับข้อความใหม่จาก Admin ต่อคำขอ (แสดงเป็นตัวเลขบนปุ่มแชท) ----------
function subscribeChat(requestId) {
  if (chatListeners.has(requestId)) {
    renderChatBadge(requestId); // การ์ดถูกสร้างใหม่ — วาด badge จาก cache ทันที ไม่ต้องรอ snapshot ถัดไป
    return;
  }

  const unsubscribe = db.collection("chat_messages")
    .where("request_id", "==", requestId)
    .onSnapshot((snapshot) => {
      chatCache.set(requestId, snapshot.docs.map((docSnap) => docSnap.data()));
      renderChatBadge(requestId);
    }, (err) => console.error("โหลดแชทไม่สำเร็จ", err));
  chatListeners.set(requestId, unsubscribe);
}

function renderChatBadge(requestId) {
  const badge = document.getElementById(`chat-badge-${requestId}`);
  const messages = chatCache.get(requestId);
  if (!badge || !messages) return;
  const unread = countUnreadAdminMessages(seen, requestId, messages);
  badge.textContent = unread;
  badge.hidden = unread === 0;
}
