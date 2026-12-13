# Detailed Design: User — สร้างและติดตามคำขอเรียกรถซาเล้ง (Pickup Request)

> เอกสารนี้ขยาย sequence diagram ระดับ high-level ของ journey นี้ (ดู [[../../01-prototypes/20260820-001-user-pickup-request-journey|User — สร้างและติดตามคำขอเรียกรถซาเล้ง (Pickup Request) Journey]] และ [[../high-level-architecture|high-level-architecture]] หัวข้อ "1. User — สร้างและติดตามคำขอเรียกรถซาเล้ง") ให้ละเอียดขึ้นเป็นระดับ interaction spec เชิงแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ technology stack ใดๆ** การเลือก stack จริงจะอยู่ในเอกสารแยกต่างหากเมื่อถึงขั้นตอนออกแบบเชิงเทคนิคถัดไป

> **ปรับปรุง 2026-12-10 (Admin-assign เป็นช่องทางหลัก):** แก้ให้ตรงกับ [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] หัวข้อ "ปรับปรุง 2026-12-10" — หลัง User ส่งคำขอ (`pending_admin_review`) Admin Reject หรือมอบหมายซาเล้งทันที (ไม่มีขั้น "รอสาเล้งรับงาน" `open_for_saleng` แล้ว) → `pending_match_confirm` → Admin กด "✅ Confirm รายการนี้" → `confirmed`; การยกเลิก/ปฏิเสธการจับคู่คืนคำขอเป็น `pending_admin_review` และ User เห็นแจ้งเตือน "กำลังหาซาเล้งใหม่"; ความคืบหน้าที่ User เห็นมี 4 ขั้น **ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น** — self-pick ปิดไว้ผ่านการตั้งค่าระบบ ส่วนของไดอะแกรมเดิมที่เกี่ยวกับ self-pick เก็บไว้ใน section "พักไว้ (เปิดเมื่อเปิด self-pick)"

> **ปรับปรุง 2026-12-11 (มอบหมาย = ยืนยันทันที + เปลี่ยนซาเล้ง):** ตามระบบที่ใช้งานจริง (รายละเอียดดู [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]]) — เมื่อ Admin มอบหมายซาเล้ง (`Request Match.assign`) คำขอเป็น **`confirmed` ทันที** User เห็นชื่อ/เบอร์/ทะเบียนซาเล้งได้เลย progress ข้ามจาก "ส่งคำขอ" ไป "ยืนยันแล้ว" (ไม่มีขั้น Admin "✅ Confirm รายการนี้" แยกสำหรับงานที่ Admin มอบหมาย) และ Admin **"🔄 เปลี่ยนซาเล้ง"** (`Request Match.reassign` — ใหม่) ได้ตลอดจนกว่างานเสร็จ — User เห็นข้อมูลซาเล้งคนใหม่ทันทีโดยไม่ผ่านช่วง "กำลังหาซาเล้งใหม่" ขั้น "จับคู่ซาเล้ง" (`pending_match_confirm`) เหลือเฉพาะงาน self-pick (ปิดอยู่) และงานเก่า ส่วนของไดอะแกรมฉบับ 2026-12-10 ที่ถูกแทนเก็บไว้ใน section "superseded — พักไว้" ด้านล่าง

> **ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] — เมื่อ Admin เปลี่ยนซาเล้ง User ได้รับข้อความอัตโนมัติ 1 ข้อความในแชทคำขอ (ในนามของ Admin, `auto_message = saleng_changed`) บอกชื่อ/เบอร์ติดต่อ/ทะเบียนรถ (ถ้ามี) ของซาเล้งคนใหม่ พร้อม badge ข้อความใหม่ตามปกติ — บันทึกในขั้นเดียวกับการเปลี่ยน; **User ไม่มีแชทกับซาเล้งโดยตรง** สื่อสารผ่าน Admin คนกลางเท่านั้น

> **ปรับปรุง 2026-12-12 (ขั้น "กำลังไปรับ" + ปัญหาหน้างาน):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] / [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] — ไดอะแกรมปรับในที่: progress ที่ User เห็นเป็น 5 ขั้น ~~(ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น)~~ **ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → กำลังไปรับ → เสร็จสิ้น** — ขั้น "กำลังไปรับ" คำนวณจาก `status = confirmed` + `on_the_way_at` (ไม่ใช่สถานะใหม่) นับเป็นอัปเดตใหม่ (badge เมนูล่าง/หน้าติดตาม); เพิ่ม opt สาเล้งแจ้งปัญหาหน้างาน → Admin นัดใหม่ (กลับเป็น "ยืนยันแล้ว") หรือยกเลิกคำขอพร้อมเหตุผล "ซาเล้งแจ้งว่า…"; กำหนดยกเลิกของสาเล้งเปลี่ยนเป็นเวลาเริ่มรอบนัด − 12 ชม. (ไม่กระทบสิ่งที่ User เห็น)

