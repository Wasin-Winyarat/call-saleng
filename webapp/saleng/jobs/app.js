// หน้าหลักของซาเล้ง — ตรวจสถานะบัญชี (รออนุมัติ/ถูกปฏิเสธ/ระงับ) แล้วแสดงงาน
// (ปิด self-pick — SALENG_SELF_PICK_ENABLED = false: ไม่มีแท็บ แสดงเฉพาะงานที่ Admin มอบหมายให้):
//   งานที่ Admin มอบหมาย (confirmed): รับทราบ / ปฏิเสธ → กำลังไปรับ → ปิดงาน (+ แจ้งปัญหาหน้างาน, แชท Admin, โทรหาลูกค้า)
//   งานใหม่ (เมื่อเปิด self-pick) = งาน open_for_saleng ในตำบลที่ลงทะเบียน (กดรับเอง) + งานเก่าที่รอตอบรับ
// กติกาโควตาและกำหนดเวลาปฏิเสธ/ยกเลิก (12 ชม.ก่อนรอบนัด) อยู่ใน saleng-helpers.js

const gate = document.getElementById("gate");
const workspace = document.getElementById("workspace");
const helloName = document.getElementById("helloName");
const areaText = document.getElementById("areaText");
const assignedList = document.getElementById("assignedList");
const openList = document.getElementById("openList");
const mineList = document.getElementById("mineList");
const toast = document.getElementById("toast");

const reasonModal = document.getElementById("reasonModal");
const reasonForm = document.getElementById("reasonForm");
const reasonTitle = document.getElementById("reasonTitle");
const reasonDesc = document.getElementById("reasonDesc");
const reasonList = document.getElementById("reasonList");
const reasonOther = document.getElementById("reasonOther");

const REASONS = {
  decline: ["ไม่ว่างช่วงเวลานั้น", "อยู่ไกลเกินไป", "รถไม่พร้อม"],
  issue: SITE_ISSUE_REASONS,
  cancel: ["ติดธุระด่วน", "รถเสีย / ไม่พร้อมใช้งาน", "คิวช่วงเวลานั้นไม่ว่างแล้ว", "ติดต่อลูกค้าไม่ได้"],
};

let uid = null;
let profile = null;
let openJobs = []; // งานเปิดในตำบลของฉัน [{ id, ...data }]
let myJobs = []; // งานที่ผูกกับฉัน (ทุกสถานะ)
let salengChats = new Map(); // requestId → ข้อความแชทกับ Admin
let pendingReasonAction = null; // { kind: "decline" | "cancel" | "issue", job }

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

// ---------- auth + สถานะบัญชี ----------
auth.onAuthStateChanged((user) => {
  if (!user) {
    window.location.href = "../login/index.html";
    return;
  }
  uid = user.uid;

  db.collection("saleng_accounts").doc(uid).onSnapshot((snap) => {
    if (!snap.exists) {
      showGate("🙅", "ไม่พบบัญชีซาเล้ง", "บัญชีนี้ไม่ได้สมัครเป็นซาเล้ง — ออกจากระบบแล้วสมัครเป็นซาเล้งก่อน");
      return;
    }
    const firstLoad = !profile;
    profile = snap.data();
    helloName.textContent = `สวัสดี ${profile.full_name}`;
    areaText.textContent = `📍 ${(profile.service_sub_districts || []).join(" · ")} · ${profile.vehicle_plate || ""}`;

    if (profile.account_status === "suspended") {
      showGate("⛔", "บัญชีถูกระงับชั่วคราว", "ติดต่อ Admin เพื่อสอบถามรายละเอียด", profile.suspend_reason);
    } else if (profile.approval_status === "pending") {
      showGate("⏳", "รอ Admin ตรวจสอบใบสมัคร", "เมื่ออนุมัติแล้ว หน้านี้จะแสดงงานในตำบลของคุณทันที (ไม่ต้อง refresh)");
    } else if (profile.approval_status === "rejected") {
      showGate("📝", "ใบสมัครไม่ผ่านการอนุมัติ", "ติดต่อ Admin หากต้องการสมัครใหม่", profile.reject_reason);
    } else {
      gate.innerHTML = "";
      workspace.hidden = false;
      if (firstLoad || !subscribed) subscribeJobs();
    }
  }, (err) => {
    console.error(err);
    showGate("⚠️", "โหลดข้อมูลบัญชีไม่สำเร็จ", "ลองรีเฟรชหน้าใหม่");
  });
});

function showGate(icon, title, desc, reason) {
  workspace.hidden = true;
  gate.innerHTML = `
    <div class="gate">
      <div class="gate-icon" aria-hidden="true">${icon}</div>
      <div class="gate-title">${escapeHtml(title)}</div>
      <div class="gate-desc">${escapeHtml(desc)}</div>
      ${reason ? `<div class="gate-reason">เหตุผลจาก Admin: ${escapeHtml(reason)}</div>` : ""}
    </div>`;
}

