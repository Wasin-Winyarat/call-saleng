# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository นี้คืออะไร

**call-saleng** ("กรีนซาเล้ง / Green Saleng") เป็นโปรเจกต์นักศึกษาที่มีสองส่วนอยู่ในที่เดียวกัน:

1. **`docs/`** — Obsidian vault เก็บเอกสารตาม workflow pipeline (requirements → design → testing → retrospectives)
2. **`webapp/`** — โค้ดจริงของเว็บแอป (plain HTML/CSS/JS + Firebase) ที่ implement ตาม spec ใน `docs/`

ไม่มี build system, package manager, bundler, linter หรือ automated test suite ในโปรเจกต์นี้ — `webapp/` เป็น static HTML/JS ล้วนๆ ที่เปิดตรงได้แบบ `file://` (ดู [webapp/serve.ps1](webapp/serve.ps1) ถ้าต้องการรันผ่าน `http://` แทน)

เนื้อหาเอกสารและ comment ในโค้ดเขียนเป็นภาษาไทยเป็นหลัก

`SCOPE.md` สรุปขอบเขตของ module ที่กำลังพัฒนาส่งในรอบปัจจุบัน (User สร้างคำขอเรียกรถซาเล้ง + Admin accept/cancel/change-time) และเทียบโครงสร้างข้อมูลกับโปรเจกต์ตัวอย่าง LeaveEasy — อ่านก่อนเพื่อรู้ว่าอะไรอยู่ใน/นอกขอบเขตตอนนี้

## รันและทดสอบ webapp

ไม่มีคำสั่ง build/lint/test เพราะไม่มี dependency ใดๆ (ไม่มี `package.json`) เปิดแอปได้สองแบบ:

```powershell
# แบบที่ 1: เปิดไฟล์ตรงๆ (ไม่ต้องมี server)
# double-click webapp/index.html หรือเปิดผ่าน file:// ใน browser

# แบบที่ 2: รันผ่าน local static server (ใช้ทดสอบ path แบบเดียวกับตอน deploy จริง)
powershell -File webapp/serve.ps1
# แล้วเปิด http://localhost:8080/
```

มี automated tester ใน [e2e/](e2e/README.md) (Playwright + Firebase Emulator — ไม่แตะ production): `cd e2e; npm test` ต้องมี Java JDK เพราะ emulator ต้องใช้ — `webapp/firebase-config.js` ต่อ emulator เองเฉพาะตอนเปิดผ่าน `127.0.0.1:5050` เพิ่ม feature แล้วให้เพิ่มเทสต์ใน `e2e/tests/` ด้วย

ทดสอบ feature ใหม่ด้วยมือผ่าน browser จริงเสมอ (ดูโฟลเดอร์ [webapp/seed/](webapp/seed/) สำหรับ seed ข้อมูลตัวอย่างลง Firestore ถ้าต้องการข้อมูลทดสอบ)

## Architecture ของ webapp/

แต่ละหน้าเป็นโฟลเดอร์แยก มี `index.html` + `app.js` (+ `styles.css` ของตัวเอง บางหน้า) ไม่มี router หรือ SPA framework — เชื่อมหน้าด้วย `<a href>` ธรรมดา:

