# Detailed Design: Admin — ตรวจสอบและจับคู่คำขอ (Request Matching)

> เอกสารนี้ขยาย sequence diagram ระดับ high-level ของ journey นี้ (ดู [[../../01-prototypes/20260820-003-admin-request-matching-journey|Admin — ตรวจสอบและจับคู่คำขอ (Request Matching) Journey]] และ [[../high-level-architecture|high-level-architecture]] หัวข้อ "3. Admin — ตรวจสอบและจับคู่คำขอ") ให้ละเอียดขึ้นเป็นระดับ interaction spec เชิงแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ technology stack ใดๆ** การเลือก stack จริงจะอยู่ในเอกสารแยกต่างหากเมื่อถึงขั้นตอนออกแบบเชิงเทคนิคถัดไป

> **ปรับปรุง 2026-12-10 (Admin-assign เป็นช่องทางหลัก):** แก้ให้ตรงกับ [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] หัวข้อ "ปรับปรุง 2026-12-10" — Admin assign ซาเล้งได้ทันทีจาก `pending_admin_review` (ไม่ต้องเปิดงานเป็น `open_for_saleng` ก่อน), รายชื่อซาเล้งแบ่ง 2 กลุ่ม (ตำบลเดียวกับลูกค้า → นอกตำบล), งานที่ assign ถือว่าซาเล้งรับแล้ว ไม่ต้องรอตอบรับ, Admin กด "✅ Confirm รายการนี้" → `confirmed`, การยกเลิก/ปฏิเสธการจับคู่ทุกกรณีคืนงานเป็น `pending_admin_review` และ **self-pick ปิดไว้ผ่านการตั้งค่าระบบ (เก็บไว้ ไม่ลบ)** — sequence diagram ฉบับเดิม (ที่มีขั้น Admin confirm เปิดงาน + self-pick) ย้ายไปไว้ใน section "พักไว้ (เปิดเมื่อเปิด self-pick)" ด้านล่าง ไม่ได้ลบทิ้ง

> **ปรับปรุง 2026-12-11 (มอบหมาย = ยืนยันทันที + เปลี่ยนซาเล้ง):** แก้ให้ตรงกับระบบที่ใช้งานจริงและ user ยืนยันแล้ว (spec 002 และ api-spec กำลังปรับตามคู่ขนาน) — (1) Admin มอบหมายซาเล้ง (`Request Match.assign`) = **ยืนยันรายการทันที**: คำขอเป็น `confirmed` และ `request_match.match_status = confirmed` ในขั้นเดียว ไม่มีขั้น "✅ Confirm รายการนี้" แยกสำหรับงานที่ Admin มอบหมายอีก ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนซาเล้ง และซาเล้งเห็นที่อยู่/เบอร์ลูกค้าทันที (2) เพิ่ม **"🔄 เปลี่ยนซาเล้ง"** (`Request Match.reassign` — ใหม่) สลับไปซาเล้งคนอื่นในขั้นเดียวแบบ atomic ได้ตลอดจนกว่างานเสร็จ — การจับคู่เดิมเป็น `reassigned` (ไม่นับเป็นสถิติยกเลิก) การจับคู่ใหม่เป็น `confirmed` (3) "ยกเลิกการจับคู่" (`Request Match.release`) ~~ไม่เปลี่ยน~~ *(ปรับปรุง 2026-12-11 — user ตัดสิน 2026-12-11: ไม่นับ)* คืนงานเป็น `pending_admin_review` เหมือนเดิม แต่บนงาน `confirmed` บันทึก `request_match` เป็น `cancelled` (`ended_by = admin`) โดย `cancelled_after_confirm = false` — ไม่นับในสถิติยกเลิกหลังยืนยันของซาเล้ง (4) `pending_match_confirm` เหลือใช้เฉพาะงาน self-pick (ปิดอยู่) และงานเก่า — Admin กด Confirm งานเหล่านี้ได้แม้ซาเล้งยังไม่ตอบรับ (5) ซาเล้งยกเลิกงานที่ Admin มอบหมายเองได้ = ยกเลิก**หลัง confirm** (กำหนดเวลานับจากเวลามอบหมาย และนับสถิติ) จึงควรขอให้ Admin เปลี่ยนซาเล้งแทน — sequence diagram ฉบับ 2026-12-10 (assign → `pending_match_confirm` → Confirm) ย้ายไปเป็น section "superseded — พักไว้" ด้านล่าง ไม่ได้ลบทิ้ง

> **ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] — ใน "🔄 เปลี่ยนซาเล้ง" (`Request Match.reassign`) ระบบเพิ่ม `chat_message` อัตโนมัติ 1 แถวถึงลูกค้า (`sender_role = admin`, `sender_id` = Admin ผู้กด, `auto_message = saleng_changed`) แจ้งชื่อ/เบอร์ติดต่อ/ทะเบียนรถ (ถ้ามี) ของซาเล้งคนใหม่ **ในขั้น atomic เดียวกับการเปลี่ยน** (เปลี่ยนไม่สำเร็จ = ไม่มีข้อความ) แล้ว toast ฝั่ง Admin เป็น "เปลี่ยนเป็น {ชื่อ} แล้ว — แจ้งชื่อและเบอร์ซาเล้งคนใหม่ให้ลูกค้าในแชทแล้ว" — **หลักการแชท:** ไม่มีแชทลูกค้า–ซาเล้ง Admin เป็นคนกลาง; ซาเล้งยังไม่ได้รับข้อความอัตโนมัติ

> **ปรับปรุง 2026-12-12 (ความคืบหน้าของซาเล้ง + ยกเลิกคำขอตามที่ซาเล้งแจ้ง):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน — flow หลักปรับในที่ (เพิ่ม branch): Admin เห็น chip "👀 ซาเล้งยังไม่รับทราบ" / เวลาที่รับทราบ / กำลังไปรับ บนคำขอ `confirmed`; เมื่อซาเล้ง**แจ้งปัญหาหน้างาน** Admin แก้วัน-เวลานัด (`Pickup Request.update_schedule (admin)` — ล้างความคืบหน้า ซาเล้งต้องรับทราบใหม่) หรือ **"ยกเลิกคำขอ (ตามที่ซาเล้งแจ้ง)"** (`Pickup Request.cancel (admin, ตามที่สาเล้งแจ้ง)` — คำขอ `cancelled` + match `cancelled` ไม่นับสถิติ); เปลี่ยนซาเล้ง/ยกเลิกการจับคู่ล้างความคืบหน้าด้วย; ~~กำหนดยกเลิกของซาเล้งนับจากเวลามอบหมาย (สูตร min(6 ชม., …))~~ แทนที่ 2026-12-12 เป็น **เวลาเริ่มรอบนัด − 12 ชม.** ทั้งปฏิเสธ (ก่อนรับทราบ) และยกเลิก (หลังรับทราบ)

> **ปรับปรุง 2026-12-12 (รอบบ่าย — ป้ายซาเล้งตีกลับ / ใบเสร็จเป็นรูป / Admin บันทึกยอดขาย / ปิดแชทงานเสร็จ):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14–16, 18 + Scope ฌ (user stories 19–21, 24) และ [[../api-spec|api-spec]] ฉบับปรับปรุงรอบเดียวกัน — flow หลักปรับในที่: (1) คำขอ `pending_admin_review` ที่ซาเล้งปฏิเสธ/ยกเลิกเองแสดง**ป้าย "🔙 ซาเล้งตีกลับ" + กล่องเหตุผล** (ชนิด/เหตุผล/ชื่อซาเล้ง/เวลา จาก `saleng_return_*`) — ข้อมูลนี้**ถูกล้าง**เมื่อ Admin มอบหมายใหม่ (`Request Match.assign`) หรือ "ยกเลิกการจับคู่" (`Request Match.release`); การเปลี่ยนซาเล้ง/ยกเลิกการจับคู่/ยกเลิกคำขอตามที่ซาเล้งแจ้งโดย Admin **ไม่ใช่การตีกลับ**; (2) ซาเล้งปิดงานด้วย**รูปใบเสร็จ 1 รูป** (`Pickup Request.complete` — ~~`Receipt.create` แบบรายการ~~ ถูกแทนที่) Admin เห็นรูปในการ์ดคำขอ (ใบเสร็จเก่าแสดงเป็นตาราง); (3) เพิ่มไดอะแกรม **"บันทึกยอดขาย"** (`Pickup Request.record_sales` — ไม่บังคับ เฉพาะงาน `completed` หลายรายการ ค่าเรียกเก็บตั้งต้นตามขั้นน้ำหนักรวมจาก `Pickup Fee Setting.read` แก้ได้ ≥ 0 และ ≤ ยอดรวม แก้ไขภายหลังได้ ลูกค้า/ซาเล้งไม่เห็น); (4) แชท Admin↔ลูกค้า และ Admin↔ซาเล้ง**ใช้ได้จนกว่างานเสร็จสิ้น** — งาน `completed` ไม่มีแชท

## ภาพรวม

**(ปรับปรุง 2026-12-11)** Admin เปิดคำขอ `pending_admin_review` แล้วเลือก **Reject** (ระบุเหตุผล → `cancelled`) หรือ **มอบหมายซาเล้ง** จากรายชื่อ 2 กลุ่ม (ตำบลเดียวกับลูกค้า → นอกตำบล เรียงคิวน้อยก่อน เตือนโควตาแต่ override ได้) — การกดมอบหมายถือว่า Admin ตกลงกับซาเล้งนอกระบบแล้ว จึง**ยืนยันรายการทันที** (`confirmed`) หลังจากนั้นจนกว่างานจะเสร็จ Admin ทำได้ 2 อย่าง: **"🔄 เปลี่ยนซาเล้ง"** (สลับคนแบบ atomic ไม่ต้องคืนงานก่อน ไม่นับเป็นสถิติยกเลิกของซาเล้งคนเดิม) หรือ **"ยกเลิกการจับคู่"** (ระบุเหตุผล → คืนงานเป็น `pending_admin_review`) ขั้น "✅ Confirm รายการนี้" เหลือเฉพาะงานที่ยังค้าง `pending_match_confirm` (self-pick เมื่อเปิดใช้ และงานเก่า) — ย่อหน้าถัดไปคือภาพรวมฉบับ 2026-12-10 (superseded — พักไว้)

(ฉบับ 2026-12-10 — superseded) Journey นี้คือจุดศูนย์กลางที่ Admin บังคับใช้ business rule เรื่องการจับคู่งานทั้งหมด **(ปรับปรุง 2026-12-10)**: หลังลูกค้าส่งคำขอ (`pending_admin_review`) Admin เปิดคำขอแล้วเลือกได้ 2 ทาง คือ **Reject** (ระบุเหตุผล → `cancelled`) หรือ **มอบหมายซาเล้งทันที** จากรายชื่อที่ระบบจัดกลุ่ม/เรียงให้ (ซาเล้งตำบลเดียวกับลูกค้าก่อนและเป็นค่าเริ่มต้น แล้วจึงกลุ่ม "นอกตำบล") → `pending_match_confirm` (ถือว่าซาเล้งรับงานแล้ว) → Admin กด "✅ Confirm รายการนี้" → `confirmed` ได้ทันทีโดยไม่ต้องรอซาเล้งตอบรับ หลักการ "Admin confirm เป็นขั้นสุดท้ายเสมอ" ยังคงเดิม ระหว่างทาง Admin ยกเลิกการจับคู่ได้ (ระบุเหตุผล) ซึ่งคืนงานเป็น `pending_admin_review` ให้ assign คนใหม่

