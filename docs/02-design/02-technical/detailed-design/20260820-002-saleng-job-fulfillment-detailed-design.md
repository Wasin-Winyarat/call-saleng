# Detailed Design: Saleng — รับงานและปิดงาน (Job Fulfillment)

> เอกสารนี้ขยาย sequence diagram ระดับ high-level ของ journey นี้ (ดู [[../../01-prototypes/20260820-002-saleng-job-fulfillment-journey|Saleng — รับงานและปิดงาน (Job Fulfillment) Journey]] และ [[../high-level-architecture|high-level-architecture]] หัวข้อ "2. Saleng — รับงานและปิดงาน") ให้ละเอียดขึ้นเป็นระดับ interaction spec เชิงแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ technology stack ใดๆ** การเลือก stack จริงจะอยู่ในเอกสารแยกต่างหากเมื่อถึงขั้นตอนออกแบบเชิงเทคนิคถัดไป

> **ปรับปรุง 2026-12-10 (Admin-assign เป็นช่องทางหลัก):** แก้ให้ตรงกับ [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] หัวข้อ "ปรับปรุง 2026-12-10" — self-pick ปิดไว้ผ่านการตั้งค่าระบบ (เก็บไว้ ไม่ลบ) หน้าซาเล้ง**ไม่มีแท็บ "งานใหม่"** แสดงเฉพาะ **"งานของฉัน"** (งานที่ Admin มอบหมายให้), งานที่ Admin มอบหมาย**ถือว่าซาเล้งรับแล้ว ไม่ต้องกดตอบรับ** (เวลาที่ assign = "เวลาที่กดรับ" ในสูตรกำหนดยกเลิก), Admin กด Confirm ได้ทันที และการยกเลิก/ปฏิเสธของซาเล้งคืนงานเป็น `pending_admin_review` ให้ Admin มอบหมายคนใหม่ — โควตา, สูตรกำหนดเวลายกเลิก, การนับสถิติยกเลิกหลัง confirm และการปิดงานพร้อมใบเสร็จไม่เปลี่ยน ไดอะแกรมฉบับเดิมย้ายไปไว้ใน section "พักไว้ (เปิดเมื่อเปิด self-pick)" ไม่ได้ลบทิ้ง

> **ปรับปรุง 2026-12-11 (มอบหมาย = ยืนยันทันที + เปลี่ยนซาเล้ง):** ตามระบบที่ใช้งานจริง (รายละเอียดดู [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]]) — งานที่ Admin มอบหมาย (`Request Match.assign`) เป็น **`confirmed` ทันที** ซาเล้งเห็นที่อยู่/เบอร์ลูกค้าใน "งานของฉัน" ได้เลย ไม่มีช่วง "รอ Admin ยืนยัน" อีก ผลคือการที่ซาเล้งยกเลิกงานที่ Admin มอบหมายเองถือเป็น**การยกเลิกหลัง confirm** (กำหนดเวลาตามสูตรนับจากเวลามอบหมาย และนับสถิติ `cancelled_after_confirm`) ซาเล้งที่ไปไม่ได้จึง**ควรแจ้ง Admin ทางแชทให้ "เปลี่ยนซาเล้ง"** (`Request Match.reassign` — ใหม่) แทน ซึ่งไม่นับเป็นสถิติยกเลิก (การจับคู่เดิมเป็น `reassigned`) — เช่นเดียวกับเมื่อ Admin "ยกเลิกการจับคู่" (`release`) ให้ ซึ่งบันทึก `cancelled_after_confirm = false` ไม่นับสถิติ (user ตัดสิน 2026-12-11: ไม่นับ) — เมื่อถูกเปลี่ยน งานหายจาก "งานของฉัน" ของคนเดิม และปรากฏให้คนใหม่ทันที ไดอะแกรมฉบับ 2026-12-10 ย้ายไปเป็น section "superseded — พักไว้" ด้านล่าง

> **ปรับปรุง 2026-12-12 (รับทราบงาน / กำลังไปรับ / แจ้งปัญหาหน้างาน + กำหนด 12 ชม.):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน — งานที่ Admin มอบหมายยัง `confirmed` ทันที แต่ซาเล้งต้อง**รับทราบงาน** (`Pickup Request.acknowledge`) ก่อนจึงมีปุ่มกำลังไปรับ / แจ้งปัญหาหน้างาน / ปิดงาน; ก่อนรับทราบ "ปฏิเสธงาน" (match `rejected`) หลังรับทราบ "ยกเลิกงาน" (match `cancelled`) — ทั้งสองนับ `cancelled_after_confirm = true` และทำเองได้ถึง **เวลาเริ่มรอบนัด − 12 ชม.** (~~สูตร min(6 ชม., …)~~ แทนที่ 2026-12-12) เลยแล้ว "ขอผ่าน Admin" (แชทพร้อมข้อความร่าง); "กำลังไปรับ" (`mark_on_the_way`) ไม่บังคับ ลูกค้าเห็นขั้น "กำลังไปรับ"; "แจ้งปัญหาหน้างาน" (`report_site_issue`) บันทึกบนคำขอ + ข้อความอัตโนมัติในแชท Admin แล้ว Admin แก้วันนัด (ล้างความคืบหน้า) หรือยกเลิกคำขอ (ไม่นับสถิติ); ซาเล้งไม่มีแชทกับลูกค้า (โทรเท่านั้น) — สถานะคำขอยังมี 6 ค่าเดิม ไดอะแกรมฉบับ 2026-12-11 ย้ายไปเป็น section "superseded 2026-12-12"

> **ปรับปรุง 2026-12-12 (รอบบ่าย — ปิดงานด้วยรูปใบเสร็จ / ซาเล้งตีกลับ / รูปขยะบนการ์ดงาน / ประวัติการรับงาน / ปิดแชทงานเสร็จ):** ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14, 16–18 + Scope ฌ (user stories 19, 21–24) และ [[../api-spec|api-spec]] ฉบับปรับปรุงรอบเดียวกัน — flow หลักปรับในที่: (1) **ปิดงาน = แนบรูปใบเสร็จที่เขียนด้วยมือ 1 รูป (บังคับ** — ถ่ายจากกล้องหรือเลือกจากเครื่อง) ผ่าน `Pickup Request.complete` ซึ่งสร้าง `receipt` (รูป + ชื่อสาเล้ง + เวลาส่ง) พร้อมเปลี่ยนเป็น `completed` ในขั้นตอนเดียว (atomic) — ~~ส่งใบเสร็จผ่าน `Receipt.create` แบบกรอกรายการ (ประเภท/น้ำหนัก/ราคา) และระบบตรวจผลรวม/ค่าเรียกเก็บตามขั้นน้ำหนัก~~ (แทนที่แล้ว) ระบบไม่คำนวณค่าเรียกเก็บจากใบเสร็จ ใบเสร็จแก้/ลบไม่ได้หลังส่ง; (2) "ปฏิเสธงาน"/"ยกเลิกงาน" เองพร้อมเหตุผล → คำขอถูกบันทึก**ข้อมูลซาเล้งตีกลับ** (ชนิด/เหตุผล/ผู้ตีกลับ/เวลา) ให้ Admin เห็น; (3) การ์ดงาน**โหลดรูปขยะ**ที่ลูกค้าแนบ (`Pickup Request.list_photos (saleng)`); (4) เพิ่มไดอะแกรม **"ประวัติการรับงาน"** (`Pickup Request.list_my_history (saleng)` — งานเสร็จสิ้น + งานที่ Admin ยกเลิกคำขอขณะตนเป็นผู้รับ อ่านอย่างเดียว ไม่มีเบอร์ลูกค้า); (5) แชท Admin–ซาเล้ง**ใช้ได้จนกว่างานเสร็จสิ้น** งาน `completed` ไม่มีแชท และข้อความค้างไม่นับใน badge

## ภาพรวม

(ปรับปรุง 2026-12-11) งานที่ Admin มอบหมายปรากฏใน "งานของฉัน" เป็นสถานะ "ยืนยันแล้ว" (`confirmed`) พร้อมที่อยู่/เบอร์ลูกค้าทันที ซาเล้งไปรับซื้อแล้วปิดงานพร้อมใบเสร็จ ถ้าไปไม่ได้ ควรแจ้ง Admin ให้เปลี่ยนซาเล้ง (ไม่นับสถิติ) หรือยกเลิกเองภายในกำหนดเวลา (นับสถิติยกเลิกหลัง confirm) — ย่อหน้าถัดไปคือภาพรวมฉบับ 2026-12-10 (superseded ในส่วนที่ว่างานรอ Admin confirm)

(ฉบับ 2026-12-10 — superseded บางส่วน) ฝั่งสาเล้งตอนนี้รับงานผ่านช่องทางเดียวคือ **Admin มอบหมาย**: หลังเข้าสู่ระบบและผ่านการตรวจสถานะบัญชี สาเล้งเห็นรายการ "งานของฉัน" เท่านั้น งานที่ถูกมอบหมายปรากฏเป็นสถานะรอ Admin ยืนยัน (`pending_match_confirm`) โดยไม่ต้องกดตอบรับ เมื่อ Admin confirm (`confirmed`) สาเล้งเห็นที่อยู่/เบอร์ลูกค้า ไปรับซื้อ แล้วปิดงานพร้อมส่งใบเสร็จ ระหว่างทางสาเล้งยกเลิกได้ตามกติกาเวลา (งานกลับไปให้ Admin มอบหมายใหม่) — ย่อหน้าถัดไปคือภาพรวมฉบับเดิมที่ยังรวมเส้นทาง self-pick (พักไว้)

(ฉบับเดิม) Journey นี้ครอบคลุมฝั่งสาเล้งตั้งแต่ลงทะเบียน/เข้าสู่ระบบด้วยเบอร์โทร/OTP ตรวจสอบสิทธิ์การอนุมัติ ดูรายการงาน/self-pick หรือรับงานที่ Admin assign ให้ รอ Admin confirm ขั้นสุดท้าย ไปจนถึงปิดงาน ส่งใบเสร็จ และเห็นยอดค่าธรรมเนียมที่ต้อง settle เอกสารนี้เพิ่มรายละเอียด race-condition check ตอน self-pick, เส้นทาง admin-assign แบบเต็ม (ไม่ใช่แค่ note), และ 3 ช่องทาง settle ค่าธรรมเนียมตาม business model ของสเปก — ทุก message ที่เป็นการเรียกดำเนินการผูกกับ operation จริงจาก [[../api-spec|api-spec]] แล้ว

## Actors