// ---------- ข้อมูลงาน (real-time) ----------
let subscribed = false;

function subscribeJobs() {
  subscribed = true;

  db.collection("pickup_requests").where("assigned_saleng_id", "==", uid).onSnapshot((snap) => {
    myJobs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    render();
  }, (err) => console.error("โหลดงานของฉันไม่สำเร็จ", err));

  const areas = (profile.service_sub_districts || []).slice(0, 30); // where-in รับได้ไม่เกิน 30 ค่า
  if (SALENG_SELF_PICK_ENABLED && areas.length) {
    db.collection("pickup_requests")
      .where("status", "==", "open_for_saleng")
      .where("sub_district", "in", areas)
      .onSnapshot((snap) => {
        openJobs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        render();
      }, (err) => {
        console.error("โหลดงานใหม่ไม่สำเร็จ", err);
        openList.innerHTML = '<div class="empty-note">โหลดงานไม่สำเร็จ — ลองรีเฟรชหน้าใหม่</div>';
      });
  }

  db.collection("saleng_chat_messages").where("saleng_id", "==", uid).onSnapshot((snap) => {
    salengChats = new Map();
    snap.docs.forEach((doc) => {
      const msg = doc.data();
      if (!salengChats.has(msg.request_id)) salengChats.set(msg.request_id, []);
      salengChats.get(msg.request_id).push(msg);
    });
    render();
  }, (err) => console.error("โหลดแชทไม่สำเร็จ", err));
}

// ---------- แสดงผล ----------
function sortBySlot(a, b) {
  return (slotStartDate(a.requested_date, a.time_slot) || 0) - (slotStartDate(b.requested_date, b.time_slot) || 0);
}

function render() {
  const load = salengLoad(myJobs);
  renderQuota(load);

  const awaitingMe = myJobs.filter((j) => j.status === "pending_match_confirm" && j.match_channel === "admin_assign" && !j.saleng_accepted).sort(sortBySlot);
  const holding = myJobs.filter((j) => SALENG_ACTIVE_STATUSES.includes(j.status) && !awaitingMe.includes(j)).sort(sortBySlot);
  const open = openJobs.filter((j) => !j.assigned_saleng_id).sort(sortBySlot);

  assignedList.innerHTML = awaitingMe.length
    ? `<div class="list-title">📌 Admin มอบหมายให้คุณ — กรุณาตอบรับ</div>`
    : "";
  awaitingMe.forEach((job) => assignedList.appendChild(assignedCard(job, load)));

  openList.innerHTML = open.length ? "" : '<div class="empty-note">ยังไม่มีงานใหม่ในตำบลของคุณ — งานใหม่จะเด้งขึ้นมาที่นี่ทันที</div>';
  open.forEach((job) => openList.appendChild(openCard(job, load)));

  mineList.innerHTML = holding.length ? "" : (SALENG_SELF_PICK_ENABLED
    ? '<div class="empty-note">ยังไม่มีงานที่รับไว้ — ไปที่แท็บ "งานใหม่" เพื่อรับงาน</div>'
    : '<div class="empty-note">ยังไม่มีงาน — เมื่อ Admin มอบหมายงานให้ งานจะขึ้นที่นี่ทันที</div>');
  holding.forEach((job) => mineList.appendChild(mineCard(job)));

  setCount("countNew", awaitingMe.length + open.length);
  const seen = loadSeenState(uid);
  const unreadChats = holding.reduce((sum, job) => sum + countUnreadMessages(seen, job.id, salengChats.get(job.id) || [], "admin"), 0);
  setCount("countMine", unreadChats);

  // badge บนไอคอนแอป = งานที่ยังไม่กดรับทราบ + ข้อความใหม่จาก Admin (ตัวเลขเดียวกับหน้าจอมือถือจำลอง phone/?app=saleng)
  const badge = salengBadgeCount(myJobs, salengChats, seen);
  document.title = `${badge ? `(${badge}) ` : ""}งานของซาเล้ง — กรีนซาเล้ง`;
  if (navigator.setAppBadge) (badge ? navigator.setAppBadge(badge) : navigator.clearAppBadge()).catch(() => {});
}

function setCount(id, value) {
  const el = document.getElementById(id);
  el.textContent = value || "";
}

function renderQuota(load) {
  document.getElementById("quotaMax").textContent = MAX_ACTIVE_JOBS;
  document.getElementById("quotaSlot").textContent = MAX_JOBS_PER_SLOT;
  document.getElementById("quotaValue").textContent = `${load.active}/${MAX_ACTIVE_JOBS}`;
  document.getElementById("quotaBar").style.width = `${Math.min(100, (load.active / MAX_ACTIVE_JOBS) * 100)}%`;
  document.getElementById("quotaBox").classList.toggle("full", load.active >= MAX_ACTIVE_JOBS);
}