เดิม (ก่อน 2026-12-10) journey นี้มีขั้น Admin confirm คำขอเพื่อเปิดงาน (`open_for_saleng`) แล้วเลือกเส้นทาง self-pick หรือ admin-assign แบบ 2 ขั้น — เนื้อหานั้นเก็บไว้ใน section "พักไว้" ท้ายเอกสาร ใช้เป็นข้อมูลอ้างอิงเมื่อเปิด self-pick อีกครั้ง ทุก message ที่เป็นการเรียกดำเนินการพยายามผูกกับ operation จาก [[../api-spec|api-spec]] (บาง operation มีผลลัพธ์ใน api-spec ที่ยังเป็น flow ก่อน 2026-12-10 — ดู note ใต้ไดอะแกรม)

## Actors

- **Admin** — actor หลักของ journey นี้
- **User** — เจ้าของคำขอ (รายละเอียดเต็มดู [[20260820-001-user-pickup-request-detailed-design|User — Pickup Request Detailed Design]])
- **Saleng** — ฝ่ายรับงาน/ถูก assign งาน (รายละเอียดเต็มดู [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]])

## Pre-condition / Post-condition

(ปรับปรุง 2026-12-10, ปรับปรุง 2026-12-11)

- Pre-condition:
  - มีคำขอจาก User อยู่ในสถานะ `pending_admin_review` และยังไม่ผูกกับซาเล้งใด (คำขอใหม่ หรือคำขอที่ถูกยกเลิก/ปฏิเสธการจับคู่แล้วกลับมาสถานะนี้)
  - การตั้งค่าระบบ self-pick = ปิด (ค่าปัจจุบัน) — ถ้าเปิด ดู section "พักไว้"
  - มีซาเล้งที่ "ใช้งานได้" (`approval_status = approved` และ `account_status ≠ suspended`) อย่างน้อย 1 คน จึงจะมอบหมายได้
- Post-condition (สำเร็จ): `pickup_request.status = confirmed`, `request_match.match_status = confirmed` (`match_channel = admin_assign`) **ทันทีที่ Admin กดมอบหมาย** (ปรับปรุง 2026-12-11 — เดิมต้องกด Confirm อีกขั้น) ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนซาเล้ง และซาเล้งเห็นที่อยู่/เบอร์ลูกค้า ภายหลัง Admin เห็นใบเสร็จ (`receipt`) ที่สาเล้งส่งเข้ามาตอนปิดงาน (`completed`) — (ปรับปรุง 2026-12-12 รอบบ่าย) ใบเสร็จใหม่เป็น**รูปถ่าย** (ใบเสร็จเก่าเป็นตาราง) และแชททั้งสองห้องของคำขอนั้นปิด
- Post-condition (บันทึกยอดขาย — ใหม่ 2026-12-12 รอบบ่าย, ไม่บังคับ): คำขอ `completed` มี `sales_record` = {items, total_weight_kg, total_amount, platform_fee_amount, user_received_amount, recorded_by, recorded_by_name, recorded_at} — เขียนทับได้เมื่อแก้ไข; ลูกค้า/ซาเล้งไม่เห็น; สถานะคำขอไม่เปลี่ยน
- Post-condition (เปลี่ยนซาเล้ง — ปรับปรุง 2026-12-11): `pickup_request.status = confirmed` ผูกกับซาเล้งคนใหม่, `request_match` เดิมเป็น `reassigned` (ไม่นับเป็นสถิติปฏิเสธ/ยกเลิกของซาเล้งคนเดิม) และมี `request_match` ใหม่ `confirmed` — ซาเล้งคนเดิมไม่เห็นงานนี้อีก ซาเล้งคนใหม่เห็นงานพร้อมที่อยู่ลูกค้า — ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง): และมี `chat_message` อัตโนมัติ (`auto_message = saleng_changed`) ในแชทคำขอของลูกค้า 1 แถว บอกชื่อ/เบอร์/ทะเบียนซาเล้งคนใหม่
- Post-condition (Reject): `pickup_request.status = cancelled` พร้อม `cancel_reason` (จบ)
- Post-condition (ยกเลิกการจับคู่ — Admin release / ซาเล้งยกเลิกหรือปฏิเสธ): `pickup_request.status` กลับเป็น `pending_admin_review`, field การจับคู่ของคำขอถูกล้าง, (ปรับปรุง 2026-12-12 รอบบ่าย) ถ้าซาเล้งตีกลับเองคำขอมีข้อมูล `saleng_return_*` (ป้าย "🔙 ซาเล้งตีกลับ") ส่วน Admin release ล้างข้อมูลนี้และไม่เขียนใหม่, `request_match` เดิมเป็น `rejected` (ก่อน confirm) หรือ `cancelled` (หลัง confirm — ตั้งแต่ 2026-12-11 งานที่ Admin มอบหมายอยู่ในกรณีนี้เสมอ) — ~~+ `cancelled_after_confirm = true`~~ *(ปรับปรุง 2026-12-11 — user ตัดสิน 2026-12-11: ไม่นับ)*: `cancelled_after_confirm = true` เฉพาะซาเล้งยกเลิกเอง (`cancel_by_saleng`) หลัง confirm; Admin release เป็น `false` เสมอ (`ended_by = admin`) — Admin assign คนใหม่ได้ทันที
- การระงับบัญชี User ที่ Admin ทำได้แยกต่างหากไม่ได้ผูกกับคำขอใดคำขอหนึ่งโดยเฉพาะ (ดู "สมมติฐานและข้อจำกัด")