```
webapp/
  index.html            landing page (ปุ่ม login/register + admin corner สำหรับทดสอบ)
  firebase-config.js     Firebase compat SDK init (ใช้ร่วมทุกหน้า)
  auth-helpers.js         normalizePhone / phoneToEmail / adminIdToEmail
  area-helpers.js         พื้นที่ให้บริการ (เขตเทศบาลนครเชียงราย 4 ตำบล + หมู่ที่เลือกได้ต่อตำบล) / formatArea() — แหล่งเดียวของรายชื่อตำบล อย่า hardcode ซ้ำ
  waste-helpers.js        ประเภทขยะ/ราคากลาง (loadWasteTypes, DEFAULT_WASTE_TYPES fallback), ค่าเรียกเก็บขยะแบบขั้นตามน้ำหนัก (FEE_TIERS ที่ Admin ตั้งได้ — loadFeeSettings(), receiptTotals) และ receiptHtml() — คู่กับ receipt.css — ตัวเลือก "อื่นๆ" (OTHER_WASTE_TYPE) ไม่อยู่ใน collection: คำขอเก็บ "อื่นๆ" ใน waste_types + ข้อความใน other_waste_description แสดงผลผ่าน wasteTypesText(data) ทุกหน้า อย่า join waste_types เอง
  image-helpers.js        compressImage() ย่อรูปเป็น JPEG base64 ≤ 700k ตัวอักษร (รูปขยะ + banner) + SAFE_IMAGE_DATA
  request-helpers.js      STATUS_LABEL / progressStepsHtml / detailUrl / chatUrl / deleteRequestWithPhotos (+ request-progress.css)
  request-code.js         รหัสคำขอ request_code รูปแบบ [ตัวย่อชื่อ 2 ตัว][ddmmyy เวลาไทย][ลำดับของวันทั้งระบบ] เช่น SJ09122601 — createPickupRequest() ออกรหัสใน transaction เดียวกับตัวนับ request_counters; requestCode(id, data) ใช้แสดงทุกฝั่ง (คำขอเก่าไม่มี field → #XXXXXX จาก doc id) — ต้องสร้างคำขอผ่าน createPickupRequest เท่านั้น ไม่งั้น rules ปฏิเสธ
  banner-helpers.js       isBannerLive / SAFE_BANNER_LINK ของ ad_banners (ใช้ทั้งหน้าหลัก user และ admin/banners/)
  bottom-nav.js/.css      แถบเมนูด้านล่างของหน้าฝั่ง user (mobile-first) — แต่ละหน้าใส่ <body data-nav="..."> + badge เมนู "ติดตาม"
  notify-helpers.js       badge แจ้งเตือนฝั่ง user (ข้อความใหม่จาก Admin / สถานะเปลี่ยน) — เก็บสถานะ "เห็นแล้ว" ใน localStorage + แถบ home ของหน้าจอมือถือจำลอง (sessionStorage `greensaleng_phone_demo` = user|saleng) — หน้าใหม่ฝั่ง user/ซาเล้งต้องโหลดไฟล์นี้ถึงจะมีแถบ
  phone/                  หน้าจอมือถือจำลองทรง iPhone สำหรับวิดีโอ demo ใช้ร่วม 2 ฝั่ง: `?app=user` (badge สูตรเดียวกับเมนู "ติดตาม" ใน bottom-nav.js) / `?app=saleng` (badge = salengBadgeCount()) + แจ้งเตือนเด้ง; แตะไอคอนเปิดแอปแล้วหน้าของ role นั้นมีแถบ home กลับ — saleng/phone/ เหลือแค่ redirect ลิงก์เดิม
  shared-styles.css       CSS variable/tokens ที่ใช้ร่วมกัน
  login/, register/       user auth flow
  dashboard/              user home หลัง login
  pickup-request/         ฟอร์มสร้างคำขอเรียกรถซาเล้ง (เขียนลง Firestore collection pickup_requests)
  tracking/, prices/, profile/   หน้า user เพิ่มเติม
  request-detail/         รายละเอียดคำขอ 1 รายการ (?id=) + แก้ไข/ลบ
  chat/                   แชทกับ Admin แยกต่อคำขอ (?id=) เต็มจอ
  saleng/                 ฝั่งซาเล้ง (mobile-first): register/, login/, jobs/ (งานใหม่ + งานของฉัน), history/ (ประวัติการรับงาน — งานที่จบแล้ว อ่านอย่างเดียว ไม่แสดงเบอร์ลูกค้า; เมนู `.s-nav` สลับกับ jobs/), chat/ (แชทกับ Admin ต่องาน)
  saleng-helpers.js       กติกาซาเล้ง: โควตา 3 งาน/รอบ + 6 งานค้าง, ปฏิเสธ/ยกเลิกเองได้ถึง 12 ชม.ก่อนรอบนัด (cancelDeadline), salengBadgeCount, SITE_ISSUE_REASONS, salengPhoneToEmail (synthetic email แยก domain จากลูกค้า)
  admin/                  admin login + admin/dashboard/ (accept/cancel/change-time, chat) + admin/salengs/ (อนุมัติ/ระงับซาเล้ง) + admin/dashboard/matching.js (มอบหมาย/ยืนยัน/ยกเลิกการจับคู่) + admin/prices/ (ประเภทขยะ + ราคากลาง) + admin/banners/ (จัดการ banner หน้าหลัก user) + admin/reports/ (รายงาน/ค้นหา อ่านอย่างเดียว — `?open=<id>` ใน admin/dashboard เปิดการ์ดคำขอนั้น) — แถบหัวร่วม admin/admin-shell.js/.css
  manual/                 คู่มือ PDF ของแต่ละ role (สร้างจาก docs/06-user-manual/ ด้วย `cd e2e; npm run manual:pdf` — อย่าแก้ PDF ตรงๆ)
  seed/                   สคริปต์ seed ข้อมูลตัวอย่างลง Firestore สำหรับ dev/demo
```

