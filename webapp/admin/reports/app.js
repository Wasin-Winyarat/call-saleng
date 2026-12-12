// หน้ารายงาน + ค้นหาของ Admin — อ่านข้อมูลอย่างเดียว (ไม่มีการเขียน Firestore จากหน้านี้)
// โหลดคำขอตามช่วงวันที่ส่งคำขอ (created_at) จาก Firestore แล้วกรอง/นับ/ค้นหาฝั่ง browser
// (Firestore ค้นข้อความแบบ "มีคำนี้อยู่ข้างใน" ไม่ได้ และข้อมูลระดับโปรเจกต์นี้ดึงมาคำนวณฝั่ง client ได้สบาย)

const toast = document.getElementById("toast");
const loadState = document.getElementById("loadState");
const rangeSelect = document.getElementById("rangeSelect");
const customStart = document.getElementById("customStart");
const customEnd = document.getElementById("customEnd");
const areaSelect = document.getElementById("areaSelect");
const wasteSelect = document.getElementById("wasteSelect");
const statusSelect = document.getElementById("statusSelect");
const searchInput = document.getElementById("searchInput");
const rangeLabel = document.getElementById("rangeLabel");

const state = {
  range: null,
  requests: [], // คำขอในช่วงวันที่ [{ id, ...data }]
  activeRequests: [], // คำขอที่ยังไม่จบทั้งหมด (ใช้นับงานที่ซาเล้งถืออยู่)
  salengs: [], // saleng_accounts [{ id, ...data }]
  matches: [], // request_matches [{ id, ...data }]
  tab: "overview",
  sort: { key: "created_at", dir: -1 },
  loaded: false,
};

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

// ---------- ตัวเลือกในตัวกรอง ----------
areaSelect.innerHTML += SERVICE_SUB_DISTRICTS.map((sd) => `<option value="${sd}">ตำบล${sd}</option>`).join("");
statusSelect.innerHTML += REPORT_STATUS_ORDER.map((s) => `<option value="${s}">${REPORT_STATUS_LABEL[s]}</option>`).join("");

// ---------- auth guard: admin เท่านั้น ----------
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
    renderAdminHeader({
      active: "reports",
      name: profileSnap.data().full_name,
      onLogout: async () => {
        await auth.signOut();
        window.location.href = "../index.html";
      },
    });
    const [, , wasteTypes] = await Promise.all([loadRequests(), loadSupportingData(), loadWasteTypes({ includeInactive: true })]);
    // ประเภทขยะจาก waste_types (รวมที่ปิดใช้งาน) + ชื่อที่มีอยู่ในคำขอเก่า
    const wasteNames = [...new Set([...wasteTypes.map((t) => t.name), ...state.requests.flatMap((r) => r.waste_types || [])])];
    wasteSelect.innerHTML += wasteNames.map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join("");
    state.loaded = true;
    render();
  } catch (err) {
    console.error(err);
    loadState.hidden = false;
    loadState.textContent = err.code === "permission-denied"
      ? "โหลดข้อมูลไม่สำเร็จ: บัญชีนี้ไม่มีสิทธิ์ admin"
      : "โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชหน้าใหม่";
  }
});

// ---------- โหลดข้อมูล ----------
async function loadRequests() {
  state.range = resolveRange(rangeSelect.value, customStart.value, customEnd.value);
  const snap = await db.collection("pickup_requests")
    .where("created_at", ">=", state.range.start)
    .where("created_at", "<", state.range.end)
    .orderBy("created_at", "desc")
    .get();
  state.requests = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const lastDay = new Date(state.range.end.getTime() - DAY_MS);
  rangeLabel.textContent = `รายการที่สร้างระหว่าง ${formatThaiDate(state.range.start)} – ${formatThaiDate(lastDay)} · ${state.requests.length} รายการ`;
}