> **ปรับปรุง 2026-12-12 (รอบบ่าย — ใบเสร็จเป็นรูปถ่าย / ปิดแชทงานเสร็จ / แท็บ "ประวัติ" / ราคาเป็นข้อความ / ค่าเรียกเก็บจากการตั้งค่า):** ตาม [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user stories 27–29 และ [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14, 18 (operation ตาม [[../api-spec|api-spec]] ฉบับปรับปรุงรอบเดียวกัน) — ไดอะแกรมปรับในที่: (1) ฟอร์มเรียกรถแสดงราคากลาง**เป็นข้อความ**แทน "xx บาท/กก." เมื่อ Admin ตั้งไว้ (`Waste Reference Price.list` ส่ง `price_text`) และอ่าน**ตารางค่าเรียกเก็บ 3 ขั้นจากการตั้งค่าปัจจุบัน** (`Pickup Fee Setting.read` — ยังไม่มีการตั้งค่า = ค่าเริ่มต้น 10 / 30 กก. → 20 / 10 / 5 บาท); (2) สาเล้งปิดงานพร้อม**รูปใบเสร็จที่เขียนด้วยมือ 1 รูป**ในขั้นตอนเดียว (`Pickup Request.complete` — ~~`Receipt.create` แบบรายการ~~ ถูกแทนที่) User เห็น**รูปใบเสร็จ** (ใบเสร็จเก่าก่อน 2026-12-12 ยังแสดงเป็นตารางรายการ/ยอดรวม/ค่าเรียกเก็บ/ยอดที่ได้รับ) และ**ไม่เห็นยอดขายที่ Admin บันทึก**; (3) แชท User↔Admin **ใช้ได้จนกว่างานเสร็จสิ้น** — คำขอ `completed` ไม่มีปุ่มแชท/ส่งข้อความไม่ได้ และข้อความค้างของคำขอนั้นไม่นับใน badge; (4) หน้าติดตามแท็บ ~~"ทั้งหมด"~~ **"ประวัติ"** แสดงการ์ดย่อ (รหัสคำขอ วัน-เวลานัด สถานะ ปุ่มรายละเอียด/แชท จุดแดงเมื่อมีอัปเดตใหม่) — รายการเสร็จสิ้นไม่มีปุ่มแชท

## ภาพรวม

Journey นี้ครอบคลุมทั้งวงจรชีวิตของคำขอเรียกรถซาเล้งฝั่ง User ตั้งแต่เลือก/กรอกที่อยู่ กรอกรายละเอียดคำขอ อัปโหลดรูป ส่งคำขอ ผ่านการตัดสินใจของ Admin สองจุด (Reject หรือมอบหมายซาเล้ง และ "Confirm รายการนี้" ขั้นสุดท้าย — ปรับปรุง 2026-12-10; เดิมคือ confirm/cancel คำขอครั้งแรกเพื่อเปิดงาน และ confirm การจับคู่ขั้นสุดท้าย) จนถึงเห็นใบเสร็จเมื่องานเสร็จสิ้น เอกสารนี้เพิ่มรายละเอียดที่ high-level-architecture ยังไม่ลงลึก ได้แก่ validation ของที่อยู่/จำนวนรูป, จุดที่ User สามารถยกเลิกคำขอได้หลายจุดตาม edge case ของ journey ต้นฉบับ, และเส้นทางที่สาเล้งยกเลิกงานที่รับไว้แล้วทำให้คำขอย้อนกลับสถานะ — ทุก message ที่เป็นการเรียกดำเนินการผูกกับ operation จริงจาก [[../api-spec|api-spec]] แล้ว (โปรเจกต์นี้มี `api-spec.md`/`database-schema.md` ครอบคลุม journey นี้ครบ)

## Actors

- **User** — เจ้าของขยะ, actor หลักของ journey นี้
- **Admin** — ตัดสินใจ confirm/cancel คำขอ และ confirm การจับคู่ขั้นสุดท้าย (รายละเอียดเต็มดู [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]])
- **Saleng** — ฝ่ายรับงานและปิดงาน (รายละเอียดเต็มดู [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]])

## Pre-condition / Post-condition

- Pre-condition:
  - User มีบัญชีในระบบ (สมัครแล้ว หรือกำลังสมัครในขั้นตอนแรกของ flow) และ `user_account.status = active` (ไม่ใช่ `suspended`)
  - User มีขยะ recycle สะสมอยู่และต้องการสร้างคำขอ
- Post-condition (สำเร็จ): `pickup_request.status = completed` มีใบเสร็จ ~~(`receipt` + `receipt_item`)~~ *(แทนที่แล้ว 2026-12-12 รอบบ่าย — ใบเสร็จใหม่ = `receipt` ที่มี**รูปใบเสร็จ** (`receipt_image_reference`) + ชื่อสาเล้ง + เวลาส่ง สร้างพร้อมการปิดงาน; `receipt_item` เป็นข้อมูลของใบเสร็จเก่าเท่านั้น)* ที่สาเล้งส่งเข้ามาให้ User เห็นเป็นหลักฐานการซื้อขาย — แชทของคำขอนี้ปิด (ส่งข้อความไม่ได้ ข้อความค้างไม่นับ badge) และ User ไม่เห็นยอดขาย (`sales_record`) ที่ Admin อาจบันทึกภายหลัง
- Post-condition (ยกเลิก/ล้มเหลว): `pickup_request.status = cancelled` — เกิดได้จากหลายจุด (Admin Reject พร้อมเหตุผลตั้งแต่ต้น, User ยกเลิกเองระหว่างรอ) หรือกรณีการจับคู่ถูกยกเลิก (Admin ยกเลิกการจับคู่ / สาเล้งยกเลิกหรือปฏิเสธ) คำขอจะย้อนกลับไป `status = pending_admin_review` ให้ Admin มอบหมายใหม่ ไม่ใช่ `cancelled` (ปรับปรุง 2026-12-10 — เดิมย้อนกลับเป็น `open_for_saleng`) — ดูตาราง state transition

## Sequence Diagram: สร้างและติดตามคำขอเรียกรถซาเล้ง (ปรับปรุง 2026-12-11)

