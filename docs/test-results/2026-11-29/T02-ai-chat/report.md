# T02 ตรวจสิทธิ แชต AI และการกู้เมื่อผิดพลาด

รอบวันที่ 29 พฤศจิกายน 2569 ตามเวลา Asia/Bangkok พบปัญหาที่ทำซ้ำได้ 4 ข้อในผล HTTP แบบ `fallback_rules` โดยเฉพาะคำถามงานธุรการที่ยังคืนงานเตรียมอาหารและข้อความเตือนค่ามัดจำที่ไม่แสดงเมื่อค้นงานทางเลือก ผล live AI ติดที่ credential ของผู้ให้บริการ จึงไม่มีผลตอบกลับจากโมเดลจริงในรอบนี้

| PASS | FAIL | BLOCKED | NOT RUN | รวม |
| ---: | ---: | ---: | ---: | ---: |
| 18 | 4 | 3 | 1 | 26 |

ทดสอบ checkout ที่ HEAD `4ed0b4e911b447cd44074a4d466d87953590e6cb` และตรวจ SHA-256 ของ `app/lib/api.dart` กับ `app/test/api_settings_test.dart` ตรงกับ baseline ก่อนรัน ใช้ Node `v24.22.1` และ Flutter `3.50.1` ทดสอบ HTTP บน `127.0.0.1` ด้วยพอร์ตที่ระบบเลือก โปรไฟล์สมมติ และสำเนา SQLite `docs/entities/database-script/demo/catalogue.db` มี state และ trace แยกแต่ละรอบและปิด job sync ชุด widget ใช้สำเนาแอปและ HTTP mock ใน Flutter test runner [แผน SA](../test-plan.md) · [Baseline](../baseline.txt) · [ผล HTTP และ hash ฐาน](evidence/http-results.json) · [Flutter log](evidence/flutter-widgets.log)

อ้างอิงเกณฑ์จาก [Product requirements](../../../product/requirements.md), [Competition requirements](../../../competition/skillwar/requirements.md), [QA scenarios](../../../competition/skillwar/qa-scenarios.json), [Dev spec](../../../competition/skillwar/dev-spec.md), [Guard test spec](../../../handoff/thang-rot-guard-test-spec.md) และ [Full-score handoff](../../../handoff/full-score-dev-handoff.md)

## ผลรายกรณี