## Sequence Diagram: Admin มอบหมาย (ยืนยันทันที) และเปลี่ยนซาเล้ง (flow หลัก — ปรับปรุง 2026-12-11)

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor User
    actor Saleng

    Admin->>Core: ดูรายการคำขอ (operation: Pickup Request.list_all)
    Admin->>Core: เปิดการ์ดคำขอสถานะ pending_admin_review (operation: Pickup Request.read (admin))
    Core->>Data: อ่านการตั้งค่าระบบ self-pick
    Note over Core: self-pick ปิด → การ์ดมีเฉพาะปุ่ม Reject + ส่วน "มอบหมายซาเล้ง"
    opt คำขอมีข้อมูลซาเล้งตีกลับ (saleng_return_* — ปรับปรุง 2026-12-12 รอบบ่าย)
        Core-->>Admin: ป้าย "🔙 ซาเล้งตีกลับ" + กล่องเหตุผล ชนิด (ปฏิเสธ/ยกเลิก) เหตุผล ชื่อซาเล้ง เวลา ใช้ประกอบการเลือกคนใหม่
    end
    opt ต้องการสื่อสารกับ User ก่อนตัดสินใจ (แชทได้จนกว่างานเสร็จสิ้น)
        Admin->>Notify: แชทกับ User (operation: Chat Message.send (admin))
        Notify-->>User: ส่งต่อข้อความ (operation: Chat Message.list (user))
        User->>Notify: ตอบกลับ (operation: Chat Message.send (user))
        Notify-->>Admin: ส่งต่อข้อความตอบกลับ (operation: Chat Message.list (admin))
    end
    alt Reject คำขอ
        Admin->>Core: Reject พร้อมเหตุผล (operation: Pickup Request.cancel (admin))
        Note over Admin,Core: ต้องระบุ cancel_reason
        Core->>Data: status = cancelled, cancel_reason, cancelled_by = admin
        Core-->>User: แสดงสถานะยกเลิกพร้อมเหตุผล (จบ)
    else มอบหมายซาเล้ง
        Admin->>Matching: ขอรายชื่อซาเล้งที่มอบหมายได้ (operation: Saleng Account.list)
        Matching->>Data: ดึงซาเล้งที่ approved และ active + งานที่ผูกอยู่ของแต่ละคน
        Matching->>Matching: คำนวณต่อคน: งานในรอบเดียวกับคำขอ และงานค้างรวม (pending_match_confirm + confirmed)
        Matching->>Matching: จัดกลุ่ม (1) ตำบลเดียวกับลูกค้า (2) นอกตำบล แล้วเรียงงานในรอบน้อย→มาก และงานค้างน้อย→มาก
        alt ไม่มีซาเล้งที่ใช้งานได้เลย
            Matching-->>Admin: แจ้งให้ไปอนุมัติซาเล้งก่อน (ยังมอบหมายไม่ได้)
        else ไม่มีซาเล้งในตำบลของลูกค้า
            Matching-->>Admin: เตือน "ยังไม่มีซาเล้งในตำบลนี้" แสดงเฉพาะกลุ่มนอกตำบล
        else มีซาเล้งในตำบล
            Matching-->>Admin: แสดง 2 กลุ่ม เลือกคนแรกของกลุ่มตำบลเดียวกันเป็นค่าเริ่มต้น
        end
        Admin->>Matching: เลือกซาเล้ง (หรือคงค่าเริ่มต้น)
        opt ซาเล้งที่เลือกเกินโควตา (≥ 3 งานในรอบนี้ หรือ ≥ 6 งานค้าง)
            Matching-->>Admin: เตือนคิวเต็ม ปุ่มเปลี่ยนเป็น "มอบหมายแม้คิวเต็ม" (override ได้)
        end
        Admin->>Matching: กดมอบหมาย (operation: Request Match.assign)
        Matching->>Data: ตรวจแบบ atomic ว่าคำขอยังอยู่สถานะที่มอบหมายได้ และยังไม่มี assigned_saleng
        alt คำขอถูกจับคู่/เปลี่ยนสถานะไปแล้ว
            Matching-->>Admin: แจ้ง "คำขอนี้ถูกจับคู่หรือเปลี่ยนสถานะไปแล้ว" (ไม่บันทึก)
        else ยังว่าง
            Matching->>Data: pickup_request status = confirmed, assigned_saleng_*, match_channel = admin_assign, saleng_accepted = true, assigned_at = accepted_at = match_confirmed_at = เวลาปัจจุบัน, บันทึกผู้ review
            Matching->>Data: สร้าง request_match (admin_assign, match_status = confirmed, confirmed_at/by) ในขั้นเดียวกัน
            Matching->>Data: ล้างข้อมูลซาเล้งตีกลับ saleng_return_* เป็นค่าว่าง ในขั้นเดียวกัน (ปรับปรุง 2026-12-12 รอบบ่าย — ป้าย "🔙 ซาเล้งตีกลับ" หายไป)
            Note over Admin,Matching: มอบหมาย = ยืนยันรายการทันที ไม่มีขั้น Confirm แยก
            Core-->>User: progress "ยืนยันแล้ว" + ชื่อ/เบอร์/ทะเบียนซาเล้ง (operation: Pickup Request.read (user))
            Core-->>Saleng: งานใน "งานของฉัน" พร้อมที่อยู่/เบอร์ลูกค้า (operation: Pickup Request.read (saleng))
            Core-->>Admin: chip "👀 ซาเล้งยังไม่รับทราบ" จนกว่าซาเล้งรับทราบ (ปรับปรุง 2026-12-12)
            opt ซาเล้งรับทราบ / กำลังไปรับ (ปรับปรุง 2026-12-12 — รายละเอียดดู journey ที่ 2)
                Saleng->>Core: operation: Pickup Request.acknowledge (saleng) / .mark_on_the_way (saleng)
                Core-->>Admin: แถวความคืบหน้า "ซาเล้งรับทราบงานแล้ว {เวลา}" / "ซาเล้งกำลังไปรับ (กดเมื่อ {เวลา})"
                Core-->>User: ขั้น "กำลังไปรับ" เมื่อซาเล้งกด
            end
            opt Admin คุยกับซาเล้ง (ได้จนกว่างานเสร็จสิ้น — ปรับปรุง 2026-12-12 รอบบ่าย)
                Admin->>Notify: แชท Admin–ซาเล้ง (operation: Saleng Chat Message.send (admin))
                Notify-->>Saleng: ส่งต่อข้อความ
            end
            alt Admin กด "🔄 เปลี่ยนซาเล้ง" (ทำซ้ำได้จนกว่างานเสร็จ)
                Admin->>Matching: ขอรายชื่อซาเล้งคนอื่น (ไม่รวมคนปัจจุบัน)
                alt ไม่มีซาเล้งคนอื่นที่ใช้งานได้
                    Matching-->>Admin: แจ้ง "ไม่มีซาเล้งคนอื่นที่อนุมัติแล้วให้เลือก"
                else มีซาเล้งคนอื่น
                    Matching-->>Admin: แสดง 2 กลุ่มแบบเดียวกับตอนมอบหมาย (ตำบลเดียวกันก่อน)
                    opt คนใหม่เกินโควตา
                        Matching-->>Admin: เตือนคิวเต็ม ปุ่มเปลี่ยนเป็น "เปลี่ยนแม้คิวเต็ม" (override ได้)
                    end
                    Admin->>Matching: เลือกคนใหม่ + เหตุผล (ไม่บังคับ) (operation: Request Match.reassign)
                    Matching->>Data: ตรวจแบบ atomic ว่าคำขอยัง pending_match_confirm หรือ confirmed และซาเล้งปัจจุบันยังเป็นคนเดิม
                    alt สถานะหรือซาเล้งเปลี่ยนไปแล้ว
                        Matching-->>Admin: แจ้ง "คำขอนี้เปลี่ยนสถานะหรือซาเล้งไปแล้ว ลองเปิดใหม่" (ไม่บันทึก)
                    else ยังเป็นคนเดิม
                        Matching->>Data: request_match เดิม = reassigned (ended_by = admin, end_reason, reassigned_at, replaced_by_match_id)
                        Matching->>Data: pickup_request ผูกซาเล้งคนใหม่ status = confirmed + ล้างความคืบหน้าของคนเดิม (2026-12-12) + สร้าง request_match ใหม่ = confirmed (ขั้นเดียวกัน)
                        Matching->>Data: สร้าง chat_message อัตโนมัติถึงลูกค้า (sender_role = admin, auto_message = saleng_changed, ชื่อ/เบอร์/ทะเบียนคนใหม่) ขั้นเดียวกัน (ปรับปรุง 2026-12-11)
                        Matching-->>Admin: toast "เปลี่ยนเป็น {ชื่อ} แล้ว — แจ้งชื่อและเบอร์ซาเล้งคนใหม่ให้ลูกค้าในแชทแล้ว"
                        Core-->>Saleng: ซาเล้งคนเดิมไม่เห็นงานนี้อีก และซาเล้งคนใหม่เห็นงานพร้อมที่อยู่ลูกค้า
                        Core-->>User: เห็นชื่อ/เบอร์/ทะเบียนของซาเล้งคนใหม่
                        Notify-->>User: ข้อความอัตโนมัติในแชทคำขอ + badge ข้อความใหม่ (operation: Chat Message.list (user))
                    end
                end
            else Admin ยกเลิกการจับคู่ (ปรับปรุง 2026-12-11: ไม่นับสถิติซาเล้ง)
                Admin->>Matching: ยกเลิกการจับคู่พร้อมเหตุผล (operation: Request Match.release)
                Matching->>Data: request_match = cancelled, ended_by = admin, cancelled_after_confirm = false (ไม่นับ — ปรับปรุง 2026-12-11 เดิม true), pickup_request กลับเป็น pending_admin_review + ล้าง field การจับคู่ และความคืบหน้า (2026-12-12)
                Matching->>Data: ล้างข้อมูลซาเล้งตีกลับ saleng_return_* และไม่เขียนใหม่ เพราะการยุติโดย Admin ไม่ใช่การตีกลับ (ปรับปรุง 2026-12-12 รอบบ่าย)
                Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่"
                Matching-->>Admin: "เลือกซาเล้งคนใหม่ได้เลย" (วนกลับไปมอบหมายใหม่)
            else Admin แก้วัน-เวลานัดของคำขอ confirmed (ปรับปรุง 2026-12-12)
                Admin->>Core: วัน-เวลานัดใหม่ (operation: Pickup Request.update_schedule (admin))
                Core->>Data: requested_date / time_slot ใหม่ + ล้าง saleng_acknowledged_at, on_the_way_at, site_issue_reason, site_issue_at (เมื่อเปลี่ยนจริง)
                Core-->>Admin: chip "👀 ซาเล้งยังไม่รับทราบ" กลับมา
                Core-->>Saleng: การ์ดกลับเป็น "งานใหม่" ต้องรับทราบใหม่
            else ซาเล้งแจ้งปัญหาหน้างาน (ปรับปรุง 2026-12-12)
                Saleng->>Core: เหตุผล เช่น ลูกค้าไม่อยู่ (operation: Pickup Request.report_site_issue (saleng))
                Core->>Data: site_issue_reason / site_issue_at + saleng_chat_message อัตโนมัติ (auto_message = site_issue)
                Core-->>Admin: chip "⚠️ ซาเล้งแจ้งปัญหา: {เหตุผล}" + กล่องเตือนในการ์ด + ข้อความในแชทซาเล้ง
                alt Admin แก้วัน-เวลานัดหลังติดต่อลูกค้า
                    Admin->>Core: operation: Pickup Request.update_schedule (admin)
                    Core->>Data: นัดใหม่ + ล้างความคืบหน้าทั้ง 4 (ซาเล้งต้องรับทราบใหม่)
                else Admin กด "ยกเลิกคำขอ (ตามที่ซาเล้งแจ้ง)"
                    Note over Admin,Core: cancel_reason เติมให้ "ซาเล้งแจ้งว่า{เหตุผล}" แก้ได้ ห้ามว่าง
                    Admin->>Core: operation: Pickup Request.cancel (admin, ตามที่สาเล้งแจ้ง)
                    Core->>Data: pickup_request = cancelled, cancelled_by = admin + request_match = cancelled, ended_by = admin, cancelled_after_confirm = false (ขั้นเดียว)
                    Core-->>User: แสดงสถานะยกเลิกพร้อมเหตุผล (จบ)
                else ซาเล้งตกลงกับลูกค้าได้
                    Note over Admin,Saleng: ไม่ต้องทำอะไร ซาเล้งปิดงานได้ตามปกติ
                end
            else ซาเล้งปฏิเสธ (ก่อนรับทราบ) / ยกเลิก (หลังรับทราบ) เองภายในกำหนดเวลา (รายละเอียดดู journey ที่ 2)
                Note over Saleng,Matching: นับเป็นการยกเลิกหลัง confirm ทั้งสองแบบ กำหนด = เวลาเริ่มรอบนัด − 12 ชม. (ปรับปรุง 2026-12-12 แทนสูตรนับจากเวลามอบหมาย) ควรขอให้ Admin เปลี่ยนซาเล้งแทน
                Saleng->>Matching: ปฏิเสธ/ยกเลิกพร้อมเหตุผล (operation: Request Match.cancel_by_saleng)
                Matching->>Data: request_match = rejected (ก่อนรับทราบ) หรือ cancelled (หลังรับทราบ), cancelled_after_confirm = true, pickup_request กลับเป็น pending_admin_review + ล้างความคืบหน้า
                Matching->>Data: บันทึกข้อมูลซาเล้งตีกลับ saleng_return_kind (decline/cancel), saleng_return_reason, saleng_return_by, saleng_return_at ในขั้นเดียวกัน (ปรับปรุง 2026-12-12 รอบบ่าย)
                Core-->>Admin: การ์ดคำขอกลับมารอมอบหมาย พร้อมป้าย "🔙 ซาเล้งตีกลับ" + กล่องเหตุผล
                Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่"
            else ซาเล้งไปรับซื้อสำเร็จ
                Saleng->>Core: ปิดงาน + รูปใบเสร็จ 1 รูปในขั้นตอนเดียว (operation: Pickup Request.complete — ปรับปรุง 2026-12-12 รอบบ่าย แทน Receipt.create แบบรายการ)
                alt ใบเสร็จใหม่ (รูปถ่าย)
                    Core-->>Admin: แสดงรูปใบเสร็จในการ์ดคำขอ + ปุ่ม "บันทึกยอดขาย" (operation: Receipt.read (admin) / Receipt.list (admin))
                else ใบเสร็จเก่า (แบบรายการ)
                    Core-->>Admin: แสดงตารางรายการ/ยอดรวม/ค่าเรียกเก็บ/ยอดที่ลูกค้าได้รับตามเดิม
                end
                Note over Admin,Saleng: งาน completed ไม่มีแชททั้งห้องลูกค้าและห้องซาเล้ง — Admin บันทึกยอดขายได้ภายหลัง (ดูไดอะแกรม "บันทึกยอดขาย") (จบ)
            end
        end
    end
```

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-11): Request Match.assign → pickup_request confirmed + request_match confirmed ทันที, Request Match.reassign (ใหม่) → match เดิม reassigned + match ใหม่ confirmed ในขั้นเดียว, release คืนงานเหมือนเดิมแต่ cancelled_after_confirm = false เสมอ (user ตัดสิน 2026-12-11: ไม่นับ) — api-spec กำลังปรับตามคู่ขนาน ถ้าชื่อ/ผลลัพธ์ของ operation ในฉบับใหม่ต่างจากนี้ให้ตามมาแก้ -->

### Sequence Diagram: งานที่ยังค้าง `pending_match_confirm` (self-pick / งานเก่า — ปรับปรุง 2026-12-11)

ใช้เฉพาะงานที่ซาเล้งกดรับเอง (เมื่อเปิด self-pick) และงาน admin-assign เก่าที่สร้างก่อน 2026-12-11 ซึ่งยังไม่ถูก confirm — งานที่มอบหมายใหม่จะไม่ผ่านสถานะนี้

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    actor User
    actor Saleng

    Admin->>Core: เปิดการ์ดคำขอสถานะ pending_match_confirm (operation: Pickup Request.read (admin))
    Core-->>Admin: ปุ่ม "✅ Confirm รายการนี้" + "🔄 เปลี่ยนซาเล้ง" + "ยกเลิกการจับคู่"
    alt Admin กด "✅ Confirm รายการนี้" (กดได้แม้ซาเล้งยังไม่ตอบรับ)
        Admin->>Matching: confirm (operation: Request Match.confirm)
        Matching->>Data: status = confirmed, match_confirmed_at และถ้ายังไม่ตอบรับ ตั้ง saleng_accepted = true, accepted_at = เวลาปัจจุบัน
        Matching->>Data: request_match = confirmed (confirmed_at/by)
        Core-->>User: progress "ยืนยันแล้ว" + ข้อมูลซาเล้ง (operation: Pickup Request.read (user))
        Core-->>Saleng: แสดงที่อยู่/เบอร์ลูกค้า (operation: Pickup Request.read (saleng))
    else Admin กด "🔄 เปลี่ยนซาเล้ง"
        Admin->>Matching: เลือกคนใหม่ + เหตุผล (ไม่บังคับ) (operation: Request Match.reassign)
        Matching->>Data: request_match เดิม = reassigned, pickup_request ผูกคนใหม่ status = confirmed, request_match ใหม่ = confirmed
        Matching->>Data: chat_message อัตโนมัติถึงลูกค้า (auto_message = saleng_changed) ขั้นเดียวกัน (ปรับปรุง 2026-12-11)
        Core-->>User: ข้อความแจ้งชื่อ/เบอร์/ทะเบียนซาเล้งคนใหม่ในแชทคำขอ
    else Admin ยกเลิกการจับคู่ก่อน confirm
        Admin->>Matching: ยกเลิกการจับคู่พร้อมเหตุผล (operation: Request Match.release)
        Matching->>Data: request_match = rejected (ended_by = admin), pickup_request กลับเป็น pending_admin_review (หรือ open_for_saleng เมื่อเปิด self-pick) + ล้าง saleng_return_* (ปรับปรุง 2026-12-12 รอบบ่าย)
    else ซาเล้งยกเลิก/ปฏิเสธก่อน confirm (ยกเลิกได้อิสระ)
        Saleng->>Matching: ยกเลิก/ปฏิเสธพร้อมเหตุผล (operation: Request Match.cancel_by_saleng / decline_assignment สำหรับงานเก่า)
        Matching->>Data: request_match = cancelled (ไม่นับ cancelled_after_confirm), pickup_request กลับเป็น pending_admin_review + บันทึก saleng_return_* (ปรับปรุง 2026-12-12 รอบบ่าย)
        Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่"
    end
```