```mermaid
sequenceDiagram
    actor User
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Media as Media/File Storage
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor Admin
    actor Saleng

    User->>Core: เข้าสู่ระบบ/สมัครสมาชิก (operation: User Account.register / User Account.login)
    Core->>Data: ตรวจสอบ/บันทึกข้อมูลบัญชี
    alt บัญชีถูกระงับ (user_account.status = suspended)
        Core-->>User: ปฏิเสธ ไม่สามารถสร้างคำขอใหม่ได้ (จบ)
    else บัญชีปกติ (status = active)
        User->>Core: กดปุ่ม "เรียกรถซาเล้ง"
        alt ใช้ที่อยู่ที่บันทึกไว้ในโปรไฟล์
            User->>Core: เลือกที่อยู่จากโปรไฟล์ (operation: User Address.list)
            Core->>Data: ดึงที่อยู่ที่บันทึกไว้ (user_address)
        else กรอกที่อยู่ใหม่
            User->>Core: กรอกที่อยู่ใหม่ + จุดสังเกต (address_text, sub_district, landmark, gps)
            opt เลือกบันทึกที่อยู่นี้เพิ่มในโปรไฟล์
                Core->>Data: บันทึกที่อยู่ใหม่ลงโปรไฟล์ (operation: User Address.create)
            end
        end
        Core->>Data: ตรวจสอบที่อยู่กับพื้นที่บริการ (เขตอำเภอเมือง เชียงราย) — เป็นเงื่อนไขภายใน Pickup Request.create
        alt นอกพื้นที่บริการ
            Core-->>User: แจ้งว่าไม่สามารถสร้างคำขอได้ (นอกพื้นที่บริการ MVP) (จบ)
        else อยู่ในพื้นที่บริการ
            User->>Core: กรอกรายละเอียดคำขอ (ชื่อ เบอร์โทร วันที่ ช่วงเวลา 08-13/13-18 ประเภทขยะ[] ปริมาณ)
            Core->>Data: ดึงราคากลางอ้างอิงปัจจุบันตามประเภทขยะ (operation: Waste Reference Price.list)
            alt ประเภทนั้นตั้งราคาเป็นข้อความ (price_text — ปรับปรุง 2026-12-12 รอบบ่าย)
                Core-->>User: แสดงข้อความราคา เช่น "ตามสภาพ 50–300 บาท/ชิ้น" แทน "xx บาท/กก."
            else ตั้งราคาเป็นตัวเลข (price_per_kg)
                Core-->>User: แสดงราคากลาง "xx บาท/กก." ประกอบการตัดสินใจ (ข้อมูลอ้างอิงเท่านั้น ไม่ผูกธุรกรรมจริง)
            end
            Core->>Data: อ่านขั้นค่าเรียกเก็บปัจจุบัน (operation: Pickup Fee Setting.read — ปรับปรุง 2026-12-12 รอบบ่าย)
            alt ยังไม่มีการตั้งค่า
                Data-->>Core: ค่าเริ่มต้น น้อยกว่า 10 กก. = 20 บาท / 10–30 กก. = 10 บาท / มากกว่า 30 กก. = 5 บาท
            else มีค่าที่ Admin ตั้งไว้
                Data-->>Core: low_kg, high_kg, fee_low, fee_mid, fee_high
            end
            Core-->>User: ตารางค่าเรียกเก็บขยะ 3 ขั้นตามน้ำหนัก (หักจากค่าขยะหน้างาน ไม่จ่ายล่วงหน้า) ก่อนกดส่งคำขอ
            User->>Media: อัปโหลดรูปถ่ายขยะ (operation: Pickup Request.upload_photo)
            alt จำนวนรูปเกิน 5 ภาพ
                Media-->>User: ปฏิเสธไฟล์ที่เกินโควตา แจ้งจำกัดสูงสุด 5 ภาพต่อคำขอ
            else ไม่เกิน 5 ภาพ
                Media-->>Core: บันทึกไฟล์รูปสำเร็จ อ้างอิงกับคำขอ (request_photo.file_reference)
            end
            User->>Core: ส่งคำขอ (operation: Pickup Request.create)
            Core->>Data: บันทึกคำขอ สถานะ "รอ Admin ยืนยัน" (pending_admin_review)
            Core-->>User: progress ขั้น "ส่งคำขอ" (ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → กำลังไปรับ → เสร็จสิ้น — ปรับปรุง 2026-12-12 เพิ่มขั้น กำลังไปรับ)
            loop User refresh/เปิดหน้าติดตามเป็นระยะ
                User->>Core: ตรวจสอบสถานะล่าสุด (operation: Pickup Request.list_own / read)
                Core-->>User: แท็บ "ประวัติ" เป็นการ์ดย่อ รหัสคำขอ วัน-เวลานัด สถานะ ปุ่มรายละเอียด/แชท + จุดแดงเมื่อมีอัปเดตใหม่ (ปรับปรุง 2026-12-12 รอบบ่าย — รายการ completed ไม่มีปุ่มแชท)
                opt User เปลี่ยนใจไม่รอแล้ว ก่อนถูกจับคู่ซาเล้ง
                    User->>Core: กดยกเลิกคำขอ (operation: Pickup Request.cancel (user))
                    Core->>Data: อัปเดตสถานะ "ยกเลิก" (cancelled, cancelled_by = user)
                    Core-->>User: แจ้งสถานะยกเลิก (จบ)
                end
            end
            Note over Admin,Core: จุดตัดสินใจของมนุษย์ (ปรับปรุง 2026-12-11): Admin Reject หรือมอบหมายซาเล้ง = ยืนยันทันที (รายละเอียดดู journey ที่ 3)
            alt Reject
                Admin->>Core: Reject พร้อมเหตุผล (operation: Pickup Request.cancel (admin))
                Core->>Data: อัปเดตสถานะ "ยกเลิก" (cancelled, cancel_reason, cancelled_by = admin)
                Core-->>User: แจ้งสถานะยกเลิกพร้อมเหตุผล (จบ)
            else มอบหมายซาเล้ง
                Admin->>Matching: มอบหมายซาเล้ง — ซาเล้งตำบลเดียวกับ User ก่อน แล้วจึงนอกตำบล (operation: Request Match.assign)
                Matching->>Data: ผูกคำขอกับซาเล้ง สถานะ "ยืนยันแล้ว รอเข้ารับ" (confirmed) ทันที ไม่มีขั้น Confirm แยก
                Matching-->>Core: แจ้งผลการจับคู่สำเร็จ
                Core-->>User: progress ข้ามจาก "ส่งคำขอ" ไป "ยืนยันแล้ว" + ชื่อ/เบอร์/ทะเบียนรถของซาเล้ง (operation: Pickup Request.read)
                opt Admin เปลี่ยนซาเล้ง (ได้ตลอดจนกว่างานเสร็จ)
                    Admin->>Matching: เปลี่ยนเป็นซาเล้งคนอื่น (operation: Request Match.reassign)
                    Matching->>Data: ผูกคำขอกับซาเล้งคนใหม่ สถานะยังเป็น confirmed
                    Matching->>Data: สร้าง chat_message อัตโนมัติ (sender_role = admin, auto_message = saleng_changed) ในขั้นเดียวกัน (ปรับปรุง 2026-12-11)
                    Core-->>User: เห็นชื่อ/เบอร์/ทะเบียนของซาเล้งคนใหม่ (ไม่ผ่านช่วง "กำลังหาซาเล้งใหม่")
                    Notify-->>User: ข้อความอัตโนมัติในแชทคำขอ แจ้งชื่อ/เบอร์ติดต่อ/ทะเบียนซาเล้งคนใหม่ + badge ข้อความใหม่ (operation: Chat Message.list (user))
                end
                opt มีข้อสงสัยระหว่างรอ (แชทได้เฉพาะก่อน completed — ปรับปรุง 2026-12-12 รอบบ่าย)
                    User->>Notify: แชทกับ Admin เกี่ยวกับคำขอ (operation: Chat Message.send (user))
                    Notify-->>Admin: ส่งต่อข้อความ (operation: Chat Message.list (admin))
                end
                opt User ยกเลิกคำขอระหว่างรอเข้ารับ (ก่อนงานเสร็จสิ้น)
                    User->>Core: กดยกเลิกคำขอ (operation: Pickup Request.cancel (user))
                    Core->>Data: อัปเดตสถานะ "ยกเลิก" (cancelled, cancelled_by = user)
                    Core-->>Saleng: แจ้งว่างานถูกยกเลิก
                    Core-->>User: แจ้งสถานะยกเลิก (จบ)
                end
                opt สาเล้งกด "กำลังไปรับ" (ปรับปรุง 2026-12-12 — ไม่บังคับ ทำได้หลังรับทราบงาน)
                    Saleng->>Core: operation: Pickup Request.mark_on_the_way (saleng)
                    Core->>Data: on_the_way_at = เวลาปัจจุบัน (status ยัง confirmed)
                    Core-->>User: progress ขั้น "กำลังไปรับ" + ป้าย "ซาเล้งกำลังไป" + "ซาเล้งกำลังเดินทางไปรับขยะ — เตรียมขยะไว้ได้เลย" + badge อัปเดตใหม่ (operation: Pickup Request.read)
                end
                Note over Saleng,User: สาเล้งเดินทางมารับซื้อ ตกลงราคาสดหน้างานเป็นเงินสด (นอกระบบ) — ติดต่อกันทางโทรศัพท์ ไม่มีแชทลูกค้า–สาเล้ง
                opt สาเล้งแจ้งปัญหาหน้างาน เช่น User ไม่อยู่ (ปรับปรุง 2026-12-12 — รายละเอียดดู journey ที่ 2 และ 3)
                    Saleng->>Core: operation: Pickup Request.report_site_issue (saleng)
                    alt Admin นัดวัน-เวลาใหม่
                        Admin->>Core: operation: Pickup Request.update_schedule (admin)
                        Core-->>User: วัน-เวลานัดใหม่ progress กลับเป็น "ยืนยันแล้ว"
                    else Admin ยกเลิกคำขอตามที่สาเล้งแจ้ง
                        Admin->>Core: operation: Pickup Request.cancel (admin, ตามที่สาเล้งแจ้ง)
                        Core->>Data: cancelled, cancel_reason "ซาเล้งแจ้งว่า…", cancelled_by = admin
                        Core-->>User: แจ้งสถานะยกเลิกพร้อมเหตุผล (จบ)
                    end
                end
                alt สาเล้งไปไม่ถึง/ยกเลิกงาน หรือ Admin ยกเลิกการจับคู่ (ดู journey ที่ 2 และ 3)
                    Saleng->>Core: ยกเลิกงานภายในกำหนดเวลา หรือขอยกเลิกผ่าน Admin (operation: Request Match.cancel_by_saleng / .release)
                    Core->>Data: คืนคำขอกลับสถานะ pending_admin_review ให้ Admin มอบหมายใหม่ (ปรับปรุง 2026-12-10 — เดิม open_for_saleng)
                    Core-->>User: แจ้งว่าสาเล้งยกเลิก กำลังหาสาเล้งคนใหม่
                else สาเล้งซื้อขยะสำเร็จ
                    Saleng->>Core: ปิดงาน + แนบรูปใบเสร็จที่เขียนด้วยมือ 1 รูป (operation: Pickup Request.complete — ปรับปรุง 2026-12-12 รอบบ่าย แทน Receipt.create แบบรายการ)
                    Core->>Data: สร้าง receipt (รูปใบเสร็จ, ชื่อสาเล้ง, เวลาส่ง) + อัปเดตสถานะ "เสร็จสิ้น" (completed) ในขั้นตอนเดียว (atomic)
                    User->>Core: เปิดรายละเอียดคำขอ (operation: Pickup Request.read / Receipt.read (user))
                    alt ใบเสร็จใหม่ (รูปถ่าย)
                        Core-->>User: แสดงรูปใบเสร็จเป็นหลักฐานการซื้อขาย (ไม่มียอดขายที่ Admin บันทึก)
                    else ใบเสร็จเก่า (ก่อน 2026-12-12 แบบรายการ)
                        Core-->>User: แสดงตารางรายการ/ยอดรวม/ค่าเรียกเก็บ/ยอดที่ได้รับตามเดิม
                    end
                    Note over User,Notify: คำขอ completed ไม่มีแชท — ไม่มีปุ่มแชท ส่งข้อความไม่ได้ และข้อความค้างของคำขอนี้ไม่นับใน badge (spec 002 Business rule 18) (จบ)
                end
            end
        end
    end
```

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-11): Request Match.assign → confirmed ทันที, Request Match.reassign (ใหม่) สลับซาเล้งโดยคำขอยัง confirmed — api-spec กำลังปรับตามคู่ขนาน -->

