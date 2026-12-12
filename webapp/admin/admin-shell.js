// แถบหัวของหน้า admin (ใช้ร่วมกันทุกหน้า admin) — แถวบน: แบรนด์ + เมนู "จัดการ" + บัญชี, แถวล่าง: แท็บสถานะคำขอ — คู่กับ admin-shell.css
// renderAdminHeader({ active: "requests" | "salengs" | "banners" | "prices" | "reports", name, onAiSettings, onLogout })
// onAiSettings ไม่ส่งมา = ไม่แสดงปุ่มตั้งค่า AI (หน้าที่ไม่มีปุ่ม AI)

// แถบสถานะคำขอ = เมนูหลักของ admin (แถวที่ 2 ของหัว) — ชื่อตรงกับ #filterRow ใน dashboard/index.html
// หน้า dashboard: ย้าย #filterRow ของหน้าขึ้นมาไว้ในหัว (ปุ่มกรองในหน้าเดิม + ตัวเลขนับ)
// หน้าอื่น: เป็นลิงก์ไป dashboard พร้อม ?status= ให้เปิดแท็บนั้น
const ADMIN_REQUEST_TABS = [
  { status: "pending_admin_review", label: "รอมอบหมายซาเล้ง" },
  { status: "open_for_saleng", label: "เปิดให้สาเล้งรับงาน", selfPickOnly: true },
  // งานใหม่ไม่ผ่าน "รอ Confirm" แล้ว (มอบหมาย = ยืนยันทันที) — หน้าอื่นไม่นับจำนวน จึงซ่อนลิงก์นี้เว้นแต่เปิด self-pick;
  // งานเก่าที่ค้างยังเห็นได้จากแท็บในหน้าคำขอ (ขึ้นเองเมื่อมีงาน) หรือ "ทั้งหมด"
  { status: "pending_match_confirm", label: "รอ Confirm", selfPickOnly: true },
  { status: "confirmed", label: "ยืนยันแล้ว" },
  { status: "completed", label: "เสร็จสิ้น" },
  { status: "cancelled", label: "ยกเลิกแล้ว" },
  { status: "", label: "ทั้งหมด" },
];

// หน้าจัดการอื่นๆ รวมอยู่ในเมนู "จัดการ" (dropdown)
const ADMIN_MANAGE_PAGES = [
  { key: "salengs", href: "../salengs/index.html", icon: "🛺", label: "ซาเล้ง" },
  { key: "prices", href: "../prices/index.html", icon: "💰", label: "ราคากลาง" },
  { key: "banners", href: "../banners/index.html", icon: "🖼️", label: "Banner" },
  { key: "reports", href: "../reports/index.html", icon: "📊", label: "รายงาน" },
];

function renderAdminHeader({ active, name, onAiSettings, onLogout }) {
  const header = document.getElementById("adminHeader");
  const initial = (name || "A").trim().charAt(0);
  const activePage = ADMIN_MANAGE_PAGES.find((pg) => pg.key === active);
  const selfPick = typeof SALENG_SELF_PICK_ENABLED !== "undefined" && SALENG_SELF_PICK_ENABLED;
  const statusLinks = ADMIN_REQUEST_TABS
    .filter((t) => !t.selfPickOnly || selfPick)
    .map((t) => `<a class="chip" href="../dashboard/index.html${t.status ? `?status=${t.status}` : "?status=all"}">${t.label}</a>`)
    .join("");

  header.innerHTML = `
    <div class="admin-header-inner">
      <a class="admin-brand" href="../dashboard/index.html">
        <img src="../../assets/logo.png" alt="" class="admin-brand-logo">
        <span class="admin-brand-name">กรีนซาเล้ง</span>
        <span class="admin-brand-tag">Admin</span>
      </a>
      <details class="admin-menu${activePage ? " active" : ""}" id="adminMenu">
        <summary class="admin-menu-btn"><span aria-hidden="true">${activePage ? activePage.icon : "☰"}</span>${activePage ? activePage.label : "จัดการ"}<span class="admin-menu-caret" aria-hidden="true">▾</span></summary>
        <nav class="admin-menu-list" aria-label="เมนูจัดการ">
          ${ADMIN_MANAGE_PAGES.map((pg) => `<a class="admin-nav-item${pg.key === active ? " active" : ""}" href="${pg.href}"${pg.key === active ? ' aria-current="page"' : ""}><span aria-hidden="true">${pg.icon}</span>${pg.label}</a>`).join("")}
        </nav>
      </details>
      <div class="admin-account">
        <a class="admin-icon-btn" id="adminManualLink" href="../../manual/admin-manual.pdf" target="_blank" rel="noopener" title="คู่มือการใช้งาน (PDF)" aria-label="คู่มือการใช้งาน" style="text-decoration:none;">📘<span class="admin-icon-btn-label">คู่มือ</span></a>
        ${onAiSettings ? '<button type="button" class="admin-icon-btn" id="adminAiSettingsBtn" title="ตั้งค่า AI" aria-label="ตั้งค่า AI">⚙️<span class="admin-icon-btn-label">ตั้งค่า AI</span></button>' : ""}
        <div class="admin-user" title="${escapeHtmlAttr(name)}">
          <span class="admin-avatar" aria-hidden="true">${escapeHtmlAttr(initial)}</span>
          <span class="admin-user-name">${escapeHtmlAttr(name)}</span>
        </div>
        <button type="button" class="admin-logout" id="adminLogoutBtn">ออกจากระบบ</button>
      </div>
    </div>
    <div class="admin-tabs" id="adminTabs">
      <div class="admin-tabs-inner">${active === "requests" ? "" : `<nav class="chip-row" aria-label="สถานะคำขอ">${statusLinks}</nav>`}</div>
    </div>
  `;

  // หน้าคำขอ: ย้ายแท็บกรองสถานะของหน้า (event listener ติดไปด้วย) ขึ้นมาเป็นเมนูหลัก
  const filterRow = active === "requests" && document.getElementById("filterRow");
  if (filterRow) header.querySelector(".admin-tabs-inner").appendChild(filterRow);

  // ปิด dropdown เมื่อคลิกนอกเมนู / กด Esc
  const menu = document.getElementById("adminMenu");
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") menu.open = false; });
  // กลับมาหน้านี้ด้วยปุ่ม back (หน้าคืนจาก back-forward cache) → เมนูต้องหุบ ไม่ค้างเปิดไว้
  window.addEventListener("pageshow", (e) => { if (e.persisted) menu.open = false; });

  if (onAiSettings) document.getElementById("adminAiSettingsBtn").addEventListener("click", onAiSettings);
  document.getElementById("adminLogoutBtn").addEventListener("click", onLogout);
}

function escapeHtmlAttr(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML.replace(/"/g, "&quot;");
}
