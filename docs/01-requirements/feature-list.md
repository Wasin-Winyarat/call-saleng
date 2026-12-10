# Feature List

> ไฟล์นี้ auto-generate จากเอกสารใน [[01-spec/index|01-spec]] ทั้งหมด **ห้ามแก้ไขไฟล์นี้ตรงๆ** — ถ้าต้องการเปลี่ยนฟีเจอร์หรือ priority ให้แก้ที่เอกสาร spec ต้นทางแล้วรัน feature-list-writer ใหม่ อ้างอิงสถานะจาก [[backlog|backlog]]
>
> **ปรับปรุง 2026-12-10 (เปลี่ยนวิธีจับคู่เป็น Admin-assign เป็นหลัก — ตาม [[01-spec/20260819-001-saleng-pickup-request|1]] / [[01-spec/20260912-002-saleng-auto-matching|2]] / [[01-spec/20261129-003-admin-report-and-search|3]]):** หลังลูกค้าส่งคำขอ (`pending_admin_review`) Admin assign ซาเล้งได้ทันที โดยรายชื่อแสดงซาเล้งในตำบลเดียวกับลูกค้าก่อน แล้วจึงกลุ่ม "นอกตำบล"; ซาเล้ง**ไม่ต้องกดตอบรับ** — Admin กด "Confirm รายการนี้" → `confirmed`; **self-pick** (`open_for_saleng`, เมนู "งานใหม่") ปิดด้วยการตั้งค่าระบบแต่คงไว้รองรับอนาคต — ฟีเจอร์ที่ขึ้นกับ self-pick ระบุ MoSCoW เป็น "Won't have (this phase) — พักไว้ (ปิดด้วยการตั้งค่าระบบ)" (กฎข้อ 1: spec 002 ระบุ "Self-pick ในรอบนี้" ใน Out of scope); การยกเลิก/ปฏิเสธการจับคู่ทุกกรณี (Admin ยกเลิก, ซาเล้งยกเลิกหรือปฏิเสธ) คืนงานเป็น `pending_admin_review` (เดิม `open_for_saleng`)

## User

| ฟีเจอร์ | รายละเอียดย่อ | Spec ต้นทาง | MoSCoW | สถานะ |
| --- | --- | --- | --- | --- |
| สมัครสมาชิก/เข้าสู่ระบบ | สมัครบัญชีและเข้าสู่ระบบเพื่อใช้งานฟีเจอร์สร้างคำขอ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| จัดการโปรไฟล์ส่วนตัว | บันทึกชื่อ, เบอร์โทรติดต่อ และที่อยู่ไว้ใช้ซ้ำเวลาสร้างคำขอครั้งต่อไป | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Should have (inferred) | Confirmed |
| สร้างคำขอเรียกรถซาเล้งด้วยฟอร์มรายละเอียด | กรอกชื่อ/เบอร์โทรผู้ติดต่อ, วันที่, ช่วงเวลา (08:00–13:00 หรือ 13:00–18:00), ประเภทขยะ และปริมาณโดยประมาณ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ระบุที่อยู่ด้วยตำบล + หมู่ ในเขตเทศบาลนครเชียงราย | เลือกตำบลจาก 4 ตำบล (เวียง, รอบเวียง, ริมกก, สันทราย) และหมู่ตามตำบล (รอบเวียง 1–26 / ริมกก 1–6 / สันทราย 6, 13 / เวียงไม่มีช่องหมู่) พร้อมรายละเอียดที่อยู่และจุดสังเกต — ริมกก/สันทรายแสดงหมายเหตุว่าให้บริการเฉพาะส่วนในเขตเทศบาล; คำขอเก็บตำบลและหมู่ไว้ด้วย | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| เลือกใช้ที่อยู่ที่บันทึกไว้ในโปรไฟล์แทนกรอกใหม่ | ดึงที่อยู่จากโปรไฟล์ หรือกรอกที่อยู่ใหม่แล้วเลือกบันทึกเพิ่มในโปรไฟล์ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Should have (inferred) | Confirmed |
| อัปโหลดรูปถ่ายขยะสูงสุด 5 ภาพต่อคำขอ | แนบรูปประกอบคำขอให้ Admin/สาเล้งประเมินงานก่อนรับ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ดูราคากลางอ้างอิงต่อกิโลกรัมของขยะแต่ละประเภท | ราคาอ้างอิง (ไม่ผูกธุรกรรมจริง) ก่อน/ระหว่างสร้างคำขอ เพื่อประเมินมูลค่าคร่าวๆ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Should have (inferred) | Confirmed |
| ดูสถานะคำขอของตัวเอง | ความคืบหน้า 4 ขั้น: ส่งคำขอ → จับคู่ซาเล้ง → ยืนยันแล้ว → เสร็จสิ้น; กรณียกเลิกแสดงสถานะยกเลิกพร้อมเหตุผล (ขั้น "รอสาเล้งรับงาน" มีเฉพาะเมื่อเปิด self-pick) — ปรับปรุง 2026-12-10 | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| แชทกับ Admin เกี่ยวกับคำขอ | สอบถาม/แจ้งรายละเอียดเพิ่มเติมกับ Admin ต่อคำขอของตัวเอง | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Should have (inferred) | Confirmed |
| ดูใบเสร็จที่สาเล้งส่งเข้าระบบหลังงานเสร็จสิ้น | เห็นรายการ (ประเภทขยะ, น้ำหนัก, ราคา) เป็นหลักฐานการซื้อขาย | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ยกเลิกคำขอได้ก่อนงานเสร็จสิ้น | ยกเลิกกรณีมีเหตุสุดวิสัย เช่น ไม่อยู่บ้าน | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| เห็นข้อมูลติดต่อของสาเล้งที่รับงาน | เมื่อ Admin confirm แล้ว (`confirmed`) เห็นชื่อ/เบอร์โทร/ทะเบียนรถของสาเล้งเพื่อนัดเจอ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| เห็นแจ้งเตือนเมื่อสาเล้งยกเลิกงาน | เมื่อสาเล้งยกเลิก ลูกค้าเห็นว่าระบบกำลังหาซาเล้งใหม่ — คำขอกลับเป็น `pending_admin_review` รอ Admin assign ซาเล้งคนใหม่ ไม่ต้องสร้างคำขอใหม่ (ปรับปรุง 2026-12-10) | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Should have (inferred) | Confirmed |
| ระบบชำระเงินออนไลน์ / e-wallet ในแอป | Out of scope ใน MVP — ใช้เงินสดหน้างาน (วางแผนรองรับ e-wallet เป็น future phase) | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| ระบบตีราคาขยะผูกกับธุรกรรมจริง / ต่อรองราคาผ่านแอป | Out of scope ใน MVP — มีเพียงราคากลางอ้างอิง ราคาจริงตกลงหน้างาน | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| ระบบให้คะแนน/รีวิวสาเล้งหรือ user | Out of scope ใน MVP | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| การจองล่วงหน้าแบบตารางเวลา (recurring/scheduled pickup) | Out of scope ใน MVP | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| แจ้งเตือนแบบ real-time (push notification) | Out of scope ใน MVP — ใช้ refresh/polling ธรรมดา | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| ให้บริการนอกเขตเทศบาลนครเชียงราย | Out of scope ใน MVP — รวมถึงตำบลอื่นในอำเภอเมืองเชียงรายที่อยู่นอกเขตเทศบาล (เช่น แม่ยาว, นางแล) | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| ย้าย/แก้ที่อยู่เก่าในตำบลที่ถูกตัดออกให้อัตโนมัติ (migration) | Out of scope — ที่อยู่เก่าคงไว้ ลูกค้าต้องแก้ที่อยู่ให้อยู่ในพื้นที่บริการก่อนส่งคำขอใหม่ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |

## Saleng

| ฟีเจอร์ | รายละเอียดย่อ | Spec ต้นทาง | MoSCoW | สถานะ |
| --- | --- | --- | --- | --- |
| สมัครสมาชิกพร้อมเอกสารและตำบลที่รับงาน | กรอกชื่อ, เบอร์โทร, รหัสผ่าน, ทะเบียนรถ, รูปรถ, รูปบัตรประชาชน และเลือกตำบลที่รับงานได้หลายตำบลจาก 4 ตำบลในเขตเทศบาลนครเชียงราย (ระดับตำบล) แล้วรอ Admin อนุมัติ — รูปบัตรอ่านได้เฉพาะเจ้าของ + Admin | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน | ไม่ใช้ OTP ใน MVP — ระหว่างรออนุมัติ login ได้แต่ยังไม่เห็นงาน; บัญชีที่ไม่ใช่ approved ไม่เห็น/รับงานไม่ได้ | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| ดูรายการ "งานของฉัน" ที่ Admin assign ให้ | สาเล้งที่อนุมัติแล้วเห็นเฉพาะงานที่ Admin assign ให้ตน — งานที่ถูก assign ถือว่าสาเล้งรับงานแล้ว ไม่ต้องกดตอบรับ (ปรับปรุง 2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| แชทกับ Admin ต่องาน | ห้องแชทแยกจากแชท Admin–ลูกค้า ใช้ระหว่างจับคู่ (`pending_match_confirm`) ก่อน confirm และสำหรับขอยกเลิกผ่าน Admin หลังเลยกำหนด | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Should have (inferred) | Confirmed |
| ยกเลิก/ปฏิเสธงานที่ได้รับ assign ตามกำหนดเวลา | ต้องระบุเหตุผล งานกลับเป็น `pending_admin_review` ให้ Admin assign ใหม่ (ปรับปรุง 2026-12-10 — เดิม `open_for_saleng`); ก่อน confirm ยกเลิกได้อิสระ หลัง confirm ได้ถึง เริ่มรอบนัด − min(6 ชม., ครึ่งหนึ่งของเวลาตั้งแต่กดรับ) โดย "เวลาที่กดรับ" ของงาน assign คือเวลาที่ Admin assign; เลยกำหนดต้องขอผ่าน Admin | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| ดูรายละเอียดงานที่ต้องเข้าไปรับ | เห็นชื่อ, เบอร์โทร, ที่อยู่, จุดสังเกต, รูปถ่ายขยะของ user | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| เห็นข้อมูลติดต่อของ user เพื่อนัดเจอ | เบอร์โทร/ที่อยู่ของ user พอสมควรเพื่อประสานงาน | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| กดปิดงาน (mark as completed) | อัปเดตสถานะคำขอเป็น "เสร็จสิ้น" หลังรับซื้อเสร็จ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ส่งใบเสร็จเข้าระบบ | กรอกรายการ (ประเภทขยะ, น้ำหนัก, ราคา) ได้หลายรายการต่อ 1 ใบเสร็จ ให้ทั้ง user และ Admin เห็น | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ใช้งานบน smartphone เป็นหลัก | หน้าฝั่งสาเล้งออกแบบ mobile-first (Web App responsive) | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| ดูรายการคำขอที่เปิดอยู่เฉพาะตำบลที่ลงทะเบียน (เมนู "งานใหม่") | เห็นคำขอ `open_for_saleng` ที่ตำบลตรงกับที่ลงทะเบียน พร้อมประเภท/ปริมาณขยะโดยประมาณ — ใช้เฉพาะเมื่อเปิด self-pick (2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) — พักไว้ (ปิดด้วยการตั้งค่าระบบ) | Confirmed |
| กดรับงานเอง (self-pick) | first-come-first-served; งานหายจากรายการของสาเล้งคนอื่นทันที; ยังไม่ final จนกว่า Admin confirm — ใช้เฉพาะเมื่อเปิด self-pick (2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) — พักไว้ (ปิดด้วยการตั้งค่าระบบ) | Confirmed |
| ปุ่มรับงานแสดงคิวเต็มและกันกด self-pick เกินโควตา 3 งาน/รอบ · 6 งานค้าง | เช่น "คิวเต็ม 3/3" — ตัวโควตายังใช้อยู่ (แสดงให้ Admin เห็นตอน assign) แต่การบังคับฝั่งสาเล้งมีผลเฉพาะเมื่อเปิด self-pick (2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) — พักไว้ (ปิดด้วยการตั้งค่าระบบ) | Confirmed |
| ขั้นตอบรับ/ปฏิเสธงานก่อน Admin confirm สำหรับงานที่ Admin assign | ยกเลิก 2026-12-10 — งานที่ Admin assign ถือว่าสาเล้งรับแล้ว (ถ้ารับไม่ได้ให้ยกเลิก/ปฏิเสธพร้อมเหตุผลแทน) | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) | Confirmed |
| ระบบชั่งน้ำหนัก/ยืนยันปริมาณขยะจริงผ่านแอป | Out of scope ใน MVP | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| ยืนยันตัวตนสาเล้งด้วย SMS OTP | Out of scope ใน MVP — ใช้เบอร์โทร + รหัสผ่าน (การตรวจเอกสารย้ายเข้า In scope แล้ว) | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| จับคู่/กรองงานด้วย GPS | Out of scope — อาจพิจารณาในอนาคตเป็นแค่การเรียงงานตามระยะทาง | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) | Confirmed |
| จัดลำดับสาเล้งตาม `membership_tier` (สมาชิกเห็นงานก่อน) | Out of scope — future scope แยกต่างหาก | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) | Confirmed |
| ใช้รูปบัตรประชาชนจริงในระบบทดสอบ | Out of scope — ระบบทดสอบใช้รูปจำลองเท่านั้น | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) | Confirmed |