<!-- (superseded 2026-12-11) รอผูกกับ api-spec เมื่อครอบคลุม (2026-12-10): ผลของ Request Match.assign / release / cancel_by_saleng ใน api-spec ยังเป็น flow เดิม (assign รับเฉพาะ open_for_saleng และรอซาเล้งตอบรับ, ยุติการจับคู่คืนเป็น open_for_saleng) — flow ใหม่ตาม spec 002: assign จาก pending_admin_review ได้ ถือว่าซาเล้งรับแล้ว และยุติการจับคู่คืนเป็น pending_admin_review -->

### สรุป Business Rule / Validation ต่อ step

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ตรวจสอบสถานะบัญชีก่อนสร้างคำขอ | `user_account.status` ต้องเป็น `active` | ดำเนินการต่อได้ | ปฏิเสธการสร้างคำขอ (จบ) | spec Business rules: "บัญชีที่ถูกระงับจะไม่สามารถสร้างคำขอ...ได้อีก"; api-spec `User Account.suspend/unsuspend` |
| ตรวจสอบพื้นที่บริการ | ที่อยู่ (จากโปรไฟล์หรือกรอกใหม่) ต้องอยู่ในเขตอำเภอเมือง จังหวัดเชียงราย | อนุญาตให้กรอกรายละเอียดคำขอต่อ | แจ้งไม่สามารถสร้างคำขอได้ (จบ) | spec Business rules: "พื้นที่ให้บริการของ MVP จำกัดเฉพาะเขตอำเภอเมือง จังหวัดเชียงราย"; api-spec `Pickup Request.create` |
| อัปโหลดรูปถ่ายขยะ | จำนวนไฟล์รวมต้องไม่เกิน 5 ภาพต่อคำขอ | บันทึกไฟล์อ้างอิงกับคำขอ (`request_photo`) | ปฏิเสธไฟล์ส่วนเกิน แจ้งโควตา | spec Business rules: "จำนวนรูปถ่ายขยะที่อัปโหลดได้ต่อคำขอ จำกัดไม่เกิน 5 ภาพ"; database-schema `request_photo` constraint; api-spec `Pickup Request.upload_photo` |
| Admin Reject หรือมอบหมายซาเล้ง (ปรับปรุง 2026-12-11) | การตัดสินใจของมนุษย์ (Admin); Reject ต้องระบุเหตุผล; มอบหมายได้เฉพาะซาเล้งที่ใช้งานได้ เรียงตำบลเดียวกับ User ก่อน แล้วนอกตำบล (โควตาเต็มเตือนแต่ override ได้) | มอบหมาย: **`confirmed` ทันที** User เห็นขั้น "ยืนยันแล้ว" + ชื่อ/เบอร์/ทะเบียนซาเล้ง (ฉบับ 2026-12-10 — superseded: `pending_match_confirm` แล้วรอ Admin Confirm) | Reject: `cancelled` พร้อมเหตุผล (จบ) | spec 002 Business rules ข้อ 2–4 (ปรับปรุง 2026-12-11); api-spec `Request Match.assign` / `Pickup Request.cancel (admin)` |
| Admin เปลี่ยนซาเล้ง (ปรับปรุง 2026-12-11) | Admin เลือกซาเล้งคนอื่นได้ตลอดก่อน `completed` | คำขอยัง `confirmed` User เห็นข้อมูลซาเล้งคนใหม่ทันที — ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง): + ข้อความอัตโนมัติ 1 ข้อความในแชทคำขอ (ชื่อ/เบอร์/ทะเบียนถ้ามี) | — (ถ้าสถานะ/ซาเล้งเปลี่ยนไปก่อน ระบบไม่บันทึก และไม่มีข้อความอัตโนมัติ) | spec 002 (ปรับปรุง 2026-12-11); api-spec `Request Match.reassign` |
| รอ Admin ดำเนินการ (`pending_admin_review`) | ไม่มี auto-expire — ค้างสถานะได้จนกว่า Admin จะ Reject/มอบหมาย หรือ User ยกเลิก | คำขอแสดงใน dashboard ของ Admin | — | spec 001 Business rules: "คำขอที่ยังไม่มีสาเล้งรับงานจะไม่มีการหมดอายุอัตโนมัติ"; spec 002 ข้อ 2 |
| การจับคู่ถูกยกเลิก (ปรับปรุง 2026-12-10) | Admin ยกเลิกการจับคู่ หรือสาเล้งยกเลิก/ปฏิเสธ — ต้องระบุเหตุผลทุกกรณี | คำขอกลับเป็น `pending_admin_review` User เห็น "กำลังหาซาเล้งใหม่" | — | spec 002 Business rules ข้อ 2, ข้อ 5; api-spec `Request Match.release` / `.cancel_by_saleng` |
| User กดยกเลิกคำขอ (ทุกจุดก่อนเสร็จสิ้น) | คำขอยังไม่อยู่ในสถานะ `completed` | เปลี่ยนสถานะเป็น `cancelled` คืนสิทธิ์สาเล้งที่ผูกไว้ (ถ้ามี) | — | spec Business rules: "User หรือ saleng สามารถยกเลิกคำขอได้ก่อนงานเสร็จสิ้น"; journey edge case "ยกเลิกได้หลายจุด"; api-spec `Pickup Request.cancel (user)` |
| สาเล้งยกเลิกงานที่รับไว้ | เกิดจากฝั่งสาเล้ง (ดู journey ที่ 2) ไม่ใช่ User; หลัง confirm ต้องอยู่ในกำหนดเวลา (2026-12-12: ถึงเวลาเริ่มรอบนัด − 12 ชม. ทั้งปฏิเสธก่อนรับทราบและยกเลิกหลังรับทราบ) ไม่งั้นขอผ่าน Admin | คำขอย้อนกลับสถานะ `pending_admin_review` (ไม่ใช่ `cancelled`) ให้ Admin มอบหมายใหม่ (ปรับปรุง 2026-12-10 — เดิม `open_for_saleng`) | — | journey edge case "สาเล้งเป็นฝ่ายยกเลิก"; spec 002 ข้อ 5; api-spec `Request Match.cancel_by_saleng` / `.release` |
| Admin "✅ Confirm รายการนี้" (ปรับปรุง 2026-12-10 — ตั้งแต่ 2026-12-11 เหลือเฉพาะงาน self-pick / งานเก่าที่ค้าง `pending_match_confirm`) | การตัดสินใจของมนุษย์ (Admin) หลังจับคู่แล้ว — ไม่ต้องรอซาเล้งตอบรับ | สถานะเปลี่ยนเป็น `confirmed` User เห็นชื่อ/เบอร์/ทะเบียนซาเล้ง | คำขอค้างสถานะ `pending_match_confirm` ต่อไป | spec 001 Business rules (Admin confirm ขั้นสุดท้ายเสมอ); spec 002 ข้อ 2; api-spec `Request Match.confirm` |
| สาเล้งปิดงาน + ส่งใบเสร็จ | ต้องเกิดหลังสถานะ `confirmed` เท่านั้น ~~(`Receipt.create` ต้องการ `request_id` ที่ `status = completed`)~~ *(แทนที่แล้ว 2026-12-12 รอบบ่าย — ต้องแนบรูปใบเสร็จ 1 รูป (บังคับ) และใบเสร็จถูกสร้างพร้อมการเปลี่ยนเป็น `completed` ในขั้นตอนเดียว แก้/ลบไม่ได้หลังส่ง)* | สถานะเปลี่ยนเป็น `completed` ใบเสร็จ (รูป) ปรากฏฝั่ง User | ไม่มีรูป = ปิดงานไม่ได้ (คำขอยัง `confirmed`) | spec Business rules: "โครงสร้างใบเสร็จ...ต้องปรากฏทั้งฝั่ง user และฝั่ง Admin"; spec 002 Business rule 14; api-spec `Pickup Request.complete` ~~/ `Receipt.create`~~ |
| ราคากลางในฟอร์มเรียกรถ (ใหม่ 2026-12-12 รอบบ่าย) | ประเภทนั้นมี `price_text` หรือ `price_per_kg` | มี `price_text`: แสดงข้อความแทน "xx บาท/กก." / มีตัวเลข: แสดง "xx บาท/กก." | ไม่มีทั้งคู่: แสดง "ยังไม่ระบุ" (พฤติกรรมฝั่งการใช้งานปัจจุบัน — ดูคำถามเปิด) | spec 001 user story 27; api-spec `Waste Reference Price.list`; database-schema คำถามเปิดข้อ 16 |
| ตารางค่าเรียกเก็บในฟอร์มเรียกรถ (ใหม่ 2026-12-12 รอบบ่าย) | อ่านการตั้งค่าปัจจุบันก่อนแสดงทุกครั้ง | แสดงขั้นตามค่าที่ Admin ตั้ง | ยังไม่มีการตั้งค่า: แสดงค่าเริ่มต้น 10 / 30 กก. → 20 / 10 / 5 บาท | spec 001 ข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย), user story 28; api-spec `Pickup Fee Setting.read` |
| User ดูใบเสร็จ (ใหม่ 2026-12-12 รอบบ่าย) | คำขอ `completed` มี `receipt` | ใบเสร็จใหม่: แสดงรูป / ใบเสร็จเก่า: แสดงตารางรายการ ยอดรวม ค่าเรียกเก็บ ยอดที่ได้รับ — ไม่แสดง `sales_record` ของ Admin ทั้งสองแบบ | — | spec 002 Business rules 14–15; api-spec `Receipt.read (user)` |
| แชท User↔Admin (ใหม่ 2026-12-12 รอบบ่าย) | คำขอยังไม่ `completed` | ส่งข้อความได้ตามปกติ | คำขอ `completed`: ไม่มีปุ่มแชท ส่งข้อความไม่ได้ ข้อความค้างไม่นับใน badge (ประวัติแชทเดิมยังอ่านได้) — ปัจจุบันบังคับฝั่งการใช้งาน ชั้นข้อมูลยังไม่ตรวจ | spec 002 Business rule 18; spec 001 (แชท ปรับปรุง 2026-12-12 รอบบ่าย); api-spec `Chat Message.send (user)` / `.list` |
| แท็บ "ประวัติ" ในหน้าติดตาม (ใหม่ 2026-12-12 รอบบ่าย) | คำขอของ User เอง | การ์ดย่อ: รหัสคำขอ วัน-เวลานัด สถานะ ปุ่ม "รายละเอียด" และ "แชท" + จุดแดงเมื่อมีอัปเดตใหม่ (ข้อความใหม่/สถานะเปลี่ยน) | รายการ `completed`: ไม่มีปุ่ม "แชท" | spec 001 user story 29; api-spec `Pickup Request.list_own` |

