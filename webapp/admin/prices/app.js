// จัดการประเภทขยะ + ราคากลาง (collection waste_types: ตัวเลข = price_per_kg หรือข้อความ = price_text) + ค่าเรียกเก็บขยะ (app_settings/fee_tiers) — Admin เท่านั้น
// เพิ่ม / ตั้งราคา / ปิด-เปิดใช้งาน / เรียงลำดับ — ไม่มีการลบหรือเปลี่ยนชื่อ (คำขอและใบเสร็จเก่าอ้างอิงตามชื่อ)

const typeList = document.getElementById("typeList");
const addForm = document.getElementById("addForm");
const newName = document.getElementById("newName");
const newPrice = document.getElementById("newPrice");
const toast = document.getElementById("toast");

let currentAdminUid = null;
let types = []; // [{ id, ...data }] เรียงตาม display_order
// ราคาที่พิมพ์ค้างไว้แต่ยังไม่กดบันทึก (typeId → ข้อความ) — ตารางวาดใหม่ทุกครั้งที่ Firestore แจ้งเปลี่ยน
// ถ้าไม่เก็บไว้ ค่าที่กำลังพิมพ์จะหายแล้วกดบันทึกได้ราคาว่าง
const draftPrices = new Map();

document.getElementById("feeDesc").textContent = FEE_NOTICE + " (หักได้ไม่เกินยอดรวม)";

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

const serverNow = () => firebase.firestore.FieldValue.serverTimestamp();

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
    currentAdminUid = user.uid;
    renderAdminHeader({
      active: "prices",
      name: profileSnap.data().full_name,
      onLogout: async () => {
        await auth.signOut();
        window.location.href = "../index.html";
      },
    });
    subscribeTypes();
    subscribeFees();
  } catch (err) {
    console.error(err);
    showToast("โหลดข้อมูล admin ไม่สำเร็จ", true);
  }
});

function subscribeTypes() {
  db.collection("waste_types").onSnapshot((snap) => {
    types = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999) || String(a.name).localeCompare(String(b.name), "th"));
    renderTypes();
  }, (err) => {
    console.error(err);
    typeList.innerHTML = `<div class="empty-note">โหลดไม่สำเร็จ (${err.code === "permission-denied" ? "บัญชีนี้ไม่มีสิทธิ์ admin" : "ลองรีเฟรชหน้าใหม่"})</div>`;
  });
}

function renderTypes() {
  if (!types.length) {
    typeList.innerHTML = `
      <div class="empty-note">
        ยังไม่มีประเภทขยะในระบบ — ตอนนี้ฟอร์มของลูกค้าใช้ชุดเริ่มต้น (${DEFAULT_WASTE_TYPES.join(", ")}) โดยไม่มีราคา
        <div style="margin-top:12px;"><button type="button" class="btn btn-primary" id="seedDefaultsBtn">เพิ่มชุดเริ่มต้น ${DEFAULT_WASTE_TYPES.length} ประเภท</button></div>
      </div>`;
    document.getElementById("seedDefaultsBtn").addEventListener("click", seedDefaults);
    return;
  }

  typeList.innerHTML = `
    <div class="table-wrap"><table class="type-table">
      <thead><tr><th>ลำดับ</th><th>ประเภท</th><th>ราคากลาง <span class="th-note">(ตัวเลข = บาท/กก. หรือพิมพ์ข้อความ)</span></th><th>สถานะ</th><th>แก้ไขล่าสุด</th><th></th></tr></thead>
      <tbody>${types.map((t, i) => `
        <tr data-id="${escapeHtml(t.id)}" class="${t.is_active === false ? "inactive" : ""}">
          <td class="order-cell">
            <button type="button" class="icon-btn" data-act="up" ${i === 0 ? "disabled" : ""} aria-label="เลื่อนขึ้น">↑</button>
            <button type="button" class="icon-btn" data-act="down" ${i === types.length - 1 ? "disabled" : ""} aria-label="เลื่อนลง">↓</button>
          </td>
          <td class="name-cell">${escapeHtml(t.name)}</td>
          <td>
            <div class="price-edit">
              <input type="text" class="price-input" maxlength="${PRICE_TEXT_MAX}" value="${escapeHtml(draftPrices.has(t.id) ? draftPrices.get(t.id) : (t.price_text || (t.price_per_kg ?? "")))}" placeholder="ยังไม่ระบุ" aria-label="ราคากลางของ ${escapeHtml(t.name)}">
              <button type="button" class="btn btn-secondary" data-act="save">บันทึก</button>
            </div>
          </td>
          <td><span class="state-pill ${t.is_active === false ? "off" : "on"}">${t.is_active === false ? "ปิดใช้งาน" : "เปิดใช้งาน"}</span></td>
          <td class="meta-cell">${t.updated_at && t.updated_at.toDate ? t.updated_at.toDate().toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-"}</td>
          <td><button type="button" class="btn ${t.is_active === false ? "btn-secondary" : "btn-danger"}" data-act="toggle">${t.is_active === false ? "เปิดใช้งาน" : "ปิดใช้งาน"}</button></td>
        </tr>`).join("")}</tbody>
    </table></div>`;

  typeList.querySelectorAll("tr[data-id]").forEach((tr, i) => {
    const t = types[i];
    tr.querySelector(".price-input").addEventListener("input", (e) => draftPrices.set(t.id, e.currentTarget.value));
    tr.querySelector('[data-act="save"]').addEventListener("click", () => savePrice(t, tr.querySelector(".price-input")));
    tr.querySelector(".price-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); savePrice(t, e.currentTarget); }
    });
    tr.querySelector('[data-act="toggle"]').addEventListener("click", () => toggleActive(t));
    tr.querySelector('[data-act="up"]').addEventListener("click", () => swapOrder(i, i - 1));
    tr.querySelector('[data-act="down"]').addEventListener("click", () => swapOrder(i, i + 1));
  });
}