async function loadSupportingData() {
  const [activeSnap, salengSnap, matchSnap] = await Promise.all([
    db.collection("pickup_requests").where("status", "in", IN_PROGRESS_STATUSES).get(),
    db.collection("saleng_accounts").get(),
    db.collection("request_matches").get(),
  ]);
  state.activeRequests = activeSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  state.salengs = salengSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  state.matches = matchSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function reloadRange() {
  if (!state.loaded) return;
  loadState.hidden = false;
  loadState.textContent = "กำลังโหลดข้อมูล...";
  try {
    await loadRequests();
    render();
  } catch (err) {
    console.error(err);
    showToast("โหลดข้อมูลช่วงวันที่นี้ไม่สำเร็จ", true);
  }
}

// ---------- ตัวกรอง ----------
rangeSelect.addEventListener("change", () => {
  const custom = rangeSelect.value === "custom";
  document.getElementById("customStartWrap").hidden = !custom;
  document.getElementById("customEndWrap").hidden = !custom;
  if (custom && !customStart.value) {
    customEnd.value = ymd(new Date());
    customStart.value = ymd(new Date(Date.now() - 29 * DAY_MS));
  }
  reloadRange();
});
customStart.addEventListener("change", reloadRange);
customEnd.addEventListener("change", reloadRange);
[areaSelect, wasteSelect, statusSelect].forEach((el) => el.addEventListener("change", render));
searchInput.addEventListener("input", () => renderSearch());

// กรองตามประเภทขยะ/สถานะ (ไม่รวมตำบล — ใช้กับตารางเปรียบเทียบตำบล)
function baseFiltered() {
  const waste = wasteSelect.value;
  const status = statusSelect.value;
  return state.requests.filter((r) =>
    (!waste || (r.waste_types || []).includes(waste)) && (!status || r.status === status));
}

function filtered() {
  const area = areaSelect.value;
  return baseFiltered().filter((r) => !area || r.sub_district === area);
}

// ---------- แท็บ ----------
document.querySelectorAll("#tabRow .chip").forEach((chip) => {
  chip.addEventListener("click", () => switchTab(chip.dataset.tab));
});

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll("#tabRow .chip").forEach((c) => c.classList.toggle("active", c.dataset.tab === tab));
  document.querySelectorAll(".report-tab").forEach((s) => { s.hidden = s.id !== `tab-${tab}`; });
  render();
}

document.getElementById("printBtn").addEventListener("click", () => window.print());

function render() {
  if (!state.loaded) return;
  loadState.hidden = true;
  if (state.tab === "overview") renderOverview();
  if (state.tab === "area") renderArea();
  if (state.tab === "saleng") renderSaleng();
  if (state.tab === "search") renderSearch();
}

// ---------- ส่วนประกอบ HTML ----------
function statCard(label, value, sub = "", tone = "") {
  return `<div class="stat-card ${tone}"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div>${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ""}</div>`;
}