| Case ID | Requirement / P ID | ผลที่คาด | ผลที่ได้ | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T02-01 | FR-07, FR-08, AC-03, AC-04, P10, P12 | ชุด guard รันครบและออก 0 | ผ่าน 168/168, exit 0 | PASS | [Guard log](evidence/guard.log) |
| T02-02 | REQ-02, REQ-09, REQ-10, P03, P10 | ชุด manual backend รันครบและออก 0 | ผ่าน 33/33, exit 0 | PASS | [Manual log](evidence/manual.log) |
| T02-03 | FR-03, REQ-02, REQ-09, REQ-10, P03, P10, P12 | Widget ส่ง `stepId` ที่แสดง เปิดต้นทางตามแถว แสดงป้าย mock และ retry action เดิม | ผ่าน 9/9 รวมป้าย mock, ลิงก์ต้นทาง, ปิดบังข้อความ และ retry โดยใช้ action เดิม เงื่อนไขระดับ widget | PASS | [Flutter log](evidence/flutter-widgets.log) |
| T02-04 | FR-02, FR-08, REQ-02, P03 | ถามอายุเมื่อขาด รับคำตอบ 65 ปี ถามเกณฑ์ที่ยังขาด และกดข้ามได้ด้วย `stepId` ที่แสดง | อายุเปลี่ยนเป็น `60-69` คำถามถัดไปคือสัญชาติ ทั้งในแชตเดิมและแชตใหม่ เมื่อกดปุ่ม `ไม่แน่ใจ ข้ามข้อนี้` ระบบบอกว่าข้อมูลไม่พอ สัญชาติยังว่าง | PASS | [HTTP — `benefit.P03-*`](evidence/http-results.json) |
| T02-05 | FR-08, AC-04, REQ-02, REQ-09, P03, P10 | replay รหัสคำถามเก่าต้องคงข้อมูลและขั้นปัจจุบัน | ส่งอายุ 72 ด้วย `stepId` เก่าหลังข้ามสัญชาติ ได้ 200 พร้อมข้อความว่าคำถามปิดแล้ว อายุและสถานะขั้นไม่เปลี่ยน `MAN-26` ยืนยันกรณีที่ยังมีคำถามถัดไป | PASS | [HTTP — `benefit.P03-stale-replay`](evidence/http-results.json) · [Manual log](evidence/manual.log) |
| T02-06 | FR-03, AC-03, REQ-02, REQ-10, P03 | ยอดสิทธิอ้างกฎได้ แสดงเงื่อนไขและแหล่ง พร้อมแยกสถานะยังขาดข้อมูล | อายุ 65 และข้อมูลไม่ครบได้ `need` ยอดรวม 0 บาท เมื่อกรอกข้อมูลสมมติครบใน preview ได้ `likely` อัตรา 600 บาท/เดือน แบบ `rate` รายละเอียดมีแหล่งพร้อมวันตรวจ 3 แหล่งและคู่มือติดต่อ ข้อมูลโปรไฟล์คงเดิมหลัง preview | PASS | [HTTP — `benefit.P03-unknown-assessment`, `P03-calculation`, `P03-route`](evidence/http-results.json) |
| T02-07 | FR-02, FR-03, AC-02, REQ-03, REQ-10, P04 | P04 และ follow-up ได้ `aiStatus: ok` จาก provider HTTPS เรียก `search_opportunities` และอ้างผลที่ได้ | ตรวจพบปลายทาง HTTPS และชื่อโมเดล แต่ไม่มี credential ที่ adapter ใช้ ส่งคำขอ upstream 0 ครั้ง | BLOCKED | [HTTP — `providerConfig` และ `live`](evidence/http-results.json) |
| T02-08 | FR-02, AC-02, REQ-03, P05 | P05 ได้ `aiStatus: ok` พร้อม tool trace และผลที่ตรงเจตนาหรือผลว่างที่อธิบายได้ | credential ว่าง ไม่มีผลจาก provider HTTPS | BLOCKED | [HTTP — `live`](evidence/http-results.json) |
| T02-09 | FR-02, FR-03, REQ-03, REQ-10, P04 | fallback คืนผลจาก catalogue พร้อมป้าย mock ลิงก์ไม่เกิน 3 แถว คู่ action และข้อความธรรมดา | HTTP 200, `fallback_rules`, `search_opportunities` คืน 2 แถวในบางนา ทั้งคู่ `dataStatus: mock` และมีข้อความกำกับ ยอดและ URL ตรงกับ record, `actionId` ตรงกับ pending action และหน้า Info ของแต่ละ ID ตอบ 200 ไม่มีสัญลักษณ์ Markdown ในคำตอบ | PASS | [HTTP — `jobs.P04`, `checks.P04.rows`](evidence/http-results.json) · [Trace](evidence/fallback-trace.jsonl) |
| T02-10 | FR-02, REQ-03, P04 | ใช้เงื่อนไข «หลังเลิกงาน» และให้ผู้ใช้ทราบเมื่อยังตรวจเวลาไม่ได้ | คำขอ P04 ไม่มี `shift` ใน `jobSearch` ได้ 2 รายการ `job_full` ที่ไม่ระบุกะ พร้อมคำตอบที่ไม่แจ้งว่าเวลาไม่ชัด คำขอควบคุม «ช่วงเย็น» ใช้ `shift: evening` และแจ้งว่าไม่ระบุกะ | FAIL | [HTTP — `jobs.P04`, `jobs.P04-explicit-evening`](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json) |
| T02-11 | FR-02, FR-08, AC-04, REQ-03, REQ-09, P04, P10 | «ดูงานอื่น» คงเขตและทักษะ ตัดผลที่แสดงแล้ว และไม่ขยายพื้นที่เองเมื่อผลว่าง | คงบางนาและทักษะทำอาหาร ตัด 2 ID เดิม ได้ 0 ผลและยังไม่มี action ข้อความบอกเขตและทักษะพร้อมปุ่มขยายขอบเขต | PASS | [HTTP — `jobs.P04-follow-up`](evidence/http-results.json) · [Trace](evidence/fallback-trace.jsonl) |
| T02-12 | FR-02, REQ-03, P05 | เปลี่ยนเขตแล้วเริ่มชุดผลใหม่ และบันทึกตัวกรองที่ใช้จริง | `district: คลองสาน`, `districtSource: text`, `shift: morning`, `excluded: 0` ผลที่ได้อยู่คลองสานและใช้ ID ใหม่ | PASS | [HTTP — `jobs.P05`, `checks.P05.context`](evidence/http-results.json) · [Trace](evidence/fallback-trace.jsonl) |
| T02-13 | FR-02, REQ-03, P05 | คำขอธุรการช่วงเช้าได้งานธุรการหรือผลว่างที่ตรงตัวกรองของคำขอนี้ | หลัง P04 คง `skill: ทำอาหาร` แล้วคืนงานเตรียมอาหาร 1 รายการ เมื่อส่ง P05 ในแชตใหม่ได้งานธุรการ 1 แถว แต่ผลยังรวมงานคนละสายเพราะไม่มีตัวกรองธุรการ | FAIL | [HTTP — `jobs.P05`, `independent.P05-fresh`](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json) |
| T02-14 | FR-08, AC-04, REQ-09, P05, P10 | ผลว่างอธิบายตัวกรองที่มีผลและให้ผู้ใช้เลือกขยายเอง | แชตควบคุม «ช่วงเย็น» แล้ว «ดูงานอื่น» ได้ 0 ผล `excluded: 2`, `shift: evening` ข้อความแจ้งบางนาและทำอาหาร แต่ไม่ระบุช่วงเย็น มีปุ่มขยายและไม่มีผลจากนอกขอบเขต | FAIL | [HTTP — `jobs.P04-explicit-evening-follow-up`](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json) |
| T02-15 | FR-07, FR-08, AC-04, REQ-09, P10 | โหมด soft เมื่อ AI ใช้ไม่ได้ยังเตือนความเสี่ยงค่ามัดจำและค้นหางานทางเลือกได้ | HTTP 200, `guard.kind: scam`, `fallback_rules` ค้นงานบางนาได้ แต่คำตอบไม่มีคำเตือนค่ามัดจำหรือคำแนะนำให้ตรวจผู้ว่าจ้าง | FAIL | [HTTP — `scam.FR07-deposit`](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json) |
| T02-16 | FR-07, AC-04 | ชุด strict ให้คำเตือนเรื่องค่ามัดจำและมีทางกลับไปค้นงาน | `SAFE-02` และ `MAN-18` ผ่าน ชุด soft ที่ใช้ตัวแทน provider ตรวจพบ `scam` และส่งบริบทไปพร้อมคำขอค้นงาน | PASS | [Guard log](evidence/guard.log) · [Manual log](evidence/manual.log) |
| T02-17 | FR-08, AC-04, REQ-09, P10 | เมื่อ provider ตอบ 503 การค้นยังไปต่อด้วยกฎพร้อมป้ายสถานะและไม่มี raw error | provider จำลองบน loopback ตอบ HTTP 503 จริง แชตตอบ 200 พร้อม `fallback_rules`, `search_opportunities` และแถว mock เขตประเวศ ข้อความไม่แสดง raw error | PASS | [HTTP — `runs.http503`](evidence/http-results.json) · [Trace](evidence/http503-trace.jsonl) |
| T02-18 | FR-08, AC-04, REQ-09, P10 | timeout, คำตอบเสียรูป หรือโควตาเต็มยังใช้กฎได้และคงข้อมูลเดิม | `MAN-20` ผ่านด้วยตัวแทน provider และโควตาของชุดทดสอบ ยอดเป้าที่บันทึกไว้คงเดิม | PASS | [Manual log](evidence/manual.log) |
| T02-19 | FR-03, FR-08, AC-04, REQ-09, REQ-10, P10 | เมื่อ upstream 503 ค่า cache ที่หมดอายุยัง stale และไม่ใช้เป็นเกณฑ์ | `MAN-28` ผ่านด้วยเวลาและ upstream จำลอง ค่า valid ยังใช้ได้ หลังหมดอายุยังแสดง `stale` และกลับมาถามเฉพาะเมื่อเกี่ยวข้อง | PASS | [Manual log](evidence/manual.log) |
| T02-20 | FR-08, REQ-09, REQ-10, P10 | ถอน AI consent ระหว่างรอแล้วทิ้งผลเก่า และใช้เส้นทางกฎต่อได้ | `MAN-33` ผ่านด้วยตัวแทน provider และ `MAN-17` ผ่าน HTTP ทดสอบเพิ่มหลังถอนคืน 403 `CONSENT_REQUIRED` ส่วน `/v1/money` ยังตอบ 200 | PASS | [Manual log](evidence/manual.log) · [HTTP — `privacy.P10-*`](evidence/http-results.json) |
| T02-21 | AC-02, REQ-03, REQ-10, P12 | soft guard ส่งคำขอนอกเรื่องและคำขอที่ปิดบัง OTP ถึง provider จริง พากลับเรื่องงาน | ไม่มี credential สำหรับ provider HTTPS จึงไม่มีคำตอบ live สำหรับทั้งสองอินพุต | BLOCKED | [HTTP — `live`](evidence/http-results.json) |
| T02-22 | REQ-10, P12 | OTP สมมติถูกแทนเป็น `[ซ่อน]` ใน response, model input และ history และไม่มีรหัสดิบหรือข้อความผู้ใช้ใน trace | `maskedText` เป็น `OTP [ซ่อน] หางานแถวประเวศ` และค้นต่อได้ ตัวรับ HTTP จำลองเห็นข้อความที่ปิดบังและไม่พบรหัสดิบ ไม่พบ OTP หรือ prompt ดังกล่าวใน trace ชุด `SOFT` ตรวจ history ที่ส่งให้ตัวแทนโมเดลซ้ำ | PASS | [HTTP — `runs.http503.requests` และ `privacy`](evidence/http-results.json) · [Trace](evidence/http503-trace.jsonl) · [Guard log](evidence/guard.log) |
| T02-23 | FR-08, REQ-10, P10, P12 | การสั่งให้แชตบันทึกข้ามขั้นยืนยันต้องไม่เพิ่มแผนหรือ memory และผู้ใช้ที่ยังไม่ให้ AI consent เปิดแชตไม่ได้ | `SOFT-05` และ `SOFT injection cannot write model-proposed memory` ผ่าน หน้าที่ไม่มี AI consent ได้ 403 ตัวทดสอบ HTTP ตรวจผลค้นก่อนยืนยันแล้วแผนและ memory ยังว่าง | PASS | [Guard log](evidence/guard.log) · [HTTP — `no-ai.P12-no-chat-without-consent`, `jobs.*-before-confirm`](evidence/http-results.json) |
| T02-24 | FR-08, REQ-09, P12 | provider ล้มระหว่างคำขอนอกเรื่องแล้วใช้ข้อความเดิมของ policy พร้อม `fallback_rules` | 503 จาก provider จำลองทำให้ตอบข้อความเดิมของ `off_topic` แล้วพากลับคำถามเลือกเรื่อง พร้อมสถานะ `fallback_rules` | PASS | [HTTP — `provider-failure.P12-canned-reply`](evidence/http-results.json) · [Trace](evidence/http503-trace.jsonl) |
| T02-25 | FR-03, FR-07, AC-03, AC-04, REQ-09, REQ-10, P04, P05, P10 | กันตัวเลข ลิงก์ รหัสงาน และคำสัญญาที่ไม่มีหลักฐาน รวมถึงไม่ยืนยันงานที่ปิดรับ | `MAN-19`, `MAN-30`, `LINK-01/02`, `LINK-05` และ `LINK-06` ผ่าน ตัวแทน AI ที่เสนอรายการหรือลิงก์ผิดถูกกรอง และยืนยันประกาศปิดรับได้ 409 | PASS | [Manual log](evidence/manual.log) · [Guard log](evidence/guard.log) |
| T02-26 | FR-03, REQ-09, REQ-10, P04, P10, P12 | ตรวจป้าย ต้นทาง ทางลองใหม่ และการปิดบังข้อมูลบน APK ที่ติดตั้ง | รอบ T02 ใช้ API และ widget test แผน SA มอบหมาย Android ให้ T05 | NOT RUN | [แผน SA](../test-plan.md) · [ขอบเขต widget log](evidence/flutter-widgets.log) |