- **Saleng** — actor หลักของ journey นี้
- **Admin** — ผู้ confirm การจับคู่ขั้นสุดท้ายเสมอ ไม่ว่าจะมาจาก self-pick หรือ admin-assign (รายละเอียดเต็มดู [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]])
- **User** — เจ้าของขยะที่สาเล้งไปรับซื้อ (รายละเอียดเต็มดู [[20260820-001-user-pickup-request-detailed-design|User — Pickup Request Detailed Design]])

## Pre-condition / Post-condition

(ปรับปรุง 2026-12-10, ปรับปรุง 2026-12-11)

- Pre-condition:
  - Saleng ลงทะเบียนในระบบแล้ว (`saleng_account` มีอยู่ อาจยังไม่ผ่านการอนุมัติจาก Admin)
  - การตั้งค่าระบบ self-pick = ปิด (ค่าปัจจุบัน): Admin ได้มอบหมายงานให้สาเล้งคนนี้แล้ว — (ปรับปรุง 2026-12-11) `Request Match.assign` หรือ `Request Match.reassign` → คำขอ **`confirmed`**, `match_channel = admin_assign`, `saleng_accepted = true` (ข้อความเดิม 2026-12-10 — superseded: `Request Match.assign` → คำขอ `pending_match_confirm`, `match_channel = admin_assign`, `saleng_accepted = true`) — ~~มีคำขอ `open_for_saleng` ในตำบลที่สาเล้งลงทะเบียน (เส้นทาง self-pick)~~ พักไว้ (เปิดเมื่อเปิด self-pick)
- Post-condition (สำเร็จ): `pickup_request.status = completed` ใบเสร็จ (`receipt`) ถูกบันทึกพร้อมการปิดงานและปรากฏทั้งฝั่ง User/Admin ~~ค่าธรรมเนียมเรียกเก็บคำนวณตามขั้นน้ำหนักในใบเสร็จ~~ *(แทนที่แล้ว 2026-12-12 รอบบ่าย — ใบเสร็จเป็น**รูปถ่าย 1 รูป** (+ ชื่อสาเล้ง + เวลาส่ง) แก้/ลบไม่ได้ ระบบไม่คำนวณค่าเรียกเก็บจากใบเสร็จ; ตัวเลขยอดขาย/ค่าเรียกเก็บ Admin บันทึกภายหลังได้แบบไม่บังคับ ซึ่งสาเล้งไม่เห็น)* (การ settle ค่าธรรมเนียมกับสาเล้งยังเป็น scope อนาคต — ดูไดอะแกรมฉบับเดิม) — งานย้ายจาก "งานของฉัน" ไปอยู่ใน "ประวัติการรับงาน" (อ่านอย่างเดียว ไม่มีเบอร์ลูกค้า) และแชท Admin–ซาเล้งของงานนี้ปิด
- Post-condition (Admin ยกเลิกคำขอขณะตนเป็นผู้รับ — ปรับปรุง 2026-12-12 รอบบ่าย): `pickup_request.status = cancelled` งานหายจาก "งานของฉัน" และปรากฏใน "ประวัติการรับงาน" พร้อมเหตุผลยกเลิก
- Post-condition (ยกเลิก/ล้มเหลว): สาเล้งยกเลิก/ปฏิเสธงานพร้อมเหตุผล → คำขอย้อนกลับสถานะ **`pending_admin_review`** ให้ Admin มอบหมายคนใหม่ (ปรับปรุง 2026-12-10 — เดิม `open_for_saleng`) และ `request_match` เดิมเป็น `cancelled`/`rejected` (นับ `cancelled_after_confirm` ถ้ายกเลิกหลัง confirm) หรือสาเล้งไม่ผ่านการอนุมัติ/ถูกระงับจึงไม่เห็นงานเลย — (ปรับปรุง 2026-12-11) งานที่ Admin มอบหมายเป็น `confirmed` ตั้งแต่ต้น การยกเลิกเองจึงเป็น `cancelled` + `cancelled_after_confirm = true` เสมอ
- Post-condition (ถูกเปลี่ยนซาเล้ง — ปรับปรุง 2026-12-11): `request_match` ของซาเล้งคนเดิมเป็น `reassigned` (ไม่นับสถิติยกเลิก) งานหายจาก "งานของฉัน" ของคนเดิม และคำขอยัง `confirmed` กับซาเล้งคนใหม่

## Sequence Diagram: รับงานที่ Admin มอบหมาย — รับทราบ / กำลังไปรับ / แจ้งปัญหาหน้างาน / ปิดงาน (flow หลัก — ปรับปรุง 2026-12-12)

```mermaid
sequenceDiagram
    actor Saleng
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor Admin
    actor User

    Saleng->>Core: เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (operation: Saleng Account.login)
    Core->>Data: ตรวจสอบสถานะบัญชี (approval_status / account_status)
    alt ยังไม่อนุมัติ / ถูกปฏิเสธ / ถูกระงับ
        Core-->>Saleng: แจ้งรอ Admin อนุมัติ / เหตุผลที่ถูกปฏิเสธ / บัญชีถูกระงับ ไม่เห็นงาน (จบ)
    else อนุมัติแล้วและใช้งานได้
        Core->>Data: อ่านการตั้งค่าระบบ self-pick
        Note over Core: self-pick ปิด → แสดงเฉพาะ "งานของฉัน"
        Note over Admin,Matching: Admin มอบหมาย (Request Match.assign) หรือเปลี่ยนมาให้ (Request Match.reassign) = confirmed ทันที ความคืบหน้าว่าง (ยังไม่รับทราบ)
        Saleng->>Core: ดู "งานของฉัน" (operation: Pickup Request.list_my_jobs (saleng))
        Core->>Data: ดึงคำขอที่ assigned_saleng = ตนเอง
        Core-->>Saleng: การ์ด "ยืนยันแล้ว" + ป้าย "งานใหม่" + ที่อยู่/เบอร์ลูกค้า (โทรได้ ไม่มีแชทลูกค้า) + "ปฏิเสธเองได้ถึง {เริ่มรอบนัด − 12 ชม.}"
        Core->>Data: โหลดรูปขยะที่ลูกค้าแนบของงานนี้ (operation: Pickup Request.list_photos (saleng) — ปรับปรุง 2026-12-12 รอบบ่าย)
        alt คำขอมีรูปขยะ
            Core-->>Saleng: แสดงรูปขยะบนการ์ดงาน ใช้ประเมินปริมาณ/เตรียมรถ
        else ไม่มีรูป
            Core-->>Saleng: การ์ดงานไม่มีส่วนรูป
        end
        Note over Core,Saleng: ตัวนับงานที่ยังไม่รับทราบ + ข้อความใหม่จาก Admin แสดงบนหน้าจอ (ชื่อแท็บ / badge หน้าจอมือถือจำลอง) — ไม่ใช่ push — (2026-12-12 รอบบ่าย) ไม่นับข้อความค้างของงาน completed
        opt คุยกับ Admin เกี่ยวกับงานนี้ (เฉพาะงานที่ยังไม่ completed — ปรับปรุง 2026-12-12 รอบบ่าย)
            Saleng->>Notify: แชท Admin–ซาเล้ง (operation: Saleng Chat Message.send (saleng))
            Notify-->>Admin: ส่งต่อข้อความ
        end
        alt ปฏิเสธงานก่อนรับทราบ ภายในกำหนด
            Note over Saleng,Core: กำหนด = เวลาเริ่มรอบนัด − 12 ชม. (เช่น รอบ 08:00 → 20:00 วันก่อน)
            Saleng->>Matching: ปฏิเสธพร้อมเหตุผล ไม่ว่างช่วงเวลานั้น / อยู่ไกลเกินไป / รถไม่พร้อม (operation: Request Match.cancel_by_saleng)
            Matching->>Data: request_match = rejected, ended_by = saleng, cancelled_after_confirm = true, pickup_request กลับ pending_admin_review + ล้างการผูกและความคืบหน้า
            Matching->>Data: บันทึกข้อมูลซาเล้งตีกลับบนคำขอ saleng_return_kind = decline, saleng_return_reason, saleng_return_by, saleng_return_at ในขั้นตอนเดียวกัน (ปรับปรุง 2026-12-12 รอบบ่าย)
            Core-->>Admin: ป้าย "🔙 ซาเล้งตีกลับ" + กล่องเหตุผลบนการ์ดคำขอ
            Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่" (จบ)
        else รับทราบงาน
            Saleng->>Core: รับทราบงาน (operation: Pickup Request.acknowledge (saleng))
            Core->>Data: saleng_acknowledged_at = เวลาปัจจุบัน (status คง confirmed)
            Core-->>Admin: ความคืบหน้า "ซาเล้งรับทราบงานแล้ว {เวลา}"
            Core-->>Saleng: ปุ่ม กำลังไปรับ / แจ้งปัญหาหน้างาน / ยกเลิกงาน / แชท Admin / ปิดงาน
            alt ไปไม่ได้ แจ้ง Admin ให้เปลี่ยนซาเล้ง (ทางที่แนะนำ)
                Saleng->>Notify: ขอให้เปลี่ยนซาเล้งทางแชท (operation: Saleng Chat Message.send (saleng))
                Admin->>Matching: เปลี่ยนเป็นซาเล้งคนอื่น (operation: Request Match.reassign)
                Matching->>Data: request_match เดิม = reassigned (ไม่นับสถิติ), match ใหม่ = confirmed, ล้างความคืบหน้า
                Core-->>Saleng: งานหายจาก "งานของฉัน" ของคนเดิม (จบ)
            else ยกเลิกเองภายในกำหนด (เริ่มรอบนัด − 12 ชม.)
                Saleng->>Matching: ยกเลิกพร้อมเหตุผล (operation: Request Match.cancel_by_saleng)
                Matching->>Data: request_match = cancelled, cancelled_after_confirm = true, pickup_request กลับ pending_admin_review + ล้างความคืบหน้า
                Matching->>Data: บันทึกข้อมูลซาเล้งตีกลับ saleng_return_kind = cancel, เหตุผล, ผู้ตีกลับ, เวลา ในขั้นตอนเดียวกัน (ปรับปรุง 2026-12-12 รอบบ่าย)
                Core-->>Admin: ป้าย "🔙 ซาเล้งตีกลับ" + กล่องเหตุผลบนการ์ดคำขอ
                Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่" (จบ)
            else เลยกำหนดแล้วแต่ต้องการปฏิเสธ/ยกเลิก
                Core-->>Saleng: ปุ่ม "ขอปฏิเสธ/ยกเลิกงานผ่าน Admin" → เปิดแชทพร้อมข้อความร่าง
                Saleng->>Notify: ส่งข้อความ (operation: Saleng Chat Message.send (saleng))
                Admin->>Matching: เปลี่ยนซาเล้ง หรือ release (operation: Request Match.reassign / Request Match.release — ไม่นับสถิติ) (จบ)
            else ไปรับตามนัด
                opt ออกเดินทาง (ไม่บังคับ ครั้งเดียว)
                    Saleng->>Core: กำลังไปรับ (operation: Pickup Request.mark_on_the_way (saleng))
                    Core->>Data: on_the_way_at = เวลาปัจจุบัน (status คง confirmed)
                    Core-->>User: ขั้น "กำลังไปรับ" + ป้าย "ซาเล้งกำลังไป" + badge อัปเดตใหม่
                end
                opt ถึงหน้างานแล้วมีปัญหา
                    Saleng->>Core: แจ้งปัญหาหน้างาน + เหตุผล (operation: Pickup Request.report_site_issue (saleng))
                    Core->>Data: site_issue_reason / site_issue_at + saleng_chat_message อัตโนมัติ (auto_message = site_issue) ในครั้งเดียว
                    Core-->>Admin: ป้ายเตือนบนหัวการ์ด + ข้อความในแชท
                    alt Admin แก้วัน-เวลานัด
                        Admin->>Core: operation: Pickup Request.update_schedule (admin)
                        Core->>Data: วัน-เวลานัดใหม่ + ล้างความคืบหน้าทั้ง 4
                        Core-->>Saleng: การ์ดกลับเป็น "งานใหม่" ต้องรับทราบใหม่ (จบรอบนี้)
                    else Admin ยกเลิกคำขอตามที่ซาเล้งแจ้ง
                        Admin->>Core: operation: Pickup Request.cancel (admin, ตามที่สาเล้งแจ้ง)
                        Core->>Data: pickup_request = cancelled (cancel_reason "ซาเล้งแจ้งว่า…") + request_match = cancelled, ended_by = admin, cancelled_after_confirm = false
                        Core-->>Saleng: งานหายจาก "งานของฉัน" และปรากฏใน "ประวัติการรับงาน" พร้อมเหตุผลยกเลิก (ปรับปรุง 2026-12-12 รอบบ่าย) (จบ)
                    else ตกลงกับลูกค้าได้
                        Note over Saleng,Admin: ป้าย "แจ้งปัญหาแล้ว" ยังอยู่ แต่ปิดงานได้ตามปกติ
                    end
                end
                Note over Saleng,User: ชั่งน้ำหนัก ตกลงราคาหน้างาน เขียนใบเสร็จด้วยมือ (นอกระบบ)
                Saleng->>Core: กด "ปิดงาน" แล้วถ่ายหรือเลือกรูปใบเสร็จ 1 รูป (ปรับปรุง 2026-12-12 รอบบ่าย — ไม่กรอกรายการ/น้ำหนัก/ราคาแล้ว)
                alt ยังไม่ได้แนบรูปใบเสร็จ
                    Core-->>Saleng: ปิดงานไม่ได้ ต้องแนบรูปใบเสร็จก่อน (คำขอยัง confirmed)
                else แนบรูปแล้ว
                    Saleng->>Core: ยืนยันปิดงาน (operation: Pickup Request.complete — แทน Receipt.create แบบรายการ)
                    Core->>Data: สร้าง receipt (รูปใบเสร็จ, saleng_id, saleng_name, user_id, submitted_at) + status = completed ในขั้นตอนเดียว (atomic)
                    alt บันทึกไม่สำเร็จ (เช่น สถานะคำขอเปลี่ยนไปแล้ว หรือไม่ใช่ผู้รับงานแล้ว)
                        Core-->>Saleng: แจ้งบันทึกไม่สำเร็จ ไม่มีใบเสร็จค้างและคำขอไม่เปลี่ยนสถานะ
                    else สำเร็จ
                        Core-->>User: รูปใบเสร็จปรากฏในรายละเอียดคำขอ (operation: Receipt.read (user))
                        Core-->>Admin: รูปใบเสร็จปรากฏในการ์ดคำขอ + ปุ่ม "บันทึกยอดขาย" (operation: Receipt.read (admin))
                        Core-->>Saleng: งานย้ายไป "ประวัติการรับงาน" แชท Admin–ซาเล้งของงานนี้ปิด (operation: Receipt.read (saleng)) (จบ)
                    end
                end
            end
        end
    end
```

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-12): Pickup Request.acknowledge / mark_on_the_way / report_site_issue / update_schedule (admin) / cancel (admin, ตามที่สาเล้งแจ้ง) และ Request Match.cancel_by_saleng แบบปฏิเสธ (rejected) / ยกเลิก (cancelled) -->

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-12 รอบบ่าย): Pickup Request.complete (รูปใบเสร็จ + สร้าง receipt atomic), Pickup Request.list_photos (saleng), Receipt.read (saleng), ข้อมูลซาเล้งตีกลับใน Request Match.cancel_by_saleng / decline_assignment, Saleng Chat Message.send ถูกปฏิเสธเมื่อ completed -->

