const form = document.getElementById("requestForm");
const submitBtn = document.getElementById("submitBtn");
const submitHint = document.getElementById("submitHint");
const submitResult = document.getElementById("submitResult");
// ผู้ใช้เริ่มกรอกฟอร์มนี้แล้วหรือยัง — ฟอร์มว่างที่เพิ่งเปิด หรือเพิ่งส่งสำเร็จแล้วล้างฟอร์ม ไม่ต้องขึ้นกล่อง "ยังส่งไม่ได้"
let formTouched = false;
const toast = document.getElementById("toast");
const timeSlotRow = document.getElementById("timeSlotRow");
const wasteTypeGrid = document.getElementById("wasteTypeGrid");
const userBar = document.getElementById("userBar");
const addressCardList = document.getElementById("addressCardList");
const addressError = document.getElementById("addressError");

const photoInput = document.getElementById("photoInput");
const photoGrid = document.getElementById("photoGrid");
const photoCount = document.getElementById("photoCount");

const ADDRESS_SLOTS = ["address_1", "address_2"];

// รูปถ่ายขยะเก็บเป็น base64 data URL ใน Firestore collection request_photos (1 รูป = 1 doc)
// แทน Firebase Storage — ย่อ/บีบอัดด้วย compressImage() ใน image-helpers.js
const MAX_PHOTOS = 5;

const editRequestId = new URLSearchParams(window.location.search).get("edit");

let currentUserId = null;
let currentProfile = null;
let savedAddresses = { address_1: null, address_2: null }; // เก็บใน Firestore collection user_addresses/{uid} — จัดการ (เพิ่ม/แก้ไข) ที่หน้าโปรไฟล์
let selectedSlot = null;
let photos = []; // [{ id: doc id ใน request_photos (null = รูปใหม่ยังไม่บันทึก), data: data URL }]
let removedPhotoIds = []; // รูปเดิมที่ผู้ใช้กดลบในโหมดแก้ไข — ลบจริงตอนกดบันทึก
let processingPhotos = 0;

// ---------- ประเภทขยะ: โหลดจาก waste_types (เฉพาะที่ Admin เปิดใช้งาน) + ตัวเลือก "อื่นๆ" ท้ายสุด ----------
// ไม่แสดงราคาต่อ กก. ในกล่อง (ให้กรอบเตี้ยลง) — ดูราคาได้จากลิงก์ "ดูราคาทั้งหมด" ใต้รายการ
const otherWasteField = document.getElementById("field-other_waste");
const otherWasteInput = document.getElementById("other_waste_description");

function addWasteTypeOption(type) {
  const item = document.createElement("label");
  item.className = "checkbox-item";
  item.innerHTML = `<input type="checkbox"> <span class="wt-name"></span>`;
  const input = item.querySelector("input");
  input.value = type.name;
  item.querySelector(".wt-name").textContent = type.name;
  input.addEventListener("change", () => {
    item.classList.toggle("checked", input.checked);
    if (input.value === OTHER_WASTE_TYPE) syncOtherWaste(true);
    validate();
  });
  wasteTypeGrid.appendChild(item);
}

function otherWasteChecked() {
  return getWasteTypes().includes(OTHER_WASTE_TYPE);
}

// แสดงช่องพิมพ์เมื่อติ๊ก "อื่นๆ" (focus ให้เลยตอนผู้ใช้เพิ่งติ๊ก)
function syncOtherWaste(focus = false) {
  const show = otherWasteChecked();
  otherWasteField.hidden = !show;
  if (show && focus) otherWasteInput.focus();
}

const wasteTypesReady = loadWasteTypes().then((types) => {
  wasteTypeGrid.innerHTML = "";
  // ถ้า Admin เคยตั้งประเภทชื่อ "อื่นๆ" ไว้ ไม่แสดงซ้ำ — ใช้ตัวเลือกที่มีช่องพิมพ์ด้านล่างแทน
  types.filter((t) => t.name !== OTHER_WASTE_TYPE).forEach(addWasteTypeOption);
  addWasteTypeOption({ name: OTHER_WASTE_TYPE });
});

loadFeeSettings().then(() => {
  document.getElementById("feeBox").innerHTML = `
    <div class="fee-box-title">ค่าเรียกเก็บขยะ</div>
    <div class="fee-box-desc">${FEE_NOTICE} คิดตามน้ำหนักรวมที่ซาเล้งรับซื้อจริง (ดูยอดจริงในใบเสร็จหลังงานเสร็จ)</div>
    ${feeTiersHtml()}`;
});