// summary=false: การ์ดงานที่ยืนยันแล้ว — ประเภทขยะ/ตำบล/ปริมาณ/จุดสังเกตไปอยู่ในกล่องรายละเอียดแทน (ไม่แสดงซ้ำ)
function jobHeadHtml(job, pillHtml, summary = true) {
  return `
    <div class="job-top">
      <div class="job-body">
        <div class="job-code">${requestCodeHtml(job.id, job)}</div>
        ${summary ? `<div class="job-title">${escapeHtml(wasteTypesText(job) || "-")}</div>` : ""}
        <div class="job-meta">🗓️ ${escapeHtml(slotText(job))}</div>
      </div>
      ${pillHtml}
    </div>
    ${summary ? `<div class="job-tags">
      <span class="tag">📍 ${escapeHtml(formatArea(job))}</span>
      <span class="tag">⚖️ ${escapeHtml(job.estimated_quantity_description || "-")}</span>
      ${job.landmark ? `<span class="tag">🏷️ ${escapeHtml(job.landmark)}</span>` : ""}
    </div>` : ""}`;
}

function openCard(job, load) {
  const card = document.createElement("div");
  card.className = "job";
  const block = quotaBlockReason(load, job);
  card.innerHTML = `
    ${jobHeadHtml(job, '<span class="pill">งานใหม่</span>')}
    ${block ? `<div class="job-note block">⛔ ${escapeHtml(block)}</div>` : ""}
    <div class="job-actions">
      <button type="button" class="btn btn-primary" ${block ? "disabled" : ""}>✋ รับงานนี้</button>
    </div>`;
  card.querySelector("button").addEventListener("click", (e) => selfPick(job, e.currentTarget));
  return card;
}

function assignedCard(job, load) {
  const card = document.createElement("div");
  card.className = "job assigned";
  // งานนี้นับอยู่ใน load แล้ว (pending_match_confirm) — เช็กโควตาจากงานอื่นที่ไม่ใช่ตัวเอง
  const block = quotaBlockReason(salengLoad(myJobs.filter((j) => j.id !== job.id)), job);
  card.innerHTML = `
    ${jobHeadHtml(job, '<span class="pill assign">Admin มอบหมาย</span>')}
    ${!(profile.service_sub_districts || []).includes(job.sub_district) ? '<div class="job-note">งานนี้อยู่นอกตำบลที่คุณลงทะเบียนไว้</div>' : ""}
    ${block ? `<div class="job-note">⚠️ ${escapeHtml(block)} — Admin มอบหมายเกินโควตา ตอบรับได้ถ้าไหว</div>` : ""}
    <div class="job-actions">
      <button type="button" class="btn btn-ghost" data-act="decline">ปฏิเสธ</button>
      <button type="button" class="btn btn-primary" data-act="accept">✅ ตอบรับงาน</button>
    </div>`;
  card.querySelector('[data-act="accept"]').addEventListener("click", (e) => acceptAssigned(job, e.currentTarget));
  card.querySelector('[data-act="decline"]').addEventListener("click", () => openReasonModal("decline", job));
  return card;
}