## การเปลี่ยนสถานะที่เกี่ยวข้อง

(ปรับปรุง 2026-12-11)

| จากสถานะ | เป็นสถานะ | จุดในผัง | progress ที่ User เห็น |
|---|---|---|---|
| (ยังไม่มีคำขอ) | pending_admin_review | User กดส่งคำขอสำเร็จ (`Pickup Request.create`) | ส่งคำขอ |
| pending_admin_review | cancelled | Admin กด Reject (ระบุเหตุผล) หรือ User กดยกเลิกคำขอ | ยกเลิก |
| pending_admin_review | confirmed | Admin มอบหมายซาเล้ง = ยืนยันทันที | ยืนยันแล้ว (ข้ามขั้น "จับคู่ซาเล้ง") |
| confirmed | confirmed (ซาเล้งคนใหม่) | Admin เปลี่ยนซาเล้ง | ยืนยันแล้ว + ข้อมูลซาเล้งคนใหม่ |
| confirmed | cancelled | User กดยกเลิกคำขอระหว่างรอเข้ารับ | ยกเลิก |
| confirmed | pending_admin_review | สาเล้งยกเลิกงานภายในกำหนดเวลา หรือ Admin ยกเลิกการจับคู่ | ส่งคำขอ + แจ้ง "กำลังหาซาเล้งใหม่" |
| confirmed | completed | สาเล้งปิดงาน + ส่งใบเสร็จสำเร็จ — (ปรับปรุง 2026-12-12 รอบบ่าย) ปิดงาน + รูปใบเสร็จ 1 รูปในขั้นตอนเดียว หลังจากนี้แชทของคำขอปิด | เสร็จสิ้น (เห็นรูปใบเสร็จ ไม่มีปุ่มแชท) |
| confirmed | confirmed (+ `on_the_way_at`) — ใหม่ 2026-12-12 | สาเล้งกด "กำลังไปรับ" | **กำลังไปรับ** (ป้าย "ซาเล้งกำลังไป" + badge อัปเดตใหม่) |
| confirmed | confirmed (ล้างความคืบหน้า) — ใหม่ 2026-12-12 | Admin นัดวัน-เวลาใหม่ (เช่น หลังสาเล้งแจ้งว่า User ไม่อยู่) | ยืนยันแล้ว (วัน-เวลาใหม่) |
| confirmed | cancelled — ใหม่ 2026-12-12 | Admin ยกเลิกคำขอตามที่สาเล้งแจ้งปัญหาหน้างาน | ยกเลิก (เหตุผล "ซาเล้งแจ้งว่า…") |
| pending_match_confirm | confirmed / pending_admin_review / cancelled | เฉพาะงาน self-pick / งานเก่า: Admin Confirm หรือเปลี่ยนซาเล้ง / การจับคู่ถูกยกเลิก / User ยกเลิก | จับคู่ซาเล้ง → ตามผล |

