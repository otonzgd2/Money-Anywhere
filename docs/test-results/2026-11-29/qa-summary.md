# ผลตรวจรับ Money-Anywhere

**รอบนี้ยังไม่ผ่านเกณฑ์รับมอบ MVP** จาก 117 กรณีที่ AI Tester รายงาน ผ่าน 87, ไม่ผ่าน 14, ติดขัด 5 และยังไม่ได้รัน 11 พบ 12 ประเด็นที่ทำซ้ำได้ รวมความคลาดเคลื่อนจากเกณฑ์ JT ฉบับร่าง เส้นตรวจสิทธิและหางานบันทึกแผนและความคืบหน้าบน Emulator ได้ ส่วนเส้นรายได้จากทักษะยังไปไม่ถึง checklist และการบันทึกแผน การยืนยัน live AI ยังติด credential ของผู้ให้บริการ

รอบวันที่ 29 พฤศจิกายน 2569 ตามเวลา Asia/Bangkok ใช้ checkout `main` ที่ HEAD `4ed0b4e911b447cd44074a4d466d87953590e6cb` พร้อม `app/lib/api.dart` และ `app/test/api_settings_test.dart` ที่แก้ค้างก่อนเริ่มทดสอบ APK สำหรับ Emulator ใช้ package ID `com.moneyanywhere.money_anywhere.qa_t05` สำหรับ Android test user และ backend แบบ rules-only แยกจากบริการเดิม [Baseline](baseline.txt) · [แผนทดสอบ](test-plan.md) · [SHA-256 ของ APK](T05-android/evidence/apk.txt)

## สรุปผลจาก AI Tester

| หัวข้อ | PASS | FAIL | BLOCKED | NOT RUN | รวม |
| --- | ---: | ---: | ---: | ---: | ---: |
| [T01 โปรไฟล์ บัญชี และความเป็นส่วนตัว](T01-profile/report.md) | 15 | 0 | 0 | 1 | 16 |
| [T02 ตรวจสิทธิ แชต AI และ fallback](T02-ai-chat/report.md) | 18 | 4 | 3 | 1 | 26 |
| [T03 รายการโอกาส เขต และแหล่งที่มา](T03-catalogue/report.md) | 20 | 5 | 1 | 3 | 29 |
| [T04 แผน ขั้นตอน และเป้ารายได้](T04-plans/report.md) | 21 | 2 | 0 | 1 | 24 |
| [T05 Android build และแอปที่ติดตั้ง](T05-android/report.md) | 13 | 3 | 1 | 5 | 22 |
| **รวม** | **87** | **14** | **5** | **11** | **117** |

ตารางนับตามกรณีทดสอบในรายงานของแต่ละ session หลายกรณีอ้างผลชุดอัตโนมัติเดียวกัน รวมถึงกรณีที่ยกการตรวจ APK ให้ T05

- API contract ผ่าน **255/255** ครบ 50 OpenAPI operations ขณะที่ guard ผ่าน **168/168** และ manual backend ผ่าน **33/33** [Contract log](T03-catalogue/contract.log) · [Guard log](T02-ai-chat/evidence/guard.log) · [Manual log](T02-ai-chat/evidence/manual.log)
- Flutter tests เดิมผ่าน **111/111** และ `flutter analyze` ไม่พบปัญหา APK สร้างและติดตั้งสำเร็จ [Flutter log](T05-android/evidence/flutter-test.log) · [Analyze log](T05-android/evidence/flutter-analyze.log) · [Build log](T05-android/evidence/flutter-build.log) · [Install log](T05-android/evidence/apk-install.txt)
- การยืนยันลบจากหน้า Flutter ส่งคำขอถึง mock server และได้ HTTP 204 ครบ device หลักกับ Demo สี่ขอบเขต ผล export หลังลบกลับสู่ค่าเริ่มต้น [HTTP จากหน้าแอป](T01-profile/widget-http.jsonl)
- API ฐานอ้างอิงคืนงานจำลองเขตบางนา 60 รายการและหมุดรวมเขต 60 เว็บเดโมเปิด Info เฉพาะรายการได้ และกลับสู่ตัวกรองเดิม [HTTP](T03-catalogue/targeted-http.json) · [ภาพแผนที่เว็บ](T03-catalogue/web-map.png) · [ผลทดสอบเว็บ](T03-catalogue/web-results.json)
- เมื่อ response หายหลัง backend บันทึกแผนแล้ว การยืนยันซ้ำด้วย action เดิมยังได้แผนเดียว การยืนยันงานที่เพิ่งปิดรับคืน HTTP 409 โดยจำนวนแผนคงเดิม [HTTP P13](T04-plans/http-p13.jsonl)