// งานของฉัน — งานที่ Admin มอบหมายแล้ว (confirmed): รับทราบ → (กำลังไปรับ) → ปิดงาน
// ก่อนกดรับทราบ: ปฏิเสธได้ / หลังรับทราบ: ยกเลิกได้ — ทั้งคู่ทำเองได้ถึง 12 ชม.ก่อนรอบนัด เลยแล้วต้องขอผ่าน Admin
function mineCard(job) {
  const card = document.createElement("div");
  const confirmed = job.status === "confirmed";
  const acked = !!job.saleng_acknowledged_at;
  card.className = confirmed && !acked ? "job assigned" : "job";
  const unread = countUnreadMessages(loadSeenState(uid), job.id, salengChats.get(job.id) || [], "admin");

  let pill = '<span class="pill wait">รอ Admin ยืนยัน</span>';
  if (confirmed) {
    if (job.site_issue_reason) pill = '<span class="pill issue">แจ้งปัญหาแล้ว</span>';
    else if (job.on_the_way_at) pill = '<span class="pill go">กำลังไปรับ</span>';
    else if (acked) pill = '<span class="pill ok">รับทราบแล้ว</span>';
    else pill = '<span class="pill assign">งานใหม่</span>';
  }

  const selfCancel = canSalengSelfCancel(job);
  const deadline = confirmed && selfCancel ? cancelDeadline(job) : null;
  const releaseWord = confirmed && !acked ? "ปฏิเสธงาน" : "ยกเลิกงาน";
  const cancelHtml = selfCancel
    ? `<button type="button" class="btn btn-danger" data-act="release">${releaseWord}</button>`
    : `<a class="btn btn-danger" href="../chat/index.html?id=${encodeURIComponent(job.id)}&draft=cancel">ขอ${releaseWord}ผ่าน Admin</a>`;
  const chatHtml = `<a class="btn btn-outline" href="../chat/index.html?id=${encodeURIComponent(job.id)}">
        <span class="btn-icon" aria-hidden="true">💬<span class="unread-dot" ${unread ? "" : "hidden"}>${unread > 9 ? "9+" : unread}</span></span> แชท Admin
      </a>`;

  let stepHtml = "";
  if (confirmed && !acked) {
    stepHtml = `<div class="job-actions">${cancelHtml}<button type="button" class="btn btn-primary" data-act="ack">👍 รับทราบงาน</button></div>
    <div class="job-actions">${chatHtml}</div>`;
  } else if (confirmed) {
    stepHtml = `${job.site_issue_reason ? `<div class="job-note block">⚠️ แจ้ง Admin แล้ว: ${escapeHtml(job.site_issue_reason)} — รอ Admin ติดต่อลูกค้า (ถ้าเจอลูกค้าแล้ว ปิดงานได้ตามปกติ)</div>` : ""}
    <div class="job-actions">${chatHtml}${cancelHtml}</div>
    <div class="job-actions">
      ${job.on_the_way_at ? "" : '<button type="button" class="btn btn-outline" data-act="go">🛺 กำลังไปรับ</button>'}
      ${job.site_issue_reason ? "" : '<button type="button" class="btn btn-outline" data-act="issue">⚠️ แจ้งปัญหาหน้างาน</button>'}
    </div>
    <div class="job-actions"><button type="button" class="btn btn-primary" data-act="complete">✔️ ปิดงาน (รับขยะเรียบร้อย)</button></div>`;
  } else {
    stepHtml = `<div class="job-actions">${chatHtml}${cancelHtml}</div>`;
  }

  // ก่อนรับทราบ: เตือนเส้นตาย / หลังรับทราบ: บอกสั้นๆ ว่ายกเลิกเองได้ถึงเมื่อไหร่
  const deadlineHtml = !deadline ? ""
    : !acked ? `<div class="job-note">⏰ กดรับงานก่อน <b>${escapeHtml(formatDateTime(deadline))}</b> ไม่เช่นนั้นจะถือว่าปฏิเสธงาน</div>`
    : `<div class="job-hint">ยกเลิกงานเองได้ถึง ${escapeHtml(formatDateTime(deadline))}</div>`;

  card.innerHTML = `
    ${jobHeadHtml(job, pill, !confirmed)}
    ${confirmed ? `
      <div class="job-contact">
        <div class="job-contact-row"><b>ลูกค้า</b><span class="job-customer">${escapeHtml(job.contact_name || "-")}
          <a class="job-tel" href="tel:${escapeHtml(job.contact_phone || "")}">📞 ${escapeHtml(job.contact_phone || "-")}</a></span></div>
        <div class="job-contact-row"><b>ที่อยู่</b><span>${escapeHtml(job.address_text || "-")} · ${escapeHtml(formatArea(job))}${job.landmark ? ` (${escapeHtml(job.landmark)})` : ""}</span></div>
        <hr class="job-divider">
        <div class="job-contact-row"><b>ประเภท</b><span class="job-waste">${escapeHtml(wasteTypesText(job) || "-")}</span></div>
        <div class="job-contact-row"><b>ปริมาณ</b><span>${escapeHtml(job.estimated_quantity_description || "-")}</span></div>
        ${job.notes ? `<div class="job-contact-row"><b>หมายเหตุ</b><span>${escapeHtml(job.notes)}</span></div>` : ""}
        <div class="job-contact-row job-photos" hidden><b>รูป</b><span class="job-photo-list"></span></div>
      </div>` : `<div class="job-note">รอ Admin ยืนยันการจับคู่ — ที่อยู่และเบอร์ลูกค้าจะแสดงหลังยืนยัน</div>`}
    ${deadlineHtml}
    ${stepHtml}`;

  const on = (act, fn) => {
    const el = card.querySelector(`[data-act="${act}"]`);
    if (el) el.addEventListener("click", (e) => fn(e.currentTarget));
  };
  on("release", () => openReasonModal(confirmed && !acked ? "decline" : "cancel", job));
  on("ack", (btn) => updateProgress(job, btn, { saleng_acknowledged_at: serverTime() }, "รับทราบงานแล้ว"));
  on("go", (btn) => updateProgress(job, btn, { on_the_way_at: serverTime() }, "แจ้งลูกค้าแล้วว่ากำลังไปรับ"));
  on("issue", () => openReasonModal("issue", job));
  on("complete", () => completeJob(job));
  if (confirmed) loadJobPhotos(job, card.querySelector(".job-photos"));
  return card;
}

function showPhoto(url) {
  const box = document.createElement("div");
  box.className = "photo-zoom";
  const img = document.createElement("img");
  img.src = url;
  img.alt = "รูปขยะ";
  box.appendChild(img);
  box.addEventListener("click", () => box.remove());
  document.body.appendChild(box);
}

