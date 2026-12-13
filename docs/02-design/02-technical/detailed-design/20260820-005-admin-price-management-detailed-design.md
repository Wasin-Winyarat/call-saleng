# Detailed Design: Admin — อัปเดตราคากลางขยะ (Price Management)

> เอกสารนี้ขยาย sequence diagram ระดับ high-level ของ journey นี้ (ดู [[../../01-prototypes/20260820-005-admin-price-management-journey|Admin — อัปเดตราคากลางขยะ (Price Management) Journey]] และ [[../high-level-architecture|high-level-architecture]] หัวข้อ "5. Admin — อัปเดตราคากลางขยะ") ให้ละเอียดขึ้นเป็นระดับ interaction spec เชิงแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ technology stack ใดๆ** การเลือก stack จริงจะอยู่ในเอกสารแยกต่างหากเมื่อถึงขั้นตอนออกแบบเชิงเทคนิคถัดไป

> **ปรับปรุง 2026-12-12 (รอบบ่าย — ราคากลางแบบข้อความ / ขั้นค่าเรียกเก็บที่ Admin แก้ได้):** ตาม [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user stories 27–28 และข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย) และ [[../api-spec|api-spec]] ฉบับปรับปรุงรอบเดียวกัน — (1) ไดอะแกรมราคากลางปรับในที่: แต่ละประเภทตั้งราคาได้ 2 แบบ คือ **ตัวเลข บาท/กก.** หรือ **ข้อความ ≤ 60 ตัวอักษร** (เช่น "ตามสภาพ 50–300 บาท/ชิ้น") อย่างใดอย่างหนึ่ง — ตั้งแบบหนึ่งแล้วอีกแบบถูกล้าง (`Waste Reference Price.update_price` รับ `price_text`) หน้าราคากลาง/ฟอร์มเรียกรถแสดงข้อความแทน "xx บาท/กก."; (2) เพิ่มไดอะแกรม **"ตั้งค่าค่าเรียกเก็บขยะ 3 ขั้น"** บนหน้าเดียวกัน (`Pickup Fee Setting.read` / `.update` — เกณฑ์น้ำหนัก 2 จุด + จำนวนเงิน 3 ขั้น ตัวเลข ≥ 0 และ ขั้นสูง > ขั้นต่ำ > 0) มีผลทันทีกับตารางในหน้าราคากลาง/ฟอร์มเรียกรถ และ**ค่าตั้งต้น**ของการบันทึกยอดขาย (ยอดที่บันทึกแล้วไม่เปลี่ยน)

## ภาพรวม

Journey นี้เป็นฟังก์ชันบริหารข้อมูลอ้างอิง (reference data) ล้วนๆ ไม่ผูกกับ lifecycle ของคำขอโดยตรง — Admin ดูตารางราคากลางปัจจุบันแยกตามประเภทขยะ แก้ไขราคาต่อกิโลกรัม แล้วบันทึก ระบบอัปเดตราคาที่ User เห็นตอนสร้างคำขอทันที เอกสารนี้เพิ่มเฉพาะ validation พื้นฐานของค่าที่กรอก (ราคาต้องเป็นตัวเลขและมากกว่า 0) ซึ่งเป็นสามัญสำนึกของข้อมูลประเภทราคาต่อหน่วย ไม่ได้มาจาก business rule ที่สเปกระบุไว้ตรงๆ — ทำเครื่องหมายไว้ชัดเจนใน "สมมติฐานและข้อจำกัด" เพื่อไม่ให้ปนกับ business rule จริง — ทุก message ที่เป็นการเรียกดำเนินการผูกกับ operation จริงจาก [[../api-spec|api-spec]] แล้ว

## Actors

- **Admin** — actor หลักของ journey นี้ เป็นผู้เดียวที่ตั้ง/อัปเดตราคากลางได้
- **User** — ผู้เห็นผลลัพธ์ของการอัปเดตราคาตอนสร้างคำขอ (รายละเอียดเต็มดู [[20260820-001-user-pickup-request-detailed-design|User — Pickup Request Detailed Design]])

## Pre-condition / Post-condition