## Sequence Diagram: ประวัติการรับงาน (ใหม่ 2026-12-12 รอบบ่าย)

ตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rule 17 / user story 22 — เมนูสลับ "งานของฉัน / ประวัติการรับงาน" บนหน้าซาเล้ง

- Pre-condition: ซาเล้งเข้าสู่ระบบแล้วและบัญชีใช้งานได้ (`approved` + ไม่ `suspended`)
- Post-condition: ไม่มีการเปลี่ยนแปลงข้อมูล (อ่านอย่างเดียว)

```mermaid
sequenceDiagram
    actor Saleng
    participant Core as Core Application Layer
    participant Data as Data Store

    Saleng->>Core: กดเมนู "ประวัติการรับงาน" (operation: Pickup Request.list_my_history (saleng))
    Core->>Data: ดึงคำขอที่ assigned_saleng_id = ตนเอง และ status = completed หรือ cancelled
    Note over Core,Data: งานที่ตนปฏิเสธ/ยกเลิกเอง หรือถูก Admin เปลี่ยนเป็นคนอื่น ไม่อยู่ในรายการ เพราะไม่ได้เป็นผู้รับงานแล้ว
    alt ยังไม่มีงานที่จบแล้ว
        Core-->>Saleng: แสดงว่ายังไม่มีประวัติ
    else มีงานที่จบแล้ว
        Core-->>Saleng: รายการย่อ รหัสคำขอ วันนัด/รอบ สถานะ (เสร็จสิ้น / ยกเลิก)
        Saleng->>Core: แตะรายการเพื่อดูรายละเอียด
        Core-->>Saleng: ชื่อลูกค้า ที่อยู่ รายการขยะ — ไม่แสดงเบอร์โทรลูกค้า และไม่มีปุ่มดำเนินการหรือแชท
        alt งานเสร็จสิ้น
            Core->>Data: อ่านใบเสร็จของงาน (operation: Receipt.read (saleng))
            alt ใบเสร็จใหม่ (รูปถ่าย)
                Core-->>Saleng: แสดงรูปใบเสร็จ
            else ใบเสร็จเก่า (แบบรายการ)
                Core-->>Saleng: แสดงตารางรายการ/ยอดรวมตามเดิม
            end
        else งานถูก Admin ยกเลิกคำขอ
            Core-->>Saleng: แสดงเหตุผลยกเลิก (cancel_reason)
        end
    end
```

### สรุป Business Rule / Validation ต่อ step (ประวัติการรับงาน — ใหม่ 2026-12-12 รอบบ่าย)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| รายการประวัติ | `assigned_saleng_id` = ผู้เรียก และ `status` ∈ {`completed`, `cancelled`} | แสดงในรายการย่อ (รหัสคำขอ วันนัด สถานะ) | งานที่ตนปฏิเสธ/ยกเลิกเอง หรือถูกเปลี่ยนตัวออก ไม่อยู่ในรายการ | spec 002 Business rule 17; api-spec `Pickup Request.list_my_history (saleng)` |
| รายละเอียดงาน | อ่านอย่างเดียว | ชื่อลูกค้า ที่อยู่ รายการขยะ เหตุผลยกเลิก (ถ้ามี) รูปใบเสร็จ (ถ้ามี) | — (ไม่มีเบอร์ลูกค้า ไม่มีปุ่มดำเนินการ/แชท) | spec 002 Business rule 17; api-spec `Pickup Request.list_my_history (saleng)` ไม่ส่ง `contact_phone` / `sales_record` |
| ใบเสร็จในประวัติ | ผู้เรียกเป็น `saleng_id` ของใบเสร็จ | ใบเสร็จใหม่แสดงเป็นรูป ใบเสร็จเก่าเป็นตาราง | — | spec 002 Business rule 14; api-spec `Receipt.read (saleng)` |

