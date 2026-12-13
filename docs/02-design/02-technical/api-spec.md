# API Spec (Conceptual Data Contract)

> เอกสารนี้อธิบาย data contract ในระดับแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ protocol, HTTP method/URL, หรือรูปแบบ authentication เฉพาะเจาะจงใดๆ** การเลือก protocol จริงจะอยู่ในเอกสารแยกต่างหากภายใต้โฟลเดอร์เดียวกันนี้เมื่อถึงขั้นตอนออกแบบเชิงเทคนิค

## ภาพรวม

เอกสารนี้ต่อยอดจาก [[database-schema|Database Schema (Conceptual)]] แปลงแต่ละตาราง/กลุ่มตารางให้เป็น **resource** เชิงแนวคิด พร้อมระบุ **operation** ที่แต่ละ actor ทำได้ ตาม [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng spec]], [[../../01-requirements/feature-list|feature-list]] และ journey doc ทั้ง 5 ฉบับ ชื่อ resource ในเอกสารนี้ตรงกับชื่อตารางหลักใน database-schema เสมอ ส่วน component เชิงแนวคิดที่รับผิดชอบแต่ละ resource อ้างอิงจาก [[high-level-architecture|High-Level Architecture (Conceptual)]] — โดยเฉพาะ operation ในกลุ่ม "การจับคู่งาน" ที่ถูกจัดกลุ่มแยกเป็น resource **Request Match** ต่างหาก สะท้อนว่ารับผิดชอบโดย **Matching/Assignment** component ไม่ใช่ Core Application Layer ทั่วไป

**อัปเดต 2026-11-07:** ต่อยอดตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002 — ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign และการจัดการสาเล้ง]] ให้ตรงกับสิ่งที่พัฒนาจริงในรอบนี้: การสมัครสาเล้งพร้อมเอกสาร + การอนุมัติ/ไม่อนุมัติ/ระงับ/เปิดใช้งานอีกครั้ง, การมองเห็นงานตามตำบล, การรับงานแบบกันชน, การตอบรับ/ปฏิเสธงานที่ Admin มอบหมาย, การยกเลิกงานพร้อมกำหนดเวลา, การยุติการจับคู่โดย Admin และ resource ใหม่ **Saleng Chat Message**

**ปรับปรุง 2026-12-10:** ปรับตาม block "ปรับปรุง 2026-12-10" ของ [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] (Admin-assign เป็นช่องทางจับคู่หลัก) ให้ตรงกับ [[database-schema|database-schema]] ฉบับปรับปรุงวันเดียวกัน:
- `Request Match.assign` เรียกได้จาก `pending_admin_review` (และ `open_for_saleng`) — สร้างการจับคู่ที่ถือว่าสาเล้งรับแล้วทันที (`saleng_accepted = true`, `match_status = pending_admin_confirm_user`) แล้ว Admin เรียก `confirm` ได้เลย ไม่มีขั้นรอสาเล้งตอบรับ
- **พักไว้** (ปิดด้วยการตั้งค่าระบบ แต่ operation และกติกาสิทธิ์ยังคงอยู่): `Pickup Request.confirm (admin, ขั้นแรก)` (เปิดงานให้รับเอง), `Pickup Request.list_open (saleng)`, `Request Match.self_pick`
- การยุติการจับคู่ (`release`, `cancel_by_saleng`, `decline_assignment`) คืนคำขอเป็น `pending_admin_review` — หรือ `open_for_saleng` เมื่อเปิด self-pick
- `accept_assignment` / `decline_assignment` คงไว้สำหรับงานเก่าที่ `saleng_accepted = false` เท่านั้น

