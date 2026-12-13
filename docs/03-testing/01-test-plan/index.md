# 01 - Test Plan

เก็บ **แผนการทดสอบ (Test Plan)** ที่เตรียมไว้ก่อนลงมือทดสอบจริง เช่น

- Test case / test scenario ของแต่ละฟีเจอร์
- เงื่อนไขและข้อมูลที่ใช้ในการทดสอบ (test data)
- ขอบเขตของการทดสอบ (in scope / out of scope)

อ้างอิงจากข้อกำหนดใน [[../../01-requirements/01-spec/index|01-spec]] และการออกแบบใน [[../../02-design/index|02-design]] ผลของการทดสอบตาม test case เหล่านี้ให้บันทึกใน [[../02-test-result/index|02-test-result]]

## เอกสารในโฟลเดอร์นี้

- [[20260820-001-saleng-pickup-request-user-flow-test-plan|สร้างและติดตามคำขอเรียกรถซาเล้ง (ฝั่ง User)]]
- [[20260922-002-saleng-pickup-request-admin-review-test-plan|ตรวจสอบและจัดการคำขอ (ฝั่ง Admin: Confirm / Reject / แก้ไขวัน-เวลา / แชท)]]
- [[20261129-003-admin-report-and-search-test-plan|เมนู "รายงาน" + ค้นหาคำขอ สำหรับ Admin]]
- [[20261129-004-reference-price-receipt-tiered-fee-test-plan|ราคากลาง + ใบเสร็จ + ค่าเรียกเก็บขยะแบบขั้นตามน้ำหนัก]] — (ปรับปรุง 2026-12-13) ใบเสร็จเป็นรูปถ่าย, Admin บันทึกยอดขาย, ราคากลางแบบข้อความ และขั้นค่าเรียกเก็บที่ Admin แก้ได้