**ฉบับ 2026-12-10 — superseded (พักไว้):**

| จากสถานะ | เป็นสถานะ | จุดในผัง | progress ที่ User เห็น |
|---|---|---|---|
| (ยังไม่มีคำขอ) | pending_admin_review | User กดส่งคำขอสำเร็จ (`Pickup Request.create`) | ส่งคำขอ |
| pending_admin_review | cancelled | Admin กด Reject (ระบุเหตุผล) หรือ User กดยกเลิกคำขอ | ยกเลิก |
| pending_admin_review | pending_match_confirm | Admin มอบหมายซาเล้ง (ถือว่าซาเล้งรับแล้ว) | จับคู่ซาเล้ง |
| pending_match_confirm | pending_admin_review | Admin ยกเลิกการจับคู่ หรือสาเล้งยกเลิก/ปฏิเสธ | ส่งคำขอ + แจ้ง "กำลังหาซาเล้งใหม่" |
| pending_match_confirm | cancelled | User กดยกเลิกคำขอระหว่างรอ Admin confirm | ยกเลิก |
| pending_match_confirm | confirmed | Admin กด "✅ Confirm รายการนี้" | ยืนยันแล้ว |
| confirmed | cancelled | User กดยกเลิกคำขอระหว่างรอเข้ารับ | ยกเลิก |
| confirmed | pending_admin_review | สาเล้งยกเลิกงานที่รับไว้ (ไปไม่ถึง/User ไม่อยู่บ้าน) หรือ Admin ยกเลิกการจับคู่ | ส่งคำขอ + แจ้ง "กำลังหาซาเล้งใหม่" |
| confirmed | completed | สาเล้งปิดงาน + ส่งใบเสร็จสำเร็จ | เสร็จสิ้น |

