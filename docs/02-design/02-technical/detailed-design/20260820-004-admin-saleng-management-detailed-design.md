# Detailed Design: Admin — จัดการรถซาเล้ง (Saleng Account Management)

> เอกสารนี้ขยาย sequence diagram ระดับ high-level ของ journey นี้ (ดู [[../../01-prototypes/20260820-004-admin-saleng-management-journey|Admin — จัดการรถซาเล้ง (Saleng Account Management) Journey]] และ [[../high-level-architecture|high-level-architecture]] หัวข้อ "4. Admin — จัดการรถซาเล้ง") ให้ละเอียดขึ้นเป็นระดับ interaction spec เชิงแนวคิด (conceptual) เท่านั้น **ไม่ผูกมัดกับ technology stack ใดๆ** การเลือก stack จริงจะอยู่ในเอกสารแยกต่างหากเมื่อถึงขั้นตอนออกแบบเชิงเทคนิคถัดไป

> **ปรับปรุง 2026-12-13 (เลิกอ้าง OTP — ตรวจเอกสารโดย Admin + เหตุผลบังคับ + เปิดใช้งานอีกครั้ง):** แก้ให้ตรงกับ [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|spec 001]] กล่อง "อัปเดต 2026-11-07" + Business rules, [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002]] Scope ก. และ Business rule 6, [[../api-spec|api-spec]] หัวข้อ Saleng Account และ [[../database-schema|database-schema]] (`saleng_account`, `saleng_document`) — การยืนยันตัวตนสาเล้ง~~ด้วยเบอร์โทร/OTP (`otp_verification_status`) โดยไม่ต้องอัปโหลดเอกสาร~~ (แทนที่ตั้งแต่ 2026-11-07) เปลี่ยนเป็น: สาเล้งสมัครด้วยชื่อ เบอร์โทร รหัสผ่าน ทะเบียนรถ ตำบลที่รับงาน (≥ 1 ตำบล) รูปรถ และรูปบัตรประชาชน → เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (**ไม่มี OTP**) → Admin ดูข้อมูลสมัครและเอกสาร (`Saleng Account.view_documents`) แล้ว**อนุมัติ** หรือ**ไม่อนุมัติพร้อมเหตุผล (บังคับ)**; ระหว่างรออนุมัติสาเล้ง login ได้แต่ไม่เห็นงาน; Admin **ระงับบัญชีพร้อมเหตุผล (บังคับ)** และ**เปิดใช้งานอีกครั้ง** (`Saleng Account.reactivate`) ได้ — สาเล้งเห็นผล/เหตุผลผ่าน `Saleng Account.view_own_status` ไดอะแกรมฉบับเดิมย้ายไปไว้ใน section "superseded" ด้านล่าง ไม่ได้ลบทิ้ง

## ภาพรวม

(ปรับปรุง 2026-12-13) Admin อนุมัติ/ไม่อนุมัติใบสมัครโดยตรวจข้อมูลสมัคร (ชื่อ เบอร์โทร ทะเบียนรถ ตำบลที่รับงาน) และเอกสาร (รูปรถ + รูปบัตรประชาชน — ข้อมูลอ่อนไหว อ่านได้เฉพาะ Admin และเจ้าของบัญชี) การไม่อนุมัติและการระงับต้องระบุเหตุผลเสมอ และบัญชีที่ถูกระงับเปิดใช้งานอีกครั้งได้ทันที — ย่อหน้าถัดไปคือภาพรวมฉบับเดิม (superseded ในส่วนที่อ้าง OTP)

(ฉบับเดิม) Journey นี้ครอบคลุม 4 ฟีเจอร์ของหน้าจัดการรถซาเล้งตามสเปก: อนุมัติ/ปฏิเสธการสมัครสาเล้งใหม่, ดูสถานะสาเล้งแต่ละคน, ดูประวัติงาน, และระงับ (suspend) บัญชี เอกสารนี้เพิ่มรายละเอียดว่า~~การอนุมัติอ้างอิงผลยืนยันตัวตนเบอร์โทร/OTP ที่บันทึกไว้ตั้งแต่ตอนสาเล้งลงทะเบียน (ไม่เรียก OTP service ซ้ำ)~~ *(แทนที่ 2026-11-07 — ดูกล่องปรับปรุงด้านบน)* และทำให้ชัดว่าทั้ง 4 ฟีเจอร์อยู่ในหน้าเดียวกันแต่เป็นคนละ action ที่ Admin เลือกทำได้อิสระต่อกัน — ทุก message ที่เป็นการเรียกดำเนินการผูกกับ operation จริงจาก [[../api-spec|api-spec]] แล้ว

