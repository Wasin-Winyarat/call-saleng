// พื้นที่ให้บริการของ MVP: เฉพาะเขตเทศบาลนครเชียงราย (4 ตำบล)
// อ้างอิง business rule ใน docs/01-requirements/01-spec/20260819-001-saleng-pickup-request.md
// ใช้ร่วมกันทุกหน้าที่เลือก/แสดงตำบล-หมู่ (โปรไฟล์ลูกค้า, ฟอร์มเรียกรถ, สมัครซาเล้ง, หน้าแสดงที่อยู่)

// villages: หมู่ที่เลือกได้ (ว่าง = ไม่มีหมู่ ไม่ต้องเลือก)
// partial: อยู่ในเขตเทศบาลแค่บางส่วนของหมู่ — ระบบตรวจระดับนั้นไม่ได้ Admin ตรวจตอน review คำขอ
const SERVICE_AREAS = [
  { sub_district: "เวียง", villages: [], partial: false },
  { sub_district: "รอบเวียง", villages: Array.from({ length: 26 }, (_, i) => String(i + 1)), partial: false },
  { sub_district: "ริมกก", villages: ["1", "2", "3", "4", "5", "6"], partial: true },
  { sub_district: "สันทราย", villages: ["6", "13"], partial: true },
];

const SERVICE_SUB_DISTRICTS = SERVICE_AREAS.map((a) => a.sub_district);

const SERVICE_AREA_NOTE = "ให้บริการเฉพาะเขตเทศบาลนครเชียงราย";

function serviceArea(subDistrict) {
  return SERVICE_AREAS.find((a) => a.sub_district === subDistrict) || null;
}

function villageOptions(subDistrict) {
  const area = serviceArea(subDistrict);
  return area ? area.villages : [];
}

function villageRequired(subDistrict) {
  return villageOptions(subDistrict).length > 0;
}

// ที่อยู่ที่บันทึกไว้ใช้ส่งคำขอได้ไหม: ตำบลต้องอยู่ในพื้นที่ให้บริการ และถ้าตำบลนั้นมีหมู่ ต้องเลือกหมู่ที่อยู่ในรายการ
// (ที่อยู่เก่าที่ตำบลถูกตัดออก หรือบันทึกไว้ก่อนมีช่องหมู่ จะไม่ผ่าน — ให้ไปแก้ที่โปรไฟล์ก่อน)
function isAddressInServiceArea(addr) {
  return !!addr && !addressProblem(addr);
}

// "หมู่ 1–26" / "หมู่ 6, 13" — ใช้บอกว่าตำบลนั้นรับหมู่ไหนบ้าง
function villageListText(villages) {
  const nums = villages.map(Number);
  const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
  return contiguous && nums.length > 2 ? `หมู่ ${nums[0]}–${nums[nums.length - 1]}` : `หมู่ ${villages.join(", ")}`;
}

// เหตุผลที่ที่อยู่นี้ใช้ส่งคำขอไม่ได้ (ข้อความสั้นสำหรับแสดงผู้ใช้) หรือ null ถ้าใช้ได้
function addressProblem(addr) {
  if (!addr) return "ยังไม่ได้เลือกที่อยู่";
  const area = serviceArea(addr.sub_district);
  if (!area) return `ต.${addr.sub_district || "-"} อยู่นอกพื้นที่ให้บริการ (${SERVICE_AREA_NOTE})`;
  if (area.villages.length === 0) return null;
  const village = String(addr.village_no || "");
  if (!village) return `ยังไม่ได้เลือกหมู่ — ต.${area.sub_district} ต้องระบุหมู่ (${villageListText(area.villages)}) ในช่อง "หมู่" ไม่ใช่ในบ้านเลขที่`;
  if (!area.villages.includes(village)) return `หมู่ ${village} ต.${area.sub_district} อยู่นอกพื้นที่ให้บริการ (รับเฉพาะ${villageListText(area.villages)})`;
  return null;
}

// "ต.รอบเวียง หมู่ 3" — ใช้แสดงผลทุกที่ (รองรับข้อมูลเก่าที่ไม่มี village_no)
function formatArea(data) {
  if (!data || !data.sub_district) return "-";
  return data.village_no ? `${data.sub_district} หมู่ ${data.village_no}` : data.sub_district;
}