// รายการแท่งแนวนอน — entries: [[label, count]]
function barList(entries, emptyText = "ไม่มีข้อมูล") {
  if (!entries.length) return `<div class="empty-small">${emptyText}</div>`;
  const max = Math.max(...entries.map(([, c]) => c), 1);
  return `<div class="bar-list">${entries.map(([label, count]) => `
    <div class="bar-row">
      <div class="bar-label" title="${escapeHtml(label)}">${escapeHtml(label)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${(count / max) * 100}%"></div></div>
      <div class="bar-value">${count}</div>
    </div>`).join("")}</div>`;
}

function panel(title, body, extraClass = "") {
  return `<div class="report-panel ${extraClass}"><div class="report-panel-title">${title}</div>${body}</div>`;
}

function statusPill(status) {
  return `<span class="status-pill ${escapeHtml(status)}">${escapeHtml(REPORT_STATUS_LABEL[status] || status)}</span>`;
}

function requestLink(id) {
  return `../dashboard/index.html?open=${encodeURIComponent(id)}`;
}

// ---------- แท็บภาพรวม ----------
const STATUS_COLOR = {
  pending_admin_review: "#E0A43B",
  open_for_saleng: "#8FB3C9",
  pending_match_confirm: "#B39DDB",
  confirmed: "#3F8FB5",
  completed: "#2E7D4F",
  cancelled: "#C8553D",
};

// กราฟโดนัทสถานะ: ตรงกลาง = จำนวนรายการทั้งหมด, ข้างๆ = จำนวน/% ต่อสถานะ + อัตราสำเร็จ
// สถานะ flow เดิม (เปิดให้ซาเล้งรับเอง / รอ Confirm) แสดงเฉพาะเมื่อมีรายการค้าง
function statusDonut(counts, total) {
  const statuses = REPORT_STATUS_ORDER.filter((s) => !LEGACY_STATUSES.includes(s) || counts[s] > 0);
  const r = 52;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total ? statuses.filter((s) => counts[s] > 0).map((s) => {
    const len = (counts[s] / total) * circ;
    const arc = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${STATUS_COLOR[s]}" stroke-width="22"
      stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}"><title>${REPORT_STATUS_LABEL[s]}: ${counts[s]}</title></circle>`;
    offset += len;
    return arc;
  }).join("") : "";
  return `
    <div class="status-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="สถานะรายการ ทั้งหมด ${total} รายการ">
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="var(--color-neutral-300)" stroke-width="22"></circle>
        <g transform="rotate(-90 70 70)">${arcs}</g>
        <text x="70" y="68" text-anchor="middle" class="donut-total">${total}</text>
        <text x="70" y="88" text-anchor="middle" class="donut-caption">รายการทั้งหมด</text>
      </svg>
      <div class="status-legend">
        ${statuses.map((s) => `
          <div class="legend-row" data-status="${s}">
            <span class="legend-dot" style="background:${STATUS_COLOR[s]}"></span>
            <span class="legend-label">${escapeHtml(REPORT_STATUS_LABEL[s])}</span>
            <b class="legend-value">${counts[s]}</b>
            <small>${percent(counts[s], total)}</small>
          </div>`).join("")}
        <div class="legend-rate">อัตราสำเร็จ <b>${percent(counts.completed, total)}</b> <small>(เสร็จสิ้น ÷ ทั้งหมด)</small></div>
      </div>
    </div>`;
}

function renderOverview() {
  const list = filtered();
  const counts = statusCounts(list);
  const total = list.length;
  const daily = dailyCounts(list, state.range);
  const maxDaily = Math.max(...daily.map((d) => d.count), 1);

  const statusChart = statusDonut(counts, total);

  const showEvery = Math.ceil(daily.length / 10);
  const chart = `<div class="day-chart" role="img" aria-label="จำนวนรายการรายวัน">${daily.map((d, i) => `
    <div class="day-col" title="${d.day}: ${d.count} รายการ">
      <div class="day-count">${d.count || ""}</div>
      <div class="day-bar" style="height:${(d.count / maxDaily) * 100}%"></div>
      <div class="day-label">${i % showEvery === 0 ? d.day.slice(8) + "/" + d.day.slice(5, 7) : ""}</div>
    </div>`).join("")}</div>`;

  const review = averageGap(list, "created_at", "opened_at");
  const pick = averageGap(list, "opened_at", "accepted_at");
  const channels = countBy(list, (r) => r.match_channel);
  const channelName = { self_pick: "ซาเล้งกดรับเอง", admin_assign: "Admin มอบหมาย" };
  const channelTotal = channels.reduce((s, [, c]) => s + c, 0);

  const weekday = WEEKDAY_NAMES.map((name, i) => [name, list.filter((r) => r.requested_date && new Date(`${r.requested_date}T00:00:00`).getDay() === i).length]);

  document.getElementById("tab-overview").innerHTML = `
    <div class="overview-top">
      ${panel("📊 สถานะรายการ", statusChart, "status-panel")}
      ${panel("📈 จำนวนรายการรายวัน", chart)}
    </div>
    <div class="panel-grid">
      ${panel("📍 แยกตามตำบล", barList(countBy(list, (r) => r.sub_district)))}
      ${panel("♻️ แยกตามประเภทขยะ <span class='panel-note'>(1 รายการเลือกได้หลายประเภท จึงนับซ้ำ)</span>", barList(countBy(list, (r) => r.waste_types || [])))}
      ${panel("🕒 แยกตามรอบเวลาที่นัด", barList(countBy(list, (r) => SLOT_NAMES[r.time_slot] || r.time_slot)))}
      ${panel("📅 แยกตามวันในสัปดาห์ (วันนัด)", barList(weekday.filter(([, c]) => c > 0)))}
      ${panel("⏱️ ประสิทธิภาพการทำงาน", `
        <div class="kv"><span>สร้างรายการ → Admin เปิดงาน (เฉลี่ย)</span><b>${formatDuration(review.avg)}</b><small>${review.n} รายการ</small></div>
        <div class="kv"><span>เปิดงาน → ซาเล้งรับ (เฉลี่ย)</span><b>${formatDuration(pick.avg)}</b><small>${pick.n} รายการ</small></div>
        ${channels.map(([k, c]) => `<div class="kv"><span>${escapeHtml(channelName[k] || k)}</span><b>${c}</b><small>${percent(c, channelTotal)}</small></div>`).join("")}
      `)}
      ${panel("❌ เหตุผลการยกเลิก", barList(countBy(list.filter((r) => r.status === "cancelled"), (r) => (r.cancel_reason || "ไม่ระบุเหตุผล").trim()).slice(0, 10), "ไม่มีรายการที่ถูกยกเลิก"))}
    </div>
  `;
}