// รูปถ่ายขยะที่ลูกค้าแนบ (request_photos) — rules ให้ซาเล้งที่ได้รับมอบหมายงานนั้นอ่านได้
// cache ต่องาน เพราะการ์ดถูกสร้างใหม่ทุกครั้งที่ข้อมูลเปลี่ยน; กรอง user_id ให้ตรงเจ้าของคำขอแบบเดียวกับฝั่ง admin
const photoCache = new Map();
function loadJobPhotos(job, row) {
  if (!row) return;
  if (!photoCache.has(job.id)) {
    photoCache.set(job.id, db.collection("request_photos")
      .where("request_id", "==", job.id)
      .where("user_id", "==", job.user_id || "")
      .get()
      .then((snap) => snap.docs.map((d) => d.data())
        .filter((p) => SAFE_IMAGE_DATA.test(p.image_data || ""))
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
        .map((p) => p.image_data))
      .catch((err) => { console.warn("โหลดรูปขยะไม่สำเร็จ", err); photoCache.delete(job.id); return []; }));
  }
  photoCache.get(job.id).then((urls) => {
    if (!urls.length) return;
    const list = row.querySelector(".job-photo-list");
    urls.forEach((url) => {
      // browser ไม่ให้เปิด data: URL ในแท็บใหม่ — แตะรูปแล้วขยายเต็มจอแทน
      const img = document.createElement("img");
      img.src = url;
      img.alt = "รูปขยะ";
      img.addEventListener("click", () => showPhoto(url));
      list.appendChild(img);
    });
    row.hidden = false;
  });
}

// ---------- แท็บ ----------
// ปิด self-pick: ไม่มีงานเปิดให้กดรับ → ซ่อนแท็บ แสดงงานของฉันเลย (งานเก่าที่รอตอบรับยังขึ้นด้านบน)
if (!SALENG_SELF_PICK_ENABLED) {
  document.getElementById("jobTabs").hidden = true;
  document.getElementById("openTitle").hidden = true;
  openList.hidden = true;
  document.getElementById("tab-mine").hidden = false;
}
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.toggle("active", t === tab);
      t.setAttribute("aria-selected", t === tab ? "true" : "false");
    });
    document.getElementById("tab-new").hidden = tab.dataset.tab !== "new";
    document.getElementById("tab-mine").hidden = tab.dataset.tab !== "mine";
  });
});

// ---------- การกระทำ ----------
const serverTime = () => firebase.firestore.FieldValue.serverTimestamp();

// รับงานเอง: transaction กันสองคนกดรับงานเดียวกันพร้อมกัน (ใครเขียนก่อนได้งาน)
// โควตาเช็กจากข้อมูลล่าสุดก่อนเริ่ม transaction (ข้อจำกัด: กดรับ 2 งานพร้อมกันใน 2 แท็บอาจเกินโควตาได้)
async function selfPick(job, button) {
  const block = quotaBlockReason(salengLoad(myJobs), job);
  if (block) {
    showToast(block, true);
    return;
  }
  button.disabled = true;
  button.textContent = "กำลังรับงาน...";

  const requestRef = db.collection("pickup_requests").doc(job.id);
  const matchRef = db.collection("request_matches").doc();
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(requestRef);
      if (!snap.exists || snap.data().status !== "open_for_saleng" || snap.data().assigned_saleng_id) {
        throw new Error("taken");
      }
      tx.update(requestRef, {
        status: "pending_match_confirm",
        assigned_saleng_id: uid,
        assigned_saleng_name: profile.full_name,
        assigned_saleng_phone: profile.phone_number,
        assigned_saleng_plate: profile.vehicle_plate || "",
        match_channel: "self_pick",
        saleng_accepted: true,
        assigned_at: serverTime(),
        accepted_at: serverTime(),
        active_match_id: matchRef.id,
      });
      tx.set(matchRef, {
        request_id: job.id,
        saleng_id: uid,
        match_channel: "self_pick",
        match_status: "pending_admin_confirm_user",
        created_at: serverTime(),
        accepted_at: serverTime(),
      });
    });
    showToast("รับงานแล้ว — รอ Admin ยืนยัน");
  } catch (err) {
    console.error(err);
    // งานที่มีคนรับไปแล้วจะอ่านไม่ได้ตาม rules (permission-denied) หรือสถานะไม่ใช่ open แล้ว
    showToast(err.message === "taken" || err.code === "permission-denied"
      ? "มีซาเล้งคนอื่นรับงานนี้ไปแล้ว"
      : "รับงานไม่สำเร็จ กรุณาลองใหม่", true);
    button.disabled = false;
    button.textContent = "✋ รับงานนี้";
  }
}

async function acceptAssigned(job, button) {
  button.disabled = true;
  try {
    const batch = db.batch();
    batch.update(db.collection("pickup_requests").doc(job.id), { saleng_accepted: true, accepted_at: serverTime() });
    if (job.active_match_id) {
      batch.update(db.collection("request_matches").doc(job.active_match_id), {
        match_status: "pending_admin_confirm_user",
        accepted_at: serverTime(),
      });
    }
    await batch.commit();
    showToast("ตอบรับงานแล้ว — รอ Admin ยืนยัน");
  } catch (err) {
    console.error(err);
    showToast("ตอบรับไม่สำเร็จ กรุณาลองใหม่", true);
    button.disabled = false;
  }
}

