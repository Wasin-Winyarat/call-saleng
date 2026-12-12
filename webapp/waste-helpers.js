// ประเภทขยะ + ราคากลาง + ค่าธรรมเนียมเรียกใช้งาน — ใช้ร่วมกันฝั่ง user / ซาเล้ง / admin
// อ้างอิง business rule ใน docs/01-requirements/01-spec/20260819-001-saleng-pickup-request.md
//
// collection waste_types (Admin จัดการที่ admin/prices/): { name, is_active, price_per_kg, display_order,
//   created_at, updated_at, updated_by } — รวมตาราง waste_type + waste_reference_price ของ schema ไว้ใน doc เดียว (1:1)
// คำขอ/ใบเสร็จเก็บ "ชื่อ" ประเภทขยะ (ไม่ใช่ doc id) ชื่อจึงแก้ไม่ได้หลังสร้าง — ปิดใช้งานแทนการลบ

// ใช้เมื่อยังไม่มีข้อมูลใน Firestore (เช่นระบบใหม่ที่ Admin ยังไม่ได้ตั้งค่า) — ชุดเดียวกับที่ใช้มาตั้งแต่แรก
const DEFAULT_WASTE_TYPES = ["กระดาษ", "พลาสติก", "เหล็ก", "อลูมิเนียม", "ขวดแก้ว"];

// ตัวเลือก "อื่นๆ" ในฟอร์มคำขอ — ไม่อยู่ใน collection waste_types (ไม่มีราคากลาง) ลูกค้าพิมพ์รายละเอียดเอง
// คำขอเก็บชื่อ "อื่นๆ" ใน waste_types (นับในรายงานเป็นหมวดเดียว) + ข้อความใน other_waste_description
const OTHER_WASTE_TYPE = "อื่นๆ";
const OTHER_WASTE_MAX_LENGTH = 60;

// ประเภทขยะของคำขอเป็นข้อความเดียว — "อื่นๆ" แสดงพร้อมรายละเอียด เช่น "กระดาษ, อื่นๆ (ยางรถยนต์)"
function wasteTypesText(data, separator = ", ") {
  return ((data && data.waste_types) || [])
    .map((name) => (name === OTHER_WASTE_TYPE && data.other_waste_description ? `${name} (${data.other_waste_description})` : name))
    .join(separator);
}

// ค่าธรรมเนียมเรียกใช้งานตามน้ำหนักรวมในใบเสร็จ — หักจากค่าขยะที่ขายได้ ลูกค้าไม่ต้องจ่ายล่วงหน้า
// < 10 กก. = 20 บาท · 10–30 กก. = 10 บาท · > 30 กก. = 5 บาท
const FEE_TIERS = [
  { label: "น้อยกว่า 10 กก.", fee: 20, matches: (kg) => kg < 10 },
  { label: "10–30 กก.", fee: 10, matches: (kg) => kg >= 10 && kg <= 30 },
  { label: "มากกว่า 30 กก.", fee: 5, matches: (kg) => kg > 30 },
];

const FEE_NOTICE = "ค่าเรียกเก็บขยะหักจากค่าขยะที่ขายได้ ลูกค้าไม่ต้องจ่ายล่วงหน้า";

function feeTierFor(totalKg) {
  return FEE_TIERS.find((t) => t.matches(Number(totalKg) || 0)) || FEE_TIERS[0];
}