// ---------- แท็บตามตำบล ----------
function areaSummary(list) {
  const counts = statusCounts(list);
  return {
    // ซาเล้งที่ถูกจับคู่จริงในคำขอชุดนี้ (ตามช่วงวันที่/ตัวกรอง) — ต่างจาก registeredSalengs ที่ดูจากตำบลที่ลงทะเบียน
    matchedSalengs: new Set(list.map((r) => r.assigned_saleng_id).filter(Boolean)).size,
    total: list.length,
    completed: counts.completed,
    cancelled: counts.cancelled,
    inProgress: IN_PROGRESS_STATUSES.reduce((s, k) => s + counts[k], 0),
    customers: new Set(list.map((r) => r.user_id)).size,
  };
}

// ซาเล้งที่ลงทะเบียนตำบลนี้ (อนุมัติแล้ว ไม่ถูกระงับ) — ค่าปัจจุบัน ไม่ขึ้นกับช่วงวันที่/ตัวกรอง; 0 = ไม่มีใครเห็นงาน self-pick ในตำบลนี้
function registeredSalengsIn(subDistrict) {
  return state.salengs.filter((s) => s.approval_status === "approved" && s.account_status !== "suspended"
    && (s.service_sub_districts || []).includes(subDistrict)).length;
}

function areaRows() {
  const base = baseFiltered();
  const present = new Set(base.map((r) => r.sub_district).filter(Boolean));
  const areas = [...SERVICE_SUB_DISTRICTS, ...[...present].filter((a) => !SERVICE_SUB_DISTRICTS.includes(a))];
  return areas.map((a) => ({ area: a, inService: SERVICE_SUB_DISTRICTS.includes(a), ...areaSummary(base.filter((r) => r.sub_district === a)), registeredSalengs: registeredSalengsIn(a) }))
    .sort((x, y) => y.total - x.total);
}

// ลูกค้าในชุดคำขอ → [{ user_id, name, phone, count, completed, last }]
function customerRows(list) {
  const map = new Map();
  list.forEach((r) => {
    const key = r.user_id || r.contact_phone;
    const row = map.get(key) || { key, name: r.contact_name, phone: r.contact_phone, count: 0, completed: 0, last: null };
    row.count += 1;
    if (r.status === "completed") row.completed += 1;
    const d = toDate(r.created_at);
    if (d && (!row.last || d > row.last)) { row.last = d; row.name = r.contact_name; row.phone = r.contact_phone; }
    map.set(key, row);
  });
  return [...map.values()].sort((a, b) => b.count - a.count || (b.last || 0) - (a.last || 0));
}