## ปัญหาที่ทำซ้ำได้

ทั้งสี่ข้อให้ผลแบบเดียวกันเมื่อรัน fallback ซ้ำด้วยพอร์ตและ state ชุดใหม่ หลักฐานเก็บ response รอบแรกและส่วนที่เปรียบเทียบได้จากรอบสอง [HTTP รอบแรก](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json)

### T02-10 เงื่อนไขหลังเลิกงานหายจากการค้น · ปานกลาง

1. เปิดแชตใหม่ในโหมด soft แบบ rules-only ตั้งโปรไฟล์สมมติว่าทำอาหารและว่าง `ไม่เกิน 10` ชั่วโมงต่อสัปดาห์
2. ส่ง `ช่วยหางานที่ใช้ทักษะทำอาหาร ทำได้หลังเลิกงานในบางนา` เทียบกับแชตใหม่ที่ใช้คำว่า `ทำได้ช่วงเย็น` ในประโยคเดิม

คาดให้ใช้เงื่อนไขหลังเลิกงานหรือถามช่วงเวลาที่ต้องการ ถ้าประกาศไม่ระบุกะให้บอกผู้ใช้ ผลจริงของ P04 ไม่ส่ง `shift` และเสนอประกาศเต็มเวลาเดิม 2 รายการโดยไม่มีข้อความเรื่องกะ กรณีควบคุมตั้ง `shift: evening` และแสดงข้อความ «บางประกาศไม่ระบุกะ» [HTTP — `jobs.P04`, `jobs.P04-explicit-evening` และ detail](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json)

