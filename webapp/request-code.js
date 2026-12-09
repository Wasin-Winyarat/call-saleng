// รหัสคำขอแบบสั้น (เช่น #A1B2C3) ใช้อ้างอิงคำขอเดียวกันระหว่างลูกค้า / Admin / ซาเล้ง
// ได้มาจาก 6 ตัวท้ายของ doc id ใน pickup_requests ทำให้ใช้กับคำขอเก่าได้ทันทีโดยไม่ต้องเพิ่ม field
// ใช้ตัวท้าย (ไม่ใช่ตัวหน้า) เพราะ id ที่ตั้งเอง เช่น demo-request-1 (seed) / req_<เวลา>_<ลำดับ> (e2e) ขึ้นต้นเหมือนกันหมด
// ส่วน auto-id ของ Firestore สุ่มทุกตำแหน่งอยู่แล้ว ค้นหาด้วยรหัสได้ทั้งแบบมี/ไม่มี # และไม่สนตัวพิมพ์ (matchesRequestCode)

const REQUEST_CODE_LENGTH = 6;

function requestCode(id) {
  return `#${String(id || "").slice(-REQUEST_CODE_LENGTH).toUpperCase().replace(/[^A-Z0-9_-]/g, "")}`;
}

// ป้ายรหัสสำหรับใส่ใน innerHTML — requestCode() เหลือแค่ตัวอักษร/ตัวเลข/-/_ จึงไม่ต้อง escape เพิ่ม
function requestCodeHtml(id) {
  return `<span class="req-code" title="รหัสคำขอ">${requestCode(id)}</span>`;
}

// query ตรงกับคำขอนี้ไหม: เป็นส่วนหนึ่งของรหัส (อย่างน้อย 3 ตัว) หรือเป็น doc id เต็ม (เช่น คัดลอกมาจาก CSV รายงาน)
function matchesRequestCode(id, query) {
  const q = String(query || "").trim().replace(/^#/, "").toUpperCase();
  if (q.length < 3) return false;
  return requestCode(id).includes(q) || String(id || "").toUpperCase() === q;
}

// สไตล์ป้ายรหัส ใส่ครั้งเดียวจากที่นี่ — ไม่ต้องเพิ่มใน CSS ของทุกหน้า
(function injectRequestCodeStyle() {
  if (document.getElementById("req-code-style")) return;
  const style = document.createElement("style");
  style.id = "req-code-style";
  style.textContent = `
    .req-code {
      display: inline-block; font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
      font-size: 12px; font-weight: 700; letter-spacing: .5px; line-height: 1.4;
      padding: 1px 7px; border-radius: 6px; background: #EEF0EC; color: #3D4A41;
      vertical-align: middle; white-space: nowrap;
    }
  `;
  document.head.appendChild(style);
})();