### สรุป Business Rule / Validation ต่อ step (flow หลัก — ปรับปรุง 2026-12-12)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ตรวจสถานะบัญชีหลัง login | `approval_status = approved` และ `account_status ≠ suspended` | เห็น "งานของฉัน" | แจ้งรออนุมัติ/ถูกปฏิเสธ/ถูกระงับ ไม่เห็นงาน (จบ) | spec 002 ข้อ 1, ข้อ 6 |
| งานที่ Admin มอบหมาย/เปลี่ยนมาให้ | `confirmed` ทันที ความคืบหน้าว่าง | การ์ดป้าย "งานใหม่" + ปุ่ม ปฏิเสธงาน / รับทราบงาน / แชท Admin — ยังไม่มีปุ่มปิดงาน | — | spec 002 (รับทราบงาน); api-spec `Request Match.assign` / `.reassign` |
| ปฏิเสธงาน (ก่อนรับทราบ) | ต้องเลือก/ระบุเหตุผล และเวลาปัจจุบัน ≤ เวลาเริ่มรอบนัด − 12 ชม. | match → `rejected`, `cancelled_after_confirm = true` (นับสถิติ) คำขอกลับ `pending_admin_review` ล้างความคืบหน้า — (ปรับปรุง 2026-12-12 รอบบ่าย) + บันทึกข้อมูลซาเล้งตีกลับ (`saleng_return_kind = decline` / เหตุผล / ผู้ตีกลับ / เวลา) ในขั้นตอนเดียวกัน Admin เห็นป้าย "🔙 ซาเล้งตีกลับ" | ปุ่มเป็น "ขอปฏิเสธงานผ่าน Admin" → เปิดแชทพร้อมข้อความร่าง (Admin `reassign`/`release` ไม่นับสถิติ) | spec 002; api-spec `Request Match.cancel_by_saleng` |
| รับทราบงาน | คำขอ `confirmed` ของซาเล้งคนนี้ ยังไม่รับทราบ | `saleng_acknowledged_at` = ตอนนี้ toast "รับทราบงานแล้ว" Admin เห็นเวลา | toast "บันทึกไม่สำเร็จ กรุณาลองใหม่" | api-spec `Pickup Request.acknowledge (saleng)` |
| ยกเลิกเอง (หลังรับทราบ) | ต้องระบุเหตุผล และเวลาปัจจุบัน ≤ เวลาเริ่มรอบนัด − 12 ชม. ~~(สูตรเดิม min(6 ชม., ครึ่งหนึ่งของเวลาตั้งแต่ accepted_at))~~ | match → `cancelled`, `cancelled_after_confirm = true` คำขอกลับ `pending_admin_review` ลูกค้าเห็น "กำลังหาซาเล้งใหม่" — (ปรับปรุง 2026-12-12 รอบบ่าย) + บันทึกข้อมูลซาเล้งตีกลับ (`saleng_return_kind = cancel`) ในขั้นตอนเดียวกัน | ปุ่มเป็น "ขอยกเลิกงานผ่าน Admin" → แชทพร้อมข้อความร่าง | spec 002; api-spec `Request Match.cancel_by_saleng` / `release` |
| กำลังไปรับ | รับทราบแล้ว ยังไม่เคยกด (ครั้งเดียว ไม่บังคับ) | `on_the_way_at` = ตอนนี้ ลูกค้าเห็นขั้น "กำลังไปรับ" ปุ่มกลายเป็นข้อความ "แจ้งลูกค้าแล้วว่ากำลังไปรับ" | toast บันทึกไม่สำเร็จ | api-spec `Pickup Request.mark_on_the_way (saleng)` |
| แจ้งปัญหาหน้างาน | รับทราบแล้ว ยังไม่เคยแจ้ง; ต้องมีเหตุผล (ตัวเลือกหรือพิมพ์เอง) | `site_issue_reason/at` + ข้อความอัตโนมัติในแชท Admin ในครั้งเดียว ป้าย "แจ้งปัญหาแล้ว" ปิดงานได้ต่อ | toast บันทึกไม่สำเร็จ (ไม่มีข้อความแชทค้าง) | api-spec `Pickup Request.report_site_issue (saleng)` |
| Admin แก้วัน-เวลานัด / เปลี่ยนซาเล้ง / ยกเลิกการจับคู่ | — | ความคืบหน้าทั้ง 4 ถูกล้าง: งานยังของคนนี้ → การ์ดกลับเป็น "งานใหม่" ต้องรับทราบใหม่; ถูกเปลี่ยน/ยกเลิก → งานหาย (ไม่นับสถิติ) | — | api-spec `update_schedule (admin)` / `reassign` / `release` |
| Admin ยกเลิกคำขอตามที่ซาเล้งแจ้ง | คำขอ `confirmed` + มี `site_issue_reason` | คำขอ `cancelled`, match `cancelled` (`ended_by = admin`, ไม่นับสถิติ) งานหายจากรายการ | — | api-spec `Pickup Request.cancel (admin, ตามที่สาเล้งแจ้ง)` |
| งานเก่า/self-pick ที่ยัง `pending_match_confirm` | เหมือนตารางฉบับ 2026-12-11 (ด้านล่าง) | — | — | api-spec `Request Match.confirm` |
| ปิดงาน + ส่งใบเสร็จ | รับทราบแล้ว (ฝั่งการใช้งาน); คำขอ `confirmed` ของซาเล้งคนนี้; ~~ใบเสร็จถูกต้องและบันทึกพร้อมการปิดงาน~~ *(แทนที่แล้ว 2026-12-12 รอบบ่าย — **แนบรูปใบเสร็จที่เขียนด้วยมือ 1 รูป (บังคับ)** ถ่ายจากกล้องหรือเลือกจากเครื่อง; ไม่กรอกรายการ ไม่คำนวณค่าเรียกเก็บ)* — ปิดได้แม้แจ้งปัญหาแล้ว/ไม่เคยกดกำลังไปรับ | `completed` + `receipt` (รูป, ชื่อสาเล้ง, เวลาส่ง) สร้างในขั้นตอนเดียว (atomic) ใบเสร็จปรากฏทั้งฝั่ง User/Admin/ซาเล้ง แก้/ลบไม่ได้หลังส่ง งานย้ายไป "ประวัติการรับงาน" | ไม่มีรูป: ปิดงานไม่ได้; บันทึกไม่สำเร็จ: ไม่มีใบเสร็จค้างและสถานะไม่เปลี่ยน (ปิดงานโดยไม่มีใบเสร็จ หรือสร้างใบเสร็จโดยไม่ปิดงาน ไม่ได้) | spec 002 Business rule 14 / user story 19; api-spec `Pickup Request.complete` ~~/ `Receipt.create`~~ |
| รูปขยะบนการ์ดงาน (ใหม่ 2026-12-12 รอบบ่าย) | ผู้เรียกเป็น `assigned_saleng_id` ของคำขอ | แสดงรูปขยะที่ลูกค้าแนบ (ถ้ามี) | ไม่มีรูป: ไม่มีส่วนรูป; ถูกเปลี่ยนตัวออก/ยุติการจับคู่แล้ว: อ่านรูปไม่ได้อีก | spec 002 Scope ฌ / user story 23; api-spec `Pickup Request.list_photos (saleng)` |
| แชท Admin–ซาเล้ง (ใหม่ 2026-12-12 รอบบ่าย) | คำขอยังไม่ `completed` | ส่งข้อความได้ตามปกติ | งาน `completed`: ไม่มีแชท ส่งข้อความไม่ได้ และข้อความค้างไม่นับใน badge (ชื่อแท็บ / หน้าจอมือถือจำลอง) — ปัจจุบันบังคับฝั่งการใช้งาน | spec 002 Business rule 18 / user story 24; api-spec `Saleng Chat Message.send (saleng)` |
| ซาเล้งไม่เห็นยอดขายที่ Admin บันทึก (ใหม่ 2026-12-12 รอบบ่าย) | — | ซาเล้งเห็นเฉพาะรูปใบเสร็จของงานตน | — | spec 002 Business rule 15; api-spec หมายเหตุ Pickup Request (ไม่ส่ง `sales_record` / `saleng_return_*` ให้สาเล้ง) |

## Sequence Diagram ฉบับ 2026-12-11 — superseded 2026-12-12

> **superseded (ปรับปรุง 2026-12-12):** flow ฉบับ 2026-12-11 ที่ยังไม่มีขั้นรับทราบงาน / กำลังไปรับ / แจ้งปัญหาหน้างาน และกำหนดยกเลิกยังเป็นสูตร min(6 ชม., ครึ่งหนึ่งของเวลาตั้งแต่มอบหมาย) — ถูกแทนด้วย flow หลักด้านบน คงไว้เป็นประวัติการตัดสินใจ (แถว "งานเก่า/self-pick ที่ยัง `pending_match_confirm`" ในตารางนี้ยังใช้อยู่)


```mermaid
sequenceDiagram
    actor Saleng
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor Admin
    actor User

    Saleng->>Core: เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (operation: Saleng Account.login)
    Core->>Data: ตรวจสอบสถานะบัญชี (approval_status / account_status)
    alt ยังไม่อนุมัติ / ถูกปฏิเสธ
        Core-->>Saleng: แจ้งรอ Admin อนุมัติ (หรือเหตุผลที่ถูกปฏิเสธ) ไม่เห็นงาน (จบ)
    else ถูกระงับ (suspended)
        Core-->>Saleng: แจ้งบัญชีถูกระงับ ไม่เห็นงาน (จบ)
    else อนุมัติแล้วและใช้งานได้
        Core->>Data: อ่านการตั้งค่าระบบ self-pick
        Note over Core: self-pick ปิด → ไม่มีแท็บ "งานใหม่" แสดงเฉพาะ "งานของฉัน"
        Note over Admin,Matching: Admin มอบหมายงานให้ (operation: Request Match.assign) หรือเปลี่ยนมาให้ (operation: Request Match.reassign) = ยืนยันทันที accepted_at = เวลามอบหมาย
        Saleng->>Core: ดู "งานของฉัน" (operation: Request Match.read)
        Core->>Data: ดึงคำขอที่ assigned_saleng = ตนเอง สถานะ pending_match_confirm / confirmed
        Core-->>Saleng: งานสถานะ "ยืนยันแล้ว" พร้อมที่อยู่/เบอร์ลูกค้า และกำหนดเวลายกเลิกได้ (operation: Pickup Request.read (saleng))
        opt คุยกับ Admin เกี่ยวกับงานนี้
            Saleng->>Notify: แชท Admin–ซาเล้ง (operation: Saleng Chat Message.send (saleng))
            Notify-->>Admin: ส่งต่อข้อความ
        end
        alt ไปไม่ได้ แจ้ง Admin ให้เปลี่ยนซาเล้ง (ทางที่แนะนำ)
            Saleng->>Notify: ขอให้เปลี่ยนซาเล้งทางแชท (operation: Saleng Chat Message.send (saleng))
            Admin->>Matching: เปลี่ยนเป็นซาเล้งคนอื่น (operation: Request Match.reassign)
            Matching->>Data: request_match เดิม = reassigned (ไม่นับสถิติยกเลิก), request_match ใหม่ = confirmed, คำขอยัง confirmed กับคนใหม่
            Core-->>Saleng: งานหายจาก "งานของฉัน" ของคนเดิม และปรากฏให้คนใหม่พร้อมที่อยู่ลูกค้า (จบ)
        else Admin ยกเลิกการจับคู่
            Admin->>Matching: release พร้อมเหตุผล (operation: Request Match.release)
            Matching->>Data: request_match = cancelled, ended_by = admin, cancelled_after_confirm = false (ไม่นับสถิติซาเล้ง — ปรับปรุง 2026-12-11 เดิม true), pickup_request กลับเป็น pending_admin_review
            Core-->>Saleng: งานหายจาก "งานของฉัน" (จบ)
        else ยกเลิกเองภายในกำหนดเวลา
            Note over Saleng,Core: กำหนด = เวลาเริ่มรอบนัด − min(6 ชม., (เวลาเริ่มรอบนัด − accepted_at) / 2) โดย accepted_at = เวลามอบหมาย
            Saleng->>Matching: ยกเลิกพร้อมเหตุผล (operation: Request Match.cancel_by_saleng)
            Matching->>Data: request_match = cancelled, cancelled_after_confirm = true (นับสถิติ), pickup_request กลับเป็น pending_admin_review
            Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่" (จบ)
        else เลยกำหนดเวลาแล้วแต่ต้องการยกเลิก
            Core-->>Saleng: ยกเลิกเองไม่ได้ ให้ขอผ่าน Admin ทางแชท
            Saleng->>Notify: แจ้ง Admin ทางแชท (operation: Saleng Chat Message.send (saleng))
            Admin->>Matching: เปลี่ยนซาเล้ง หรือ release (operation: Request Match.reassign / Request Match.release) (จบ)
        else ไปรับซื้อสำเร็จ
            Note over Saleng,User: ชั่งน้ำหนัก ตกลงราคาหน้างาน (นอกระบบ)
            Saleng->>Core: ปิดงาน + ส่งใบเสร็จในคราวเดียว (operation: Pickup Request.complete + Receipt.create)
            Core->>Data: ตรวจใบเสร็จ (ผลรวม, ค่าเรียกเก็บตามขั้นน้ำหนัก, ยอดที่ลูกค้าได้รับ, จำนวนรายการ) แล้วบันทึก receipt + status = completed พร้อมกัน
            Core-->>User: ใบเสร็จปรากฏฝั่ง User (operation: Receipt.read (user))
            Core-->>Admin: ใบเสร็จปรากฏฝั่ง Admin (operation: Receipt.read (admin)) (จบ)
        end
    end
```

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-11): Request Match.assign → confirmed ทันที, Request Match.reassign (ใหม่) → match เดิม reassigned + match ใหม่ confirmed — api-spec กำลังปรับตามคู่ขนาน งานที่ยังค้าง pending_match_confirm (self-pick / งานเก่า) ใช้กติกา "ยกเลิกก่อน confirm ได้อิสระ" ตามตารางด้านล่าง -->