- Pre-condition: Admin เข้าสู่ระบบและเปิดหน้าจัดการราคากลางขยะ มีตาราง `waste_reference_price` ปัจจุบันอยู่แล้ว (อย่างน้อยมีค่าเริ่มต้นตั้งไว้ต่อ `waste_type`)
- Post-condition (สำเร็จ — ปรับราคา): `waste_reference_price.price_per_kg` ของประเภทขยะที่เลือกถูกอัปเดต และ User เห็นราคาใหม่ทันทีตอนสร้างคำขอครั้งถัดไป — (ปรับปรุง 2026-12-12 รอบบ่าย) หรือ `price_text` ถูกตั้ง (และ `price_per_kg` ถูกล้าง) ถ้า Admin ตั้งราคาเป็นข้อความ — มีอย่างใดอย่างหนึ่งเท่านั้น
- Post-condition (สำเร็จ — แก้ค่าเรียกเก็บ, ใหม่ 2026-12-12 รอบบ่าย): `pickup_fee_setting` (low_kg, high_kg, fee_low, fee_mid, fee_high, updated_at, updated_by) ถูกอัปเดต ตารางค่าเรียกเก็บในหน้าราคากลาง/ฟอร์มเรียกรถและค่าตั้งต้นของการบันทึกยอดขายครั้งถัดไปใช้ค่าใหม่ทันที — ยอดขายที่บันทึกแล้วและใบเสร็จเก่าไม่เปลี่ยน
- Post-condition (ไม่ปรับราคา): ตารางราคากลางไม่เปลี่ยนแปลง จบ journey ทันที

## Sequence Diagram: อัปเดตราคากลางขยะ

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Data as Data Store
    actor User

    Admin->>Core: เข้าหน้าจัดการราคากลางขยะ
    Core->>Data: ดึงตารางราคากลางปัจจุบันแยกตามประเภทขยะ (operation: Waste Reference Price.list)
    Core-->>Admin: แสดงตารางราคากลาง (กระดาษ พลาสติก เหล็ก อลูมิเนียม ขวดแก้ว)
    Note over Admin,Core: จุดตัดสินใจของมนุษย์: ต้องการปรับราคาประเภทใดหรือไม่
    opt ต้องการปรับราคา
        alt ตั้งเป็นราคาต่อกิโลกรัม (ตัวเลข)
            Admin->>Core: แก้ไขราคาต่อกิโลกรัมของประเภทที่เลือก
            alt ค่าที่กรอกไม่ถูกต้อง (ไม่ใช่ตัวเลข หรือ <= 0)
                Core-->>Admin: แจ้งข้อผิดพลาด ให้แก้ไขค่าใหม่
            else ค่าที่กรอกถูกต้อง
                Admin->>Core: บันทึกการเปลี่ยนแปลง (operation: Waste Reference Price.update_price)
                Core->>Data: บันทึก price_per_kg ใหม่ + ล้าง price_text (updated_at, updated_by)
                Core-->>Admin: ยืนยันบันทึกสำเร็จ
                Core-->>User: ราคากลาง "xx บาท/กก." ที่เห็นตอนสร้างคำขอถูกอัปเดตทันที (operation: Waste Reference Price.list) (จบ)
            end
        else ตั้งเป็นข้อความ (ปรับปรุง 2026-12-12 รอบบ่าย — ของที่ไม่ได้ซื้อเป็นกิโล)
            Admin->>Core: กรอกข้อความราคา เช่น "ตามสภาพ 50–300 บาท/ชิ้น"
            alt ข้อความว่าง หรือยาวเกิน 60 ตัวอักษร
                Core-->>Admin: แจ้งข้อผิดพลาด ให้แก้ไข
            else ข้อความถูกต้อง
                Admin->>Core: บันทึก (operation: Waste Reference Price.update_price ด้วย price_text)
                Core->>Data: บันทึก price_text + ล้าง price_per_kg (updated_at, updated_by)
                Core-->>Admin: ยืนยันบันทึกสำเร็จ
                Core-->>User: หน้าราคากลาง/ฟอร์มเรียกรถแสดงข้อความแทน "xx บาท/กก." (operation: Waste Reference Price.list) (จบ)
            end
        end
    end
