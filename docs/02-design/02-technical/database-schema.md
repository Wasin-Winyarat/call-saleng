# Database Schema (Conceptual)

> เอกสารนี้อธิบายโครงสร้างข้อมูลในระดับแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ database engine หรือ data type เฉพาะเจาะจงใดๆ** การเลือก engine จริงจะอยู่ในเอกสารแยกต่างหากภายใต้โฟลเดอร์เดียวกันนี้เมื่อถึงขั้นตอนออกแบบเชิงเทคนิค

## ภาพรวม

เอกสารนี้สกัดโครงสร้างข้อมูลจาก [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]] ทั้งฉบับ ครอบคลุมทั้ง 3 บทบาท (User/Saleng/Admin) โดยอ้างอิงชื่อ component เชิงแนวคิดจาก [[high-level-architecture|High-Level Architecture (Conceptual)]] ให้สอดคล้องกัน — โดยเฉพาะ **Data Store** (เก็บบัญชี/คำขอ/การจับคู่/ใบเสร็จ/ราคากลาง), **Media/File Storage** (เก็บรูปถ่ายขยะแยกต่างหาก — ในเอกสารนี้ตาราง `request_photo` เก็บเพียง reference ไปยังไฟล์ ไม่ใช่ไฟล์จริง) และ **Matching/Assignment** (สะท้อนเป็นตาราง `request_match` แยกจากตาราง `pickup_request` หลัก เพื่อรองรับกลไก self-pick/admin-assign และเตรียมพร้อมสำหรับ auto-matching ในอนาคตตามที่ระบุใน high-level-architecture)

**อัปเดต 2026-11-07:** ต่อยอดตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign และการจัดการสาเล้ง]] (spec 002 — หัวข้อ "ผลกระทบต่อเอกสารอื่น" ข้อ 7) ให้ตรงกับสิ่งที่พัฒนาจริงในรอบนี้แล้ว ได้แก่ การสมัคร/อนุมัติสาเล้งพร้อมเอกสาร (`saleng_account` + ตารางใหม่ `saleng_document`), ตำบลที่รับงานหลายค่า, field การจับคู่ที่ denormalize ไว้ใน `pickup_request`, ชุดสถานะใหม่ของ `request_match` (สาเล้งต้องตอบรับงานที่ Admin มอบหมาย, การยุติการจับคู่โดยสาเล้ง/Admin), และห้องแชท Admin–สาเล้ง (ตารางใหม่ `saleng_chat_message`)

**ปรับปรุง 2026-12-10:** ปรับตาม block "ปรับปรุง 2026-12-10" ของ [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] (เปลี่ยนวิธีจับคู่เป็น Admin-assign เป็นหลัก) — ไม่มีตาราง/field ใหม่ เปลี่ยนเฉพาะ flow สถานะและความหมายของ field เดิม:
- Admin มอบหมายสาเล้งได้ทันทีจาก `pending_admin_review` (ไม่ต้องผ่าน `open_for_saleng` ก่อน) → `pending_match_confirm` โดย `match_channel = admin_assign` และ **ถือว่าสาเล้งรับงานแล้วทันที** (`saleng_accepted = true`, `accepted_at = assigned_at`) แถว `request_match` สร้างเป็น `pending_admin_confirm_user` ทันที → Admin กด Confirm → `confirmed` (ไม่มีขั้นรอสาเล้งตอบรับ)
- **Self-pick (`open_for_saleng` + `self_pick`) พักไว้** — ปิดด้วยการตั้งค่าระบบ แต่ค่า enum, field และกติกาสิทธิ์ทั้งหมดยังคงไว้รองรับการเปิดใช้อีกครั้ง
- การยุติการจับคู่ (Admin ยกเลิกการจับคู่ / สาเล้งยกเลิกหรือปฏิเสธ) คืนคำขอเป็น `pending_admin_review` — หรือ `open_for_saleng` เมื่อเปิด self-pick
- สถานะ `pending_saleng_accept` (สาเล้งต้องกดตอบรับ) คงไว้สำหรับงานที่ถูกมอบหมายก่อนการเปลี่ยนนี้ซึ่งยังมี `saleng_accepted = false` เท่านั้น

**ปรับปรุง 2026-12-11:** Admin มอบหมาย = ยืนยันรายการทันที และ Admin เปลี่ยนตัวสาเล้งได้ (ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน) — **ข้อความ "Admin มอบหมาย → `pending_match_confirm` + แถว `pending_admin_confirm_user` → Admin กด Confirm" ในบล็อก 2026-12-10 ด้านบนถูกแทนที่แล้ว**:
- Admin มอบหมายสาเล้งจาก `pending_admin_review` (หรือ `open_for_saleng`) → คำขอเป็น **`confirmed` ทันที** (`saleng_accepted = true`, `assigned_at` = `accepted_at` = `match_confirmed_at` = เวลาที่มอบหมาย) แถว `request_match` ใหม่สร้างเป็น `confirmed` พร้อม `confirmed_at`/`confirmed_by` ทันที — การมอบหมายใหม่ไม่สร้างแถว `pending_admin_confirm_user` แล้ว
- **เปลี่ยนตัวสาเล้ง (reassign)**: Admin เปลี่ยนสาเล้งของคำขอที่ `confirmed` หรือ `pending_match_confirm` ได้ตลอดจนกว่างานจะ `completed` — แถวเดิมเป็น **`reassigned`** (ค่าใหม่ของ `match_status`) พร้อม field ใหม่ `reassigned_at`, `replaced_by_match_id`; แถวใหม่เป็น `confirmed`; คำขอยังคง `confirmed` แต่กลุ่ม field การจับคู่เป็นของสาเล้งคนใหม่ — **ไม่นับเป็นการยกเลิก/ปฏิเสธของสาเล้ง**
- Admin Confirm (`pending_match_confirm` → `confirmed`) เหลือไว้สำหรับงานค้างจาก self-pick/งานเก่าเท่านั้น และกดได้แม้ `saleng_accepted = false` (ตั้ง `saleng_accepted = true` + `accepted_at` ให้)
- การยกเลิกของสาเล้งในงานที่ Admin มอบหมาย จึงเป็นการยกเลิก **หลังยืนยัน** เสมอ (อยู่ภายใต้กำหนดเวลายกเลิก และนับ `cancelled_after_confirm`)
- **Admin ยกเลิกการจับคู่ไม่นับเป็นสถิติของสาเล้ง** (user ตัดสิน 2026-12-11: ไม่นับ) — แม้คำขอเป็น `confirmed` แล้ว แถว `request_match` เป็น `cancelled` พร้อม `ended_by = admin`, `end_reason`, `ended_at` และ `cancelled_after_confirm = false` (ก่อน confirm เป็น `rejected`, `false` เช่นกัน)

**ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** `chat_message` เพิ่ม field ไม่บังคับ **`auto_message`** (enum: `saleng_changed`) ระบุว่าเป็นข้อความที่ระบบสร้างอัตโนมัติ — การเปลี่ยนตัวสาเล้ง (reassign) สร้างแถว `chat_message` 1 แถวถึงลูกค้าพร้อมกันกับการเปลี่ยน (`sender_role = admin`, `sender_id` = Admin ผู้เปลี่ยน, `auto_message = saleng_changed`, ข้อความมีชื่อ/เบอร์ติดต่อ/ทะเบียนรถ (ถ้ามี) ของสาเล้งคนใหม่) — ไม่มีตารางแชทลูกค้า–สาเล้ง (Admin เป็นคนกลาง) ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]]

**ปรับปรุง 2026-12-12 (ความคืบหน้างานฝั่งสาเล้ง + กำหนดปฏิเสธ/ยกเลิก 12 ชม.):** ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] ที่ปรับปรุงคู่กัน — **`pickup_request.status` ยังมี 6 ค่าเดิม** ไม่เพิ่มสถานะ:
- `pickup_request` เพิ่ม **กลุ่ม field ความคืบหน้าฝั่งสาเล้ง** (ไม่บังคับ ใช้กับคำขอ `confirmed`): `saleng_acknowledged_at` (สาเล้งกด "รับทราบงาน" — ต้องมีก่อนกำลังไปรับ/แจ้งปัญหา/ปิดงาน), `on_the_way_at` (กด "กำลังไปรับ" ครั้งเดียว ไม่บังคับ — ลูกค้าเห็นขั้น "กำลังไปรับ"), `site_issue_reason` + `site_issue_at` (แจ้งปัญหาหน้างาน) — สาเล้งเจ้าของงานแก้ได้**เฉพาะ 4 field นี้**บนคำขอ `confirmed` (สถานะไม่เปลี่ยน)
- ทั้ง 4 field **ถูกล้างเป็นค่าว่าง** เมื่อ: Admin เปลี่ยนตัวสาเล้ง, ยกเลิกการจับคู่, สาเล้งปฏิเสธ/ยกเลิก, Admin แก้ `requested_date`/`time_slot` ของคำขอ `confirmed` (เปลี่ยนจริง) — สาเล้งต้องรับทราบใหม่
- สาเล้ง**ปฏิเสธ** (ก่อนรับทราบ) → `request_match.match_status = rejected`; **ยกเลิก** (หลังรับทราบ) → `cancelled` — ทั้งสองกรณี `ended_by = saleng`, `cancelled_after_confirm = true` (คำขอเป็น `confirmed` แล้ว) และคำขอกลับเป็น `pending_admin_review`
- ~~กำหนดยกเลิก = เวลาเริ่มรอบนัด − min(6 ชม., (เวลาเริ่มรอบนัด − accepted_at)/2)~~ *(แทนที่ 2026-12-12)* กำหนดปฏิเสธ/ยกเลิกเองของสาเล้ง = **เวลาเริ่มรอบนัด − 12 ชม.** (ไม่ใช้ `accepted_at` แล้ว)
- Admin **ยกเลิกคำขอจาก `confirmed`** ได้เมื่อมี `site_issue_reason` — คำขอ → `cancelled` (`cancel_reason` เติมให้ "ซาเล้งแจ้งว่า…") และแถว `request_match` ที่ active → `cancelled`, `ended_by = admin`, `cancelled_after_confirm = false` ในขั้นตอนเดียว
- `saleng_chat_message` เพิ่ม field ไม่บังคับ **`auto_message`** (enum: `site_issue`) — การแจ้งปัญหาหน้างานสร้างแถว 1 แถว (`sender_role = saleng`, ข้อความ "⚠️ แจ้งปัญหาหน้างาน: {เหตุผล}") พร้อมกันกับการบันทึก `site_issue_reason`