## Admin

| ฟีเจอร์ | รายละเอียดย่อ | Spec ต้นทาง | MoSCoW | สถานะ |
| --- | --- | --- | --- | --- |
| ดูรายการคำขอที่เข้ามาทั้งหมดพร้อมรายละเอียด | ชื่อ, เบอร์โทร, ที่อยู่ (ตำบล/หมู่), จุดสังเกต, รูปขยะ, วันที่/ช่วงเวลา, ประเภท/ปริมาณขยะโดยประมาณ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| แชทกับ user เกี่ยวกับคำขอ | สื่อสารกับ user ต่อคำขอแต่ละรายการ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Should have (inferred) | Confirmed |
| ตรวจว่าที่อยู่อยู่ในเขตเทศบาลนครเชียงรายจริงตอน review | Admin เป็นผู้ตรวจสุดท้าย (โดยเฉพาะริมกก/สันทรายที่อยู่ในเขตเพียงบางส่วนของหมู่) ถ้านอกเขต Reject พร้อมเหตุผล | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ตรวจคำขอแล้ว assign ซาเล้ง หรือ Reject | ตรวจคำขอที่ `pending_admin_review` แล้ว assign ซาเล้งเข้าสู่การจับคู่ หรือ Reject พร้อมเหตุผล (`cancelled`) — ปรับปรุง 2026-12-10: ไม่มีขั้น confirm เพื่อเปิดงานก่อน | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| บังคับกรอกเหตุผลก่อนยกเลิก/ปฏิเสธคำขอ | ช่อง `cancel_reason` ห้ามว่างก่อนกดยืนยัน เพื่อให้ user รู้สาเหตุ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| เปลี่ยนวันที่/ช่วงเวลานัดรับของคำขอโดยตรง | แก้ `requested_date`/`time_slot` มีผลทันทีโดยไม่ต้องรอ user ยืนยัน และไม่เปลี่ยนสถานะคำขอ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| Assign สาเล้งได้ทันทีจาก `pending_admin_review` (admin-assign — ช่องทางหลัก) | มอบหมายให้สาเล้งที่อนุมัติแล้วคนใดก็ได้ ไม่จำกัดตำบล → `pending_match_confirm` ถือว่าสาเล้งรับงานแล้ว ไม่ต้องรอตอบรับ (ปรับปรุง 2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| หน้าจอ assign แบ่งกลุ่มซาเล้งตำบลเดียวกับลูกค้าก่อน แล้ว "นอกตำบล" | กลุ่มตำบลเดียวกันแสดงก่อนและเป็นตัวเลือกเริ่มต้น กลุ่มนอกตำบลสำรองเมื่อซาเล้งในตำบลไม่ว่าง; ไม่มีซาเล้งในตำบลเลย → เตือนและแสดงเฉพาะกลุ่มนอกตำบล (ปรับปรุง 2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| หน้าจอ assign เรียงตามคิวและแสดงโควตา | ภายในแต่ละกลุ่มเรียงจำนวนงานในรอบน้อยไปมาก แล้วงานค้างน้อยไปมาก แสดงโควตา (เช่น 2/3) เตือนเมื่อเต็มแต่ override ได้ | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Should have (inferred) | Confirmed |
| กด "Confirm รายการนี้" เป็นขั้นสุดท้ายเสมอ | หลังจับคู่แล้ว Admin กด Confirm ได้ทันทีโดยไม่ต้องรอสาเล้งตอบรับ → `confirmed` (ลูกค้าเห็นข้อมูลสาเล้ง / สาเล้งเห็นที่อยู่-เบอร์ลูกค้า); กรณีเปิด self-pick ใช้กับงานที่สาเล้งกดรับเองด้วย — ปรับปรุง 2026-12-10 | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| ยกเลิกการจับคู่ (ระบุเหตุผล) | Admin ยกเลิกการจับคู่ได้โดยต้องระบุเหตุผล งานกลับเป็น `pending_admin_review` ให้ assign สาเล้งคนใหม่ (ไม่ใช่ `cancelled`) — ปรับปรุง 2026-12-10 | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have (inferred) | Confirmed |
| แชทกับสาเล้งต่องาน | ห้องแยกจากแชทลูกค้า ใช้ตกลงรายละเอียดระหว่าง `pending_match_confirm` ก่อน confirm และรับคำขอยกเลิกหลังเลยกำหนด | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Should have (inferred) | Confirmed |
| แจ้งเตือนบน dashboard งานที่ไม่มีสาเล้งในตำบล / งานค้างนาน | ช่วยให้ Admin เข้าไป assign ได้ทันเวลา | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Should have (inferred) | Confirmed |
| ตรวจเอกสารและอนุมัติ/ไม่อนุมัติการสมัครสาเล้งใหม่ (หน้าจัดการรถซาเล้ง) | ตรวจทะเบียนรถ, รูปรถ, รูปบัตรประชาชน, ตำบลที่รับงาน แล้วอนุมัติ หรือไม่อนุมัติพร้อมเหตุผล — 1 ใน 4 ฟีเจอร์ขั้นต่ำของหน้าจัดการรถซาเล้ง | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have | Confirmed |
| ดูสถานะสาเล้งแต่ละคน (หน้าจัดการรถซาเล้ง) | เช่น ว่าง / กำลังทำงาน / ระงับ — 1 ใน 4 ฟีเจอร์ขั้นต่ำของหน้าจัดการรถซาเล้ง | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have | Confirmed |
| ระงับบัญชีสาเล้ง (หน้าจัดการรถซาเล้ง) | ต้องระบุเหตุผล — 1 ใน 4 ฟีเจอร์ขั้นต่ำของหน้าจัดการรถซาเล้ง | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Must have | Confirmed |
| ดูประวัติงานของสาเล้งแต่ละคน (หน้าจัดการรถซาเล้ง) | ตรวจย้อนหลังงานที่สาเล้งเคยรับ — 1 ใน 4 ฟีเจอร์ขั้นต่ำของหน้าจัดการรถซาเล้ง | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have | Confirmed |
| ดูสถิติการยกเลิกกระชั้นชิดของสาเล้งแต่ละคน | ใช้ประกอบการพิจารณาระงับบัญชี | [[01-spec/20260912-002-saleng-auto-matching\|2]] | Should have (inferred) | Confirmed |
| อัปเดตราคากลางขยะต่อกิโลกรัมของแต่ละประเภท | ตั้ง/ปรับราคาอ้างอิงที่ user เห็น (Admin เท่านั้น) | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ระงับบัญชี user ที่ทำผิดกฎ | บัญชีที่ถูกระงับสร้างคำขอใหม่ไม่ได้จนกว่าจะปลดระงับ | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| ดูใบเสร็จที่สาเล้งส่งเข้าระบบ (ประวัติธุรกรรม) | เก็บรายการ (ประเภทขยะ, น้ำหนัก, ราคา) ของแต่ละงานฝั่ง Admin | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Must have (inferred) | Confirmed |
| เมนู "รายงาน" ในแถบเมนู Admin | เข้าถึงได้เฉพาะ Admin และอ่านอย่างเดียว ไม่แก้/ลบข้อมูล | [[01-spec/20261129-003-admin-report-and-search\|3]] | Must have (inferred) | Confirmed |
| ตัวกรองร่วมของหน้ารายงานและค้นหา | ช่วงวันที่ส่งคำขอ (วันนี้ / 7 วัน / 30 วัน), ตำบล (4 ตำบล หรือทุกตำบล), ประเภทขยะ, สถานะ — มีผลกับทุกส่วนของหน้าพร้อมกัน | [[01-spec/20261129-003-admin-report-and-search\|3]] | Must have (inferred) | Confirmed |
| ตัวกรองช่วงวันที่แบบกำหนดเอง | เลือกวันเริ่ม–วันสิ้นสุดเอง เพิ่มจาก preset | [[01-spec/20261129-003-admin-report-and-search\|3]] | Could have (inferred) | Confirmed |
| ภาพรวม: การ์ดจำนวนคำขอ 6 สถานะ + อัตราสำเร็จ | การ์ดแยกสถานะ (ชื่อภาษาไทย) และอัตราสำเร็จ = completed ÷ ทั้งหมด (ไม่มีคำขอแสดง "-") | [[01-spec/20261129-003-admin-report-and-search\|3]] | Must have (inferred) | Confirmed |
| ภาพรวม: กราฟแท่งจำนวนคำขอรายวัน | แสดงแนวโน้มรายวันในช่วงวันที่ที่เลือก | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| รายการที่ต้องจัดการด่วน | รอ Admin ตรวจเกิน 24 ชม. (ขณะ self-pick ปิด คำขอที่ยังไม่ถูก assign ค้างที่นี่) / ถึงวันนัดแล้วยังไม่ยืนยันการจับคู่ / เปิดให้ซาเล้งแล้วยังไม่มีคนรับ (พักไว้ — มีรายการเฉพาะเมื่อเปิด self-pick หรือคำขอเก่าที่ค้าง) | [[01-spec/20261129-003-admin-report-and-search\|3]] | Must have (inferred) | Confirmed |
| รายงานคำขอแยกตามมิติ | แยกตามตำบล (ย่อยตามหมู่), ประเภทขยะ (มีหมายเหตุว่านับซ้ำได้), รอบเวลานัด (เช้า/บ่าย), วันในสัปดาห์ | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| สรุปเหตุผลการยกเลิก | สรุป `cancel_reason` ของคำขอที่ถูกยกเลิก | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| รายงานตามตำบล (เลือกตำบลเดียว) | การ์ดสรุปจำนวนเรียก / เสร็จ / ยกเลิก / กำลังดำเนินการ, จำนวนลูกค้าไม่ซ้ำ, จำนวนซาเล้งที่รับงาน + ตารางจำนวนครั้งที่เรียกต่อลูกค้า | [[01-spec/20261129-003-admin-report-and-search\|3]] | Must have (inferred) | Confirmed |
| ตารางเปรียบเทียบระหว่างตำบล (ทุกตำบล) | เปรียบเทียบ 4 ตำบล เรียงจำนวนคำขอมากไปน้อย — ตำบลที่ "ซาเล้งที่ลงทะเบียน" เป็น 0 เน้นสีเตือน (หมายถึง Admin ต้อง assign ซาเล้งนอกตำบล) | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| ประสิทธิภาพ: สัดส่วนช่องทางการจับคู่ | `self_pick` เทียบกับ `admin_assign` — ขณะ self-pick ปิด การจับคู่ใหม่ทั้งหมดเป็น `admin_assign` (2026-12-10) | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| รายงานซาเล้ง | จำนวนงานที่ปิดได้, จำนวนยกเลิกหลังยืนยัน (`cancelled_after_confirm`) และตำบลที่ลงทะเบียน ต่อคน (ไม่แสดงเอกสารสมัคร) | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| ค้นหาคำขอช่องเดียว | ค้นจากรหัสคำขอ, ชื่อผู้ติดต่อ, เบอร์โทร (normalize ตัดขีด/ช่องว่าง), ที่อยู่/จุดสังเกต/หมายเหตุ, ชื่อหรือทะเบียนซาเล้ง — partial match ภายในตัวกรองร่วม | [[01-spec/20261129-003-admin-report-and-search\|3]] | Must have (inferred) | Confirmed |
| เรียงคอลัมน์ในตารางผลค้นหา | กดหัวคอลัมน์เพื่อเรียงผลค้นหา | [[01-spec/20261129-003-admin-report-and-search\|3]] | Could have (inferred) | Confirmed |
| กดแถวผลค้นหาเพื่อเปิดคำขอในหน้า Admin dashboard | ไปจัดการคำขอต่อที่หน้าจัดการคำขอเดิมได้ทันที | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| Export CSV ของผลค้นหาและตารางรายงาน | เปิดใน Excel แล้วภาษาไทยถูกต้อง (เช่น UTF-8 + BOM) ตามตัวกรอง/การเรียงที่แสดงอยู่ | [[01-spec/20261129-003-admin-report-and-search\|3]] | Should have (inferred) | Confirmed |
| พิมพ์ / บันทึกเป็น PDF | ผ่านฟังก์ชันพิมพ์ของ browser จัดหน้าให้อ่านได้ | [[01-spec/20261129-003-admin-report-and-search\|3]] | Could have (inferred) | Confirmed |
| Confirm เพื่อเปิดงานให้สาเล้งรับเอง (`open_for_saleng`) | ขั้นเปิดงานก่อนจับคู่ — ใช้เฉพาะเมื่อเปิด self-pick (2026-12-10) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) — พักไว้ (ปิดด้วยการตั้งค่าระบบ) | Confirmed |
| ประสิทธิภาพ: เวลาเฉลี่ยของขั้นตอน | ส่งคำขอ → Admin เปิดงาน และ เปิดงาน → ซาเล้งรับงาน (คิดเฉพาะคำขอที่มีเวลาครบ) — ขณะ self-pick ปิด คำขอใหม่ไม่ผ่านขั้นเปิดงาน ค่าที่แสดงมาจากคำขอเก่า/ช่วงที่เปิด self-pick เท่านั้น (2026-12-10) | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) — พักไว้ (ปิดด้วยการตั้งค่าระบบ) | Confirmed |
| ตรวจสอบธุรกรรมทางการเงิน | Out of scope ใน MVP — ไม่มีธุรกรรมผ่านระบบ (เมนูรายงานจากข้อมูลคำขอ/การจับคู่/ซาเล้งเปิด scope แล้วใน spec 003) | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| ตรวจอัตโนมัติว่าที่อยู่ริมกก/สันทรายอยู่ในส่วนเขตเทศบาลจริง | Out of scope — ระบบตรวจต่ำกว่าระดับหมู่ไม่ได้ ใช้ Admin ตรวจด้วยตนเอง | [[01-spec/20260819-001-saleng-pickup-request\|1]] | Won't have (this phase) | Confirmed |
| Auto-assign แบบบังคับ | Out of scope — ระบบไม่เลือกสาเล้งให้เอง (แค่เรียงรายชื่อและเลือกค่าเริ่มต้นให้) ทุกงานต้องผ่านการเลือกของ Admin และ Admin confirm (ปรับปรุง 2026-12-10 — ตัดเงื่อนไขสาเล้งต้องตอบรับออก) | [[01-spec/20260819-001-saleng-pickup-request\|1]], [[01-spec/20260912-002-saleng-auto-matching\|2]] | Won't have (this phase) | Confirmed |
| รายงานน้ำหนักขยะ / รายได้ / ค่าธรรมเนียม | Out of scope — ยังไม่มีใบเสร็จและราคากลางในระบบ | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) | Confirmed |
| รายงานลูกค้าใหม่ต่อช่วงเวลา | Out of scope ของ spec 003 | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) | Confirmed |
| ส่งรายงานอัตโนมัติ / ตั้งเวลาส่งรายงาน | Out of scope ของ spec 003 | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) | Confirmed |
| ค้นหาข้ามช่วงวันที่แบบไม่จำกัด | Out of scope — ค้นภายในช่วงวันที่ที่เลือกเท่านั้น | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) | Confirmed |
| แก้ไขข้อมูลจากหน้ารายงาน | Out of scope — หน้ารายงานอ่านอย่างเดียว | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) | Confirmed |
| ให้ user หรือซาเล้งเข้าถึงรายงาน | Out of scope — เฉพาะ Admin | [[01-spec/20261129-003-admin-report-and-search\|3]] | Won't have (this phase) | Confirmed |