## Issue ที่ทำซ้ำได้

| รหัสจาก Tester | สิ่งที่เกิดขึ้น | หลักฐาน |
| --- | --- | --- |
| T02-15 | แชตแบบ fallback ตรวจพบความเสี่ยงค่ามัดจำ แต่คำตอบที่เสนอทางเลือกไม่แสดงคำเตือน | [วิธีทำซ้ำและ HTTP](T02-ai-chat/report.md) |
| T02-13 | เปลี่ยนคำขอจากงานทำอาหารในบางนาเป็นงานธุรการช่วงเช้าในคลองสาน แชตยังใช้ทักษะเดิมและคืนงานเตรียมอาหาร | [HTTP รันซ้ำ](T02-ai-chat/evidence/repeat-checks.json) |
| T02-10 | คำว่า «หลังเลิกงาน» ไม่ตั้งตัวกรองกะ ผลจึงมีงานเต็มเวลาที่ไม่ระบุกะโดยไม่มีข้อความแจ้ง | [HTTP รันซ้ำ](T02-ai-chat/evidence/repeat-checks.json) |
| T02-14 | ผลค้นว่างมี `shift: evening` แต่ข้อความบอกเพียงเขตและทักษะ | [HTTP รันซ้ำ](T02-ai-chat/evidence/repeat-checks.json) |
| T03-I-01 | การนำเข้างานเก็บอีเมลบุคคลสมมติในเงื่อนไขประกาศและส่งกลับผ่าน API รายละเอียด ขัดกับเกณฑ์ JT-27 | [ผล HTTP](T03-catalogue/targeted-http.json) |
| T03-I-02 | รอบตรวจลิงก์ข้ามประกาศใน SQLite งานที่ fixture ตอบ 404 และ 410 จึงยังปรากฏในการค้นหา | [ผล HTTP](T03-catalogue/targeted-http.json) |
| T03-I-03 | งานชื่อและองค์กรเดียวกันข้าม provider ซึ่งใช้คนละ URL ยังเพิ่มผลค้นหนึ่งรายการ เจตนา JT-20 ฉบับร่างต่างจากพฤติกรรมใน contract ปัจจุบัน | [ผลและเกณฑ์อ้างอิง](T03-catalogue/report.md) |
| T03-I-04 | งาน curated หายจากผลค้นขณะรอตรวจค่าจ้างใหม่ การคงรายการเดิมระหว่างรอตรวจยังอยู่ระหว่างตกลงใน scope lock | [ผลและเกณฑ์อ้างอิง](T03-catalogue/report.md) |
| T04-ISSUE-01 | แชตและหน้าแผนรายได้ไม่แสดงส่วนขาด 2,000 บาทเมื่อช่วงสุทธิ 3,000–7,000 บาทและเป้า 5,000 บาท แชตขาดฐานประมาณการด้วย | [HTTP](T04-plans/http-goal.jsonl) · [Widget](T04-plans/widget-goal.log) |
| T05-10 | กดการ์ดไอเดียทำขนมขายออนไลน์แล้วแอปคงหน้าแผนรายได้ เปิด checklist และบันทึกไอเดียเป็นแผนไม่ได้ | [ภาพหลังทดสอบซ้ำ](T05-android/evidence/28-skill-idea-repeat.png) · [ผลจาก API](T05-android/evidence/verified-http.json) |
| T05-15 | ใช้ TalkBack แล้วกด Back จากหน้าข้อมูลติดต่อ โฟกัสไปปุ่ม Back ด้านบน แทนปุ่มที่เปิดหน้าติดต่อ | [ผลหลังกลับครั้งที่สอง](T05-android/evidence/45-talkback-back-repeat.png) |
| T05-16 | กดเลิกทำหลังย้อนออกจากรายละเอียดแผน ความคืบหน้าคงที่ 1/4 และ Flutter บันทึก `setState() called after dispose()` | [ภาพปุ่มเลิกทำ](T05-android/evidence/64-undo-snackbar-on-list.png) · [Logcat](T05-android/evidence/undo-repro-logcat.txt) |

