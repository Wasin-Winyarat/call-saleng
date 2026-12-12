// ---------- บันทึกยอดขาย (Admin กรอกเอง ไม่บังคับ) บนการ์ดงานที่เสร็จสิ้น ----------
// ใบเสร็จจริงเป็นกระดาษที่ซาเล้งเขียนแล้วถ่ายรูปแนบ (receipts/{id}.receipt_image) — ระบบไม่รู้ตัวเลข
// Admin ถอดตัวเลขจากรูปมาบันทึกที่นี่: ประเภทขยะ / น้ำหนัก / ยอดเงิน / ค่าเรียกเก็บ / ลูกค้าได้รับ
// เก็บเป็น map `sales_record` บน pickup_requests/{id} (rules ให้ admin แก้คำขอได้ทุก field อยู่แล้ว)
// ค่าเรียกเก็บตั้งต้นตามขั้นน้ำหนัก (FEE_TIERS ใน waste-helpers.js — ค่าที่ Admin ตั้งในหน้าราคากลาง) แก้เองได้ — ลูกค้าไม่เห็นส่วนนี้

const salesDrafts = new Map(); // id → { rows: [{ waste_type, weight, amount }], fee, feeManual } — กันข้อมูลที่กรอกค้างหายตอนการ์ดถูกวาดใหม่
let salesWasteTypes = null; // โหลดครั้งเดียว (รวมประเภทที่ปิดใช้งานแล้ว)

function buildSalesRecord(id, data) {
  const wrap = document.createElement("div");
  wrap.className = "sales-record";
  if (salesDrafts.has(id)) renderSalesForm(wrap, id, data);
  else renderSalesView(wrap, id, data);
  return wrap;
}

function renderSalesView(wrap, id, data) {
  const r = data.sales_record;
  if (!r) {
    wrap.innerHTML = `
      <div class="sales-head"><b>📊 บันทึกยอดขาย</b><span class="sales-optional">ไม่บังคับ</span></div>
      <div class="sales-empty">ยังไม่ได้บันทึก — ดูตัวเลขจากรูปใบเสร็จด้านบนแล้วกรอกได้</div>
      <button type="button" class="btn btn-secondary sales-open-btn">+ บันทึกยอดขาย</button>`;
  } else {
    const when = r.recorded_at && typeof r.recorded_at.toDate === "function" ? formatTs(r.recorded_at) : "";
    wrap.innerHTML = `
      <div class="sales-head"><b>📊 ยอดขายที่บันทึก</b><span class="sales-optional">${escapeHtml(r.recorded_by_name || "Admin")}${when ? ` · ${escapeHtml(when)}` : ""}</span></div>
      <table class="receipt-table sales-table">
        <thead><tr><th>ประเภท</th><th class="num">น้ำหนัก</th><th class="num">ยอดเงิน</th></tr></thead>
        <tbody>${(r.items || []).map((i) => `<tr><td>${escapeHtml(i.waste_type)}</td><td class="num">${formatKg(i.weight_kg)}</td><td class="num">${formatBaht(i.line_amount)}</td></tr>`).join("")}</tbody>
        <tfoot>
          <tr><td>รวม</td><td class="num">${formatKg(r.total_weight_kg)}</td><td class="num">${formatBaht(r.total_amount)}</td></tr>
          <tr class="receipt-fee"><td colspan="2">ค่าเรียกเก็บขยะ</td><td class="num">− ${formatBaht(r.platform_fee_amount)}</td></tr>
          <tr class="receipt-net"><td colspan="2">ลูกค้าได้รับ</td><td class="num">${formatBaht(r.user_received_amount)}</td></tr>
        </tfoot>
      </table>
      <button type="button" class="btn btn-secondary sales-open-btn">✏️ แก้ไขยอดขาย</button>`;
  }
  wrap.querySelector(".sales-open-btn").addEventListener("click", () => {
    const rows = r && r.items && r.items.length
      ? r.items.map((i) => ({ waste_type: i.waste_type, weight: String(i.weight_kg), amount: String(i.line_amount) }))
      : (data.waste_types && data.waste_types.length ? data.waste_types : [""]).map((t) => ({ waste_type: t, weight: "", amount: "" }));
    salesDrafts.set(id, { rows, fee: r ? String(r.platform_fee_amount) : "", feeManual: !!r });
    renderSalesForm(wrap, id, data);
  });
}

