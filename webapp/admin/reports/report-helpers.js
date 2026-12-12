// ฟังก์ชันคำนวณของหน้ารายงาน (ไม่แตะ DOM / Firestore) — แยกไว้ให้อ่านง่ายและทดสอบได้
// spec: docs/01-requirements/01-spec/ (รายงานและค้นหาของ Admin)

const REPORT_STATUS_ORDER = [
  "pending_admin_review", "open_for_saleng", "pending_match_confirm", "confirmed", "completed", "cancelled",
];

const REPORT_STATUS_LABEL = {
  pending_admin_review: "รอมอบหมายซาเล้ง",
  open_for_saleng: "เปิดให้ซาเล้งรับเอง",
  pending_match_confirm: "รอ Confirm",
  confirmed: "ยืนยันแล้ว",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิก",
};

// สถานะของ flow เดิม (self-pick ปิดอยู่ — Admin มอบหมาย = ยืนยันทันที) — กล่องสรุปภาพรวมแสดงเฉพาะเมื่อมีงานค้างในสถานะนี้
const LEGACY_STATUSES = ["open_for_saleng", "pending_match_confirm"];

// สถานะที่ถือว่า "กำลังดำเนินการ" (ยังไม่จบ)
const IN_PROGRESS_STATUSES = ["pending_admin_review", "open_for_saleng", "pending_match_confirm", "confirmed"];

const SLOT_NAMES = { "08:00-13:00": "รอบเช้า (08:00–13:00)", "13:00-18:00": "รอบบ่าย (13:00–18:00)" };
const WEEKDAY_NAMES = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Firestore Timestamp | Date | null → Date | null
function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