### สรุป Business Rule / Validation ต่อ step (flow หลัก — ปรับปรุง 2026-12-11)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| การ์ดคำขอ `pending_admin_review` | การตั้งค่าระบบ self-pick | ปิด: มีเฉพาะ Reject + ส่วนมอบหมายซาเล้ง | เปิด: มีปุ่ม "เปิดให้ซาเล้งรับเอง" เพิ่ม | spec 002 Scope ข |
| Reject คำขอ | ต้องระบุเหตุผล (`cancel_reason`) | `cancelled` (จบ) | ยังไม่บันทึก | spec 001 Business rules; api-spec `Pickup Request.cancel (admin)` |
| ดึง/จัดกลุ่ม/เรียงรายชื่อซาเล้ง | เฉพาะ `approved` + `active`; กลุ่ม 1 ตำบลเดียวกับลูกค้า (ค่าเริ่มต้น = คนแรก) กลุ่ม 2 นอกตำบล; ในกลุ่มเรียงงานในรอบ แล้วงานค้าง น้อย→มาก | แสดงรายชื่อให้เลือก | ไม่มีเลย: แจ้งให้อนุมัติซาเล้งก่อน — ไม่มีในตำบล: เตือนและแสดงเฉพาะนอกตำบล | spec 002 ข้อ 1, ข้อ 3; api-spec `Saleng Account.list` |
| ตรวจโควตา (ทั้งตอนมอบหมายและเปลี่ยนซาเล้ง) | ≤ 3 งานต่อรอบ และ ≤ 6 งานค้างรวม | ดำเนินการตามปกติ | เตือนคิวเต็ม แต่ Admin override ได้ ("มอบหมายแม้คิวเต็ม" / "เปลี่ยนแม้คิวเต็ม") | spec 002 ข้อ 3–4 |
| กดมอบหมาย (atomic) | คำขอยังอยู่สถานะที่มอบหมายได้ (`pending_admin_review` หรือ `open_for_saleng` เมื่อเปิด self-pick) และยังไม่มี `assigned_saleng_id` | **`confirmed` ทันที** + `request_match` `confirmed`; `saleng_accepted = true`, `assigned_at = accepted_at = match_confirmed_at` = เวลามอบหมาย; ลูกค้าเห็นข้อมูลซาเล้ง ซาเล้งเห็นที่อยู่ลูกค้า | แจ้ง "ถูกจับคู่หรือเปลี่ยนสถานะไปแล้ว" ไม่บันทึก | spec 002 (ปรับปรุง 2026-12-11); api-spec `Request Match.assign` |
| "🔄 เปลี่ยนซาเล้ง" (atomic) | คำขอยัง `pending_match_confirm` หรือ `confirmed` (ยังไม่ `completed`) และซาเล้งปัจจุบันยังเป็นคนเดิม; รายชื่อไม่รวมคนปัจจุบัน; เหตุผลไม่บังคับ (ค่าเริ่มต้น "Admin เปลี่ยนซาเล้ง") | match เดิม `reassigned` (ไม่นับสถิติยกเลิก) + match ใหม่ `confirmed` + คำขอ `confirmed` ผูกคนใหม่ (เวลามอบหมายใหม่ = เวลาเปลี่ยน) ในขั้นเดียว — ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง): + `chat_message` อัตโนมัติ 1 แถวถึงลูกค้า (`auto_message = saleng_changed`, ชื่อ/เบอร์/ทะเบียนถ้ามี) ในขั้นเดียวกัน, toast "เปลี่ยนเป็น {ชื่อ} แล้ว — แจ้งชื่อและเบอร์ซาเล้งคนใหม่ให้ลูกค้าในแชทแล้ว" | แจ้ง "คำขอนี้เปลี่ยนสถานะหรือซาเล้งไปแล้ว ลองเปิดใหม่" ไม่บันทึก (และไม่มีข้อความอัตโนมัติ); ไม่มีคนอื่นให้เลือก → แจ้งและไม่มีปุ่มเปลี่ยน | spec 002 (ปรับปรุง 2026-12-11); api-spec `Request Match.reassign` |
| Admin ยกเลิกการจับคู่ | ต้องระบุเหตุผล | ก่อน confirm (`pending_match_confirm`): `rejected`; หลัง confirm (รวมงานที่ Admin มอบหมายทั้งหมด): `cancelled` ~~+ `cancelled_after_confirm = true`~~ — ปรับปรุง 2026-12-11 (user ตัดสิน 2026-12-11: ไม่นับ): `ended_by = admin`, `cancelled_after_confirm = false` ทั้งสองกรณี ไม่นับสถิติยกเลิกหลังยืนยัน; คำขอกลับเป็น `pending_admin_review` | ยังไม่บันทึก | spec 002 ข้อ 2, ข้อ 5; api-spec `Request Match.release` |
| "✅ Confirm รายการนี้" | เฉพาะคำขอ `pending_match_confirm` (self-pick / งานเก่า) — **กดได้แม้ซาเล้งยังไม่ตอบรับ** (ถือว่าตกลงกับซาเล้งแล้ว ตั้ง `saleng_accepted = true`, `accepted_at` = เวลา confirm) | `confirmed` | — (งานที่มอบหมายใหม่ไม่มีปุ่มนี้เพราะ `confirmed` แล้ว) | spec 002 ข้อ 2; api-spec `Request Match.confirm` |
| ซาเล้งยกเลิกเอง | ต้องระบุเหตุผล; `pending_match_confirm` ยกเลิกได้อิสระ; `confirmed` (รวมงานที่ Admin มอบหมาย) ได้ถึง ~~กำหนดเวลาตามสูตร โดย `accepted_at` = เวลามอบหมาย~~ **เวลาเริ่มรอบนัด − 12 ชม.** (แทนที่ 2026-12-12) — ก่อนรับทราบเรียกว่า "ปฏิเสธงาน" (match `rejected`) หลังรับทราบ "ยกเลิกงาน" (match `cancelled`) | คำขอกลับเป็น `pending_admin_review`; หลัง confirm นับ `cancelled_after_confirm = true` | เลยกำหนด: ต้องขอผ่าน Admin ทางแชท (ทางที่แนะนำคือให้ Admin เปลี่ยนซาเล้ง) | spec 002 ข้อ 5; api-spec `Request Match.cancel_by_saleng` |
| ความคืบหน้าของซาเล้ง (ใหม่ 2026-12-12) | คำขอ `confirmed` | chip "👀 ซาเล้งยังไม่รับทราบ" (ว่าง `saleng_acknowledged_at`) / แถว "รับทราบงานแล้ว {เวลา}" / "กำลังไปรับ (กดเมื่อ {เวลา})" | — | spec 002; api-spec `Pickup Request.acknowledge` / `.mark_on_the_way` |
| แก้วัน-เวลานัดคำขอ `confirmed` (ใหม่ 2026-12-12) | วัน-เวลาเปลี่ยนจริง | บันทึกนัดใหม่ + ล้างความคืบหน้าทั้ง 4 ในขั้นเดียว ซาเล้งต้องรับทราบใหม่ | ไม่เปลี่ยนจริง: ไม่ล้าง | api-spec `Pickup Request.update_schedule (admin)` |
| ซาเล้งแจ้งปัญหาหน้างาน (ใหม่ 2026-12-12) | มี `site_issue_reason` บนคำขอ `confirmed` | chip เตือนบนหัวการ์ด + กล่อง "⚠️ ซาเล้งแจ้งปัญหาหน้างาน: {เหตุผล} {เวลา} — ติดต่อลูกค้า แล้วแก้วัน-เวลานัด (ด้านบน) หรือยกเลิกคำขอ" + ปุ่ม "ยกเลิกคำขอ (ตามที่ซาเล้งแจ้ง)" | — | api-spec `Pickup Request.report_site_issue (saleng)` |
| "ยกเลิกคำขอ (ตามที่ซาเล้งแจ้ง)" (ใหม่ 2026-12-12) | คำขอ `confirmed` + มี `site_issue_reason`; เหตุผลห้ามว่าง (เติมให้ "ซาเล้งแจ้งว่า…") | คำขอ `cancelled` + match `cancelled` (`ended_by = admin`, `cancelled_after_confirm = false` ไม่นับสถิติซาเล้ง) ในขั้นเดียว | ยังไม่บันทึก | api-spec `Pickup Request.cancel (admin, ตามที่สาเล้งแจ้ง)` |
| Admin ดูใบเสร็จ | เกิดหลังซาเล้งปิดงาน + ส่งใบเสร็จสำเร็จเท่านั้น | บันทึกเป็นประวัติธุรกรรม — (ปรับปรุง 2026-12-12 รอบบ่าย) ใบเสร็จใหม่แสดงเป็นรูป ใบเสร็จเก่าแสดงเป็นตาราง; ใบเสร็จแก้/ลบไม่ได้ | — | spec 001 Business rules; spec 002 Business rule 14; api-spec `Receipt.read (admin)` / `.list (admin)` |
| ป้าย "🔙 ซาเล้งตีกลับ" (ใหม่ 2026-12-12 รอบบ่าย) | คำขอมี `saleng_return_kind` (เขียนโดย `cancel_by_saleng` / `decline_assignment` เท่านั้น) | แสดงป้าย + กล่องเหตุผล (ชนิด ปฏิเสธ/ยกเลิก, เหตุผล, ชื่อซาเล้ง, เวลา) | ไม่มีข้อมูล: ไม่แสดงป้าย — `reassign` / `release` / ยกเลิกคำขอตามที่ซาเล้งแจ้ง ไม่ใช่การตีกลับ (ไม่เขียน) | spec 002 Business rule 16 / user story 21; api-spec ข้อมูลซาเล้งตีกลับ (Request Match) |
| ล้างข้อมูลตีกลับ (ใหม่ 2026-12-12 รอบบ่าย) | Admin มอบหมายใหม่ (`assign` / `reassign` ใช้ชุดค่าเดียวกัน) หรือ "ยกเลิกการจับคู่" (`release`) | `saleng_return_*` ทั้ง 4 field เป็นค่าว่างในขั้นตอนเดียวกับการกระทำนั้น ป้ายหายไป | — | spec 002 Business rule 16; api-spec `Request Match.assign` / `.release` |
| แชทกับลูกค้า / ซาเล้ง (ใหม่ 2026-12-12 รอบบ่าย) | คำขอยังไม่ `completed` | ส่งข้อความได้ตามปกติ | งาน `completed`: ไม่มีแชททั้งสองห้อง ส่งข้อความไม่ได้ (ปัจจุบันบังคับฝั่งการใช้งาน) | spec 002 Business rule 18; api-spec `Chat Message.send (admin)` / `Saleng Chat Message.send (admin)` |

## Sequence Diagram: Admin บันทึกยอดขายจากรูปใบเสร็จ (ใหม่ 2026-12-12 รอบบ่าย)

ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rule 15 / user story 20 และ [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] ข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย) — **ไม่บังคับ** งานเสร็จสิ้นที่ไม่มียอดขายบันทึกถือว่าปกติ