## Actors

- **Admin** — actor หลักของ journey นี้
- **Saleng** — ผู้สมัคร/บัญชีที่ถูกตรวจสอบ (รายละเอียดเต็มดู [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]])

## Pre-condition / Post-condition

- Pre-condition: Admin เข้าสู่ระบบและเปิดหน้าจัดการรถซาเล้ง อาจมีหรือไม่มีคำขอสมัครสาเล้งใหม่ (`saleng_account.approval_status = pending`) ค้างอยู่ก็ได้
- Post-condition (สำเร็จ — อนุมัติสาเล้งใหม่): `saleng_account.approval_status = approved` เข้าดู/รับงานในระบบได้ (ดู [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]])
- Post-condition (ปฏิเสธ): `saleng_account.approval_status = rejected` ไม่สามารถเข้าดู/รับงานได้ — (ปรับปรุง 2026-12-13) พร้อม `reject_reason` (บังคับ) ที่สาเล้งเห็นผ่าน `view_own_status`; Admin อนุมัติบัญชีที่เคยไม่อนุมัติภายหลังได้
- Post-condition (ระงับบัญชี): `saleng_account.account_status = suspended` ไม่สามารถรับงานใหม่ได้จนกว่าจะปลดระงับ — (ปรับปรุง 2026-12-13) พร้อม `suspend_reason` (บังคับ) และไม่เห็นงานด้วย; "ปลดระงับ" = Admin กด**เปิดใช้งานอีกครั้ง** (`reactivate`) → `account_status = active`, ล้าง `suspend_reason`
- (ปรับปรุง 2026-12-13) ระหว่าง `approval_status = pending` สาเล้ง login ด้วยเบอร์โทร + รหัสผ่านได้แต่ไม่เห็นงาน (ฝั่งสาเล้งดู [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]])

## Sequence Diagram: จัดการรถซาเล้ง (ปรับปรุง 2026-12-13)

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Data as Data Store
    actor Saleng

    Admin->>Core: เข้าหน้าจัดการรถซาเล้ง
    opt มีใบสมัครสาเล้งรอตรวจสอบ
        Core->>Data: ดึงรายการใบสมัครที่รอตรวจสอบ (operation: Saleng Account.list, filter approval_status=pending)
        Core-->>Admin: แสดงข้อมูลสมัคร (ชื่อ, เบอร์โทร, ทะเบียนรถ, ตำบลที่รับงาน)
        Admin->>Core: เปิดดูเอกสารประกอบการสมัคร (operation: Saleng Account.view_documents)
        Core->>Data: ดึงรูปรถ + รูปบัตรประชาชน (saleng_document)
        Note over Core,Data: ข้อมูลอ่อนไหว - อ่านได้เฉพาะ Admin และเจ้าของบัญชี
        Core-->>Admin: แสดงรูปรถ + รูปบัตรประชาชน
        Note over Admin,Core: จุดตัดสินใจของมนุษย์: อนุมัติหรือไม่อนุมัติ
        alt ไม่อนุมัติ
            Admin->>Core: ไม่อนุมัติพร้อมเหตุผล (operation: Saleng Account.reject)
            alt ไม่ได้ระบุเหตุผล
                Core-->>Admin: แจ้งให้ระบุเหตุผลก่อน (ไม่บันทึก)
            else ระบุเหตุผลแล้ว
                Core->>Data: บันทึก approval_status = rejected, reject_reason, reviewed_at/by
                Core-->>Admin: แสดงผลบันทึกสำเร็จ
            end
        else อนุมัติ
            Admin->>Core: อนุมัติ (operation: Saleng Account.approve)
            Core->>Data: บันทึก approval_status = approved, account_status = active, approved_at/by, reviewed_at/by, reject_reason = null
            Core-->>Admin: แสดงผลบันทึกสำเร็จ
        end
    end
    opt สาเล้งเข้าสู่ระบบภายหลัง (เบอร์โทร + รหัสผ่าน)
        Saleng->>Core: ดูสถานะบัญชีตัวเอง (operation: Saleng Account.view_own_status)
        Core->>Data: ดึง approval_status / account_status / reject_reason / suspend_reason
        Core-->>Saleng: แสดงรออนุมัติ / ไม่อนุมัติพร้อมเหตุผล / ใช้งานได้ / ถูกระงับพร้อมเหตุผล
    end
    Admin->>Core: ดูสถานะสาเล้งแต่ละคน (operation: Saleng Account.list, filter ไม่บังคับ approval_status/account_status)
    Core->>Data: ดึงสถานะของสาเล้งทุกคน + สถิติยกเลิกหลังยืนยัน (derived)
    Note over Core,Data: ว่าง/กำลังทำงาน = ค่า derived จาก request_match, ระงับ = account_status
    Core-->>Admin: แสดงรายการสาเล้งตามแท็บ รออนุมัติ / ใช้งานอยู่ / ระงับ / ไม่อนุมัติ
    opt ต้องการดูประวัติงานของสาเล้งคนใดคนหนึ่ง
        Admin->>Core: เลือกดูประวัติงานของสาเล้งที่เลือก (operation: Saleng Account.view_job_history)
        Core->>Data: ดึงประวัติงานของสาเล้งที่เลือก (pickup_request + request_match + receipt)
        Core-->>Admin: แสดงประวัติงาน
    end
    Note over Admin,Core: จุดตัดสินใจของมนุษย์: พบสาเล้งทำผิดกฎหรือมีปัญหาการใช้งานหรือไม่
    alt พบปัญหา
        Admin->>Core: ระงับบัญชีพร้อมเหตุผล (operation: Saleng Account.suspend)
        alt ไม่ได้ระบุเหตุผล หรือไม่ใช่บัญชีที่อนุมัติแล้ว
            Core-->>Admin: แจ้งข้อผิดพลาด (ไม่บันทึก)
        else ผ่าน
            Core->>Data: บันทึก account_status = suspended, suspend_reason, suspended_at/by
            Note over Core,Data: งานที่จับคู่ค้างอยู่ไม่ถูกยุติอัตโนมัติ
            Core-->>Admin: แสดงผลบันทึกสำเร็จ (สาเล้งไม่เห็นงานและรับงานใหม่ไม่ได้ทันที)
        end
    else ไม่พบปัญหา
        Note over Admin,Core: สาเล้งทำงานต่อได้ตามปกติ
    end
    opt บัญชีที่ถูกระงับควรกลับมาใช้งาน
        Admin->>Core: เปิดใช้งานอีกครั้ง (operation: Saleng Account.reactivate)
        Core->>Data: บันทึก account_status = active, suspend_reason = null
        Core-->>Admin: แสดงผลบันทึกสำเร็จ (สาเล้งได้สิทธิ์ใช้งานคืนทันที)
    end