## ผลเทียบเกณฑ์รับมอบผลิตภัณฑ์

| เกณฑ์ | สถานะรอบนี้ |
| --- | --- |
| AC-01 สามเส้นทาง MVP บนอุปกรณ์ที่ติดตั้ง | บน Emulator แบบ rules-only เส้น A ตรวจสิทธิและเส้น B หางานสร้างแผนและบันทึกขั้นได้ เส้น C แสดงประมาณการได้แต่ไปไม่ถึง checklist หรือการบันทึกแผน และยังไม่มีผล live model บนอุปกรณ์ [แผนตรวจสิทธิ](T05-android/evidence/10-rights-progress.png) · [ความคืบหน้าแผนงาน](T05-android/evidence/20-job-progress.png) · [รายงาน Android](T05-android/report.md) |
| AC-02 การเรียก live AI และป้ายข้อมูลจำลอง | ทดสอบป้าย DEMO / MOCK ได้ ส่วน provider HTTPS ขาด credential และมี upstream requests 0 ครั้ง [หลักฐาน T02](T02-ai-chat/evidence/http-results.json) |
| AC-03 การสื่อสารเรื่องสิทธิ เงิน และงาน | ตัวอย่างที่ตรวจด้วย rules, guard และ widget แสดงข้อจำกัดหรือป้ายจำลอง กรณี live AI ยังยืนยันไม่ได้ [ผล T01](T01-profile/report.md) · [ผล T02](T02-ai-chat/report.md) |
| AC-04 กรณีผิดพลาดและข้อมูลเสี่ยง | รันข้อมูลขาด ผลค้นว่าง ต้นทางหมดอายุ และ provider ล้มได้จริงในสภาพจำลอง พบช่องว่างเรื่องคำเตือนค่ามัดจำ ผลค้นว่าง และลิงก์ SQLite [ผล T02](T02-ai-chat/report.md) · [ผล T03](T03-catalogue/report.md) |
| AC-05 หลักฐาน build/install และ live demo ผูกกับ revision | มี HEAD, SHA-256 ของไฟล์ที่แก้ค้าง และ SHA-256 ของ QA APK พร้อมหลักฐานติดตั้งบน Emulator การตรวจ build ที่ส่งแข่งและ live demo ยังไม่ครบ [Baseline](baseline.txt) · [หลักฐาน Android](T05-android/report.md) |
| AC-06 การร่วมส่งมอบของผู้พัฒนาสามคน | ผล contract ครบ 50 operations เป็นหลักฐานส่วนสัญญาระบบ ยังไม่ได้ประเมินการร่วมส่งมอบของทีมในรอบ QA |
| AC-07 ทดสอบความแตกต่างกับผู้ใช้จริงและบริการอื่น | ยังไม่ได้ทดสอบกับผู้ใช้จริงหรือบริการเปรียบเทียบในรอบ QA |

## ความครอบคลุมกรณีแข่งขัน