### สรุป Business Rule / Validation ต่อ step (ฉบับ 2026-12-11 — superseded 2026-12-12)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ตรวจสถานะบัญชีหลัง login | `approval_status = approved` และ `account_status ≠ suspended` | เห็น "งานของฉัน" | แจ้งรออนุมัติ/ถูกปฏิเสธ/ถูกระงับ ไม่เห็นงาน (จบ) | spec 002 ข้อ 1, ข้อ 6 |
| งานที่ Admin มอบหมาย/เปลี่ยนมาให้ | `match_channel = admin_assign` = `confirmed` ทันที (`saleng_accepted = true`, `accepted_at` = เวลามอบหมาย) | เห็นที่อยู่/เบอร์ลูกค้าทันที นับในโควตาทันที ไม่มีปุ่มตอบรับ | — | spec 002 (ปรับปรุง 2026-12-11); api-spec `Request Match.assign` / `.reassign` |
| งานเก่า/self-pick ที่ยัง `pending_match_confirm` | งานเก่าที่ `saleng_accepted = false` ยังกดตอบรับ/ปฏิเสธได้ — Admin Confirm ได้แม้ยังไม่ตอบรับ | เมื่อ Admin Confirm → `confirmed` (`accepted_at` = เวลา confirm ถ้ายังไม่ตอบรับ) | ระหว่างนี้ยังไม่เห็นที่อยู่/เบอร์ลูกค้า ยกเลิก/ปฏิเสธได้อิสระ (ไม่นับหลัง confirm) | spec 002 ข้อ 2, ข้อ 5; api-spec `Request Match.confirm` / `.cancel_by_saleng` |
| ถูกเปลี่ยนซาเล้ง | Admin กดเปลี่ยนเมื่อใดก็ได้ก่อน `completed` | ซาเล้งคนเดิม: งานหาย, match เดิม `reassigned` **ไม่นับสถิติยกเลิก** — ซาเล้งคนใหม่: งานปรากฏ `confirmed` | — | spec 002 (ปรับปรุง 2026-12-11); api-spec `Request Match.reassign` |
| ยกเลิกเองหลัง confirm (รวมงานที่ Admin มอบหมายทุกงาน) | ต้องระบุเหตุผล และเวลาปัจจุบัน ≤ กำหนดเวลาตามสูตร (`accepted_at` = เวลามอบหมาย) | คำขอกลับเป็น `pending_admin_review`, `cancelled_after_confirm = true` (นับสถิติ) ลูกค้าเห็น "กำลังหาซาเล้งใหม่" | ยกเลิกเองไม่ได้ ต้องแจ้ง Admin ทางแชท → Admin `reassign` หรือ `release` (ทั้งสองทางไม่นับสถิติของซาเล้ง — `release` ตั้ง `cancelled_after_confirm = false`, user ตัดสิน 2026-12-11: ไม่นับ) | spec 002 ข้อ 5; api-spec `Request Match.cancel_by_saleng` / `release` |
| ปิดงาน + ส่งใบเสร็จ | คำขอ `confirmed` และเป็นของซาเล้งคนนี้; ใบเสร็จต้องถูกต้องและบันทึกพร้อมการปิดงานในคราวเดียว | `completed` ใบเสร็จปรากฏทั้งฝั่ง User/Admin | ไม่บันทึก (ปิดงานโดยไม่มีใบเสร็จไม่ได้) | spec 002 Background; api-spec `Pickup Request.complete` / `Receipt.create` |

## Sequence Diagram ฉบับ 2026-12-10 — superseded (พักไว้)

> **superseded (ปรับปรุง 2026-12-11):** ไดอะแกรมและตารางใน section นี้คือ flow ฉบับ 2026-12-10 ที่งานซึ่ง Admin มอบหมายอยู่สถานะ "รอ Admin ยืนยัน" (`pending_match_confirm`) ก่อน Admin กด Confirm และซาเล้งยกเลิกช่วงนั้นได้อิสระ — ถูกแทนด้วย flow หลักด้านบน คงไว้เป็นประวัติการตัดสินใจ (กติกา "ยกเลิกก่อน confirm ได้อิสระ" ยังใช้กับงาน self-pick / งานเก่าที่ค้าง `pending_match_confirm`)

### Sequence Diagram: รับงานที่ Admin มอบหมายและปิดงาน (ฉบับ 2026-12-10 — superseded)

```mermaid
sequenceDiagram
    actor Saleng
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant Data as Data Store
    participant Notify as Notification and Communication Layer
    actor Admin
    actor User

    Saleng->>Core: เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (operation: Saleng Account.login)
    Core->>Data: ตรวจสอบสถานะบัญชี (approval_status / account_status)
    alt ยังไม่อนุมัติ / ถูกปฏิเสธ
        Core-->>Saleng: แจ้งรอ Admin อนุมัติ (หรือเหตุผลที่ถูกปฏิเสธ) ไม่เห็นงาน (จบ)
    else ถูกระงับ (suspended)
        Core-->>Saleng: แจ้งบัญชีถูกระงับ ไม่เห็นงาน (จบ)
    else อนุมัติแล้วและใช้งานได้
        Core->>Data: อ่านการตั้งค่าระบบ self-pick
        Note over Core: self-pick ปิด → ไม่มีแท็บ "งานใหม่" แสดงเฉพาะ "งานของฉัน"
        Saleng->>Core: ดู "งานของฉัน" (operation: Request Match.read)
        Core->>Data: ดึงคำขอที่ assigned_saleng = ตนเอง สถานะ pending_match_confirm / confirmed
        Note over Admin,Matching: Admin มอบหมายงานให้ (journey ที่ 3) — ถือว่าซาเล้งรับแล้ว accepted_at = เวลาที่ assign
        Core-->>Saleng: งานสถานะ "รอ Admin ยืนยัน" (ยังไม่เห็นที่อยู่เต็ม/เบอร์ลูกค้า) ไม่มีปุ่มตอบรับ
        opt คุยกับ Admin เกี่ยวกับงานนี้
            Saleng->>Notify: แชท Admin–ซาเล้ง (operation: Saleng Chat Message.send (saleng))
            Notify-->>Admin: ส่งต่อข้อความ
        end
        alt ซาเล้งยกเลิก/ปฏิเสธก่อน Admin confirm (ยกเลิกได้อิสระ)
            Saleng->>Matching: ยกเลิกพร้อมเหตุผล (operation: Request Match.cancel_by_saleng)
            Matching->>Data: request_match = cancelled (ended_by = saleng, end_reason), pickup_request กลับเป็น pending_admin_review + ล้าง field การจับคู่
            Core-->>Saleng: "ยกเลิกงานแล้ว — Admin จะมอบหมายคนอื่น" (จบ)
        else Admin ยกเลิกการจับคู่
            Admin->>Matching: release พร้อมเหตุผล (operation: Request Match.release)
            Matching->>Data: pickup_request กลับเป็น pending_admin_review
            Core-->>Saleng: งานหายจาก "งานของฉัน" (จบ)
        else Admin กด "✅ Confirm รายการนี้"
            Admin->>Matching: confirm (operation: Request Match.confirm)
            Matching->>Data: pickup_request.status = confirmed, request_match = confirmed
            Core-->>Saleng: แสดงที่อยู่/เบอร์ลูกค้า + กำหนดเวลายกเลิกได้ (operation: Pickup Request.read (saleng))
            alt ยกเลิกเองภายในกำหนดเวลา
                Note over Saleng,Core: กำหนด = เวลาเริ่มรอบนัด − min(6 ชม., (เวลาเริ่มรอบนัด − accepted_at) / 2)
                Saleng->>Matching: ยกเลิกพร้อมเหตุผล (operation: Request Match.cancel_by_saleng)
                Matching->>Data: request_match = cancelled, cancelled_after_confirm = true, pickup_request กลับเป็น pending_admin_review
                Core-->>User: แจ้ง "กำลังหาซาเล้งใหม่" (จบ)
            else เลยกำหนดเวลาแล้วแต่ต้องการยกเลิก
                Core-->>Saleng: ยกเลิกเองไม่ได้ ให้ "ขอยกเลิกผ่าน Admin"
                Saleng->>Notify: ขอยกเลิกทางแชท Admin–ซาเล้ง (operation: Saleng Chat Message.send (saleng))
                Admin->>Matching: release พร้อมเหตุผล (operation: Request Match.release)
                Matching->>Data: request_match = cancelled, ended_by = admin, cancelled_after_confirm = false (ไม่นับ — ปรับปรุง 2026-12-11 เดิม true), pickup_request กลับเป็น pending_admin_review (จบ)
            else ไปรับซื้อสำเร็จ
                Note over Saleng,User: ชั่งน้ำหนัก ตกลงราคาหน้างาน (นอกระบบ)
                Saleng->>Core: ปิดงาน + ส่งใบเสร็จในคราวเดียว (operation: Pickup Request.complete + Receipt.create)
                Core->>Data: ตรวจใบเสร็จ (ผลรวม, ค่าเรียกเก็บตามขั้นน้ำหนัก, ยอดที่ลูกค้าได้รับ, จำนวนรายการ) แล้วบันทึก receipt + status = completed พร้อมกัน
                Core-->>User: ใบเสร็จปรากฏฝั่ง User (operation: Receipt.read (user))
                Core-->>Admin: ใบเสร็จปรากฏฝั่ง Admin (operation: Receipt.read (admin)) (จบ)
            end
        end
    end
```