**ฉบับเดิม — พักไว้ (เปิดเมื่อเปิด self-pick):**

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| pending_admin_review | open_for_saleng | Admin กด confirm (เปิดให้ซาเล้งรับเอง) |
| open_for_saleng | cancelled | User กดยกเลิกคำขอระหว่างรอ |
| open_for_saleng | pending_match_confirm | สาเล้ง self-pick หรือ Admin assign สำเร็จ |
| confirmed / pending_match_confirm | open_for_saleng | การจับคู่ถูกยกเลิกขณะเปิด self-pick (งานกลับไปเปิดรับ) |

### ส่วนของไดอะแกรมฉบับ 2026-12-10 — superseded (พักไว้)

ช่วงมอบหมายของไดอะแกรมฉบับ 2026-12-10 ที่ถูกแทนด้วยไดอะแกรมด้านบน (ปรับปรุง 2026-12-11) — เก็บไว้เป็นประวัติการตัดสินใจ กติกา "ยกเลิกก่อน confirm" ยังใช้กับงาน self-pick / งานเก่าที่ค้าง `pending_match_confirm`:

```text
Admin->>Matching: มอบหมายซาเล้ง (operation: Request Match.assign)
Matching->>Data: pending_match_confirm ถือว่าซาเล้งรับงานแล้ว
Core-->>User: progress ขั้น "จับคู่ซาเล้ง" (ยังไม่เห็นข้อมูลซาเล้งจนกว่า Admin confirm)
opt การจับคู่ถูกยกเลิกก่อน confirm (Request Match.release / .cancel_by_saleng) → pending_admin_review + แจ้ง "กำลังหาซาเล้งใหม่"
opt User ยกเลิกคำขอระหว่างรอ Admin confirm (Pickup Request.cancel (user)) → cancelled, request_match = cancelled
Admin->>Matching: กด "✅ Confirm รายการนี้" (operation: Request Match.confirm) → confirmed
Core-->>User: progress ขั้น "ยืนยันแล้ว" + ชื่อ/เบอร์/ทะเบียนรถของซาเล้ง
```

### ส่วนของไดอะแกรมฉบับเดิม — พักไว้ (เปิดเมื่อเปิด self-pick)

ช่วงกลางของไดอะแกรมเดิม (ก่อน 2026-12-10) ที่ถูกแทนด้วย flow หลักด้านบน — เก็บไว้อ้างอิงเมื่อเปิด self-pick (operation `Pickup Request.confirm (admin, ขั้นแรก)` และ `Request Match.confirm_with_user` ในส่วนนี้ถูกแทนด้วย flow มอบหมาย/`Request Match.confirm` แล้ว):

