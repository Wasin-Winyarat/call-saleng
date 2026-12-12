# Detailed Design

เก็บเอกสาร **Detailed Design เชิงแนวคิด (Conceptual)** หนึ่งไฟล์ต่อหนึ่ง user journey — ขยาย sequence diagram ระดับ high-level ที่มีอยู่ใน [[../high-level-architecture|high-level-architecture]] ให้ละเอียดขึ้นเป็นระดับ interaction spec (main flow, alternate flow, exception/error path, pre/post-condition, business rule/validation ต่อ step) ยังคง**ไม่ผูกมัดกับ technology stack ใดๆ** เช่นเดียวกับ high-level-architecture — การเลือก stack จริงจะอยู่ในเอกสารแยกต่างหากเมื่อถึงขั้นตอนออกแบบเชิงเทคนิคถัดไป ทุก message ในไดอะแกรมที่เป็นการเรียกดำเนินการผูกกับ operation จริงจาก [[../api-spec|api-spec]] และ entity จาก [[../database-schema|database-schema]] แล้ว (ทั้งสองไฟล์มีอยู่ในโปรเจกต์นี้และครอบคลุมทั้ง 5 journey)

## เอกสารในโฟลเดอร์นี้

1. [[20260820-001-user-pickup-request-detailed-design|User — สร้างและติดตามคำขอเรียกรถซาเล้ง (Pickup Request)]] — ตั้งแต่เลือก/กรอกที่อยู่ ตรวจสอบพื้นที่บริการ กรอกรายละเอียดคำขอ อัปโหลดรูป Admin Reject หรือมอบหมายซาเล้ง (= ยืนยันทันที ลูกค้าเห็นข้อมูลซาเล้งเลย และ Admin เปลี่ยนซาเล้งได้จนกว่างานเสร็จ) จนถึงเห็นใบเสร็จเมื่องานเสร็จสิ้น พร้อม progress 4 ขั้น (ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น — งานที่ Admin มอบหมายข้ามขั้น "จับคู่ซาเล้ง") และจุดที่ User ยกเลิกคำขอได้หลายจุดก่อนงานเสร็จสิ้น (ปรับปรุง 2026-12-11) — (ปรับปรุง 2026-12-12) progress 5 ขั้นเพิ่ม "กำลังไปรับ" + กรณีสาเล้งแจ้งปัญหาหน้างาน
2. [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — รับงานและปิดงาน (Job Fulfillment)]] — (ปรับปรุง 2026-12-11) ตรวจสิทธิ์บัญชี แล้วเห็นเฉพาะ "งานของฉัน" ที่ Admin มอบหมาย (ยืนยันแล้วทันที เห็นที่อยู่ลูกค้าเลย) ไปไม่ได้ให้ขอ Admin เปลี่ยนซาเล้ง (ไม่นับสถิติ) หรือยกเลิกเองตามกำหนดเวลานับจากเวลามอบหมาย (นับเป็นยกเลิกหลัง confirm) ไปจนถึงปิดงานพร้อมส่งใบเสร็จ — flow self-pick และ settle ค่าธรรมเนียม 3 ช่องทางเก็บไว้ในส่วน "พักไว้" — (ปรับปรุง 2026-12-12) รับทราบงาน / ปฏิเสธงาน / กำลังไปรับ / แจ้งปัญหาหน้างาน + กำหนดปฏิเสธ/ยกเลิก 12 ชม.ก่อนรอบนัด (flow 2026-12-11 เป็น superseded)
3. [[20260820-003-admin-request-matching-detailed-design|Admin — ตรวจสอบและจับคู่คำขอ (Request Matching)]] — จุดศูนย์กลางของ business rule การจับคู่งานทั้งหมด (ปรับปรุง 2026-12-11): Admin Reject หรือมอบหมายซาเล้งจาก `pending_admin_review` — รายชื่อ 2 กลุ่ม (ตำบลเดียวกับลูกค้าเป็นค่าเริ่มต้น → นอกตำบล) เรียงคิวน้อยก่อน เตือนโควตาแต่ override ได้ — การมอบหมาย = `confirmed` ทันที, "🔄 เปลี่ยนซาเล้ง" สลับคนแบบ atomic ได้จนกว่างานเสร็จ (match เดิม `reassigned` ไม่นับสถิติ), ยกเลิกการจับคู่คืนงานเป็น `pending_admin_review`, "Confirm รายการนี้" เหลือเฉพาะงาน self-pick/งานเก่า — flow self-pick เดิมเก็บไว้ในส่วน "พักไว้ (เปิดเมื่อเปิด self-pick)" — (ปรับปรุง 2026-12-12) ความคืบหน้าของซาเล้ง, แก้วันนัดล้างความคืบหน้า, ยกเลิกคำขอตามที่ซาเล้งแจ้ง
4. [[20260820-004-admin-saleng-management-detailed-design|Admin — จัดการรถซาเล้ง (Saleng Account Management)]] — อนุมัติ/ปฏิเสธการสมัครสาเล้งใหม่, ดูสถานะ/ประวัติงานของสาเล้งแต่ละคน, และระงับบัญชี
5. [[20260820-005-admin-price-management-detailed-design|Admin — อัปเดตราคากลางขยะ (Price Management)]] — บริหารข้อมูลอ้างอิงราคากลางต่อกิโลกรัมของขยะแต่ละประเภท ที่ User เห็นประกอบการตัดสินใจตอนสร้างคำขอ

## Reference

- [[../high-level-architecture|high-level-architecture]]
- [[../api-spec|api-spec]]
- [[../database-schema|database-schema]]
- [[../../01-prototypes/index|01-prototypes]]
- [[../../../01-requirements/01-spec/index|01-spec]]
- [[../index|02-technical]]