// รับทราบ / กำลังไปรับ — แก้เฉพาะ field ความคืบหน้า สถานะยังเป็น confirmed (rules: salengProgressKeys)
async function updateProgress(job, button, fields, doneText) {
  button.disabled = true;
  try {
    await db.collection("pickup_requests").doc(job.id).update(fields);
    showToast(doneText);
  } catch (err) {
    console.error(err);
    showToast("บันทึกไม่สำเร็จ กรุณาลองใหม่", true);
    button.disabled = false;
  }
}

// แจ้งปัญหาหน้างาน (ลูกค้าไม่อยู่ / ไม่มีขยะ ฯลฯ): ติดป้ายบนคำขอ + ส่งข้อความอัตโนมัติเข้าแชท Admin ใน batch เดียว
// Admin เป็นคนตัดสินใจต่อ (ยกเลิกคำขอ / นัดวันใหม่) — งานยังอยู่กับซาเล้งจนกว่า Admin จะทำรายการ
async function reportSiteIssue(job, reason) {
  const batch = db.batch();
  batch.update(db.collection("pickup_requests").doc(job.id), { site_issue_reason: reason, site_issue_at: serverTime() });
  batch.set(db.collection("saleng_chat_messages").doc(), {
    request_id: job.id,
    saleng_id: uid,
    sender_role: "saleng",
    sender_id: uid,
    message_text: `⚠️ แจ้งปัญหาหน้างาน: ${reason}`,
    auto_message: "site_issue",
    sent_at: serverTime(),
  });
  await batch.commit();
}

// ปฏิเสธงานที่มอบหมาย / ยกเลิกงานที่รับไว้ → งานกลับไปให้ Admin เลือกซาเล้งใหม่ (หรือเปิดรับ ถ้าเปิด self-pick)
async function releaseJob(job, kind, reason) {
  const afterConfirm = job.status === "confirmed";
  const batch = db.batch();
  batch.update(db.collection("pickup_requests").doc(job.id), {
    status: releasedStatus(),
    assigned_saleng_id: null,
    assigned_saleng_name: null,
    assigned_saleng_phone: null,
    assigned_saleng_plate: null,
    match_channel: null,
    saleng_accepted: null,
    assigned_at: null,
    accepted_at: null,
    active_match_id: null,
    opened_at: SALENG_SELF_PICK_ENABLED ? serverTime() : null,
    saleng_acknowledged_at: null,
    on_the_way_at: null,
    site_issue_reason: null,
    site_issue_at: null,
    // ให้ Admin เห็นว่างานนี้ซาเล้งตีกลับ พร้อมเหตุผล (badge + กล่องเหตุผลในการ์ด)
    saleng_return_kind: kind === "decline" ? "decline" : "cancel",
    saleng_return_reason: reason,
    saleng_return_by: profile.full_name || "",
    saleng_return_at: serverTime(),
  });
  if (job.active_match_id) {
    batch.update(db.collection("request_matches").doc(job.active_match_id), {
      match_status: kind === "decline" ? "rejected" : "cancelled",
      ended_by: "saleng",
      end_reason: reason,
      ended_at: serverTime(),
      cancelled_after_confirm: afterConfirm,
    });
  }
  await batch.commit();
}

// ---------- ปิดงาน = ส่งใบเสร็จ (บังคับ) ----------
// ใบเสร็จ receipts/{requestId} + เปลี่ยนสถานะเป็น completed ใน batch เดียว (rules บังคับให้มีใบเสร็จตอนปิดงาน)
const receiptModal = document.getElementById("receiptModal");
const receiptRows = document.getElementById("receiptRows");
const receiptSummary = document.getElementById("receiptSummary");
const receiptSubmitBtn = document.getElementById("receiptSubmitBtn");
let receiptJob = null;
let receiptTypes = []; // ประเภทขยะที่เปิดใช้งาน (พร้อมราคากลาง)
const MAX_RECEIPT_ITEMS = 6; // ตรงกับ validReceipt() ใน firestore.rules (ลิมิต 1000 expressions ของ rules)
const receiptAddBtn = document.getElementById("receiptAddBtn");

function syncReceiptAddBtn() {
  const full = receiptRows.children.length >= MAX_RECEIPT_ITEMS;
  receiptAddBtn.disabled = full;
  receiptAddBtn.textContent = full ? `ครบ ${MAX_RECEIPT_ITEMS} รายการแล้ว` : "+ เพิ่มรายการ";
}