## ⚠️ Priority ที่ inferred ไว้ ต้องให้ owner ทบทวน

Spec ต้นทางไม่มีคำระบุ priority ตรงๆ (เช่น "ต้องมี", "จำเป็น", "อย่างน้อย") สำหรับฟีเจอร์ต่อไปนี้ — agent ใช้กฎข้อ 3–5 ตัดสินใจแทน (ฟีเจอร์ที่ spec ใช้คำว่า "ต้อง" ในเชิงกติกา/validation เช่น บังคับกรอกเหตุผล ยังถือว่า inferred เพราะไม่ใช่คำระบุ priority โดยตรง) จึงควรให้ owner ทวนสอบอีกครั้ง:

**Must have (inferred) — กฎข้อ 3: ฟีเจอร์แกนหลักที่ persona ต้องพึ่งพาตาม user story**

- สมัครสมาชิก/เข้าสู่ระบบ (User) — ทุก user story ต้องผ่านขั้นนี้ก่อน
- สร้างคำขอเรียกรถซาเล้งด้วยฟอร์มรายละเอียด (User) — แกนของ story #1, #12 (spec 001)
- ระบุที่อยู่ด้วยตำบล + หมู่ ในเขตเทศบาลนครเชียงราย (User) — สาเล้งต้องเดินทางไปถึงได้ และตำบลใช้จัดกลุ่มซาเล้งตอน Admin assign (business rule พื้นที่ให้บริการ, story #1)
- อัปโหลดรูปถ่ายขยะสูงสุด 5 ภาพ (User) — story #12 และ Admin/สาเล้งใช้ประเมินงาน (story #15, #19)
- ดูสถานะคำขอของตัวเอง (User) — story #2 (spec 001), #10 (spec 002)
- ดูใบเสร็จหลังงานเสร็จสิ้น (User) — business rule กำหนดว่าใบเสร็จต้องปรากฏฝั่ง user (story #20)
- ยกเลิกคำขอได้ก่อนงานเสร็จสิ้น (User) — story #6
- เห็นข้อมูลติดต่อของสาเล้งที่รับงาน (User) — จำเป็นต่อการนัดเจอให้งานสำเร็จ
- สมัครสมาชิกพร้อมเอกสารและตำบลที่รับงาน (Saleng) — story #1 (spec 002) และ business rule ว่าต้องได้รับอนุมัติก่อนรับงาน
- เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (Saleng) — เงื่อนไขก่อนเห็น/รับงานทุกกรณี
- ดูรายการ "งานของฉัน" ที่ Admin assign ให้ (Saleng) — story #3 ฉบับปรับปรุง 2026-12-10 (spec 001, 002) เป็นช่องทางเดียวที่สาเล้งเห็นงานขณะ self-pick ปิด
- ยกเลิก/ปฏิเสธงานที่ได้รับ assign ตามกำหนดเวลา (Saleng) — story #6 (spec 001), #9 (spec 002) และเป็นทางเดียวที่สาเล้งปฏิเสธงานได้หลังตัดขั้นตอบรับ
- ดูรายละเอียดงานที่ต้องเข้าไปรับ (Saleng) — story #19
- เห็นข้อมูลติดต่อของ user (Saleng) — จำเป็นต่อการนัดเจอ
- กดปิดงาน (Saleng) — story #5
- ส่งใบเสร็จเข้าระบบ (Saleng) — story #20
- ใช้งานบน smartphone เป็นหลัก (Saleng) — สาเล้งใช้งานระหว่างเดินทาง (spec 002 ข้อ ฉ.); ถ้ามองว่าเป็นคุณสมบัติ UX ก็อาจเป็น Should
- ดูรายการคำขอทั้งหมดพร้อมรายละเอียด (Admin) — story #15
- ตรวจว่าที่อยู่อยู่ในเขตเทศบาลจริงตอน review (Admin) — business rule พื้นที่ให้บริการพึ่งพา Admin เป็นผู้ตรวจสุดท้ายเพราะระบบตรวจต่ำกว่าระดับหมู่ไม่ได้
- ตรวจคำขอแล้ว assign ซาเล้ง หรือ Reject (Admin) — story #16 ฉบับปรับปรุง 2026-12-10
- บังคับกรอกเหตุผลก่อนยกเลิก/ปฏิเสธ (Admin) — story #21 (business rule ใช้คำว่า "ต้อง...ห้ามปล่อยว่าง" แต่ไม่ใช่คำระบุ priority)
- เปลี่ยนวันที่/ช่วงเวลานัดรับโดยตรง (Admin) — story #22 และ spec ระบุว่าอยู่ใน scope ที่ต้องพัฒนาจริงในโมดูลปัจจุบัน; ถ้ามองว่า user สร้างคำขอใหม่แทนได้ก็อาจลดเป็น Should
- Assign สาเล้งได้ทันทีจาก `pending_admin_review` (Admin) — story #8 (spec 001), #5 (spec 002) ฉบับปรับปรุง 2026-12-10 เป็นช่องทางจับคู่เดียวที่ใช้งานขณะ self-pick ปิด
- หน้าจอ assign แบ่งกลุ่มตำบลเดียวกันก่อน แล้ว "นอกตำบล" (Admin) — เป็นเนื้อหาหลักของคำขอ user 2026-12-10 ("แสดงรถซาเล้งที่อยู่ตำบลเดียวกับ user เป็นตัวเลือกลำดับแรก") จึงยกจาก Should เดิมเป็น Must; ส่วนการเรียงตามคิว/โควตายังเป็น Should
- กด "Confirm รายการนี้" เป็นขั้นสุดท้าย (Admin) — story #17 (spec 001), #7 (spec 002) และ business rule (user ใน spec 002: "ควรจะมีดีกว่า")
- ยกเลิกการจับคู่ (ระบุเหตุผล) (Admin) — business rule ข้อ 2/5 (spec 002) เมื่อไม่มีขั้นสาเล้งตอบรับแล้ว เป็นทางเดียวที่ Admin แก้การจับคู่ที่ผิดหรือสาเล้งไม่ว่างก่อน confirm; ถ้ามองว่าสาเล้งยกเลิกเองแทนได้ก็อาจลดเป็น Should
- อัปเดตราคากลางขยะ (Admin) — story #11
- ระงับบัญชี user (Admin) — story #9
- ดูใบเสร็จฝั่ง Admin (Admin) — business rule กำหนดว่าใบเสร็จต้องปรากฏฝั่ง Admin (story #20)
- เมนู "รายงาน" (Admin) — ทางเข้าของทุกฟีเจอร์ใน spec 003 (คำขอหลักของ user)
- ตัวกรองร่วม (preset วันที่/ตำบล/ประเภท/สถานะ) (Admin) — ทุกส่วนของรายงานพึ่งพา (business rule ข้อ 4 ของ spec 003)
- ภาพรวม: การ์ด 6 สถานะ + อัตราสำเร็จ (Admin) — story #1 (spec 003)
- รายการที่ต้องจัดการด่วน (Admin) — story #2 (spec 003) กันคำขอตกหล่น
- รายงานตามตำบล (เลือกตำบลเดียว) (Admin) — story #3 (spec 003) ตรงกับตัวอย่างที่ user ถามเอง "เลือกตำบล แล้วค้นหารายการ หรือจำนวนครั้งที่เรียก"
- ค้นหาคำขอช่องเดียว (Admin) — story #5 (spec 003) ตรงกับคำถามของ user "มี function search ไหม"

**Should have (inferred) — กฎข้อ 4: ฟีเจอร์เสริมประสบการณ์ flow หลักไม่พังถ้าไม่มี**

- จัดการโปรไฟล์ส่วนตัว / เลือกใช้ที่อยู่ที่บันทึกไว้ (User) — story #13 ช่วยความเร็ว แต่กรอกใหม่ทุกครั้งได้
- ดูราคากลางอ้างอิง (User) — ข้อมูลประกอบการตัดสินใจ ไม่ผูกธุรกรรม สร้างคำขอได้แม้ไม่เห็น
- แชทกับ Admin (User) / แชทกับ user (Admin) — ช่องทางสื่อสารเสริม flow หลัก
- เห็นแจ้งเตือนเมื่อสาเล้งยกเลิกงาน (User) — story #10 (spec 002) ลูกค้ายังเห็นสถานะคำขอได้จากหน้าสถานะปกติ
- แชท Admin–สาเล้งต่องาน (Saleng/Admin) — story #7 (spec 002) ช่วยตกลงรายละเอียด/ขอยกเลิกหลังเลยกำหนด แต่ flow จับคู่ทำงานได้โดยไม่มี
- หน้าจอ assign เรียงตามคิวและแสดงโควตา (Admin) — story #5 (spec 002) ช่วยเลือกสาเล้งและกันเวลานัดชน แต่ assign ได้แม้ไม่เรียง (Admin override โควตาได้อยู่แล้ว)
- แจ้งเตือนบน dashboard งานที่ไม่มีสาเล้ง/ค้างนาน (Admin) — story #8 (spec 002) ช่วยให้ทันเวลา (เกณฑ์ "ค้างนาน" ยังไม่กำหนดตัวเลขใน spec)
- สถิติการยกเลิกกระชั้นชิด (Admin) — story #11 (spec 002) ประกอบการตัดสินใจ ไม่กระทบ flow งาน
- กราฟแท่งรายวัน (Admin) — ตรงกับตัวอย่างกฎข้อ 4 (กราฟ) การ์ดสรุปให้ข้อมูลหลักอยู่แล้ว
- รายงานคำขอแยกตามมิติ / สรุปเหตุผลการยกเลิก (Admin) — ข้อมูลวิเคราะห์เพิ่มเติม ไม่มี user story ระบุตรงๆ
- ตารางเปรียบเทียบระหว่างตำบล (Admin) — story #4 (spec 003) เป็นการเปรียบเทียบ ใช้วางแผน ไม่ใช่งานประจำ
- สัดส่วนช่องทางการจับคู่ (Admin) — story #7 (spec 003) ประเมินประสิทธิภาพ (เวลาเฉลี่ยของขั้นตอนย้ายเป็น "พักไว้" ตั้งแต่ 2026-12-10 จึงไม่ใช่ inferred แล้ว)
- รายงานซาเล้ง (Admin) — story #6 (spec 003) ประกอบการพิจารณา ระงับ/มอบหมายยังทำได้จากหน้าจัดการซาเล้ง
- กดแถวผลค้นหาเพื่อเปิดคำขอ (Admin) — story #5 (spec 003) ลดขั้นตอน แต่ Admin ไปหาคำขอที่ dashboard เองได้
- Export CSV (Admin) — story #8 (spec 003) ใช้นำรายงานไปต่อ ไม่ใช่ flow หลักของการดูรายงาน

**Could have (inferred) — กฎข้อ 5: ทางเลือกเสริมเล็กๆ ต่อยอดจากสิ่งที่มีอยู่แล้ว**

- ตัวกรองช่วงวันที่แบบกำหนดเอง (Admin) — เพิ่มจาก preset วันนี้/7/30 วัน (ตรงกับตัวอย่างในกฎข้อ 5)
- เรียงคอลัมน์ในตารางผลค้นหา (Admin) — เสริมจากตารางผลค้นหาที่มีอยู่แล้ว
- พิมพ์ / บันทึกเป็น PDF (Admin) — ทางเลือกเพิ่มจาก Export CSV โดยใช้ฟังก์ชันพิมพ์ของ browser

**หมายเหตุ 2026-12-10 — ฟีเจอร์ "พักไว้ (ปิดด้วยการตั้งค่าระบบ)"** ไม่ใช่ inferred (กฎข้อ 1 จาก Out of scope "Self-pick ในรอบนี้" ของ spec 002) แต่ owner ควรทราบว่าเงื่อนไขและผู้มีสิทธิ์เปิด self-pick กลับมาใช้ยังไม่ได้กำหนดใน spec 002 (ประเด็นติดตาม) — ถ้าเปิดใช้อีกครั้ง ฟีเจอร์เหล่านี้ต้องกำหนด MoSCoW ใหม่: ดูรายการคำขอที่เปิดอยู่ (เมนู "งานใหม่"), กดรับงานเอง (self-pick), ปุ่มคิวเต็มฝั่งสาเล้ง, Confirm เพื่อเปิดงาน (`open_for_saleng`), เวลาเฉลี่ยของขั้นตอนในรายงาน