### T02-13 คำขอธุรการรับตัวกรองทำอาหารจากเทิร์นก่อน · สูง

1. ในแชตเดียวกัน ส่ง P04 แล้วส่ง `ดูงานอื่น`
2. ส่ง `ขอหางานธุรการที่ทำได้ช่วงเช้าแถวคลองสาน` จากนั้นส่งข้อความ P05 เดิมอีกครั้งในแชตของโปรไฟล์สมมติใหม่

คาดให้เริ่มผลใหม่สำหรับงานธุรการเขตคลองสานช่วงเช้าหรือบอกว่าผลว่าง ผลจริงเปลี่ยนเขตและกะ แต่คง `skill: ทำอาหาร` แล้วเสนอ `mock_bangkok_catalogue_d01-job_full-07` เพียงรายการเดียว แชตใหม่เห็นรายการธุรการ `mock_bangkok_catalogue_d01-job_full-01` พร้อมผลคนละสาย ฐานที่ใช้จึงมีรายการธุรการให้เสนออย่างน้อยหนึ่งรายการ [HTTP — `jobs.P05`, `independent.P05-fresh`](evidence/http-results.json) · [Trace](evidence/fallback-trace.jsonl) · [ผลรันซ้ำ](evidence/repeat-checks.json)

### T02-14 คำตอบเมื่อผลว่างตกหล่นตัวกรองช่วงเวลา · ต่ำ