<!-- ผูกกับ api-spec (ปรับปรุง 2026-12-10): ผลของ Request Match.cancel_by_saleng / release / decline_assignment คืนงานเป็น pending_admin_review (หรือ open_for_saleng เมื่อเปิด self-pick) — การตั้งค่าเปิด/ปิด self-pick เป็นค่าระบบ ยังไม่มี operation (คำถามเปิดใน database-schema ข้อ 14) -->

### สรุป Business Rule / Validation ต่อ step (ฉบับ 2026-12-10 — superseded)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ตรวจสถานะบัญชีหลัง login | `approval_status = approved` และ `account_status ≠ suspended` | เห็น "งานของฉัน" | แจ้งรออนุมัติ/ถูกปฏิเสธ/ถูกระงับ ไม่เห็นงาน (จบ) | spec 002 ข้อ 1, ข้อ 6 |
| หน้ารายการงานของซาเล้ง | การตั้งค่าระบบ self-pick | ปิด: ไม่มีแท็บ "งานใหม่" แสดงเฉพาะ "งานของฉัน" | เปิด: มีแท็บ "งานใหม่" (งาน `open_for_saleng` ในตำบลของตน — ดูฉบับเดิม) | spec 002 Scope ข, Business rules ข้อ 1 |
| งานที่ Admin มอบหมาย | `match_channel = admin_assign` ถือว่ารับแล้ว (`saleng_accepted = true`) | ไม่มีปุ่มตอบรับ; นับในโควตาทันที; `accepted_at` = เวลา assign | — (งานเก่าก่อน 2026-12-10 ที่ `saleng_accepted = false` ยังกดตอบรับ/ปฏิเสธได้) | spec 002 ข้อ 3, ข้อ 5 |
| ข้อมูลลูกค้าที่ซาเล้งเห็น | คำขอต้อง `confirmed` แล้ว | เห็นที่อยู่/เบอร์โทรลูกค้า | ระหว่าง `pending_match_confirm` ยังไม่เห็น | spec 002 ข้อ 2 |
| ยกเลิกก่อน Admin confirm | ต้องระบุเหตุผล | ยกเลิกได้อิสระ คำขอกลับเป็น `pending_admin_review` | — | spec 002 ข้อ 5; api-spec `Request Match.cancel_by_saleng` |
| ยกเลิกหลัง Admin confirm | ต้องระบุเหตุผล และเวลาปัจจุบัน ≤ กำหนดเวลาตามสูตร | คำขอกลับเป็น `pending_admin_review`, `cancelled_after_confirm = true` (นับสถิติ) ลูกค้าเห็น "กำลังหาซาเล้งใหม่" | ยกเลิกเองไม่ได้ ต้องขอผ่าน Admin ทางแชท → Admin `release` (ปรับปรุง 2026-12-11: `cancelled_after_confirm = false` ไม่นับสถิติ — user ตัดสิน 2026-12-11: ไม่นับ) | spec 002 ข้อ 5; api-spec `Request Match.cancel_by_saleng` / `release` |
| ปิดงาน + ส่งใบเสร็จ | คำขอ `confirmed` และเป็นของซาเล้งคนนี้; ใบเสร็จต้องถูกต้อง (ผลรวม, ค่าเรียกเก็บตามขั้นน้ำหนัก, ยอดที่ลูกค้าได้รับ) และบันทึกพร้อมการปิดงานในคราวเดียว | `completed` ใบเสร็จปรากฏทั้งฝั่ง User/Admin | ไม่บันทึก (ปิดงานโดยไม่มีใบเสร็จไม่ได้) | spec 002 Background (ปิดงานต้องมีใบเสร็จ — ไม่เปลี่ยน); api-spec `Pickup Request.complete` / `Receipt.create` |

## Sequence Diagram ฉบับเดิม (ก่อน 2026-12-10) — พักไว้ (เปิดเมื่อเปิด self-pick)

> **พักไว้ (เปิดเมื่อเปิด self-pick):** ไดอะแกรมและตารางใน section นี้คือ flow เดิมที่รวมเส้นทาง self-pick — ส่วน self-pick (แท็บ "งานใหม่", กดรับงาน, race-condition check) คงไว้เพื่อเปิดใช้อีกครั้งผ่านการตั้งค่าระบบ; ส่วน admin-assign แบบ `confirm_with_saleng` **เลิกใช้แล้ว** (ใช้ flow หลักด้านบน); การยกเลิกของซาเล้งขณะเปิด self-pick คืนงานเป็น `open_for_saleng` แต่ขณะปิดคืนเป็น `pending_admin_review`; ขั้น OTP ถูกแทนด้วยเบอร์โทร + รหัสผ่านตั้งแต่ 2026-11-07; ส่วน settle ค่าธรรมเนียม 3 ช่องทางยังเป็น scope อนาคต (ยังไม่ implement)

### Sequence Diagram: รับงานและปิดงาน (ฉบับเดิม — พักไว้)

```mermaid
sequenceDiagram
    actor Saleng
    participant Core as Core Application Layer
    participant Matching as Matching/Assignment
    participant OTP as External Identity Verification
    participant Data as Data Store
    actor Admin
    actor User

    Saleng->>Core: ลงทะเบียน/เข้าสู่ระบบด้วยเบอร์โทร (operation: Saleng Account.register / .login)
    Core->>OTP: ขอส่งรหัส OTP ยืนยันตัวตน (operation: Saleng Account.request_otp)
    OTP-->>Saleng: ส่งรหัส OTP ผ่านช่องทางภายนอก
    Saleng->>Core: กรอกรหัส OTP ยืนยันตัวตน (operation: Saleng Account.verify_otp)
    Core->>Data: ตรวจสอบสถานะบัญชี (approval_status / account_status)
    alt ยังไม่ได้รับอนุมัติจาก Admin (approval_status = pending)
        Core-->>Saleng: แจ้งว่าต้องรอ Admin อนุมัติก่อน จึงจะดู/รับงานได้ (จบ)
    else บัญชีถูกระงับ (account_status = suspended)
        Core-->>Saleng: ปฏิเสธ ไม่สามารถรับงานใหม่ได้จนกว่าจะปลดระงับ (จบ)
    else อนุมัติแล้วและใช้งานได้ปกติ (approved / active)
        alt เส้นทาง self-pick
            loop จนกว่าจะพบงานที่สนใจและยังเปิดอยู่
                Saleng->>Core: ดูรายการคำขอที่เปิดอยู่ในพื้นที่ที่สนใจ (operation: Pickup Request.list_open (saleng))
                Core->>Data: ดึงรายการคำขอสถานะ open_for_saleng กรองตาม sub_district
            end
            Saleng->>Matching: กดรับงาน (operation: Request Match.self_pick)
            Matching->>Data: ตรวจสอบว่าคำขอยังไม่มี request_match ที่ active (race condition check)
            alt คำขอถูกสาเล้งคนอื่นรับไปแล้ว
                Matching-->>Saleng: แจ้งว่าคำขอนี้ถูกรับไปแล้ว กลับไปดูรายการใหม่
            else คำขอยังว่าง
                Matching->>Data: สร้าง request_match ใหม่ (match_channel=self_pick, match_status=pending_admin_confirm_user)
            end
        else เส้นทาง admin-assign (ดู journey ที่ 3)
            Note over Admin,Matching: Admin เลือกสาเล้งคนนี้ (operation: Request Match.assign) และ confirm ขั้นที่ 1 กับสาเล้งโดยตรงก่อน (operation: Request Match.confirm_with_saleng)
            Matching->>Data: request_match.match_status = pending_admin_confirm_user
            Matching-->>Saleng: แจ้งงานที่ถูก assign เข้ามาในรายการงานของตน (operation: Request Match.read)
        end
        Note over Admin,Matching: จุดตัดสินใจของมนุษย์: Admin confirm การจับคู่กับ User ขั้นสุดท้าย (ดู journey ที่ 3)
        Admin->>Matching: confirm การจับคู่ (operation: Request Match.confirm_with_user)
        alt ยังไม่ confirm / คำขอถูกจัดการทางอื่น (เช่น ถูก cancel ระหว่างรอ)
            Matching-->>Saleng: งานยังไม่เป็นทางการ กลับไปดูรายการ/รอ
        else confirm แล้ว
            Matching->>Data: request_match.match_status = confirmed, pickup_request.status = confirmed, assigned_saleng_id ตั้งค่า
            Matching-->>Core: แจ้งผลการจับคู่สำเร็จ
            Core-->>Saleng: แสดงรายละเอียดงาน + ข้อมูลติดต่อ User (operation: Pickup Request.read (saleng))
            Note over Saleng,User: เดินทางไปถึงและซื้อขยะ ตกลงราคาสดหน้างานเป็นเงินสด (นอกระบบ)
            alt ไม่สำเร็จ (ไปไม่ถึง/User ไม่อยู่บ้าน/เหตุสุดวิสัย)
                Saleng->>Core: ยกเลิกงานที่รับไว้ (operation: Pickup Request.cancel (saleng))
                Core->>Data: pickup_request.status = open_for_saleng, request_match ที่เกี่ยวข้อง = cancelled
                Core-->>User: แจ้งว่าสาเล้งยกเลิก กำลังรอสาเล้งคนใหม่ (จบ)
            else สำเร็จ
                Saleng->>Core: กดปิดงาน (operation: Pickup Request.complete)
                Saleng->>Core: ส่งใบเสร็จ (operation: Receipt.create) — รายการ [{waste_type_id, weight_kg, line_amount}] หลายรายการได้
                Core->>Data: บันทึกใบเสร็จ (receipt + receipt_item) + อัปเดตสถานะ completed
                Core-->>User: ใบเสร็จปรากฏฝั่ง User (operation: Receipt.read (user))
                Core-->>Admin: ใบเสร็จปรากฏฝั่ง Admin (operation: Receipt.read (admin))
                Core->>Core: คำนวณค่าธรรมเนียมเรียกใช้งาน 20 บาท จาก receipt.total_amount → สร้าง saleng_fee_ledger_entry
                Core-->>Saleng: แจ้งยอดค่าธรรมเนียมค้าง settle (operation: Saleng Fee Settlement.list_own)
                opt เลือกช่องทาง settle ค่าธรรมเนียม (operation: Saleng Fee Settlement.settle)
                    alt เติมเงินล่วงหน้า (settlement_channel = prepaid_wallet)
                        Saleng->>Core: หักค่าธรรมเนียมจากยอด saleng_wallet_balance อัตโนมัติ
                    else โอนเงินชำระเอง (settlement_channel = manual_transfer)
                        Saleng->>Core: แจ้งยืนยันการโอนเงิน
                    else หักเป็นเงินสดหน้าร้านเครือข่าย (settlement_channel = cash_at_partner_shop)
                        Note over Saleng: ชำระตอนนำขยะไปขายต่อที่ร้านเครือข่าย (นอกระบบ)
                    end
                end
                Note over Saleng,Core: (จบ)
            end
        end
    end
```