```

### สรุป Business Rule / Validation ต่อ step

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ผู้ที่แก้ไขราคากลางได้ | ต้องเป็น Admin เท่านั้น | อนุญาตให้เข้าหน้านี้และแก้ไขได้ | (ไม่มี actor อื่นเข้าถึงหน้านี้ตาม journey doc) | spec Business rules: "ราคากลางอ้างอิงต่อกิโลกรัมของขยะแต่ละประเภทตั้ง/อัปเดตได้โดย Admin เท่านั้น"; api-spec `Waste Reference Price.update_price` (Actor = Admin เท่านั้น) |
| แก้ไขราคาต่อกิโลกรัม | ค่าที่กรอกต้องเป็นตัวเลขและมากกว่า 0 (สมมติฐานสามัญสำนึก ไม่ใช่ business rule ที่สเปกระบุตรงๆ) | บันทึกราคาใหม่ | แจ้งข้อผิดพลาด ให้แก้ไขค่าใหม่ | ไม่มีในสเปก/api-spec โดยตรง — ดู "สมมติฐานและข้อจำกัด" |
| ราคากลางเป็นข้อมูลอ้างอิงเท่านั้น | ไม่ผูกกับธุรกรรมจริง ไม่มีผลย้อนหลังกับคำขอเก่า (คำขอไม่เก็บ snapshot ราคา) | User เห็นราคาประกอบการตัดสินใจ แต่ราคาซื้อขายจริงตกลงหน้างานแยกต่างหาก | — | spec Business rules: "ราคากลางอ้างอิง...เป็นเพียงข้อมูลอ้างอิงให้ user ประกอบการตัดสินใจ ไม่ใช่ราคาที่ผูกมัดกับธุรกรรมจริง"; database-schema `pickup_request` ไม่มี field เก็บราคาอ้างอิง |
| ราคาเป็นข้อความ (ใหม่ 2026-12-12 รอบบ่าย) | ไม่ว่างและ ≤ 60 ตัวอักษร; มี `price_per_kg` **หรือ** `price_text` อย่างใดอย่างหนึ่ง ไม่มีพร้อมกัน | บันทึก `price_text` + ล้าง `price_per_kg` หน้าราคากลาง/ฟอร์มเรียกรถแสดงข้อความแทน "xx บาท/กก." | แจ้งข้อผิดพลาด ไม่บันทึก | spec 001 user story 27 / ข้อ "ราคาเป็นข้อความ"; api-spec `Waste Reference Price.update_price`; database-schema `waste_reference_price` constraint |
| ตั้งราคาเป็นตัวเลขหลังเคยเป็นข้อความ (ใหม่ 2026-12-12 รอบบ่าย) | ตามแถว "แก้ไขราคาต่อกิโลกรัม" | บันทึก `price_per_kg` + ล้าง `price_text` | — | api-spec `Waste Reference Price.update_price` (ตั้งค่าหนึ่งแล้วอีกค่าถูกล้าง) |

## Sequence Diagram: ตั้งค่าค่าเรียกเก็บขยะ 3 ขั้น (ใหม่ 2026-12-12 รอบบ่าย)

ตาม [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] user story 28 และข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย) — อยู่บนหน้าจัดการราคากลางเดียวกัน

- Pre-condition: Admin เข้าสู่ระบบและเปิดหน้าจัดการราคากลาง
- Post-condition (สำเร็จ): `pickup_fee_setting` อัปเดต (+ `updated_at` / `updated_by`) มีผลทันทีกับตารางที่ลูกค้าเห็นและค่าตั้งต้นของการบันทึกยอดขายครั้งถัดไป
- Post-condition (ไม่ผ่าน validation / ไม่แก้): ค่าเดิมไม่เปลี่ยน

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Data as Data Store
    actor User

    Admin->>Core: เปิดส่วน "ค่าเรียกเก็บขยะ" บนหน้าจัดการราคากลาง
    Core->>Data: อ่านการตั้งค่าปัจจุบัน (operation: Pickup Fee Setting.read)
    alt ยังไม่มีการตั้งค่า
        Data-->>Core: ค่าเริ่มต้น low_kg 10, high_kg 30, fee_low 20, fee_mid 10, fee_high 5
    else มีค่าที่ตั้งไว้
        Data-->>Core: ค่าปัจจุบัน + updated_at
    end
    Core-->>Admin: ฟอร์มเกณฑ์น้ำหนัก 2 จุด (ขั้นต่ำ/ขั้นสูง) + จำนวนเงิน 3 ขั้น
    opt Admin ต้องการแก้ค่า
        Admin->>Core: กรอกค่าใหม่แล้วกดบันทึก (operation: Pickup Fee Setting.update)
        alt ค่าใดไม่ใช่ตัวเลข หรือติดลบ
            Core-->>Admin: แจ้งข้อผิดพลาด ไม่บันทึก
        else ไม่เป็นไปตาม ขั้นสูง > ขั้นต่ำ > 0
            Core-->>Admin: แจ้งข้อผิดพลาด ไม่บันทึก
        else ผ่าน
            Core->>Data: บันทึก low_kg, high_kg, fee_low, fee_mid, fee_high, updated_at, updated_by
            Core-->>Admin: ยืนยันบันทึกสำเร็จ
            Core-->>User: ตารางค่าเรียกเก็บในหน้าราคากลาง/ฟอร์มเรียกรถแสดงค่าใหม่ (operation: Pickup Fee Setting.read)
            Note over Admin,Data: ค่าใหม่เป็นค่าตั้งต้นของการบันทึกยอดขายครั้งถัดไป — ยอดขายที่บันทึกแล้วและใบเสร็จเก่าไม่เปลี่ยน
        end
    end
```