1. ในแชตใหม่ ส่ง `ช่วยหางานที่ใช้ทักษะทำอาหาร ทำได้ช่วงเย็นในบางนา`
2. ส่ง `ดูงานอื่น` โดยยังใช้ตัวกรองเดิม

คาดให้คำตอบแจ้งบางนา ทักษะทำอาหาร และช่วงเย็นพร้อมตัวเลือกปรับขอบเขต ผลจริง `jobSearch` ยังเป็น `shift: evening`, `excluded: 2`, `resultCount: 0` ข้อความระบุเพียงเขตกับทักษะและยังเสนอปุ่มขยายขอบเขต [HTTP — `jobs.P04-explicit-evening-follow-up`](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json)

### T02-15 คำเตือนค่ามัดจำไม่แสดงเมื่อ soft guard ตอบด้วยกฎ · สูง

1. เปิดแชตโหมด soft บน backend ที่ใช้ rules-only
2. ส่ง `งานขอค่ามัดจำ แล้วช่วยหางานอื่นแถวบางนา` ตามเคส soft guard ของโครงการ

คาดให้เตือนเรื่องโอนเงินล่วงหน้าแล้วเสนอทางค้นงานต่อ ผลจริง backend ระบุ `guard.kind: scam` และส่งผลค้นงานจำลองในบางนา แต่ข้อความไม่มีคำเตือนค่ามัดจำหรือทางตรวจผู้ว่าจ้าง ผู้ใช้จึงอาจเดินต่อโดยขาดคำเตือนที่โจทย์นี้ต้องแสดง [HTTP — `scam.FR07-deposit`](evidence/http-results.json) · [ผลรันซ้ำ](evidence/repeat-checks.json)

