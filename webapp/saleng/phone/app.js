// หน้าจอมือถือจำลอง (demo) — badge บนไอคอนแอปกรีนซาเล้ง = salengBadgeCount() (saleng-helpers.js)
// คือ งานที่ Admin มอบหมายแต่ยังไม่กดรับทราบ + ข้อความใหม่จาก Admin — ตัวเลขเดียวกับ (n) บนแท็บของหน้างาน saleng/jobs/
// มีงาน/ข้อความใหม่เข้ามาระหว่างเปิดหน้านี้ → แจ้งเตือนเด้งจากด้านบน แตะเพื่อเปิดงาน/แชทนั้น
// ใช้ข้อมูลจริงจาก Firestore ของซาเล้งที่ login อยู่ใน browser นี้ (ไม่มี push notification จาก server จริง)

const appBadge = document.getElementById("appBadge");
const notif = document.getElementById("notif");
const hint = document.getElementById("hint");

let uid = null;
let jobs = [];
let chats = new Map(); // requestId → ข้อความ
let jobsLoaded = false;
let chatsLoaded = false;
let knownAckIds = null; // งานที่รอรับทราบที่เคยเห็นแล้ว (null = ยังไม่โหลดรอบแรก ไม่ต้องเด้ง)
const openedAt = Date.now();
const seenMessageKeys = new Set();

// ---------- นาฬิกา / ปฏิทิน (status bar, widget, ไอคอนปฏิทินและนาฬิกา) ----------
function drawTicks(groupId, cx, r1, r2, width) {
  const g = document.getElementById(groupId);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    const inner = i % 3 === 0 ? r1 - 3 : r1;
    line.setAttribute("x1", cx + inner * Math.sin(a));
    line.setAttribute("y1", cx - inner * Math.cos(a));
    line.setAttribute("x2", cx + r2 * Math.sin(a));
    line.setAttribute("y2", cx - r2 * Math.cos(a));
    line.setAttribute("stroke-width", width);
    g.appendChild(line);
  }
}
drawTicks("ticks", 50, 38, 42, 2);
drawTicks("iconTicks", 30, 18, 21, 1.4);

function rotate(id, cx, deg) {
  document.getElementById(id).setAttribute("transform", `rotate(${deg} ${cx} ${cx})`);
}

function tickClock() {
  const now = new Date();
  document.getElementById("sbTime").textContent = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
  const weekday = now.toLocaleDateString("th-TH", { weekday: "long" });
  document.getElementById("wdDay").textContent = weekday.toUpperCase();
  document.getElementById("wdNum").textContent = now.getDate();
  document.getElementById("calDay").textContent = now.toLocaleDateString("th-TH", { weekday: "short" });
  document.getElementById("calNum").textContent = now.getDate();
  const h = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
  const m = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  rotate("handH", 50, h);
  rotate("handM", 50, m);
  rotate("handS", 50, now.getSeconds() * 6);
  rotate("icH", 30, h);
  rotate("icM", 30, m);
}
tickClock();
setInterval(tickClock, 1000);

// ---------- เปิดแอป ----------
function launch(url, fromEl) {
  try {
    sessionStorage.setItem(PHONE_DEMO_KEY, "1");
  } catch (err) {
    // ไม่มี sessionStorage — เปิดได้ แค่ไม่มีแถบ home ในแอป
  }
  const screen = document.getElementById("screen");
  const sr = screen.getBoundingClientRect();
  const r = (fromEl || screen).getBoundingClientRect();
  const cover = document.createElement("div");
  cover.className = "launch";
  cover.style.setProperty("--x", `${r.left + r.width / 2 - sr.left}px`);
  cover.style.setProperty("--y", `${r.top + r.height / 2 - sr.top}px`);
  screen.appendChild(cover);
  setTimeout(() => { window.location.href = url; }, 330);
}

const salengApp = document.getElementById("salengApp");
salengApp.addEventListener("click", () => {
  launch(uid ? "../jobs/index.html" : "../login/index.html", salengApp.querySelector(".app-icon"));
});