```

### สรุป Business Rule / Validation ต่อ step (ปรับปรุง 2026-12-13)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| ดูเอกสารประกอบการสมัคร | ผู้เรียกต้องเป็น Admin หรือเจ้าของบัญชีเท่านั้น (รูปบัตรประชาชนเป็นข้อมูลอ่อนไหว; ระบบทดสอบใช้รูปจำลองเท่านั้น) | เห็นรูปรถ + รูปบัตรประชาชน | ปฏิเสธการเข้าถึง | spec 001 Business rules (อัปเดต 2026-11-07); spec 002 Business rule 6; api-spec `Saleng Account.view_documents` |
| ไม่อนุมัติใบสมัคร | ต้องระบุ `reject_reason` | `approval_status = rejected` สาเล้งเห็นเหตุผล ไม่เห็นงาน | แจ้งให้ระบุเหตุผล ไม่บันทึก | spec 002 Scope ก. "reject ต้องระบุเหตุผล"; api-spec `Saleng Account.reject` |
| อนุมัติใบสมัคร | Admin ตรวจข้อมูลสมัคร + เอกสารแล้ว (การตัดสินใจของมนุษย์) — อนุมัติบัญชีที่เคยไม่อนุมัติได้ | `approved` + `active` = สาเล้งที่ใช้งานได้ทันที, ล้าง `reject_reason` | — | spec 001 Business rules; api-spec `Saleng Account.approve` |
| สาเล้งดูสถานะบัญชีตัวเอง | login ด้วยเบอร์โทร + รหัสผ่าน (ไม่มี OTP) ได้ทุกสถานะ | เห็นงานเฉพาะเมื่อ `approved` + `active` | `pending` / `rejected` / `suspended` → เห็นสถานะ (+ เหตุผล) แต่ไม่เห็นงาน | spec 002 Scope ก. "ระหว่างรออนุมัติ login ได้แต่ยังไม่เห็นงาน"; api-spec `Saleng Account.login` / `.view_own_status` |
| ระงับบัญชี | ต้องระบุ `suspend_reason` และเป็นบัญชีที่อนุมัติแล้ว (`approved` → `suspended`) | `account_status = suspended` ไม่เห็นงาน รับงานใหม่ไม่ได้; งานค้างไม่ถูกยุติอัตโนมัติ (Admin ใช้ `Request Match.release` เองถ้าต้องการ) | แจ้งข้อผิดพลาด ไม่บันทึก | spec 001 Business rules "ระงับบัญชีสาเล้งได้ภายหลัง (ต้องระบุเหตุผล)"; spec 002 Business rule 6; api-spec `Saleng Account.suspend` |
| เปิดใช้งานอีกครั้ง | บัญชีต้องอยู่ในสถานะ `suspended` — ไม่มีเงื่อนไขเพิ่ม | `account_status = active` ล้าง `suspend_reason` ได้สิทธิ์คืนทันที | — | api-spec `Saleng Account.reactivate` (คำถามเปิดข้อ 2 ปิดแล้ว 2026-11-07); database-schema คำถามเปิดข้อ 4 |

## Sequence Diagram ฉบับเดิม — superseded 2026-12-13

> **superseded:** ไดอะแกรมและตารางใน section นี้ยังอ้างการยืนยันตัวตนด้วยเบอร์โทร/OTP (`otp_verification_status`) ซึ่งถูกแทนที่ตั้งแต่ 2026-11-07 และยังไม่มีเหตุผลบังคับ/การเปิดใช้งานอีกครั้ง — คงไว้เป็นประวัติการตัดสินใจเท่านั้น ใช้ไดอะแกรม "ปรับปรุง 2026-12-13" ด้านบน

### Sequence Diagram: จัดการรถซาเล้ง (ฉบับเดิม)

```mermaid
sequenceDiagram
    actor Admin
    participant Core as Core Application Layer
    participant Data as Data Store
    actor Saleng

    Admin->>Core: เข้าหน้าจัดการรถซาเล้ง
    opt มีคำขอสมัครสาเล้งใหม่รอตรวจสอบ
        Core->>Data: ดึงรายการคำขอสมัครที่รอตรวจสอบ (operation: Saleng Account.list, filter approval_status=pending)
        Core->>Data: ดึงข้อมูลลงทะเบียน + otp_verification_status ที่บันทึกไว้ตอนสมัคร
        Core-->>Admin: แสดงข้อมูลลงทะเบียนของสาเล้งใหม่
        Note over Admin,Core: จุดตัดสินใจของมนุษย์: อนุมัติหรือปฏิเสธการสมัคร
        Admin->>Core: อนุมัติ หรือ ปฏิเสธ (operation: Saleng Account.approve / .reject)
        alt ปฏิเสธ
            Core->>Data: บันทึก approval_status = rejected
            Core-->>Saleng: แจ้งผลการสมัครไม่ผ่าน
        else อนุมัติ
            Core->>Data: บันทึก approval_status = approved
            Core-->>Saleng: แจ้งว่าได้สิทธิ์เข้าดู/รับงานแล้ว
        end
    end
    Admin->>Core: ดูสถานะสาเล้งแต่ละคน (operation: Saleng Account.list)
    Core->>Data: ดึงสถานะปัจจุบันของสาเล้งทุกคน (ว่าง/กำลังทำงาน = ค่า derived จาก request_match / ระงับ = account_status)
    Core-->>Admin: แสดงตารางสถานะสาเล้ง
    opt ต้องการดูประวัติงานของสาเล้งคนใดคนหนึ่ง
        Admin->>Core: เลือกดูประวัติงานของสาเล้งที่เลือก (operation: Saleng Account.view_job_history)
        Core->>Data: ดึงประวัติงาน/ธุรกรรมของสาเล้งที่เลือก (pickup_request + receipt)
        Core-->>Admin: แสดงประวัติงาน
    end
    Note over Admin,Core: จุดตัดสินใจของมนุษย์: พบสาเล้งทำผิดกฎหรือมีปัญหาการใช้งานหรือไม่
    alt พบปัญหา
        Admin->>Core: กดระงับ (suspend) บัญชีสาเล้ง (operation: Saleng Account.suspend)
        Core->>Data: ตรวจสอบว่าบัญชีนี้เป็นสาเล้งที่มีอยู่แล้วในระบบ (approval_status=approved มาก่อน)
        Core->>Data: บันทึก account_status = suspended
        Core-->>Saleng: แจ้งว่าไม่สามารถรับงานใหม่ได้จนกว่าจะปลดระงับ (จบ)
    else ไม่พบปัญหา
        Note over Admin,Core: สาเล้งทำงานต่อได้ตามปกติ (จบ)
    end