- Pre-condition: Admin เข้าสู่ระบบแล้ว คำขอ `status = completed` และมีใบเสร็จ (รูป) แล้ว
- Post-condition (บันทึกสำเร็จ): `pickup_request.sales_record` ถูกสร้างหรือเขียนทับทั้งกลุ่ม พร้อมผู้บันทึกและเวลา — สถานะคำขอไม่เปลี่ยน ลูกค้า/ซาเล้งไม่เห็น
- Post-condition (ยกเลิก/ไม่ผ่าน validation): `sales_record` เดิม (ถ้ามี) ไม่เปลี่ยน

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Data as Data Store

    Admin->>Core: เปิดการ์ดคำขอ completed (operation: Pickup Request.read (admin))
    Core-->>Admin: รูปใบเสร็จ + ยอดขายที่บันทึกไว้ (ถ้ามี) + ปุ่ม "บันทึกยอดขาย" หรือ "แก้ไขยอดขาย"
    opt Admin ต้องการบันทึก/แก้ยอดขาย (ไม่บังคับ)
        Core->>Data: อ่านขั้นค่าเรียกเก็บปัจจุบัน (operation: Pickup Fee Setting.read)
        alt ยังไม่มีการตั้งค่า
            Data-->>Core: ค่าเริ่มต้น 10 / 30 กก. → 20 / 10 / 5 บาท
        else มีค่าที่ Admin ตั้งไว้
            Data-->>Core: low_kg, high_kg, fee_low, fee_mid, fee_high
        end
        Admin->>Core: กรอกรายการตามรูปใบเสร็จ (ประเภทขยะ, น้ำหนัก กก., ยอดเงิน บาท) อย่างน้อย 1 รายการ
        Core-->>Admin: รวมน้ำหนักรวม/ยอดรวม และเสนอค่าเรียกเก็บตั้งต้นตามขั้นของน้ำหนักรวม
        opt Admin แก้ค่าเรียกเก็บเอง
            Admin->>Core: ค่าเรียกเก็บใหม่
        end
        Core-->>Admin: ยอดที่ลูกค้าได้รับ = ยอดรวม − ค่าเรียกเก็บ
        Admin->>Core: กดบันทึก (operation: Pickup Request.record_sales)
        alt คำขอไม่ใช่ completed หรือไม่มีรายการเลย
            Core-->>Admin: ปฏิเสธ ไม่บันทึก
        else ค่าเรียกเก็บติดลบ หรือเกินยอดรวม
            Core-->>Admin: แจ้งให้แก้ค่าเรียกเก็บ ไม่บันทึก
        else ผ่าน
            Core->>Data: sales_record = items, total_weight_kg, total_amount, platform_fee_amount, user_received_amount, recorded_by, recorded_by_name, recorded_at (เขียนทับทั้งกลุ่มถ้ามีอยู่แล้ว)
            Core-->>Admin: แสดงยอดขายที่บันทึก ในการ์ดคำขอ
            Note over Admin,Data: ลูกค้าและซาเล้งไม่เห็น sales_record — ยอดที่บันทึกแล้วไม่เปลี่ยนเมื่อ Admin แก้ขั้นค่าเรียกเก็บภายหลัง
        end
    end
```

<!-- ผูกกับ api-spec (2026-12-12 รอบบ่าย): Pickup Request.record_sales (admin), Pickup Fee Setting.read -->

### สรุป Business Rule / Validation ต่อ step (บันทึกยอดขาย — ใหม่ 2026-12-12 รอบบ่าย)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| เปิดบันทึกยอดขาย | คำขอ `completed` เท่านั้น; การบันทึกไม่บังคับ | แสดงฟอร์มบันทึก/แก้ไข | คำขอสถานะอื่น: ไม่มีปุ่ม / `record_sales` ปฏิเสธ | spec 002 Business rule 15; api-spec `Pickup Request.record_sales` |
| รายการยอดขาย | ≥ 1 รายการ แต่ละรายการมีประเภทขยะ น้ำหนัก (กก.) ยอดเงิน (บาท) | ระบบรวม `total_weight_kg` / `total_amount` | ไม่มีรายการ: ไม่บันทึก | spec 002 Business rule 15; api-spec `Pickup Request.record_sales` |
| ค่าเรียกเก็บตั้งต้น | อ่าน `Pickup Fee Setting` ปัจจุบัน (ไม่มี = ค่าเริ่มต้น) แล้วเลือกขั้นตามน้ำหนักรวม: < `low_kg` = `fee_low`, `low_kg`–`high_kg` (รวมทั้งสองค่า) = `fee_mid`, > `high_kg` = `fee_high` | เติมค่าตั้งต้นให้ Admin แก้ได้ | — | spec 001 ข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย); api-spec `Pickup Fee Setting.read`; database-schema `pickup_fee_setting` |
| ค่าเรียกเก็บที่บันทึก | `0 ≤ platform_fee_amount ≤ total_amount` | `user_received_amount = total_amount − platform_fee_amount` บันทึกพร้อม `recorded_by` / `recorded_by_name` / `recorded_at` | ติดลบหรือเกินยอดรวม: ปฏิเสธ ไม่บันทึก | spec 002 Business rule 15; api-spec `Pickup Request.record_sales` |
| แก้ไขยอดขายภายหลัง | เรียก `record_sales` ซ้ำบนคำขอเดิม | เขียนทับทั้งกลุ่ม + อัปเดตผู้บันทึก/เวลา | — | spec 002 Business rule 15 |
| ผลของการแก้ขั้นค่าเรียกเก็บภายหลัง | — | ยอดที่บันทึกแล้วไม่เปลี่ยน (ค่าตั้งต้นมีผลเฉพาะตอนกรอก) | — | spec 001 user story 28; spec 002 Business rule 15 |
| การมองเห็น | — | Admin เห็นใน `read (admin)` / `list_all` | ลูกค้า/ซาเล้ง: ไม่ส่ง `sales_record` ให้ (เห็นเฉพาะรูปใบเสร็จ) | spec 002 Business rule 15; api-spec หมายเหตุ Pickup Request |

## Sequence Diagram ฉบับ 2026-12-10 — superseded (พักไว้)

> **superseded (ปรับปรุง 2026-12-11):** ไดอะแกรมและตารางใน section นี้คือ flow ฉบับ 2026-12-10 ที่การมอบหมายพาคำขอไป `pending_match_confirm` แล้ว Admin ต้องกด "✅ Confirm รายการนี้" อีกขั้น — ถูกแทนด้วย flow หลักด้านบน (มอบหมาย = `confirmed` ทันที + เปลี่ยนซาเล้ง) คงไว้เป็นประวัติการตัดสินใจ ส่วนที่ยังใช้ได้คือกติการายชื่อ/โควตา และการ Confirm/ยกเลิกของงานที่ยังค้าง `pending_match_confirm` (ดูไดอะแกรม self-pick / งานเก่าด้านบน)

### Sequence Diagram: Admin assign และ Confirm รายการนี้ (ฉบับ 2026-12-10 — superseded)

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor User
    actor Saleng

    Admin->>Core: ดูรายการคำขอ (operation: Pickup Request.list_all)
    Admin->>Core: เปิดการ์ดคำขอสถานะ pending_admin_review (operation: Pickup Request.read (admin))
    Core->>Data: อ่านการตั้งค่าระบบ self-pick
    Note over Core: self-pick ปิด → การ์ดมีเฉพาะปุ่ม Reject + ส่วน "มอบหมายซาเล้ง"<br/>(ปุ่ม "เปิดให้ซาเล้งรับเอง" แสดงเฉพาะเมื่อเปิด self-pick)
    opt ต้องการสื่อสารกับ User ก่อนตัดสินใจ
        Admin->>Notify: แชทกับ User (operation: Chat Message.send (admin))
        Notify-->>User: ส่งต่อข้อความ (operation: Chat Message.list (user))
        User->>Notify: ตอบกลับ (operation: Chat Message.send (user))
        Notify-->>Admin: ส่งต่อข้อความตอบกลับ (operation: Chat Message.list (admin))
    end
    alt Reject คำขอ
        Admin->>Core: Reject พร้อมเหตุผล (operation: Pickup Request.cancel (admin))
        Note over Admin,Core: ต้องระบุ cancel_reason
        Core->>Data: status = cancelled, cancel_reason, cancelled_by = admin
        Core-->>User: แสดงสถานะยกเลิกพร้อมเหตุผล (จบ)
    else มอบหมายซาเล้ง
        Admin->>Matching: ขอรายชื่อซาเล้งที่มอบหมายได้ (operation: Saleng Account.list)
        Matching->>Data: ดึงซาเล้งที่ approved และไม่ suspended + งานที่ผูกอยู่ของแต่ละคน
        Matching->>Matching: คำนวณต่อคน: งานในรอบเดียวกับคำขอ (requested_date + time_slot) และงานค้างรวม (pending_match_confirm + confirmed)
        Matching->>Matching: จัดกลุ่ม: (1) ตำบลเดียวกับลูกค้า (service_sub_districts มี sub_district ของคำขอ) (2) "นอกตำบล" — ภายในกลุ่มเรียงงานในรอบน้อย→มาก แล้วงานค้างน้อย→มาก
        alt ไม่มีซาเล้งที่ใช้งานได้เลย
            Matching-->>Admin: แจ้งให้ไปอนุมัติซาเล้งก่อน (ยังมอบหมายไม่ได้)
        else ไม่มีซาเล้งในตำบลของลูกค้า
            Matching-->>Admin: เตือน "ยังไม่มีซาเล้งในตำบลนี้" แสดงเฉพาะกลุ่มนอกตำบล (แสดงตำบลที่แต่ละคนรับ)
        else มีซาเล้งในตำบล
            Matching-->>Admin: แสดง 2 กลุ่ม เลือกคนแรกของกลุ่มตำบลเดียวกันไว้เป็นค่าเริ่มต้น (กลุ่มนอกตำบลแสดงตำบลที่แต่ละคนรับ)
        end
        Admin->>Matching: เลือกซาเล้ง (หรือคงค่าเริ่มต้น)
        opt ซาเล้งที่เลือกเกินโควตา (≥ 3 งานในรอบนี้ หรือ ≥ 6 งานค้าง)
            Matching-->>Admin: เตือนคิวเต็ม ปุ่มเปลี่ยนเป็น "มอบหมายแม้คิวเต็ม"
            Note over Admin,Matching: Admin override ได้ (ควรคุยกับซาเล้งก่อน)
        end
        Admin->>Matching: กดมอบหมาย (operation: Request Match.assign)
        Matching->>Data: ตรวจแบบ atomic: คำขอยังอยู่สถานะที่มอบหมายได้ และยังไม่มี assigned_saleng
        alt คำขอถูกจับคู่/เปลี่ยนสถานะไปแล้ว
            Matching-->>Admin: แจ้ง "คำขอนี้ถูกจับคู่หรือเปลี่ยนสถานะไปแล้ว" (ไม่บันทึก)
        else ยังว่าง
            Matching->>Data: pickup_request: status = pending_match_confirm, assigned_saleng_* , match_channel = admin_assign, saleng_accepted = true, assigned_at = accepted_at = เวลาปัจจุบัน, บันทึกผู้ review
            Matching->>Data: สร้าง request_match (match_channel = admin_assign, match_status = pending_admin_confirm_user)
            Matching-->>Saleng: งานปรากฏใน "งานของฉัน" (operation: Request Match.read)
            Core-->>User: progress ขั้น "จับคู่ซาเล้ง"
            opt Admin ต้องการคุยกับซาเล้งก่อน confirm
                Admin->>Notify: แชท Admin–ซาเล้ง (operation: Saleng Chat Message.send (admin))
                Notify-->>Saleng: ส่งต่อข้อความ
            end
            alt Admin กด "✅ Confirm รายการนี้"
                Admin->>Matching: confirm (operation: Request Match.confirm)
                Matching->>Data: pickup_request.status = confirmed, match_confirmed_at, request_match.match_status = confirmed, confirmed_at/by
                Core-->>User: progress "ยืนยันแล้ว" + ชื่อ/เบอร์/ทะเบียนซาเล้ง (operation: Pickup Request.read (user))
                Core-->>Saleng: แสดงที่อยู่/เบอร์ลูกค้า (operation: Pickup Request.read (saleng))
            else Admin ยกเลิกการจับคู่ (ก่อน confirm)
                Admin->>Matching: ยกเลิกการจับคู่พร้อมเหตุผล (operation: Request Match.release)
                Matching->>Data: request_match = rejected (ended_by = admin, end_reason), pickup_request กลับเป็น pending_admin_review + ล้าง field การจับคู่
                Matching-->>Admin: "เลือกซาเล้งคนใหม่ได้เลย" (วนกลับไปมอบหมายใหม่)
            else ซาเล้งยกเลิก/ปฏิเสธ (ก่อน confirm — ยกเลิกได้อิสระ)
                Saleng->>Matching: ยกเลิกพร้อมเหตุผล (operation: Request Match.cancel_by_saleng)
                Matching->>Data: request_match = cancelled (ended_by = saleng), pickup_request กลับเป็น pending_admin_review + ล้าง field การจับคู่
                Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่"
            end
            opt หลัง confirm — Admin ยกเลิกการจับคู่ (เช่น ซาเล้งขอยกเลิกผ่านแชทหลังเลยกำหนด)
                Admin->>Matching: ยกเลิกการจับคู่พร้อมเหตุผล (operation: Request Match.release)
                Matching->>Data: request_match = cancelled, ended_by = admin, cancelled_after_confirm = false (ปรับปรุง 2026-12-11 ไม่นับ — เดิม true), pickup_request กลับเป็น pending_admin_review + ล้าง field การจับคู่ (รวม match_confirmed_at)
                Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่"
            end
            Note over Saleng,User: สาเล้งไปรับซื้อ ปิดงานพร้อมส่งใบเสร็จ (รายละเอียดดู journey ที่ 2)
            Saleng->>Core: ปิดงาน + ส่งใบเสร็จ (operation: Pickup Request.complete + Receipt.create)
            Core-->>Admin: แสดงใบเสร็จ (operation: Receipt.read (admin) / Receipt.list (admin)) (จบ)
        end
    end
```

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-10): Request Match.assign รับจาก pending_admin_review (หรือ open_for_saleng) → pending_admin_confirm_user / saleng_accepted = true, Request Match.list_assign_candidates คืน 2 กลุ่ม, release / cancel_by_saleng / decline_assignment คืนงานเป็น pending_admin_review — การตั้งค่าเปิด/ปิด self-pick ยังไม่มี operation (คำถามเปิดใน database-schema ข้อ 14) -->