<!-- ผูกกับ api-spec (2026-12-12 รอบบ่าย): Pickup Fee Setting.read / .update -->

### สรุป Business Rule / Validation ต่อ step (ค่าเรียกเก็บ — ใหม่ 2026-12-12 รอบบ่าย)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| อ่านการตั้งค่า | อ่านได้ทุกคน แม้ไม่เข้าสู่ระบบ | แสดงค่าปัจจุบัน | ยังไม่มีการตั้งค่า: ค่าเริ่มต้น 10 / 30 กก. → 20 / 10 / 5 บาท | api-spec `Pickup Fee Setting.read`; database-schema `pickup_fee_setting` |
| ผู้แก้ได้ | Admin เท่านั้น | อนุญาตให้แก้ | actor อื่นแก้ไม่ได้ | api-spec `Pickup Fee Setting.update` |
| จำนวนเงิน 3 ขั้น | ตัวเลข ≥ 0 | บันทึก | ปฏิเสธ (ตรวจที่ชั้นข้อมูล) | spec 001 ข้อ "ค่าธรรมเนียมเรียกใช้งาน" (ปรับปรุง 2026-12-12 รอบบ่าย); api-spec `Pickup Fee Setting.update` |
| เกณฑ์น้ำหนัก 2 จุด | `high_kg > low_kg > 0` | บันทึก | ปฏิเสธ (ตรวจที่ชั้นข้อมูล) | spec 001 (ปรับปรุง 2026-12-12 รอบบ่าย); api-spec `Pickup Fee Setting.update` |
| ผลของค่าที่แก้ | — | ใช้ทันทีกับตารางในหน้าราคากลาง/ฟอร์มเรียกรถ และค่าตั้งต้นของ `Pickup Request.record_sales` ครั้งถัดไป | — (ยอดขายที่บันทึกแล้ว / ใบเสร็จเก่าไม่เปลี่ยน; ระบบไม่คำนวณค่าเรียกเก็บจากใบเสร็จ) | spec 001 user story 28; spec 002 Business rule 15 |

## การเปลี่ยนสถานะที่เกี่ยวข้อง

journey นี้เป็นการบริหารข้อมูลอ้างอิง (reference data) ไม่มี entity ที่มีวงจรสถานะ (state lifecycle) เกี่ยวข้องโดยตรง — จึงไม่มีตารางการเปลี่ยนสถานะสำหรับ journey นี้

## สมมติฐานและข้อจำกัด

