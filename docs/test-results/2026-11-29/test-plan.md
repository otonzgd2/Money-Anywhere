# แผนทดสอบ Money-Anywhere

รอบวันที่ 29 พฤศจิกายน 2569 ตามเวลา Asia/Bangkok ทดสอบ checkout `main` ที่ HEAD `4ed0b4e911b447cd44074a4d466d87953590e6cb` พร้อมไฟล์แอปสองไฟล์ที่มีการแก้ค้างอยู่ก่อนเริ่ม ดู SHA-256 ใน [รายการไฟล์ก่อนทดสอบ](baseline.txt)

## Requirement ที่ใช้ตรวจรับ

- [Product requirements](../../product/requirements.md) ครอบคลุม FR-01 ถึง FR-08, สามเส้นทาง MVP และ AC-01 ถึง AC-07
- [Competition requirements](../../competition/skillwar/requirements.md) ครอบคลุม REQ-01 ถึง REQ-11 และ [กรณีทดสอบ P01 ถึง P13](../../competition/skillwar/qa-scenarios.json)
- [Dev spec](../../competition/skillwar/dev-spec.md), [สเปกแอปทางรอด](../../handoff/thang-rot-spec.md), [แผนและข้อมูลติดต่อ](../../handoff/thang-rot-plan-info-spec.md) และ [เกณฑ์ตรวจรับงานหลังบ้าน](../../backend/job-acceptance-tests.md) ใช้ระบุเงื่อนไขรายหน้าจอและ API

## หัวข้อที่ส่งให้ AI Tester

| รหัส | หัวข้อ | เกณฑ์หลัก | ผล |
| --- | --- | --- | --- |
| T01 | เปิดใช้งาน โปรไฟล์ บัญชี Consent และความเป็นส่วนตัว | FR-01, FR-08, REQ-01, REQ-07, REQ-08, REQ-10 และ P01, P02, P09, P10 | [รายงาน](T01-profile/report.md) |
| T02 | ตรวจสิทธิ แชต AI แหล่งอ้างอิง และทางกู้เมื่อผิดพลาด | FR-02, FR-03, FR-07, FR-08, REQ-02, REQ-03, REQ-09, REQ-10 และ P03, P04, P05, P10, P12 | [รายงาน](T02-ai-chat/report.md) |
| T03 | รายการโอกาส ตัวกรองเขต แผนที่ และต้นทาง | FR-02, FR-03, FR-07, REQ-04, REQ-09, REQ-10 และ P06 | [รายงาน](T03-catalogue/report.md) |
| T04 | บันทึกแผน ขั้นตอน ข้อมูลติดต่อ และเป้ารายได้ | FR-04, FR-05, FR-06, FR-08, REQ-05, REQ-06, REQ-09 และ P07, P08, P13 | [รายงาน](T04-plans/report.md) |
| T05 | สร้างและติดตั้ง Android ทดสอบ UI และสามเส้นทาง MVP | AC-01, AC-05, REQ-11 และ P11 | [รายงาน](T05-android/report.md) |

QA แต่ละหัวข้อใช้ข้อมูลสมมติและเก็บผลแยกกัน ใช้ผลจาก API จริงบนเครื่อง, log คำสั่ง, หรือภาพจาก APK ที่ติดตั้งประกอบผลตามระดับที่ทดสอบได้ ใช้ผลจากผู้ให้บริการ AI จริงสำหรับเกณฑ์ live AI และบันทึกสถานะ mock หรือ fallback ตามที่ runtime คืนมา

สถานะ **PASS** ต้องมีผลจริงตรงเงื่อนไขและมีหลักฐาน **FAIL** ใช้เมื่อผลจริงคลาดจากเงื่อนไข **BLOCKED** ใช้เมื่อเงื่อนไขแวดล้อมกั้นการทดสอบ และ **NOT RUN** ใช้เมื่อยังไม่ได้รัน บันทึกขั้นตอนทำซ้ำและหลักฐานประกอบทุก issue

รอบนี้ครอบคลุมแอปและ API เกณฑ์ที่ต้องใช้เวลาเวที HDMI ทีมผู้พัฒนาจริง หรือผู้ใช้จริงจะระบุสถานะตามสิ่งที่ตรวจได้

[ผลตรวจรับและรายการ issue ทั้งห้าหัวข้อ](qa-summary.md)