**สำคัญ — ทำไมใช้ Firebase compat SDK (ไม่ใช่ ES module):** เพื่อให้เปิดไฟล์ `.html` ผ่าน `file://` ได้ตรงๆ โดยไม่โดน CORS บล็อกและไม่ต้องรัน server ทุกหน้าต้อง include compat script (`app`/`auth`/`firestore` อย่างน้อย, `storage` เฉพาะหน้าที่อัปโหลดไฟล์) ก่อน `firebase-config.js` เสมอ — ดูลำดับ `<script>` ตัวอย่างใน `index.html` ของแต่ละหน้า อย่าเปลี่ยนกลับไปใช้ ES module/import โดยไม่ตั้งใจ

**Auth pattern:** Firebase Auth ไม่รองรับ login ด้วยเบอร์โทร/รหัสผ่านตรงๆ (phone provider ผูกกับ SMS OTP เท่านั้น) จึงแปลงเบอร์โทร (user) หรือ login identifier (admin) เป็น "synthetic email" ภายใน (`auth-helpers.js`) แล้วใช้ Email/Password provider แทน — ผู้ใช้ไม่เห็น email นี้ Firestore เก็บเฉพาะ field จริงตามสคีมา ไม่เก็บ synthetic email เป็นข้อมูลผู้ใช้

**Firestore เป็น source of truth ของฟิลด์/collection:** ก่อนแก้หรือเพิ่ม field/collection ใน `webapp/` ให้เทียบกับ [docs/02-design/02-technical/database-schema.md](docs/02-design/02-technical/database-schema.md) ก่อน (ทั้งสองฝั่งอาจไม่ตรงกันชั่วคราวระหว่างพัฒนา — ดูหมายเหตุใน `SCOPE.md`)

### Collection (ชื่อโฟลเดอร์) ทั้งหมดใน Firestore

ชื่อ collection จริงในโค้ด (`.collection("...")`) เป็น**พหูพจน์** ต่างจากชื่อตารางเอกพจน์ใน `database-schema.md` — ใช้ชื่อจากลิสต์นี้เวลาเขียนโค้ด อย่าใช้ชื่อเอกพจน์จากเอกสาร:

| Collection ที่ implement แล้ว (ใช้จริงใน `webapp/`) | ตารางเทียบเท่าใน database-schema.md |
|---|---|
| `user_accounts` | `user_account` (มี `points` แต้มสะสม: สมัครใหม่ = 0, rules ห้ามเจ้าของแก้เอง; บัญชีเก่าที่ไม่มี field นี้ หน้าเว็บแสดง 120 ตาม mockup เดิม — `LEGACY_POINTS` ใน dashboard/ และ profile/) |
| `user_addresses` | `user_address` |
| `admin_accounts` | `admin_account` |
| `pickup_requests` | `pickup_request` |
| `chat_messages` | `chat_message` |
| `saleng_accounts` | `saleng_account` (doc id = uid; `approval_status` pending/approved/rejected, `account_status` active/suspended, `service_sub_districts` เป็น array ตำบลที่รับงาน, `vehicle_plate`) |
| `saleng_documents` | (ไม่มีใน schema — รูปรถ/รูปบัตรประชาชนตอนสมัคร base64 1 รูป = 1 doc, อ่านได้เฉพาะเจ้าของ+admin) |
| `active_salengs` | (ไม่มีใน schema — marker ที่ admin เขียนตอนอนุมัติ/ลบตอนระงับ ให้ rules เช็กสิทธิ์ซาเล้งด้วย `exists()`) |
| `request_matches` | `request_match` (ประวัติการจับคู่แต่ละรอบ; `match_status` เพิ่ม `pending_saleng_accept` สำหรับงานที่ admin มอบหมาย; ใช้นับสถิติยกเลิกหลังยืนยัน `cancelled_after_confirm` — true เฉพาะซาเล้งยกเลิกงานที่ยืนยันแล้วเอง; Admin "ยกเลิกการจับคู่" และ "เปลี่ยนซาเล้ง" (`reassigned`) ไม่นับ) |
| `saleng_chat_messages` | (ไม่มีใน schema — แชท Admin↔ซาเล้งต่อคำขอ แยกจาก `chat_messages` ของลูกค้า) |
| `ad_banners` | `ad_banner` (เก็บรูปเป็น base64 ใน `image_data` แทน `image_reference`; `status` ใช้แค่ `active`/`draft` — `expired` คำนวณจาก `end_date` ตอนแสดงผล; `start_date`/`end_date` เป็น string `YYYY-MM-DD`; มี `link_url`, `display_order` เพิ่ม) |
| `waste_types` | `waste_type` + `waste_reference_price` (รวมเป็น doc เดียว 1:1: `name`, `is_active`, `price_per_kg` หรือ `price_text` (ราคาเป็นข้อความสำหรับของที่ไม่ได้ซื้อเป็นกิโล — มีข้อความแสดงข้อความแทน บาท/กก.), `display_order`, `updated_by` — คำขอ/ใบเสร็จอ้างอิงประเภทด้วย**ชื่อ** จึงแก้ชื่อไม่ได้ ปิดใช้งานแทนการลบ; อ่านได้ทุกคนแม้ไม่ login, เขียนได้เฉพาะ admin; collection ว่าง = หน้าเว็บใช้ `DEFAULT_WASTE_TYPES`) |
| `app_settings` | (ไม่มีใน schema — ตอนนี้มี doc เดียว `fee_tiers` = ค่าเรียกเก็บขยะ 3 ขั้น {low_kg, high_kg, fee_low, fee_mid, fee_high, updated_at, updated_by}; อ่านได้ทุกคน เขียนได้เฉพาะ admin (rules ตรวจตัวเลข ≥ 0 และ high_kg > low_kg > 0); ไม่มี doc = ค่าเริ่มต้น `DEFAULT_FEE_SETTINGS` — หน้าที่แสดง/คำนวณค่าเรียกเก็บต้องเรียก `loadFeeSettings()` ก่อน) |
| `receipts` | `receipt` + `receipt_item` (doc id = request id; **ตั้งแต่ 2026-12-12 ใบเสร็จ = รูปถ่าย** JPEG base64 ใน `receipt_image` + `saleng_name`/`submitted_at`, `user_id`/`saleng_id` ไว้เช็กสิทธิ์ — ไม่กรอกรายการ/น้ำหนัก/ราคาแล้ว; ใบเสร็จเก่ามี `items` [{waste_type, weight_kg, line_amount}] + `total_weight_kg`/`platform_fee_amount`/`user_received_amount` ซึ่ง `receiptHtml()` ยังแสดงเป็นตาราง; ซาเล้งสร้างพร้อมปิดงานใน batch เดียว — rules ใช้ `getAfter`/`existsAfter` บังคับทั้งสองฝั่ง แก้/ลบไม่ได้; `validReceipt()` รับเฉพาะแบบรูป) |
| `request_counters` | (ไม่มีใน schema — ตัวนับลำดับคำขอต่อวัน doc id = `ddmmyy` เวลาไทย, field `count` + `last_request_id`; เพิ่มทีละ 1 ใน transaction เดียวกับการสร้างคำขอ — rules บังคับว่าคำขอมี `request_code`/`request_date_key`/`request_seq` ตรงกับตัวนับ และเจ้าของแก้ 3 field นี้ภายหลังไม่ได้) |
| `request_photos` | `request_photo` (เก็บรูปเป็น base64 JPEG data URL ใน field `image_data` แทน `file_reference` — ไม่ใช้ Firebase Storage, 1 รูป = 1 doc, บีบอัดฝั่ง client ให้ data URL ≤ 700,000 ตัวอักษรเพราะ doc จำกัด 1 MiB; มี `user_id` ซ้ำไว้เพื่อเช็กสิทธิ์ใน rules; ซาเล้งที่ได้รับมอบหมาย (`assigned_saleng_id`) อ่านรูปของงานนั้นได้ — แสดงในการ์ดงาน) |