// ---------- radio visual state ----------

timeSlotRow.querySelectorAll(".radio-item").forEach((item) => {
  const input = item.querySelector("input");
  item.addEventListener("click", () => {
    timeSlotRow.querySelectorAll(".radio-item").forEach((el) => el.classList.remove("checked"));
    input.checked = true;
    item.classList.add("checked");
    validate();
  });
});

// ---------- auth guard: ต้อง login ก่อนถึงจะใช้หน้านี้ได้ ----------
auth.onAuthStateChanged(async (user) => {
  if (!user) {
    window.location.href = "../login/index.html";
    return;
  }

  currentUserId = user.uid;
  userBar.innerHTML = `กำลังใช้งานในนาม <b id="userBarName">...</b> · <a href="#" id="logoutLink">ออกจากระบบ</a>`;
  document.getElementById("logoutLink").addEventListener("click", async (e) => {
    e.preventDefault();
    await auth.signOut();
    window.location.href = "../login/index.html";
  });

  try {
    const profileSnap = await db.collection("user_accounts").doc(user.uid).get();
    if (profileSnap.exists) {
      currentProfile = profileSnap.data();
      document.getElementById("userBarName").textContent = currentProfile.full_name;
      applyProfileAutofill();
    }
  } catch (err) {
    console.error("โหลดโปรไฟล์ไม่สำเร็จ", err);
  }

  try {
    const addrSnap = await db.collection("user_addresses").doc(user.uid).get();
    if (addrSnap.exists) {
      const data = addrSnap.data();
      savedAddresses.address_1 = data.address_1 || null;
      savedAddresses.address_2 = data.address_2 || null;
      // เลือกที่อยู่แรกที่อยู่ในพื้นที่ให้บริการไว้ให้ก่อน (ที่อยู่เก่านอกเขต/ยังไม่มีหมู่ ต้องไปแก้ที่โปรไฟล์)
      selectedSlot = ADDRESS_SLOTS.find((slot) => isAddressInServiceArea(savedAddresses[slot]))
        || ADDRESS_SLOTS.find((slot) => savedAddresses[slot]) || null;
    }
  } catch (err) {
    console.error("โหลดที่อยู่ที่บันทึกไว้ไม่สำเร็จ", err);
  }

  await wasteTypesReady;
  if (editRequestId && !(await loadRequestForEdit())) return;

  renderAddressCards();
  validate();
});

// ---------- โหมดแก้ไขคำขอเดิม (?edit=<request_id>) — แก้ไขได้เฉพาะคำขอของตัวเองที่ยัง pending_admin_review ----------
async function loadRequestForEdit() {
  try {
    const reqSnap = await db.collection("pickup_requests").doc(editRequestId).get();
    const data = reqSnap.data();
    if (!reqSnap.exists || data.user_id !== currentUserId || data.status !== "pending_admin_review") {
      showToast("ไม่พบคำขอนี้ หรือ Admin ตรวจสอบคำขอนี้ไปแล้ว แก้ไขไม่ได้", true);
      window.location.href = "../tracking/index.html";
      return false;
    }

    document.getElementById("contact_name").value = data.contact_name || "";
    document.getElementById("contact_phone").value = data.contact_phone || "";
    document.getElementById("notes").value = data.notes || "";
    document.getElementById("estimated_quantity_description").value = data.estimated_quantity_description || "";
    document.getElementById("requested_date").value = data.requested_date || "";

    // ประเภทที่ Admin ปิดใช้งานไปแล้วแต่คำขอเดิมเลือกไว้ ยังแสดงให้เห็น/ยกเลิกเลือกได้
    (data.waste_types || []).forEach((name) => {
      if (!Array.from(wasteTypeGrid.querySelectorAll("input")).some((el) => el.value === name)) addWasteTypeOption({ name, price_per_kg: null });
    });
    wasteTypeGrid.querySelectorAll(".checkbox-item").forEach((item) => {
      const input = item.querySelector("input");
      input.checked = (data.waste_types || []).includes(input.value);
      item.classList.toggle("checked", input.checked);
    });
    otherWasteInput.value = data.other_waste_description || "";
    syncOtherWaste();

    timeSlotRow.querySelectorAll(".radio-item").forEach((item) => {
      const input = item.querySelector("input");
      input.checked = input.value === data.time_slot;
      item.classList.toggle("checked", input.checked);
    });

    if (data.saved_address_id && savedAddresses[data.saved_address_id]) {
      selectedSlot = data.saved_address_id;
    }

    const photoSnap = await db.collection("request_photos")
      .where("request_id", "==", editRequestId)
      .where("user_id", "==", currentUserId)
      .get();
    photos = photoSnap.docs
      .map((doc) => ({ id: doc.id, data: doc.data().image_data, order: doc.data().display_order || 0 }))
      .sort((a, b) => a.order - b.order)
      .map(({ id, data }) => ({ id, data }));
    renderPhotos();

    document.getElementById("pageTitle").textContent = "แก้ไขคำขอเรียกรถซาเล้ง";
    submitBtn.textContent = "บันทึกการแก้ไข";
    return true;
  } catch (err) {
    console.error(err);
    showToast("โหลดคำขอเดิมไม่สำเร็จ", true);
    window.location.href = "../tracking/index.html";
    return false;
  }
}