### สรุป Business Rule / Validation ต่อ step (ฉบับเดิม — พักไว้)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ตรวจสอบสถานะบัญชีหลัง OTP | `approval_status = approved` และ `account_status ≠ suspended` | เข้าดู/รับงานได้ | แจ้งรออนุมัติ หรือปฏิเสธถ้าถูกระงับ (จบ) | spec Business rules: "สาเล้งต้องลงทะเบียนและได้รับการอนุมัติจาก Admin ก่อนจึงจะเห็นและรับงานได้"; "บัญชีที่ถูกระงับจะไม่สามารถ...รับงานใหม่ได้อีก"; database-schema `saleng_account.approval_status` / `account_status` |
| กดรับงาน (self-pick) | คำขอนั้นต้องยังไม่มี `request_match` ที่ `match_status` อยู่ในกลุ่ม active (race condition) | สร้าง `request_match` ใหม่ สถานะ `pending_admin_confirm_user` | แจ้งว่าคำขอถูกรับไปแล้ว กลับไปดูรายการใหม่ | spec Business rules: "คำขอ 1 รายการต้องผูกกับสาเล้งได้เพียง 1 คนเท่านั้น...ต้องหายไปจากรายการ...ทันทีที่มีคนรับงานแล้ว"; api-spec `Request Match.self_pick`; database-schema `request_match` constraint |
| Admin confirm การจับคู่ขั้นสุดท้าย | การตัดสินใจของมนุษย์ (Admin) — ทั้งเส้นทาง self-pick และ admin-assign ต้องผ่านจุดนี้เหมือนกัน | งานเป็นของสาเล้งคนนี้อย่างเป็นทางการ สถานะ `confirmed` | สาเล้งยังไม่เห็นรายละเอียดงาน/ข้อมูลติดต่อ User | spec Business rules: "คำขอต้องผ่านการ confirm จาก Admin กับ user เป็นขั้นสุดท้ายเสมอ ไม่ว่าจะจับคู่ด้วยวิธีใด"; api-spec `Request Match.confirm_with_user` |
| สาเล้งยกเลิกงานที่รับไว้ | เกิดได้ก่อนงานเสร็จสิ้นเท่านั้น (ก่อน `status = completed`) | คำขอย้อนกลับสถานะ `open_for_saleng` เปิดให้สาเล้งคนอื่นรับต่อ | — | spec Business rules: "User หรือ saleng สามารถยกเลิกคำขอได้ก่อนงานเสร็จสิ้น"; api-spec `Pickup Request.cancel (saleng)` |
| ส่งใบเสร็จหลังปิดงาน | ต้องเรียกหลัง `Pickup Request.complete` แล้วเท่านั้น (`request_id` ต้อง `status = completed`) ใบเสร็จมีได้หลายรายการ (ประเภทขยะ/น้ำหนัก/ราคา) ต่อ 1 ใบ | บันทึกใบเสร็จ ปรากฏฝั่ง User และ Admin | — | spec Business rules: "โครงสร้างใบเสร็จ...ประกอบด้วยรายการ...โดยมีได้หลายรายการต่อ 1 ใบเสร็จ"; api-spec `Receipt.create` |
| คำนวณค่าธรรมเนียม | คิด 20 บาทต่อคำขอที่ขายสำเร็จ จาก `receipt.total_amount` หักจากเงินที่ User ได้รับจริง (`user_received_amount`) | สร้าง `saleng_fee_ledger_entry` แจ้งยอดค้าง settle ให้สาเล้ง 1 ใน 3 ช่องทาง | — | spec Business Model: "ค่าธรรมเนียมเรียกใช้งาน...20 บาท...หักออกจากเงินที่ user ได้รับจริง ไม่ใช่หักเพิ่มจากสาเล้ง"; api-spec `Receipt.create` effect / `Saleng Fee Settlement.settle` |

## การเปลี่ยนสถานะที่เกี่ยวข้อง

### Flow หลัก (ปรับปรุง 2026-12-11)

> **ปรับปรุง 2026-12-12:** สถานะคำขอไม่เพิ่ม — เพิ่มแถวการเปลี่ยนแปลงภายใน `confirmed` (ความคืบหน้าฝั่งซาเล้ง) และ `confirmed → cancelled` ตามที่ซาเล้งแจ้ง ไว้ท้ายตาราง; แถว "ซาเล้งยกเลิกเองภายในกำหนดเวลา" ใช้กำหนด 12 ชม.ก่อนรอบนัดแทนสูตรเดิม

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| pending_admin_review | confirmed (request_match: confirmed, admin_assign, saleng_accepted = true) | Admin มอบหมายงานให้ซาเล้ง — งานปรากฏใน "งานของฉัน" พร้อมที่อยู่ลูกค้า |
| confirmed | confirmed (ซาเล้งคนใหม่ — request_match เดิม: reassigned) | Admin เปลี่ยนซาเล้ง — งานหายจากคนเดิม ปรากฏให้คนใหม่ |
| confirmed | pending_admin_review (request_match: cancelled — `cancelled_after_confirm = true` เฉพาะซาเล้งยกเลิกเอง; Admin release = `false` ไม่นับ [ปรับปรุง 2026-12-11]) | ซาเล้งยกเลิกเองภายในกำหนดเวลา หรือ Admin release |
| pending_match_confirm | confirmed | Admin Confirm งาน self-pick / งานเก่า (แม้ซาเล้งยังไม่ตอบรับ) |
| pending_match_confirm | pending_admin_review (request_match: cancelled / rejected) | ซาเล้งยกเลิก/ปฏิเสธ หรือ Admin release ก่อน confirm (self-pick / งานเก่า) |
| confirmed | completed | ซาเล้งปิดงาน + ส่งใบเสร็จในคราวเดียว — (ปรับปรุง 2026-12-12 รอบบ่าย) ใบเสร็จ = รูป 1 รูป สร้างพร้อมการปิดงาน (atomic); งานย้ายไป "ประวัติการรับงาน" และแชทปิด |
| confirmed / pending_match_confirm | pending_admin_review (+ `saleng_return_kind` / `_reason` / `_by` / `_at`) — ใหม่ 2026-12-12 รอบบ่าย | ซาเล้งปฏิเสธ/ยกเลิกเอง (รวม `decline_assignment` ของงานเก่า) — ข้อมูลตีกลับถูกล้างเมื่อ Admin มอบหมายใหม่/ยกเลิกการจับคู่ |
| confirmed (ยังไม่รับทราบ) | pending_admin_review (request_match: **rejected**, `cancelled_after_confirm = true`) — ใหม่ 2026-12-12 | ซาเล้ง "ปฏิเสธงาน" ภายในเวลาเริ่มรอบนัด − 12 ชม. |
| confirmed | confirmed (+ `saleng_acknowledged_at`) — ใหม่ 2026-12-12 | ซาเล้งรับทราบงาน |
| confirmed | confirmed (+ `on_the_way_at`) — ใหม่ 2026-12-12 | ซาเล้งกดกำลังไปรับ (ลูกค้าเห็นขั้น "กำลังไปรับ") |
| confirmed | confirmed (+ `site_issue_reason` / `site_issue_at` + ข้อความอัตโนมัติในแชท Admin) — ใหม่ 2026-12-12 | ซาเล้งแจ้งปัญหาหน้างาน |
| confirmed | confirmed (ล้างความคืบหน้าทั้ง 4) — ใหม่ 2026-12-12 | Admin แก้วัน-เวลานัด (เปลี่ยนจริง) — ซาเล้งต้องรับทราบใหม่ |
| confirmed (มี `site_issue_reason`) | cancelled (request_match: cancelled, `ended_by = admin`, `cancelled_after_confirm = false`) — ใหม่ 2026-12-12 | Admin ยกเลิกคำขอตามที่ซาเล้งแจ้ง |

### Flow หลักฉบับ 2026-12-10 — superseded (พักไว้)

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| pending_admin_review | pending_match_confirm (request_match: pending_admin_confirm_user, admin_assign, saleng_accepted = true) | Admin มอบหมายงานให้ซาเล้ง (journey ที่ 3) — งานปรากฏใน "งานของฉัน" |
| pending_match_confirm | pending_admin_review (request_match: cancelled / rejected) | ซาเล้งยกเลิก/ปฏิเสธ หรือ Admin release ก่อน confirm |
| pending_match_confirm | confirmed | Admin กด "✅ Confirm รายการนี้" |
| confirmed | pending_admin_review (request_match: cancelled — `cancelled_after_confirm = true` เฉพาะซาเล้งยกเลิกเอง; Admin release = `false` ไม่นับ [ปรับปรุง 2026-12-11]) | ซาเล้งยกเลิกเองภายในกำหนดเวลา หรือ Admin release หลังซาเล้งขอผ่านแชท |
| confirmed | completed | ซาเล้งปิดงาน + ส่งใบเสร็จในคราวเดียว |