### สรุป Business Rule / Validation ต่อ step (ฉบับ 2026-12-10 — superseded)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| การ์ดคำขอ `pending_admin_review` | การตั้งค่าระบบ self-pick | ปิด: มีเฉพาะ Reject + ส่วนมอบหมายซาเล้ง | เปิด: มีปุ่ม "เปิดให้ซาเล้งรับเอง" เพิ่ม (ดู section พักไว้) | spec 002 Scope ข (Self-pick ปิดไว้ชั่วคราว) |
| Reject คำขอ | ต้องระบุเหตุผล (`cancel_reason`) | `cancelled` (จบ) | ยังไม่บันทึก | spec 001 Business rules (Admin cancel); spec 002 ข้อ 2 ("cancelled ได้ตาม rule ของ requirement หลัก"); api-spec `Pickup Request.cancel (admin)` |
| ดึงรายชื่อซาเล้งที่มอบหมายได้ | เฉพาะ `approval_status = approved` และ `account_status ≠ suspended` | แสดงในรายชื่อ | ไม่แสดง; ถ้าไม่มีเลย แจ้งให้อนุมัติซาเล้งก่อน | spec 002 ข้อ 1 ("สาเล้งที่ไม่ได้อยู่สถานะ approved ... รับงานไม่ได้"), ข้อ 3; api-spec `Saleng Account.list` |
| จัดกลุ่มรายชื่อ | ตำบลที่ซาเล้งลงทะเบียนมี `sub_district` ของคำขอหรือไม่ | กลุ่ม 1 "ตำบลเดียวกับลูกค้า" — แสดงก่อน และคนแรกเป็นค่าเริ่มต้น | กลุ่ม 2 "นอกตำบล" — แสดงตำบลที่แต่ละคนรับ | spec 002 ข้อ 3 |
| เรียงลำดับภายในกลุ่ม | (1) จำนวนงานในรอบเดียวกับคำขอ น้อย→มาก (2) จำนวนงานค้าง น้อย→มาก | คนคิวว่างกว่าขึ้นก่อน | — | spec 002 ข้อ 3 |
| ไม่มีซาเล้งในตำบลของลูกค้า | กลุ่ม 1 ว่าง | — | แสดงคำเตือน และแสดงเฉพาะกลุ่มนอกตำบล | spec 002 ข้อ 3, Scope ข |
| ตรวจโควตาของซาเล้งที่เลือก | ≤ 3 งานต่อรอบ (วันเดียวกัน + ช่วงเวลาเดียวกัน) และ ≤ 6 งานค้างรวม (`pending_match_confirm` + `confirmed`) | มอบหมายตามปกติ | แสดงคำเตือนคิวเต็ม แต่ Admin **override ได้** ("มอบหมายแม้คิวเต็ม") | spec 002 ข้อ 3–4; api-spec `Request Match.assign` (ยืนยัน override) |
| กดมอบหมาย (atomic) | คำขอยังอยู่สถานะที่มอบหมายได้ (`pending_admin_review`; หรือ `open_for_saleng` เมื่อเปิด self-pick) และยังไม่มี `assigned_saleng_id` | `pending_match_confirm`, `match_channel = admin_assign`, ถือว่าซาเล้งรับแล้ว (`saleng_accepted = true`, `accepted_at` = เวลา assign), `request_match.match_status = pending_admin_confirm_user` | แจ้ง "ถูกจับคู่หรือเปลี่ยนสถานะไปแล้ว" ไม่บันทึก | spec 002 ข้อ 1 (คำขอ 1 รายการผูกได้ 1 สาเล้ง), ข้อ 3 (ไม่ต้องรอตอบรับ), ข้อ 5 (เวลาที่กดรับ = เวลา assign); api-spec `Request Match.assign` |
| "✅ Confirm รายการนี้" | คำขอ `pending_match_confirm` และซาเล้งรับแล้ว (`saleng_accepted = true` — งาน admin-assign เป็นจริงทันที) | `confirmed`; ลูกค้าเห็นข้อมูลซาเล้ง ซาเล้งเห็นที่อยู่/เบอร์ลูกค้า | ปุ่มกดไม่ได้ (เฉพาะงานเก่าที่ยังรอตอบรับ) | spec 002 ข้อ 2, Scope ค; api-spec `Request Match.confirm` |
| Admin ยกเลิกการจับคู่ | ต้องระบุเหตุผล | ก่อน confirm: `request_match = rejected`; หลัง confirm: `cancelled` ~~+ `cancelled_after_confirm = true`~~ (ปรับปรุง 2026-12-11 — user ตัดสิน 2026-12-11: ไม่นับ: `cancelled_after_confirm = false`); คำขอกลับเป็น `pending_admin_review` ให้ assign ใหม่ | ยังไม่บันทึก | spec 002 ข้อ 2, ข้อ 5; api-spec `Request Match.release` |
| ซาเล้งยกเลิก/ปฏิเสธ | ต้องระบุเหตุผล; ก่อน confirm ยกเลิกได้อิสระ; หลัง confirm ยกเลิกเองได้ถึงกำหนดเวลาตามสูตร (เลยแล้วต้องขอผ่าน Admin ทางแชท → Admin release) | คำขอกลับเป็น `pending_admin_review`; ลูกค้าเห็น "กำลังหาซาเล้งใหม่" | — | spec 002 ข้อ 5; api-spec `Request Match.cancel_by_saleng` (รายละเอียดดู journey ที่ 2) |
| Admin ดูใบเสร็จ | เกิดหลังซาเล้งปิดงาน + ส่งใบเสร็จสำเร็จเท่านั้น | บันทึกเป็นประวัติธุรกรรม | — | spec 001 Business rules (ใบเสร็จปรากฏทั้งฝั่ง user และ Admin); api-spec `Receipt.read (admin)` / `.list (admin)` |

## Sequence Diagram ฉบับเดิม (ก่อน 2026-12-10) — พักไว้ (เปิดเมื่อเปิด self-pick)

> **พักไว้ (เปิดเมื่อเปิด self-pick):** ไดอะแกรมและตารางใน section นี้คือ flow เดิมที่ Admin confirm คำขอเพื่อเปิดงาน (`open_for_saleng`) แล้วเลือก self-pick หรือ admin-assign — คงไว้เป็นข้อมูลอ้างอิงเมื่อเปิด self-pick ผ่านการตั้งค่าระบบอีกครั้ง โดยเมื่อเปิดใช้ ให้ปรับตามกติกาใหม่ดังนี้: (1) ส่วน admin-assign แบบ 2 ขั้น (`confirm_with_saleng` → `confirm_with_user`) **เลิกใช้แล้ว** ให้ใช้ flow หลักด้านบนแทน (Admin assign → Confirm รายการนี้; มอบหมายได้จาก `open_for_saleng` ด้วย) (2) operation `confirm_with_user` ถูกแทนด้วย `Request Match.confirm` และ match_status `pending_admin_confirm_saleng` เลิกใช้ (3) การยกเลิกการจับคู่ขณะเปิด self-pick คืนงานเป็น `open_for_saleng` (ไม่ใช่ `pending_admin_review`) (4) (ปรับปรุง 2026-12-11) การมอบหมายจาก `open_for_saleng` ก็เป็น `confirmed` ทันทีเช่นกัน ส่วนงาน self-pick ยังผ่าน `pending_match_confirm` แล้ว Admin Confirm — ดูไดอะแกรม "งานที่ยังค้าง `pending_match_confirm`" ด้านบน