**ปรับปรุง 2026-12-12 (รอบบ่าย — ใบเสร็จเป็นรูปถ่าย / Admin บันทึกยอดขาย / ซาเล้งตีกลับ / ราคากลางแบบข้อความ / ขั้นค่าเรียกเก็บที่ Admin แก้ได้):** ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14–18 + Scope ฌ และ [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user stories 27–29 ที่ปรับปรุงคู่กัน — **`pickup_request.status` ยังมี 6 ค่าเดิม**:
- `receipt` **เปลี่ยนเป็นรูปใบเสร็จที่เขียนด้วยมือ 1 รูป (บังคับ)** + ชื่อซาเล้ง + เวลาส่ง — สร้างพร้อมการปิดงาน (`completed`) แบบ atomic ในขั้นตอนเดียว แก้/ลบไม่ได้; field ตัวเลขเดิม (`total_weight_kg`, `total_amount`, `platform_fee_amount`, `user_received_amount`) และตาราง `receipt_item` **เหลือเป็นข้อมูล legacy อ่านอย่างเดียว** ของใบเสร็จที่ส่งก่อน 2026-12-12 (ยังแสดงเป็นตาราง) — ระบบ**ไม่คำนวณค่าเรียกเก็บจากใบเสร็จอัตโนมัติแล้ว**
- `pickup_request` เพิ่ม **กลุ่ม field บันทึกยอดขายของ Admin** (`sales_record` — ไม่บังคับ, เฉพาะคำขอ `completed`, แก้ไขภายหลังได้, ลูกค้า/ซาเล้งไม่เห็น)
- `pickup_request` เพิ่ม **กลุ่ม field ซาเล้งตีกลับ** (`saleng_return_kind`/`saleng_return_reason`/`saleng_return_by`/`saleng_return_at`) — เขียนเมื่อซาเล้งปฏิเสธ/ยกเลิกเอง ล้างเมื่อ Admin มอบหมายใหม่หรือยกเลิกการจับคู่
- `waste_reference_price` เพิ่ม **`price_text`** (ราคาเป็นข้อความ ≤ 60 ตัวอักษร) แทน `price_per_kg` ได้ — มีอย่างใดอย่างหนึ่ง
- **ตารางใหม่ `pickup_fee_setting`** — การตั้งค่าค่าเรียกเก็บขยะ 3 ขั้นตามน้ำหนัก (Admin แก้ได้, ทุกคนอ่านได้แม้ไม่เข้าสู่ระบบ)
- `chat_message` / `saleng_chat_message` ส่งเพิ่มไม่ได้เมื่อคำขอ `completed`; `request_photo` อ่านได้โดยซาเล้งที่ได้รับมอบหมายงานนั้น (ไม่มี field ใหม่ — เป็นกติกาสิทธิ์)

แบ่งกลุ่มตารางออกเป็น 7 กลุ่มตามบทบาทและ business rule ของสเปก:

1. **บัญชีผู้ใช้ทั้ง 3 บทบาท** — `user_account`, `user_address`, `saleng_account`, `saleng_document`, `admin_account`
2. **คำขอเรียกรถซาเล้งและรายละเอียดประกอบ** — `pickup_request`, `pickup_request_waste_item`, `request_photo`
3. **ราคากลางอ้างอิงและค่าเรียกเก็บ** — `waste_type`, `waste_reference_price`, `pickup_fee_setting` (ใหม่ 2026-12-12)
4. **การจับคู่งาน (self-pick / admin-assign)** — `request_match`
5. **ใบเสร็จและค่าธรรมเนียม platform** — `receipt`, `receipt_item`, `saleng_fee_ledger_entry`, `saleng_wallet_balance`
6. **การสื่อสาร** — `chat_message` (User–Admin), `saleng_chat_message` (Admin–สาเล้ง)
7. **เผื่อรองรับโมเดลธุรกิจในอนาคต (future scope, minimal)** — `membership_tier`, `ad_banner`

## ER Diagram

```mermaid
erDiagram
    user_account ||--o{ user_address : "บันทึกที่อยู่ไว้ใช้ซ้ำ (สูงสุด 2 รายการ/user)"
    user_account ||--o{ pickup_request : "สร้างคำขอ"
    user_address |o--o{ pickup_request : "ถูกเลือกใช้เป็นที่อยู่ต้นแบบ (ไม่บังคับ)"
    waste_type ||--o{ pickup_request_waste_item : "จัดประเภทขยะโดยประมาณ"
    pickup_request ||--o{ pickup_request_waste_item : "ระบุประเภทขยะโดยประมาณ"
    pickup_request ||--o{ request_photo : "แนบรูปถ่ายขยะ (สูงสุด 5 ภาพ)"
    pickup_request ||--o{ request_match : "มีความพยายามจับคู่ (self-pick/admin-assign)"
    pickup_request |o--o| request_match : "ชี้การจับคู่ที่ active อยู่ (active_match_id)"
    saleng_account ||--o{ request_match : "รับ/ถูกมอบหมายงาน"
    request_match |o--o| request_match : "ถูกแทนที่เมื่อเปลี่ยนซาเล้ง (replaced_by_match_id)"
    saleng_account |o--o{ pickup_request : "ผูกเป็นสาเล้งปัจจุบัน (assigned_saleng_id)"
    admin_account |o--o{ request_match : "มอบหมาย/confirm/ยุติการจับคู่"
    saleng_account ||--o{ saleng_document : "แนบเอกสารสมัคร (รูปรถ/รูปบัตรประชาชน)"
    saleng_account ||--o{ saleng_chat_message : "สนทนากับ Admin ต่องาน"
    pickup_request ||--o{ saleng_chat_message : "มีบทสนทนา Admin–สาเล้งประกอบงาน"
    admin_account |o--o{ saleng_chat_message : "ส่งข้อความ (ฝั่ง admin)"
    pickup_request |o--o| receipt : "มีใบเสร็จ (รูปถ่าย) สร้างพร้อมปิดงาน"
    saleng_account ||--o{ receipt : "ส่งใบเสร็จ"
    waste_type ||--o{ receipt_item : "จัดประเภทรายการในใบเสร็จ (legacy)"
    receipt ||--o{ receipt_item : "รายการของใบเสร็จเก่า (legacy อ่านอย่างเดียว)"
    waste_type ||--o| waste_reference_price : "มีราคากลางอ้างอิง (ต่อกก. หรือข้อความ)"
    admin_account ||--o{ waste_reference_price : "ตั้ง/อัปเดตราคากลาง"
    admin_account |o--o{ pickup_fee_setting : "แก้ขั้นค่าเรียกเก็บขยะ"
    admin_account |o--o{ pickup_request : "บันทึกยอดขายจากรูปใบเสร็จ (sales_record)"
    receipt ||--o{ saleng_fee_ledger_entry : "คำนวณค่าธรรมเนียมเรียกใช้งานจากยอดใบเสร็จ"
    saleng_account ||--o{ saleng_fee_ledger_entry : "มียอดค่าธรรมเนียมค้าง/ชำระแล้ว"
    saleng_account |o--o| saleng_wallet_balance : "มียอดเงินใน wallet (ช่องทาง settle ที่ 1)"
    pickup_request ||--o{ chat_message : "มีบทสนทนาประกอบคำขอ"
    user_account |o--o{ chat_message : "ส่งข้อความ (ฝั่ง user)"
    admin_account |o--o{ chat_message : "ส่งข้อความ (ฝั่ง admin)"
    admin_account |o--o{ saleng_account : "อนุมัติ/ระงับบัญชีสาเล้ง"
    admin_account |o--o{ user_account : "ระงับบัญชี user"
    membership_tier |o--o{ saleng_account : "สังกัดระดับสมาชิก (future scope)"
    admin_account |o--o{ ad_banner : "จัดการ banner โฆษณา (future scope)"

    user_account {
        text id PK
        text full_name
        text phone_number
        enum status
    }
    user_address {
        text id PK
        ref user_id FK
        text address_text
        text sub_district
    }
    saleng_account {
        text id PK
        text full_name
        text phone_number
        text vehicle_plate
        text service_sub_districts
        enum otp_verification_status
        enum approval_status
        enum account_status
        ref membership_tier_id FK
    }
    saleng_document {
        text id PK
        ref saleng_id FK
        enum doc_type
        text file_reference
        datetime uploaded_at
    }
    admin_account {
        text id PK
        text full_name
        text login_identifier
    }
    waste_type {
        text id PK
        text name
        boolean is_active
    }
    waste_reference_price {
        text id PK
        ref waste_type_id FK
        decimal price_per_kg
        text price_text
    }
    pickup_fee_setting {
        text id PK
        decimal low_kg
        decimal high_kg
        decimal fee_low
        decimal fee_mid
        decimal fee_high
        ref updated_by FK
    }
    pickup_request {
        text id PK
        ref user_id FK
        ref saved_address_id FK
        ref assigned_saleng_id FK
        ref active_match_id FK
        enum match_channel
        boolean saleng_accepted
        date requested_date
        enum time_slot
        enum status
        datetime opened_at
        datetime accepted_at
        datetime saleng_acknowledged_at
        datetime on_the_way_at
        text site_issue_reason
        enum saleng_return_kind
        text saleng_return_by
        decimal sales_total_amount
        ref sales_recorded_by FK
    }
    pickup_request_waste_item {
        text id PK
        ref request_id FK
        ref waste_type_id FK
    }
    request_photo {
        text id PK
        ref request_id FK
        text file_reference
    }
    request_match {
        text id PK
        ref request_id FK
        ref saleng_id FK
        enum match_channel
        enum match_status
        enum ended_by
        boolean cancelled_after_confirm
        ref replaced_by_match_id FK
    }
    receipt {
        text id PK
        ref request_id FK
        ref saleng_id FK
        text receipt_image_reference
        text saleng_name
        datetime submitted_at
        decimal total_amount
        decimal platform_fee_amount
    }
    receipt_item {
        text id PK
        ref receipt_id FK
        ref waste_type_id FK
        decimal weight_kg
        decimal line_amount
    }
    saleng_fee_ledger_entry {
        text id PK
        ref saleng_id FK
        ref receipt_id FK
        decimal fee_amount
        enum settlement_channel
        enum settlement_status
    }
    saleng_wallet_balance {
        text id PK
        ref saleng_id FK
        decimal balance_amount
    }
    chat_message {
        text id PK
        ref request_id FK
        enum sender_role
        text message_text
        enum auto_message
    }
    saleng_chat_message {
        text id PK
        ref request_id FK
        ref saleng_id FK
        enum sender_role
        text message_text
    }
    membership_tier {
        text id PK
        text tier_name
        number priority_rank
    }
    ad_banner {
        text id PK
        text title
        enum status
    }
```

## รายละเอียดตาราง

### user_account

เก็บบัญชี User/เจ้าของขยะ ตาม [[../../01-requirements/feature-list#User|สมัครสมาชิก/เข้าสู่ระบบ]] และ [[../../01-requirements/feature-list#User|จัดการโปรไฟล์ส่วนตัว]] `phone_number` ใช้เป็นข้อมูลติดต่อที่ส่งต่อให้สาเล้งเห็นหลัง match confirm ตาม business rule เรื่องการแลกข้อมูลติดต่อ

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงเฉพาะของบัญชี |
| full_name | text | ใช่ | ชื่อผู้ใช้ ใช้เป็นค่าเริ่มต้นของ `contact_name` ตอนสร้างคำขอ |
| phone_number | text | ใช่ | เบอร์โทรติดต่อ, unique, ใช้เป็นค่าเริ่มต้นของ `contact_phone` และเป็นข้อมูลที่ส่งให้สาเล้งเห็นหลัง confirm |
| status | enum | ใช่ | `active` / `suspended` — ตาม business rule "Admin ระงับบัญชี user ที่ทำผิดกฎ" บัญชี `suspended` ไม่สามารถสร้างคำขอใหม่ได้ |
| created_at | datetime | ใช่ | วันเวลาที่สมัครสมาชิก |
| suspended_at | datetime | ไม่ | วันเวลาที่ถูกระงับ (null ถ้ายัง active) |
| suspended_by | reference → admin_account | ไม่ | Admin ที่กดระงับบัญชีนี้ |
| suspend_reason | text | ไม่ | เหตุผลการระงับ เพื่อใช้อ้างอิงภายหลัง |

### user_address

รองรับ [[../../01-requirements/feature-list#User|เลือกใช้ที่อยู่ที่บันทึกไว้ในโปรไฟล์แทนกรอกใหม่]] เป็นที่อยู่ "ต้นแบบ" ที่ User เลือกดึงมาใช้ตอนสร้างคำขอได้ — ไม่ใช่ที่อยู่จริงที่ผูกกับคำขอแต่ละครั้ง (ที่อยู่จริงของคำขอถูก snapshot แยกไว้ใน `pickup_request` เพื่อไม่ให้เปลี่ยนย้อนหลังถ้า User แก้ไขที่อยู่ในโปรไฟล์ภายหลัง)

**Business rule (ยืนยันแล้ว):** 1 บัญชี User บันทึกที่อยู่ต้นแบบไว้ใช้ซ้ำได้ **สูงสุด 2 รายการ** (เช่น "บ้าน" กับ "ที่ทำงาน/ร้าน") — เป็นการตัดสินใจเชิง business จริง ไม่ใช่แค่ข้อจำกัดทาง implementation แม้ requirement spec ต้นทางจะไม่ได้ระบุตัวเลขนี้ตรงๆ

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงที่อยู่ |
| user_id | reference → user_account | ใช่ | เจ้าของที่อยู่นี้ |
| label | text | ไม่ | ป้ายกำกับที่อยู่ เช่น "บ้าน", "ร้าน" |
| address_text | text | ใช่ | รายละเอียดที่อยู่ |
| sub_district | text | ไม่ | ตำบลภายในเขตเทศบาลนครเชียงราย (เวียง / รอบเวียง / ริมกก / สันทราย) ใช้ประกอบการกรองรายการของสาเล้ง (ดูหมายเหตุใน "สมมติฐานและข้อจำกัด") |
| village_no | text | ไม่ | หมู่ที่ — บังคับเมื่อตำบลมีหมู่: รอบเวียง 1–26, ริมกก 1–6, สันทราย 6 และ 13; ตำบลเวียงไม่มีหมู่ (เว้นว่าง) |
| landmark | text | ไม่ | จุดสังเกตเพิ่มเติม |
| gps_latitude | decimal | ไม่ | พิกัด GPS (ทางเลือกแทน/เสริมที่อยู่ ตาม business rule "ที่อยู่ หรือพิกัด GPS") |
| gps_longitude | decimal | ไม่ | พิกัด GPS |
| is_default | boolean | ใช่ | ที่อยู่เริ่มต้นที่แนะนำตอนสร้างคำขอ |
| created_at | datetime | ใช่ | วันเวลาที่บันทึกที่อยู่นี้ |

Constraint: จำนวนแถวของ `user_address` ต่อ `user_id` ต้องไม่เกิน **2** ตาม business rule ข้างต้น

### saleng_account

เก็บบัญชี Saleng/คนขับ ตาม [[../../01-requirements/feature-list#Saleng|ลงทะเบียน/เข้าสู่ระบบ]] และ business rule ข้อ 6 "การสมัครและสถานะบัญชีสาเล้ง" ของ [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] บังคับใช้ business rule "สาเล้งต้องได้รับการอนุมัติจาก Admin ก่อนจึงจะเห็นและรับงานได้" ผ่าน `approval_status` แยกจาก `account_status` (สถานะระงับ) เพื่อให้ตรวจสอบเงื่อนไข "อนุมัติแล้ว" และ "ไม่ถูกระงับ" ได้อิสระจากกัน

ข้อมูลสมัครตาม spec 002: ชื่อ, เบอร์โทร, ทะเบียนรถ, รูปรถ, รูปบัตรประชาชน และตำบลที่รับงาน (หลายตำบล) — รูปทั้งสองแบบแยกเก็บในตาราง [[#saleng_document|saleng_document]] ไม่เก็บในตารางนี้ ระหว่าง `approval_status = pending` สาเล้งเข้าสู่ระบบได้แต่ยังไม่เห็นงานใดๆ

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงบัญชีสาเล้ง (ผูกกับตัวตนที่ใช้เข้าสู่ระบบ) |
| full_name | text | ใช่ | ชื่อสาเล้ง — คัดลอกไปไว้ที่ `pickup_request.assigned_saleng_name` ตอนจับคู่ |
| phone_number | text | ใช่ | เบอร์โทร, unique, ใช้เป็นตัวระบุตอนเข้าสู่ระบบ (เบอร์โทร + รหัสผ่าน) และเป็นข้อมูลที่ส่งให้ User เห็นหลัง confirm |
| vehicle_plate | text | ใช่ | ทะเบียนรถ — ใช้ให้ Admin ตรวจตอนอนุมัติ และแสดงให้ลูกค้าเห็นหลัง confirm (คัดลอกไปที่ `pickup_request.assigned_saleng_plate`) |
| service_sub_districts | text (หลายค่า / list) | ใช่ | รายการตำบลที่สาเล้งลงทะเบียนรับงาน (เลือกได้มากกว่า 1 ตำบล อย่างน้อย 1) — ใช้กรองรายการงานเปิดที่สาเล้งเห็น: เห็นเฉพาะคำขอที่ `pickup_request.sub_district` อยู่ในรายการนี้ |
| otp_verification_status | enum | ไม่ | **ไม่ได้ใช้ใน MVP** — `verified` / `unverified` เดิมออกแบบไว้สำหรับยืนยันตัวตนด้วย OTP ตาม spec หลัก แต่การพัฒนารอบนี้สาเล้งเข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (แบบเดียวกับ User) และใช้การตรวจเอกสารโดย Admin แทน (spec 002 ข้อ 6) จึงไม่มีการเขียนค่า field นี้ — คงไว้ (ไม่ลบ) เผื่อเปิดใช้ OTP ในอนาคต |
| approval_status | enum | ใช่ | `pending` / `approved` / `rejected` — ผลการตรวจสอบของ Admin ก่อนให้สิทธิ์เข้าดู/รับงาน (`pending` ตรงกับ `pending_approval` ในถ้อยคำของ spec 002) ค่าเริ่มต้นตอนสมัคร = `pending` |
| account_status | enum | ใช่ | `active` / `suspended` — Admin ระงับได้ทุกเมื่อ (ต้องมีเหตุผล), บัญชี `suspended` ไม่เห็นงานและรับงานใหม่ไม่ได้; Admin "เปิดใช้งานอีกครั้ง" ได้ (กลับเป็น `active` และล้าง `suspend_reason`) ค่าเริ่มต้นตอนสมัคร = `active` |
| reject_reason | text | ไม่ | เหตุผลที่ไม่อนุมัติ — **บังคับกรอกเมื่อ** `approval_status = rejected` (spec 002 "reject ต้องระบุเหตุผล") ล้างเป็น null เมื่ออนุมัติภายหลัง |
| reviewed_at / reviewed_by | datetime / reference → admin_account | ไม่ | เวลาและ Admin ที่ตรวจสอบใบสมัครครั้งล่าสุด (ทั้งกรณีอนุมัติและไม่อนุมัติ) |
| approved_at / approved_by | datetime / reference → admin_account | ไม่ | วันเวลาและ Admin ผู้ตรวจสอบตอนอนุมัติ |
| suspended_at / suspended_by | datetime / reference → admin_account | ไม่ | เวลาและ Admin ที่ระงับบัญชีครั้งล่าสุด |
| suspend_reason | text | ไม่ | เหตุผลการระงับ — **บังคับกรอกเมื่อ** `account_status = suspended` ล้างเป็น null เมื่อเปิดใช้งานอีกครั้ง |
| membership_tier_id | reference → membership_tier | ไม่ | **เผื่อรองรับอนาคต**: ระดับสมาชิกรายเดือน (ยังไม่มีฟีเจอร์จริงใน MVP เพราะค่าสมาชิกชำระ manual นอกระบบ) |
| created_at | datetime | ใช่ | วันเวลาที่ลงทะเบียน |

หมายเหตุสิทธิ์ "สาเล้งที่ใช้งานได้": สาเล้งจะเห็นงานเปิด รับงาน ตอบรับงาน และแชทกับ Admin ได้ก็ต่อเมื่อ `approval_status = approved` **และ** `account_status = active` พร้อมกันเท่านั้น ระบบจริงมีกลไกเช็กสิทธิ์นี้แยกต่างหาก (เครื่องหมาย "สาเล้งที่ใช้งานได้" ที่ถูกสร้างตอน Admin อนุมัติ/เปิดใช้งานอีกครั้ง และถูกลบตอนระงับ) เพื่อให้ตรวจสิทธิ์ได้เร็วโดยไม่ต้องอ่านทั้งบัญชี — เป็นรายละเอียดการ implement ที่สืบทอดค่าจาก 2 field ข้างต้น จึงไม่สร้างเป็นตารางเชิงแนวคิดแยก

หมายเหตุ: สถานะ "ว่าง / กำลังทำงาน" ที่ Admin เห็นในหน้าจัดการรถซาเล้ง ([[../../01-requirements/feature-list#Admin|ดูสถานะสาเล้งแต่ละคน]]) เป็นค่าที่ **คำนวณ (derived)** จากการมี/ไม่มี `request_match` ที่ `match_status = confirmed` และ `pickup_request` ที่เกี่ยวข้องยังไม่ `completed`/`cancelled` ของสาเล้งคนนั้น ไม่ได้เก็บเป็น field แยกต่างหากในตารางนี้ เพื่อไม่ให้ข้อมูลไม่ตรงกับความจริง (single source of truth มาจาก `request_match`) — ในทำนองเดียวกัน **โควตาคิว** (จำนวนงานในรอบ และจำนวนงานค้างรวม) และ **สถิติการยกเลิกหลังยืนยัน** ของสาเล้งแต่ละคน ก็เป็นค่าคำนวณจาก `pickup_request`/`request_match` ไม่ได้เก็บเป็น field (ดู "สมมติฐานและข้อจำกัด")

### saleng_document

เอกสารประกอบการสมัครของสาเล้ง ตาม spec 002 ข้อ 6 — รูปรถ และรูปบัตรประชาชน ให้ Admin ใช้ตรวจก่อนอนุมัติ เก็บแยกจาก `saleng_account` เพราะเป็นไฟล์รูป (เก็บใน **Media/File Storage** ตาม high-level-architecture เช่นเดียวกับ `request_photo`) และมีสิทธิ์การอ่านเข้มกว่าข้อมูลบัญชีทั่วไป

**ข้อมูลอ่อนไหว:** รูปบัตรประชาชนอ่านได้เฉพาะเจ้าของบัญชีและ Admin เท่านั้น (สาเล้งคนอื่น/ลูกค้าอ่านไม่ได้) และ **ระบบทดสอบใช้รูปจำลองเท่านั้น ห้ามอัปโหลดบัตรประชาชนจริง** (spec 002 ข้อ 6)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงเอกสาร |
| saleng_id | reference → saleng_account | ใช่ | สาเล้งเจ้าของเอกสาร |
| doc_type | enum | ใช่ | `vehicle_photo` (รูปรถ) / `id_card_photo` (รูปบัตรประชาชน) |
| file_reference | text | ใช่ | ตัวชี้ไปยังไฟล์รูปใน Media/File Storage (เชิงแนวคิด — รูปแบบการเก็บจริงขึ้นกับการ implement) |
| uploaded_at | datetime | ใช่ | วันเวลาที่อัปโหลด (ตอนสมัคร) |

Constraint: สาเล้ง 1 คนต้องมีเอกสาร `doc_type` ละ 1 รายการเป็นอย่างน้อยตอนสมัคร (1 รูป = 1 แถว) — เอกสารเป็นข้อมูลที่สร้างตอนสมัครเท่านั้น ยังไม่มี flow แก้ไข/อัปโหลดใหม่หลังสมัครในรอบนี้

### admin_account

เก็บบัญชี Admin/ผู้ดูแลระบบ ออกแบบขั้นต่ำเพราะสเปกไม่ได้ระบุรายละเอียดการสมัคร/สิทธิ์ของ Admin (สันนิษฐานว่าเป็นบัญชีที่สร้างไว้ล่วงหน้า ไม่มีขั้นตอนสมัครสมาชิกแบบ User/Saleng)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงบัญชี Admin |
| full_name | text | ใช่ | ชื่อผู้ดูแลระบบ |
| login_identifier | text | ใช่ | ข้อมูลใช้เข้าสู่ระบบ (unique) เชิงแนวคิด ไม่ผูกรูปแบบ auth เฉพาะเจาะจง |
| created_at | datetime | ใช่ | วันเวลาที่สร้างบัญชี |

### waste_type

ตารางอ้างอิงประเภทขยะ recycle (กระดาษ, พลาสติก, เหล็ก, อลูมิเนียม, ขวดแก้ว ฯลฯ) ใช้ร่วมกันทั้งตอน User เลือกประเภทขยะในคำขอ, Admin ตั้งราคากลาง, และ~~สาเล้งกรอกใบเสร็จ~~ *(แทนที่ 2026-12-12: ใบเสร็จเป็นรูปถ่าย — ใช้ตอน Admin บันทึกยอดขาย `pickup_request.sales_record` และแสดงใบเสร็จเก่า)* — ดูเหตุผลการเลือก normalize แบบตารางอ้างอิงใน "สมมติฐานและข้อจำกัด"

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงประเภทขยะ |
| name | text | ใช่ | ชื่อประเภท (unique) เช่น "พลาสติก" |
| is_active | boolean | ใช่ | ใช้ปิดการใช้งานประเภทที่เลิกรับซื้อ โดยไม่ต้องลบข้อมูลย้อนหลัง |
| created_at | datetime | ใช่ | วันเวลาที่เพิ่มประเภทนี้เข้าระบบ |

### waste_reference_price

ราคากลางอ้างอิงต่อกิโลกรัมของแต่ละประเภท ตาม [[../../01-requirements/feature-list#Admin|อัปเดตราคากลางขยะต่อกิโลกรัมของแต่ละประเภท]] — เป็นราคาปัจจุบันเท่านั้น (ไม่มี audit trail แบบตารางประวัติแยก ตามที่ตัดสินใจไว้ใน "สมมติฐานและข้อจำกัด")

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| waste_type_id | reference → waste_type | ใช่ | ประเภทขยะที่ราคานี้ผูกอยู่ (unique — 1 ประเภทมีราคากลางปัจจุบันได้ 1 ค่า) |
| price_per_kg | decimal | ~~ใช่~~ มีเงื่อนไข | ราคาอ้างอิงต่อกิโลกรัม (บาท) — เป็นข้อมูลอ้างอิงเท่านั้น ไม่ผูกกับธุรกรรมจริงตาม business rule — **ปรับปรุง 2026-12-12:** ไม่บังคับเมื่อมี `price_text` (ต้องมี `price_per_kg` หรือ `price_text` อย่างใดอย่างหนึ่ง) |
| price_text | text | มีเงื่อนไข | **(ใหม่ 2026-12-12)** ราคาเป็นข้อความ (≤ 60 ตัวอักษร) สำหรับประเภทที่ไม่ได้ซื้อเป็นกิโล เช่น "ตามสภาพ 50–300 บาท/ชิ้น" ([[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user story 27) — มีค่า = หน้าราคากลาง/ฟอร์มเรียกรถแสดงข้อความนี้แทน "xx บาท/กก."; ใช้แทน `price_per_kg` (มีได้อย่างใดอย่างหนึ่ง — ตั้งค่าหนึ่งแล้วอีกค่าถูกล้าง) |
| updated_at | datetime | ใช่ | วันเวลาที่แก้ไขล่าสุด |
| updated_by | reference → admin_account | ใช่ | Admin ที่แก้ไขราคาล่าสุด |

Constraint (ปรับปรุง 2026-12-12): ราคากลางของประเภทหนึ่งเป็น `price_per_kg` (≥ 0) **หรือ** `price_text` (ไม่ว่าง, ≤ 60 ตัวอักษร) **อย่างใดอย่างหนึ่ง** ไม่มีพร้อมกันทั้งคู่ — ฝั่งการใช้งานปัจจุบันยอมให้เว้นว่างทั้งคู่ได้ (แสดง "ยังไม่ระบุ") ดูคำถามเปิดข้อ 16

### pickup_fee_setting

**(ใหม่ 2026-12-12)** การตั้งค่าค่าเรียกเก็บขยะ 3 ขั้นตามน้ำหนักรวม ตาม [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] ข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย) และ user story 28 — Admin แก้ได้ทั้งเกณฑ์น้ำหนัก 2 จุดและจำนวนเงิน 3 ขั้นโดยไม่ต้องแก้ระบบ เป็นข้อมูลระดับระบบ **มีได้ 1 แถว** (ไม่มีแถว = ใช้ค่าเริ่มต้น)

ค่าที่ตั้งมีผลกับ (1) ตารางค่าเรียกเก็บที่แสดงในหน้าราคากลางและฟอร์มเรียกรถ (2) **ค่าตั้งต้น**ของค่าเรียกเก็บตอน Admin บันทึกยอดขาย (`pickup_request.sales_record`) — **ยอดขายที่บันทึกแล้วไม่เปลี่ยนตาม**เมื่อแก้ค่าภายหลัง (ไม่ใช้กับใบเสร็จ เพราะระบบไม่คำนวณค่าเรียกเก็บจากใบเสร็จแล้ว)

**สิทธิ์:** อ่านได้ทุกคน **แม้ไม่ได้เข้าสู่ระบบ** (หน้าราคากลางเปิดสาธารณะ) / แก้ได้เฉพาะ Admin

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง (ค่าคงที่ — มีแถวเดียวในระบบ) |
| low_kg | decimal | ใช่ | เกณฑ์น้ำหนักขั้นต่ำ (กก.) — ค่าเริ่มต้น 10; ต้อง > 0 |
| high_kg | decimal | ใช่ | เกณฑ์น้ำหนักขั้นสูง (กก.) — ค่าเริ่มต้น 30; ต้อง > `low_kg` |
| fee_low | decimal | ใช่ | ค่าเรียกเก็บเมื่อน้ำหนักรวม **น้อยกว่า** `low_kg` (บาท) — ค่าเริ่มต้น 20; ≥ 0 |
| fee_mid | decimal | ใช่ | ค่าเรียกเก็บเมื่อน้ำหนักรวม **ตั้งแต่** `low_kg` **ถึง** `high_kg` (รวมทั้งสองค่า) — ค่าเริ่มต้น 10; ≥ 0 |
| fee_high | decimal | ใช่ | ค่าเรียกเก็บเมื่อน้ำหนักรวม **มากกว่า** `high_kg` — ค่าเริ่มต้น 5; ≥ 0 |
| updated_at | datetime | ใช่ | วันเวลาที่แก้ไขล่าสุด |
| updated_by | reference → admin_account | ใช่ | Admin ที่แก้ไขล่าสุด |

Constraint: ตัวเลขทุกค่า ≥ 0 และ `high_kg` > `low_kg` > 0 — บังคับที่ชั้นข้อมูล (ไม่ใช่แค่ฝั่งการใช้งาน); ไม่มีประวัติการเปลี่ยนค่า (เก็บเฉพาะค่าปัจจุบัน เหมือน `waste_reference_price`)

### pickup_request

ตารางหลักของระบบ แทนคำขอเรียกรถซาเล้ง 1 รายการ ครอบคลุมฟอร์มตาม [[../../01-requirements/feature-list#User|สร้างคำขอเรียกรถซาเล้งด้วยฟอร์มรายละเอียด]] และ business rule "พื้นที่ให้บริการจำกัดเฉพาะเขตเทศบาลนครเชียงราย (4 ตำบล + หมู่ที่กำหนด)" (ตรวจสอบก่อนสร้าง ไม่ได้เก็บเป็น field พิเศษ) ที่อยู่ในตารางนี้เป็น **snapshot ณ ตอนสร้างคำขอ** แยกจาก `user_address` เพื่อไม่ให้ข้อมูลของคำขอเก่าเปลี่ยนตามถ้า User แก้ไขที่อยู่ในโปรไฟล์ภายหลัง

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงคำขอ |
| user_id | reference → user_account | ใช่ | User เจ้าของคำขอ |
| saved_address_id | reference → user_address | ไม่ | ที่อยู่ต้นแบบที่ถูกเลือกใช้ (null ถ้ากรอกที่อยู่ใหม่โดยไม่บันทึก) |
| contact_name | text | ใช่ | ชื่อผู้ติดต่อของคำขอนี้ (ดึงจาก profile หรือกรอกใหม่) |
| contact_phone | text | ใช่ | เบอร์โทรติดต่อของคำขอนี้ |
| address_text | text | ใช่ | ที่อยู่ (snapshot) |
| sub_district | text | ไม่ | ตำบล/พื้นที่ย่อย (snapshot) ใช้กรองรายการของสาเล้ง |
| village_no | text | ไม่ | หมู่ที่ (snapshot จากที่อยู่) — แสดงผลและให้ Admin ตรวจว่าอยู่ในเขตเทศบาล ไม่ใช้กรองงาน |
| landmark | text | ไม่ | จุดสังเกต (snapshot) |
| gps_latitude / gps_longitude | decimal | ไม่ | พิกัด GPS (snapshot) |
| requested_date | date | ใช่ | วันที่ต้องการให้เข้ารับ |
| time_slot | enum | ใช่ | `08:00-13:00` / `13:00-18:00` |
| estimated_quantity_description | text | ใช่ | ปริมาณโดยประมาณ (เช่น น้อย/กลาง/มาก หรือประมาณกี่กิโลกรัม) |
| status | enum | ใช่ | `pending_admin_review` / `open_for_saleng` / `pending_match_confirm` / `confirmed` / `completed` / `cancelled` — สถานะหลักที่ User/Saleng/Admin เห็นตรงกัน (single source of truth) ดู flow เต็มด้านล่าง |
| admin_reviewed_at / admin_reviewed_by | datetime / reference → admin_account | ไม่ | เวลาและผู้ที่ตรวจคำขอขั้นแรก — ตั้งแต่ 2026-12-10 ตั้งค่าตอน Admin มอบหมายสาเล้งจาก `pending_admin_review` ครั้งแรก (หรือตอนเปิดงานให้ self-pick / cancel คำขอ) |
| opened_at | datetime | ไม่ | เวลาที่คำขอเข้าสู่ `open_for_saleng` **ครั้งล่าสุด** — ใช้แสดงคำเตือน "งานค้างเปิดรับนานเกิน 2 ชั่วโมง" บน Admin dashboard — **ปรับปรุง 2026-12-10:** มีค่าเฉพาะเมื่อเปิด self-pick (ตั้งตอน Admin เปิดงานให้รับเอง และตอนงานถูกคืนกลับเป็น `open_for_saleng`); ขณะปิด self-pick การยุติการจับคู่ตั้งค่านี้เป็น null |
| **กลุ่ม field การจับคู่ (denormalize จาก `request_match` ที่ active)** | | | ค่าทุก field ในกลุ่มนี้ถูกตั้งพร้อมกันตอนเกิดการจับคู่ และ **ถูกล้างเป็น null ทั้งกลุ่ม** เมื่อการจับคู่ถูกยุติ (งานกลับเป็น `pending_admin_review` หรือ `open_for_saleng` เมื่อเปิด self-pick — ปรับปรุง 2026-12-10) — **ปรับปรุง 2026-12-11:** เมื่อ Admin เปลี่ยนตัวสาเล้ง ทั้งกลุ่มถูก**เขียนทับ**ด้วยค่าของสาเล้งคนใหม่ (ไม่ล้างเป็น null และ `status` คงเป็น `confirmed`) — เก็บซ้ำไว้ในคำขอเพื่อให้ query สถานะปัจจุบัน/แสดงผลได้เร็วโดยไม่ต้อง join ประวัติการจับคู่ทุกรอบ |
| assigned_saleng_id | reference → saleng_account | ไม่ | สาเล้งที่กำลังผูกกับคำขอนี้อยู่ ณ ปัจจุบัน — มีค่าตั้งแต่ Admin มอบหมาย (admin-assign — ช่องทางหลัก) หรือสาเล้งกดรับ (self-pick — พักไว้) ใช้เป็นเงื่อนไขกันชน "คำขอ 1 รายการผูกกับสาเล้งได้ 1 คน" |
| assigned_saleng_name | text | ไม่ | ชื่อสาเล้ง (คัดลอกจาก `saleng_account.full_name`) |
| assigned_saleng_phone | text | ไม่ | เบอร์โทรสาเล้ง (คัดลอกจาก `saleng_account.phone_number`) |
| assigned_saleng_plate | text | ไม่ | ทะเบียนรถสาเล้ง (คัดลอกจาก `saleng_account.vehicle_plate`) — ชื่อ/เบอร์/ทะเบียน **แสดงให้ลูกค้าเห็นเฉพาะเมื่อ `status` เป็น `confirmed` ขึ้นไป** |
| match_channel | enum | ไม่ | `self_pick` / `admin_assign` — ช่องทางของการจับคู่ปัจจุบัน (ค่าเดียวกับ `request_match.match_channel`) |
| saleng_accepted | boolean | ไม่ | สาเล้งยอมรับงานแล้วหรือยัง — Admin จะ confirm การจับคู่ได้ก็ต่อเมื่อค่านี้เป็น `true` — **ปรับปรุง 2026-12-10:** ทั้ง admin-assign และ self-pick ตั้งเป็น `true` ทันทีตอนจับคู่ (admin-assign ไม่ต้องรอสาเล้งกดตอบรับแล้ว); ค่า `false` เหลือเฉพาะงานที่ถูกมอบหมายก่อนการเปลี่ยนนี้ ซึ่งยังรอสาเล้งกด "ตอบรับ" ตาม flow เดิม — **ปรับปรุง 2026-12-11:** ~~Admin จะ confirm ได้ก็ต่อเมื่อค่านี้เป็น `true`~~ — Admin Confirm งานค้างได้แม้ค่านี้เป็น `false` (ถือว่าตกลงกับสาเล้งแล้ว ระบบตั้งเป็น `true` + `accepted_at` ให้) |
| assigned_at | datetime | ไม่ | เวลาที่เกิดการจับคู่ (Admin มอบหมาย หรือสาเล้งกดรับ) — เมื่อ Admin เปลี่ยนตัวสาเล้ง (2026-12-11) = เวลาที่เปลี่ยน |
| accepted_at | datetime | ไม่ | "เวลาที่กดรับ" ในสูตรกำหนดเวลายกเลิกของสาเล้ง (ดู "สมมติฐานและข้อจำกัด") — admin-assign = เวลาที่ Admin มอบหมาย (เท่ากับ `assigned_at` — ปรับปรุง 2026-12-10) หรือเวลาที่ Admin เปลี่ยนตัวสาเล้ง (2026-12-11); self-pick = เวลาที่สาเล้งกดรับ; งานเก่าที่ `saleng_accepted = false` = เวลาที่สาเล้งกดตอบรับ หรือเวลาที่ Admin กด Confirm แทน (2026-12-11) |
| active_match_id | reference → request_match | ไม่ | แถว `request_match` ที่ active อยู่ของคำขอนี้ |
| match_confirmed_at | datetime | ไม่ | เวลาที่ Admin confirm การจับคู่ขั้นสุดท้าย (`status` → `confirmed`) — **แทน `final_confirmed_at` / `final_confirmed_by` เดิม**: Admin ผู้ confirm บันทึกไว้ที่ `request_match.confirmed_by` แทน — **ปรับปรุง 2026-12-11:** admin-assign และการเปลี่ยนตัวสาเล้งตั้งค่านี้ทันทีพร้อมกับ `assigned_at` (ไม่มีขั้น Confirm แยก) |
| **กลุ่ม field ความคืบหน้าฝั่งสาเล้ง (ใหม่ 2026-12-12)** | | | ใช้กับคำขอ `confirmed` เท่านั้น — สาเล้งเจ้าของงาน (`assigned_saleng_id`) แก้ได้เฉพาะกลุ่มนี้โดย `status` คงเดิม; ถูกล้างเป็นค่าว่างพร้อมกันเมื่อเปลี่ยนตัวสาเล้ง / ยกเลิกการจับคู่ / สาเล้งปฏิเสธหรือยกเลิก / Admin แก้วัน-เวลานัด (เปลี่ยนจริง) |
| saleng_acknowledged_at | datetime | ไม่ | เวลาที่สาเล้งกด "รับทราบงาน" — ว่าง = ยังไม่รับทราบ (สาเล้งเห็นป้าย "งานใหม่" + ปุ่มปฏิเสธ; Admin เห็นป้าย "ซาเล้งยังไม่รับทราบ") ต้องมีค่าก่อนกำลังไปรับ/แจ้งปัญหา/ปิดงาน (ลำดับนี้บังคับฝั่งการใช้งาน) |
| on_the_way_at | datetime | ไม่ | เวลาที่สาเล้งกด "กำลังไปรับ" (ครั้งเดียว ไม่บังคับ) — มีค่า = ลูกค้าเห็นขั้น "กำลังไปรับ" / ป้าย "ซาเล้งกำลังไป" (ขั้นแสดงผล ไม่ใช่ค่า `status`) |
| site_issue_reason | text | ไม่ | เหตุผลที่สาเล้งแจ้งปัญหาหน้างาน — ตัวเลือก: ลูกค้าไม่อยู่ / ติดต่อลูกค้าไม่ได้ / ไม่มีขยะให้รับ / ขยะไม่ตรงกับที่แจ้งไว้ หรือข้อความที่พิมพ์เอง; มีค่า = Admin ยกเลิกคำขอจาก `confirmed` ได้ |
| site_issue_at | datetime | ไม่ | เวลาที่แจ้งปัญหาหน้างาน (คู่กับ `site_issue_reason`) |
| **กลุ่ม field ซาเล้งตีกลับ (ใหม่ 2026-12-12 รอบบ่าย)** | | | ตาม spec 002 Business rule 16 — เขียนพร้อมกันตอนสาเล้ง**ปฏิเสธ/ยกเลิกเอง** (ในขั้นตอนเดียวกับการคืนคำขอเป็น `pending_admin_review` และยุติ `request_match`) ให้ Admin เห็นป้าย "ซาเล้งตีกลับ" + กล่องเหตุผลก่อนมอบหมายใหม่; **ถูกล้างเป็นค่าว่างทั้งกลุ่ม**เมื่อ Admin มอบหมายสาเล้งใหม่ หรือยกเลิกการจับคู่ — การเปลี่ยนตัว/ยกเลิกการจับคู่โดย Admin **ไม่เขียน**กลุ่มนี้ (ไม่ใช่การตีกลับ); สาเล้งเจ้าของงานเขียนได้เฉพาะในการปฏิเสธ/ยกเลิกของตนเท่านั้น |
| saleng_return_kind | enum | ไม่ | `decline` (ปฏิเสธงาน — ก่อนรับทราบ รวมการปฏิเสธงานเก่าที่ยังไม่ตอบรับ) / `cancel` (ยกเลิกงาน — หลังรับทราบ) |
| saleng_return_reason | text | ไม่ | เหตุผลที่สาเล้งระบุ (ค่าเดียวกับ `request_match.end_reason` ของการยุติครั้งนั้น) |
| saleng_return_by | text | ไม่ | ชื่อสาเล้งผู้ตีกลับ (snapshot ณ เวลาตีกลับ — ตัวตนสาเล้งสืบได้จาก `request_match.saleng_id` ของการยุติครั้งนั้น) — Admin เห็นชื่อสาเล้งในกล่องเหตุผล |
| saleng_return_at | datetime | ไม่ | เวลาที่ตีกลับ |
| completed_at | datetime | ไม่ | เวลาที่สาเล้งกดปิดงาน — **ปรับปรุง 2026-12-12:** ตั้งในขั้นตอนเดียวกับการสร้าง `receipt` (รูปใบเสร็จ) แบบ atomic |
| **กลุ่ม field บันทึกยอดขายของ Admin `sales_record` (ใหม่ 2026-12-12 รอบบ่าย)** | | | ตาม spec 002 Business rule 15 — Admin ถอดตัวเลขจากรูปใบเสร็จ **ไม่บังคับ** (งานเสร็จสิ้นที่ไม่มีค่าถือว่าปกติ), บันทึกได้**เฉพาะคำขอ `completed`**, **แก้ไขภายหลังได้** (เขียนทับทั้งกลุ่ม), **ลูกค้าและสาเล้งไม่เห็น** (อ่าน/เขียนได้เฉพาะ Admin) — เก็บเป็นกลุ่มข้อมูลบนคำขอ (ไม่แยกตาราง เพราะ 1:1 กับคำขอและไม่มีวงจรชีวิตของตัวเอง) |
| sales_record.items | list ของ {ประเภทขยะ, weight_kg (decimal), line_amount (decimal)} | ใช่ (เมื่อมี sales_record) | รายการยอดขาย ≥ 1 รายการ — ประเภทขยะอ้างอิง `waste_type` (ระบบจริงอ้างด้วยชื่อประเภท ซึ่งแก้ไม่ได้หลังสร้าง), น้ำหนัก (กก.) และยอดเงิน (บาท) ต่อรายการ |
| sales_record.total_weight_kg | decimal | ใช่ (เมื่อมี sales_record) | น้ำหนักรวม = ผลรวม `weight_kg` ทุกรายการ — ใช้เลือกขั้นค่าเรียกเก็บตั้งต้น |
| sales_record.total_amount | decimal | ใช่ (เมื่อมี sales_record) | ยอดรวม = ผลรวม `line_amount` ทุกรายการ |
| sales_record.platform_fee_amount | decimal | ใช่ (เมื่อมี sales_record) | ค่าเรียกเก็บ — ตั้งต้นจากขั้นน้ำหนักรวมตาม `pickup_fee_setting` ณ ตอนกรอก แต่ Admin แก้ได้; ต้อง **≥ 0 และ ≤ `total_amount`**; ค่าที่บันทึกแล้วไม่เปลี่ยนตามเมื่อแก้ `pickup_fee_setting` |
| sales_record.user_received_amount | decimal | ใช่ (เมื่อมี sales_record) | ยอดที่ลูกค้าได้รับ = `total_amount` − `platform_fee_amount` (ระบบคำนวณ) |
| sales_record.recorded_by | reference → admin_account | ใช่ (เมื่อมี sales_record) | Admin ผู้บันทึก/แก้ไขล่าสุด |
| sales_record.recorded_by_name | text | ใช่ (เมื่อมี sales_record) | ชื่อ Admin ผู้บันทึก (snapshot ไว้แสดงผล) |
| sales_record.recorded_at | datetime | ใช่ (เมื่อมี sales_record) | เวลาที่บันทึก/แก้ไขล่าสุด |
| cancelled_at | datetime | ไม่ | เวลาที่ยกเลิก |
| cancelled_by | enum | ไม่ | `user` / `saleng` / `admin` — ผู้ที่ยกเลิกคำขอนี้ (หมายเหตุ: ตาม spec 002 การยกเลิกของสาเล้งไม่ทำให้คำขอเป็น `cancelled` แล้ว แต่คืนงานเป็น `pending_admin_review` (หรือ `open_for_saleng` เมื่อเปิด self-pick — ปรับปรุง 2026-12-10) และบันทึกที่ `request_match.ended_by` แทน ค่า `saleng` จึงไม่ถูกใช้ใน flow ปัจจุบัน — คงไว้เพื่อไม่ตัดความเป็นไปได้ในอนาคต) — **ปรับปรุง 2026-12-12:** `admin` ใช้กับการยกเลิกคำขอจาก `confirmed` ตามที่สาเล้งแจ้งปัญหาหน้างานด้วย |
| cancel_reason | text | ไม่ | เหตุผลการยกเลิก (บังคับเมื่อ Admin เป็นผู้ยกเลิก ตาม spec หลัก) |
| created_at | datetime | ใช่ | วันเวลาที่สร้างคำขอ |

**Flow สถานะ (`status`) ตาม spec 002 ข้อ 2 (ปรับปรุง 2026-12-11):**

Flow หลักที่ใช้งาน (Admin-assign = ยืนยันทันที):

```
pending_admin_review ──(Admin มอบหมาย)──→ confirmed ──→ completed
        │    ▲                              │  ▲  │
        │    │                              └──┘  │  (Admin เปลี่ยนตัวสาเล้ง: คง confirmed, เขียนทับ field การจับคู่)
        │    └──────────────────────────────────────┘
        │      (Admin ยกเลิกการจับคู่ / สาเล้งยกเลิกภายในกำหนดเวลา → กลับไปให้ Admin มอบหมายใหม่ + ล้าง field การจับคู่)
        └→ cancelled
```

- `pending_admin_review` — สถานะเริ่มต้นตอน User ส่งคำขอ และสถานะที่งานกลับมาเมื่อการจับคู่ถูกยุติ (ขณะปิด self-pick); Admin มอบหมายสาเล้ง → **`confirmed` ทันที** (2026-12-11) หรือ cancel พร้อมเหตุผล → `cancelled`
- `pending_match_confirm` — (2026-12-11) admin-assign ไม่ผ่านสถานะนี้แล้ว เหลือเฉพาะงานค้างจาก self-pick (เมื่อเปิดใช้) หรืองานเก่าที่มอบหมายก่อนวันนี้ — Admin กด Confirm → `confirmed` (แม้ `saleng_accepted = false`), เปลี่ยนตัวสาเล้ง (→ `confirmed` กับคนใหม่) หรือยกเลิกการจับคู่
- `confirmed` — ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนสาเล้ง และสาเล้งเห็นที่อยู่/เบอร์ลูกค้า; Admin เปลี่ยนตัวสาเล้งได้จนกว่าจะ `completed`
- **(ใหม่ 2026-12-12)** ภายใน `confirmed` มีความคืบหน้าย่อยจากกลุ่ม field ความคืบหน้าฝั่งสาเล้ง (ไม่ใช่สถานะ): ยังไม่รับทราบ → รับทราบ (`saleng_acknowledged_at`) → กำลังไปรับ (`on_the_way_at`) และ/หรือ แจ้งปัญหาหน้างาน (`site_issue_reason`) — ความคืบหน้าที่ลูกค้าเห็นเป็น 5 ขั้น: ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → กำลังไปรับ → เสร็จสิ้น (~~4 ขั้นเดิม~~ แทนที่ 2026-12-12)
- **(ใหม่ 2026-12-12)** `confirmed` → `cancelled` โดย Admin ได้เมื่อสาเล้งแจ้งปัญหาหน้างาน (`site_issue_reason` มีค่า) — ไม่คืนเป็น `pending_admin_review`
- **(ใหม่ 2026-12-12 รอบบ่าย)** `confirmed` → `completed` เกิดได้ทางเดียวคือสาเล้งปิดงาน**พร้อมสร้าง `receipt` (รูปใบเสร็จ) ในขั้นตอนเดียว (atomic)** — ไม่มีคำขอ `completed` ใหม่ที่ไม่มีใบเสร็จ; หลัง `completed` Admin บันทึก/แก้ `sales_record` ได้ และแชททั้งสองห้องของคำขอนั้นปิด (ส่งข้อความเพิ่มไม่ได้)
- **(ใหม่ 2026-12-12 รอบบ่าย)** `confirmed` → `pending_admin_review` จากการที่**สาเล้งปฏิเสธ/ยกเลิกเอง** เขียนกลุ่ม field ซาเล้งตีกลับไปพร้อมกัน; Admin มอบหมายใหม่ / ยกเลิกการจับคู่ ล้างกลุ่มนี้

~~Flow หลักแบบ 2026-12-10 (ถูกแทนที่ 2026-12-11 — admin-assign ไม่หยุดรอที่ `pending_match_confirm` แล้ว):~~

```
pending_admin_review → pending_match_confirm → confirmed → completed
        │    ▲                   │                 │
        │    └───────────────────┴─────────────────┘
        │      (Admin ยกเลิกการจับคู่ / สาเล้งยกเลิกหรือปฏิเสธ → กลับไปให้ Admin มอบหมายใหม่ + ล้าง field การจับคู่)
        └→ cancelled
```

- `pending_admin_review` — สถานะเริ่มต้นตอน User ส่งคำขอ และสถานะที่งานกลับมาเมื่อการจับคู่ถูกยุติ (ขณะปิด self-pick); Admin มอบหมายสาเล้งได้ทันที → `pending_match_confirm` หรือ cancel พร้อมเหตุผล → `cancelled`
- ~~`pending_match_confirm` — มีสาเล้งผูกอยู่แล้ว: admin-assign ถือว่าสาเล้งรับงานแล้วทันที (`saleng_accepted = true`, `accepted_at = assigned_at`) — Admin กด Confirm ได้เลย ไม่มีขั้นรอสาเล้งตอบรับ~~ (ถูกแทนที่ 2026-12-11 — ดูด้านบน)
- `confirmed` — Admin confirm การจับคู่ขั้นสุดท้าย (~~ได้เฉพาะเมื่อ `saleng_accepted = true`~~ — 2026-12-11: ได้เสมอ) ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนสาเล้ง และสาเล้งเห็นที่อยู่/เบอร์ลูกค้า
- `completed` — สาเล้งกดปิดงาน
- `cancelled` — User ยกเลิก หรือ Admin cancel/reject คำขอ (ต้องมีเหตุผล)
- เมื่อสาเล้ง/Admin ยกเลิกหรือยุติการจับคู่ (จาก `pending_match_confirm` หรือ `confirmed`) คำขอ **กลับเป็น `pending_admin_review`** (ไม่ใช่ `cancelled`) — หรือ `open_for_saleng` (ตั้ง `opened_at` ใหม่) เมื่อเปิด self-pick — และล้างกลุ่ม field การจับคู่ทั้งหมดเป็น null
- ความคืบหน้าที่ลูกค้าเห็น: ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น

**Flow self-pick (พักไว้ 2026-12-10 — ปิดด้วยการตั้งค่าระบบ แต่สถานะ/field/กติกาสิทธิ์ยังคงอยู่ครบ):**

```
pending_admin_review → open_for_saleng → pending_match_confirm → confirmed → completed
                              ▲                    │                  │
                              └────────────────────┴──────────────────┘
                              (ยุติการจับคู่ขณะเปิด self-pick → กลับไปเปิดรับ + ตั้ง opened_at ใหม่)
```

- `open_for_saleng` — Admin เปิดงานให้รับเอง (ตั้ง `opened_at`) สาเล้ง (`approved` + `active`) ในตำบลตรงเห็นและกดรับได้ (`self_pick`, `saleng_accepted = true`) — Admin มอบหมายจากสถานะนี้ได้เช่นกัน
- ~~admin-assign แบบเดิม: `saleng_accepted = false` จนกว่าสาเล้งกด "ตอบรับ"~~ — ยกเลิก 2026-12-10 (เหลือเฉพาะงานเก่าที่มอบหมายก่อนวันที่นี้)

หมายเหตุ business rule "no auto-expire": คำขอที่ `status = pending_admin_review` หรือ `open_for_saleng` จะไม่ถูกเปลี่ยนสถานะโดยอัตโนมัติจาก timeout ใดๆ ต้องรอ action ของ User (ยกเลิก), Admin (มอบหมาย/cancel) หรือ Saleng (self-pick เมื่อเปิดใช้) เท่านั้น — เช่นเดียวกับงานเก่าที่ Admin มอบหมายแต่สาเล้งยังไม่ตอบรับ (`saleng_accepted = false`) ซึ่งไม่มี timeout

### pickup_request_waste_item

รายการประเภทขยะโดยประมาณของคำขอ 1 รายการ ออกแบบให้เลือกได้มากกว่า 1 ประเภทต่อคำขอ (บ้าน/ร้านมักมีขยะ recycle ปนกันหลายประเภท) — ดูเหตุผลใน "สมมติฐานและข้อจำกัด"

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| request_id | reference → pickup_request | ใช่ | คำขอที่รายการนี้สังกัด |
| waste_type_id | reference → waste_type | ใช่ | ประเภทขยะที่เลือก |
| quantity_note | text | ไม่ | หมายเหตุปริมาณเฉพาะประเภทนี้ (ทางเลือกเสริม นอกเหนือจาก `estimated_quantity_description` ของคำขอโดยรวม) |

### request_photo

รูปถ่ายขยะที่แนบกับคำขอ เก็บเฉพาะ reference ไปยังไฟล์จริงใน Media/File Storage (ตาม high-level-architecture ที่แยก component นี้ออกจาก Data Store หลัก)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| request_id | reference → pickup_request | ใช่ | คำขอที่รูปนี้สังกัด |
| file_reference | text | ใช่ | ตัวชี้ไปยังไฟล์จริงใน Media/File Storage (เช่น key/URL เชิงแนวคิด) |
| display_order | number | ไม่ | ลำดับการแสดงผล |
| uploaded_at | datetime | ใช่ | วันเวลาที่อัปโหลด |

Constraint: จำนวนแถวของ `request_photo` ต่อ `request_id` ต้องไม่เกิน **5** ตาม business rule "จำนวนรูปถ่ายขยะที่อัปโหลดได้ต่อคำขอ จำกัดไม่เกิน 5 ภาพ"

**สิทธิ์การอ่าน (ปรับปรุง 2026-12-12 รอบบ่าย):** นอกจาก User เจ้าของคำขอและ Admin แล้ว **สาเล้งที่ได้รับมอบหมายงานนั้น** (`pickup_request.assigned_saleng_id` = ตน) อ่านรูปของคำขอนั้นได้ — แสดงบนการ์ดงานเพื่อประเมินปริมาณ/เตรียมรถ (spec 002 Scope ฌ, user story 23); เมื่อถูกเปลี่ยนตัวออกหรือยุติการจับคู่ สาเล้งคนเดิมอ่านไม่ได้อีก (ไม่มี field ใหม่)

### request_match

บันทึกความพยายามจับคู่งานแต่ละครั้งของคำขอ 1 รายการ (แยกจาก `pickup_request` เพื่อรองรับทั้ง self-pick, admin-assign, การปฏิเสธ, และการจับคู่ซ้ำหลังถูกปฏิเสธ/ยกเลิก — สอดคล้องกับ **Matching/Assignment** component ที่แยกออกจาก Core Application Layer ใน high-level-architecture)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| request_id | reference → pickup_request | ใช่ | คำขอที่พยายามจับคู่ |
| saleng_id | reference → saleng_account | ใช่ | สาเล้งที่ถูก assign หรือ self-pick |
| match_channel | enum | ใช่ | `admin_assign` (ช่องทางหลัก) / `self_pick` (พักไว้ 2026-12-10 — คงค่าไว้รองรับการเปิดใช้อีกครั้ง) |
| match_status | enum | ใช่ | ดูตารางความหมายสถานะด้านล่าง: `pending_saleng_accept` / `pending_admin_confirm_user` / `confirmed` / `rejected` / `cancelled` / `reassigned` (ใหม่ 2026-12-11) / `superseded` |
| created_at | datetime | ใช่ | เวลาที่ self-pick/assign เกิดขึ้น |
| created_by | reference → admin_account | ไม่ | Admin ผู้มอบหมาย — มีค่าเฉพาะ `match_channel = admin_assign` (กรณี self-pick ผู้สร้างคือ `saleng_id` เอง) |
| accepted_at | datetime | ไม่ | เวลาที่ถือว่าสาเล้งรับงาน — admin-assign = เวลาที่ Admin มอบหมาย (เท่ากับ `created_at` — ปรับปรุง 2026-12-10); self-pick = เวลาที่กดรับ (เท่ากับ `created_at`); งานเก่าที่เริ่มเป็น `pending_saleng_accept` = เวลาที่สาเล้งกดตอบรับ |
| confirmed_at / confirmed_by | datetime / reference → admin_account | ไม่ | เวลาและ Admin ที่ confirm การจับคู่ขั้นสุดท้าย |
| ended_by | enum | ไม่ | `saleng` / `admin` — ฝ่ายที่ยุติการจับคู่นี้ (สาเล้งปฏิเสธ/ยกเลิกเอง หรือ Admin ยุติการจับคู่ / เปลี่ยนตัวสาเล้ง — แถว `reassigned` เป็น `admin` เสมอ) |
| end_reason | text | ไม่ | เหตุผลการยุติ — **บังคับกรอกทุกกรณี** (spec 002 ข้อ 5 "การยกเลิกทุกกรณีต้องระบุเหตุผล" และการปฏิเสธงานที่ถูก assign ต้องมีเหตุผล) — ยกเว้นการเปลี่ยนตัวสาเล้ง (2026-12-11) ที่ Admin กรอกหรือไม่ก็ได้ ถ้าไม่กรอกระบบใส่ค่าเริ่มต้น "Admin เปลี่ยนซาเล้ง" |
| ended_at | datetime | ไม่ | เวลาที่ยุติการจับคู่ (กรณียกเลิก/ปฏิเสธ — แถว `reassigned` ใช้ `reassigned_at` แทน) |
| cancelled_after_confirm | boolean | ไม่ | ~~`true` ถ้าการจับคู่ถูกยุติหลังจาก Admin confirm แล้ว (`match_status` เดิม = `confirmed`)~~ `true` เฉพาะเมื่อ**สาเล้งยกเลิกเอง** (`ended_by = saleng`) หลังจาก Admin confirm แล้ว (`match_status` เดิม = `confirmed`) — การยุติโดย Admin (`ended_by = admin`) เป็น `false` เสมอแม้ยืนยันแล้ว (ปรับปรุง 2026-12-11 — user ตัดสิน 2026-12-11: ไม่นับ) — ใช้นับสถิติการยกเลิกหลังยืนยันต่อสาเล้งให้ Admin ประกอบการพิจารณาระงับบัญชี (spec 002 ข้อ 5) — **ไม่ถูกตั้งเมื่อเปลี่ยนตัวสาเล้ง** (แถว `reassigned` ไม่นับเป็นการยกเลิกของสาเล้ง) — **ปรับปรุง 2026-12-12:** สาเล้ง**ปฏิเสธ**งาน `confirmed` ก่อนรับทราบ (`match_status = rejected`) ก็เป็น `true`; Admin ยกเลิกคำขอตามที่สาเล้งแจ้งปัญหาหน้างาน (`match_status = cancelled`, `ended_by = admin`) เป็น `false` |
| reassigned_at | datetime | ไม่ | (ใหม่ 2026-12-11) เวลาที่ Admin เปลี่ยนตัวสาเล้งออกจากการจับคู่นี้ — มีค่าเฉพาะแถว `match_status = reassigned` |
| replaced_by_match_id | reference → request_match | ไม่ | (ใหม่ 2026-12-11) แถว `request_match` ของสาเล้งคนใหม่ที่มาแทน — มีค่าเฉพาะแถว `reassigned` ใช้ไล่ประวัติการเปลี่ยนตัวต่อเนื่องได้ |

หมายเหตุ: field `rejected_at` / `rejected_by` / `reject_reason` ในฉบับก่อนหน้า **ถูกแทนที่ด้วย** `ended_at` / `ended_by` / `end_reason` เพราะฝ่ายที่ยุติการจับคู่เป็นได้ทั้งสาเล้งและ Admin ไม่ใช่ Admin ฝ่ายเดียว (กรณี `ended_by = admin` ตัวตน Admin ที่กดไม่ได้เก็บแยกในรอบนี้ — ดูคำถามเปิด)

**ความหมายของ `match_status`:**

| ค่า | กลุ่ม | ความหมาย |
|---|---|---|
| `pending_saleng_accept` | active | Admin มอบหมายงานแล้ว (admin-assign) รอสาเล้งกด "ตอบรับ"/"ปฏิเสธ" — **แทน `pending_admin_confirm_saleng` เดิม** เพราะ spec 002 เปลี่ยนขั้น "Admin confirm กับสาเล้งที่เลือก" ของ spec หลักให้เป็นการที่สาเล้งกดตอบรับในระบบเอง — **ปรับปรุง 2026-12-10:** การมอบหมายใหม่ไม่สร้างแถวในสถานะนี้แล้ว คงค่าไว้เฉพาะแถวเก่าที่มอบหมายก่อนการเปลี่ยน flow |
| `pending_admin_confirm_user` | active | สาเล้งถือว่ารับงานแล้ว รอ Admin confirm ขั้นสุดท้าย — ~~admin-assign มาถึงสถานะนี้ทันทีตอนมอบหมาย (ปรับปรุง 2026-12-10)~~ (ถูกแทนที่ 2026-12-11: admin-assign สร้างแถวเป็น `confirmed` ทันที); self-pick (พักไว้) มาถึงทันทีตอนกดรับ; แถวเก่ามาจาก `pending_saleng_accept` เมื่อสาเล้งตอบรับ หรือจาก admin-assign ระหว่าง 2026-12-10 ถึง 2026-12-11 |
| `confirmed` | active | Admin confirm การจับคู่ขั้นสุดท้ายแล้ว — ตั้งแต่ 2026-12-11 แถวจาก admin-assign และจากการเปลี่ยนตัวสาเล้งเริ่มต้นที่สถานะนี้ทันที (มี `confirmed_at`/`confirmed_by` ตั้งแต่สร้าง) |
| `reassigned` | สิ้นสุด | (ใหม่ 2026-12-11) Admin เปลี่ยนตัวสาเล้งออกจากการจับคู่นี้แล้วแทนด้วยแถวใหม่ (`replaced_by_match_id`) — `ended_by = admin`, มี `reassigned_at` และ `end_reason` — **ไม่นับเป็นการปฏิเสธ/ยกเลิกของสาเล้ง** (`cancelled_after_confirm` ไม่ถูกตั้ง และไม่เข้าสถิติยกเลิกหลังยืนยัน) |
| `rejected` | สิ้นสุด | การจับคู่ถูกปฏิเสธก่อนเริ่มงานจริง — สาเล้งกด "ปฏิเสธ" งานที่ Admin มอบหมาย (แถวเก่าที่ยัง `pending_saleng_accept`) หรือ Admin ยุติการจับคู่ **ก่อน** confirm — **ปรับปรุง 2026-12-12:** รวมถึงสาเล้งกด "ปฏิเสธงาน" บนงาน `confirmed` ที่ยัง**ไม่รับทราบ** (`ended_by = saleng`, `cancelled_after_confirm = true`, เหตุผลเช่น ไม่ว่างช่วงเวลานั้น / อยู่ไกลเกินไป / รถไม่พร้อม) |
| `cancelled` | สิ้นสุด | การจับคู่ที่สาเล้งรับไว้แล้วถูกยกเลิก — สาเล้งยกเลิกงานเอง (ก่อน confirm ได้อิสระ / หลัง confirm ภายในกำหนดเวลา) หรือ Admin ยุติการจับคู่ **หลัง** confirm (เช่น ตามที่สาเล้งขอยกเลิกผ่านแชทเมื่อเลยกำหนดเวลา) — ~~แยกว่าเกิดก่อนหรือหลัง confirm ได้จาก `cancelled_after_confirm`~~ *(ปรับปรุง 2026-12-11 — user ตัดสิน 2026-12-11: ไม่นับ)* `cancelled_after_confirm = true` เฉพาะสาเล้งยกเลิกเองหลัง confirm; ถ้า Admin ยุติ (`ended_by = admin`) เป็น `false` และไม่นับในสถิติของสาเล้ง — **ปรับปรุง 2026-12-12:** สาเล้งยกเลิกเองหมายถึงหลัง**รับทราบ**แล้ว; รวมถึง Admin ยกเลิก**คำขอ**ตามที่สาเล้งแจ้งปัญหาหน้างาน (คำขอเป็น `cancelled`, `ended_by = admin`, ไม่นับ) |
| `superseded` | สิ้นสุด | สงวนไว้สำหรับกรณีถูกแทนที่ด้วยการจับคู่รอบใหม่โดยตรง — **ยังไม่มี flow ในรอบนี้ที่ใช้ค่านี้** (การจับคู่ใหม่ทุกครั้งเกิดหลังแถวเดิมถูกยุติเป็น `rejected`/`cancelled` แล้ว) คงไว้เผื่อรองรับการเปลี่ยนตัวสาเล้งแบบตรงในอนาคต — หมายเหตุ 2026-12-11: การเปลี่ยนตัวสาเล้งที่ implement จริงใช้ค่า `reassigned` แทน ค่านี้จึงยังไม่ถูกใช้ |

Business rule ที่ตารางนี้บังคับใช้:
- คำขอ 1 รายการมี `request_match` ที่ `match_status` อยู่ในกลุ่ม "active" (`pending_saleng_accept`, `pending_admin_confirm_user`, `confirmed`) ได้ไม่เกิน 1 แถวพร้อมกันเสมอ (ป้องกันรับงานซ้ำ, first-come-first-served) — การสร้างแถวใหม่ต้องตรวจแบบ atomic ว่ายังไม่มี `assigned_saleng_id` และ `pickup_request.status` อยู่ในสถานะที่ช่องทางนั้นเริ่มจับคู่ได้: admin-assign = `pending_admin_review` หรือ `open_for_saleng`; self-pick = `open_for_saleng` เท่านั้น (ปรับปรุง 2026-12-10 — เดิม `open_for_saleng` อย่างเดียว)
- การสร้างแถว active ตั้งค่ากลุ่ม field การจับคู่ใน `pickup_request` พร้อมกัน (`status` → `pending_match_confirm` สำหรับ self-pick / → `confirmed` สำหรับ admin-assign ตั้งแต่ 2026-12-11, `active_match_id` ชี้มาที่แถวนี้) และการยุติแถว active ล้างกลุ่ม field นั้นแล้วคืนคำขอเป็น `pending_admin_review` (หรือ `open_for_saleng` เมื่อเปิด self-pick — ปรับปรุง 2026-12-10); การบันทึก `ended_by`/`end_reason`/`ended_at`/`cancelled_after_confirm` เหมือนเดิมทุกประการ
- เส้นทาง **admin-assign** (ช่องทางหลัก — ปรับปรุง 2026-12-11): สร้างแถวเป็น `confirmed` ทันที (มี `created_by`, `confirmed_at`/`confirmed_by` = Admin ผู้มอบหมาย ณ เวลาที่มอบหมาย) และคำขอเป็น `confirmed` ทันที (`saleng_accepted = true`, `assigned_at` = `accepted_at` = `match_confirmed_at`) — ไม่มีขั้น Confirm แยก; สาเล้งที่รับงานไม่ได้ใช้การยกเลิก ซึ่งเป็น **การยกเลิกหลังยืนยัน** เสมอ (อยู่ภายใต้กำหนดเวลายกเลิก, `cancelled_after_confirm = true`)
- ~~เส้นทาง admin-assign แบบ 2026-12-10: สร้างแถวเป็น `pending_admin_confirm_user` ทันที (มี `created_by`, `accepted_at = created_at`; คำขอตั้ง `saleng_accepted = true`) → Admin confirm → `confirmed`~~ — ถูกแทนที่ 2026-12-11 (แถวที่ค้างจากช่วงนั้น Admin ยัง Confirm ได้ตามปกติ)
- เส้นทาง **เปลี่ยนตัวสาเล้ง (reassign — ใหม่ 2026-12-11)**: Admin เรียกได้เมื่อคำขอเป็น `confirmed` หรือ `pending_match_confirm` (จนกว่าจะ `completed`) — ตรวจแบบ atomic ว่า `pickup_request.status` ยังอยู่ในสองค่านี้และ `assigned_saleng_id` ยังเป็นสาเล้งคนเดิมที่ Admin เห็นอยู่ แล้วทำพร้อมกันในครั้งเดียว: แถว active เดิม → `reassigned` (`ended_by = admin`, `end_reason`, `reassigned_at`, `replaced_by_match_id`), สร้างแถวใหม่เป็น `confirmed` (`match_channel = admin_assign`), คำขอคง `confirmed` และเขียนทับกลุ่ม field การจับคู่ด้วยสาเล้งคนใหม่ (`active_match_id` ชี้แถวใหม่) — แถว active ต่อคำขอยังคงไม่เกิน 1 แถว
- เส้นทาง **self-pick** (พักไว้ 2026-12-10 — ปิดด้วยการตั้งค่าระบบ): สร้างแถวเป็น `pending_admin_confirm_user` ทันที → Admin confirm → `confirmed`
- ~~เส้นทาง admin-assign แบบเดิม: สร้างแถวเป็น `pending_saleng_accept` → สาเล้งตอบรับ → `pending_admin_confirm_user` (ตั้ง `accepted_at`) → Admin confirm → `confirmed` / หรือสาเล้งปฏิเสธพร้อมเหตุผล → `rejected`~~ — การมอบหมายใหม่ไม่ใช้เส้นทางนี้แล้ว (2026-12-10) แต่แถวเก่าที่ค้างอยู่ใน `pending_saleng_accept` ยังตอบรับ/ปฏิเสธได้ตามเดิม
- ~~Admin confirm ได้เฉพาะแถวที่อยู่ใน `pending_admin_confirm_user` (คือสาเล้งยอมรับงานแล้ว)~~ — **ปรับปรุง 2026-12-11:** Admin Confirm ใช้กับคำขอที่ค้างใน `pending_match_confirm` เท่านั้น (self-pick / งานเก่า) และกดได้แม้แถวยังเป็น `pending_saleng_accept` (`saleng_accepted = false`) — ระบบตั้ง `saleng_accepted = true` + `accepted_at` ให้ แล้วแถวเป็น `confirmed`
- **สิทธิ์การยุติการจับคู่ของสาเล้ง (ปรับปรุง 2026-12-10)**: สาเล้งเจ้าของงานยุติการจับคู่ของตัวเอง (ยกเลิก/ปฏิเสธ) ได้ โดยคืนคำขอเป็น `pending_admin_review` หรือ `open_for_saleng` — กติกาสิทธิ์ของชั้นข้อมูลยอมทั้งสองปลายทาง (เดิมยอมเฉพาะ `open_for_saleng`) ส่วนการเลือกปลายทางขึ้นกับการตั้งค่าเปิด/ปิด self-pick
- เมื่อ `pickup_request` ถูกปิดงาน (`completed`) แถว `confirmed` คงสถานะไว้เป็นประวัติ
- **ซาเล้งตีกลับ (ใหม่ 2026-12-12 รอบบ่าย)**: การยุติโดยสาเล้ง (`ended_by = saleng` — `rejected` = ปฏิเสธ / `cancelled` = ยกเลิก) เขียนกลุ่ม field ซาเล้งตีกลับของ `pickup_request` ในขั้นตอนเดียวกัน (`saleng_return_kind` = `decline`/`cancel` ตามลำดับ, `saleng_return_reason` = `end_reason`); การสร้างแถว active ใหม่ด้วย admin-assign (รวมการเปลี่ยนตัวสาเล้ง ซึ่งใช้ชุดค่าเดียวกัน — ไม่มีผลจริงเพราะกลุ่มนี้ว่างอยู่แล้วขณะ `confirmed`) และการยุติโดย Admin (`release`) ล้างกลุ่มนี้; การเปลี่ยนตัวสาเล้ง (`reassigned`) ไม่**เขียน**ข้อมูลตีกลับ
- **ประวัติการรับงานของสาเล้ง (ใหม่ 2026-12-12 รอบบ่าย)**: ไม่มี field ใหม่ — คำนวณจาก `pickup_request` ที่ `status` เป็น `completed` หรือ `cancelled` (โดย Admin ขณะสาเล้งคนนั้นได้รับมอบหมายอยู่) และ `assigned_saleng_id` = สาเล้งคนนั้น (คำขอ `cancelled` คงกลุ่ม field การจับคู่ไว้ ไม่ล้าง) — งานที่สาเล้งปฏิเสธ/ยกเลิกเอง หรือถูกเปลี่ยนตัวออก ไม่อยู่ในประวัติ (เพราะ `assigned_saleng_id` ไม่ใช่ตนแล้ว) แม้จะยังมีแถว `request_match` ของตนอยู่

### receipt

ใบเสร็จที่สาเล้งส่งเข้าระบบหลังปิดงาน ตาม [[../../01-requirements/feature-list#Saleng|ส่งใบเสร็จเข้าระบบ]] — 1 คำขอมีใบเสร็จได้สูงสุด 1 ใบ (~~สร้างหลัง `pickup_request.status = completed`~~ — ตั้งแต่ 2026-11-29 สร้างพร้อมการปิดงาน)

**ปรับปรุง 2026-12-12 (รอบบ่าย — ใบเสร็จเป็นรูปถ่าย):** ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rule 14 — ใบเสร็จใหม่คือ**รูปใบเสร็จที่เขียนด้วยมือ 1 รูป (บังคับ)** + ชื่อสาเล้ง + เวลาส่ง สาเล้งไม่กรอกรายการ/น้ำหนัก/ราคาในระบบแล้ว และระบบ**ไม่คำนวณค่าเรียกเก็บจากใบเสร็จ** (ตัวเลขยอดขายย้ายไปเป็น `pickup_request.sales_record` ที่ Admin บันทึกเองแบบไม่บังคับ):
- **สร้างพร้อมการปิดงานแบบ atomic** — การสร้างแถวนี้และการเปลี่ยน `pickup_request.status` เป็น `completed` (+ `completed_at`) เกิดในขั้นตอนเดียว ชั้นข้อมูลบังคับทั้งสองทาง: ปิดงานไม่ได้ถ้าไม่มีใบเสร็จ และสร้างใบเสร็จไม่ได้ถ้าไม่ได้ปิดงานพร้อมกัน
- **แก้ไข/ลบไม่ได้หลังส่ง** (หลักฐานถาวรของงาน)
- ใบเสร็จใหม่ต้องเป็นแบบรูปเท่านั้น — ใบเสร็จเก่า (ก่อน 2026-12-12) ที่มีตัวเลข + `receipt_item` ยังอ่านและแสดงเป็นตารางตามเดิม ไม่ถูกแปลงย้อนหลัง
- **การมองเห็น:** User เจ้าของคำขอ (รายละเอียดคำขอ), สาเล้งผู้ส่ง (งานของตน + ประวัติการรับงาน) และ Admin

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิงใบเสร็จ (1:1 กับคำขอ) |
| request_id | reference → pickup_request | ใช่ | คำขอที่ใบเสร็จนี้สังกัด (unique) |
| saleng_id | reference → saleng_account | ใช่ | สาเล้งผู้ส่งใบเสร็จ (= `assigned_saleng_id` ของคำขอ ณ ตอนปิดงาน) |
| user_id | reference → user_account | ใช่ | **(เพิ่ม 2026-12-12)** User เจ้าของคำขอ — เก็บซ้ำไว้เพื่อตรวจสิทธิ์การอ่านโดยไม่ต้องอ่านคำขอ |
| receipt_image_reference | text | ใช่ (ใบเสร็จใหม่) | **(ใหม่ 2026-12-12)** ตัวชี้ไปยังรูปใบเสร็จที่เขียนด้วยมือ 1 รูป (ถ่ายจากกล้องหรือเลือกจากเครื่อง) ใน Media/File Storage (เชิงแนวคิด — รูปแบบการเก็บจริงขึ้นกับการ implement) — ระบบไม่ตรวจว่ารูปอ่านได้/ตรงกับงาน (Admin ตรวจด้วยตาตอนบันทึกยอดขาย) |
| saleng_name | text | ใช่ (ใบเสร็จใหม่) | **(ใหม่ 2026-12-12)** ชื่อสาเล้งผู้ส่ง (snapshot ณ เวลาส่ง) |
| submitted_at | datetime | ใช่ | วันเวลาที่ส่งใบเสร็จ (= เวลาปิดงาน) |
| total_weight_kg | decimal | ~~ใช่~~ legacy | **legacy (ใบเสร็จก่อน 2026-12-12 เท่านั้น — อ่านอย่างเดียว)** น้ำหนักรวม (ผลรวมของ `receipt_item.weight_kg`) — ใช้เลือกขั้นค่าธรรมเนียม |
| total_amount | decimal | ~~ใช่~~ legacy | **legacy** ยอดรวมของใบเสร็จ (ผลรวมของ `receipt_item.line_amount` ทั้งหมด) |
| platform_fee_amount | decimal | ~~ใช่~~ legacy | **legacy** ค่าเรียกเก็บขยะตามขั้นน้ำหนักรวม (อัปเดต 2026-11-29): < 10 กก. = 20 บาท, 10–30 กก. = 10 บาท, > 30 กก. = 5 บาท — หักได้ไม่เกิน `total_amount`; บันทึกค่าที่คำนวณ ณ ตอนส่งไว้ในใบเสร็จ เพื่อไม่ให้ใบเสร็จเก่าเปลี่ยนเมื่ออัตราเปลี่ยน — ~~ระบบคำนวณตอนส่ง~~ *(แทนที่ 2026-12-12: ใบเสร็จใหม่ไม่มีค่านี้ — ค่าเรียกเก็บบันทึกที่ `pickup_request.sales_record.platform_fee_amount` โดย Admin)* |
| user_received_amount | decimal | ~~ใช่~~ legacy | **legacy** ยอดที่ User ได้รับจริง = `total_amount` − `platform_fee_amount` |

### receipt_item

รายการย่อยของใบเสร็จ ตาม business rule "โครงสร้างใบเสร็จ...มีได้หลายรายการต่อ 1 ใบเสร็จ"

> **ปรับปรุง 2026-12-12 (รอบบ่าย): ข้อมูล legacy อ่านอย่างเดียว** — ใบเสร็จใหม่เป็นรูปถ่าย ไม่สร้างแถวในตารางนี้แล้ว คงไว้เพื่อแสดงใบเสร็จเก่า (ก่อน 2026-12-12) เป็นตารางรายการตามเดิม; รายการยอดขายที่ Admin ถอดจากรูปใบเสร็จใหม่เก็บที่ `pickup_request.sales_record.items` แทน (โครงสร้างคล้ายกัน แต่เป็นข้อมูลภายในของ Admin ไม่ใช่ส่วนของใบเสร็จ)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| receipt_id | reference → receipt | ใช่ | ใบเสร็จที่รายการนี้สังกัด |
| waste_type_id | reference → waste_type | ใช่ | ประเภทขยะของรายการนี้ |
| weight_kg | decimal | ใช่ | น้ำหนักที่ซื้อขายจริง (กิโลกรัม) |
| line_amount | decimal | ใช่ | ราคาของรายการนี้ (บาท) — ตอบโจทย์ business rule "ราคาต่อประเภท"; ผลรวมของทุกรายการ = `receipt.total_amount` ("ราคารวม") |

### saleng_fee_ledger_entry

บันทึกยอดค่าธรรมเนียมเรียกใช้งาน (platform fee) ที่สาเล้งค้างชำระ/ชำระแล้วต่อ platform ต่อ 1 ใบเสร็จ ตาม business rule "ระบบต้องบันทึกมูลค่าการขายและคำนวณยอดค่าธรรมเนียมที่สาเล้งค้างชำระ/ชำระแล้วให้ platform ไว้ในระบบ" (ยังไม่มี payment gateway ตัดเงินจริงใน MVP — ตารางนี้เป็นบันทึกยอดเท่านั้น)

> **หมายเหตุ 2026-12-12 (รอบบ่าย):** ตารางนี้ยังไม่ implement — เมื่อใบเสร็จเป็นรูปถ่าย ใบเสร็จใหม่ไม่มี `platform_fee_amount` แล้ว แหล่งของยอดค่าธรรมเนียมจึงต้องเป็น `pickup_request.sales_record.platform_fee_amount` (ซึ่งไม่บังคับ) หรือตารางขั้นใน `pickup_fee_setting` แทน `receipt.platform_fee_amount` — ต้องออกแบบใหม่ตอนเปิดใช้จริง (ดูคำถามเปิดข้อ 17)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| saleng_id | reference → saleng_account | ใช่ | สาเล้งเจ้าของยอดนี้ |
| receipt_id | reference → receipt | ใช่ | ใบเสร็จต้นทางที่คำนวณค่าธรรมเนียมนี้มา (unique — 1 ใบเสร็จมี 1 รายการค่าธรรมเนียม) |
| fee_amount | decimal | ใช่ | จำนวนเงินค่าธรรมเนียม (คัดลอกมาจาก `receipt.platform_fee_amount` ณ เวลาที่สร้าง) |
| settlement_channel | enum | ไม่ | `prepaid_wallet` / `manual_transfer` / `cash_at_partner_shop` — เลือกเมื่อสาเล้ง settle แล้วเท่านั้น (null ระหว่างยังค้างชำระ) |
| settlement_status | enum | ใช่ | `pending` / `settled` |
| settled_at | datetime | ไม่ | วันเวลาที่ settle สำเร็จ |
| note | text | ไม่ | หมายเหตุ (เช่น เลขอ้างอิงการโอนเงินกรณี manual_transfer) |
| created_at | datetime | ใช่ | วันเวลาที่เกิดยอดค้างนี้ (พร้อมกับใบเสร็จ) |

### saleng_wallet_balance

ยอดเงินคงเหลือใน wallet ของสาเล้งในระบบ รองรับช่องทาง settle แบบ "เติมเงินล่วงหน้า" — เป็นการบันทึกยอดเชิงบัญชีเท่านั้น ไม่มีการตัดเงินจริงผ่าน payment gateway ใน MVP

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| saleng_id | reference → saleng_account | ใช่ | เจ้าของ wallet (unique — 1 สาเล้งมี 1 wallet) |
| balance_amount | decimal | ใช่ | ยอดคงเหลือปัจจุบัน (บาท) |
| updated_at | datetime | ใช่ | วันเวลาที่ยอดเปลี่ยนแปลงล่าสุด (เติมเงินหรือถูกหักอัตโนมัติตอนปิดงาน) |

### chat_message

ข้อความแชทระหว่าง User และ Admin เกี่ยวกับคำขอหนึ่งรายการ ตาม [[../../01-requirements/feature-list#User|แชทกับ Admin เกี่ยวกับคำขอ]] / [[../../01-requirements/feature-list#Admin|แชทกับ user เกี่ยวกับคำขอ]]

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| request_id | reference → pickup_request | ใช่ | คำขอที่บทสนทนานี้เกี่ยวข้อง |
| sender_role | enum | ใช่ | `user` / `admin` |
| sender_id | text | ใช่ | อ้างอิงไปยัง `user_account.id` หรือ `admin_account.id` ตามค่า `sender_role` |
| message_text | text | ใช่ | เนื้อหาข้อความ |
| sent_at | datetime | ใช่ | วันเวลาที่ส่ง |
| auto_message | enum | ไม่ | **(ใหม่ — ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง))** ชนิดของข้อความที่ระบบสร้างอัตโนมัติ — ตอนนี้มีค่าเดียว `saleng_changed` (สร้างพร้อมการเปลี่ยนตัวสาเล้ง แจ้งชื่อ/เบอร์ติดต่อ/ทะเบียนรถ (ถ้ามี) ของสาเล้งคนใหม่ ในนามของ Admin ผู้เปลี่ยน: `sender_role = admin`, `sender_id` = Admin นั้น) — ไม่มีค่า = ข้อความที่คนพิมพ์เอง |

> **หลักการแชท (ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง)):** ไม่มีตารางแชทระหว่างลูกค้ากับสาเล้ง — `chat_message` (ลูกค้า↔Admin) และ `saleng_chat_message` (สาเล้ง↔Admin) แยกกัน Admin เป็นคนกลาง
>
> **ปิดแชทเมื่องานเสร็จสิ้น (ปรับปรุง 2026-12-12 รอบบ่าย — spec 002 Business rule 18):** สร้างแถวใหม่ในทั้ง `chat_message` และ `saleng_chat_message` **ไม่ได้**เมื่อ `pickup_request.status = completed` (ทุกฝ่าย รวม Admin — ข้อจำกัดที่ทราบ: ปัจจุบันบังคับฝั่งการใช้งานด้วยการไม่มีช่องแชท ชั้นข้อมูลยังไม่ตรวจ) — แถวเดิมไม่ถูกลบ; ข้อความที่ยังไม่อ่านของคำขอ `completed` ไม่นับในตัวนับแจ้งเตือน (ค่า derived ไม่มี field ใหม่)

### saleng_chat_message

ข้อความแชทระหว่าง Admin กับสาเล้งเกี่ยวกับงาน (คำขอ) หนึ่งรายการ ตาม spec 002 Scope ข้อ ค. — **ห้องแชทแยกจาก `chat_message` ของลูกค้า** (ลูกค้าไม่เห็นข้อความในห้องนี้ และสาเล้งไม่เห็นแชทลูกค้า–Admin) ใช้ตกลงรายละเอียดระหว่าง `pending_match_confirm` ก่อน Admin confirm และใช้ต่อหลัง confirm สำหรับ "ขอยกเลิกผ่าน Admin" เมื่อเลยกำหนดเวลายกเลิกเอง

ห้องแชท 1 ห้อง = คู่ (`request_id`, `saleng_id`) — ถ้างานถูกยุติแล้วมีสาเล้งคนใหม่รับ ห้องของสาเล้งคนใหม่แยกจากห้องเดิม สาเล้งอ่าน/ส่งได้เฉพาะห้องที่ `saleng_id` เป็นตัวเอง — **ปรับปรุง 2026-12-12 (รอบบ่าย):** ส่งเพิ่มไม่ได้เมื่อคำขอ `completed` (ดูหลักการแชทใต้ `chat_message`)

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| request_id | reference → pickup_request | ใช่ | งานที่บทสนทนานี้เกี่ยวข้อง |
| saleng_id | reference → saleng_account | ใช่ | สาเล้งคู่สนทนาของห้องนี้ |
| sender_role | enum | ใช่ | `admin` / `saleng` |
| sender_id | text | ใช่ | อ้างอิงไปยัง `admin_account.id` หรือ `saleng_account.id` ตามค่า `sender_role` |
| message_text | text | ใช่ | เนื้อหาข้อความ |
| sent_at | datetime | ใช่ | วันเวลาที่ส่ง |
| auto_message | enum | ไม่ | (ใหม่ 2026-12-12) `site_issue` — ข้อความที่ระบบสร้างอัตโนมัติตอนสาเล้งแจ้งปัญหาหน้างาน (`sender_role = saleng`, ข้อความ "⚠️ แจ้งปัญหาหน้างาน: {เหตุผล}") สร้างพร้อมกับการบันทึก `pickup_request.site_issue_reason`; ว่าง = ข้อความที่พิมพ์เอง |

### membership_tier (เผื่อรองรับอนาคต)

**หมายเหตุ: เผื่อรองรับโมเดลธุรกิจ "ค่าสมาชิกรายเดือนสำหรับสาเล้ง...แบบมีระดับ/ลำดับความสำคัญ" ในอนาคต ไม่ใช่ฟีเจอร์ที่พัฒนาจริงใน MVP นี้ (ค่าสมาชิกยังชำระเป็นเงินสด/โอนเงินเองนอกระบบ)** ตารางนี้เก็บเพียงโครงสร้างขั้นต่ำเพื่อไม่ต้องแก้ schema เมื่อเปิดใช้ฟีเจอร์จริงในอนาคต

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| tier_name | text | ใช่ | ชื่อระดับสมาชิก |
| priority_rank | number | ใช่ | ลำดับความสำคัญ (ตัวเลขยิ่งสูง/ต่ำ = สิทธิ์ยิ่งมาก แล้วแต่การตีความในอนาคต) |
| monthly_fee_amount | decimal | ไม่ | ค่าสมาชิกรายเดือนอ้างอิง (ยังไม่ใช้คำนวณจริงใน MVP) |
| is_active | boolean | ใช่ | เปิด/ปิดใช้งานระดับนี้ |

### ad_banner (เผื่อรองรับอนาคต)

**หมายเหตุ: เผื่อรองรับโมเดลธุรกิจ "ค่าโฆษณาในแอป" ในอนาคต ไม่ใช่ฟีเจอร์ที่พัฒนาจริงใน MVP นี้**

| Field | Type | Required | คำอธิบาย |
|---|---|---|---|
| id | text | ใช่ | รหัสอ้างอิง |
| title | text | ใช่ | ชื่อ/หัวข้อโฆษณา |
| image_reference | text | ไม่ | ตัวชี้ไปยังไฟล์ภาพโฆษณาใน Media/File Storage |
| placement_area | text | ไม่ | ตำแหน่งที่แสดงในแอป |
| start_date / end_date | date | ไม่ | ช่วงเวลาแสดงผล |
| status | enum | ใช่ | `draft` / `active` / `expired` |

## สมมติฐานและข้อจำกัด

เอกสารนี้เป็นการสร้างครั้งแรก ไม่มี AskUserQuestion tool พร้อมใช้งานในสภาพแวดล้อมนี้ (เช่นเดียวกับที่ระบุไว้ใน log ของ [[high-level-architecture|High-Level Architecture]]) จึงร่างเป็นสมมติฐานพร้อมเหตุผลไว้ก่อน แล้วยกเป็นคำถามเปิดให้ orchestrator/ผู้ใช้ยืนยันภายหลัง:

- **โครงสร้างข้อมูลการจับคู่งาน (matching)**: เลือกแยกตาราง `request_match` ต่างหากจาก `pickup_request` (แทนการเก็บเป็น field ตรงในตารางคำขอ) เพื่อรองรับ edge case ที่ journey doc ระบุว่า "รอการออกแบบเพิ่มเติม" ได้ครบ — การเปลี่ยน/ยกเลิกสาเล้งที่ Admin assign ไปแล้วก่อน confirm กับ User, กรณี Admin ปฏิเสธจริงการจับคู่ที่ self-pick ไว้, และการจับคู่รอบใหม่หลังถูกปฏิเสธ/ยกเลิก — โดยที่ยังคง query สถานะปัจจุบันได้เร็วผ่าน `pickup_request.assigned_saleng_id` ที่ denormalize ไว้ ทางเลือกอื่นที่พิจารณาแล้วไม่เลือก: (ก) เก็บเป็น field ตรงใน `pickup_request` อย่างเดียว — ง่ายกว่าแต่เขียนทับประวัติการจับคู่แต่ละรอบทิ้ง ไม่รองรับ edge case ข้างต้น
- **ผลกระทบต่อคำขอ/งานที่ค้างอยู่เมื่อบัญชี User/Saleng ถูกระงับระหว่างทาง**: สเปกไม่ได้ระบุชัด จึงออกแบบ schema แบบไม่ผูกมัด — งานที่ `pickup_request.status` เป็น `confirmed` อยู่แล้วไม่ถูกยกเลิกอัตโนมัติเมื่อบัญชีถูกระงับ (ไม่มี field พิเศษสำหรับกรณีนี้แยกจาก `cancelled_by = admin` ปกติ) เพราะเป็นทางเลือกที่กระทบฝ่ายตรงข้าม (User/Saleng อีกฝั่ง) น้อยที่สุดเมื่อไม่มี business rule ชัดเจนกำกับ — **ต้องยืนยันกับผู้ใช้ก่อนพัฒนาจริง** (ดู "คำถามเปิด")
- **ราคากลางอ้างอิง — ไม่มี audit trail แบบตารางประวัติแยก**: `waste_reference_price` เก็บเฉพาะค่าปัจจุบัน (`updated_at`/`updated_by`) โดยไม่มีตาราง `waste_reference_price_history` เพื่อไม่ให้ schema ซับซ้อนเกินจำเป็นของ MVP ส่วนคำถามว่า "คำขอเก่าเห็นราคาใด" ไม่ต้องพึ่งพา audit trail นี้เพราะคำขอไม่ได้เก็บ snapshot ราคาไว้เลย (ราคากลางเป็นข้อมูลอ้างอิงประกอบการตัดสินใจตอนสร้างคำขอเท่านั้น ไม่ใช่ข้อมูลของคำขอ) — **ยังต้องยืนยันกับผู้ใช้ว่าต้องการ audit trail การเปลี่ยนราคาหรือไม่** (ดู "คำถามเปิด")
- **ระดับการ normalize ประเภทขยะ**: เลือกแยกเป็นตารางอ้างอิง `waste_type` ให้ `pickup_request_waste_item`, `waste_reference_price`, `receipt_item` อ้างอิงร่วมกัน แทนการเก็บเป็น enum ตายตัวหรือ text อิสระ เพราะ Admin ต้อง "ตั้ง/อัปเดตราคากลาง" แยกตามประเภทอยู่แล้ว (บ่งชี้ว่าเป็นชุดข้อมูลที่ต้องจัดการได้ ไม่ใช่ enum ตายตัว) และการอ้างอิงร่วมกันทำให้คำนวณ/วิเคราะห์ข้อมูลปริมาณขยะตาม "โอกาสในอนาคต" ของสเปกทำได้สอดคล้องกันทั้งฝั่งคำขอและใบเสร็จ
- **`pickup_request_waste_item` รองรับหลายประเภทต่อ 1 คำขอ**: สเปกใช้คำว่า "ประเภทขยะ recycle โดยประมาณ" เป็นเอกพจน์ในฟอร์ม แต่ยกตัวอย่างประเภทไว้หลายแบบ และบ้าน/ร้านมักมีขยะปนกันหลายประเภทตามบริบท (background) ของสเปก จึงออกแบบให้เลือกได้ 1 หรือมากกว่า (ไม่บังคับ UI ต้องเปิดหลายช่องถ้าไม่ต้องการ) — เป็นการตีความที่ไม่ขัดกับสเปกแต่ไม่ได้ระบุตรงๆ **ควรยืนยันกับผู้ใช้**
- **`sub_district` (ตำบล) ในที่อยู่/คำขอ**: เพิ่ม field นี้เพื่อรองรับ [[../../01-requirements/feature-list#Saleng|ดูรายการคำขอที่เปิดอยู่ในพื้นที่ที่สนใจ]] ที่ journey doc ระบุว่าสาเล้งกรองรายการ "ในพื้นที่ที่สนใจ" ได้ — **ยืนยันแล้ว (2026-11-07, spec 002)**: จับคู่ด้วยระดับตำบล ไม่ใช้ GPS สาเล้งเห็นเฉพาะงานที่ `sub_district` อยู่ใน `saleng_account.service_sub_districts` ของตน
- **`user_address` จำกัดสูงสุด 2 รายการต่อ User**: requirement spec ต้นทางไม่ได้ระบุตัวเลขนี้ตรงๆ (พูดแค่ว่ามี "ที่อยู่ที่บันทึกไว้" ใช้ซ้ำได้) แต่ยืนยันกับผู้ใช้แล้วว่าเป็น business decision จริง (เผื่อกรณีทั่วไปเช่น "บ้าน" กับ "ที่ทำงาน/ร้าน") ไม่ใช่แค่ shortcut ทาง implementation จึงเก็บเป็น constraint ระดับตารางไว้ตรงๆ ในเอกสารนี้ — ถือเป็นประเด็นที่ปิดแล้ว ไม่อยู่ใน "คำถามเปิด" ด้านล่าง
- **`user_account`/`saleng_account`/`admin_account` แยกตารางตามบทบาท** แทนการรวมเป็นตาราง "account" เดียวแบบ polymorphic เพราะแต่ละบทบาทมี field/lifecycle ต่างกันชัดเจน (Saleng ต้องมีเอกสารสมัคร/ตำบลที่รับงาน/approval, Admin ไม่มีขั้นตอนสมัครสมาชิก) — decision นี้เป็นทางเลือกการออกแบบทั่วไป ไม่ใช่ประเด็นที่ต้องยืนยันเพิ่ม
- **`membership_tier` และ `ad_banner` เป็น placeholder แบบ minimal** ตามคำสั่งให้เผื่อรองรับ 3 ช่องทางรายได้ในอนาคตโดยไม่สร้างฟีเจอร์เต็มรูปแบบใน MVP — field ในตารางนี้อาจไม่ตรงกับความต้องการจริงเมื่อถึงเวลาพัฒนาฟีเจอร์นั้นจริง
- ทุกตาราง/field ในเอกสารนี้สืบย้อนกลับไปหาข้อความใน spec/feature-list/journey docs ได้ ยกเว้นจุดที่ระบุไว้ชัดเจนข้างต้นว่าเป็นการตีความ/เผื่อรองรับอนาคต

### กติกาการจับคู่และการจัดการสาเล้ง (เพิ่ม 2026-11-07 ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]])

กติกาต่อไปนี้ไม่ได้เก็บเป็น field/ตารางเฉพาะ แต่คำนวณ/ตรวจจาก field ที่มีอยู่ — ระบุไว้เพื่อให้เห็นว่า schema รองรับครบ:

- **การตั้งค่าเปิด/ปิด self-pick (เพิ่ม 2026-12-10)**: เป็นการตั้งค่าระดับระบบ ไม่ใช่ field ในตารางใด — ขณะปิด (ค่าปัจจุบัน) Admin ไม่มีทางเปิดงานเป็น `open_for_saleng`, สาเล้งไม่เห็นรายการงานเปิด และการยุติการจับคู่คืนงานเป็น `pending_admin_review`; ขณะเปิด กลับไปใช้กติกาเดิมทั้งหมด (กติกาสิทธิ์ของชั้นข้อมูลสำหรับ self-pick ยังคงไว้ครบไม่ว่าจะเปิดหรือปิด)
- **การมองเห็นงานของสาเล้ง**: ขณะปิด self-pick (ตั้งแต่ 2026-12-10) สาเล้งเห็นเฉพาะงานที่ `assigned_saleng_id` = ตน — กติกาต่อไปนี้มีผลเมื่อเปิด self-pick (พักไว้): สาเล้งที่ `approved` + `active` เห็นเฉพาะ `pickup_request` ที่ `status = open_for_saleng` และ `sub_district` อยู่ใน `service_sub_districts` ของตน งานในตำบลอื่นไปถึงสาเล้งได้ทางเดียวคือ Admin มอบหมาย; ทุกกรณี ก่อน Admin confirm สาเล้งไม่เห็นที่อยู่/เบอร์ติดต่อลูกค้า (`address_text`, `contact_phone` ฯลฯ) — เห็นเมื่อ `status = confirmed` แล้วเท่านั้น
- **โควตาคิวของสาเล้ง** (คำนวณจาก `pickup_request` ที่ `assigned_saleng_id` = สาเล้งคนนั้น):
  - ไม่เกิน **3 งานต่อรอบ** — "รอบ" = `requested_date` เดียวกัน + `time_slot` เดียวกัน
  - ไม่เกิน **6 งานค้างรวมทุกวัน** — นับงานที่ `status` เป็น `pending_match_confirm` หรือ `confirmed`
  - งานที่ Admin มอบหมาย **ถูกนับในโควตาทันที** และถูกกันไว้จากสาเล้งคนอื่น (เพราะมี `assigned_saleng_id` แล้ว) — รวมถึงงานเก่าที่ยังไม่ตอบรับ (`saleng_accepted = false`) ซึ่งไม่มี timeout
  - สาเล้งกดรับงาน (self-pick — พักไว้) ที่ทำให้เกินโควตาไม่ได้; Admin **override ได้** ตอนมอบหมายโดยมีคำเตือน
- **ลำดับรายชื่อสาเล้งตอน Admin มอบหมาย** (ปรับปรุง 2026-12-10): แบ่ง 2 กลุ่ม — (1) สาเล้งที่ตำบลที่ลงทะเบียนตรงกับ `sub_district` ของงาน แสดงก่อนและเป็นตัวเลือกเริ่มต้น (2) "นอกตำบล" สำรองไว้เมื่อสาเล้งในตำบลไม่ว่าง; ภายในกลุ่มเรียงตามจำนวนงานในรอบเดียวกันน้อยไปมาก แล้วตามงานค้างรวมน้อยไปมาก พร้อมแสดงโควตา — ถ้าไม่มีสาเล้งในตำบลนั้นเลยแสดงคำเตือนและเฉพาะกลุ่มนอกตำบล; เฉพาะสาเล้ง `approved` + `active`
- **กำหนดเวลาปฏิเสธ/ยกเลิกของสาเล้ง (ปรับปรุง 2026-12-12)**: `กำหนดปฏิเสธ/ยกเลิกได้ = เวลาเริ่มรอบนัด − 12 ชั่วโมง` (เช่น รอบ 08:00 → ถึง 20:00 ของวันก่อน) ใช้ทั้ง "ปฏิเสธงาน" ก่อนรับทราบ และ "ยกเลิกงาน" หลังรับทราบ ไม่ขึ้นกับ `accepted_at` แล้ว; Admin แก้วัน-เวลานัด → กำหนดคิดจากรอบนัดใหม่อัตโนมัติ — สูตรเดิมด้านล่าง**ถูกแทนที่ 2026-12-12** (คงไว้เป็นประวัติ)
- ~~**กำหนดเวลายกเลิกของสาเล้งหลัง Admin confirm**~~ (แทนที่ 2026-12-12):
  ```
  กำหนดยกเลิกได้ = เวลาเริ่มรอบนัด − min(6 ชั่วโมง, (เวลาเริ่มรอบนัด − accepted_at) / 2)
  ```
  - เวลาเริ่มรอบนัด = 08:00 (`time_slot` 08:00-13:00) หรือ 13:00 (`time_slot` 13:00-18:00) ของ `requested_date`
  - `accepted_at` = เวลาที่ Admin มอบหมาย (admin-assign — ปรับปรุง 2026-12-10 ตาม spec 002 ข้อ 5 "เวลาที่กดรับ" ของงานที่ Admin assign คือเวลาที่ Admin assign) หรือเวลาที่สาเล้งกดรับ (self-pick — พักไว้); ~~เดิม admin-assign ใช้เวลากดตอบรับ~~ (ยังใช้กับงานเก่าที่สาเล้งกดตอบรับเอง)
  - ก่อน Admin confirm สาเล้งยกเลิกได้อิสระ (2026-12-11: งานที่ Admin มอบหมายเป็น `confirmed` ทันที จึงไม่มีช่วง "ก่อน confirm" อีก — เหลือเฉพาะงาน self-pick/งานเก่าที่ค้าง `pending_match_confirm`); เลยกำหนดแล้วต้องขอยกเลิกผ่าน Admin ทาง `saleng_chat_message` แล้ว Admin เป็นผู้ยุติการจับคู่; ทุกกรณีต้องมี `end_reason`
- **สถิติการยกเลิกหลังยืนยัน**: นับจำนวน `request_match` ที่ `cancelled_after_confirm = true` ต่อ `saleng_id` ให้ Admin ใช้ประกอบการระงับบัญชี (ยังไม่มีเกณฑ์อัตโนมัติ) — แถว `reassigned` (Admin เปลี่ยนตัวสาเล้ง — 2026-12-11) ไม่ถูกนับ และแถวที่ Admin ยกเลิกการจับคู่ (`ended_by = admin`) ไม่ถูกนับ (user ตัดสิน 2026-12-11: ไม่นับ)
- **การเปลี่ยนตัวสาเล้งกับโควตา (2026-12-11)**: เมื่อ Admin เปลี่ยนตัว งานย้ายจากโควตาของสาเล้งคนเดิมไปนับที่คนใหม่ทันที (เพราะโควตาคำนวณจาก `assigned_saleng_id`) — Admin override โควตาได้พร้อมคำเตือนเหมือนตอนมอบหมาย; `accepted_at` ของคำขอเป็นเวลาที่เปลี่ยน จึงเป็นฐานกำหนดเวลายกเลิกของสาเล้งคนใหม่
- **งานค้างนาน**: Admin dashboard เตือนงานในตำบลที่ไม่มีสาเล้ง `approved` + `active` ลงทะเบียนไว้ และ (เมื่อเปิด self-pick) งาน `open_for_saleng` ที่ `opened_at` เก่ากว่า 2 ชั่วโมง — ขณะปิด self-pick งานที่รอมอบหมายอยู่ใน `pending_admin_review` ซึ่งไม่มี `opened_at` (ดูคำถามเปิดข้อ 13)
- **การเข้าสู่ระบบของสาเล้ง**: MVP ใช้เบอร์โทร + รหัสผ่าน (pattern เดียวกับ User) ไม่ใช้ OTP — `otp_verification_status` จึงไม่ถูกใช้ (ดู `saleng_account`)
- **ข้อจำกัดที่ทราบ**: การตรวจกำหนดเวลายกเลิก (2026-12-12: 12 ชม.ก่อนรอบนัด และลำดับ "ต้องรับทราบก่อน") และโควตาคิวเป็นกติกาฝั่งการใช้งาน ยังไม่ได้บังคับที่ชั้นข้อมูลโดยตรง (ชั้นข้อมูลบังคับเฉพาะสิทธิ์ในการเปลี่ยนสถานะ/field ตามบทบาท และการกันชนของการจับคู่)

### ใบเสร็จ ยอดขาย และค่าเรียกเก็บ (เพิ่ม 2026-12-12 รอบบ่าย ตาม [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Business rules 14–18)

- **บันทึกยอดขายเก็บเป็นกลุ่มข้อมูลบน `pickup_request`** (`sales_record`) แทนการแยกตาราง เพราะเป็น 1:1 กับคำขอ ไม่บังคับ แก้ทับได้ และไม่มีวงจรชีวิตของตัวเอง — ไม่เก็บประวัติการแก้ (เหลือเฉพาะผู้บันทึก/เวลาล่าสุด); การซ่อนจากลูกค้า/สาเล้งเป็นกติกาการอ่าน (ข้อจำกัดที่ทราบ: ถ้าชั้นข้อมูลอ่านได้ทั้งเอกสารคำขอ การซ่อนเฉพาะกลุ่มนี้อาจทำได้แค่ฝั่งการใช้งาน)
- **ค่าเรียกเก็บไม่ถูกคำนวณอัตโนมัติจากใบเสร็จอีก** — ตัวเลขยอดขาย/ค่าเรียกเก็บในระบบจึงอาจไม่ครบทุกงาน (บันทึกยอดขายไม่บังคับ) ค่าเรียกเก็บจริงตกลง/หักกันหน้างานตามตาราง `pickup_fee_setting`
- **`pickup_fee_setting` มีแถวเดียว** ไม่มีประวัติการเปลี่ยนค่า และไม่มีผลย้อนหลัง (ยอดขายที่บันทึกแล้วเก็บค่าเรียกเก็บของตัวเอง; ใบเสร็จเก่าเก็บ `platform_fee_amount` ของตัวเอง)
- **ซาเล้งตีกลับเก็บเฉพาะครั้งล่าสุด** บนคำขอ — ประวัติการตีกลับทุกครั้งยังสืบได้จาก `request_match` (`ended_by = saleng`, `end_reason`, `ended_at`)
- **ประวัติการรับงานของสาเล้ง** และ **การปิดแชทงานเสร็จ** เป็นค่า derived / กติกาจาก field ที่มีอยู่ ไม่มี field ใหม่

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

1. ~~โครงสร้างข้อมูลการจับคู่งาน (`request_match` แยกตาราง vs field ตรงใน `pickup_request`)~~ — **ปิดแล้ว (2026-11-07)**: ใช้ทั้งสองแบบร่วมกันตามที่พัฒนาจริง — `request_match` เก็บประวัติทุกรอบ และ denormalize field การจับคู่ปัจจุบันไว้ใน `pickup_request`
2. ผลกระทบต่อคำขอ/งานที่ค้างอยู่เมื่อบัญชี User หรือ Saleng ถูกระงับระหว่างทาง (สืบเนื่องจาก [[high-level-architecture#คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม|คำถามเปิดข้อ 3 ของ high-level-architecture]]) — ยังเปิดอยู่: ปัจจุบันการระงับสาเล้งไม่ยุติการจับคู่ที่ค้างอยู่อัตโนมัติ Admin ต้องยุติเองถ้าต้องการ
3. ~~กรณี Admin ปฏิเสธจริงการจับคู่ที่สาเล้งกด self-pick ไว้~~ — **ปิดบางส่วน (2026-11-07)**: Admin "ยุติการจับคู่" ได้ทั้งก่อนและหลัง confirm ต้องมีเหตุผล งานกลับไปเปิดรับ (`match_status` = `rejected` ก่อน confirm / `cancelled` หลัง confirm) — ที่ยังเปิดอยู่: สาเล้งคนเดิมกดรับคำขอเดิมซ้ำได้หรือไม่ (ปัจจุบันไม่ได้ห้าม)
4. ~~ขั้นตอน/เงื่อนไขการปลดระงับ (unsuspend) บัญชีสาเล้ง~~ — **ปิดสำหรับสาเล้ง (2026-11-07)**: Admin "เปิดใช้งานอีกครั้ง" ได้ทันที (`account_status` → `active`, ล้าง `suspend_reason`) ไม่มีเงื่อนไขพิเศษ — ฝั่ง User ยังเป็นสมมติฐานเดิม
5. การเปลี่ยนราคากลางมีผลย้อนหลังกับคำขอที่สร้างไว้ก่อนหน้าหรือไม่ และต้องการ audit trail การเปลี่ยนราคาหรือไม่ (ปัจจุบันออกแบบไม่มี audit trail และคำขอไม่เก็บ snapshot ราคา)
6. ~~ระดับความละเอียดของ "พื้นที่ที่สนใจ" ที่สาเล้งใช้กรองรายการคำขอ~~ — **ปิดแล้ว (spec 002)**: ระดับตำบล (`service_sub_districts` หลายค่า) ไม่ใช้ GPS/รัศมี
7. คำขอ 1 รายการเลือกได้หลายประเภทขยะพร้อมกันหรือไม่ (ตามที่ออกแบบไว้ในตาราง `pickup_request_waste_item`)
8. (ใหม่ — จาก spec 002) ถ้า Admin เปลี่ยน `requested_date`/`time_slot` ของงานที่สาเล้งรับไว้แล้ว กำหนดเวลายกเลิกและการนับโควตาใช้รอบนัดใหม่ทันทีหรือไม่ (ปัจจุบันคำนวณจากค่าล่าสุดในคำขอเสมอ เพราะไม่ได้เก็บ snapshot รอบนัดไว้ใน `request_match`)
9. (ใหม่ — จาก spec 002) นิยาม "การยกเลิกกระชั้นชิด" และเกณฑ์ระงับบัญชี — schema นับได้เพียง "ยกเลิกหลังยืนยัน" (`cancelled_after_confirm`) ยังแยกไม่ได้ว่ายกเลิกเองภายในกำหนดหรือขอผ่าน Admin หลังเลยกำหนด
10. ~~(ใหม่ — จาก spec 002) ควรมี timeout ของงานที่ Admin มอบหมายแต่สาเล้งยังไม่ตอบรับหรือไม่~~ — **ไม่เกี่ยวกับงานใหม่แล้ว (2026-12-10)**: งานที่ Admin มอบหมายถือว่าสาเล้งรับทันที เหลือเฉพาะงานเก่าที่ `saleng_accepted = false` ซึ่ง Admin ยุติเองได้
11. (ใหม่) ควรเก็บตัวตน Admin ที่ยุติการจับคู่ (`ended_by = admin`) แยกไว้หรือไม่ เพื่อ audit — ปัจจุบันเก็บเพียงบทบาท
12. (ใหม่ — จาก spec 002) การแจ้งเตือนงานใหม่แบบ push/badge ให้สาเล้ง ยังไม่อยู่ใน schema (ขั้นต่ำคือรายการงานเปิดที่กรองตามตำบล — ขณะปิด self-pick คือรายการ "งานของฉัน")
13. (ใหม่ 2026-12-10) ขณะปิด self-pick คำเตือน "งานค้างนาน" ควรวัดจากเวลาใด (เช่น `created_at` ของคำขอ หรือ `ended_at` ของการจับคู่ล่าสุดเมื่องานถูกคืนกลับ) เพราะ `opened_at` ไม่ถูกตั้งแล้ว — ยังไม่มีข้อกำหนดใน spec
14. (ใหม่ 2026-12-10) การตั้งค่าเปิด/ปิด self-pick ปัจจุบันเป็นการตั้งค่าระดับระบบที่ไม่ได้เก็บเป็นข้อมูล ถ้าต้องการให้ Admin เปิด/ปิดเองผ่านหน้าจอ อาจต้องมีตารางการตั้งค่าระบบเพิ่ม
15. (ใหม่ 2026-12-11) การเปลี่ยนตัวสาเล้งควรแจ้งสาเล้งคนเดิม/คนใหม่อย่างไร (ปัจจุบันไม่มี field แจ้งเตือน — สาเล้งเห็นจากรายการ "งานของฉัน" ที่เปลี่ยนไป) และควรเก็บตัวตน Admin ผู้เปลี่ยนในแถว `reassigned` หรือไม่ (ปัจจุบันระบุได้ทางอ้อมจาก `created_by` ของแถวใหม่ที่ `replaced_by_match_id` ชี้ไป) — **ปรับปรุง 2026-12-11 (ข้อความอัตโนมัติเมื่อเปลี่ยนซาเล้ง):** การแจ้ง**ลูกค้า**ปิดแล้วด้วย `chat_message.auto_message = saleng_changed` (ซึ่งเก็บ `sender_id` = Admin ผู้เปลี่ยนไว้ด้วย) — การแจ้งสาเล้งคนเดิม/คนใหม่ยังเปิดอยู่ (Admin แจ้งนอกระบบ)
16. (ใหม่ 2026-12-12 รอบบ่าย) ประเภทขยะที่ยังไม่ระบุราคาเลย (ไม่มีทั้ง `price_per_kg` และ `price_text`) ควรยอมให้มีหรือไม่ — ปัจจุบันฝั่งการใช้งานยอมและแสดง "ยังไม่ระบุ" แต่ spec ไม่ได้พูดถึง
17. (ใหม่ 2026-12-12 รอบบ่าย) เมื่อเปิดใช้ `saleng_fee_ledger_entry` จริง ยอดค่าธรรมเนียมควรมาจาก `sales_record.platform_fee_amount` (ไม่บังคับ — งานที่ไม่มียอดขายบันทึกจะไม่มียอด) หรือคำนวณจากที่ใด และงานที่ไม่มียอดขายบันทึกจะถูกเก็บค่าธรรมเนียมอย่างไร
18. (ใหม่ 2026-12-12 รอบบ่าย) ควรเก็บประวัติการแก้ `sales_record` และ `pickup_fee_setting` (audit trail) หรือไม่ — ปัจจุบันเก็บเฉพาะผู้แก้/เวลาล่าสุด
19. (ใหม่ 2026-12-12 รอบบ่าย) เมื่อปิดแชทงานเสร็จสิ้น ลูกค้าที่มีข้อสงสัยเรื่องยอดเงินหลังปิดงานไม่มีช่องทางในระบบ (spec 002 ประเด็นติดตาม) — ถ้าจะเปิดช่องทางภายหลังอาจต้องมี field/ตารางเพิ่ม

## Reference

- [[../../01-requirements/feature-list|feature-list]]
- [[../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../../01-requirements/01-spec/20260912-002-saleng-auto-matching|ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign และการจัดการสาเล้ง]]
- [[high-level-architecture|High-Level Architecture (Conceptual)]]
- [[api-spec|API Spec (Conceptual Data Contract)]]
- [[index|02-technical]]