function applyProfileAutofill() {
  if (!currentProfile) return;
  document.getElementById("contact_name").value = currentProfile.full_name;
  document.getElementById("contact_phone").value = currentProfile.phone_number;
}

// ---------- saved address cards (เลือกอย่างเดียว — จัดการเพิ่ม/แก้ไขที่หน้าโปรไฟล์) ----------
function addressLabel(slot) {
  return slot === "address_1" ? "ที่อยู่ 1" : "ที่อยู่ 2";
}

function renderAddressCards() {
  addressCardList.innerHTML = "";
  const hasAny = ADDRESS_SLOTS.some((slot) => savedAddresses[slot]);

  if (!hasAny) {
    const empty = document.createElement("div");
    empty.className = "address-card-empty";
    empty.style.cursor = "default";
    empty.innerHTML = `<span>ยังไม่มีที่อยู่บันทึกไว้ — <a href="../profile/index.html" style="color:var(--color-primary-600); text-decoration:underline;">ไปเพิ่มที่โปรไฟล์</a></span>`;
    addressCardList.appendChild(empty);
    return;
  }

  ADDRESS_SLOTS.forEach((slot) => {
    if (savedAddresses[slot]) addressCardList.appendChild(buildAddressCard(slot));
  });
}

function buildAddressCard(slot) {
  const saved = savedAddresses[slot];
  const card = document.createElement("div");
  card.className = `address-card-filled${selectedSlot === slot ? " selected" : ""}`;
  card.style.cursor = "pointer";

  const body = document.createElement("div");
  body.className = "address-card-body";
  body.innerHTML = `
    <div class="address-card-label">📍 ${addressLabel(slot)}</div>
    <div class="address-card-text">${escapeHtml(formatArea(saved))} — ${escapeHtml(saved.address_text)}${saved.landmark ? ` (${escapeHtml(saved.landmark)})` : ""}</div>
    ${isAddressInServiceArea(saved) ? "" : `<div class="address-problem">⚠️ ใช้ที่อยู่นี้ส่งคำขอไม่ได้: ${escapeHtml(addressProblem(saved))} — <a href="../profile/index.html">แก้ไขที่โปรไฟล์</a></div>`}
  `;

  card.appendChild(body);
  card.addEventListener("click", () => {
    selectedSlot = slot;
    renderAddressCards();
    validate();
  });

  return card;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

// ---------- รูปถ่ายขยะ: เลือก → ย่อ/บีบอัดเป็น JPEG ใน browser → เก็บ data URL ไว้ก่อน ส่งจริงตอน submit ----------
photoInput.addEventListener("change", async () => {
  const files = Array.from(photoInput.files);
  photoInput.value = "";

  const room = MAX_PHOTOS - photos.length - processingPhotos;
  if (files.length > room) showToast(`อัปโหลดได้สูงสุด ${MAX_PHOTOS} ภาพ`, true);

  for (const file of files.slice(0, Math.max(room, 0))) {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      showToast(`ไฟล์ "${file.name}" ไม่รองรับ (ใช้ได้เฉพาะ JPG / PNG / WEBP)`, true);
      continue;
    }

    processingPhotos++;
    renderPhotos();
    try {
      photos.push({ id: null, data: await compressImage(file) });
    } catch (err) {
      console.error(err);
      showToast(`อ่านรูป "${file.name}" ไม่สำเร็จ`, true);
    } finally {
      processingPhotos--;
      renderPhotos();
      validate();
    }
  }
});