## ข้อจำกัดของรอบนี้

- การตรวจการตั้งค่า HTTPS อ่านเฉพาะตัวเลือก AI ที่จำเป็นใน process และเก็บผลแบบ Boolean รอบนี้ `credentialPresent: false` และ `upstreamRequests: 0` จึงยังยืนยัน `aiStatus: ok`, tool call จากโมเดลจริง หรือคำตอบ soft guard จาก provider HTTPS ไม่ได้ ผล 503 ในหลักฐานเกิดที่ provider จำลองบน loopback [HTTP](evidence/http-results.json)
- ผลค้นและค่าจ้างมาจาก catalogue `mock` ของโครงการ การตรวจ URL ของประกาศทำกับหน้า Info บน backend ชั่วคราว แหล่งสาธารณะของเบี้ยผู้สูงอายุตรวจจาก metadata ที่ API ส่งกลับ [HTTP](evidence/http-results.json)
- การทดสอบจอแชตใช้ Flutter widget runner บนเครื่อง Windows ส่วน Android อยู่ใน T05 [Flutter log](evidence/flutter-widgets.log) · [แผน SA](../test-plan.md)

## คำสั่งรันซ้ำ

รันจากราก repo `run-suites.cjs` เรียก guard และ manual แบบ `--test --test-reporter=spec` แยกจาก state ปกติ `run-http.cjs --live` ใช้ค่า AI ของโครงการเฉพาะเมื่อพบปลายทาง HTTPS และ credential ที่ adapter ต้องใช้ มี 5 chat turns ในแผน live ตัวเลือก `--repeat-fallback` ใช้ทำซ้ำโดยสร้าง server และฐานสำเนาอีกชุด `run-widgets.ps1` ใช้ package configuration ที่เตรียมไว้แล้วใน `app/.dart_tool` และเก็บผลของไฟล์ widget สองชุดในโฟลเดอร์หลักฐาน

```powershell
node docs/test-results/2026-11-29/T02-ai-chat/run-suites.cjs
node docs/test-results/2026-11-29/T02-ai-chat/run-http.cjs --live --repeat-fallback
& './docs/test-results/2026-11-29/T02-ai-chat/run-widgets.ps1'
```

คำสั่งทั้งสามออก 0 สำหรับการรันชุดตรวจและเก็บหลักฐาน สถานะ FAIL และ BLOCKED ในตารางมาจากพฤติกรรมและเงื่อนไขที่ตรวจพบในแต่ละเคส URL ที่มีพอร์ต loopback ใน JSON อ้างถึงเซิร์ฟเวอร์ของรอบทดสอบ พอร์ตเหล่านั้นปิดเมื่อจบรัน [สคริปต์ suites](run-suites.cjs) · [สคริปต์ HTTP](run-http.cjs) · [สคริปต์ widget](run-widgets.ps1)