// Date → "YYYY-MM-DD" ตามเวลาเครื่อง
function ymd(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// คืน { start, end } (end = ต้นวันถัดจากวันสุดท้าย, ใช้แบบ start <= t < end)
function resolveRange(preset, customStart, customEnd, now = new Date()) {
  const today = startOfDay(now);
  const tomorrow = new Date(today.getTime() + DAY_MS);
  if (preset === "custom") {
    const s = customStart ? new Date(`${customStart}T00:00:00`) : new Date(today.getTime() - 29 * DAY_MS);
    const e = customEnd ? new Date(new Date(`${customEnd}T00:00:00`).getTime() + DAY_MS) : tomorrow;
    return s < e ? { start: s, end: e } : { start: new Date(e.getTime() - DAY_MS), end: e };
  }
  const days = preset === "today" ? 1 : Number(preset) || 30;
  return { start: new Date(tomorrow.getTime() - days * DAY_MS), end: tomorrow };
}

function formatThaiDate(date) {
  if (!date) return "-";
  return date.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
}

function formatThaiDateTime(date) {
  if (!date) return "-";
  return date.toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// ระยะเวลาเป็นข้อความ เช่น "3.5 ชม." / "2.1 วัน"
function formatDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return "-";
  if (ms < HOUR_MS) return `${Math.max(1, Math.round(ms / 60000))} นาที`;
  if (ms < 2 * DAY_MS) return `${(ms / HOUR_MS).toFixed(1)} ชม.`;
  return `${(ms / DAY_MS).toFixed(1)} วัน`;
}

function percent(part, total) {
  return total ? `${Math.round((part / total) * 100)}%` : "-";
}

// นับตาม key — keyFn คืนค่าเดียวหรือ array (เช่น waste_types) ได้; คืน [[key, count]] เรียงมากไปน้อย
function countBy(items, keyFn) {
  const map = new Map();
  items.forEach((item) => {
    const keys = [].concat(keyFn(item)).filter((k) => k !== undefined && k !== null && k !== "");
    keys.forEach((k) => map.set(k, (map.get(k) || 0) + 1));
  });
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
}

function statusCounts(requests) {
  const counts = Object.fromEntries(REPORT_STATUS_ORDER.map((s) => [s, 0]));
  requests.forEach((r) => { if (counts[r.status] !== undefined) counts[r.status] += 1; });
  return counts;
}

// ค่าเฉลี่ยของ (to - from) เฉพาะคำขอที่มีทั้งสองเวลา
function averageGap(requests, fromField, toField) {
  const gaps = requests
    .map((r) => {
      const a = toDate(r[fromField]);
      const b = toDate(r[toField]);
      return a && b && b >= a ? b - a : null;
    })
    .filter((g) => g !== null);
  return gaps.length ? { avg: gaps.reduce((s, g) => s + g, 0) / gaps.length, n: gaps.length } : { avg: null, n: 0 };
}

// จำนวนคำขอรายวันในช่วง (ทุกวัน แม้ไม่มีคำขอ) → [{ day: "YYYY-MM-DD", count }]
function dailyCounts(requests, range) {
  const byDay = new Map();
  requests.forEach((r) => {
    const d = toDate(r.created_at);
    if (d) byDay.set(ymd(d), (byDay.get(ymd(d)) || 0) + 1);
  });
  const out = [];
  for (let t = range.start.getTime(); t < range.end.getTime(); t += DAY_MS) {
    const key = ymd(new Date(t));
    out.push({ day: key, count: byDay.get(key) || 0 });
  }
  return out;
}

// รายการที่ต้องจัดการด่วน (ไม่ขึ้นกับช่วงวันที่ — ดูจากคำขอที่ยังไม่จบทั้งหมด)
function urgentItems(activeRequests, now = new Date()) {
  const today = ymd(now);
  const items = [];
  activeRequests.forEach((r) => {
    const created = toDate(r.created_at);
    const opened = toDate(r.opened_at);
    if (r.status === "pending_admin_review" && created && now - created > DAY_MS) {
      items.push({ r, reason: `รอตรวจสอบนาน ${formatDuration(now - created)}` });
    } else if (r.status === "open_for_saleng" && !r.assigned_saleng_id && opened && now - opened > DAY_MS) {
      items.push({ r, reason: `เปิดให้ซาเล้งแล้ว ${formatDuration(now - opened)} ยังไม่มีคนรับ` });
    }
    if (["pending_admin_review", "open_for_saleng", "pending_match_confirm"].includes(r.status)
      && r.requested_date && r.requested_date <= today) {
      items.push({ r, reason: r.requested_date === today ? "ถึงวันนัดวันนี้ แต่ยังไม่ยืนยันการจับคู่" : "เลยวันนัดแล้ว แต่ยังไม่ยืนยันการจับคู่" });
    }
  });
  return items;
}

// ---------- ค้นหา ----------
// รวมข้อความที่ค้นได้ของคำขอ 1 รายการ (ตัวพิมพ์เล็ก + เบอร์แบบไม่มีขีด/เว้นวรรค)
function searchableText(r) {
  const phones = [r.contact_phone, r.assigned_saleng_phone].filter(Boolean).map((p) => String(p).replace(/[\s-]/g, ""));
  return [
    r.id, typeof requestCode === "function" ? requestCode(r.id, r) : "", r.contact_name, r.contact_phone, r.address_text, r.landmark, r.notes, r.other_waste_description,
    r.sub_district, r.village_no ? `หมู่ ${r.village_no}` : "",
    r.assigned_saleng_name, r.assigned_saleng_plate, r.cancel_reason,
    ...phones,
  ].filter(Boolean).join(" \u0001 ").toLowerCase();
}

// ทุกคำ (คั่นด้วยเว้นวรรค) ต้องเจอ — คำที่เป็นเบอร์โทรเทียบแบบตัดขีดออก
function matchesSearch(r, query) {
  const terms = String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = searchableText(r);
  return terms.every((t) => hay.includes(/^[\d-]+$/.test(t) ? t.replace(/-/g, "") : t));
}

// ---------- CSV ----------
function csvCell(value) {
  const s = value == null ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ใส่ BOM ให้ Excel อ่านภาษาไทยถูก
function toCsv(headers, rows) {
  return "﻿" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function downloadCsv(filename, headers, rows) {
  const blob = new Blob([toCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