**ปรับปรุง 2026-12-11:** Admin มอบหมาย = ยืนยันทันที + Admin เปลี่ยนตัวสาเล้งได้ (ตรงกับ [[database-schema|database-schema]] ฉบับปรับปรุงวันเดียวกัน และ [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน) — **ข้อความในบล็อก 2026-12-10 ที่ว่า assign สร้าง `pending_admin_confirm_user` แล้ว Admin เรียก `confirm` ต่อ ถูกแทนที่แล้ว**:
- `Request Match.assign` ทำให้คำขอเป็น `confirmed` ทันที (แถว request_match ใหม่เป็น `confirmed` พร้อม confirmed_at/confirmed_by) — ไม่ต้องเรียก `confirm` ต่อ
- operation ใหม่ **`Request Match.reassign`** (Admin เปลี่ยนตัวสาเล้ง) — แถวเดิมเป็น `reassigned` ไม่นับเป็นการยกเลิกของสาเล้ง
- `Request Match.confirm` เหลือไว้สำหรับคำขอที่ค้าง `pending_match_confirm` (self-pick/งานเก่า) และเรียกได้แม้ `saleng_accepted = false`
- `cancel_by_saleng` ของงานที่ Admin มอบหมายจึงเป็นการยกเลิกหลังยืนยันเสมอ (อยู่ภายใต้กำหนดเวลา + `cancelled_after_confirm = true`); ~~`release` ไม่เปลี่ยน~~ *(ปรับปรุง 2026-12-11 — user ตัดสิน: ไม่นับ)* `release` บนงาน `confirmed` ให้ `match_status = cancelled`, `ended_by = admin` และ **`cancelled_after_confirm = false`** — ไม่นับในสถิติยกเลิกหลังยืนยันของสาเล้ง

**ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน —
- `Request Match.reassign` มี effect เพิ่ม: สร้าง **chat_message อัตโนมัติ 1 แถว**ในแชทคำขอของลูกค้า (sender_role = admin, sender_id = Admin ผู้เรียก, `auto_message = saleng_changed`) แจ้งชื่อ/เบอร์ติดต่อ/ทะเบียนรถ (ถ้ามี) ของสาเล้งคนใหม่ — เกิด**พร้อมกันในครั้งเดียว (atomic)** กับการเปลี่ยนตัว ถ้า reassign ล้มเหลวจะไม่มีข้อความ
- **หลักการแชท:** ไม่มี resource/operation แชทระหว่างลูกค้ากับสาเล้ง — Chat Message (ลูกค้า↔Admin) และ Saleng Chat Message (สาเล้ง↔Admin) แยกกัน Admin เป็นคนกลาง
- สาเล้ง (คนเดิม/คนใหม่) ยังไม่ได้รับการแจ้งอัตโนมัติ (คำถามเปิดข้อ 8 ปิดเฉพาะฝั่งลูกค้า)

**ปรับปรุง 2026-12-12 (ความคืบหน้างานฝั่งสาเล้ง + กำหนดปฏิเสธ/ยกเลิก 12 ชม.):** ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน (field ตรงกับ [[database-schema#pickup_request|database-schema]] ฉบับ 2026-12-12) — **ไม่มีค่า status ใหม่**:
- operation ใหม่ของสาเล้งบน Pickup Request: **`acknowledge`** (รับทราบงาน), **`mark_on_the_way`** (กำลังไปรับ), **`report_site_issue`** (แจ้งปัญหาหน้างาน) — แก้ได้เฉพาะ field ความคืบหน้าบนคำขอ confirmed ของตัวเอง สถานะคงเดิม
- operation ใหม่ของ Admin: **`cancel (admin, ตามที่สาเล้งแจ้ง)`** — ยกเลิกคำขอจาก confirmed เมื่อมี site_issue_reason พร้อมปิดการจับคู่ (ไม่นับสถิติ) และบันทึก **`update_schedule (admin)`** (แก้วัน-เวลานัด — มีในระบบอยู่แล้ว) พร้อม effect ใหม่ล้างความคืบหน้า
- `Request Match.cancel_by_saleng` แยกผลเป็น **ปฏิเสธ (ก่อนรับทราบ → rejected)** / **ยกเลิก (หลังรับทราบ → cancelled)** ทั้งคู่ cancelled_after_confirm = true; ~~กำหนด = เวลาเริ่มรอบนัด − min(6 ชม., (เวลาเริ่มรอบนัด − accepted_at)/2)~~ *(แทนที่ 2026-12-12)* กำหนด = **เวลาเริ่มรอบนัด − 12 ชม.**
- `reassign` / `release` / `cancel_by_saleng` / `update_schedule` ล้าง field ความคืบหน้าทั้ง 4 ในครั้งเดียวกัน
- `Saleng Chat Message` มีข้อความอัตโนมัติ (`auto_message = site_issue`) ที่เกิดจาก `report_site_issue`; ไม่มีแชทลูกค้า↔สาเล้ง (สาเล้งโทรหาลูกค้าจาก contact_phone เท่านั้น)

**ปรับปรุง 2026-12-12 (รอบบ่าย — ใบเสร็จเป็นรูปถ่าย / Admin บันทึกยอดขาย / ซาเล้งตีกลับ / ประวัติการรับงาน / ราคากลางแบบข้อความ / ขั้นค่าเรียกเก็บที่ Admin แก้ได้ / ปิดแชทงานเสร็จ):** ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14–18 + Scope ฌ และ [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user stories 27–29 (field ตรงกับ [[database-schema|database-schema]] ฉบับปรับปรุงรอบเดียวกัน):
- `Pickup Request.complete` **รับรูปใบเสร็จ 1 รูป (บังคับ)** และสร้าง Receipt ในขั้นตอนเดียว (atomic) — `Receipt.create` แบบกรอกรายการเดิมถูกแทนที่; ระบบไม่คำนวณค่าเรียกเก็บจากใบเสร็จ
- operation ใหม่ของ Admin: **`Pickup Request.record_sales`** (บันทึก/แก้ยอดขายจากรูปใบเสร็จ — ไม่บังคับ, เฉพาะงานเสร็จสิ้น, ลูกค้า/ซาเล้งไม่เห็น)
- resource ใหม่ **Pickup Fee Setting** — อ่านได้ทุกคนแม้ไม่เข้าสู่ระบบ / แก้ได้เฉพาะ Admin
- `Waste Reference Price.update_price` รับราคาเป็นข้อความ (`price_text`) แทนราคาต่อกก.ได้
- operation ใหม่ของสาเล้ง: **`Pickup Request.list_my_history`** (ประวัติการรับงาน — อ่านอย่างเดียว ไม่มีเบอร์ลูกค้า) และสาเล้งที่ได้รับมอบหมาย**อ่านรูปขยะ**ของงานนั้นได้
- `Request Match.cancel_by_saleng` เขียน**ข้อมูลซาเล้งตีกลับ**บนคำขอ; `assign` / `release` ล้างข้อมูลนี้
- `Chat Message.send` / `Saleng Chat Message.send` **เรียกไม่ได้เมื่อคำขอ completed**

## Actors

| Actor | คำอธิบาย |
|---|---|
| **User** | เจ้าของขยะที่สร้างและติดตามคำขอเรียกรถซาเล้ง — เห็นชื่อ/เบอร์/ทะเบียนรถของสาเล้งเมื่อการจับคู่ถูก confirm แล้วเท่านั้น |
| **Saleng** | คนขับที่สมัครพร้อมเอกสาร ดูงานที่ Admin มอบหมายให้ ("งานของฉัน") ยกเลิกงาน ปิดงาน (ดูงานเปิดในตำบลและกดรับเอง — พักไว้ 2026-12-10; ตอบรับ/ปฏิเสธ — เฉพาะงานเก่าที่ยังไม่ตอบรับ) แชทกับ Admin และส่งใบเสร็จ — operation ด้านงานทั้งหมดเรียกได้เฉพาะ "สาเล้งที่ใช้งานได้" (`approval_status = approved` และ `account_status = active`); สาเล้งที่ยังรออนุมัติ/ไม่ผ่าน/ถูกระงับ เข้าสู่ระบบและดูสถานะบัญชีตัวเองได้เท่านั้น ใช้งานบน smartphone เป็นหลัก |
| **Admin** | ผู้ดูแลระบบ ตรวจสอบ/จับคู่คำขอ (มอบหมาย, confirm, ยุติการจับคู่), อนุมัติ/ระงับบัญชีสาเล้ง, จัดการบัญชี user, ตั้งราคากลาง, แชทกับ user และกับสาเล้ง (คนละห้อง) — (2026-12-12) บันทึกยอดขายจากรูปใบเสร็จ และแก้ขั้นค่าเรียกเก็บขยะ |
| **ผู้เยี่ยมชม (ไม่เข้าสู่ระบบ)** | (เพิ่มในเอกสาร 2026-12-12) ใครก็ได้ที่เปิดหน้าราคากลาง — เรียกได้เฉพาะ operation อ่านข้อมูลอ้างอิงสาธารณะ: `Waste Reference Price.list` และ `Pickup Fee Setting.read` |

หมายเหตุ: operation ที่มีการตรวจสอบเงื่อนไขอัตโนมัติ (เช่น การป้องกันรับงานซ้ำตอน self-pick) ยังคงถูก "เรียก" โดย actor ที่เป็นมนุษย์เสมอ (User/Saleng/Admin) — ไม่มี actor แบบระบบอัตโนมัติที่เรียก operation เองในสเปกนี้ (ไม่มี auto-expire หรือ auto-matching ใน MVP)

## Resources & Operations

### User Account (อ้างอิงตาราง [[database-schema#user_account|user_account]])

จัดการบัญชีและโปรไฟล์ของ User

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| register | create | User | full_name, phone_number | user_account ที่สร้างใหม่ (status = active) | สมัครสมาชิกก่อนใช้งานฟีเจอร์อื่นได้ |
| login | custom action | User | phone_number + ข้อมูลยืนยันตัวตน (เชิงแนวคิด ไม่ระบุกลไก) | ผลการเข้าสู่ระบบ + ข้อมูล user_account | ต้องผ่านก่อนเรียก operation อื่นของ User ได้ |
| view_profile | read | User | user_id (ของตัวเอง) | full_name, phone_number, status | ดูข้อมูลโปรไฟล์ตัวเอง |
| update_profile | update | User | full_name และ/หรือ phone_number | user_account ที่อัปเดตแล้ว | แก้ไขข้อมูลไว้ใช้ซ้ำเวลาสร้างคำขอ |
| list | list | Admin | (ไม่มี filter บังคับ — ดูรายชื่อ user ทั้งหมดเพื่อใช้ประกอบการระงับบัญชี) | รายการ user_account พร้อม status | สนับสนุน [[../../01-requirements/feature-list#Admin|ระงับ (suspend) บัญชี user ที่ทำผิดกฎ]] |
| suspend | custom action | Admin | user_id, suspend_reason (ไม่บังคับ) | user_account ที่ status = suspended | บัญชีที่ถูกระงับสร้างคำขอใหม่ไม่ได้จนกว่าจะปลดระงับ |
| unsuspend | custom action | Admin | user_id | user_account ที่ status = active | ปฏิบัติการย้อนกลับของ suspend — **สมมติฐาน**: สเปกไม่ได้ระบุขั้นตอนปลดระงับไว้ตรงๆ (ดู "คำถามเปิด") |

### User Address (อ้างอิงตาราง [[database-schema#user_address|user_address]])

ที่อยู่ต้นแบบที่ User บันทึกไว้ใช้ซ้ำ

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| create | create | User | label (ไม่บังคับ), address_text, sub_district (ไม่บังคับ), landmark (ไม่บังคับ), gps_latitude/gps_longitude (ไม่บังคับ), is_default | user_address ที่สร้างใหม่ | รองรับ [[../../01-requirements/feature-list#User|เลือกใช้ที่อยู่ที่บันทึกไว้ในโปรไฟล์แทนกรอกใหม่]] — เกิดขึ้นได้ทั้งจากหน้าจัดการโปรไฟล์โดยตรง หรือ "เลือกบันทึกเพิ่ม" ตอนสร้างคำขอด้วยที่อยู่ใหม่ |
| list | list | User | user_id (ของตัวเอง) | รายการ user_address | แสดงให้เลือกตอนสร้างคำขอ |
| update | update | User | address_id, field ที่ต้องการแก้ | user_address ที่อัปเดตแล้ว | แก้ไขที่อยู่ที่บันทึกไว้ — ไม่กระทบ `pickup_request` ที่สร้างไปแล้วก่อนหน้า (เพราะคำขอเก็บ snapshot แยก) |
| delete | delete | User | address_id | ยืนยันการลบ | ลบที่อยู่ที่ไม่ใช้แล้ว |

### Saleng Account (อ้างอิงตาราง [[database-schema#saleng_account|saleng_account]])

จัดการบัญชีและสถานะของ Saleng รวมเอกสารประกอบการสมัคร (อ้างอิงตาราง [[database-schema#saleng_document|saleng_document]] ด้วย — รวมเป็นส่วนหนึ่งของ resource นี้เพราะเอกสารไม่มีวงจรชีวิตอิสระ ถูกสร้างพร้อมการสมัครเท่านั้น) ตาม spec 002 ข้อ 6

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| register | create | Saleng | full_name, phone_number, รหัสผ่าน (ข้อมูลยืนยันตัวตนเชิงแนวคิด ไม่เก็บใน saleng_account), vehicle_plate, service_sub_districts (≥ 1 ตำบล), รูปรถ (`vehicle_photo`), รูปบัตรประชาชน (`id_card_photo`) | saleng_account ใหม่ (approval_status = pending, account_status = active) + saleng_document 2 รายการ | spec 002 "การสมัครและอนุมัติสาเล้ง" — phone_number ต้อง unique; บัญชีใหม่ยังไม่เห็นงานจนกว่า Admin อนุมัติ; ระบบทดสอบใช้รูปบัตรประชาชนจำลองเท่านั้น; MVP ไม่ใช้ OTP |
| login | custom action | Saleng | phone_number + รหัสผ่าน (เชิงแนวคิด) | ผลการเข้าสู่ระบบ + ข้อมูล saleng_account | เข้าสู่ระบบได้ทุก approval_status/account_status แต่ operation ด้านงานเรียกได้เฉพาะสาเล้งที่ใช้งานได้ |
| view_own_status | read | Saleng | saleng_id (ของตัวเอง) | full_name, phone_number, vehicle_plate, service_sub_districts, approval_status, account_status, reject_reason (ถ้า rejected), suspend_reason (ถ้า suspended) | ดูสถานะบัญชีตัวเอง — สาเล้งที่ `pending` เห็นว่ารออนุมัติ, `rejected` เห็นเหตุผล, `suspended` เห็นว่าถูกระงับ (ไม่เห็นงานในทุกกรณีนี้) |
| list | list | Admin | filter ไม่บังคับ: approval_status, account_status (เช่น แท็บ "รออนุมัติ / ใช้งานอยู่ / ระงับ / ไม่อนุมัติ") | รายการ saleng_account พร้อมสถานะ, ตำบลที่รับงาน, ทะเบียนรถ และสถิติยกเลิกหลังยืนยัน (จำนวน request_match ที่ `cancelled_after_confirm = true` — ค่า derived) | สนับสนุน [[../../01-requirements/feature-list#Admin|ดูสถานะสาเล้งแต่ละคน (หน้าจัดการรถซาเล้ง)]] และ spec 002 user story 11 (ค่า "ว่าง/กำลังทำงาน" เป็นค่า derived ดู database-schema) |
| view_documents | read | Admin, Saleng (เจ้าของเท่านั้น) | saleng_id | รายการ saleng_document (doc_type + file_reference) | **ข้อมูลอ่อนไหว** — อ่านได้เฉพาะ Admin และเจ้าของบัญชี; สาเล้งคนอื่นและ User เรียกไม่ได้ |
| view_job_history | custom action | Admin | saleng_id | รายการ pickup_request/request_match/receipt ที่สาเล้งคนนี้เคยรับ/ยุติ/ปิดงาน | [[../../01-requirements/feature-list#Admin|ดูประวัติงานของสาเล้งแต่ละคน (หน้าจัดการรถซาเล้ง)]] |
| approve | custom action | Admin | saleng_id | approval_status = approved, account_status = active, approved_at/approved_by, reviewed_at/reviewed_by, reject_reason = null | สาเล้งได้สิทธิ์เป็น "สาเล้งที่ใช้งานได้" ทันที (เห็นงานเปิดในตำบลของตน/รับงานได้) — อนุมัติบัญชีที่เคยถูก reject ได้ด้วย |
| reject | custom action | Admin | saleng_id, reject_reason (**บังคับ**) | approval_status = rejected, reviewed_at/reviewed_by | spec 002 "reject ต้องระบุเหตุผล" — บัญชีไม่ได้รับสิทธิ์เข้าดู/รับงาน และสาเล้งเห็นเหตุผลผ่าน view_own_status |
| suspend | custom action | Admin | saleng_id, suspend_reason (**บังคับ**) | account_status = suspended, suspended_at/suspended_by | สาเล้งเสียสิทธิ์ "ใช้งานได้" ทันที — ไม่เห็นงานและรับงานใหม่ไม่ได้; งานที่จับคู่ค้างอยู่ไม่ถูกยุติอัตโนมัติ Admin ต้องใช้ Request Match.release เองถ้าต้องการ (ดู "คำถามเปิด" ของ database-schema) |
| reactivate | custom action | Admin | saleng_id | account_status = active, suspend_reason = null | "เปิดใช้งานอีกครั้ง" ของบัญชีที่ถูกระงับ — ได้สิทธิ์ใช้งานคืนทันที ไม่มีเงื่อนไขเพิ่ม (แทน `unsuspend` เดิมสำหรับฝั่งสาเล้ง) |

หมายเหตุ: operation `request_otp` / `verify_otp` ในฉบับก่อนหน้า **ไม่ถูกใช้ใน MVP** เพราะการพัฒนารอบนี้สาเล้งเข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน และใช้การตรวจเอกสารโดย Admin แทน (spec 002 ข้อ 6) — ยังเก็บแนวคิดไว้ใน "สมมติฐานและข้อจำกัด" เผื่อเปิดใช้ OTP ในอนาคต (สอดคล้องกับ `saleng_account.otp_verification_status` ที่คงไว้แต่ไม่ได้ใช้)

### Admin Account (อ้างอิงตาราง [[database-schema#admin_account|admin_account]])

บัญชี Admin ออกแบบขั้นต่ำตามที่สเปกไม่ได้ระบุรายละเอียดการสมัคร/สิทธิ์

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| login | custom action | Admin | login_identifier + ข้อมูลยืนยันตัวตน (เชิงแนวคิด) | ผลการเข้าสู่ระบบ + ข้อมูล admin_account | ต้องผ่านก่อนเรียก operation อื่นของ Admin ได้ |

### Waste Reference Price (อ้างอิงตาราง [[database-schema#waste_type|waste_type]] และ [[database-schema#waste_reference_price|waste_reference_price]])

ราคากลางอ้างอิงต่อกิโลกรัมของขยะแต่ละประเภท

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| list | list | User, Saleng, Admin (+ ผู้เยี่ยมชมที่ไม่เข้าสู่ระบบ — บันทึก 2026-12-12) | (ไม่มี filter บังคับ) | รายการ waste_type พร้อม price_per_kg ปัจจุบัน — **ปรับปรุง 2026-12-12:** หรือ price_text (ถ้ามี — แสดงข้อความแทน "xx บาท/กก.") | [[../../01-requirements/feature-list#User|ดูราคากลางอ้างอิงต่อกิโลกรัมของขยะแต่ละประเภท]] — เป็นข้อมูลอ้างอิง ไม่ผูกธุรกรรมจริง |
| create_waste_type | create | Admin | name | waste_type ใหม่ | เพิ่มประเภทขยะใหม่เข้าตารางอ้างอิง — **สมมติฐาน**: สเปกไม่ได้ระบุตรงๆ ว่า Admin เพิ่มประเภทใหม่ได้ (แค่ระบุว่าตั้ง/อัปเดตราคา) แต่จำเป็นถ้าเลือก normalize เป็นตารางอ้างอิงตามที่ database-schema ตัดสินใจ |
| update_price | update | Admin | waste_type_id, price_per_kg — **ปรับปรุง 2026-12-12:** ~~price_per_kg~~ price_per_kg **หรือ** price_text (≤ 60 ตัวอักษร) อย่างใดอย่างหนึ่ง | waste_reference_price ที่อัปเดตแล้ว (ตั้งค่าหนึ่งแล้วอีกค่าถูกล้าง) | [[../../01-requirements/feature-list#Admin|อัปเดตราคากลางขยะต่อกิโลกรัมของแต่ละประเภท]] — มีผลทันทีกับสิ่งที่ User เห็นตอนสร้างคำขอครั้งถัดไป (ไม่มีผลย้อนหลังกับคำขอเก่าเพราะคำขอไม่เก็บ snapshot ราคา) — **ปรับปรุง 2026-12-12 (รอบบ่าย):** [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user story 27 — ประเภทที่ไม่ได้ซื้อเป็นกิโลตั้งราคาเป็นข้อความได้ เช่น "ตามสภาพ 50–300 บาท/ชิ้น"; `create_waste_type` รับ price_text ได้เช่นกัน |

### Pickup Fee Setting (อ้างอิงตาราง [[database-schema#pickup_fee_setting|pickup_fee_setting]]) — ใหม่ 2026-12-12

การตั้งค่าค่าเรียกเก็บขยะ 3 ขั้นตามน้ำหนักรวม ตาม [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] ข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย) และ user story 28 — ข้อมูลระดับระบบ 1 ชุด

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| read | read | ทุกคน (User, Saleng, Admin และผู้เยี่ยมชมที่ไม่เข้าสู่ระบบ) | (ไม่มี) | low_kg, high_kg, fee_low, fee_mid, fee_high (+ updated_at สำหรับ Admin) — **ถ้ายังไม่มีข้อมูล ตอบค่าเริ่มต้น** 10 / 30 กก. → 20 / 10 / 5 บาท | ใช้แสดงตารางค่าเรียกเก็บในหน้าราคากลางและฟอร์มเรียกรถ และเป็นค่าตั้งต้นของค่าเรียกเก็บใน `Pickup Request.record_sales` — ทุกหน้าที่แสดง/คำนวณค่าเรียกเก็บต้องอ่านค่าปัจจุบันก่อน |
| update | update | Admin | low_kg, high_kg, fee_low, fee_mid, fee_high | pickup_fee_setting ที่อัปเดตแล้ว + updated_at / updated_by = Admin ผู้เรียก | spec 001 user story 28 — **ปฏิเสธ**ถ้าตัวเลขใดติดลบ หรือไม่เป็นไปตาม high_kg > low_kg > 0 (ตรวจที่ชั้นข้อมูล); มีผลทันทีกับตารางที่ลูกค้าเห็นและค่าตั้งต้นของการบันทึกยอดขายครั้งถัดไป — **ไม่เปลี่ยน**ยอดขายที่บันทึกแล้วและใบเสร็จเก่า |

### Pickup Request (อ้างอิงตาราง [[database-schema#pickup_request|pickup_request]], [[database-schema#pickup_request_waste_item|pickup_request_waste_item]], [[database-schema#request_photo|request_photo]])

คำขอเรียกรถซาเล้ง 1 รายการ ตั้งแต่สร้างจนเสร็จสิ้น/ยกเลิก

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| create | create | User | saved_address_id (ไม่บังคับ) หรือ address_text/sub_district/village_no/landmark/gps ใหม่, contact_name, contact_phone, requested_date, time_slot, waste_type_id[] (1 หรือมากกว่า), estimated_quantity_description | pickup_request ใหม่ (status = pending_admin_review) | ต้องตรวจสอบที่อยู่อยู่ในพื้นที่บริการ (เขตเทศบาลนครเชียงราย: ตำบล + หมู่ที่กำหนด) ก่อนสร้างสำเร็จ — ปฏิเสธถ้านอกพื้นที่ |
| upload_photo | custom action | User | request_id, ไฟล์รูปถ่ายขยะ | request_photo ที่สร้างใหม่ | [[../../01-requirements/feature-list#User|อัปโหลดรูปถ่ายขยะสูงสุด 5 ภาพต่อคำขอ]] — ปฏิเสธถ้าคำขอนี้มีรูปครบ 5 ภาพแล้ว, ไฟล์จริงถูกส่งไปเก็บที่ Media/File Storage |
| list_own | list | User | user_id (ของตัวเอง), filter ตามสถานะ (ไม่บังคับ) | รายการ pickup_request พร้อมสถานะ | [[../../01-requirements/feature-list#User|ดูสถานะคำขอของตัวเอง]] |
| read | read | User | request_id (ของตัวเอง) | รายละเอียดคำขอเต็มรูปแบบ + assigned_saleng_name / assigned_saleng_phone / assigned_saleng_plate (เมื่อ status เป็น confirmed หรือ completed) + สถานะ "กำลังหาสาเล้งใหม่" เมื่องานถูกคืนกลับเป็น pending_admin_review (หรือ open_for_saleng เมื่อเปิด self-pick — ปรับปรุง 2026-12-10) หลังเคยมีสาเล้งรับ + ~~ความคืบหน้า 4 ขั้น: ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น~~ (แทนที่ 2026-12-12) ความคืบหน้า 5 ขั้น: ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → **กำลังไปรับ** (derived: status = confirmed และ on_the_way_at มีค่า) → เสร็จสิ้น | [[../../01-requirements/feature-list#User|เห็นข้อมูลติดต่อของสาเล้งที่รับงาน]] — ข้อมูลสาเล้งแสดงเฉพาะหลัง Admin confirm การจับคู่แล้วเท่านั้น (cross-cutting concern เรื่องความเป็นส่วนตัว); spec 002 user story 10: เมื่อสาเล้งยกเลิก ลูกค้าเห็นแจ้งเตือนว่ากำลังหาสาเล้งใหม่ |
| cancel (user) | custom action | User | request_id, cancel_reason (ไม่บังคับ) | pickup_request ที่ status = cancelled, cancelled_by = user | [[../../01-requirements/feature-list#User|ยกเลิกคำขอได้ก่อนงานเสร็จสิ้น]] — ทำได้ทุกสถานะก่อน completed |
| list_all | list | Admin | filter ตามสถานะ/วันที่ (ไม่บังคับ) | รายการ pickup_request ทั้งหมดพร้อมรายละเอียด | [[../../01-requirements/feature-list#Admin|ดูรายการคำขอที่เข้ามาทั้งหมดพร้อมรายละเอียด]] |
| read (admin) | read | Admin | request_id | รายละเอียดคำขอเต็มรูปแบบ | ใช้ตรวจสอบก่อนตัดสินใจ confirm/cancel |
| confirm (admin, ขั้นแรก) — **พักไว้ 2026-12-10** | custom action | Admin | request_id | pickup_request ที่ status = open_for_saleng, opened_at = เวลาปัจจุบัน, admin_reviewed_at/by | **เรียกได้เฉพาะเมื่อเปิด self-pick** (ปิดอยู่ด้วยการตั้งค่าระบบ — ขณะปิด Admin ใช้ `Request Match.assign` จาก pending_admin_review โดยตรง) — เปิดให้คำขอปรากฏในรายการงานเปิดของสาเล้งในตำบลเดียวกัน; กติกาสิทธิ์ยังคงไว้รองรับการเปิดใช้อีกครั้ง |
| list_attention (admin) | list | Admin | (ไม่มี) | รายการ pickup_request ที่ sub_district ไม่มีสาเล้งที่ใช้งานได้ลงทะเบียนไว้ หรือ (เมื่อเปิด self-pick) status = open_for_saleng และ opened_at เก่ากว่า 2 ชั่วโมง | spec 002 user story 8 — เตือนงานค้างนาน/งานในตำบลที่ไม่มีสาเล้ง ให้ Admin เข้าไปมอบหมายได้ทัน (ค่า derived ไม่มี field ใหม่) — ปรับปรุง 2026-12-10: ขณะปิด self-pick งานรอมอบหมายอยู่ใน pending_admin_review ซึ่งไม่มี opened_at (ดูคำถามเปิดข้อ 13 ของ database-schema) |
| cancel (admin) | custom action | Admin | request_id, cancel_reason (ไม่บังคับ) | pickup_request ที่ status = cancelled, cancelled_by = admin | ควบคุมว่าคำขอใดจะเข้าสู่กระบวนการจับคู่จริง |
| cancel (admin, ตามที่สาเล้งแจ้ง) — **ใหม่ 2026-12-12** | custom action | Admin | request_id (ต้อง status = confirmed และ site_issue_reason มีค่า), cancel_reason (**บังคับ** — ค่าเริ่มต้น "ซาเล้งแจ้งว่า{site_issue_reason}" แก้ได้) | pickup_request ที่ status = cancelled, cancelled_by = admin, cancel_reason; request_match ที่ active → match_status = cancelled, ended_by = admin, end_reason, ended_at, **cancelled_after_confirm = false** | spec 002 (แจ้งปัญหาหน้างาน) — ทางเดียวที่ปิดคำขอ confirmed เป็น cancelled (ต่างจาก `Request Match.release` ที่คืนงานเป็น pending_admin_review); เปลี่ยนคำขอและปิดการจับคู่ในครั้งเดียว (atomic); ไม่นับสถิติยกเลิกของสาเล้ง |
| update_schedule (admin) — **บันทึกเพิ่ม 2026-12-12** | update | Admin | request_id, requested_date, time_slot | pickup_request ที่อัปเดตวัน-เวลานัด (status คงเดิม) | [[../../01-requirements/feature-list#Admin|เปลี่ยนวันที่/ช่วงเวลานัดรับของคำขอโดยตรง]] (มีในระบบก่อนแล้ว เพิ่งบันทึกในเอกสารนี้) — **ใหม่ 2026-12-12:** ถ้า status = confirmed และวัน-เวลาเปลี่ยนจริง ล้าง saleng_acknowledged_at / on_the_way_at / site_issue_reason / site_issue_at เป็นค่าว่างในครั้งเดียวกัน (สาเล้งต้องรับทราบใหม่; กำหนดปฏิเสธ/ยกเลิกคิดจากรอบนัดใหม่) |
| list_open (saleng) — **พักไว้ 2026-12-10** (ขณะปิด self-pick สาเล้งไม่เห็นรายการนี้) | list | Saleng (ที่ใช้งานได้) | (ไม่มี filter จากผู้เรียก — ระบบกรองให้อัตโนมัติด้วย service_sub_districts ของสาเล้งผู้เรียก) | รายการ pickup_request ที่ status = open_for_saleng และ sub_district อยู่ใน service_sub_districts ของผู้เรียก — แสดงเฉพาะ sub_district, requested_date, time_slot, ประเภทขยะ, estimated_quantity_description, landmark (ถ้ามี) **ไม่รวม** address_text / gps / contact_name / contact_phone + โควตาปัจจุบันของผู้เรียกในรอบนั้น (เช่น "คิวเต็ม 3/3") | spec 002 ข้อ 1 — เห็นเฉพาะตำบลที่ลงทะเบียน (งานตำบลอื่นมาถึงได้ทาง Admin มอบหมายเท่านั้น); คำขอที่มีผู้รับแล้ว (มี assigned_saleng_id) หายจากรายการทันที; สาเล้งที่ pending/rejected/suspended ได้รายการว่าง |
| list_my_jobs (saleng) | list | Saleng (ที่ใช้งานได้) | (ของตัวเอง) | รายการ pickup_request ที่ assigned_saleng_id = ผู้เรียก แยกกลุ่ม "รอ Admin ยืนยัน", "ยืนยันแล้ว", "เสร็จสิ้น" (+ "รอตอบรับ" เฉพาะงานเก่าที่ saleng_accepted = false) พร้อมกำหนดเวลายกเลิกเองของงานที่ confirmed — 2026-12-11: งานที่ Admin มอบหมายเข้ากลุ่ม "ยืนยันแล้ว" ทันที; งานที่ถูก Admin เปลี่ยนตัวไปให้คนอื่นหายจากรายการของคนเดิม | [[../../01-requirements/feature-list#Saleng|เห็นรายการงานที่ตนต้องเข้าไปรับ]] — ใช้แสดงปุ่มยกเลิก/ปิดงาน (และตอบรับ/ปฏิเสธสำหรับงานเก่า) ตามสถานะ; ปรับปรุง 2026-12-10: ขณะปิด self-pick เป็นรายการงานเพียงรายการเดียวที่สาเล้งเห็น — **ปรับปรุง 2026-12-12:** แต่ละงาน confirmed มี saleng_acknowledged_at / on_the_way_at / site_issue_reason ใช้แสดงป้าย "งานใหม่" (ยังไม่รับทราบ) / "กำลังไปรับ" / "แจ้งปัญหาแล้ว" และชุดปุ่มตามขั้น; กำหนดปฏิเสธ/ยกเลิกเอง = เวลาเริ่มรอบนัด − 12 ชม.; จำนวนงานที่ยังไม่รับทราบ (+งานเก่ารอตอบรับ) ใช้เป็นตัวนับแจ้งเตือนบนหน้าจอสาเล้ง — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ~~กลุ่ม "เสร็จสิ้น"~~ แสดงเฉพาะงานที่ยังไม่จบ (งานจบแล้วย้ายไป `list_my_history`); แต่ละงานแสดงรูปขยะผ่าน `list_photos (saleng)`; ข้อความที่ยังไม่อ่านของงาน completed ไม่นับในตัวนับแจ้งเตือน |
| read (saleng) | read | Saleng | request_id ที่ตนเป็น assigned_saleng_id | รายละเอียดงาน — **ที่อยู่ (address_text, gps) และข้อมูลติดต่อลูกค้า (contact_name, contact_phone) เปิดเผยเฉพาะเมื่อ status = confirmed** (ก่อนนั้นเห็นเท่าที่ list_open แสดง) | [[../../01-requirements/feature-list#Saleng|ดูรายละเอียดงานที่ต้องเข้าไปรับ]] / [[../../01-requirements/feature-list#Saleng|เห็นข้อมูลติดต่อของ user เพื่อนัดเจอ]] — ข้อมูลส่วนตัวลูกค้าเปิดเผยหลัง Admin confirm เท่านั้น |
| complete | custom action | Saleng | request_id (ต้อง status = confirmed และ assigned_saleng_id = ผู้เรียก) — **ปรับปรุง 2026-12-12 (รอบบ่าย):** + **รูปใบเสร็จที่เขียนด้วยมือ 1 รูป (บังคับ** — ถ่ายจากกล้องหรือเลือกจากเครื่อง) | pickup_request ที่ status = completed, completed_at — **ปรับปรุง 2026-12-12 (รอบบ่าย):** + receipt ใหม่ (receipt_image_reference, saleng_id, saleng_name, user_id, submitted_at) ที่สร้าง**ในขั้นตอนเดียวกัน (atomic)** | [[../../01-requirements/feature-list#Saleng|กดปิดงาน (mark as completed)]] — confirmed → completed เท่านั้น; เป็นเงื่อนไขก่อนส่งใบเสร็จได้ — **ปรับปรุง 2026-12-12:** ฝั่งการใช้งานแสดงปุ่มปิดงานหลัง `acknowledge` เท่านั้น (ไม่บังคับที่ชั้นข้อมูล); ปิดงานได้แม้มี site_issue_reason หรือไม่เคย `mark_on_the_way` — **ปรับปรุง 2026-12-12 (รอบบ่าย):** spec 002 Business rule 14 — ~~เป็นเงื่อนไขก่อนส่งใบเสร็จ~~ ปิดงานและส่งรูปใบเสร็จเป็นการกระทำเดียว: ไม่มีรูป = ปฏิเสธ, สร้างใบเสร็จโดยไม่ปิดงานพร้อมกันไม่ได้ (บังคับที่ชั้นข้อมูลทั้งสองทาง); ไม่กรอกรายการ/น้ำหนัก/ราคา และ**ไม่คำนวณค่าเรียกเก็บ**; ใบเสร็จแก้/ลบไม่ได้หลังส่ง; หลังปิดงานแชททั้งสองห้องของคำขอนี้ปิด |
| record_sales (admin) — **ใหม่ 2026-12-12 (รอบบ่าย)** | custom action (สร้างหรือแก้ทับ) | Admin | request_id (ต้อง status = completed), items [{ประเภทขยะ, weight_kg, line_amount}] (≥ 1 รายการ), platform_fee_amount (ไม่บังคับกรอก — ค่าตั้งต้นจากขั้นน้ำหนักรวมตาม `Pickup Fee Setting.read` แก้ได้) | pickup_request.sales_record = {items, total_weight_kg, total_amount, platform_fee_amount, user_received_amount, recorded_by, recorded_by_name, recorded_at} | spec 002 Business rule 15 / user story 20 — **ไม่บังคับ** (งานเสร็จสิ้นที่ไม่มีบันทึกถือว่าปกติ); ระบบรวม total_weight_kg / total_amount จากรายการ และคำนวณ user_received_amount = total_amount − platform_fee_amount; **ปฏิเสธ**ถ้า platform_fee_amount ติดลบหรือเกิน total_amount; **แก้ไขภายหลังได้** (เรียกซ้ำ = เขียนทับทั้งกลุ่ม + อัปเดตผู้บันทึก/เวลา); ยอดที่บันทึกแล้วไม่เปลี่ยนเมื่อ Admin แก้ Pickup Fee Setting ภายหลัง; **ลูกค้าและสาเล้งไม่เห็น** sales_record ใน operation อ่านใดๆ ของตน (เห็นเฉพาะรูปใบเสร็จ) |
| list_my_history (saleng) — **ใหม่ 2026-12-12 (รอบบ่าย)** | list | Saleng (ที่ใช้งานได้) | (ของตัวเอง) | รายการ pickup_request ที่ assigned_saleng_id = ผู้เรียก และ status = **completed** หรือ **cancelled** (Admin ยกเลิกขณะผู้เรียกได้รับมอบหมายอยู่ เช่น ตามที่แจ้งปัญหาหน้างาน) — รายการย่อ: รหัสคำขอ, requested_date/time_slot, status; รายละเอียดเมื่อแตะ: contact_name, ที่อยู่, ประเภทขยะ, cancel_reason (ถ้ามี), receipt (รูปใบเสร็จ ถ้ามี) — **ไม่รวม contact_phone** | spec 002 Business rule 17 / user story 22 — **อ่านอย่างเดียว** (ไม่มี operation ดำเนินการหรือแชทบนงานเหล่านี้); งานที่ผู้เรียกปฏิเสธ/ยกเลิกเอง หรือถูก Admin เปลี่ยนตัวออก **ไม่อยู่ในรายการ** (เพราะ assigned_saleng_id ไม่ใช่ผู้เรียกแล้ว); สลับกับ `list_my_jobs` ผ่านเมนู "งานของฉัน / ประวัติการรับงาน" (list_my_jobs จึงไม่ต้องแสดงกลุ่ม "เสร็จสิ้น") |
| list_photos (saleng) — **บันทึกเพิ่ม 2026-12-12 (รอบบ่าย)** | list | Saleng (ที่ได้รับมอบหมาย) | request_id ที่ assigned_saleng_id = ผู้เรียก | รายการ request_photo ของคำขอนั้น | spec 002 Scope ฌ / user story 23 — แสดงรูปขยะที่ลูกค้าแนบบนการ์ดงาน เพื่อประเมินปริมาณ/เตรียมรถ; สาเล้งที่ถูกเปลี่ยนตัวออก/ยุติการจับคู่แล้วอ่านไม่ได้อีก |
| acknowledge (saleng) — **ใหม่ 2026-12-12** | custom action | Saleng (เจ้าของงาน) | request_id (ต้อง status = confirmed และ assigned_saleng_id = ผู้เรียก) | pickup_request ที่ saleng_acknowledged_at = เวลาปัจจุบัน (status คงเดิม) | spec 002 (รับทราบงาน) — ต้องทำก่อน `mark_on_the_way` / `report_site_issue` / `complete` (บังคับฝั่งการใช้งาน); ก่อนรับทราบสาเล้งใช้ `Request Match.cancel_by_saleng` แบบ "ปฏิเสธ" ได้; Admin เห็นเวลาที่รับทราบ (ว่าง = "ซาเล้งยังไม่รับทราบ") |
| mark_on_the_way (saleng) — **ใหม่ 2026-12-12** | custom action | Saleng (เจ้าของงาน) | request_id (status = confirmed, assigned_saleng_id = ผู้เรียก, รับทราบแล้ว) | pickup_request ที่ on_the_way_at = เวลาปัจจุบัน (status คงเดิม) | spec 002 (กำลังไปรับ) — เรียกครั้งเดียว ไม่บังคับ; ลูกค้าเห็นขั้น "กำลังไปรับ" + ป้าย "ซาเล้งกำลังไป" (นับเป็นอัปเดตใหม่ฝั่งลูกค้า); Admin เห็นเวลา |
| report_site_issue (saleng) — **ใหม่ 2026-12-12** | custom action | Saleng (เจ้าของงาน) | request_id (status = confirmed, assigned_saleng_id = ผู้เรียก, รับทราบแล้ว), site_issue_reason (**บังคับ** — ลูกค้าไม่อยู่ / ติดต่อลูกค้าไม่ได้ / ไม่มีขยะให้รับ / ขยะไม่ตรงกับที่แจ้งไว้ / ข้อความอิสระ) | pickup_request ที่ site_issue_reason, site_issue_at (status คงเดิม) + saleng_chat_message อัตโนมัติ 1 แถว (sender_role = saleng, auto_message = site_issue, "⚠️ แจ้งปัญหาหน้างาน: {เหตุผล}") | spec 002 (แจ้งปัญหาหน้างาน) — บันทึกและส่งข้อความในครั้งเดียว (atomic); Admin ตัดสินต่อด้วย `update_schedule (admin)` หรือ `cancel (admin, ตามที่สาเล้งแจ้ง)`; สาเล้งยังเรียก `complete` ได้ |

หมายเหตุ (2026-12-12 รอบบ่าย): `read` (user) / `read (saleng)` / `list_my_history (saleng)` **ไม่ส่ง** `sales_record` และ `saleng_return_*` ให้ลูกค้า/สาเล้ง — `read (admin)` / `list_all` ส่งทั้ง `sales_record` (ถ้ามี) และข้อมูลซาเล้งตีกลับ (`saleng_return_kind` / `saleng_return_reason` / `saleng_return_by` + ชื่อ / `saleng_return_at`) ใช้แสดงป้าย "🔙 ซาเล้งตีกลับ" + กล่องเหตุผล (spec 002 Business rule 16 / user story 21); `read` (user) แสดงรูปใบเสร็จ (หรือตารางของใบเสร็จเก่า) ผ่าน `Receipt.read (user)`

หมายเหตุ (2026-12-12): สิทธิ์ของสาเล้งบนคำขอ confirmed ผ่าน `acknowledge` / `mark_on_the_way` / `report_site_issue` จำกัดที่ชั้นข้อมูลให้แก้ได้เฉพาะ 4 field ความคืบหน้า (saleng_acknowledged_at, on_the_way_at, site_issue_reason, site_issue_at) โดย status คงเดิม — ลำดับ "รับทราบก่อน" ตรวจฝั่งการใช้งานเท่านั้น

หมายเหตุ: operation `cancel (saleng)` ในฉบับก่อนหน้า **ย้ายไปเป็น `Request Match.cancel_by_saleng`** เพราะตาม spec 002 การยกเลิกของสาเล้งเป็นการยุติการจับคู่ (งานกลับเป็น pending_admin_review หรือ open_for_saleng เมื่อเปิด self-pick — ปรับปรุง 2026-12-10) ไม่ใช่การยกเลิกคำขอ

### Request Match (อ้างอิงตาราง [[database-schema#request_match|request_match]])

กลไกจับคู่งาน (self-pick / admin-assign) รับผิดชอบโดย Matching/Assignment component แยกจาก resource Pickup Request โดยตรง เพื่อรองรับ 2 ช่องทางจับคู่ การตอบรับของสาเล้ง การ confirm ขั้นสุดท้ายของ Admin และการยุติการจับคู่ ตาม spec หลัก + spec 002 ข้อ 2–5

**Effect ร่วมของทุก operation ในตารางนี้ต่อ Pickup Request:**
- **การเริ่มจับคู่** (assign, self_pick) — สร้าง request_match ใหม่ และตั้งกลุ่ม field การจับคู่ของ pickup_request พร้อมกัน: status = pending_match_confirm, assigned_saleng_id / assigned_saleng_name / assigned_saleng_phone / assigned_saleng_plate, match_channel, saleng_accepted, assigned_at, active_match_id, accepted_at — ปรับปรุง 2026-12-10: ทั้งสองช่องทางตั้ง saleng_accepted = true และ accepted_at ทันที — **ปรับปรุง 2026-12-11:** ~~status = pending_match_confirm~~ สำหรับ assign: status = **confirmed** ทันที และตั้ง match_confirmed_at = assigned_at = accepted_at (self_pick ยังเป็น pending_match_confirm)
- **การเปลี่ยนตัวสาเล้ง** (reassign — ใหม่ 2026-12-11) — ไม่ใช่การยุติ: ไม่ล้างกลุ่ม field การจับคู่ แต่**เขียนทับ**ด้วยค่าของสาเล้งคนใหม่ (assigned_saleng_*, match_channel = admin_assign, saleng_accepted = true, assigned_at = accepted_at = match_confirmed_at = เวลาปัจจุบัน, active_match_id = แถวใหม่) และ pickup_request.status คงเป็น confirmed
- **การยุติการจับคู่** (release, cancel_by_saleng, decline_assignment) — ตั้ง ended_by / end_reason / ended_at / cancelled_after_confirm ของ request_match (เหมือนเดิม) และล้างกลุ่ม field การจับคู่ทั้งหมด (รวม match_confirmed_at) เป็น null แล้วคืน pickup_request เป็น — **ปรับปรุง 2026-12-10:** status = pending_admin_review (opened_at = null) ให้ Admin มอบหมายสาเล้งคนใหม่ ขณะปิด self-pick; หรือ status = open_for_saleng พร้อมตั้ง opened_at ใหม่ (กลับเข้ารายการงานเปิดของสาเล้งในตำบลนั้น) เมื่อเปิด self-pick — กติกาสิทธิ์ยอมให้ทั้ง Admin และสาเล้งเจ้าของงานคืนงานได้ทั้งสองปลายทาง
- **เหตุผล (end_reason) บังคับทุกการยุติ** (spec 002 ข้อ 5 "การยกเลิกทุกกรณีต้องระบุเหตุผล") — ยกเว้น reassign ที่เหตุผลไม่บังคับ (2026-12-11)
- **ข้อมูลซาเล้งตีกลับ (ใหม่ 2026-12-12 รอบบ่าย — spec 002 Business rule 16)** — `cancel_by_saleng` และ `decline_assignment` (งานเก่า) เขียน saleng_return_kind (`decline` = ปฏิเสธ / `cancel` = ยกเลิก) / saleng_return_reason (= end_reason) / saleng_return_by (ชื่อสาเล้ง) / saleng_return_at บนคำขอในขั้นตอนเดียวกับการยุติ; `assign` และ `release` ล้างทั้ง 4 field เป็นค่าว่าง (`reassign` ใช้ชุดค่าเดียวกับ assign จึงล้างด้วย — ไม่มีผลจริงเพราะว่างอยู่แล้ว); `reassign` / `release` / `cancel (admin, ตามที่สาเล้งแจ้ง)` **ไม่ใช่การตีกลับ** (ไม่เขียน)

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| self_pick — **พักไว้ 2026-12-10** | custom action | Saleng (ที่ใช้งานได้) | request_id | request_match ใหม่ (match_channel = self_pick, match_status = pending_admin_confirm_user, accepted_at = เวลาปัจจุบัน); pickup_request.saleng_accepted = true | **เรียกได้เฉพาะเมื่อเปิด self-pick** (ปิดอยู่ด้วยการตั้งค่าระบบ — operation และกติกาสิทธิ์คงไว้รองรับอนาคต) — [[../../01-requirements/feature-list#Saleng|กดรับงาน (self-pick) คำขอที่เปิดอยู่]] — **กันชนแบบ atomic (first-come-first-served)**: สำเร็จเฉพาะเมื่อ pickup_request ยัง status = open_for_saleng และยังไม่มี assigned_saleng_id (คำขอ 1 รายการผูกได้ 1 สาเล้ง) ถ้ามีผู้รับก่อนแล้วตอบกลับว่างานถูกรับไปแล้ว; sub_district ต้องอยู่ใน service_sub_districts ของผู้เรียก; **ปฏิเสธถ้าเกินโควตา** (3 งาน/รอบ หรือ 6 งานค้างรวม); ยังไม่ final จนกว่า Admin confirm |
| list_assign_candidates | list | Admin | request_id | รายชื่อสาเล้งที่ใช้งานได้ทั้งหมด แบ่ง 2 กลุ่ม (ปรับปรุง 2026-12-10): (1) ตำบลที่ลงทะเบียนตรงกับ sub_district ของงาน — แสดงก่อนและเป็นตัวเลือกเริ่มต้น (2) "นอกตำบล" — สำรองเมื่อสาเล้งในตำบลไม่ว่าง; ภายในกลุ่มเรียงตามจำนวนงานในรอบเดียวกันน้อยไปมาก แล้วงานค้างรวมน้อยไปมาก พร้อมโควตาในรอบนั้น (เช่น 2/3) และงานค้างรวม (เช่น 4/6) | spec 002 ข้อ 3 — ค่าโควตาเป็น derived จาก pickup_request; ไม่จำกัดเฉพาะตำบลตรง; ถ้าไม่มีสาเล้งในตำบลนั้นเลยแสดงคำเตือนและเฉพาะกลุ่มนอกตำบล |
| assign | custom action | Admin | request_id, saleng_id, ยืนยัน override (เมื่อเกินโควตา) | **(ปรับปรุง 2026-12-11)** request_match ใหม่ (match_channel = admin_assign, match_status = **confirmed**, created_by = Admin ผู้เรียก, confirmed_at / confirmed_by = เวลาปัจจุบัน / Admin ผู้เรียก); pickup_request.status = **confirmed**, saleng_accepted = true, assigned_at = accepted_at = match_confirmed_at = เวลาปัจจุบัน, active_match_id (+ admin_reviewed_at/by ถ้าเรียกจาก pending_admin_review) — ~~เดิม (2026-12-10): match_status = pending_admin_confirm_user, status = pending_match_confirm แล้วต้องเรียก confirm ต่อ~~ | **ปรับปรุง 2026-12-11:** Admin มอบหมาย = ยืนยันรายการทันที (ตกลงกับสาเล้งนอกระบบแล้ว) — ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนสาเล้ง และสาเล้งเห็นที่อยู่/เบอร์ลูกค้าทันที ไม่ต้องเรียก `confirm`; ถ้าต้องการเปลี่ยนคนหลังจากนี้ใช้ `reassign`. **ปรับปรุง 2026-12-10:** เรียกได้เมื่อ pickup_request.status = **pending_admin_review** (ช่องทางหลัก — ทันทีหลังลูกค้าส่งคำขอ) หรือ open_for_saleng (เมื่อเปิด self-pick) — **ถือว่าสาเล้งรับงานแล้วทันที** ไม่ต้องรอตอบรับ, Admin เรียก `confirm` ต่อได้เลย; ~~เดิมสร้างเป็น pending_saleng_accept + saleng_accepted = false~~ — [[../../01-requirements/feature-list#Admin|เลือก assign สาเล้งให้คำขอโดยตรง (admin-assign)]] — กันชนแบบ atomic (ยังไม่มี assigned_saleng_id); ถ้าสาเล้งเกินโควตาแสดงคำเตือนแต่ Admin **override ได้**; งานนับในโควตาของสาเล้งที่ถูกมอบหมายทันที; accepted_at นี้คือ "เวลาที่กดรับ" ในสูตรกำหนดเวลายกเลิก — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ล้างข้อมูลซาเล้งตีกลับ (saleng_return_*) ของคำขอในขั้นตอนเดียวกัน (ป้าย "🔙 ซาเล้งตีกลับ" หายเมื่อมอบหมายใหม่) |
| accept_assignment — **เฉพาะงานเก่า** | custom action | Saleng (ที่ถูกมอบหมาย) | request_id / request_match_id | match_status = pending_admin_confirm_user, accepted_at; pickup_request.saleng_accepted = true, accepted_at | **ปรับปรุง 2026-12-10:** คงไว้สำหรับงานที่ถูกมอบหมายก่อนการเปลี่ยน flow ซึ่งยังมี saleng_accepted = false (match_status = pending_saleng_accept) เท่านั้น — การมอบหมายใหม่ไม่ต้องตอบรับ; เดิม: spec 002 ข้อ 2 — สาเล้งกด "ตอบรับ" งานที่ Admin มอบหมาย **แทนขั้น `confirm_with_saleng` เดิม**; accepted_at นี้คือ "เวลาที่กดรับ" ในสูตรกำหนดเวลายกเลิก |
| decline_assignment — **เฉพาะงานเก่า** | custom action | Saleng (ที่ถูกมอบหมาย) | request_id / request_match_id, end_reason (**บังคับ**) | match_status = rejected, ended_by = saleng, cancelled_after_confirm = false | สาเล้งกด "ปฏิเสธ" งานที่ Admin มอบหมาย (ได้เฉพาะ match_status = pending_saleng_accept — งานเก่าที่ saleng_accepted = false) — งานกลับเป็น pending_admin_review / open_for_saleng ตามการตั้งค่า self-pick (Effect การยุติข้างต้น); งานที่มอบหมายใหม่ ถ้าสาเล้งรับไม่ได้ใช้ `cancel_by_saleng` แทน — **ปรับปรุง 2026-12-12 (รอบบ่าย):** เขียนข้อมูลซาเล้งตีกลับ (saleng_return_kind = `decline`) บนคำขอด้วย |
| confirm — **เฉพาะงานค้าง pending_match_confirm (2026-12-11)** | custom action | Admin | request_id / request_match_id | match_status = confirmed, confirmed_at / confirmed_by; pickup_request.status = confirmed, match_confirmed_at (+ saleng_accepted = true, accepted_at = เวลาปัจจุบัน ถ้าเดิม saleng_accepted = false) | **ปรับปรุง 2026-12-11:** เรียกได้เฉพาะเมื่อ pickup_request.status = pending_match_confirm (งาน self-pick เมื่อเปิดใช้ หรืองานเก่าที่มอบหมายก่อน 2026-12-11) — งานที่ assign ใหม่เป็น confirmed แล้วไม่ต้องเรียก; **เรียกได้แม้ saleng_accepted = false** (ถือว่า Admin ตกลงกับสาเล้งแล้ว) ~~ได้เฉพาะเมื่อสาเล้งยอมรับแล้ว (saleng_accepted = true / match_status = pending_admin_confirm_user) — ตั้งแต่ 2026-12-10 งานที่ Admin assign เข้าเงื่อนไขนี้ทันทีหลังมอบหมาย~~ — [[../../01-requirements/feature-list#Admin|Confirm การจับคู่งานกับ user เป็นขั้นตอนสุดท้ายเสมอ]] (ปุ่ม "Confirm รายการนี้"); หลัง confirm ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนสาเล้ง และสาเล้งเห็นที่อยู่/เบอร์ลูกค้า (แทน `confirm_with_user` เดิม) |
| cancel_by_saleng | custom action | Saleng (เจ้าของงาน) | request_id / request_match_id, end_reason (**บังคับ**) | match_status = cancelled, ended_by = saleng, cancelled_after_confirm = (true ถ้ายกเลิกหลัง confirm) | [[../../01-requirements/feature-list#Saleng|ยกเลิกงานที่รับไว้ได้ก่อนงานเสร็จสิ้น]] + spec 002 ข้อ 5 — ก่อน Admin confirm ยกเลิกได้อิสระ; หลัง confirm ยกเลิกเองได้**ไม่เกินกำหนดเวลา** = เวลาเริ่มรอบนัด − min(6 ชม., (เวลาเริ่มรอบนัด − accepted_at) / 2) — **เลยกำหนดแล้วปฏิเสธ** และต้องขอยกเลิกผ่าน Admin ทาง Saleng Chat Message แทน; งานกลับเป็น pending_admin_review ให้ Admin มอบหมายใหม่ (หรือ open_for_saleng เมื่อเปิด self-pick — ปรับปรุง 2026-12-10) และลูกค้าเห็นว่ากำลังหาสาเล้งใหม่; สำหรับงานที่ Admin assign "เวลาที่กดรับ" (accepted_at) คือเวลาที่ Admin มอบหมาย (หรือเวลาที่ Admin เปลี่ยนตัวมาให้) — **ปรับปรุง 2026-12-11:** งานที่ Admin มอบหมายเป็น confirmed ทันที การยกเลิกของสาเล้งจึงเป็น**การยกเลิกหลังยืนยันเสมอ** (ต้องอยู่ในกำหนดเวลา และ cancelled_after_confirm = true); "ก่อน confirm ยกเลิกได้อิสระ" เหลือเฉพาะงาน self-pick/งานเก่าที่ค้าง pending_match_confirm — **ปรับปรุง 2026-12-12:** กำหนดเวลา ~~min(6 ชม., …)~~ เปลี่ยนเป็น **เวลาเริ่มรอบนัด − 12 ชม.** (ไม่ใช้ accepted_at) ทั้งสองรูปแบบ: **ปฏิเสธ** (คำขอ confirmed ที่ยังไม่ `acknowledge`, end_reason เช่น ไม่ว่างช่วงเวลานั้น / อยู่ไกลเกินไป / รถไม่พร้อม) → match_status = **rejected**; **ยกเลิก** (หลัง `acknowledge`) → match_status = cancelled — ทั้งคู่ ended_by = saleng, cancelled_after_confirm = true; ล้าง field ความคืบหน้าทั้ง 4; เลยกำหนดฝั่งการใช้งานพาไป Saleng Chat Message พร้อมข้อความร่างแทน — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ในขั้นตอนเดียวกันเขียนข้อมูลซาเล้งตีกลับบนคำขอ (saleng_return_kind = `decline`/`cancel`, saleng_return_reason, saleng_return_by, saleng_return_at) ให้ Admin เห็นป้าย "🔙 ซาเล้งตีกลับ"; งานนี้หายจาก list_my_jobs และไม่เข้า list_my_history ของผู้เรียก |
| release | custom action | Admin | request_id / request_match_id, end_reason (**บังคับ**) | match_status = rejected (ถ้ายังไม่ confirm) หรือ cancelled ~~+ cancelled_after_confirm = true~~ (ถ้า confirm แล้ว), ended_by = admin, end_reason, ended_at, **cancelled_after_confirm = false ทุกกรณี** (ปรับปรุง 2026-12-11 — user ตัดสิน: ไม่นับ การยุติโดย Admin ไม่นับเป็นสถิติยกเลิกหลังยืนยันของสาเล้ง) | Admin ยุติการจับคู่ได้ทุกช่วง (pending_saleng_accept / pending_admin_confirm_user / confirmed) — ใช้ทั้งกรณีไม่เห็นด้วยกับการจับคู่ และกรณีสาเล้งขอยกเลิกผ่านแชทหลังเลยกำหนดเวลา; งานกลับเป็น pending_admin_review ให้เลือกสาเล้งคนใหม่ (หรือ open_for_saleng เมื่อเปิด self-pick — ปรับปรุง 2026-12-10) (แทน `reject` เดิม) — **ปรับปรุง 2026-12-12:** ล้าง field ความคืบหน้าทั้ง 4 ของคำขอด้วย — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ล้างข้อมูลซาเล้งตีกลับ (saleng_return_*) ด้วย และไม่เขียนข้อมูลตีกลับ (การยุติโดย Admin ไม่ใช่การตีกลับ) |
| reassign (เปลี่ยนซาเล้ง) — **ใหม่ 2026-12-11** | custom action | Admin | request_id, saleng_id คนใหม่ (ต้องไม่ใช่คนปัจจุบัน และเป็นสาเล้งที่ใช้งานได้), end_reason (**ไม่บังคับ** — ค่าเริ่มต้น "Admin เปลี่ยนซาเล้ง"), ยืนยัน override (เมื่อคนใหม่เกินโควตา) | request_match เดิม: match_status = **reassigned**, ended_by = admin, end_reason, reassigned_at, replaced_by_match_id = แถวใหม่; request_match ใหม่: match_channel = admin_assign, match_status = confirmed, created_by / confirmed_by = Admin ผู้เรียก, confirmed_at; pickup_request: status คง **confirmed**, กลุ่ม field การจับคู่เป็นของสาเล้งคนใหม่ (ดู Effect ร่วมข้างต้น) | เรียกได้เมื่อ pickup_request.status = confirmed หรือ pending_match_confirm — ได้ตลอดจนกว่างานจะ completed; **ตรวจแบบ atomic** ว่าสถานะยังอยู่ในสองค่านี้และ assigned_saleng_id ยังเป็นสาเล้งคนเดิมที่ Admin เห็นอยู่ ถ้าเปลี่ยนไปแล้วตอบกลับว่าคำขอเปลี่ยนสถานะ/ซาเล้งไปแล้ว; ทุกการเปลี่ยนเกิดพร้อมกันในครั้งเดียว (แถว active ยังคงไม่เกิน 1 แถว); **ไม่นับเป็นการปฏิเสธ/ยกเลิกของสาเล้งคนเดิม** (ไม่ตั้ง cancelled_after_confirm, ไม่เข้า list_cancel_stats) และ**ไม่ใช่การยุติ** (คำขอไม่กลับไป pending_admin_review); ลำดับรายชื่อ/คำเตือนโควตาเหมือน list_assign_candidates (ไม่รวมคนปัจจุบัน); งานย้ายไปนับในโควตาของคนใหม่ทันที และลูกค้าเห็นข้อมูลสาเล้งคนใหม่ — **ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** ในการเปลี่ยนครั้งเดียวกันนี้สร้าง chat_message อัตโนมัติ 1 แถวถึงลูกค้า (sender_role = admin, sender_id = Admin ผู้เรียก, auto_message = saleng_changed, message_text = แจ้งเปลี่ยนสาเล้ง + ชื่อ + เบอร์ติดต่อ + ทะเบียนรถถ้ามี + ข้อความขออภัย/เชิญตอบกลับในแชท) — reassign ล้มเหลว = ไม่มีข้อความ; ไม่ส่งข้อความอัตโนมัติถึงสาเล้ง — **ปรับปรุง 2026-12-12:** ล้าง field ความคืบหน้าทั้ง 4 ของคำขอ (ความคืบหน้าของสาเล้งคนเดิมไม่ติดไปคนใหม่ — คนใหม่เริ่มที่ "ยังไม่รับทราบ") |
| read | read | User, Saleng, Admin | request_id | request_match ล่าสุด/active ของคำขอนั้น (User เห็นเฉพาะข้อมูลที่สะท้อนใน pickup_request; Saleng เห็นเฉพาะแถวที่ saleng_id เป็นตัวเอง) | ใช้ประกอบกับ Pickup Request.read เพื่อดูรายละเอียดขั้นตอนการจับคู่ |
| list_cancel_stats | list | Admin | saleng_id (ไม่บังคับ) | จำนวน request_match ที่ cancelled_after_confirm = true ต่อสาเล้ง | spec 002 user story 11 — ใช้ประกอบการระงับบัญชี (ค่า derived) — แถว reassigned ไม่ถูกนับ (2026-12-11) และแถวที่ Admin `release` (ended_by = admin) ไม่ถูกนับ (2026-12-11 — user ตัดสิน: ไม่นับ) — นับเฉพาะ `cancel_by_saleng` หลัง confirm |

หมายเหตุ: operation `confirm_with_saleng`, `confirm_with_user`, `reject` ในฉบับก่อนหน้า ถูกแทนที่ด้วย `accept_assignment`, `confirm`, `release` ตามลำดับ ตามการเปลี่ยน flow ใน spec 002 (ดูความหมาย match_status ใน [[database-schema#request_match|database-schema]])

หมายเหตุ (ปรับปรุง 2026-12-11): flow ที่ใช้งานจริงคือ `list_assign_candidates` → `assign` (จาก pending_admin_review → confirmed ทันที) → (Saleng) `Pickup Request.complete`; ระหว่างนั้น Admin `reassign` ได้จนกว่างานเสร็จ; ถ้าการจับคู่ไม่สำเร็จใช้ `release` (Admin) หรือ `cancel_by_saleng` (สาเล้ง — ภายในกำหนดเวลา) แล้วกลับไปเริ่มที่ `assign` ใหม่; `confirm` ใช้เฉพาะงานค้าง pending_match_confirm

~~หมายเหตุ (ปรับปรุง 2026-12-10): flow ที่ใช้งานจริงคือ~~ (ถูกแทนที่ 2026-12-11 — ไม่มีขั้น `confirm` หลัง `assign` แล้ว) `list_assign_candidates` → `assign` (จาก pending_admin_review) → `confirm` → (Saleng) `Pickup Request.complete`; ถ้าการจับคู่ไม่สำเร็จใช้ `release` (Admin) หรือ `cancel_by_saleng` (สาเล้ง) แล้วกลับไปเริ่มที่ `assign` ใหม่ — `self_pick` และ `Pickup Request.confirm (admin, ขั้นแรก)`/`list_open (saleng)` พักไว้จนกว่าจะเปิดการตั้งค่า self-pick

### Receipt (อ้างอิงตาราง [[database-schema#receipt|receipt]], [[database-schema#receipt_item|receipt_item]])

ใบเสร็จที่สาเล้งส่งเข้าระบบหลังปิดงาน

> **ปรับปรุง 2026-12-12 (รอบบ่าย — spec 002 Business rule 14):** ใบเสร็จใหม่เป็น**รูปใบเสร็จที่เขียนด้วยมือ 1 รูป** สร้างพร้อมการปิดงานผ่าน `Pickup Request.complete` เท่านั้น — **ไม่มี operation แก้ไข/ลบ**; ข้อมูลรายการ/ยอดเงินของใบเสร็จเก่า (receipt_item) เป็น legacy อ่านอย่างเดียว; ตัวเลขยอดขายของงานใหม่อยู่ที่ `Pickup Request.record_sales` (ภายใน Admin)

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| ~~create~~ — **แทนที่ 2026-12-12 (รอบบ่าย)** | ~~create~~ | ~~Saleng~~ | ~~request_id (ต้อง status = completed), รายการ [{waste_type_id, weight_kg, line_amount}] (1 หรือมากกว่า)~~ | ~~receipt ใหม่ พร้อม receipt_item ทุกรายการ, total_amount/platform_fee_amount/user_received_amount ที่คำนวณแล้ว~~ | ~~[[../../01-requirements/feature-list#Saleng|ส่งใบเสร็จเข้าระบบ]] — คำนวณค่าธรรมเนียมเรียกใช้งาน 20 บาทจาก total_amount ทันที และสร้าง saleng_fee_ledger_entry คู่กัน (ดู resource Saleng Fee Settlement)~~ — ใบเสร็จใหม่สร้างผ่าน `Pickup Request.complete` (รูปใบเสร็จ 1 รูป, atomic กับการปิดงาน) เท่านั้น ไม่มี operation สร้างใบเสร็จแยก; ไม่คำนวณค่าธรรมเนียมและไม่สร้าง saleng_fee_ledger_entry |
| read (user) | read | User | request_id (ของตัวเอง) | receipt พร้อมรายการทั้งหมด — **ปรับปรุง 2026-12-12:** ใบเสร็จใหม่ = รูปใบเสร็จ (receipt_image_reference) + saleng_name + submitted_at; ใบเสร็จเก่า = รายการ (receipt_item) + ยอดรวม/ค่าเรียกเก็บ/ยอดที่ได้รับ แสดงเป็นตารางตามเดิม | [[../../01-requirements/feature-list#User|ดูใบเสร็จที่สาเล้งส่งเข้าระบบหลังงานเสร็จสิ้น]] — ลูกค้าไม่เห็น sales_record ที่ Admin บันทึก |
| read (saleng) — **ใหม่ 2026-12-12 (รอบบ่าย)** | read | Saleng | request_id ที่ผู้เรียกเป็น saleng_id ของใบเสร็จ | receipt (รูปใบเสร็จ / ตารางของใบเสร็จเก่า) | spec 002 Business rule 14 — สาเล้งเห็นใบเสร็จของงานตนบนงานและในประวัติการรับงาน (`Pickup Request.list_my_history`) |
| read (admin) | read | Admin | request_id | receipt พร้อมรายการทั้งหมด (ใบเสร็จใหม่ = รูป) | [[../../01-requirements/feature-list#Admin|ดูใบเสร็จที่สาเล้งส่งเข้าระบบ (บันทึกประวัติธุรกรรม)]] — ใช้ประกอบ `Pickup Request.record_sales` |
| list (admin) | list | Admin | filter ตามช่วงวันที่/สาเล้ง (ไม่บังคับ) | รายการ receipt ทั้งหมด | บันทึกเป็นประวัติธุรกรรมส่วนกลาง (ไม่มี analytics/reporting ใน MVP ตาม feature-list) |

### Saleng Fee Settlement (อ้างอิงตาราง [[database-schema#saleng_fee_ledger_entry|saleng_fee_ledger_entry]], [[database-schema#saleng_wallet_balance|saleng_wallet_balance]])

ยอดค่าธรรมเนียมเรียกใช้งานที่สาเล้งค้างชำระ/ชำระแล้วกับ platform ตามโมเดลธุรกิจของสเปก (บันทึกยอดเท่านั้น ยังไม่มี payment gateway ตัดเงินจริงใน MVP)

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| list_own | list | Saleng | saleng_id (ของตัวเอง), filter ตาม settlement_status (ไม่บังคับ) | รายการ saleng_fee_ledger_entry | ให้สาเล้งเห็นยอดค้าง settle ตามที่ business rule ระบุว่าระบบต้อง "แจ้งยอดค่าธรรมเนียมค้าง settle" หลังส่งใบเสร็จ |
| settle | custom action | Saleng | ledger_entry_id, settlement_channel (prepaid_wallet / manual_transfer / cash_at_partner_shop) | saleng_fee_ledger_entry ที่ settlement_status = settled | สาเล้งแจ้งช่องทางที่ใช้ settle ค่าธรรมเนียม 1 ใน 3 ช่องทางตาม business model — ถ้าเลือก prepaid_wallet ระบบหักจาก saleng_wallet_balance อัตโนมัติ (ปฏิเสธถ้ายอดไม่พอ) |
| view_wallet_balance | read | Saleng | saleng_id (ของตัวเอง) | balance_amount ปัจจุบัน | ดูยอดเงินคงเหลือใน wallet |
| top_up_wallet | custom action | Saleng, Admin | saleng_id, จำนวนเงิน | saleng_wallet_balance ที่อัปเดตแล้ว | บันทึกยอดเติมเงินเข้า wallet เชิงบัญชีเท่านั้น (MVP ไม่มี payment gateway ตัดเงินจริง — การเติมเงินจริงเกิดขึ้นนอกระบบแล้วบันทึกยอดเข้ามา) — **สมมติฐาน**: สเปกไม่ได้ระบุตรงๆ ว่าใครเป็นผู้กด top-up (สาเล้งกดแจ้งเอง หรือ Admin เป็นผู้บันทึกแทนหลังตรวจสอบการโอนเงิน) |
| list_all (admin) | list | Admin | filter ตามสาเล้ง/settlement_status (ไม่บังคับ) | รายการ saleng_fee_ledger_entry ทั้งหมด | ภาพรวมยอดค้างชำระของสาเล้งทั้งระบบ สนับสนุนการติดตามรายได้ค่าบริการเรียกใช้งานตามโมเดลธุรกิจ |

### Chat Message (อ้างอิงตาราง [[database-schema#chat_message|chat_message]])

บทสนทนาระหว่าง User และ Admin เกี่ยวกับคำขอหนึ่งรายการ

> **ปรับปรุง 2026-12-12 (รอบบ่าย — spec 002 Business rule 18):** `send` ทุกฝ่าย**เรียกไม่ได้เมื่อคำขอ completed** (งานเสร็จสิ้นไม่มีแชท — ปัจจุบันบังคับฝั่งการใช้งาน ชั้นข้อมูลยังไม่ตรวจ); `list` ยังอ่านประวัติเดิมได้ แต่ข้อความที่ยังไม่อ่านของคำขอ completed ไม่นับในตัวนับแจ้งเตือนของลูกค้า
>
> **ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** นอกจาก `send` ยังมีข้อความที่ระบบสร้างเป็น side effect ของ `Request Match.reassign` (sender_role = admin, `auto_message = saleng_changed`) — แสดงในแชทเหมือนข้อความของ Admin และนับเป็นข้อความใหม่ของลูกค้าตามปกติ; ไม่มีแชทลูกค้า↔สาเล้ง (Admin เป็นคนกลาง)

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| send (user) | create | User | request_id (ของตัวเอง), message_text | chat_message ใหม่ (sender_role = user) | [[../../01-requirements/feature-list#User|แชทกับ Admin เกี่ยวกับคำขอ]] — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ปฏิเสธเมื่อคำขอ completed |
| send (admin) | create | Admin | request_id, message_text | chat_message ใหม่ (sender_role = admin) | [[../../01-requirements/feature-list#Admin|แชทกับ user เกี่ยวกับคำขอ]] — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ปฏิเสธเมื่อคำขอ completed |
| list (user) | list | User | request_id (ของตัวเอง) | รายการ chat_message เรียงตามเวลา | ดูประวัติบทสนทนาของคำขอตัวเอง |
| list (admin) | list | Admin | request_id | รายการ chat_message เรียงตามเวลา | ดูประวัติบทสนทนาของคำขอที่กำลังดูแล |

### Saleng Chat Message (อ้างอิงตาราง [[database-schema#saleng_chat_message|saleng_chat_message]])

บทสนทนาระหว่าง Admin กับสาเล้งเกี่ยวกับงานหนึ่งรายการ ตาม spec 002 Scope ข้อ ค. — **แยกจาก Chat Message ของลูกค้า** (ลูกค้าเรียก operation ใดๆ ของ resource นี้ไม่ได้) ห้องแชท 1 ห้อง = คู่ (request_id, saleng_id) ใช้ตกลงรายละเอียดก่อน Admin confirm และใช้ "ขอยกเลิกผ่าน Admin" หลังเลยกำหนดเวลายกเลิกเอง

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| send (saleng) | create | Saleng (ที่ใช้งานได้) | request_id (งานที่ตนเป็น assigned_saleng_id), message_text | saleng_chat_message ใหม่ (saleng_id = ผู้เรียก, sender_role = saleng) | spec 002 user story 7, 9 — สาเล้งส่งได้เฉพาะห้องของตัวเอง — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ปฏิเสธเมื่อคำขอ completed (Business rule 18); ข้อความที่ยังไม่อ่านของงาน completed ไม่นับในตัวนับแจ้งเตือนของสาเล้ง |
| (อัตโนมัติ) site_issue — **ใหม่ 2026-12-12** | create (ผลข้างเคียง) | ระบบ (จาก `Pickup Request.report_site_issue`) | request_id, site_issue_reason | saleng_chat_message ใหม่ (sender_role = saleng, auto_message = site_issue, ข้อความ "⚠️ แจ้งปัญหาหน้างาน: {เหตุผล}") | สร้างพร้อมกับการบันทึกปัญหาหน้างานในครั้งเดียว; ข้อความ "ขอปฏิเสธ/ยกเลิกงานผ่าน Admin" หลังเลยกำหนด 12 ชม. เป็นข้อความร่างที่สาเล้งส่งเองผ่าน `send (saleng)` (ไม่ใช่ข้อความอัตโนมัติ) |
| send (admin) | create | Admin | request_id, saleng_id, message_text | saleng_chat_message ใหม่ (sender_role = admin) | Admin แชทกับสาเล้งที่ผูกกับงาน — ใช้ประกอบการตัดสินใจ confirm หรือ release — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ปฏิเสธเมื่อคำขอ completed |
| list (saleng) | list | Saleng | request_id (ห้องของตัวเอง) | รายการ saleng_chat_message ของคู่ (request_id, ผู้เรียก) เรียงตามเวลา | สาเล้งอ่านได้เฉพาะห้องที่ saleng_id เป็นตัวเอง |
| list (admin) | list | Admin | request_id, saleng_id | รายการ saleng_chat_message ของห้องนั้น เรียงตามเวลา | Admin อ่านได้ทุกห้อง |

### Membership Tier (เผื่อรองรับอนาคต — อ้างอิงตาราง [[database-schema#membership_tier|membership_tier]])

**หมายเหตุ: เผื่อรองรับโมเดลธุรกิจค่าสมาชิกรายเดือนในอนาคต ไม่ใช่ resource ที่พัฒนาเต็มรูปแบบใน MVP**

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| list | list | Admin | (ไม่มี) | รายการ membership_tier | สำหรับใช้อ้างอิงในอนาคตเมื่อเปิดฟีเจอร์ค่าสมาชิกจริง — MVP ไม่มี UI/flow ที่เรียก operation นี้ |

### Ad Banner (เผื่อรองรับอนาคต — อ้างอิงตาราง [[database-schema#ad_banner|ad_banner]])

**หมายเหตุ: เผื่อรองรับโมเดลธุรกิจค่าโฆษณาในแอปในอนาคต ไม่ใช่ resource ที่พัฒนาเต็มรูปแบบใน MVP**

| Operation | ประเภท | Actor | Input (เชิงแนวคิด) | Output (เชิงแนวคิด) | Business rule / Effect |
|---|---|---|---|---|---|
| list | list | Admin | (ไม่มี) | รายการ ad_banner | สำหรับใช้อ้างอิงในอนาคตเมื่อเปิดฟีเจอร์โฆษณาจริง — MVP ไม่มี UI/flow ที่เรียก operation นี้ |

## สมมติฐานและข้อจำกัด

เอกสารนี้เป็นการสร้างครั้งแรก คู่กับ [[database-schema|Database Schema (Conceptual)]] ไม่มี AskUserQuestion tool พร้อมใช้งานในสภาพแวดล้อมนี้ จึงร่างสมมติฐานพร้อมเหตุผลไว้เช่นเดียวกับเอกสารคู่กัน:

- ทุก resource สืบย้อนกลับไปหาตารางใน database-schema ได้ครบ ไม่มี field ใหม่ที่ API รับ/ส่งซึ่งไม่มีอยู่ในตาราง ยกเว้นจุดที่ระบุไว้ชัดเจนว่าเป็นสมมติฐาน (เช่น `create_waste_type`, `top_up_wallet`)
- **operation `unsuspend`** (ทั้ง User Account และ Saleng Account) เป็นการอนุมานแบบสมมาตรกับ `suspend` เพราะสเปกระบุว่าบัญชีถูกระงับ "จนกว่าจะได้รับการปลดระงับ" แต่ไม่ได้อธิบายเงื่อนไข/ขั้นตอนไว้ ยึดเป็นการย้อนสถานะกลับตรงๆ ไปก่อน
- **`Request Match.reject`** เป็นสมมติฐานเพื่อให้ครอบคลุม edge case "Admin ปฏิเสธจริงการจับคู่ที่ self-pick ไว้" ที่ journey doc ระบุว่ารอการออกแบบเพิ่มเติม — ออกแบบให้พฤติกรรมเหมือนการยกเลิกงาน (คำขอกลับไปเปิดให้รับใหม่) เป็นทางเลือกที่ simple ที่สุดในบรรดาทางเลือกที่เป็นไปได้
- **filter ของ operation ประเภท list ส่วนใหญ่ระบุไว้แบบ "ไม่บังคับ" ในเชิงแนวคิดเท่านั้น** (เช่น filter ตามสถานะ/วันที่/สาเล้ง) ไม่ลงรายละเอียด parameter จริง — ยกเว้น `list_open (saleng)` ที่ระบุ filter ตาม `sub_district` ชัดเจนเพราะสืบย้อนตรงจาก journey doc ("ดูรายการคำขอที่เปิดอยู่ในพื้นที่ที่สนใจ") และ field ที่มีอยู่แล้วในตาราง `pickup_request`
- **`top_up_wallet` ระบุ actor เป็นทั้ง Saleng และ Admin** เพราะสเปกไม่ได้ระบุตรงๆ ว่าใครเป็นผู้บันทึกยอดเติมเงิน (สาเล้งแจ้งเติมเงินเอง หรือ Admin เป็นผู้ตรวจสอบการโอนเงินแล้วบันทึกแทน) — ควรยืนยันกับผู้ใช้ก่อนพัฒนาจริง

### ส่วนที่เพิ่ม 2026-11-07 (ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]])

- **"สาเล้งที่ใช้งานได้"** (`approval_status = approved` และ `account_status = active`) เป็นเงื่อนไขก่อนเรียก operation ด้านงานทุกตัวของ Saleng (list_my_jobs, cancel_by_saleng, complete, Saleng Chat Message และ — เมื่อเปิดใช้/สำหรับงานเก่า — list_open, self_pick, accept/decline_assignment) — ระบบจริงมีกลไกเช็กสิทธิ์นี้แยกต่างหาก (ดูหมายเหตุใต้ [[database-schema#saleng_account|saleng_account]])
- **การเข้าสู่ระบบของสาเล้ง** ใช้เบอร์โทร + รหัสผ่าน (pattern เดียวกับ User) — ไม่มี request_otp/verify_otp ใน MVP แนวคิด OTP เดิมเก็บไว้เป็นทางเลือกอนาคตเท่านั้น
- **ความเป็นส่วนตัวสองทาง**: สาเล้งไม่เห็นที่อยู่/เบอร์ลูกค้าก่อน Admin confirm และลูกค้าไม่เห็นชื่อ/เบอร์/ทะเบียนสาเล้งก่อน Admin confirm (2026-12-11: สำหรับ admin-assign/reassign จุดนี้คือทันทีที่มอบหมาย/เปลี่ยนตัว; สาเล้งคนเดิมที่ถูกเปลี่ยนตัวออกไม่เห็นข้อมูลลูกค้าของงานนั้นอีก เพราะไม่ใช่ assigned_saleng_id แล้ว); เอกสารสมัครของสาเล้ง (โดยเฉพาะรูปบัตรประชาชน) อ่านได้เฉพาะเจ้าของกับ Admin
- **โควตาคิว** (3 งาน/รอบ = วัน + ช่วงเวลาเดียวกัน, 6 งานค้างรวม) และ **กำหนดเวลายกเลิก** (~~เวลาเริ่มรอบนัด 08:00/13:00 − min(6 ชม., ครึ่งหนึ่งของเวลาตั้งแต่ accepted_at ถึงเวลาเริ่มรอบ)~~ — แทนที่ 2026-12-12: เวลาเริ่มรอบนัด − 12 ชม.) เป็นค่าคำนวณจาก field ที่มีอยู่ ไม่มี field ใหม่ — ข้อจำกัดที่ทราบ: ปัจจุบันตรวจกติกาทั้งสองฝั่งการใช้งาน ยังไม่ได้บังคับที่ชั้นข้อมูล
- **งานที่ Admin มอบหมายแต่ยังไม่ตอบรับ** ถูกกันไว้จากสาเล้งคนอื่นและนับในโควตาแล้ว ยังไม่มี timeout — Admin ใช้ `release` ถ้าต้องการดึงงานคืน (ปรับปรุง 2026-12-10: เหลือเฉพาะงานเก่า เพราะการมอบหมายใหม่ถือว่าสาเล้งรับทันที)

### ส่วนที่ปรับปรุง 2026-12-10 (ตาม block "ปรับปรุง 2026-12-10" ของ [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]])

- **Admin-assign เป็นช่องทางจับคู่หลัก** — ไม่มี operation หรือ field ใหม่ เปลี่ยนเฉพาะเงื่อนไขของ `assign` (เรียกจาก pending_admin_review ได้) และผลลัพธ์ (saleng_accepted = true, ~~match_status = pending_admin_confirm_user ทันที~~ — ถูกแทนที่ 2026-12-11 ดูหัวข้อถัดไป)

### ส่วนที่ปรับปรุง 2026-12-11 (ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน)

- **assign = ยืนยันทันที** — ผลลัพธ์ของ `assign` เปลี่ยนเป็น match_status = confirmed และ pickup_request.status = confirmed (field เดิมทั้งหมด ไม่มี field ใหม่ฝั่งคำขอ)
- **operation ใหม่ `Request Match.reassign`** — ใช้ค่า match_status ใหม่ `reassigned` และ field ใหม่ของ request_match `reassigned_at`, `replaced_by_match_id` (ดู [[database-schema#request_match|database-schema]]) — แยกจาก `release` โดยตั้งใจ เพราะการเปลี่ยนตัวเป็นการตัดสินใจของ Admin ไม่ควรนับเป็นสถิติยกเลิกของสาเล้ง และไม่ควรทำให้ลูกค้าเห็นว่า "กำลังหาสาเล้งใหม่"
- **`confirm`** เหลือสำหรับงานค้าง pending_match_confirm และยอมให้เรียกแม้ saleng_accepted = false
- **`cancel_by_saleng`** ของงานที่ Admin มอบหมายเป็นการยกเลิกหลังยืนยันเสมอ (กำหนดเวลา + cancelled_after_confirm)
- **`release` ไม่นับเป็นสถิติของสาเล้ง** (user ตัดสิน 2026-12-11: ไม่นับ — 2026-12-12: `cancel (admin, ตามที่สาเล้งแจ้ง)` ก็ไม่นับ) — แม้คำขอเป็น confirmed แล้ว `release` ตั้ง match_status = cancelled, ended_by = admin, cancelled_after_confirm = false; `cancelled_after_confirm = true` เกิดจาก `cancel_by_saleng` (ended_by = saleng) หลัง confirm เท่านั้น
- **Self-pick พักไว้** ด้วยการตั้งค่าระบบเปิด/ปิด (ไม่ใช่ข้อมูลใน database-schema — ดูคำถามเปิดข้อ 14 ของ database-schema) — operation ที่ได้รับผลคือ `Pickup Request.confirm (admin, ขั้นแรก)`, `Pickup Request.list_open (saleng)`, `Request Match.self_pick` ซึ่งยังคงอยู่ในเอกสารพร้อมกติกาสิทธิ์ครบ เพื่อเปิดใช้อีกครั้งได้โดยไม่ต้องออกแบบใหม่
- **ปลายทางของการยุติการจับคู่** ขึ้นกับการตั้งค่า self-pick: ปิด → pending_admin_review, เปิด → open_for_saleng — กติกาสิทธิ์ยอมทั้งสองปลายทางทั้งฝั่ง Admin และสาเล้งเจ้าของงาน (เพิ่มสิทธิ์ให้สาเล้งคืนงานเป็น pending_admin_review ได้)
- **`accept_assignment` / `decline_assignment`** คงไว้รองรับงานเก่าที่ saleng_accepted = false จนกว่างานเหล่านั้นจะหมดไป
- **list filter**: `list_open (saleng)` ระบบกรองตาม `service_sub_districts` ของผู้เรียกเสมอ (ไม่ใช่ filter ที่ผู้เรียกเลือกเอง); `list_assign_candidates` ระบุลำดับการเรียงเจาะจงตาม spec 002 ข้อ 3
- ทุก field ที่ operation ใหม่รับ/ส่งสืบย้อนไปหา field ใน database-schema ได้ ยกเว้นค่า derived ที่ระบุไว้ชัดเจน (โควตา, กำหนดเวลายกเลิก, สถิติยกเลิกหลังยืนยัน, รายการงานที่ต้องให้ความสนใจ) และ "รหัสผ่าน" ตอนสมัคร/เข้าสู่ระบบ ซึ่งเป็นข้อมูลยืนยันตัวตนเชิงแนวคิด ไม่เก็บในตารางบัญชี

### ส่วนที่ปรับปรุง 2026-12-12 รอบบ่าย (ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14–18 และ [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user stories 27–29)

- **ปิดงาน + ใบเสร็จเป็น operation เดียว** (`Pickup Request.complete`) แทนการแยก `Receipt.create` — เพื่อให้ "ไม่มีงานเสร็จสิ้นที่ไม่มีใบเสร็จ" บังคับได้ในขั้นตอนเดียว (atomic)
- **`record_sales` วางไว้บน Pickup Request** (ไม่ใช่ Receipt) เพราะข้อมูลเก็บเป็นกลุ่ม `sales_record` บนคำขอ และใบเสร็จแก้ไม่ได้หลังส่ง ขณะที่ยอดขายแก้ได้ — ทุก field ที่รับ/ส่งสืบไปหา [[database-schema#pickup_request|pickup_request]] ได้ ส่วน "ค่าเรียกเก็บตั้งต้น" เป็นค่า derived จาก `Pickup Fee Setting.read`
- **การซ่อน sales_record / ข้อมูลตีกลับจากลูกค้า/สาเล้ง** ระบุเป็นกติกาของ output ในเอกสารนี้ — ข้อจำกัดที่ทราบ: ถ้าชั้นข้อมูลให้อ่านเอกสารคำขอทั้งก้อน การซ่อนเฉพาะ field อาจทำได้แค่ฝั่งการใช้งาน
- **ประวัติการรับงาน (`list_my_history`) และรูปขยะของสาเล้ง (`list_photos`)** เป็น operation อ่านจาก field ที่มีอยู่ ไม่มี field ใหม่
- ~~**การปิดแชทงานเสร็จ** และ~~ **การกรอง/คำนวณราคาข้อความ** บังคับฝั่งการใช้งาน ~~(ชั้นข้อมูลยังไม่ตรวจการส่งแชทหลัง completed)~~ — **ปรับปรุง 2026-12-13:** การปิดแชทงานเสร็จตรวจที่ชั้นข้อมูลแล้ว (`send` ทั้งสองห้องแชทถูกปฏิเสธเมื่อคำขอ completed ทุกฝ่ายรวม Admin) และหน้าแชทซ่อนช่องพิมพ์เมื่อเปิดลิงก์ของงานที่เสร็จแล้วโดยตรง; `Pickup Fee Setting.update` ตรวจตัวเลขที่ชั้นข้อมูล

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

สืบเนื่องจากคำถามเปิดของ [[database-schema#คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม|database-schema]] ทั้งหมด (มีผลโดยตรงต่อ operation ในเอกสารนี้) เพิ่มเติมเฉพาะฝั่ง API:

1. `Request Match.release` (เดิม `reject`) ควรมีผลอย่างไรต่อสิทธิ์ของสาเล้งที่ถูกยุติการจับคู่ (กลับไป self-pick คำขอเดิมซ้ำได้หรือไม่ หรือ Admin มอบหมายคนเดิมซ้ำได้หรือไม่ — ปัจจุบันไม่ได้ห้ามทั้งสองทาง)
2. ~~`unsuspend` ควรมีเงื่อนไขเพิ่มเติมหรือไม่~~ — **ปิดสำหรับสาเล้ง (2026-11-07)**: `Saleng Account.reactivate` กดได้ทันทีไม่มีเงื่อนไข; `User Account.unsuspend` ยังเป็นสมมติฐานเดิม
3. `top_up_wallet` ควรเป็น operation ที่ Saleng เรียกเอง, Admin เป็นผู้บันทึกแทน, หรือทั้งสองฝ่ายเรียกได้ในสถานการณ์ต่างกัน
4. ~~ระดับความละเอียดของ filter ใน `list_open (saleng)`~~ — **ปิดแล้ว (spec 002)**: กรองตามตำบลที่สาเล้งลงทะเบียน (`service_sub_districts`) ไม่ใช้ GPS
5. (ใหม่) ควรเพิ่ม operation ให้สาเล้งแก้ไขตำบลที่รับงาน/ทะเบียนรถ/เอกสารหลังสมัครหรือไม่ — ปัจจุบันไม่มี (spec 002 ไม่ได้ระบุ)
6. (ใหม่ — จาก spec 002) การแจ้งเตือนงานใหม่แบบ push/badge ให้สาเล้ง ("เด้งงาน") — ยังไม่มี operation รองรับ ขั้นต่ำคือ `list_open (saleng)`
7. (ใหม่ — จาก spec 002) ถ้า Admin เปลี่ยนวัน/ช่วงเวลานัดของงานที่จับคู่แล้ว ควรแจ้งสาเล้งหรือให้สาเล้งยืนยันใหม่หรือไม่ (ปัจจุบันโควตาและกำหนดเวลายกเลิกคำนวณจากรอบนัดล่าสุดทันที)
8. (ใหม่ 2026-12-11) `reassign` ควรแจ้งสาเล้งคนเดิม/คนใหม่และลูกค้าอย่างไร — ปัจจุบันไม่มี operation แจ้งเตือน (สาเล้งเห็นจาก list_my_jobs ลูกค้าเห็นจาก read ที่ข้อมูลสาเล้งเปลี่ยน) และห้องแชท Admin–สาเล้งของคนเดิมยังคงอยู่หรือไม่ (ดูคำถามเปิดข้อ 15 ของ database-schema)
   - **ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** **ฝั่งลูกค้าปิดแล้ว** — reassign สร้าง chat_message อัตโนมัติ (`auto_message = saleng_changed`) แจ้งชื่อ/เบอร์/ทะเบียนสาเล้งคนใหม่; **ฝั่งสาเล้งยังเปิด** (Admin แจ้งนอกระบบ) และเรื่องห้องแชทของคนเดิมยังเปิดอยู่
9. (ใหม่ 2026-12-12 รอบบ่าย) เมื่อแชทของงานเสร็จสิ้นปิด ลูกค้าที่มีข้อสงสัยเรื่องยอดเงินควรมีช่องทางใดในระบบ (spec 002 ประเด็นติดตาม) — ปัจจุบันไม่มี operation รองรับ
10. (ใหม่ 2026-12-12 รอบบ่าย) `Saleng Fee Settlement` อ้างอิง `Receipt.create` เดิมที่ถูกแทนที่แล้ว — ถ้าเปิดใช้จริง ยอดค่าธรรมเนียมควรมาจาก `record_sales` (ไม่บังคับ) หรือแหล่งอื่น (ดูคำถามเปิดข้อ 17 ของ database-schema)
11. (ใหม่ 2026-12-12 รอบบ่าย) ควรบังคับที่ชั้นข้อมูลให้ `send` แชทล้มเหลวเมื่อคำขอ completed และซ่อน sales_record จากลูกค้า/สาเล้งในระดับข้อมูลหรือไม่ (ปัจจุบันฝั่งการใช้งาน)

## Reference

- [[../../01-requirements/feature-list|feature-list]]
- [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign และการจัดการสาเล้ง]]
- [[high-level-architecture|High-Level Architecture (Conceptual)]]
- [[database-schema|Database Schema (Conceptual)]]
- [[index|02-technical]]