Collection อื่นที่มีอยู่ใน `database-schema.md` แต่**ยังไม่ implement**เป็นโค้ดจริง (ยังไม่อยู่ในขอบเขตที่ทำ — การเก็บเงินค่าธรรมเนียมจากสาเล้ง/สมาชิก; ประเภทขยะ ราคากลาง ใบเสร็จ ฝั่งสาเล้งและ matching ทำแล้ว ดูตารางด้านบน): `pickup_request_waste_item`, `saleng_fee_ledger_entry`, `saleng_wallet_balance`, `membership_tier` — อย่าสมมติว่ามี collection เหล่านี้อยู่ใน Firestore จริงแล้ว ต้องสร้างตอน implement เท่านั้น

### สถานะ (status) ของ `pickup_requests`

ใช้ครบทั้ง 6 ค่าตาม `database-schema.md` แล้ว (กติกาเต็มอยู่ใน [docs/01-requirements/01-spec/20260912-002-saleng-auto-matching.md](docs/01-requirements/01-spec/20260912-002-saleng-auto-matching.md)):

- `pending_admin_review` — สถานะเริ่มต้นตอน user ส่งคำขอ ([webapp/pickup-request/app.js](webapp/pickup-request/app.js)) — admin มอบหมายซาเล้งได้จากสถานะนี้เลย ([webapp/admin/dashboard/matching.js](webapp/admin/dashboard/matching.js) เรียงซาเล้งตำบลเดียวกับลูกค้าก่อน แล้วนอกตำบล) และเป็นสถานะที่งานกลับมาเมื่อยกเลิกการจับคู่ (`releasedStatus()`) — ถ้าซาเล้งตีกลับเอง (ปฏิเสธ/ยกเลิก) จะเขียน `saleng_return_kind`/`saleng_return_reason`/`saleng_return_by`/`saleng_return_at` ไว้บนคำขอ (rules: `salengReturnKeys()`) ให้ Admin เห็น badge "🔙 ซาเล้งตีกลับ" + กล่องเหตุผล; ล้าง (`CLEARED_RETURN` ใน matching.js) ตอน Admin มอบหมายใหม่/ยกเลิกการจับคู่
- `open_for_saleng` — ใช้เฉพาะเมื่อเปิด self-pick (`SALENG_SELF_PICK_ENABLED` ใน [webapp/saleng-helpers.js](webapp/saleng-helpers.js) — **ปิดอยู่** แต่เก็บโค้ดไว้ทั้ง admin/ซาเล้ง/rules; e2e เปิดด้วย `enableSelfPick(page)`): admin กด "เปิดให้ซาเล้งรับเอง" (เขียน `opened_at`) หรือยกเลิกการจับคู่ (ล้าง field `assigned_saleng_*` เป็น `null`)
- `pending_match_confirm` — ใช้เฉพาะงานที่ซาเล้งกดรับเอง (`self_pick`, เมื่อเปิด self-pick) และงานเก่าก่อน 2026-12-11 — admin กด "✅ Confirm รายการนี้" ได้เลย (งานเก่าที่ `saleng_accepted: false` ก็กดได้ ระบบตั้ง `saleng_accepted: true` ให้)
- `confirmed` — ซาเล้งทำต่อบนสถานะนี้ (ไม่เพิ่ม status ใหม่ — field ใน `salengProgressKeys()` ของ rules): กด "รับทราบ" (`saleng_acknowledged_at`; ก่อนกดเรียกว่า "ปฏิเสธงาน" หลังกดเรียกว่า "ยกเลิกงาน" — ทำเองได้ถึง 12 ชม.ก่อนรอบนัด เลยแล้วขอผ่านแชท Admin) → "กำลังไปรับ" (`on_the_way_at` ไม่บังคับ — ลูกค้าเห็นขั้น "กำลังไปรับ" ผ่าน `progressKey(data)` ใน notify-helpers.js ซึ่งคืน `"on_the_way"` ใช้กับป้าย/แถบขั้นตอน/badge) → ปิดงาน; "แจ้งปัญหาหน้างาน" (`site_issue_reason`/`site_issue_at` + ข้อความ `auto_message: "site_issue"` ใน `saleng_chat_messages`) → admin เห็นป้ายเตือนและกด "ยกเลิกคำขอ" ได้จาก confirmed; 4 field นี้ถูกล้าง (`CLEARED_PROGRESS` ใน matching.js) ตอนเปลี่ยน/ยกเลิกการจับคู่ และตอน admin แก้วัน-เวลานัด (ซาเล้งต้องรับทราบใหม่)
  - admin มอบหมายซาเล้ง (`match_channel: admin_assign`) = ยืนยันทันที (`request_matches.match_status: confirmed`, ตกลงกับซาเล้งนอกระบบ) — ลูกค้าเห็นชื่อ/เบอร์/ทะเบียนซาเล้ง; admin "🔄 เปลี่ยนซาเล้ง" ได้ตลอดจนกว่างานเสร็จ (match เดิม → `reassigned` ไม่นับสถิติยกเลิก, match ใหม่ `confirmed`; ระบบส่งข้อความอัตโนมัติ `auto_message: "saleng_changed"` ใน `chat_messages` บอกชื่อ/เบอร์/ทะเบียนคนใหม่ให้ลูกค้าใน transaction เดียวกัน) — ไม่มีแชทตรงลูกค้า↔ซาเล้ง ทุกการคุยผ่าน Admin
