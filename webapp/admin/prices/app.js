// จัดการประเภทขยะ + ราคากลางต่อ กก. (collection waste_types) — Admin เท่านั้น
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
document.getElementById("feeTiers").innerHTML = feeTiersHtml();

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
    typeList.innerHTML = `<div class="empty-note">โหลดไม่สำเร็จ (${err.code === "permission-denied" ? "ไม่มีสิทธิ์ตาม Security Rules" : "ลองรีเฟรชหน้าใหม่"})</div>`;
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
      <thead><tr><th>ลำดับ</th><th>ประเภท</th><th>ราคากลาง (บาท/กก.)</th><th>สถานะ</th><th>แก้ไขล่าสุด</th><th></th></tr></thead>
      <tbody>${types.map((t, i) => `
        <tr data-id="${escapeHtml(t.id)}" class="${t.is_active === false ? "inactive" : ""}">
          <td class="order-cell">
            <button type="button" class="icon-btn" data-act="up" ${i === 0 ? "disabled" : ""} aria-label="เลื่อนขึ้น">↑</button>
            <button type="button" class="icon-btn" data-act="down" ${i === types.length - 1 ? "disabled" : ""} aria-label="เลื่อนลง">↓</button>
          </td>
          <td class="name-cell">${escapeHtml(t.name)}</td>
          <td>
            <div class="price-edit">
              <input type="number" class="price-input" min="0" step="0.1" inputmode="decimal" value="${escapeHtml(draftPrices.has(t.id) ? draftPrices.get(t.id) : (t.price_per_kg ?? ""))}" placeholder="ยังไม่ระบุ" aria-label="ราคากลางของ ${escapeHtml(t.name)}">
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

function parsePrice(raw) {
  if (raw === "" || raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

async function savePrice(type, input) {
  const price = parsePrice(input.value.trim());
  if (Number.isNaN(price)) {
    showToast("ราคาต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป", true);
    return;
  }
  try {
    draftPrices.delete(type.id);
    await db.collection("waste_types").doc(type.id).update({ price_per_kg: price, updated_at: serverNow(), updated_by: currentAdminUid });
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
  const price = parsePrice(newPrice.value.trim());
  if (!name) {
    showToast("กรอกชื่อประเภทขยะ", true);
    return;
  }
  if (types.some((t) => t.name === name)) {
    showToast(`มีประเภท "${name}" อยู่แล้ว`, true);
    return;
  }
  if (Number.isNaN(price)) {
    showToast("ราคาต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป", true);
    return;
  }
  // ล้างฟอร์มทันที (ก่อนรอเขียนเสร็จ) ไม่ให้ไปลบชื่อถัดไปที่ admin เริ่มพิมพ์แล้ว — คืนค่าเดิมถ้าเขียนไม่สำเร็จ
  const typedPrice = newPrice.value;
  newName.value = "";
  newPrice.value = "";
  try {
    await db.collection("waste_types").add({
      name, price_per_kg: price, is_active: true, display_order: nextOrder(),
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