function renderArea() {
  const el = document.getElementById("tab-area");
  const area = areaSelect.value;
  const rows = areaRows();

  const compare = `
    <div class="table-wrap"><table class="report-table" id="areaTable">
      <thead><tr><th>ตำบล</th><th class="num">เรียกทั้งหมด</th><th class="num">เสร็จสิ้น</th><th class="num">ยกเลิก</th><th class="num">กำลังดำเนินการ</th><th class="num">ลูกค้า</th><th class="num" title="อนุมัติแล้วและลงทะเบียนตำบลนี้ (ค่าปัจจุบัน)">ซาเล้งที่ลงทะเบียน</th><th class="num" title="ถูกจับคู่ในรายการของตำบลนี้ตามช่วงวันที่/ตัวกรอง">ซาเล้งที่รับงาน</th></tr></thead>
      <tbody>${rows.map((r) => `
        <tr class="clickable${r.area === area ? " selected" : ""}" data-area="${escapeHtml(r.area)}">
          <td>ตำบล${escapeHtml(r.area)}${r.inService ? "" : ' <span class="tag-warn">นอกเขต</span>'}</td>
          <td class="num"><b>${r.total}</b></td><td class="num">${r.completed}</td><td class="num">${r.cancelled}</td>
          <td class="num">${r.inProgress}</td><td class="num">${r.customers}</td>
          <td class="num">${r.registeredSalengs === 0 ? '<span class="tag-warn">0</span>' : r.registeredSalengs}</td>
          <td class="num">${r.matchedSalengs}</td>
        </tr>`).join("")}</tbody>
    </table></div>
    <div class="table-actions no-print"><span class="panel-note">กดแถวเพื่อดูรายละเอียดตำบล · ซาเล้งที่ลงทะเบียน = ค่าปัจจุบัน, ซาเล้งที่รับงาน = ถูกจับคู่ในช่วงที่เลือก</span><button type="button" class="btn-outline" id="areaCsvBtn">⬇️ CSV</button></div>`;

  let detail = "";
  if (area) {
    const list = filtered();
    const sum = areaSummary(list);
    const customers = customerRows(list);
    const villages = countBy(list, (r) => (r.village_no ? `หมู่ ${r.village_no}` : "ไม่ระบุหมู่"))
      .sort((a, b) => (parseInt(a[0].replace(/\D/g, ""), 10) || 999) - (parseInt(b[0].replace(/\D/g, ""), 10) || 999));
    detail = `
      <h2 class="section-h">ตำบล${escapeHtml(area)}</h2>
      <div class="stat-grid">
        ${statCard("เรียกทั้งหมด", `${sum.total} ครั้ง`, "", "primary")}
        ${statCard("เสร็จสิ้น", sum.completed, "", "success")}
        ${statCard("ยกเลิก", sum.cancelled)}
        ${statCard("กำลังดำเนินการ", sum.inProgress)}
        ${statCard("ลูกค้า", `${sum.customers} คน`)}
        ${statCard("ซาเล้งที่ลงทะเบียน", `${registeredSalengsIn(area)} คน`, "อนุมัติแล้ว · ค่าปัจจุบัน", registeredSalengsIn(area) === 0 ? "warn" : "")}
        ${statCard("ซาเล้งที่รับงาน", `${sum.matchedSalengs} คน`, "ถูกจับคู่ในช่วงที่เลือก")}
      </div>
      <div class="panel-grid">
        ${panel("🏘️ แยกตามหมู่", barList(villages))}
        ${panel("♻️ ประเภทขยะ", barList(countBy(list, (r) => r.waste_types || [])))}
      </div>
      ${panel(`👥 จำนวนครั้งที่เรียกต่อลูกค้า <span class="panel-note">(กดชื่อเพื่อดูรายการของคนนั้น)</span>`, customers.length ? `
        <div class="table-wrap"><table class="report-table" id="customerTable">
          <thead><tr><th>ลูกค้า</th><th>เบอร์โทร</th><th class="num">จำนวนครั้ง</th><th class="num">เสร็จสิ้น</th><th>เรียกล่าสุด</th></tr></thead>
          <tbody>${customers.map((c) => `
            <tr class="clickable" data-phone="${escapeHtml(c.phone || "")}">
              <td>${escapeHtml(c.name || "-")}</td><td>${escapeHtml(c.phone || "-")}</td>
              <td class="num"><b>${c.count}</b></td><td class="num">${c.completed}</td><td>${formatThaiDate(c.last)}</td>
            </tr>`).join("")}</tbody>
        </table></div>
        <div class="table-actions no-print"><span></span><button type="button" class="btn-outline" id="customerCsvBtn">⬇️ CSV</button></div>` : '<div class="empty-small">ไม่มีรายการในตำบลนี้ตามตัวกรอง</div>')}
    `;
  }

  el.innerHTML = compare + detail;

  el.querySelectorAll("#areaTable tr[data-area]").forEach((tr) => {
    tr.addEventListener("click", () => {
      const a = tr.dataset.area;
      if (![...areaSelect.options].some((o) => o.value === a)) {
        areaSelect.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(a)}">ตำบล${escapeHtml(a)} (นอกเขต)</option>`);
      }
      areaSelect.value = areaSelect.value === a ? "" : a;
      render();
    });
  });
  el.querySelectorAll("#customerTable tr[data-phone]").forEach((tr) => {
    tr.addEventListener("click", () => {
      searchInput.value = tr.dataset.phone;
      switchTab("search");
    });
  });
  document.getElementById("areaCsvBtn").addEventListener("click", () => downloadCsv(
    `report-area-${ymd(new Date())}.csv`,
    ["ตำบล", "ในเขตบริการ", "เรียกทั้งหมด", "เสร็จสิ้น", "ยกเลิก", "กำลังดำเนินการ", "ลูกค้า", "ซาเล้งที่ลงทะเบียน", "ซาเล้งที่รับงาน"],
    rows.map((r) => [r.area, r.inService ? "ใช่" : "ไม่", r.total, r.completed, r.cancelled, r.inProgress, r.customers, r.registeredSalengs, r.matchedSalengs]),
  ));
  const customerCsv = document.getElementById("customerCsvBtn");
  if (customerCsv) {
    customerCsv.addEventListener("click", () => downloadCsv(
      `report-customers-${area}-${ymd(new Date())}.csv`,
      ["ลูกค้า", "เบอร์โทร", "จำนวนครั้ง", "เสร็จสิ้น", "เรียกล่าสุด"],
      customerRows(filtered()).map((c) => [c.name, c.phone, c.count, c.completed, c.last ? ymd(c.last) : ""]),
    ));
  }
}