- `completed` — ซาเล้งกด "ปิดงาน" พร้อมส่งใบเสร็จ (`receipts/{id}`) ใน batch เดียว — rules ไม่ให้ปิดงานโดยไม่มีใบเสร็จ; Admin บันทึกยอดขายจากรูปใบเสร็จได้ (ไม่บังคับ) เป็น map `sales_record` บนคำขอ {items, total_weight_kg, total_amount, platform_fee_amount, user_received_amount, recorded_by/_name/_at} ([webapp/admin/dashboard/sales-record.js](webapp/admin/dashboard/sales-record.js)) — ลูกค้าไม่เห็นส่วนนี้
- `cancelled` — admin กด "Reject" พร้อม `cancel_reason`

แชทปิดเมื่องาน `completed`: rules ปฏิเสธการสร้าง `chat_messages`/`saleng_chat_messages` ของคำขอที่เสร็จแล้วทุกฝ่าย (`chatOpenFor()` ใน firestore.rules) และหน้าแชทซ่อนช่องพิมพ์ (`closeChat()`) — ข้อความอัตโนมัติใหม่ต้องไม่เขียนลงคำขอที่ completed

ข้อจำกัดที่รู้อยู่: กำหนดเวลาปฏิเสธ/ยกเลิกของซาเล้ง (12 ชม.) และโควตาคิว ตรวจฝั่ง client เท่านั้น (rules ตรวจแค่ว่าเปลี่ยนสถานะ/field ได้ตามสิทธิ์) และ rules ไม่ได้บังคับเรื่องตำบลตอนซาเล้งอ่านงานเปิด

### ข้อห้าม — ห้ามใส่คีย์ลงไฟล์ที่ push

ห้าม commit/push secret key ใดๆ ลงไฟล์ในโปรเจกต์นี้ (service account JSON, Firebase Admin SDK private key, API key ของบริการอื่นที่ไม่ใช่ client-side Firebase, token, password) ไม่ว่าจะฝังตรงในโค้ดหรือใส่เป็นไฟล์ `.env`/`credentials.json` ก็ตาม

ข้อยกเว้นเดียวคือ `firebaseConfig` ใน [webapp/firebase-config.js](webapp/firebase-config.js) (รวม `apiKey`) ซึ่งเป็น **client-side public config** ของ Firebase web app โดยเจตนา ไม่ใช่ secret — ความปลอดภัยจริงบังคับที่ Firestore/Storage Security Rules ไม่ใช่การซ่อนค่านี้ ดังนั้นค่านี้ commit ได้ตามปกติ แต่ต้องไม่เผลอเพิ่ม secret อื่น (เช่น Admin SDK key) ไว้ในไฟล์เดียวกันหรือไฟล์ใกล้เคียง

