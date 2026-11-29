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
  if (!addr) return false;
  const area = serviceArea(addr.sub_district);
  if (!area) return false;
  if (area.villages.length === 0) return true;
  return area.villages.includes(String(addr.village_no || ""));
}

// "ต.รอบเวียง หมู่ 3" — ใช้แสดงผลทุกที่ (รองรับข้อมูลเก่าที่ไม่มี village_no)
function formatArea(data) {
  if (!data || !data.sub_district) return "-";
  return data.village_no ? `${data.sub_district} หมู่ ${data.village_no}` : data.sub_district;
}