// ---------- แท็บซาเล้ง ----------
function salengRows() {
  const list = filtered();
  const { start, end } = state.range;
  const salengStatus = (s) => {
    if (s.approval_status === "pending") return "รออนุมัติ";
    if (s.approval_status === "rejected") return "ไม่อนุมัติ";
    return s.account_status === "suspended" ? "ระงับ" : "ใช้งาน";
  };
  return state.salengs.map((s) => {
    const ended = state.matches.filter((m) => {
      const t = toDate(m.ended_at);
      return m.saleng_id === s.id && t && t >= start && t < end;
    });
    return {
      name: s.full_name,
      phone: s.phone_number,
      plate: s.vehicle_plate,
      areas: (s.service_sub_districts || []).join(", "),
      status: salengStatus(s),
      completed: list.filter((r) => r.assigned_saleng_id === s.id && r.status === "completed").length,
      holding: state.activeRequests.filter((r) => r.assigned_saleng_id === s.id).length,
      cancelledAfterConfirm: ended.filter((m) => m.cancelled_after_confirm).length,
      endedTotal: ended.length,
    };
  }).sort((a, b) => b.completed - a.completed || a.cancelledAfterConfirm - b.cancelledAfterConfirm);
}

function renderSaleng() {
  const rows = salengRows();
  const byStatus = countBy(rows, (r) => r.status);
  document.getElementById("tab-saleng").innerHTML = `
    <div class="stat-grid">
      ${statCard("ซาเล้งทั้งหมด", rows.length, "", "primary")}
      ${byStatus.map(([k, c]) => statCard(k, c)).join("")}
    </div>
    ${panel("🏆 ผลงานซาเล้ง <span class='panel-note'>(งานที่ปิดได้นับจากรายการในช่วงวันที่/ตัวกรอง · ยกเลิกนับจากวันที่ยุติการจับคู่ในช่วงวันที่)</span>", rows.length ? `
      <div class="table-wrap"><table class="report-table" id="salengTable">
        <thead><tr><th>#</th><th>ซาเล้ง</th><th>ทะเบียน</th><th>ตำบลที่รับงาน</th><th>สถานะ</th><th class="num">งานที่ปิดได้</th><th class="num">ถืองานอยู่</th><th class="num">ยกเลิก/ปฏิเสธ</th><th class="num">ยกเลิกหลังยืนยัน</th></tr></thead>
        <tbody>${rows.map((r, i) => `
          <tr>
            <td>${i + 1}</td><td>${escapeHtml(r.name || "-")}<div class="cell-sub">${escapeHtml(r.phone || "")}</div></td>
            <td>${escapeHtml(r.plate || "-")}</td><td>${escapeHtml(r.areas || "-")}</td><td>${escapeHtml(r.status)}</td>
            <td class="num"><b>${r.completed}</b></td><td class="num">${r.holding}</td><td class="num">${r.endedTotal}</td>
            <td class="num">${r.cancelledAfterConfirm ? `<span class="tag-warn">${r.cancelledAfterConfirm}</span>` : 0}</td>
          </tr>`).join("")}</tbody>
      </table></div>
      <div class="table-actions no-print"><span></span><button type="button" class="btn-outline" id="salengCsvBtn">⬇️ CSV</button></div>` : '<div class="empty-small">ยังไม่มีซาเล้งในระบบ</div>')}
  `;
  const btn = document.getElementById("salengCsvBtn");
  if (btn) {
    btn.addEventListener("click", () => downloadCsv(
      `report-saleng-${ymd(new Date())}.csv`,
      ["ซาเล้ง", "เบอร์โทร", "ทะเบียน", "ตำบลที่รับงาน", "สถานะ", "งานที่ปิดได้", "ถืองานอยู่", "ยกเลิก/ปฏิเสธ", "ยกเลิกหลังยืนยัน"],
      rows.map((r) => [r.name, r.phone, r.plate, r.areas, r.status, r.completed, r.holding, r.endedTotal, r.cancelledAfterConfirm]),
    ));
  }
}