### ฉบับเดิม — พักไว้ (เปิดเมื่อเปิด self-pick)

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| open_for_saleng | pending_match_confirm (request_match: pending_admin_confirm_user) | สาเล้งกด self-pick สำเร็จ (คำขอยังว่าง) |
| open_for_saleng | pending_match_confirm (request_match: pending_admin_confirm_user หลัง confirm_with_saleng) | Admin เลือก assign + confirm ขั้นที่ 1 กับสาเล้ง |
| pending_match_confirm | confirmed | Admin confirm การจับคู่ขั้นสุดท้ายกับ User |
| confirmed | open_for_saleng | สาเล้งยกเลิกงานที่รับไว้ (ไม่สำเร็จ) |
| confirmed | completed | สาเล้งปิดงาน + ส่งใบเสร็จสำเร็จ |
| (ใบเสร็จสร้างใหม่) | saleng_fee_ledger_entry.settlement_status: pending → settled | สาเล้งเลือกช่องทาง settle ค่าธรรมเนียม |

## สมมติฐานและข้อจำกัด

- (ปรับปรุง 2026-12-12 รอบบ่าย) ระบบไม่ตรวจว่ารูปใบเสร็จอ่านได้/ตรงกับงานจริง — Admin ตรวจด้วยตาตอนบันทึกยอดขาย ใบเสร็จแก้ไม่ได้หลังส่ง ถ้ารูปไม่ชัดต้องประสานนอกระบบ
- (ปรับปรุง 2026-12-12 รอบบ่าย) การปิดแชทของงาน `completed` บังคับฝั่งการใช้งาน ชั้นข้อมูลยังไม่ตรวจ (ตาม [[../api-spec|api-spec]] หมายเหตุ Saleng Chat Message / คำถามเปิดข้อ 11)
- (ปรับปรุง 2026-12-12 รอบบ่าย) ไดอะแกรม/ตารางที่ superseded ด้านล่างยังอ้าง `Receipt.create` แบบรายการและการตรวจผลรวม/ค่าเรียกเก็บตามขั้นน้ำหนัก — คงไว้เป็นประวัติการตัดสินใจ ใช้กับใบเสร็จเก่าก่อน 2026-12-12 เท่านั้น
- (ปรับปรุง 2026-12-12) ลำดับ "ต้องรับทราบก่อน" และกำหนดปฏิเสธ/ยกเลิก 12 ชม.ก่อนรอบนัด ตรวจฝั่งการใช้งานเท่านั้น — ชั้นข้อมูลบังคับแค่ว่าซาเล้งเจ้าของงานแก้ได้เฉพาะ `saleng_acknowledged_at` / `on_the_way_at` / `site_issue_reason` / `site_issue_at` บนคำขอ `confirmed` (status คงเดิม)
- (ปรับปรุง 2026-12-12) ซาเล้งไม่มีแชทกับลูกค้า — ติดต่อลูกค้าด้วยการโทรจาก `contact_phone` เท่านั้น เรื่องอื่นผ่านแชท Admin
- (ปรับปรุง 2026-12-12) "ปฏิเสธงาน" ก่อนรับทราบนับในสถิติยกเลิกหลังยืนยันเหมือนการยกเลิก เพราะคำขอเป็น `confirmed` ตั้งแต่มอบหมายแล้ว
- (ปรับปรุง 2026-12-11) การที่ซาเล้ง "ควรขอให้ Admin เปลี่ยนซาเล้ง" แทนการยกเลิกเองเป็นแนวปฏิบัติ ไม่ได้บังคับในระบบ — ซาเล้งยังยกเลิกเองได้ภายในกำหนดเวลา แต่จะถูกนับเป็นการยกเลิกหลัง confirm
- (ปรับปรุง 2026-12-11) ข้อ "ข้อมูลลูกค้าที่ซาเล้งเห็น — ระหว่าง `pending_match_confirm` ยังไม่เห็น" ยังเป็นจริง แต่มีผลเฉพาะงาน self-pick / งานเก่า เพราะงานที่ Admin มอบหมายเป็น `confirmed` ตั้งแต่ต้น
- (ปรับปรุง 2026-12-10) Flow หลักยึดตาม [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] หัวข้อ "ปรับปรุง 2026-12-10" — ซาเล้งเห็นเฉพาะงานที่ Admin มอบหมายให้ตน; ข้อที่เกี่ยวกับการมองเห็นงานเปิด (`open_for_saleng`) มีผลเฉพาะเมื่อเปิด self-pick
- (ปรับปรุง 2026-12-10) กำหนดเวลายกเลิกและการตรวจโควตาเป็นกติกาฝั่งการใช้งาน ส่วนการบังคับสิทธิ์ระดับข้อมูลตรวจแค่ว่าเปลี่ยนสถานะ/field ได้ตามสิทธิ์ (ข้อจำกัดที่ทราบอยู่แล้ว)

- Diagram นี้ขยายจาก sequence diagram journey ที่ 2 ใน [[../high-level-architecture|high-level-architecture]] โดยเปลี่ยนเส้นทาง admin-assign จาก note บรรยาย (ในเอกสารต้นทาง) ให้เป็น `alt` block เต็มรูปแบบเทียบเคียงกับ self-pick เพื่อให้เห็น interaction ชัดเจนขึ้น และเพิ่ม 3 ช่องทาง settle ค่าธรรมเนียมเป็น `alt` ย่อยตาม Business Model ของสเปก
- โปรเจกต์นี้มี [[../api-spec|api-spec]] และ [[../database-schema|database-schema]] ครบแล้วครอบคลุม journey นี้ทั้งหมด ทุก message ที่เป็นการเรียกดำเนินการจึงผูกกับ operation จริง (ระบุกำกับด้วย `(operation: ...)`)
- ~~ขั้นตอน OTP ในไดอะแกรมแสดงเฉพาะเส้นทางสำเร็จ (ขอรหัส → ได้รับรหัส → กรอกรหัส) ตามที่ journey doc ต้นฉบับและ api-spec (`request_otp` → `verify_otp`) ระบุไว้เพียงเท่านี้ ไม่ได้เพิ่ม error path ของ OTP (เช่น รหัสผิด/หมดอายุ) เพราะ journey doc/spec/api-spec ไม่ได้ระบุรายละเอียดนี้ไว้ — ไม่ใช่การเดา จึงไม่นำมาใส่ในไดอะแกรม~~ — **(ปรับปรุง 2026-12-13) ใช้เฉพาะไดอะแกรมฉบับเดิมที่พักไว้:** OTP ถูกแทนที่ตั้งแต่ 2026-11-07 — สาเล้งเข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (`Saleng Account.login`) ไม่มี OTP และ api-spec ระบุว่า `request_otp` / `verify_otp` ไม่ถูกใช้ใน MVP ([[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] กล่อง "อัปเดต 2026-11-07", [[../api-spec|api-spec]] หมายเหตุใต้ Saleng Account)
- `top_up_wallet` (การเติมเงินเข้า wallet ก่อนใช้ช่องทาง prepaid_wallet) ไม่ได้วาดเป็น step แยกในไดอะแกรมนี้ เพราะเป็น operation ที่เกิดขึ้นก่อนหน้า flow การปิดงาน (ไม่ผูกกับ journey นี้โดยตรง) — ดูรายละเอียดที่ [[../api-spec#Saleng Fee Settlement|api-spec]]

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

- (2026-12-12 รอบบ่าย) `Saleng Fee Settlement` (ไดอะแกรมฉบับเดิม — พักไว้) ยังอ้างค่าธรรมเนียมจากใบเสร็จแบบรายการ เมื่อใบเสร็จเป็นรูปแล้ว ถ้าจะเก็บค่าธรรมเนียมจากซาเล้งจริงต้องตัดสินว่าจะอิงยอดขายที่ Admin บันทึก (ไม่บังคับ) หรือไม่ (ดู [[../api-spec|api-spec]] คำถามเปิดข้อ 10)

- (2026-12-10) [[../api-spec|api-spec]] ปรับตาม flow ใหม่แล้ว (ยุติการจับคู่ → `pending_admin_review`; `assign` ถือว่าซาเล้งรับแล้วทันที) — เหลือเพียงการตั้งค่าเปิด/ปิด self-pick ที่ยังไม่มี operation (ดูคำถามเปิดข้อ 14 ใน [[../database-schema|database-schema]])
- ~~(2026-12-10) การแจ้งเตือนซาเล้งเมื่อมีงานถูกมอบหมายเข้ามา (push/badge) ยังไม่ระบุใน spec — ขั้นต่ำคือรายการ "งานของฉัน"~~ — **ปิดบางส่วน 2026-12-12:** มีตัวนับงานที่ยังไม่รับทราบ (+งานเก่ารอตอบรับ) + ข้อความใหม่จาก Admin ในชื่อแท็บหน้างาน และ badge บนหน้าจอมือถือจำลอง (สำหรับ demo — แจ้งเตือนเฉพาะขณะเปิดหน้า) ส่วน push notification จริงยังไม่ทำ

- กรณี Admin **ปฏิเสธจริง** การจับคู่ที่สาเล้งกด self-pick ไว้ (ไม่ใช่แค่ยังไม่ confirm) สิทธิ์ของสาเล้งคนนั้นควรเป็นอย่างไร — ยังไม่มีคำตอบจากสเปก (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 2 และ [[../api-spec|api-spec]] คำถามเปิดข้อ 1) ไดอะแกรมข้างต้นจึงครอบคลุมเฉพาะกรณี "ยังไม่ confirm" เท่านั้น ไม่ได้วาด `Request Match.reject` เพราะยังไม่มี business rule รองรับผลลัพธ์ที่ชัดเจน
- ผลกระทบต่องานที่ค้างอยู่เมื่อบัญชีสาเล้งถูกระงับระหว่างมีงานที่รับไว้แล้วยังไม่เสร็จสิ้น — ยังไม่มีคำตอบจากสเปก (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 3 และ [[../database-schema|database-schema]] คำถามเปิดข้อ 2)
- `top_up_wallet` ควรเป็น operation ที่ Saleng เรียกเอง, Admin เป็นผู้บันทึกแทน, หรือทั้งสองฝ่าย — ยังไม่มีคำตอบ (ดู [[../api-spec|api-spec]] คำถามเปิดข้อ 3)

## Reference

- [[../../01-prototypes/20260820-002-saleng-job-fulfillment-journey|Saleng — รับงานและปิดงาน (Job Fulfillment) Journey]]
- [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign (spec 002)]]
- [[../high-level-architecture|high-level-architecture]]
- [[../api-spec|api-spec]]
- [[../database-schema|database-schema]]
- [[20260820-001-user-pickup-request-detailed-design|User — Pickup Request Detailed Design]]
- [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]]
- [[index|detailed-design]]
