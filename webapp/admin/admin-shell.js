// แถบหัวของหน้า admin (ใช้ร่วมกันทุกหน้า admin) — แถวบน: แบรนด์ + เมนู "จัดการ" + บัญชี,
// แถวล่าง (เฉพาะหน้าคำขอ dashboard/): แท็บกรองสถานะ #filterRow ของหน้านั้น — หน้าอื่นไม่มีแถวนี้ — คู่กับ admin-shell.css
// renderAdminHeader({ active: "requests" | "salengs" | "banners" | "prices" | "reports", name, onAiSettings, onLogout })
// onAiSettings ไม่ส่งมา = ไม่แสดงปุ่มตั้งค่า AI (หน้าที่ไม่มีปุ่ม AI)

// ทุกหน้า admin รวมอยู่ในเมนู "จัดการ" (dropdown) — "จัดการคำสั่ง" = หน้าคำขอเรียกรถซาเล้ง (dashboard/)
const ADMIN_MANAGE_PAGES = [
  { key: "requests", href: "../dashboard/index.html", icon: "📋", label: "จัดการคำสั่ง" },
  { key: "salengs", href: "../salengs/index.html", icon: "🛺", label: "ซาเล้ง" },
  { key: "prices", href: "../prices/index.html", icon: "💰", label: "ราคากลาง" },
  { key: "banners", href: "../banners/index.html", icon: "🖼️", label: "Banner" },
  { key: "reports", href: "../reports/index.html", icon: "📊", label: "รายงาน" },
];

function renderAdminHeader({ active, name, onAiSettings, onLogout }) {
  const header = document.getElementById("adminHeader");
  const initial = (name || "A").trim().charAt(0);
  const activePage = ADMIN_MANAGE_PAGES.find((pg) => pg.key === active);

  header.innerHTML = `
    <div class="admin-header-inner">
      <a class="admin-brand" href="../dashboard/index.html">
        <img src="../../assets/logo.png" alt="" class="admin-brand-logo">
        <span class="admin-brand-name">เรียกรถซาเล้ง</span>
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
    ${active === "requests" ? '<div class="admin-tabs" id="adminTabs"><div class="admin-tabs-inner"></div></div>' : ""}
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