// ---------- แท็บค้นหา ----------
const SEARCH_COLUMNS = [
  { key: "code", label: "รหัส", value: (r) => requestCode(r.id, r), html: (r) => requestCodeHtml(r.id, r) },
  { key: "created_at", label: "สร้างเมื่อ", value: (r) => toDate(r.created_at)?.getTime() || 0, html: (r) => formatThaiDateTime(toDate(r.created_at)) },
  { key: "contact_name", label: "ลูกค้า", value: (r) => r.contact_name || "", html: (r) => `${escapeHtml(r.contact_name || "-")}<div class="cell-sub">${escapeHtml(r.contact_phone || "")}</div>` },
  { key: "area", label: "พื้นที่", value: (r) => formatArea(r), html: (r) => `${escapeHtml(formatArea(r))}<div class="cell-sub">${escapeHtml(r.address_text || "")}</div>` },
  { key: "waste", label: "ประเภทขยะ", value: (r) => wasteTypesText(r), html: (r) => escapeHtml(wasteTypesText(r)) },
  { key: "requested_date", label: "วันนัด", value: (r) => r.requested_date || "", html: (r) => `${escapeHtml(r.requested_date || "-")}<div class="cell-sub">${escapeHtml(SLOT_NAMES[r.time_slot] ? SLOT_NAMES[r.time_slot].split(" ")[0] : r.time_slot || "")}</div>` },
  { key: "saleng", label: "ซาเล้ง", value: (r) => r.assigned_saleng_name || "", html: (r) => r.assigned_saleng_name ? `${escapeHtml(r.assigned_saleng_name)}<div class="cell-sub">${escapeHtml(r.assigned_saleng_plate || "")}</div>` : "-" },
  { key: "status", label: "สถานะ", value: (r) => REPORT_STATUS_ORDER.indexOf(r.status), html: (r) => statusPill(r.status) },
];
const SEARCH_RENDER_LIMIT = 300;

