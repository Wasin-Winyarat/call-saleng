// Badge แจ้งเตือน — ฝั่ง user: ข้อความใหม่จาก Admin + สถานะคำขอที่เปลี่ยนไปตั้งแต่เปิดดูครั้งล่าสุด
// ฝั่ง admin (admin/dashboard): ข้อความใหม่จากลูกค้า (ใช้ key แยกตาม uid ของ admin)
// เก็บ "เห็นแล้วถึงตรงไหน" ไว้ใน localStorage ของ browser (แยกตาม uid) — ไม่เพิ่ม collection/field ใน Firestore
// ข้อจำกัด: สถานะ "อ่านแล้ว" ไม่ sync ข้ามเครื่อง/browser (เปิดเครื่องใหม่จะเห็น badge ของข้อความเก่าอีกรอบ)

const SEEN_KEY_PREFIX = "greensaleng_seen_";
const SEEN_CHANGED_EVENT = "greensaleng-seen-changed"; // bottom-nav.js ฟังเพื่ออัปเดต badge
const INITIAL_STATUS = "pending_admin_review"; // คำขอที่ยังไม่เคยบันทึกว่าเห็น ถือว่าเห็นสถานะเริ่มต้นแล้ว

// สถานะที่ลูกค้าเห็น = status ของคำขอ ยกเว้นงาน confirmed ที่ซาเล้งกด "กำลังไปรับ" แล้ว (on_the_way_at) → "on_the_way"
// (ไม่ใช่ status จริงใน Firestore — ใช้กับป้ายสถานะ/แถบขั้นตอนใน request-helpers.js และ badge "อัปเดตใหม่" ทุกหน้า)
function progressKey(data) {
  if (!data) return "";
  return data.status === "confirmed" && data.on_the_way_at ? "on_the_way" : data.status;
}

function loadSeenState(uid) {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEEN_KEY_PREFIX + uid));
    if (parsed && parsed.status && parsed.chat) return parsed;
  } catch (err) {
    // localStorage ใช้ไม่ได้ (private mode ฯลฯ) — ใช้ค่าว่างแทน badge จะแสดงทุกครั้งที่เปิดหน้า
  }
  return { status: {}, chat: {} };
}

function saveSeenState(uid, seen) {
  try {
    localStorage.setItem(SEEN_KEY_PREFIX + uid, JSON.stringify(seen));
  } catch (err) {
    // เงียบไว้ — badge ยังทำงานได้ใน session นี้
  }
  window.dispatchEvent(new Event(SEEN_CHANGED_EVENT));
}

function seenStatusOf(seen, requestId) {
  return seen.status[requestId] || INITIAL_STATUS;
}

function hasStatusUpdate(seen, requestId, status) {
  return !!status && seenStatusOf(seen, requestId) !== status;
}

function messageMillis(msg) {
  return msg.sent_at && msg.sent_at.toMillis ? msg.sent_at.toMillis() : 0;
}

// messages = array ของ data จาก chat_messages ของคำขอนั้น, fromRole = ฝั่งที่ส่งมาหาเรา ("admin" หรือ "user")
function countUnreadMessages(seen, requestId, messages, fromRole) {
  const lastSeen = seen.chat[requestId] || 0;
  return messages.filter((msg) => msg.sender_role === fromRole && messageMillis(msg) > lastSeen).length;
}

// ฝั่ง user: ข้อความใหม่จาก Admin
function countUnreadAdminMessages(seen, requestId, messages) {
  return countUnreadMessages(seen, requestId, messages, "admin");
}

function latestMessageMillis(messages) {
  return messages.reduce((max, msg) => Math.max(max, messageMillis(msg)), 0);
}

// ---------- หน้าจอมือถือจำลอง (phone/?app=user|saleng) สำหรับถ่ายวิดีโอ demo ----------
// แตะไอคอนแอปบนหน้าจอมือถือ → จำ role ไว้ใน sessionStorage ของแท็บนี้ แล้วทุกหน้าของ role นั้นมีแถบ home ด้านล่าง
// แตะเพื่อกลับหน้าจอหลัก (เปิดหน้าเว็บตรงๆ โดยไม่ผ่านหน้าจอมือถือจะไม่มีแถบ)
const PHONE_DEMO_KEY = "greensaleng_phone_demo";

function phoneDemoApp() {
  try {
    return sessionStorage.getItem(PHONE_DEMO_KEY);
  } catch (err) {
    return null;
  }
}

(function mountPhoneHomeBar() {
  const app = phoneDemoApp();
  const path = window.location.pathname;
  if (!app || /\/(admin|phone)\//.test(path)) return;
  const isSalengPage = /\/saleng\//.test(path);
  if ((app === "saleng") !== isSalengPage) return;
  window.addEventListener("DOMContentLoaded", () => {
    const bar = document.createElement("a");
    bar.href = isSalengPage ? "../../phone/index.html?app=saleng" : "../phone/index.html?app=user";
    bar.setAttribute("aria-label", "กลับหน้าจอหลักของมือถือ");
    // padding + background-clip: แถบบาง 5px แต่พื้นที่แตะสูง ~23px
    bar.style.cssText = "box-sizing:content-box;position:fixed;left:50%;bottom:0;transform:translateX(-50%);width:134px;height:5px;" +
      "padding:9px 0;background:rgba(0,0,0,.55);background-clip:content-box;border-radius:12px;z-index:1000;";
    document.body.appendChild(bar);
    // หน้าฝั่งลูกค้ามีเมนูด้านล่าง — เว้นที่ให้แถบ home ไม่ทับปุ่มเมนู
    const style = document.createElement("style");
    style.textContent = ".bottom-nav { padding-bottom: 20px !important; }";
    document.head.appendChild(style);
  });
})();