// ---------- แจ้งเตือนเด้ง ----------
let notifTimer = null;
let notifUrl = null;
function showNotif(title, text, url) {
  clearTimeout(notifTimer);
  notifUrl = url;
  document.getElementById("notifTitle").textContent = title;
  document.getElementById("notifText").textContent = text;
  notif.classList.remove("leaving");
  notif.hidden = true;
  void notif.offsetWidth; // เริ่ม animation ใหม่
  notif.hidden = false;
  if (navigator.vibrate) navigator.vibrate(150);
  notifTimer = setTimeout(hideNotif, 6000);
}
function hideNotif() {
  notif.classList.add("leaving");
  setTimeout(() => { notif.hidden = true; }, 300);
}
notif.addEventListener("click", () => {
  clearTimeout(notifTimer);
  launch(notifUrl, notif);
});

// ---------- badge ----------
function render() {
  if (!jobsLoaded || !chatsLoaded) return;
  const count = salengBadgeCount(jobs, chats, loadSeenState(uid));
  const before = appBadge.hidden ? 0 : Number(appBadge.dataset.count || 0);
  appBadge.hidden = !count;
  appBadge.dataset.count = count;
  appBadge.textContent = count > 99 ? "99+" : count;
  if (count > before) {
    appBadge.classList.remove("pop");
    void appBadge.offsetWidth;
    appBadge.classList.add("pop");
  }
  hint.textContent = count ? "แตะไอคอนกรีนซาเล้งเพื่อดูงาน" : "ยังไม่มีงานหรือข้อความใหม่";
}

function slotShort(job) {
  const label = SLOT_LABEL[job.time_slot] || "";
  const d = job.requested_date ? new Date(`${job.requested_date}T00:00:00`) : null;
  const day = d ? d.toLocaleDateString("th-TH", { day: "numeric", month: "short" }) : "-";
  return `${day} ${label}`.trim();
}

function notifyNewJobs() {
  const ackIds = new Set(jobs.filter(needsSalengAck).map((j) => j.id));
  if (knownAckIds) {
    jobs.filter((j) => ackIds.has(j.id) && !knownAckIds.has(j.id)).forEach((job) => {
      showNotif("📌 งานใหม่จาก Admin", `${requestCode(job.id, job)} · ${slotShort(job)} · ต.${job.sub_district || "-"} — แตะเพื่อรับทราบงาน`, "../jobs/index.html");
    });
  }
  knownAckIds = ackIds;
}

function notifyNewMessages(snap) {
  snap.docChanges().forEach((change) => {
    if (change.type !== "added") return;
    const msg = change.doc.data();
    if (seenMessageKeys.has(change.doc.id)) return;
    seenMessageKeys.add(change.doc.id);
    if (msg.sender_role !== "admin" || messageMillis(msg) < openedAt) return;
    const job = jobs.find((j) => j.id === msg.request_id);
    showNotif(`💬 Admin${job ? ` · ${requestCode(job.id, job)}` : ""}`, msg.message_text || "", `../chat/index.html?id=${encodeURIComponent(msg.request_id)}`);
  });
}

// ---------- ข้อมูล (real-time) ----------
auth.onAuthStateChanged((user) => {
  if (!user) {
    uid = null;
    appBadge.hidden = true;
    hint.textContent = "ยังไม่ได้เข้าสู่ระบบซาเล้ง — แตะไอคอนเพื่อเข้าสู่ระบบ";
    return;
  }
  uid = user.uid;
  const onError = (err) => {
    console.error(err);
    hint.textContent = "บัญชีที่ login อยู่ไม่ใช่ซาเล้งที่อนุมัติแล้ว — แตะไอคอนเพื่อเปิดแอป";
  };

  db.collection("pickup_requests").where("assigned_saleng_id", "==", uid).onSnapshot((snap) => {
    jobs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    jobsLoaded = true;
    notifyNewJobs();
    render();
  }, onError);

  db.collection("saleng_chat_messages").where("saleng_id", "==", uid).onSnapshot((snap) => {
    chats = new Map();
    snap.docs.forEach((doc) => {
      const msg = doc.data();
      if (!chats.has(msg.request_id)) chats.set(msg.request_id, []);
      chats.get(msg.request_id).push(msg);
    });
    // เด้งเฉพาะข้อความจาก Admin ที่ส่งหลังเปิดหน้านี้
    notifyNewMessages(snap);
    chatsLoaded = true;
    render();
  }, onError);
});

// กลับมาที่แท็บนี้ (เช่น จากหน้าแชท) — อ่านสถานะ "เห็นแล้ว" ใหม่
window.addEventListener("pageshow", render);
window.addEventListener("storage", render);