```text
Admin->>Core: confirm หรือ cancel คำขอ (operation: Pickup Request.confirm (admin, ขั้นแรก) / Pickup Request.cancel (admin))
alt cancel
    Core->>Data: อัปเดตสถานะ "ยกเลิก" (cancelled, cancelled_by = admin)
else confirm
    Core->>Data: อัปเดตสถานะ "รอสาเล้งรับงาน" (open_for_saleng, ไม่มี auto-expire)
    loop User refresh — opt User ยกเลิกก่อนมีสาเล้งรับงาน
    Saleng->>Matching: รับงาน (operation: Request Match.self_pick) หรือ Admin->>Matching: assign สาเล้ง (operation: Request Match.assign)
    Matching->>Data: pending_match_confirm
    Admin->>Matching: confirm การจับคู่ขั้นสุดท้ายกับ User (operation: Request Match.confirm_with_user)
    ...
    สาเล้งยกเลิกงานที่รับไว้ (operation: Pickup Request.cancel (saleng)) → คืนคำขอกลับสถานะ open_for_saleng
```

## สมมติฐานและข้อจำกัด

- (ปรับปรุง 2026-12-12 รอบบ่าย) การที่คำขอ `completed` ส่งแชทไม่ได้ ปัจจุบันบังคับที่ฝั่งการใช้งาน (ไม่มีปุ่ม/ช่องส่ง) ชั้นข้อมูลยังไม่ตรวจ — ตาม [[../api-spec|api-spec]] หมายเหตุของ Chat Message
- (ปรับปรุง 2026-12-12 รอบบ่าย) ตารางค่าเรียกเก็บที่ User เห็นเป็นข้อมูลแจ้งเงื่อนไขเท่านั้น — ค่าเรียกเก็บจริงตกลง/หักกันหน้างาน ระบบ**ไม่คำนวณค่าเรียกเก็บจากใบเสร็จอัตโนมัติแล้ว** และยอดขายที่ Admin บันทึก (ถ้ามี) User ไม่เห็น
- (ปรับปรุง 2026-12-10) ช่วงจับคู่ของไดอะแกรมยึดตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] หัวข้อ "ปรับปรุง 2026-12-10" — รายละเอียดการเรียง/จัดกลุ่มรายชื่อซาเล้งและโควตาอยู่ใน [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]]; ข้อมูลซาเล้ง (ชื่อ/เบอร์/ทะเบียน) แสดงต่อ User หลัง `confirmed` เท่านั้น
- (ปรับปรุง 2026-12-11) งานที่ Admin มอบหมายเป็น `confirmed` ตั้งแต่ต้น User จึงเห็นข้อมูลซาเล้งทันทีหลังมอบหมาย การเปลี่ยนซาเล้งไม่ทำให้คำขอย้อนสถานะ User เห็นเพียงข้อมูลซาเล้งเปลี่ยนเป็นคนใหม่ — ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง): พร้อมข้อความอัตโนมัติในแชทคำขอแจ้งชื่อ/เบอร์/ทะเบียนซาเล้งคนใหม่

- Diagram นี้ขยายจาก sequence diagram journey ที่ 1 ใน [[../high-level-architecture|high-level-architecture]] โดยเพิ่ม validation (พื้นที่บริการ, จำนวนรูป, สถานะบัญชีถูกระงับ) และจุดยกเลิกหลายจุดตาม "เส้นทางอื่น / Edge case" ของ journey doc ต้นฉบับ — ทุก step สืบย้อนกลับไปหา node จริงใน journey doc หรือ business rule ของ spec ได้ครบ ไม่มีการเดา step ใหม่ที่ไม่มีต้นทางรองรับ
- โปรเจกต์นี้มี [[../api-spec|api-spec]] และ [[../database-schema|database-schema]] ครบแล้วครอบคลุม journey นี้ทั้งหมด ทุก message ที่เป็นการเรียกดำเนินการจึงผูกกับ operation จริง (ระบุกำกับด้วย `(operation: ...)` ในไดอะแกรม) ไม่ต้องใช้ business logic step แทนอีกต่อไป
- ชื่อ component ทั้งหมดอ้างอิงตรงจาก [[../high-level-architecture|high-level-architecture]] ไม่มีการตั้งชื่อใหม่

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

- (2026-12-12 รอบบ่าย) เมื่อแชทของคำขอ `completed` ปิด User ที่มีข้อสงสัยเรื่องยอดเงิน/ใบเสร็จหลังปิดงานไม่มีช่องทางในระบบ (ต้องติดต่อนอกระบบ) — ยังไม่กำหนดช่องทางร้องเรียนหลังงานเสร็จ (ดู [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ผลกระทบต่อเอกสารอื่น และ [[../api-spec|api-spec]] คำถามเปิดข้อ 9)
- (2026-12-12 รอบบ่าย) ประเภทขยะที่ยังไม่ระบุราคาเลย (ไม่มีทั้งตัวเลขและข้อความ) ควรยอมให้แสดงในฟอร์มเรียกรถหรือไม่ — ปัจจุบันแสดง "ยังไม่ระบุ" (ดู [[../database-schema|database-schema]] คำถามเปิดข้อ 16)

- ผลกระทบต่อคำขอที่ค้างอยู่ (ทุกสถานะก่อน `completed`) เมื่อบัญชี User ถูกระงับระหว่างทาง — ยังไม่มีคำตอบจากสเปก (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 3 และ [[../database-schema|database-schema]] คำถามเปิดข้อ 2) เอกสารนี้จึงยังไม่ได้วาดเป็น flow ในไดอะแกรม รอการยืนยันจาก user ก่อนเพิ่ม

## Reference

- [[../../01-prototypes/20260820-001-user-pickup-request-journey|User — สร้างและติดตามคำขอเรียกรถซาเล้ง (Pickup Request) Journey]]
- [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign (spec 002)]]
- [[../high-level-architecture|high-level-architecture]]
- [[../api-spec|api-spec]]
- [[../database-schema|database-schema]]
- [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]]
- [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]]
- [[index|detailed-design]]