### Sequence Diagram: ตรวจสอบและจับคู่คำขอ (ฉบับเดิม — พักไว้)

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor User
    actor Saleng

    Admin->>Core: ดูรายการคำขอทั้งหมด (operation: Pickup Request.list_all)
    Core->>Data: ดึงรายละเอียดคำขอ (operation: Pickup Request.read (admin))
    opt ต้องการสื่อสารเพิ่มเติมก่อนตัดสินใจ
        Admin->>Notify: แชทกับ User เกี่ยวกับคำขอนี้ (operation: Chat Message.send (admin))
        Notify-->>User: ส่งต่อข้อความ (operation: Chat Message.list (user))
        User->>Notify: ตอบกลับ (operation: Chat Message.send (user)) (ถ้ามี)
        Notify-->>Admin: ส่งต่อข้อความตอบกลับ (operation: Chat Message.list (admin))
    end
    Note over Admin,Core: จุดตัดสินใจของมนุษย์: Admin กด confirm หรือ cancel คำขอ
    Admin->>Core: confirm หรือ cancel คำขอ (operation: Pickup Request.confirm (admin, ขั้นแรก) / .cancel (admin))
    alt cancel
        Core->>Data: อัปเดตสถานะ "ยกเลิก" (cancelled, cancelled_by=admin)
        Core-->>User: แจ้งสถานะยกเลิก (จบ)
    else confirm
        Core->>Data: อัปเดตสถานะ "รอสาเล้งรับงาน" (open_for_saleng) เปิดให้เห็นในรายการของสาเล้ง
        Core-->>Matching: เปิดคำขอนี้ให้เข้าสู่กระบวนการจับคู่
        Note over Admin,Matching: จุดตัดสินใจของมนุษย์: เลือก admin-assign หรือปล่อย self-pick
        alt admin-assign
            Admin->>Matching: ขอรายชื่อสาเล้งที่ assign ได้ (operation: Saleng Account.list)
            Matching->>Data: ดึงรายชื่อสาเล้งที่ approval_status=approved และ account_status≠suspended เท่านั้น
            Matching-->>Admin: แสดงรายชื่อสาเล้งที่เลือกได้
            Admin->>Matching: เลือกสาเล้งที่จะ assign (operation: Request Match.assign)
            Matching->>Data: สร้าง request_match (match_channel=admin_assign, match_status=pending_admin_confirm_saleng)
            Admin->>Matching: confirm ขั้นที่ 1 กับสาเล้งที่เลือก (operation: Request Match.confirm_with_saleng)
            Matching->>Data: request_match.match_status = pending_admin_confirm_user (ยังไม่ final กับ User)
            Matching-->>Saleng: แจ้งงานที่ถูก assign เข้ามา
            opt Admin ต้องการเปลี่ยน/ยกเลิกสาเล้งที่เลือกไว้ ก่อนถึงขั้น confirm กับ User
                Note over Admin,Matching: ยังไม่มี business rule/operation ระบุขั้นตอนนี้ชัดเจน (ดู "คำถามเปิด")
            end
        else self-pick
            Note over Saleng,Matching: รอสาเล้งคนใดคนหนึ่งกดรับงานเอง (ไม่มี auto-expire)
            Saleng->>Matching: กดรับงาน (operation: Request Match.self_pick)
            Matching->>Data: ตรวจสอบว่าคำขอยังไม่ถูกรับ (race condition check) แล้วสร้าง request_match (match_channel=self_pick)
            Matching->>Data: request_match.match_status = pending_admin_confirm_user
        end
        Admin->>Matching: confirm การจับคู่ขั้นสุดท้ายกับ User (operation: Request Match.confirm_with_user)
        Matching->>Data: request_match.match_status = confirmed, pickup_request.status = confirmed (งานเริ่มอย่างเป็นทางการ)
        Matching-->>Core: แจ้งผลการจับคู่สำเร็จ
        Core-->>User: แจ้งสถานะยืนยันแล้ว + ข้อมูลติดต่อสาเล้ง (operation: Pickup Request.read (user))
        Core-->>Saleng: แจ้งสถานะยืนยันแล้ว + ข้อมูลติดต่อ User (operation: Pickup Request.read (saleng))
        Note over Saleng,User: สาเล้งไปรับซื้อ ปิดงาน ส่งใบเสร็จ (รายละเอียดดู journey ที่ 2)
        Saleng->>Core: ส่งใบเสร็จ (operation: Receipt.create)
        Core->>Data: บันทึกใบเสร็จเป็นประวัติธุรกรรม (receipt + receipt_item)
        Core-->>Admin: แสดงใบเสร็จที่สาเล้งส่งเข้ามา (operation: Receipt.read (admin) / Receipt.list (admin)) (จบ)
    end