function renderPhotos() {
  photoGrid.innerHTML = "";
  photos.forEach((photo, index) => {
    const tile = document.createElement("div");
    tile.className = "photo-tile";
    tile.innerHTML = `<img src="${photo.data}" alt="รูปถ่ายขยะ ${index + 1}"><button type="button" class="photo-remove" aria-label="ลบรูป">×</button>`;
    tile.querySelector(".photo-remove").addEventListener("click", () => {
      if (photo.id) removedPhotoIds.push(photo.id);
      photos.splice(index, 1);
      renderPhotos();
    });
    photoGrid.appendChild(tile);
  });

  for (let i = 0; i < processingPhotos; i++) {
    const tile = document.createElement("div");
    tile.className = "photo-tile processing";
    tile.textContent = "กำลังย่อ...";
    photoGrid.appendChild(tile);
  }

  photoCount.textContent = `${photos.length}/${MAX_PHOTOS}`;
  photoInput.disabled = photos.length + processingPhotos >= MAX_PHOTOS;
}

// ลบรูปที่ผู้ใช้เอาออก + เพิ่มรูปใหม่ ใน batch เดียว (เขียน display_order ตามลำดับปัจจุบันให้รูปใหม่)
async function savePhotos(requestId) {
  if (!removedPhotoIds.length && !photos.some((p) => !p.id)) return;

  const batch = db.batch();
  removedPhotoIds.forEach((id) => batch.delete(db.collection("request_photos").doc(id)));
  photos.forEach((photo, index) => {
    if (photo.id) return;
    batch.set(db.collection("request_photos").doc(), {
      request_id: requestId,
      user_id: currentUserId,
      image_data: photo.data,
      display_order: index,
      uploaded_at: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();
}

// ---------- validation ----------
function fieldValue(id) {
  return document.getElementById(id).value.trim();
}

function getWasteTypes() {
  return Array.from(wasteTypeGrid.querySelectorAll("input:checked")).map((el) => el.value);
}

function getTimeSlot() {
  const checked = timeSlotRow.querySelector("input:checked");
  return checked ? checked.value : "";
}

function setFieldError(fieldId, hasError) {
  const el = document.getElementById(fieldId);
  if (el) el.classList.toggle("has-error", hasError);
}

function validate(showErrors = false) {
  const hasAddress = !!(selectedSlot && isAddressInServiceArea(savedAddresses[selectedSlot]));

  const checks = [
    ["field-contact_name", fieldValue("contact_name").length > 0],
    ["field-contact_phone", /^0\d{8,9}$/.test(fieldValue("contact_phone").replace(/-/g, ""))],
    ["field-waste_types", getWasteTypes().length > 0],
    ["field-other_waste", !otherWasteChecked() || otherWasteInput.value.trim().length > 0],
    ["field-requested_date", fieldValue("requested_date").length > 0],
    ["field-time_slot", getTimeSlot().length > 0],
  ];

  if (showErrors) {
    checks.forEach(([fieldId, ok]) => setFieldError(fieldId, !ok));
    addressError.textContent = selectedSlot && savedAddresses[selectedSlot]
      ? `ที่อยู่ที่เลือกอยู่นอกพื้นที่ให้บริการหรือยังไม่ระบุหมู่ (${SERVICE_AREA_NOTE}) — แก้ไขที่โปรไฟล์ก่อน`
      : "กรุณาเลือกที่อยู่ก่อนส่งคำขอ (ยังไม่มีที่อยู่บันทึกไว้ — ไปเพิ่มที่โปรไฟล์ก่อน)";
    addressError.style.display = hasAddress ? "none" : "block";
  }

  const allValid = checks.every(([, ok]) => ok) && hasAddress && !!currentUserId && processingPhotos === 0;
  submitBtn.disabled = !allValid;
  renderSubmitHint(allValid, checks, hasAddress);
  return allValid;
}

form.addEventListener("input", () => validate());

// ---------- บอกใต้ปุ่มว่ายังขาดอะไร (ปุ่มที่กดไม่ได้เฉยๆ ทำให้ผู้ใช้ไม่รู้ว่าต้องแก้ตรงไหน) ----------
const CHECK_LABEL = {
  "field-contact_name": "กรอกชื่อผู้ติดต่อ",
  "field-contact_phone": "กรอกเบอร์โทรให้ถูกต้อง (0 ตามด้วยตัวเลข รวม 9–10 หลัก)",
  "field-waste_types": "เลือกประเภทขยะอย่างน้อย 1 อย่าง",
  "field-other_waste": "ระบุว่าขยะอื่นๆ คืออะไร",
  "field-requested_date": "เลือกวันที่ต้องการให้เข้ารับ",
  "field-time_slot": "เลือกช่วงเวลา",
};

function renderSubmitHint(allValid, checks, hasAddress) {
  // ยังโหลดโปรไฟล์/ที่อยู่ไม่เสร็จ, กำลังส่งอยู่ หรือยังไม่ได้เริ่มกรอก (เว้นแต่ที่อยู่มีปัญหา ต้องบอกตั้งแต่แรก) ไม่ต้องบอก
  if (allValid || !currentUserId || submitBtn.dataset.busy === "1" || (!formTouched && hasAddress)) {
    submitHint.hidden = true;
    return;
  }
  const items = [];
  if (!hasAddress) {
    const saved = selectedSlot ? savedAddresses[selectedSlot] : null;
    items.push(saved
      ? `ที่อยู่: ${escapeHtml(addressProblem(saved))} — <a href="../profile/index.html">แก้ไขที่โปรไฟล์</a>`
      : 'ยังไม่มีที่อยู่บันทึกไว้ — <a href="../profile/index.html">เพิ่มที่โปรไฟล์</a>');
  }
  checks.forEach(([fieldId, ok]) => { if (!ok) items.push(CHECK_LABEL[fieldId]); });
  if (processingPhotos > 0) items.push("รอย่อรูปให้เสร็จก่อน");
  submitHint.innerHTML = `<b>ยังส่งคำขอไม่ได้ เพราะ:</b><ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  submitHint.hidden = false;
}

// เริ่มกรอก/แตะฟอร์ม = กำลังทำคำขอใหม่ → ซ่อนกล่อง "ส่งสำเร็จ" ของคำขอก่อน และเริ่มบอกช่องที่ยังขาด
// ใช้ capture เพื่อให้ตั้งค่าก่อน handler ของช่องต่างๆ ที่เรียก validate()
function markTouched(e) {
  if (e.target.closest && e.target.closest("#submitBtn, #submitResult")) return;
  formTouched = true;
  submitResult.hidden = true;
}
form.addEventListener("click", markTouched, true);
form.addEventListener("input", markTouched, true);
form.addEventListener("change", markTouched, true);

// กล่องผลการส่งที่ค้างไว้บนหน้าจอ (toast หายเองใน 3 วินาที ผู้ใช้อาจไม่ทันเห็นแล้วเข้าใจว่าส่งไม่สำเร็จ)
function showSubmitResult(requestId, code, photoFailed) {
  submitResult.innerHTML = `
    <div class="submit-result-title">✅ ส่งคำขอสำเร็จแล้ว — รหัสคำขอ <span class="req-code">${escapeHtml(code)}</span></div>
    <div>Admin จะตรวจสอบและแจ้งสถานะให้ทราบ${photoFailed ? " — <b>แต่อัปโหลดรูปไม่สำเร็จ</b> แนบรูปใหม่ได้จากปุ่มแก้ไขในหน้ารายละเอียด" : ""}</div>
    <div class="submit-result-links">
      <a href="${detailUrl(requestId)}">ดูรายละเอียดคำขอนี้ ›</a>
      <a href="../tracking/index.html">ไปหน้าติดตาม ›</a>
    </div>
    <div class="submit-result-note">ต้องการเรียกรถอีกครั้ง? กรอกฟอร์มด้านบนใหม่ได้เลย</div>`;
  submitResult.hidden = false;
  submitResult.scrollIntoView({ behavior: "smooth", block: "center" });
}

function detailUrl(requestId) {
  return `../request-detail/index.html?id=${encodeURIComponent(requestId)}`;
}

// ---------- toast ----------
function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

// ---------- submit ----------
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!validate(true)) {
    showToast("กรุณากรอกข้อมูลที่จำเป็นให้ครบ", true);
    return;
  }

  submitBtn.disabled = true;
  submitBtn.dataset.busy = "1";
  submitBtn.textContent = editRequestId ? "กำลังบันทึก..." : "กำลังส่งคำขอ...";

  try {
    const address = savedAddresses[selectedSlot];
    const payload = {
      contact_name: fieldValue("contact_name"),
      contact_phone: fieldValue("contact_phone"),
      saved_address_id: selectedSlot,
      sub_district: address.sub_district,
      village_no: address.village_no || "",
      address_text: address.address_text,
      landmark: address.landmark || "",
      notes: fieldValue("notes"),
      waste_types: getWasteTypes(),
      // ล้างเป็น "" เมื่อไม่ได้เลือก "อื่นๆ" (กรณีแก้ไขคำขอแล้วเอาติ๊กออก)
      other_waste_description: otherWasteChecked() ? otherWasteInput.value.trim().slice(0, OTHER_WASTE_MAX_LENGTH) : "",
      estimated_quantity_description: document.getElementById("estimated_quantity_description").value,
      requested_date: fieldValue("requested_date"),
      time_slot: getTimeSlot(),
    };

    if (editRequestId) {
      await db.collection("pickup_requests").doc(editRequestId).update(payload);
      await savePhotos(editRequestId);
      showToast("บันทึกการแก้ไขสำเร็จ");
      window.location.href = `../request-detail/index.html?id=${encodeURIComponent(editRequestId)}`;
      return;
    }

    // ออกรหัสคำขอ (เช่น SJ09122601) พร้อมสร้างคำขอใน transaction เดียว — request-code.js
    const requestRef = db.collection("pickup_requests").doc();
    const code = await createPickupRequest(requestRef, {
      ...payload,
      user_id: currentUserId,
      status: "pending_admin_review",
      created_at: firebase.firestore.FieldValue.serverTimestamp(),
    });

    try {
      await savePhotos(requestRef.id);
    } catch (err) {
      // คำขอถูกสร้างแล้ว — แจ้งแยกให้ผู้ใช้ไปแนบรูปใหม่ผ่าน "แก้ไข" ในหน้าติดตาม แทนที่จะบอกว่าส่งคำขอไม่สำเร็จ
      console.error(err);
      showToast(`ส่งคำขอ ${code} สำเร็จ แต่อัปโหลดรูปไม่สำเร็จ — แนบรูปใหม่ได้จากปุ่มแก้ไขในหน้าติดตาม`, true);
      resetForm();
      showSubmitResult(requestRef.id, code, true);
      return;
    }

    showToast(`ส่งคำขอสำเร็จ — รหัสคำขอ ${code}`);
    resetForm();
    showSubmitResult(requestRef.id, code, false);
  } catch (err) {
    console.error(err);
    const message = err.code === "permission-denied"
      // มักเกิดกับหน้าที่เปิดค้างไว้ตั้งแต่ก่อนอัปเดตระบบ (โค้ดเก่าไม่ตรงกับ rules ใหม่) → ให้รีเฟรชหน้า
      ? `${editRequestId ? "บันทึกการแก้ไข" : "ส่งคำขอ"}ไม่สำเร็จ — หน้านี้อาจเป็นเวอร์ชันเก่า กรุณารีเฟรชหน้า (Ctrl+Shift+R) แล้วลองใหม่`
      : `${editRequestId ? "บันทึกการแก้ไข" : "ส่งคำขอ"}ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง`;
    showToast(message, true);
  } finally {
    submitBtn.textContent = editRequestId ? "บันทึกการแก้ไข" : "ส่งคำขอ";
    delete submitBtn.dataset.busy;
    validate();
  }
});

function resetForm() {
  const notesEl = document.getElementById("notes");
  notesEl.value = "";
  wasteTypeGrid.querySelectorAll(".checkbox-item").forEach((item) => {
    item.classList.remove("checked");
    item.querySelector("input").checked = false;
  });
  timeSlotRow.querySelectorAll(".radio-item").forEach((item) => {
    item.classList.remove("checked");
    item.querySelector("input").checked = false;
  });
  document.getElementById("requested_date").value = "";
  otherWasteInput.value = "";
  syncOtherWaste();
  photos = [];
  removedPhotoIds = [];
  renderPhotos();
  form.querySelectorAll(".field").forEach((f) => f.classList.remove("has-error"));
  formTouched = false;
  validate();
}

validate();