async function renderSalesForm(wrap, id, data) {
  if (!salesWasteTypes) salesWasteTypes = await loadWasteTypes({ includeInactive: true });
  const draft = salesDrafts.get(id);
  if (!draft) return;
  const types = salesWasteTypes.map((t) => t.name);
  draft.rows.forEach((row) => { if (row.waste_type && !types.includes(row.waste_type)) types.push(row.waste_type); });
  if (!types.length) types.push("อื่นๆ");

  wrap.innerHTML = `
    <div class="sales-head"><b>📊 บันทึกยอดขาย</b><span class="sales-optional">ไม่บังคับ — กรอกตามรูปใบเสร็จ</span></div>
    <div class="sales-rows"></div>
    <button type="button" class="btn btn-secondary sales-add">+ เพิ่มรายการ</button>
    <label class="sales-fee">ค่าเรียกเก็บขยะ <input type="number" class="sales-fee-input" min="0" step="0.5" inputmode="decimal" aria-label="ค่าเรียกเก็บขยะ (บาท)"> บาท</label>
    <div class="receipt-summary sales-summary"></div>
    <div class="action-row">
      <button type="button" class="btn btn-secondary sales-cancel">ยกเลิก</button>
      <button type="button" class="btn btn-primary sales-save">💾 บันทึกยอดขาย</button>
    </div>`;
  const rowsEl = wrap.querySelector(".sales-rows");
  const feeInput = wrap.querySelector(".sales-fee-input");
  const summary = wrap.querySelector(".sales-summary");

  const readItems = () => draft.rows.map((row) => {
    const w = parseFloat(row.weight);
    const a = parseFloat(row.amount);
    return { waste_type: row.waste_type, weight_kg: round2(w), line_amount: round2(a), valid: !!row.waste_type && w > 0 && a >= 0 };
  });

  const refresh = () => {
    const t = receiptTotals(readItems().filter((i) => i.valid));
    // ค่าเรียกเก็บตั้งต้นตามขั้นน้ำหนัก จนกว่า Admin จะพิมพ์เอง
    if (!draft.feeManual) {
      draft.fee = t.total_amount > 0 ? String(t.platform_fee_amount) : "";
      feeInput.value = draft.fee;
    }
    const fee = round2(parseFloat(draft.fee) || 0);
    summary.innerHTML = `
      <div><span>น้ำหนักรวม</span><b>${formatKg(t.total_weight_kg)}</b></div>
      <div><span>ยอดขายรวม</span><b>${formatBaht(t.total_amount)}</b></div>
      <div><span>ค่าเรียกเก็บ${draft.feeManual ? "" : ` (${t.fee_tier_label})`}</span><b>− ${formatBaht(fee)}</b></div>
      <div class="net"><span>ลูกค้าได้รับ</span><b>${formatBaht(round2(t.total_amount - fee))}</b></div>`;
  };

  const drawRows = () => {
    rowsEl.innerHTML = "";
    draft.rows.forEach((row, index) => {
      const el = document.createElement("div");
      el.className = "receipt-row";
      el.innerHTML = `
        <select class="r-type" aria-label="ประเภทขยะ"><option value="">เลือกประเภท</option>${types.map((t) => `<option value="${escapeHtml(t)}" ${t === row.waste_type ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}</select>
        <label class="r-field"><input type="number" class="r-weight" min="0" step="0.1" inputmode="decimal" placeholder="0" aria-label="น้ำหนัก (กก.)"><span>กก.</span></label>
        <label class="r-field"><input type="number" class="r-amount" min="0" step="0.5" inputmode="decimal" placeholder="0" aria-label="ยอดเงิน (บาท)"><span>บาท</span></label>
        <button type="button" class="r-remove" aria-label="ลบรายการ">✕</button>`;
      el.querySelector(".r-weight").value = row.weight;
      el.querySelector(".r-amount").value = row.amount;
      el.querySelector(".r-type").addEventListener("change", (e) => { row.waste_type = e.target.value; refresh(); });
      el.querySelector(".r-weight").addEventListener("input", (e) => { row.weight = e.target.value; refresh(); });
      el.querySelector(".r-amount").addEventListener("input", (e) => { row.amount = e.target.value; refresh(); });
      el.querySelector(".r-remove").addEventListener("click", () => {
        if (draft.rows.length > 1) draft.rows.splice(index, 1);
        else Object.assign(row, { weight: "", amount: "" });
        drawRows();
        refresh();
      });
      rowsEl.appendChild(el);
    });
  };

  feeInput.value = draft.fee;
  feeInput.addEventListener("input", () => {
    draft.feeManual = feeInput.value !== "";
    draft.fee = feeInput.value;
    refresh();
  });
  wrap.querySelector(".sales-add").addEventListener("click", () => {
    draft.rows.push({ waste_type: "", weight: "", amount: "" });
    drawRows();
  });
  wrap.querySelector(".sales-cancel").addEventListener("click", () => {
    salesDrafts.delete(id);
    renderSalesView(wrap, id, data);
  });
  wrap.querySelector(".sales-save").addEventListener("click", async (e) => {
    const items = readItems();
    if (items.some((i) => !i.valid)) {
      showToast("แต่ละรายการต้องเลือกประเภท กรอกน้ำหนัก (มากกว่า 0) และยอดเงิน", true);
      return;
    }
    const t = receiptTotals(items);
    const fee = round2(parseFloat(draft.fee) || 0);
    if (fee < 0 || fee > t.total_amount) {
      showToast("ค่าเรียกเก็บต้องไม่ติดลบ และไม่เกินยอดขายรวม", true);
      return;
    }
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await db.collection("pickup_requests").doc(id).update({
        sales_record: {
          items: items.map(({ waste_type, weight_kg, line_amount }) => ({ waste_type, weight_kg, line_amount })),
          total_weight_kg: t.total_weight_kg,
          total_amount: t.total_amount,
          platform_fee_amount: fee,
          user_received_amount: round2(t.total_amount - fee),
          recorded_by: currentAdminUid,
          recorded_by_name: currentAdminName || "",
          recorded_at: firebase.firestore.FieldValue.serverTimestamp(),
        },
      });
      salesDrafts.delete(id);
      showToast("บันทึกยอดขายแล้ว");
    } catch (err) {
      console.error(err);
      showToast("บันทึกยอดขายไม่สำเร็จ ลองใหม่อีกครั้ง", true);
      button.disabled = false;
    }
  });

  drawRows();
  refresh();
}