function searchResults() {
  const col = SEARCH_COLUMNS.find((c) => c.key === state.sort.key) || SEARCH_COLUMNS[0];
  return filtered()
    .filter((r) => matchesSearch(r, searchInput.value))
    .sort((a, b) => {
      const x = col.value(a);
      const y = col.value(b);
      return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), "th")) * state.sort.dir;
    });
}

function renderSearch() {
  if (!state.loaded || state.tab !== "search") return;
  const results = searchResults();
  const shown = results.slice(0, SEARCH_RENDER_LIMIT);
  const arrow = (key) => (state.sort.key === key ? (state.sort.dir === 1 ? " ▲" : " ▼") : "");
  document.getElementById("searchResult").innerHTML = `
    <div class="result-count">พบ <b>${results.length}</b> รายการ${results.length > SEARCH_RENDER_LIMIT ? ` (แสดง ${SEARCH_RENDER_LIMIT} รายการแรก — ใช้ CSV เพื่อดูทั้งหมด)` : ""}</div>
    ${results.length ? `<div class="table-wrap"><table class="report-table" id="searchTable">
      <thead><tr>${SEARCH_COLUMNS.map((c) => `<th class="sortable" data-key="${c.key}">${c.label}${arrow(c.key)}</th>`).join("")}</tr></thead>
      <tbody>${shown.map((r) => `
        <tr class="clickable" data-id="${escapeHtml(r.id)}" title="เปิดรายการนี้ในหน้าจัดการรายการ">
          ${SEARCH_COLUMNS.map((c) => `<td>${c.html(r)}</td>`).join("")}
        </tr>`).join("")}</tbody>
    </table></div>` : '<div class="empty-small">ไม่พบรายการที่ตรงกับคำค้นและตัวกรอง</div>'}
  `;
  document.querySelectorAll("#searchTable th.sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.key;
      state.sort = { key, dir: state.sort.key === key ? -state.sort.dir : (key === "created_at" ? -1 : 1) };
      renderSearch();
    });
  });
  document.querySelectorAll("#searchTable tr[data-id]").forEach((tr) => {
    tr.addEventListener("click", () => { window.location.href = requestLink(tr.dataset.id); });
  });
}

document.getElementById("searchCsvBtn").addEventListener("click", () => {
  const results = searchResults();
  if (!results.length) {
    showToast("ไม่มีรายการให้ส่งออก", true);
    return;
  }
  downloadCsv(
    `report-requests-${ymd(new Date())}.csv`,
    ["รหัสรายการ", "สร้างเมื่อ", "ลูกค้า", "เบอร์โทร", "ตำบล", "หมู่", "ที่อยู่", "จุดสังเกต", "ประเภทขยะ", "ปริมาณ", "วันนัด", "รอบเวลา", "ซาเล้ง", "ทะเบียน", "ช่องทางจับคู่", "สถานะ", "เหตุผลยกเลิก", "หมายเหตุ", "doc id"],
    results.map((r) => [
      requestCode(r.id, r), toDate(r.created_at) ? formatThaiDateTime(toDate(r.created_at)) : "", r.contact_name, r.contact_phone,
      r.sub_district, r.village_no, r.address_text, r.landmark, wasteTypesText(r, " / "),
      r.estimated_quantity_description, r.requested_date, r.time_slot, r.assigned_saleng_name, r.assigned_saleng_plate,
      r.match_channel, REPORT_STATUS_LABEL[r.status] || r.status, r.cancel_reason, r.notes, r.id,
    ]),
  );
});