// คำนวณยอดของใบเสร็จ — ค่าธรรมเนียมหักได้ไม่เกินยอดรวม (ลูกค้าได้รับขั้นต่ำ 0 บาท)
function receiptTotals(items) {
  const totalKg = round2(items.reduce((s, i) => s + (Number(i.weight_kg) || 0), 0));
  const totalAmount = round2(items.reduce((s, i) => s + (Number(i.line_amount) || 0), 0));
  const tier = feeTierFor(totalKg);
  const fee = Math.min(tier.fee, totalAmount);
  return {
    total_weight_kg: totalKg,
    total_amount: totalAmount,
    platform_fee_amount: round2(fee),
    user_received_amount: round2(totalAmount - fee),
    fee_tier_label: tier.label,
  };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatBaht(n) {
  return `${(Number(n) || 0).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} บาท`;
}

function formatKg(n) {
  return `${(Number(n) || 0).toLocaleString("th-TH", { maximumFractionDigits: 2 })} กก.`;
}

// ตารางขั้นค่าธรรมเนียม (HTML) — แสดงในหน้าราคา / ฟอร์มเรียกรถ / ใบเสร็จ
function feeTiersHtml() {
  return `<ul class="fee-tiers">${FEE_TIERS.map((t) => `<li><span>${t.label}</span><b>${t.fee} บาท</b></li>`).join("")}</ul>`;
}

// โหลดประเภทขยะเรียงตาม display_order → [{ id, name, is_active, price_per_kg, ... }]
// ถ้ายังไม่มีข้อมูลหรืออ่านไม่ได้ ใช้ DEFAULT_WASTE_TYPES (ไม่มีราคา) เพื่อให้ฟอร์มยังใช้งานได้
async function loadWasteTypes({ includeInactive = false } = {}) {
  try {
    const snap = await db.collection("waste_types").get();
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999) || String(a.name).localeCompare(String(b.name), "th"));
    if (list.length) return includeInactive ? list : list.filter((t) => t.is_active !== false);
  } catch (err) {
    console.error("โหลดประเภทขยะไม่สำเร็จ — ใช้ชุดเริ่มต้น", err);
  }
  return DEFAULT_WASTE_TYPES.map((name, i) => ({ id: null, name, is_active: true, price_per_kg: null, display_order: i }));
}

function priceText(type) {
  return type && type.price_per_kg != null ? `${Number(type.price_per_kg).toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท/กก.` : "ยังไม่ระบุราคา";
}

// ใบเสร็จ (HTML) — ใช้ร่วมกันหน้ารายละเอียดคำขอของลูกค้า และรายละเอียดคำขอของ Admin
// ใบเสร็จปัจจุบัน = รูปถ่าย (receipt_image) / ใบเสร็จเก่าก่อน 2026-12-12 = ตารางรายการ (items + ยอดรวม/ค่าเรียกเก็บ)
const SAFE_RECEIPT_IMAGE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
function receiptHtml(r, { escape }) {
  if (!r) return "";
  const submitted = r.submitted_at && typeof r.submitted_at.toDate === "function"
    ? r.submitted_at.toDate().toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "";
  if (r.receipt_image) {
    return `
    <div class="receipt">
      <div class="receipt-head"><b>🧾 ใบเสร็จรับซื้อขยะ</b><span>${escape(submitted)}</span></div>
      ${SAFE_RECEIPT_IMAGE.test(r.receipt_image) ? `<img class="receipt-image" src="${r.receipt_image}" alt="รูปใบเสร็จ">` : '<div class="receipt-note">รูปใบเสร็จแสดงไม่ได้</div>'}
      <div class="receipt-note">ซาเล้ง: ${escape(r.saleng_name || "-")}</div>
    </div>`;
  }
  return `
    <div class="receipt">
      <div class="receipt-head"><b>🧾 ใบเสร็จรับซื้อขยะ</b><span>${escape(submitted)}</span></div>
      <table class="receipt-table">
        <thead><tr><th>ประเภท</th><th class="num">น้ำหนัก</th><th class="num">ราคา</th></tr></thead>
        <tbody>${(r.items || []).map((i) => `<tr><td>${escape(i.waste_type)}</td><td class="num">${formatKg(i.weight_kg)}</td><td class="num">${formatBaht(i.line_amount)}</td></tr>`).join("")}</tbody>
        <tfoot>
          <tr><td>รวม</td><td class="num">${formatKg(r.total_weight_kg)}</td><td class="num">${formatBaht(r.total_amount)}</td></tr>
          <tr class="receipt-fee"><td colspan="2">ค่าเรียกเก็บขยะ (${escape(feeTierFor(r.total_weight_kg).label)})</td><td class="num">− ${formatBaht(r.platform_fee_amount)}</td></tr>
          <tr class="receipt-net"><td colspan="2">ลูกค้าได้รับ</td><td class="num">${formatBaht(r.user_received_amount)}</td></tr>
        </tfoot>
      </table>
      <div class="receipt-note">${escape(FEE_NOTICE)} · ซาเล้ง: ${escape(r.saleng_name || "-")}</div>
    </div>`;
}