| กรณี | ผลและตำแหน่งหลักฐาน |
| --- | --- |
| P01, P02 · REQ-01 | ตรวจเลือกสองแหล่งและข้ามทั้งหมดผ่าน Flutter และ HTTP รวม timeout และลองใหม่ [T01](T01-profile/report.md) |
| P03 · REQ-02 | รับอายุและข้ามคำถามที่ขาดได้ ผูก `stepId` เดิมกับคำตอบ และตรวจแหล่งอ้างอิงของผล [T02](T02-ai-chat/report.md) |
| P04, P05 · REQ-03, REQ-04, REQ-10 | รัน fallback ได้และคงเขตในคำขอต่อเนื่อง พบปัญหากะและทักษะค้าง ผล live ยังติด credential [T02](T02-ai-chat/report.md) |
| P06 · REQ-04 | API และเว็บยืนยันงานบางนา 60 รายการ หมุดรวม 60 หน้า Info และตัวกรองเดิม ส่วน Flutter widget ตรวจแยก [T03](T03-catalogue/report.md) |
| P07 · REQ-05 | สร้างแผนซ้ำได้หนึ่งแผน ส่ง event เดิมเพิ่มหนึ่งขั้น และเปิดความคืบหน้าได้หลัง restart [T04](T04-plans/report.md) |
| P08 · REQ-06 | อ่านเลขไทยและรอบเดือนได้ พบผลแสดงฐานประมาณการและส่วนขาดไม่ครบ [T04](T04-plans/report.md) |
| P09 · REQ-07, REQ-08 | ทดสอบ D-MyTax ก่อนและหลัง สลับ persona โดยคงแผน ถอน consent และอ่าน facts ที่ยังอนุญาตได้ [T01](T01-profile/report.md) |
| P10 · REQ-08, REQ-09 | รัน timeout, HTTP 503, replay คำถาม, ถอน consent ระหว่างรอ และ no-match พบข้อความผลว่างแสดงตัวกรองไม่ครบ [T01](T01-profile/report.md) · [T02](T02-ai-chat/report.md) |
| P11 · REQ-11 | ติดตั้งและใช้แอปบน Emulator ได้ ตรวจจอแคบ ตัวอักษรใหญ่ และ TalkBack แล้วพบปัญหาคืนโฟกัส การเปิด Chrome จากแอปทำงานแต่ค้างที่หน้าตั้งค่าครั้งแรก ยังไม่ได้ตรวจมือถือจริง HDMI การซ้อมจับเวลา หรือ SHA ของ APK ที่ส่งงาน [T05](T05-android/report.md) |
| P12 · REQ-02, REQ-03, REQ-10 | ตรวจการปิดบัง OTP สมมติ การยืนยันก่อนเขียน และ fallback ด้วยตัวแทน provider ส่วนคำตอบจากโมเดลจริงยังติด credential [T02](T02-ai-chat/report.md) |
| P13 · REQ-05, REQ-09 | HTTP และ widget ยืนยันการปิดงานก่อน confirm การ retry ด้วย action เดิม การ reject และการปิดปุ่ม URL ที่ใช้ไม่ได้ กรณีตัด response บน APK ยังไม่ได้รัน [T04](T04-plans/report.md) |

## สภาพแวดล้อมหลังทดสอบ

Emulator กลับสู่ Owner และขนาดจอเดิม ลบ Android test users และหยุด backend ของ T05 แล้ว ระบบตรวจอัตโนมัติปฏิเสธคำสั่งลบโฟลเดอร์ชั่วคราวแบบ recursive ด้วย `blocked by policy` ตำแหน่งที่ยังเหลือระบุในรายงาน T05 [สถานะ Emulator](T05-android/evidence/emulator-after.txt) · [สถานะ backend](T05-android/evidence/backend-stop.txt) · [โฟลเดอร์ชั่วคราว](T05-android/report.md)