async function completeJob(job) {
  receiptJob = job;
  receiptTypes = await loadWasteTypes();
  // ประเภทที่ลูกค้าระบุในคำขอแต่ Admin ปิดใช้งานไปแล้ว ยังเลือกได้ในใบเสร็จของงานนี้
  (job.waste_types || []).forEach((name) => {
    if (!receiptTypes.some((t) => t.name === name)) receiptTypes.push({ name, price_per_kg: null });
  });
  receiptRows.innerHTML = "";
  const initial = (job.waste_types || []).filter((n) => receiptTypes.some((t) => t.name === n));
  // เริ่มไม่เกิน MAX_RECEIPT_ITEMS แถว (คำขอที่เลือกประเภทเกิน 6 อย่าง ให้ซาเล้งรวม/เลือกเอง)
  (initial.length ? initial : [receiptTypes[0] && receiptTypes[0].name]).slice(0, MAX_RECEIPT_ITEMS).forEach((name) => addReceiptRow(name));
  updateReceiptSummary();
  receiptSubmitBtn.disabled = false;
  receiptModal.classList.add("open");
}

function addReceiptRow(typeName) {
  const row = document.createElement("div");
  row.className = "receipt-row";
  row.innerHTML = `
    <select class="r-type" aria-label="ประเภทขยะ">${receiptTypes.map((t) => `<option value="${escapeHtml(t.name)}" ${t.name === typeName ? "selected" : ""}>${escapeHtml(t.name)}</option>`).join("")}</select>
    <label class="r-field"><input type="number" class="r-weight" min="0" step="0.1" inputmode="decimal" placeholder="0" aria-label="น้ำหนัก (กก.)"><span>กก.</span></label>
    <label class="r-field"><input type="number" class="r-amount" min="0" step="0.5" inputmode="decimal" placeholder="0" aria-label="ราคา (บาท)"><span>บาท</span></label>
    <button type="button" class="r-remove" aria-label="ลบรายการ">✕</button>
    <div class="r-hint"></div>`;
  const typeSel = row.querySelector(".r-type");
  const weight = row.querySelector(".r-weight");
  const amount = row.querySelector(".r-amount");
  // ราคาเริ่มต้น = น้ำหนัก × ราคากลาง จนกว่าซาเล้งจะพิมพ์ราคาเอง
  const autoFill = () => {
    const type = receiptTypes.find((t) => t.name === typeSel.value);
    row.querySelector(".r-hint").textContent = `ราคากลาง ${priceText(type)}`;
    if (amount.dataset.manual === "1" || !type || type.price_per_kg == null) return;
    const w = parseFloat(weight.value);
    amount.value = Number.isFinite(w) ? round2(w * type.price_per_kg) : "";
  };
  typeSel.addEventListener("change", () => { autoFill(); updateReceiptSummary(); });
  weight.addEventListener("input", () => { autoFill(); updateReceiptSummary(); });
  amount.addEventListener("input", () => { amount.dataset.manual = amount.value === "" ? "" : "1"; updateReceiptSummary(); });
  row.querySelector(".r-remove").addEventListener("click", () => {
    if (receiptRows.children.length > 1) row.remove();
    syncReceiptAddBtn();
    updateReceiptSummary();
  });
  receiptRows.appendChild(row);
  autoFill();
  syncReceiptAddBtn();
}

function readReceiptItems() {
  return Array.from(receiptRows.querySelectorAll(".receipt-row")).map((row) => {
    const w = parseFloat(row.querySelector(".r-weight").value);
    const a = parseFloat(row.querySelector(".r-amount").value);
    return { waste_type: row.querySelector(".r-type").value, weight_kg: round2(w), line_amount: round2(a), valid: w > 0 && a >= 0 };
  });
}

function updateReceiptSummary() {
  const t = receiptTotals(readReceiptItems().filter((i) => i.valid));
  receiptSummary.innerHTML = `
    <div><span>น้ำหนักรวม</span><b>${formatKg(t.total_weight_kg)}</b></div>
    <div><span>ยอดรวม</span><b>${formatBaht(t.total_amount)}</b></div>
    <div><span>ค่าเรียกเก็บขยะ (${t.fee_tier_label})</span><b>− ${formatBaht(t.platform_fee_amount)}</b></div>
    <div class="net"><span>ลูกค้าได้รับ</span><b>${formatBaht(t.user_received_amount)}</b></div>
    <div class="fee-note">${FEE_NOTICE} — ${FEE_TIERS.map((x) => `${x.label} ${x.fee} บาท`).join(" · ")}</div>`;
}

function closeReceiptModal() {
  receiptModal.classList.remove("open");
  receiptJob = null;
}

