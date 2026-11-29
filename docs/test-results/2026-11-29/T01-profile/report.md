# ผลทดสอบ T01 โปรไฟล์ บัญชี และความยินยอม

รอบวันที่ 29 พฤศจิกายน 2569 (Asia/Bangkok) ใช้ checkout `main` ที่ HEAD `4ed0b4e911b447cd44074a4d466d87953590e6cb` และไฟล์แอปที่แก้ค้างก่อนรอบ QA ตาม baseline ทั้งสองไฟล์มี SHA-256 ตรงกับ baseline หลังทดสอบ ใช้ Node `24.22.1`, Flutter `3.50.1` และ Dart `3.14.0` [แผนทดสอบ](../test-plan.md) · [baseline](../baseline.txt)

**รวม 16 เคส · PASS 15 · FAIL 0 · BLOCKED 0 · NOT RUN 1** กดลบจากหน้า Flutter แล้ว mock server ตอบ `204` ครบทั้ง device หลักและ Demo 4 scope ผล export หลังลบกลับสู่ค่าเริ่มต้นทุก scope การตรวจบน APK อยู่ใน T05 [ผลกดลบจาก UI](widget-app-http.log) · [HTTP จาก UI](widget-http.jsonl)

รหัส AC ในตารางอ้างถึงสเปกทางรอด [Product requirements](../../../product/requirements.md) · [Competition requirements](../../../competition/skillwar/requirements.md) · [P01–P13](../../../competition/skillwar/qa-scenarios.json) · [Dev spec](../../../competition/skillwar/dev-spec.md) · [สเปกทางรอด](../../../handoff/thang-rot-spec.md) · [Handoff โปรไฟล์และบัญชี](../../../handoff/thang-rot-dev-handoff.md)

## โปรไฟล์ การประเมิน และ Demo persona ผ่าน HTTP