```

### สรุป Business Rule / Validation ต่อ step (ฉบับเดิม — superseded 2026-12-13)

| Step / จุดในผัง | เงื่อนไข/Validation | ผลลัพธ์ถ้าผ่าน | ผลลัพธ์ถ้าไม่ผ่าน | อ้างอิง spec / api-spec |
|---|---|---|---|---|
| อนุมัติ/ปฏิเสธการสมัครสาเล้งใหม่ | ~~อ้างอิงผลยืนยันตัวตนด้วยเบอร์โทร/OTP (`otp_verification_status`) เท่านั้น ไม่ต้องอัปโหลดเอกสารทะเบียนรถ/บัตรประชาชน~~ *(แทนที่ 2026-11-07 — ตรวจข้อมูลสมัคร + รูปรถ/รูปบัตรประชาชน, reject ต้องมีเหตุผล)* | บัญชีเป็น `approved` เข้าดู/รับงานได้ | บัญชีเป็น `rejected` | ~~spec Business rules: "การยืนยันตัวตนสาเล้งใน MVP ใช้เบอร์โทร/OTP เท่านั้น ไม่ต้องอัปโหลดเอกสารทะเบียนรถหรือบัตรประชาชน"~~ (ข้อกำหนดเดิม ถูกแทนที่แล้ว); api-spec `Saleng Account.approve` / `.reject` |
| ระงับ (suspend) บัญชีสาเล้ง | ต้องเป็นบัญชีสาเล้งที่มีอยู่แล้วในระบบ (`approval_status = approved` มาก่อน) | บัญชีเป็น `suspended` ไม่สามารถรับงานใหม่ได้ | — | spec Business rules: "Admin สามารถระงับ (suspend) บัญชี user หรือ saleng ได้ทุกเมื่อที่พบการทำผิดกฎ...จนกว่าจะได้รับการปลดระงับ"; api-spec `Saleng Account.suspend` |

## การเปลี่ยนสถานะที่เกี่ยวข้อง

| จากสถานะ | เป็นสถานะ | จุดในผัง |
|---|---|---|
| approval_status: pending | rejected | Admin ปฏิเสธการสมัคร |
| approval_status: pending | approved | Admin อนุมัติการสมัคร |
| account_status: active | suspended | Admin กดระงับบัญชี (ปรับปรุง 2026-12-13: พร้อม `suspend_reason` บังคับ) |
| approval_status: rejected | approved | (ปรับปรุง 2026-12-13) Admin อนุมัติบัญชีที่เคยไม่อนุมัติ — ล้าง `reject_reason` |
| account_status: suspended | active | (ปรับปรุง 2026-12-13) Admin กดเปิดใช้งานอีกครั้ง (`reactivate`) — ล้าง `suspend_reason` |

## สมมติฐานและข้อจำกัด

- (ปรับปรุง 2026-12-13) การแจ้งผลให้สาเล้ง (อนุมัติ/ไม่อนุมัติ/ระงับ/เปิดใช้งาน) แสดงเป็นการที่สาเล้งเห็นสถานะ + เหตุผลผ่าน `view_own_status` เมื่อเข้าสู่ระบบ ตาม api-spec — ไม่มี operation ส่งแจ้งเตือนแยก
- (ปรับปรุง 2026-12-13) `saleng_account.otp_verification_status` ยังคงอยู่ใน database-schema แต่**ไม่ได้ใช้ใน MVP** และ `request_otp` / `verify_otp` ไม่ถูกใช้ (api-spec หมายเหตุใต้ Saleng Account) — แนวคิด OTP เป็นทางเลือกอนาคตเท่านั้น
- (ปรับปรุง 2026-12-13) [[../high-level-architecture|high-level-architecture]] journey ที่ 4 ยังเขียนว่าอ้างอิง "ผลยืนยันตัวตนเบอร์โทร/OTP" — เอกสารนี้ยึด spec/api-spec ปัจจุบันแทน (agent นี้ไม่แก้ high-level-architecture)

- Diagram นี้ขยายจาก sequence diagram journey ที่ 4 ใน [[../high-level-architecture|high-level-architecture]] โดยแยก "ดึงรายการคำขอสมัครที่รอตรวจสอบ" ออกจาก "ดึงข้อมูลลงทะเบียน" ให้ชัดเจนขึ้น และเพิ่ม validation ว่าการระงับต้องเป็นบัญชีที่มีอยู่แล้ว (อนุมานจาก business rule ที่มีอยู่ ไม่ใช่ step ใหม่)
- โปรเจกต์นี้มี [[../api-spec|api-spec]] และ [[../database-schema|database-schema]] ครบแล้วครอบคลุม journey นี้ทั้งหมด ทุก message ที่เป็นการเรียกดำเนินการจึงผูกกับ operation จริง (ระบุกำกับด้วย `(operation: ...)`)
- ทั้ง 4 ฟีเจอร์ (อนุมัติ/ดูสถานะ/ดูประวัติ/ระงับ) แสดงในไดอะแกรมเดียวเป็นลำดับต่อเนื่องเพื่อให้เห็นภาพรวมของหน้าจัดการรถซาเล้ง แต่ในทางปฏิบัติ Admin สามารถเลือกทำ action ใดก่อนหลังก็ได้ ไม่จำเป็นต้องเรียงตามลำดับที่วาดไว้เป๊ะ (สอดคล้องกับคำอธิบายของ journey doc ต้นฉบับที่ระบุว่า "ไม่ว่าจะมีคำขอสมัครใหม่หรือไม่ Admin ยังดูสถานะ...และดูประวัติงาน...")

## คำถามเปิด / จุดที่ต้องตัดสินใจเพิ่มเติม

- ~~ขั้นตอน/เงื่อนไขการปลดระงับ (unsuspend) บัญชีสาเล้ง~~ — **ปิดแล้ว (2026-11-07, บันทึกในเอกสารนี้ 2026-12-13)**: Admin "เปิดใช้งานอีกครั้ง" (`Saleng Account.reactivate`) ได้ทันทีไม่มีเงื่อนไขเพิ่ม (api-spec คำถามเปิดข้อ 2, database-schema คำถามเปิดข้อ 4) — วาดไว้ในไดอะแกรม "ปรับปรุง 2026-12-13" แล้ว ข้อความเดิม: สเปกระบุว่าบัญชีที่ถูกระงับจะกลับมารับงานได้ "จนกว่าจะได้รับการปลดระงับ" แต่ไม่ได้อธิบายรายละเอียดขั้นตอนไว้ ยังไม่มีคำตอบ (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 4 และ [[../api-spec|api-spec]] คำถามเปิดข้อ 2 — api-spec มี operation `unsuspend` ที่อนุมานไว้แล้วแต่ยังไม่มีเงื่อนไขกำกับ) — ไดอะแกรมข้างต้นจึงยังไม่มี flow การปลดระงับ
- ผลกระทบต่องานที่ค้างอยู่เมื่อสาเล้งถูกระงับขณะมีงานที่รับไว้แล้วยังไม่เสร็จสิ้น — ยังไม่มีคำตอบจากสเปก (ปรับปรุง 2026-12-13: api-spec `Saleng Account.suspend` ระบุพฤติกรรมปัจจุบันแล้วว่างานค้างไม่ถูกยุติอัตโนมัติ Admin ต้อง `Request Match.release` / "เปลี่ยนซาเล้ง" เอง แต่ยังเป็นคำถามเปิดเชิงนโยบาย) (ดู [[../high-level-architecture|high-level-architecture]] คำถามเปิดข้อ 3 และ [[../database-schema|database-schema]] คำถามเปิดข้อ 2)

## Reference

- [[../../01-prototypes/20260820-004-admin-saleng-management-journey|Admin — จัดการรถซาเล้ง (Saleng Account Management) Journey]]
- [[../../../01-requirements/01-spec/20260819-001-saleng-pickup-request|Call-Saleng: ระบบเรียกรถซาเล้งมารับซื้อขยะ Recycle ที่บ้าน]]
- [[../../../01-requirements/01-spec/20260912-002-saleng-auto-matching|spec 002 — ระบบจับคู่งานสาเล้งตามพื้นที่ (ตำบล) + Admin-assign และการจัดการสาเล้ง]]
- [[../high-level-architecture|high-level-architecture]]
- [[../api-spec|api-spec]]
- [[../database-schema|database-schema]]
- [[20260820-002-saleng-job-fulfillment-detailed-design|Saleng — Job Fulfillment Detailed Design]]
- [[20260820-003-admin-request-matching-detailed-design|Admin — Request Matching Detailed Design]]
- [[index|detailed-design]]