receiptAddBtn.addEventListener("click", () => {
  if (receiptRows.children.length >= MAX_RECEIPT_ITEMS) return;
  addReceiptRow(receiptTypes[0] && receiptTypes[0].name);
  updateReceiptSummary();
});
document.getElementById("receiptCancelBtn").addEventListener("click", closeReceiptModal);
document.getElementById("receiptForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const job = receiptJob;
  if (!job) return;
  const raw = readReceiptItems();
  if (!raw.length || raw.some((i) => !i.valid)) {
    showToast("กรอกน้ำหนัก (มากกว่า 0) และราคาให้ครบทุกรายการ", true);
    return;
  }
  // ขอบบนเดียวกับ validReceipt() ใน firestore.rules — ดักก่อนส่งให้รู้สาเหตุ
  if (raw.some((i) => i.weight_kg > 2000 || i.line_amount > 1000000)) {
    showToast("น้ำหนักต่อรายการไม่เกิน 2,000 กก. และราคาไม่เกิน 1,000,000 บาท", true);
    return;
  }
  const items = raw.map(({ waste_type, weight_kg, line_amount }) => ({ waste_type, weight_kg, line_amount }));
  receiptSubmitBtn.disabled = true;
  try {
    const batch = db.batch();
    batch.set(db.collection("receipts").doc(job.id), {
      request_id: job.id,
      user_id: job.user_id,
      saleng_id: uid,
      saleng_name: profile.full_name || "",
      items,
      ...receiptTotals(items),
      submitted_at: serverTime(),
    });
    batch.update(db.collection("pickup_requests").doc(job.id), { status: "completed", completed_at: serverTime() });
    await batch.commit();
    closeReceiptModal();
    showToast("ส่งใบเสร็จและปิดงานแล้ว ขอบคุณครับ");
  } catch (err) {
    console.error(err);
    showToast("ส่งใบเสร็จไม่สำเร็จ กรุณาลองใหม่", true);
    receiptSubmitBtn.disabled = false;
  }
});

// ---------- modal เลือกเหตุผล (ปฏิเสธ/ยกเลิก) ----------
function openReasonModal(kind, job) {
  pendingReasonAction = { kind, job };
  const deadline = job.status === "confirmed" ? cancelDeadline(job) : null;
  const back = SALENG_SELF_PICK_ENABLED ? "งานจะกลับไปเปิดให้ซาเล้งคนอื่นรับ" : "งานจะกลับไปให้ Admin มอบหมายคนอื่น";
  const until = deadline ? ` (ทำเองได้ถึง ${formatDateTime(deadline)})` : "";
  const stat = job.status === "confirmed" ? " — นับในสถิติการยกเลิกของคุณ" : "";
  reasonTitle.textContent = { decline: "ปฏิเสธงาน", cancel: "ยกเลิกงาน", issue: "แจ้งปัญหาหน้างาน" }[kind];
  reasonDesc.textContent = kind === "issue"
    ? "ระบบจะแจ้ง Admin ทันที — Admin จะติดต่อลูกค้าแล้วยกเลิกหรือนัดวันใหม่ให้"
    : `${back}${until}${stat}`;
  reasonList.innerHTML = REASONS[kind].map((r, i) =>
    `<label class="reason-item"><input type="radio" name="reason" value="${escapeHtml(r)}" ${i === 0 ? "checked" : ""}> ${escapeHtml(r)}</label>`).join("");
  reasonOther.value = "";
  reasonModal.classList.add("open");
}

function closeReasonModal() {
  reasonModal.classList.remove("open");
  pendingReasonAction = null;
}

document.getElementById("reasonCancelBtn").addEventListener("click", closeReasonModal);
reasonModal.addEventListener("click", (e) => {
  if (e.target === reasonModal) closeReasonModal();
});

reasonForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!pendingReasonAction) return;
  const { kind, job } = pendingReasonAction;
  const picked = reasonForm.querySelector('input[name="reason"]:checked');
  const reason = reasonOther.value.trim() || (picked ? picked.value : "");
  if (!reason) {
    showToast("เลือกหรือพิมพ์เหตุผลก่อน", true);
    return;
  }
  // หลัง Admin ยืนยัน: เช็กกำหนดเวลาอีกรอบ (เปิด modal ค้างไว้จนเลยเวลาได้)
  if (kind !== "issue" && !canSalengSelfCancel(job)) {
    closeReasonModal();
    showToast("เลยเวลาที่ปฏิเสธ/ยกเลิกเองได้แล้ว — ขอผ่าน Admin", true);
    window.location.href = `../chat/index.html?id=${encodeURIComponent(job.id)}&draft=cancel`;
    return;
  }

  const submitBtn = document.getElementById("reasonSubmitBtn");
  submitBtn.disabled = true;
  try {
    if (kind === "issue") {
      await reportSiteIssue(job, reason);
      closeReasonModal();
      showToast("แจ้ง Admin แล้ว — รอ Admin ติดต่อลูกค้า");
      return;
    }
    await releaseJob(job, kind, reason);
    closeReasonModal();
    showToast(kind === "decline" ? "ปฏิเสธงานแล้ว — Admin จะมอบหมายคนอื่น" : (SALENG_SELF_PICK_ENABLED ? "ยกเลิกงานแล้ว — งานกลับไปเปิดให้คนอื่นรับ" : "ยกเลิกงานแล้ว — Admin จะมอบหมายคนอื่น"));
  } catch (err) {
    console.error(err);
    showToast("ทำรายการไม่สำเร็จ กรุณาลองใหม่", true);
  } finally {
    submitBtn.disabled = false;
  }
});