```

### สรุป Business Rule / Validation ต่อ step (ฉบับเดิม — พักไว้)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| Admin confirm/cancel คำขอ | การตัดสินใจของมนุษย์ | สถานะเป็น `open_for_saleng` เปิดให้จับคู่ | สถานะเป็น `cancelled` (จบ) | spec Business rules: "Admin กด confirm หรือ cancel คำขอของ user แต่ละรายการ"; api-spec `Pickup Request.confirm (admin, ขั้นแรก)` / `.cancel (admin)` |
| เลือกสาเล้งที่จะ assign | รายชื่อสาเล้งที่เลือกได้ต้องกรองเฉพาะ `approval_status=approved` และ `account_status≠suspended` เท่านั้น | Admin เลือกได้เฉพาะสาเล้งที่ผ่านเกณฑ์ | สาเล้งที่ไม่ผ่านเกณฑ์ไม่ปรากฏในรายการให้เลือก | อนุมานจาก spec Business rules: "สาเล้งต้อง...ได้รับการอนุมัติจาก Admin ก่อนจึงจะเห็นและรับงานได้" และ "บัญชีที่ถูกระงับจะไม่สามารถ...รับงานใหม่ได้"; api-spec `Saleng Account.list` |
| Admin confirm ขั้นที่ 1 (เฉพาะเส้นทาง admin-assign) | ต้องเลือกสาเล้งไว้ก่อนแล้ว (`request_match.match_status = pending_admin_confirm_saleng`) | คำขอผูกกับสาเล้งคนนั้น สถานะ `pending_admin_confirm_user` | — | spec Business rules: "กรณี Admin เลือก assign สาเล้งเอง: มี 2 ขั้นตอน — (1) Admin confirm การจับคู่กับสาเล้งที่เลือกก่อน แล้ว (2) Admin confirm กับ user อีกครั้ง"; api-spec `Request Match.confirm_with_saleng` |
| สาเล้งกดรับงาน (เฉพาะเส้นทาง self-pick) | คำขอต้องยังไม่ถูกรับโดยสาเล้งคนอื่น (race condition) | ผูกคำขอกับสาเล้งคนนั้น สถานะ `pending_admin_confirm_user` | แจ้งสาเล้งว่าคำขอถูกรับไปแล้ว | spec Business rules: "คำขอ 1 รายการต้องผูกกับสาเล้งได้เพียง 1 คนเท่านั้น"; api-spec `Request Match.self_pick` |
| Admin confirm การจับคู่ขั้นสุดท้ายกับ User | ต้องมีการจับคู่ (self-pick หรือ admin-assign) เกิดขึ้นก่อนแล้วเท่านั้น | สถานะเป็น `confirmed` งานเริ่มอย่างเป็นทางการ แจ้งทั้ง User และ Saleng | คำขอค้างสถานะ `pending_admin_confirm_user` ต่อไป | spec Business rules: "คำขอต้องผ่านการ confirm จาก Admin กับ user เป็นขั้นสุดท้ายเสมอ ไม่ว่าจะจับคู่ด้วยวิธีใด"; api-spec `Request Match.confirm_with_user` |
| Admin ดูใบเสร็จ | ต้องเกิดหลังสาเล้งปิดงาน+ส่งใบเสร็จสำเร็จเท่านั้น | บันทึกเป็นประวัติธุรกรรมของ Admin | — | spec Business rules: "ใบเสร็จ...ต้องปรากฏทั้งฝั่ง user และฝั่ง Admin"; api-spec `Receipt.read (admin)` / `.list (admin)` |

## การเปลี่ยนสถานะที่เกี่ยวข้อง

### Flow หลัก (ปรับปรุง 2026-12-11)

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| pending_admin_review | cancelled | Admin กด Reject (ระบุเหตุผล) |
| pending_admin_review (หรือ open_for_saleng เมื่อเปิด self-pick) | confirmed (request_match: confirmed, admin_assign, saleng_accepted = true) | Admin มอบหมายซาเล้ง = ยืนยันทันที |
| confirmed | confirmed (ซาเล้งคนใหม่ — request_match เดิม: reassigned, request_match ใหม่: confirmed) | Admin "🔄 เปลี่ยนซาเล้ง" |
| pending_match_confirm | confirmed (ซาเล้งคนใหม่ — request_match เดิม: reassigned, request_match ใหม่: confirmed) | Admin "🔄 เปลี่ยนซาเล้ง" ของงาน self-pick / งานเก่า |
| pending_match_confirm | confirmed (request_match: confirmed) | Admin กด "✅ Confirm รายการนี้" (self-pick / งานเก่า — แม้ซาเล้งยังไม่ตอบรับ) |
| pending_match_confirm | pending_admin_review (request_match: rejected / cancelled) | Admin ยกเลิกการจับคู่ หรือซาเล้งยกเลิก/ปฏิเสธ ก่อน confirm (self-pick / งานเก่า) |
| confirmed | pending_admin_review (request_match: cancelled — `cancelled_after_confirm = true` เฉพาะซาเล้งยกเลิกเอง; Admin ยกเลิก = `false` ไม่นับ [ปรับปรุง 2026-12-11]) | Admin ยกเลิกการจับคู่ หรือซาเล้งยกเลิกเองภายในกำหนดเวลา (นับจากเวลามอบหมาย) |
| confirmed | completed | ซาเล้งปิดงาน + ส่งใบเสร็จ (journey ที่ 2) — (ปรับปรุง 2026-12-12 รอบบ่าย) รูปใบเสร็จ 1 รูปในขั้นตอนเดียว หลังจากนี้ไม่มีแชท |
| completed | completed (+ `sales_record` สร้าง/เขียนทับ) — ใหม่ 2026-12-12 รอบบ่าย | Admin "บันทึกยอดขาย" / "แก้ไขยอดขาย" (ไม่บังคับ) |
| confirmed / pending_match_confirm | pending_admin_review (+ `saleng_return_*`) — ใหม่ 2026-12-12 รอบบ่าย | ซาเล้งปฏิเสธ/ยกเลิกเอง → ป้าย "🔙 ซาเล้งตีกลับ" |
| pending_admin_review (มี `saleng_return_*`) | confirmed (ล้าง `saleng_return_*`) — ใหม่ 2026-12-12 รอบบ่าย | Admin มอบหมายซาเล้งคนใหม่ |
| confirmed (มี `site_issue_reason`) | cancelled (request_match: cancelled, `ended_by = admin`, `cancelled_after_confirm = false`) — ใหม่ 2026-12-12 | Admin "ยกเลิกคำขอ (ตามที่ซาเล้งแจ้ง)" |
| confirmed | confirmed (ล้างความคืบหน้าของซาเล้ง) — ใหม่ 2026-12-12 | Admin แก้วัน-เวลานัด (เปลี่ยนจริง) |

ความคืบหน้าที่ลูกค้าเห็น (ปรับปรุง 2026-12-11): งานที่ Admin มอบหมายจะข้ามจาก **ส่งคำขอ** ไป **ยืนยันแล้ว** ทันที ขั้น **จับคู่ซาเล้ง** (`pending_match_confirm`) เหลือเฉพาะงาน self-pick / งานเก่า

### Flow หลักฉบับ 2026-12-10 — superseded (พักไว้)

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| pending_admin_review | cancelled | Admin กด Reject (ระบุเหตุผล) |
| pending_admin_review | pending_match_confirm (request_match: pending_admin_confirm_user, admin_assign, saleng_accepted = true) | Admin มอบหมายซาเล้ง |
| pending_match_confirm | confirmed (request_match: confirmed) | Admin กด "✅ Confirm รายการนี้" |
| pending_match_confirm | pending_admin_review (request_match: rejected / cancelled) | Admin ยกเลิกการจับคู่ หรือซาเล้งยกเลิก/ปฏิเสธ ก่อน confirm |
| confirmed | pending_admin_review (request_match: cancelled — `cancelled_after_confirm = true` เฉพาะซาเล้งยกเลิกเอง; Admin ยกเลิก = `false` ไม่นับ [ปรับปรุง 2026-12-11]) | Admin ยกเลิกการจับคู่หลัง confirm หรือซาเล้งยกเลิกเองภายในกำหนดเวลา |
| confirmed | completed | ซาเล้งปิดงาน + ส่งใบเสร็จ (journey ที่ 2) |

ความคืบหน้าที่ลูกค้าเห็น: **ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น** (`pending_admin_review` = ส่งคำขอ, `pending_match_confirm` = จับคู่ซาเล้ง, `confirmed` = ยืนยันแล้ว, `completed` = เสร็จสิ้น)

### ฉบับเดิม — พักไว้ (เปิดเมื่อเปิด self-pick)

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| pending_admin_review | cancelled | Admin กด cancel |
| pending_admin_review | open_for_saleng | Admin กด confirm (ปุ่ม "เปิดให้ซาเล้งรับเอง" — แสดงเฉพาะเมื่อเปิด self-pick) |
| open_for_saleng | pending_match_confirm (request_match: pending_admin_confirm_saleng → pending_admin_confirm_user) | Admin เลือก assign + confirm ขั้นที่ 1 กับสาเล้ง |
| open_for_saleng | pending_match_confirm (request_match: pending_admin_confirm_user) | สาเล้งกด self-pick สำเร็จ |
| pending_match_confirm (ทั้ง 2 เส้นทาง) | confirmed | Admin confirm การจับคู่ขั้นสุดท้ายกับ User |

## สมมติฐานและข้อจำกัด

- (ปรับปรุง 2026-12-12 รอบบ่าย) ระบบไม่ตรวจว่ารูปใบเสร็จอ่านได้/ตรงกับงานจริง — Admin ตรวจด้วยตาตอนบันทึกยอดขาย; การบันทึกยอดขายไม่บังคับ ตัวเลขน้ำหนัก/ยอดขาย/ค่าเรียกเก็บในระบบจึงอาจไม่ครบทุกงาน
- (ปรับปรุง 2026-12-12 รอบบ่าย) การปิดแชทเมื่อ `completed` บังคับฝั่งการใช้งาน ชั้นข้อมูลยังไม่ตรวจ ([[../api-spec|api-spec]] คำถามเปิดข้อ 11)
- (ปรับปรุง 2026-12-12 รอบบ่าย) ไดอะแกรม/ตารางฉบับ superseded ด้านล่างยังอ้าง `Receipt.create` แบบรายการ — คงไว้เป็นประวัติ ใช้กับใบเสร็จเก่าเท่านั้น
- (ปรับปรุง 2026-12-11) Flow หลักยึดตามระบบที่ใช้งานจริงซึ่ง user ยืนยันแล้ว — การกดมอบหมายถือว่า Admin ตกลงกับซาเล้งนอกระบบ (เช่น โทร/แชท) มาแล้ว จึงไม่มีขั้นรอใครยืนยันในระบบ หลักการ "Admin confirm เป็นขั้นสุดท้ายเสมอ" ยังคงอยู่ เพียงรวมเป็นขั้นเดียวกับการมอบหมาย
- (ปรับปรุง 2026-12-11) "เปลี่ยนซาเล้ง" ต่างจาก "ยกเลิกการจับคู่" ตรงที่งานไม่ย้อนกลับไป `pending_admin_review` (ลูกค้าไม่เห็นช่วง "กำลังหาซาเล้งใหม่") และไม่นับเป็นสถิติยกเลิก/ปฏิเสธของซาเล้งคนเดิม (ตั้งแต่ user ตัดสิน 2026-12-11: ไม่นับ — "ยกเลิกการจับคู่" ก็ไม่นับสถิติเช่นกัน ต่างกันแค่ปลายทางของคำขอ) — การตรวจว่า "ซาเล้งปัจจุบันยังเป็นคนเดิม" ป้องกัน Admin 2 คนเปลี่ยนพร้อมกัน
- (ปรับปรุง 2026-12-11) งานที่ Admin มอบหมายใหม่ไม่ผ่าน `pending_match_confirm` แล้ว ข้อ "งาน admin-assign เก่าที่ยังรอซาเล้งตอบรับ ... ปุ่ม Confirm กดได้หลังตอบรับเท่านั้น" ด้านล่างจึง **superseded** — ตอนนี้ Admin Confirm งานเก่าได้แม้ซาเล้งยังไม่ตอบรับ
- (ปรับปรุง 2026-12-10) Flow หลักยึดตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] หัวข้อ "ปรับปรุง 2026-12-10" และ Business rules ข้อ 2–5 — ไม่เปลี่ยน: Reject, โควตา 3 งาน/รอบ + 6 งานค้าง, สูตรกำหนดเวลายกเลิกของซาเล้ง, การนับสถิติยกเลิกหลัง confirm, ปิดงานต้องมีใบเสร็จ
- (ปรับปรุง 2026-12-10) การ "เรียงรายชื่อ + เลือกค่าเริ่มต้น" เป็นการช่วย Admin เท่านั้น ระบบไม่ assign ให้เองอัตโนมัติ (spec 002 Out of scope)
- (ปรับปรุง 2026-12-10) งาน admin-assign เก่าที่สร้างก่อน 2026-12-10 และยังรอซาเล้งตอบรับ (`saleng_accepted = false`) ยังรองรับอยู่: ซาเล้งกดตอบรับ/ปฏิเสธได้ และปุ่ม Confirm ของ Admin กดได้หลังตอบรับเท่านั้น — งานใหม่ไม่ผ่านขั้นนี้
- (ปรับปรุง 2026-12-10) การยกเลิกการจับคู่ขณะเปิด self-pick คืนงานเป็น `open_for_saleng` (และตั้ง `opened_at` ใหม่) ส่วนขณะปิด self-pick คืนเป็น `pending_admin_review`

- Diagram นี้ขยายจาก sequence diagram journey ที่ 3 ใน [[../high-level-architecture|high-level-architecture]] โดยเพิ่ม (1) การ "ดึงรายชื่อสาเล้งที่ assign ได้" พร้อมเงื่อนไขกรองบัญชีอนุมัติ/ไม่ระงับ ซึ่งอนุมานจาก business rule ที่มีอยู่แล้วของสเปก ไม่ใช่ step ใหม่ที่ไม่มีที่มา (2) การ round-trip ของแชทกับ User (3) การ race-condition check ฝั่ง self-pick ให้ตรงกับที่ระบุไว้ใน journey ที่ 2 และ Business rules
- โปรเจกต์นี้มี [[../api-spec|api-spec]] และ [[../database-schema|database-schema]] ครบแล้วครอบคลุม journey นี้ทั้งหมด ทุก message ที่เป็นการเรียกดำเนินการจึงผูกกับ operation จริง (ระบุกำกับด้วย `(operation: ...)`)
- การระงับ (suspend) บัญชี User ที่ Admin ทำได้ทุกเมื่อ (ตาม edge case ของ journey doc ต้นฉบับ "การระงับบัญชี user" — operation `User Account.suspend`) ไม่ได้ผูกกับคำขอใดคำขอหนึ่งโดยเฉพาะ จึงไม่ได้วาดเป็นส่วนหนึ่งของ sequence diagram หลักด้านบน (จะทำให้ diagram สับสนเพราะไม่ใช่ linear flow เดียวกัน) — ถือเป็น action แยกที่ Admin ทำได้จากหน้าจัดการคำขอ ไม่ผูกกับ diagram นี้โดยตรง

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

- (2026-12-12 รอบบ่าย) ถ้าจะนำยอดขายไปทำรายงานการเงินหรือเก็บค่าธรรมเนียมจากซาเล้งจริง ต้องตัดสินว่าจะบังคับบันทึกยอดขายหรือไม่ และควรเก็บประวัติการแก้ `sales_record` หรือไม่ (ดู [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ผลกระทบต่อเอกสารอื่น และ [[../database-schema|database-schema]] คำถามเปิดข้อ 17–18)
- (2026-12-12 รอบบ่าย) หลังปิดแชทงานเสร็จสิ้น ยังไม่มีช่องทางในระบบให้ลูกค้าติดต่อเรื่องยอดเงิน/ใบเสร็จ (ดู [[../api-spec|api-spec]] คำถามเปิดข้อ 9)

- ~~(2026-12-11) [[../api-spec|api-spec]] และ [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] กำลังปรับคู่ขนานเพื่อรองรับ `Request Match.assign` แบบยืนยันทันที, operation ใหม่ `Request Match.reassign` และ `match_status = reassigned` — เมื่อฉบับใหม่เสร็จให้ตรวจว่าชื่อ/ผลลัพธ์ของ operation ตรงกับไดอะแกรมนี้~~ — **ปิดแล้ว (2026-12-11):** api-spec และ spec 002 ปรับเสร็จแล้ว ใช้ชื่อ `Request Match.reassign` และ `match_status = reassigned` ตรงกับไดอะแกรมนี้
- (2026-12-11) การแจ้งเตือนซาเล้งคนเดิม/คนใหม่เมื่อถูกเปลี่ยนซาเล้ง (นอกจากงานหาย/ปรากฏใน "งานของฉัน") ยังไม่กำหนด — ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง): ฝั่ง**ลูกค้า**กำหนดแล้ว (ข้อความอัตโนมัติในแชทคำขอ) ฝั่งซาเล้งยังเปิด (Admin แจ้งนอกระบบ)
- (2026-12-10) [[../api-spec|api-spec]] ปรับตาม flow ใหม่แล้ว (`assign` จาก `pending_admin_review` → `pending_admin_confirm_user`, `list_assign_candidates` คืน 2 กลุ่ม, ยุติการจับคู่ → `pending_admin_review`) — เหลือเพียงการตั้งค่าเปิด/ปิด self-pick ที่ยังไม่มี operation (ดูคำถามเปิดข้อ 14 ใน [[../database-schema|database-schema]])
- (2026-12-10) เงื่อนไขและผู้มีสิทธิ์เปิด self-pick กลับมาใช้ (ทั้งระบบ หรือเฉพาะบางตำบล) ยังไม่กำหนด — ตาม spec 002 ประเด็นติดตาม
- ~~เปลี่ยน/ยกเลิกสาเล้งที่ Admin เลือก assign ไปแล้ว ก่อนถึงขั้น confirm กับ User ควรทำอย่างไร~~ — **ปิดแล้ว (2026-12-10):** Admin ยกเลิกการจับคู่พร้อมเหตุผล (`Request Match.release`) งานกลับเป็น `pending_admin_review` แล้ว assign คนใหม่ (ข้อความเดิม: ยังไม่มีคำตอบจากสเปก และ api-spec ยังไม่มี operation รองรับกรณีนี้โดยตรง (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 1) ไดอะแกรมฉบับเดิมใส่ไว้เป็น `opt` block พร้อม note กำกับว่ายังไม่มี business rule/operation รองรับ ไม่ได้เดา flow ต่อ)
- (บริบทของ flow ฉบับเดิม — พักไว้) คำขอที่ไม่มีใคร self-pick ค้างนานเนื่องจากไม่มี auto-expire — เป็นเหตุผลที่ business rule ให้ Admin มีทางเลือก admin-assign ไว้ช่วยจัดการ (ไม่ใช่คำถามเปิด แต่เป็นบริบทที่ทำให้ต้องมี 2 เส้นทางร่วมกัน)

## Reference

- [[../../01-prototypes/20260820-003-admin-request-matching-journey|Admin — ตรวจสอบและจับคู่คำขอ (Request Matching) Journey]]
- [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign (spec 002)]]
- [[../high-level-architecture|high-level-architecture]]
- [[../api-spec|api-spec]]
- [[../database-schema|database-schema]]
- [[20260820-001-user-pickup-request-detailed-design|User — Pickup Request Detailed Design]]
- [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]]
- [[20260820-004-admin-saleng-management-detailed-design|Admin — Saleng Account Management Detailed Design]]
- [[index|detailed-design]]