// ราคากลาง: ตัวเลขล้วน = บาท/กก. (price_per_kg) / อย่างอื่น = ข้อความ (price_text) เช่น "ตามสภาพ 50–300 บาท/ชิ้น"
// สำหรับของที่ไม่ได้ซื้อเป็นกิโล เช่น เครื่องใช้ไฟฟ้าเก่า — ว่าง = ยังไม่ระบุ (ล้างทั้งคู่)
const PRICE_TEXT_MAX = 60;
function parsePrice(raw) {
  const value = String(raw || "").trim().replace(/\s+/g, " ");
  if (!value) return { price_per_kg: null, price_text: null };
  const numeric = value.replace(/,/g, "");
  if (/^\d+(\.\d+)?$/.test(numeric)) return { price_per_kg: Math.round(Number(numeric) * 100) / 100, price_text: null };
  if (value.length > PRICE_TEXT_MAX) return { error: `ข้อความราคายาวได้ไม่เกิน ${PRICE_TEXT_MAX} ตัวอักษร` };
  return { price_per_kg: null, price_text: value };
}

async function savePrice(type, input) {
  const price = parsePrice(input.value);
  if (price.error) {
    showToast(price.error, true);
    return;
  }
  try {
    draftPrices.delete(type.id);
    await db.collection("waste_types").doc(type.id).update({ ...price, updated_at: serverNow(), updated_by: currentAdminUid });
    showToast(`บันทึกราคา${type.name}แล้ว`);
  } catch (err) {
    console.error(err);
    showToast("บันทึกราคาไม่สำเร็จ", true);
  }
}

async function toggleActive(type) {
  const turningOff = type.is_active !== false;
  if (turningOff && !window.confirm(`ปิดใช้งาน "${type.name}"? ลูกค้าจะเลือกประเภทนี้ในคำขอใหม่ไม่ได้ (คำขอเก่ายังแสดงตามเดิม)`)) return;
  try {
    await db.collection("waste_types").doc(type.id).update({ is_active: !turningOff, updated_at: serverNow(), updated_by: currentAdminUid });
  } catch (err) {
    console.error(err);
    showToast("เปลี่ยนสถานะไม่สำเร็จ", true);
  }
}

async function swapOrder(a, b) {
  const batch = db.batch();
  batch.update(db.collection("waste_types").doc(types[a].id), { display_order: types[b].display_order ?? b });
  batch.update(db.collection("waste_types").doc(types[b].id), { display_order: types[a].display_order ?? a });
  try {
    await batch.commit();
  } catch (err) {
    console.error(err);
    showToast("สลับลำดับไม่สำเร็จ", true);
  }
}

function nextOrder() {
  return types.reduce((m, t) => Math.max(m, t.display_order ?? 0), -1) + 1;
}

addForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = newName.value.trim().replace(/\s+/g, " ");
  const price = parsePrice(newPrice.value);
  if (!name) {
    showToast("กรอกชื่อประเภทขยะ", true);
    return;
  }
  if (types.some((t) => t.name === name)) {
    showToast(`มีประเภท "${name}" อยู่แล้ว`, true);
    return;
  }
  if (price.error) {
    showToast(price.error, true);
    return;
  }
  // ล้างฟอร์มทันที (ก่อนรอเขียนเสร็จ) ไม่ให้ไปลบชื่อถัดไปที่ admin เริ่มพิมพ์แล้ว — คืนค่าเดิมถ้าเขียนไม่สำเร็จ
  const typedPrice = newPrice.value;
  newName.value = "";
  newPrice.value = "";
  try {
    await db.collection("waste_types").add({
      name, ...price, is_active: true, display_order: nextOrder(),
      created_at: serverNow(), updated_at: serverNow(), updated_by: currentAdminUid,
    });
    showToast(`เพิ่ม "${name}" แล้ว`);
  } catch (err) {
    console.error(err);
    if (!newName.value) { newName.value = name; newPrice.value = typedPrice; }
    showToast("เพิ่มประเภทไม่สำเร็จ", true);
  }
});

async function seedDefaults() {
  const batch = db.batch();
  DEFAULT_WASTE_TYPES.forEach((name, i) => {
    batch.set(db.collection("waste_types").doc(), {
      name, price_per_kg: null, is_active: true, display_order: i,
      created_at: serverNow(), updated_at: serverNow(), updated_by: currentAdminUid,
    });
  });
  try {
    await batch.commit();
    showToast("เพิ่มชุดเริ่มต้นแล้ว — ตั้งราคาได้ในตาราง");
  } catch (err) {
    console.error(err);
    showToast("เพิ่มชุดเริ่มต้นไม่สำเร็จ", true);
  }
}

// ---------- ค่าเรียกเก็บขยะ (app_settings/fee_tiers) — 3 ขั้นตามน้ำหนักรวม ----------
const feeForm = document.getElementById("feeForm");
const feeInputs = {
  low_kg: document.getElementById("feeLowKg"),
  high_kg: document.getElementById("feeHighKg"),
  fee_low: document.getElementById("feeLow"),
  fee_mid: document.getElementById("feeMid"),
  fee_high: document.getElementById("feeHigh"),
};
let feeDirty = false; // กำลังแก้อยู่ — ไม่เขียนทับค่าที่พิมพ์ค้างไว้เมื่อ Firestore แจ้งเปลี่ยน

function fillFeeForm(cfg) {
  Object.entries(feeInputs).forEach(([k, input]) => { input.value = cfg[k]; });
  updateFeeMidLabel();
  feeDirty = false;
}

function updateFeeMidLabel() {
  document.getElementById("feeMidLabel").textContent = `${feeInputs.low_kg.value || "?"}–${feeInputs.high_kg.value || "?"}`;
}

Object.values(feeInputs).forEach((input) => input.addEventListener("input", () => { feeDirty = true; updateFeeMidLabel(); }));

function subscribeFees() {
  db.collection("app_settings").doc("fee_tiers").onSnapshot((snap) => {
    const data = snap.exists ? snap.data() : null;
    const cfg = applyFeeSettings(data);
    const at = data && data.updated_at && data.updated_at.toDate ? data.updated_at.toDate().toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
    document.getElementById("feeMeta").textContent = data ? (at ? `แก้ไขล่าสุด ${at}` : "") : "ใช้ค่าเริ่มต้น (ยังไม่เคยบันทึก)";
    if (!feeDirty) fillFeeForm(cfg);
  }, (err) => {
    console.error(err);
    fillFeeForm(applyFeeSettings(null));
  });
}

document.getElementById("feeResetBtn").addEventListener("click", () => fillFeeForm(FEE_SETTINGS));

feeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cfg = {};
  for (const [k, input] of Object.entries(feeInputs)) {
    const raw = input.value.trim();
    const n = Number(raw);
    if (raw === "" || !Number.isFinite(n) || n < 0) {
      showToast("กรอกตัวเลขตั้งแต่ 0 ขึ้นไปให้ครบทุกช่อง", true);
      input.focus();
      return;
    }
    cfg[k] = Math.round(n * 100) / 100;
  }
  if (!validFeeSettings(cfg)) {
    showToast("น้ำหนักขั้นสุดท้ายต้องมากกว่าน้ำหนักขั้นแรก (และขั้นแรกต้องมากกว่า 0)", true);
    return;
  }
  const btn = document.getElementById("feeSaveBtn");
  btn.disabled = true;
  try {
    await db.collection("app_settings").doc("fee_tiers").set({ ...cfg, updated_at: serverNow(), updated_by: currentAdminUid });
    feeDirty = false;
    showToast("บันทึกค่าเรียกเก็บขยะแล้ว");
  } catch (err) {
    console.error(err);
    showToast("บันทึกค่าเรียกเก็บไม่สำเร็จ", true);
  } finally {
    btn.disabled = false;
  }
});

