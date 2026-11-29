// หน้าราคากลาง (ฝั่ง user) — อ่านประเภทขยะที่เปิดใช้งาน + ราคาต่อ กก. จาก collection waste_types (Admin ตั้งที่ admin/prices/)
// พร้อมเงื่อนไขค่าเรียกเก็บขยะแบบขั้นตามน้ำหนัก ให้ลูกค้ารู้ก่อนเรียกรถ

const priceList = document.getElementById("priceList");

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

async function renderPrices() {
  const types = await loadWasteTypes();
  priceList.innerHTML = `
    <div class="price-category">
      <div class="price-category-header">
        <div class="price-category-icon">♻️</div>
        <div class="price-category-title">ราคากลางต่อกิโลกรัม</div>
      </div>
      <div class="price-table">
        ${types.map((t) => `
          <div class="price-row">
            <div class="price-row-name">${escapeHtml(t.name)}</div>
            <div class="price-row-value">${escapeHtml(priceText(t))}</div>
          </div>`).join("")}
      </div>
    </div>
    <div class="fee-box">
      <div class="fee-box-title">ค่าเรียกเก็บขยะ</div>
      <div class="fee-box-desc">${escapeHtml(FEE_NOTICE)} คิดตามน้ำหนักรวมที่ซาเล้งรับซื้อจริง</div>
      ${feeTiersHtml()}
      <div class="fee-box-desc" style="margin:6px 0 0;">ตัวอย่าง: ขาย 15 กก. ได้ 170 บาท → หักค่าเรียกเก็บ 10 บาท ได้รับ 160 บาท</div>
    </div>
    <div class="price-note">ราคากลางเป็นข้อมูลอ้างอิง ราคาจริงตกลงกับซาเล้งหน้างานเป็นเงินสด และแสดงในใบเสร็จหลังงานเสร็จ</div>`;
}

renderPrices();