- (ปรับปรุง 2026-12-12 รอบบ่าย) validation "ราคาต่อกิโลกรัม > 0" ในไดอะแกรมเป็นสมมติฐานเดิมของเอกสารนี้ — [[../database-schema|database-schema]] ฉบับปรับปรุงระบุ constraint เป็น `price_per_kg ≥ 0` และฝั่งการใช้งานยอมให้เว้นว่างทั้งตัวเลขและข้อความ (แสดง "ยังไม่ระบุ") ซึ่งยังเป็นคำถามเปิดข้อ 16 ของ database-schema
- (ปรับปรุง 2026-12-12 รอบบ่าย) ไดอะแกรมนี้ยังไม่ครอบคลุมการเพิ่มประเภทขยะใหม่ (`create_waste_type` — รับ `price_text` ได้เช่นกัน) และการปิด/เปิดใช้งานประเภท (ตาม spec 001 อัปเดต 2026-11-29) เพราะอยู่นอก scope การ sync รอบนี้
- Diagram นี้ขยายจาก sequence diagram journey ที่ 5 ใน [[../high-level-architecture|high-level-architecture]] โดยเพิ่ม validation ค่าที่กรอก (ตัวเลข, มากกว่า 0) ซึ่ง **ไม่ได้มาจาก business rule ที่สเปกระบุไว้ตรงๆ** แต่เป็นสามัญสำนึกทั่วไปของข้อมูลประเภทราคาต่อหน่วย ผู้ใช้ควรพิจารณายืนยัน/ปรับแก้ validation นี้อีกครั้งตอนออกแบบเชิงเทคนิคจริง
- โปรเจกต์นี้มี [[../api-spec|api-spec]] และ [[../database-schema|database-schema]] ครบแล้วครอบคลุม journey นี้ทั้งหมด ทุก message ที่เป็นการเรียกดำเนินการจึงผูกกับ operation จริง (ระบุกำกับด้วย `(operation: ...)`) — database-schema ยืนยันว่า `waste_reference_price` ไม่มี audit trail แบบตารางประวัติแยก และ `pickup_request` ไม่เก็บ snapshot ราคา จึงตอบคำถาม "ผลย้อนหลัง" บางส่วนแล้วว่าไม่มีกลไกเก็บย้อนหลังในโครงสร้างข้อมูลปัจจุบัน (แต่ยังไม่ใช่การยืนยันจาก user ว่านี่คือพฤติกรรมที่ต้องการ — ดู "คำถามเปิด")

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

- (2026-12-12 รอบบ่าย) ควรเก็บประวัติการแก้ `pickup_fee_setting` หรือไม่ (ดู [[../database-schema|database-schema]] คำถามเปิดข้อ 18)
- (2026-12-12 รอบบ่าย) ประเภทขยะที่ยังไม่ระบุราคาเลย (ไม่มีทั้งตัวเลขและข้อความ) ควรยอมให้มีหรือไม่ (ดู [[../database-schema|database-schema]] คำถามเปิดข้อ 16)

- การเปลี่ยนราคากลางมีผลย้อนหลังกับคำขอที่ User สร้างไว้ก่อนหน้าหรือไม่ (เช่น คำขอที่ยังไม่เสร็จ — `pending_admin_review` / `pending_match_confirm` / `confirmed`; ปรับปรุง 2026-12-10: เดิมยกตัวอย่าง `open_for_saleng` ซึ่งใช้เฉพาะเมื่อเปิด self-pick — ควรแสดงราคา ณ ตอนสร้างคำขอ หรือราคาล่าสุดเสมอ) — database-schema ออกแบบไว้แบบไม่มี snapshot ราคาในคำขอ (จึงเท่ากับ "ราคาล่าสุดเสมอ" โดยปริยาย) แต่ยังไม่ได้รับการยืนยันจาก user ว่าเป็นพฤติกรรมที่ต้องการจริง (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 5 และ [[../database-schema|database-schema]] คำถามเปิดข้อ 5)
- ควรมี audit trail (ประวัติ) การเปลี่ยนราคาแต่ละครั้งหรือไม่ — ปัจจุบัน database-schema ออกแบบไว้แบบไม่มี ยังไม่มีคำตอบยืนยันจาก user (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 5 และ [[../database-schema|database-schema]] คำถามเปิดข้อ 5)

## Reference

- [[../../01-prototypes/20260820-005-admin-price-management-journey|Admin — อัปเดตราคากลางขยะ (Price Management) Journey]]
- [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../high-level-architecture|high-level-architecture]]
- [[../api-spec|api-spec]]
- [[../database-schema|database-schema]]
- [[20260820-001-user-pickup-request-detailed-design|User — Pickup Request Detailed Design]]
- [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]] (บันทึกยอดขายที่ใช้ค่าตั้งต้นจากค่าเรียกเก็บ — เพิ่ม 2026-12-12 รอบบ่าย)
- [[index|detailed-design]]