| Case ID | Requirement / P ID | Expected | Actual | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T01-01 | FR-01, REQ-07, REQ-10 | ต้องมี core consent ฉบับปัจจุบันก่อนบันทึก โปรไฟล์เก็บเฉพาะฟิลด์ที่รองรับและคง `false`/`0` พร้อมที่มาและวันที่ของ facts | ก่อนยินยอม `PUT profile` และ `PATCH facts` ได้ `403` โดย export คงเดิม ประกาศเก่าได้ `422` หลังยินยอมบันทึกเขต ทักษะ เวลา ข้อจำกัดและเป้า `0` ได้ facts เก็บ `false` และ `unpaidDays: 0` พร้อม `source: user` และ `checkedAt` | PASS | [HTTP T01-01](profile-http.jsonl#L3) |
| T01-02 | FR-08, REQ-01, REQ-10 | ประเมินก่อนยินยอมได้โดยไม่เขียนข้อมูล รับ Boolean ตามชนิดและถามเฉพาะข้อมูลที่ยังขาด | Preview แบบไม่มี device ID และแบบระบุ ID ได้ `200`, `stored: false` และถาม `oldAgeGets` เมื่อทราบข้อมูลก่อนหน้าแล้ว ค่า string `"false"` ได้ `422` และ export ก่อนกับหลังเท่ากัน | PASS | [HTTP T01-02](profile-http.jsonl#L16) |
| T01-03 | FR-01, REQ-01, REQ-07, REQ-10, P01 | Preview ตรงชุดที่เลือกและติดป้าย mock นำเข้า ThaID กับประกันสังคมเฉพาะใน device onboarding โดยโปรไฟล์หลักคงเดิม | `GET` ผ่านครบ 16 ชุดรวมชุดว่าง คืน `dataStatus: mock` และรายการตรงชุดทุกครั้ง ส่วน `POST` ใน onboarding คืน `identity` กับ `ss33` เท่านั้น ส่ง facts เข้า preview แล้ว export หลักก่อนกับหลังเท่ากัน | PASS | [HTTP T01-03](profile-http.jsonl#L22) |
| T01-04 | FR-01, FR-08, REQ-01, REQ-10, P02 | เส้นทางข้ามทั้งหมดใช้ข้อมูล device หลัก ประเมินได้เมื่อข้อมูลยังไม่พอ และบันทึกข้อมูลที่กรอกเองได้หลังยินยอม | `GET /v1/money` มีสถานะ `need` โดย export คงเดิม บันทึกเขตและทักษะเองได้หลังยินยอม และ `GET /v1/me/facts` ยังว่าง | PASS | [HTTP T01-04](profile-http.jsonl#L45) |
| T01-05 | FR-08, REQ-07, REQ-10, P09 | ข้อมูลหักภาษีช่วยลดการถามซ้ำเฉพาะปีเดียวกัน พร้อมที่มาและปีภาษี ยอดคืนใช้ผลจากหน่วยงาน | ก่อนนำเข้าปี 2569 ระบบถาม `taxWithheld` หลังนำเข้าข้ามคำถามนี้สำหรับปี 2569 และยังถามสำหรับปี 2568 โปรไฟล์ระบุ `dMyTax` ปี 2026 ผลชี้ให้ตรวจยอดกับกรมสรรพากรและยอดรวมครั้งเดียวเป็น `0` | PASS | [HTTP T01-05](profile-http.jsonl#L53) |
| T01-06 | REQ-07, REQ-08, P09 | สลับ D-MyTax ด้วย `keepPlans=true` แล้วทบทวน facts ตาม persona เดิมและใหม่ โดยคง ID แผน ขั้น และเหตุการณ์ | สลับ `after → before → after` แล้ว `taxWithheld` หายและกลับเป็น `true` ตามลำดับ แผนเดิมมี `doneCount: 1` และ `complete_step` ตลอด export หลักเท่ากัน | PASS | [HTTP T01-06](profile-http.jsonl#L64) |
| T01-07 | FR-01, REQ-07, REQ-08, REQ-10, P09, AC-21 | ระหว่างเชื่อม ThaID ข้อมูลจาก provider ใช้ได้และแก้ผ่านฟอร์ม API ไม่ได้ ถอน consent แล้วประเมินใหม่ด้วย facts ที่ยังอนุญาตและรักษาข้อมูลที่กรอกเอง | เชื่อม mock สำเร็จ ค่าอายุจาก ThaID คงเดิมหลัง PATCH ถอน `gov` แล้วได้ `not_connected` และข้อมูล provider หายจาก export กับ facts ระบบกลับมาถามอายุ ชื่อที่กรอกเองและทักษะที่เพิ่งแก้ยังอยู่ | PASS | [HTTP T01-07](profile-http.jsonl#L78) |
| T01-08 | FR-08, REQ-08, P10 เฉพาะ consent | ถอน consent ขณะรอผลแล้วทิ้งผลเก่าโดยไม่เขียน facts, memory หรือแผน และยังใช้การประเมินตามกฎได้ | ตัวแทน AI ในโปรเซสเริ่มตอบแล้วจึงถอน consent คำขอที่ค้างคืน `403 CONSENT_REQUIRED` เป็นภาษาไทย export หลังปล่อยผลมี facts, memory และ tasks ว่าง และ preview ตามกฎยังได้ `200` ชุด MAN-33 ยืนยันเพิ่มว่าผลเก่าถูกทิ้งเมื่อยกเลิกแหล่งข้อมูลระหว่างรอ | PASS | [HTTP T01-08](profile-http.jsonl#L94) · [MAN-33](manual-profile.log#L24) |
| T01-09 | REQ-08, REQ-10 | Export ของ device หลักแสดงข้อมูลและประเภทข้อมูลที่ระบบระบุว่าไม่เก็บ โดยแยก state ของแต่ละ Demo scope | Export หลักคืน profile, facts, settings, task, consent และ memory ของ device หลักพร้อม `storedFields`/`notStored` อ่านกลับอีกสี่ scope ได้ marker ของแต่ละ scope | PASS | [HTTP T01-09](profile-http.jsonl#L102) |
| T01-10 | REQ-07, REQ-08 | เรียก DELETE ทีละ device แล้วขอบเขตนั้นกลับเป็นค่าเริ่มต้น ส่วน scope ที่ยังไม่ได้ลบคงข้อมูล | ส่ง `DELETE /v1/me` แยกห้าครั้ง ได้ `204` ทุกครั้ง export หลังลบตรงกับ device ที่ไม่เคยใช้งาน โปรไฟล์ได้ `404` และ consent ขึ้น `needsRenewal: true` โดย scope ถัดไปยังมี marker ก่อนถูกลบ | PASS | [HTTP ก่อนและหลัง DELETE ราย scope](profile-http.jsonl#L128) |
| T01-11 | FR-08, REQ-07, REQ-10, P09 | ข้อมูล D-MyTax ยอด `0` แยกผลที่ครบจากผลที่ยังไม่ครบได้ | ยอด `0` ที่ข้อมูลครบแสดง `0 บาท` และให้ `taxWithheld: false` พร้อม `tax_refund: unlikely` เมื่อข้อมูลไม่ครบ ช่องยอดและ fact ยังว่าง และสถานะเป็น `need` | PASS | [HTTP T01-11](profile-http.jsonl#L159) |

## Onboarding โปรไฟล์ และการลบจากหน้า Flutter

| Case ID | Requirement / P ID | Expected | Actual | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T01-12 | REQ-01, REQ-07, REQ-10, P01, AC-03 | เลือก ThaID กับประกันสังคม เห็นป้าย mock และจดจำสองแหล่งหลังเปิดหน้า startup ใหม่ | กดเลือก/ข้ามจริงใน widget แล้วได้ `ynyn` พาธนำเข้าระบุ `thaid,socialSecurity` มีป้าย `DEMO / MOCK` เมื่อสร้าง startup ใหม่ แอปอ่านตัวเลือกเดิมและไม่เปิด modal ซ้ำ | PASS | [Flutter onboarding T01-12](widget-onboarding.log#L3) · [HTTP แยก state](profile-http.jsonl#L22) |
| T01-13 | FR-08, REQ-01, P02, AC-03, AC-04 | ข้ามทุกแหล่งได้และลองประเมินใหม่ได้เมื่อคำขอประเมินหมดเวลา | ข้ามแล้วได้ `nnnn` โดยไม่มีคำขอนำเข้า persona หน่วง `GET /v1/money` ให้เลย timeout 8 วินาที แอปแสดงหน้าโอกาสกับข้อความประเมินไม่สำเร็จ กด **ลองใหม่** แล้วส่งคำขอใหม่และแสดงข้อมูลยังไม่พอประเมิน ส่วนชุด AC-18 เปิดแก้โปรไฟล์เองได้ | PASS | [Flutter timeout T01-13](widget-onboarding.log#L4) · [Flutter AC-18](widget-profile.log) |
| T01-14 | FR-01, FR-08, REQ-07, REQ-10, P10 เฉพาะ cache อายุหมด, AC-18–AC-22 | โปรไฟล์แสดงสถานะและที่มาตามแหล่ง ข้อมูลขัดกันหรือหมดอายุต้องถามเพิ่ม และผลโหลดเก่าห้ามคืนบัญชีหลังลบ | MAN-04 ถามเมื่อ facts ขัดกัน MAN-28 จำลอง refresh `503` แล้วพบ `stale` ตามอายุเดิมและถาม `disabilityCard` ใหม่ ฝั่ง Flutter แสดงวันที่ ที่มา ป้าย mock และค่าปฏิเสธ AC-22 ลองใหม่เฉพาะแหล่งที่ล้มเหลวและทิ้งผลโหลดค้างเมื่อเริ่มลบ | PASS | [MAN-04 และ MAN-28](manual-profile.log) · [Flutter โปรไฟล์และบัญชี](widget-profile.log) · [Flutter ที่มาของ facts](widget-profile-handoff.log) |
| T01-15 | REQ-08, REQ-10, AC-22 | เปิดสรุป device หลักจากหน้าแอป กดยกเลิกแล้วข้อมูลคงเดิม ยืนยันลบแล้วเคลียร์ครบห้า scope และตัวเลือก onboarding | ใช้หน้า **บัญชี → ความเป็นส่วนตัวและความยินยอม → ดูข้อมูลที่เก็บไว้** เห็น `false`, `0` และจำนวนจาก device หลัก กดยกเลิกแล้วทั้งห้า scope ยังมีแผน กดยืนยันจากหน้าแอปแล้ว API ได้ `204` ครบห้าครั้ง export ว่าง ค่า settings กลับค่าเริ่ม หน้าแสดงเชื่อม 0 จาก 4 และ API instance ใหม่อ่านตัวเลือก onboarding เป็นค่าว่าง | PASS | [การกด UI และ assertions](widget-app-http.log) · [HTTP จาก UI](widget-http.jsonl#L53) |
| T01-16 | REQ-01, REQ-08, AC-18–AC-23 บน APK | ตรวจการเปิดแอปใหม่หลังปิดจริงและล้างข้อมูลจาก APK รวมสถานะบัญชีบน Android จอเล็ก ตัวอักษรใหญ่ และ TalkBack | รอบ T01 ใช้ Flutter widget และ HTTP บนเครื่อง การตรวจ APK แยกตามแผน T05 | NOT RUN | [ขอบเขต T05](../test-plan.md#หัวข้อที่ส่งให้-ai-tester) |

## ผลชุดทดสอบและคำสั่งรันซ้ำ

ทั้งการเรียก API ทีละ scope และการกดยืนยันจากหน้าแอปลบ device หลักและ `thang-rot-onboarding`, `gov-prefill-chat`, `gov-prefill-selection`, `dmytax` ครบ [HTTP ลบแยกทีละครั้งและ export ก่อนกับหลัง](profile-http.jsonl#L128) · [HTTP จากปุ่มลบของแอป](widget-http.jsonl#L53)

รันจาก workspace root ใช้พอร์ตสุ่มบน `127.0.0.1` และ device สมมติ Mock server สำหรับเคสเจาะจงกับ Flutter ใช้ state ในหน่วยความจำ Contract suite ที่ต้องตรวจ restart ใช้ไฟล์ state และ SQLite ชั่วคราวใต้โฟลเดอร์ T01 ส่วน Flutter ใช้สำเนาแอปและพื้นที่เก็บ settings ชั่วคราวของรอบนี้ [สคริปต์ contract](run-contracts.cjs) · [สคริปต์ HTTP](profile-http.cjs) · [สคริปต์ Flutter](run-widgets.cjs)

```powershell
node .\docs\test-results\2026-11-29\T01-profile\run-contracts.cjs
node .\docs\test-results\2026-11-29\T01-profile\profile-http.cjs
node .\docs\test-results\2026-11-29\T01-profile\run-widgets.cjs
```

| คำสั่ง | ผล | หลักฐาน |
| --- | --- | --- |
| `run-contracts.cjs` | Config และ OpenAPI ผ่าน Contract 255/255 ครบ 50/50 operations และ MAN ที่เลือก 21/21 ทุกคำสั่งย่อย `exit=0` | [Contract log](contract.log) · [MAN log](manual-profile.log) |
| `profile-http.cjs` | 11/11 เคส `exit=0` | [JSONL คำขอและผล HTTP](profile-http.jsonl) |
| `run-widgets.cjs` | Onboarding 9/9 โปรไฟล์และบัญชี 27/27 ที่มาของ facts 1/1 หน้า export และลบผ่าน HTTP 1/1 ทุกชุด `exit=0` | [Onboarding](widget-onboarding.log) · [โปรไฟล์](widget-profile.log) · [ที่มาของ facts](widget-profile-handoff.log) · [หน้าลบข้อมูล](widget-app-http.log) · [Trace](widget-http.jsonl) |

## Issue ที่ทำซ้ำได้

ไม่พบ issue ของผลิตภัณฑ์จากเคสที่รันและมีผลตรวจรับ

## ข้อจำกัด

- หลักฐานจากหน้า Flutter ครอบคลุมการกดลบและการยืนยันผล HTTP บนเครื่อง ส่วนการปิดเปิดผ่าน Android และการทำงานของ native storage และ TalkBack อยู่ใน T05
- เคส timeout ของ P02 ใช้เวลาจำลองของ Flutter เพื่อให้ครบเงื่อนไข 8 วินาทีบนเส้นทางข้ามทั้งหมด ส่วน P10 ตรวจการถอน consent กับผลค้างและสถานะ cache หมดอายุ การตรวจผู้ให้บริการ AI จริงและบริการรัฐจริงอยู่นอกขอบเขตหลักฐานนี้
- `profile-http.jsonl` เก็บ request และ response ที่เกี่ยวข้อง โดยตัดข้อมูลยืนยันตัวตนจำลองและค่า callback state ออก รูปแบบเวลาทดสอบ D-MyTax และ cache ใช้นาฬิกาที่กำหนดเพื่อให้ทำซ้ำได้