ก่อน push ทุกครั้งที่แตะไฟล์ config/credential ให้ตรวจ `git status`/`git diff` ว่าไม่มีไฟล์ secret หลุดติดไปโดยไม่ตั้งใจ

## docs/ — pipeline เอกสารและ agent/skill ที่เกี่ยวข้อง

โครงสร้าง `docs/` ถูกออกแบบให้เป็น pipeline ของ workflow โปรเจกต์ตามลำดับเลข โดยแต่ละ stage จะมี `index.md` อธิบายว่าเก็บอะไรไว้ในนั้น และลิงก์ไปมาระหว่าง stage ก่อนหน้า/ถัดไปด้วย Obsidian wikilink (`[[path/index|label]]`) ลำดับการไหลของงานคือ:

```
01-requirements  →  02-design  →  03-testing  →  04-retrospectives
   01-spec              01-prototypes    01-test-plan
   02-plan              02-technical     02-test-result
   03-task
```

- **`01-requirements/`** — ต้นทาง (source of truth) ของความต้องการ: ระบบต้องทำอะไร (`01-spec`), จะทำเมื่อไหร่/อย่างไร (`02-plan`), และงานย่อยที่ลงมือทำได้จริง (`03-task`) — `feature-list.md` และ `backlog.md` อยู่ที่ระดับนี้ด้วย
- **`02-design/`** — ต่อยอดจากความต้องการ: mockup/flow ของ UI/UX (`01-prototypes`) และการออกแบบเชิงเทคนิค เช่น architecture, database, API (`02-technical`)
- **`03-testing/`** — แผนและ test case ที่มาจากการออกแบบ (`01-test-plan`) และผลการทดสอบจริงพร้อมบั๊กที่พบ (`02-test-result`)
- **`04-retrospectives/`** — สรุปบทเรียนหลังจบแต่ละ phase/sprint โดยอ้างอิงผลทดสอบและ log
- **`05-log/`** — บันทึกความเคลื่อนไหวและการตัดสินใจตามลำดับเวลา เป็นหลักฐานอ้างอิงให้ stage อื่น
- **`00-archived/`** — เอกสารที่เลิกใช้แล้ว ให้ย้ายมาเก็บที่นี่แทนการลบ เพื่อรักษาประวัติการตัดสินใจ

เมื่อจะเพิ่มหรือแก้ไขเอกสารด้วยมือ ให้วางไว้ใน stage ที่ตรงกับเนื้อหา และทำ wikilink เชื่อมกับ stage ก่อนหน้า/ถัดไปตามรูปแบบเดิมที่มีอยู่ใน `index.md` ของแต่ละโฟลเดอร์

โปรเจกต์นี้มี custom skills (`.claude/skills/`) และ agents (`.claude/agents/`) คู่กันสำหรับสร้าง/อัปเดตเอกสารแต่ละ stage แทนการเขียนมือ — ให้เรียกใช้ผ่าน skill แทนที่จะเขียนไฟล์เอกสารตรงๆ เมื่อมี skill ให้ตรงงาน:

| Skill | สร้าง/อัปเดต |
|---|---|
| `create-requirement` | requirement spec ใหม่ใน `01-requirements/01-spec/` + sync `backlog.md` |
| `generate-feature-journey` | `feature-list.md` (MoSCoW) และ user journey docs |
| `generate-prototype` | wireframe/prototype markdown ใน `02-design/01-prototypes/v{N}/` |
| `generate-architecture` | `02-design/02-technical/high-level-architecture.md` |
| `generate-data-api-spec` | `02-design/02-technical/database-schema.md` และ `api-spec.md` |
| `generate-detailed-design` | `02-design/02-technical/detailed-design/{journey}-detailed-design.md` |
| `generate-test-plan` | test cases ใน `03-testing/01-test-plan/` |

เอกสารทุก stage เป็น conceptual/technology-agnostic (ไม่ผูกกับ Firebase โดยเฉพาะ) ยกเว้นโค้ดจริงใน `webapp/` ที่เลือก Firebase แล้ว — อย่าสับสนสอง layer นี้เวลาถูกขอให้ "อัปเดต schema" หรือ "อัปเดต API spec" (หมายถึงเอกสาร ไม่ใช่โค้ด เว้นแต่ระบุชัดว่าจะแก้โค้ดด้วย)
