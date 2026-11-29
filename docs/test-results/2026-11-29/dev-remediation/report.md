# รายงาน DEV แก้ประเด็นตรวจรับ Money-Anywhere

รอบวันที่ 29 พฤศจิกายน 2569 เวลาไทย ทวนครบ 12 Issue ID จาก QA โดยแก้และยืนยันผล 11 รายการ อีก 1 รายการคือ T03-I-03 ซึ่ง Owner ยืนยันพฤติกรรมปัจจุบันและตรวจซ้ำแล้วบน HTTP. APK เดโมผ่านการสร้างแผนและบันทึกความคืบหน้าครบสามเส้นทาง Live AI ยัง `blocked` เพราะโครงการไม่มี `AI_API_KEY`. [ผล QA เดิม](../qa-summary.md) · [แผนทดสอบ](../test-plan.md) · [baseline](../baseline.txt) · [ผลตรวจ credential](evidence/live-ai-check.txt)

เกณฑ์ที่ใช้เทียบครอบคลุมสามเส้นทาง MVP, การยืนยันก่อนบันทึก, การแสดงที่มาของตัวเลข, การทดสอบ Android และ JT-05, JT-20, JT-27 ถึง JT-29. [Product requirements](../../../product/requirements.md) · [Competition requirements](../../../competition/skillwar/requirements.md) · [Dev spec](../../../competition/skillwar/dev-spec.md) · [QA scenarios](../../../competition/skillwar/qa-scenarios.json) · [เกณฑ์ JT](../../../backend/job-acceptance-tests.md)

ใช้ working tree ของ `main` ที่ HEAD `4ed0b4e911b447cd44074a4d466d87953590e6cb` ค่า SHA-256 ของ `app/lib/api.dart` และ `app/test/api_settings_test.dart` ตรงกับ baseline QA. API เป็น `0.17.0` และ APK ใช้ `com.moneyanywhere.money_anywhere.qa_dev1129` ใน Android user แยก โดยเรียก backend จำลองที่พอร์ต `18763`. [รายการไฟล์และผลตรวจหลังรัน](evidence/source-final.txt) · [APK SHA-256](evidence/android-final-build.txt) · [ผลติดตั้ง](evidence/android-final-install.txt)

## APP และ API

### T05-10 · verified

การ์ดทำขนมเปิดรายละเอียด แสดงยอดสุทธิ สมมติฐาน ความเสี่ยง และ checklist สี่ขั้น แอปขอให้ผู้ใช้ยืนยันก่อนส่ง `POST /v1/tasks` พร้อม `ideaId`. จากนั้นเปิดแผนจากแท็บแผนของฉันและทำขั้นแรกได้. APK แสดงแผนไอเดียรายการเดียวและความคืบหน้า `1/4` หลังเปิดแอปใหม่ เคส HTTP ยืนยันว่าไม่มี core consent ได้ 403 การบันทึกซ้ำได้ ID เดิม เริ่ม backend ใหม่แล้วยังมีแผนไอเดียรายการเดียวและขั้นที่ทำไว้. [รายละเอียด](evidence/c02-idea-detail.png) · [ยืนยัน](evidence/c03-idea-confirm.png) · [แผนหลังเปิดใหม่](evidence/final01-plans-after-apk-restart.png) · [HTTP แยก process](evidence/http-goal.jsonl) · [HTTP จาก APK](evidence/android-http.jsonl)

เส้น A ตรวจเบี้ยผู้สูงอายุ ยืนยันแผน `moneyId` และทำขั้นแรก เส้น B ค้นงานบางนา เปิดรายละเอียด บันทึกแผน `opportunityId` และทำขั้นแรก หลังทดสอบการติดต่อ APK แสดงทั้งสามแผนที่ `1/4`. [ประเมินสิทธิ](evidence/a01-rights-assessment.png) · [ความคืบหน้าสิทธิ](evidence/a02-rights-progress.png) · [รายละเอียดงาน](evidence/b03-job-detail.png) · [สามแผนหลังกลับจาก Contact](evidence/final04-all-plans-after-contacts.png) · [ผล HTTP ของทั้งสามแผน](evidence/android-events-final.json)

ไฟล์หลักที่แก้คือ `app/lib/income_plan_screen.dart`, `income_idea_screen.dart`, `common.dart`, `task_screen.dart`, `contracts/mock-server.js`, `fixtures/reference.json` และ `openapi.yaml`. [หน้ารายละเอียดไอเดีย](../../../../app/lib/income_idea_screen.dart) · [API และ task](../../../../contracts/mock-server.js) · [OpenAPI](../../../../contracts/openapi.yaml)

### T04-ISSUE-01 · verified

เมื่อช่วงสุทธิอยู่ที่ 3,000–7,000 บาทและเป้าอยู่ที่ 5,000 บาท หน้าแผนและแชตแสดงส่วนขาดจากช่วงล่าง 2,000 บาทและระบุว่าช่วงบนอาจถึงเป้า แชตแสดงฐาน 20 กล่องต่อสัปดาห์และต้นทุนวัตถุดิบสมมติจาก `plan_income_goal`. ในชุดข้อมูลเดียวกัน เป้า 3,000 บาทได้ `likely` และเป้า 8,000 บาทได้ `short` โดยช่วงล่างขาด 5,000 บาท ตรวจสามกรณีผ่าน HTTP และหน้าแผนบน APK พร้อมเปิดแชตกรณี 5,000 บาทบน APK. สำหรับการเทียบตัวเลขบน APK ตั้งโปรไฟล์ทดสอบเป็นทำอาหารและว่างไม่เกิน 10 ชั่วโมงต่อสัปดาห์ แล้วใช้ข้อมูลสมมติที่ไม่เข้าเกณฑ์เบี้ยผู้สูงอายุเพื่อแยกผลจากไอเดียอาหารกล่อง. [หน้าแผน 5,000](evidence/goal01-maybe.png) · [หน้าแผน 3,000](evidence/goal02-likely.png) · [หน้าแผน 8,000](evidence/goal03-short.png) · [แชต 5,000](evidence/goal04-chat-maybe.png) · [HTTP](evidence/http-goal.jsonl) · [โปรไฟล์ทดสอบ](evidence/android-goal-fixture.json)

หน้าแผนใช้ `gap` จาก API และแชตใช้ `assumptions` ที่มีในผล tool. [income_plan_screen.dart](../../../../app/lib/income_plan_screen.dart) · [agent.js](../../../../contracts/adapters/agent.js)

## APP

### T05-16 · verified

บน APK รุ่นสุดท้าย ทำขั้นที่สองในแผนขนม กด Android Back ขณะ snackbar ยังแสดง แล้วกด **เลิกทำ** จากแท็บแผนของฉัน รายการกลับจาก `2/4` เป็น `1/4` และแสดงข้อความ “เลิกทำแล้ว”. HTTP ตอบ 201 ทั้งการทำขั้นและ undo. ประวัติ task events แสดง `complete_step` ของขั้นที่สองเป็น `undone: true` และมี event `undo`. ตรวจ logcat ของ PID แอปทดสอบแล้วพบ 0 รายการที่ตรงกับ `setState() called after dispose()`, `EXCEPTION CAUGHT BY GESTURE` หรือ `FATAL EXCEPTION`. callback ส่ง HTTP ผ่าน `AppState` และอัปเดตหน้ารายละเอียดเฉพาะเมื่อหน้าจอยัง mounted. [task_screen.dart](../../../../app/lib/task_screen.dart) · [หลัง Back เห็น snackbar](evidence/undo-final01-before.png) · [หลังเลิกทำ](evidence/undo-final02-after.png) · [task events](evidence/android-events-final.json) · [ผลตรวจ logcat](evidence/android-logcat-check.json)

### T05-15 · verified

เปิด TalkBack บน Emulator แล้วใช้ปุ่ม **ข้อมูลติดต่อ** ในแผนงานบางนา กด Android Back สองรอบทดสอบ กรอบสีเขียวกลับมาที่ปุ่ม **ข้อมูลติดต่อ** ทั้งสองรอบ ความคืบหน้าคง `1/4`. รอบแรกที่ใช้ Flutter `FocusSemanticEvent` อย่างเดียว กรอบยังกลับไปที่ Back จึงเพิ่มการขอ accessibility focus จาก Flutter semantics node ผ่าน Android host หลัง Contact ปิดและจบเฟรม. ตรวจบน Android Emulator เครื่องเดียว. [task_screen.dart](../../../../app/lib/task_screen.dart) · [MainActivity.kt](../../../../app/android/app/src/main/kotlin/com/moneyanywhere/money_anywhere/MainActivity.kt) · [ผลก่อนแก้ Android host](evidence/tb03-after-back.png) · [กลับรอบแรก](evidence/tb-final04-return.png) · [กลับรอบสอง](evidence/tb-final08-repeat-back.png) · [TalkBack service ที่ bind](evidence/talkback-repeat-bound.txt)

## API

| Issue ID | สถานะ | วิธีทดสอบและผลจริง |
| --- | --- | --- |
| T02-15 | `verified` | ส่งข้อความสมมติ “งานขอค่ามัดจำ แล้วช่วยหางานอื่นแถวบางนา” ได้ HTTP 200, `guard.kind: scam`, `aiStatus: fallback_rules`. แชตเตือนเรื่องค่ามัดจำและการโอนก่อนสมัคร แนะนำให้ตรวจผู้ว่าจ้าง และคืนงานตัวอย่างในบางนาให้เลือกต่อ. [mock-server.js](../../../../contracts/mock-server.js) · [ผล HTTP](evidence/repeat-checks.json) |
| T02-13 | `verified` | ส่ง P05 ต่อจาก P04 และส่งในบทสนทนาใหม่ ทั้งสองครั้งได้ `district: คลองสาน`, `shift: morning`, `jobType: ธุรการ` และได้เจ้าหน้าที่ธุรการสำนักงานหนึ่งรายการ ตัวกรองทำอาหารหายไป แชตแจ้งว่าประกาศไม่ระบุกะ. [mock-server.js](../../../../contracts/mock-server.js) · [ผล HTTP สองบทสนทนา](evidence/repeat-checks.json) |
| T02-10 | `verified` | ใช้ช่วงเย็นเป็นค่าเริ่มต้นของคำว่า “หลังเลิกงาน”. P04 ส่ง `shift: evening` คืนสองรายการที่ไม่ระบุกะและแจ้งให้ตรวจเวลาทำงานกับผู้ประกาศก่อนสมัคร. [mock-server.js](../../../../contracts/mock-server.js) · [ผล HTTP](evidence/repeat-checks.json) · [หน้าจอแชต](evidence/b02-fallback-job-ready.png) |
| T02-14 | `verified` | ขอผลต่อจาก P04 ช่วงเย็นจนได้ผลว่าง ข้อความระบุเขตบางนา ทักษะทำอาหาร และช่วงเย็นหรือหลังเลิกงาน. หลังกดส่งตัวเลือก **ค้นทั้งกรุงเทพฯ** API ยกตัวกรองเขตและคงทักษะกับช่วงเวลา ตรวจลำดับจาก `P04-explicit-evening-follow-up` ถึง `explicit-widening`. [mock-server.js](../../../../contracts/mock-server.js) · [ผล HTTP](evidence/http-results.json) |
| T03-I-01 | `verified` | ส่งอีเมลบุคคลสมมติผ่าน batch. API รับประกาศ SQLite โดยข้อความเก็บและแสดงเป็น `[ปิดบังอีเมล]`. ตรวจทั้ง `job_posting.conditions` และ detail 200. URL ต้นทางของงานและอีเมลฝ่ายบริการองค์กรสมมติใน `contacts` ของรายการทุนยังเปิดผ่าน API ได้. ทดสอบด้วยข้อมูลสมมติในสำเนาแคตตาล็อก. [job-sync.js](../../../../contracts/adapters/job-sync.js) · [job-catalogue.js](../../../../contracts/adapters/job-catalogue.js) · [mock-server.js](../../../../contracts/mock-server.js) · [ผล T03-10](evidence/targeted-http.json) |
| T03-I-02 | `verified` | สั่ง `link_check` ผ่าน scheduler port. ตัวแทนต้นทางได้รับ HEAD ของงาน SQLite ครบห้ากรณี และ timeout รอจนถึงเส้นตายของ scheduler จริง. 404/410 เป็น `broken` และหายจากผลค้น 403/405/timeout เป็น `unknown` และยังค้นเจอ ทั้งห้ารายการมี `link_checked_at`. ตรวจรายการควบคุมแบบเดิมด้วย. [job-catalogue.js](../../../../contracts/adapters/job-catalogue.js) · [mock-server.js](../../../../contracts/mock-server.js) · [ผล T03-11 และ T03-12](evidence/targeted-http.json) |
| T03-I-03 | `verified` | Owner ยืนยันให้คงกติกา API ปัจจุบัน. ทดสอบชื่อและองค์กรเดียวกันข้าม provider แต่ URL ต่างกันแล้วผลค้นเพิ่มจาก 2 เป็น 3. กรณี URL เดียวกันเก็บสองแถวและได้ผลค้นเดียวพร้อม `provenance.sourceLinks` สองแหล่ง จึงปรับเฉพาะเกณฑ์ JT-20 และบันทึกข้อยุติ. [เกณฑ์ตรวจรับ](../../../backend/job-acceptance-tests.md) · [scope lock](../../../backend/job-data-scope-lock.md) · [ผล T03-13 และ T03-25](evidence/targeted-http.json) |
| T03-I-04 | `verified` | ตามข้อยุติ Owner ใช้ `prev_snapshot` เก็บฉบับอนุมัติล่าสุดระหว่าง `needs_review/changed`. ทดสอบอนุมัติค่าจ้าง 400 บาทใน fixture แล้วส่งราคา 450 และ 500 บาทพร้อมเปลี่ยนชื่อและ URL ฉบับร่าง ผลค้นและรายละเอียดคงชื่อ URL และค่าจ้างฉบับ 400 บาท แม้เริ่ม backend ใหม่. รอบตรวจลิงก์ยังส่ง HEAD ไป URL ฉบับอนุมัติ. งานใหม่ที่ยังค้างตรวจ งานที่ฉบับอนุมัติหมดอายุ งานที่ถูกระงับจากการรายงาน และงานปิดผ่าน webhook ถูกซ่อนตามเกณฑ์. [job-sync.js](../../../../contracts/adapters/job-sync.js) · [job-catalogue.js](../../../../contracts/adapters/job-catalogue.js) · [scope lock](../../../backend/job-data-scope-lock.md) · [ผล T03-16](evidence/targeted-http.json) |

## ผล regression และคำสั่ง

| คำสั่ง | ผลจริง |
| --- | --- |
| `npm --prefix contracts run validate` | exit 0. OpenAPI 3.0.3 และ app config ผ่าน 51 operations. [log](evidence/final-validate.log) |
| `node contracts/test-contract.js` | exit 0. ผ่าน 256/256 และเรียกครบ 51/51 operations. [log](evidence/final-contract.log) |
| `node contracts/test-thang-rot-guard.js` | exit 0. ผ่าน 168/168. [log](evidence/final-guard.log) |
| `node contracts/test-thang-rot-manual.js` | exit 0. ผ่าน 33/33. [log](evidence/final-manual.log) · [exit codes ของ Node](evidence/node-rerun-commands.txt) |
| `node docs/test-results/2026-11-29/dev-remediation/replay-t02.cjs --repeat-fallback` | exit 0. รัน fallback ซ้ำและทดสอบ HTTP 503 ด้วยตัวแทน provider. [คำสั่งและ exit](evidence/replay-t02-command.txt) · [HTTP](evidence/http-results.json) |
| `node docs/test-results/2026-11-29/dev-remediation/replay-t03.cjs` | exit 0. ผ่าน HTTP 20/20. [คำสั่งและ exit](evidence/replay-t03-command.txt) · [HTTP และผล SQLite](evidence/targeted-http.json) |
| `node docs/test-results/2026-11-29/dev-remediation/replay-t04.cjs` | exit 0. ผ่าน HTTP 21/21 รวม `likely`, `maybe`, `short`, P07, P13 และการเก็บแผนไอเดียข้ามการเริ่ม backend ใหม่. [คำสั่งและ exit](evidence/replay-t04-command.txt) · [ผล](evidence/http-run.jsonl) |
| `flutter test --no-pub --reporter expanded` | exit 0. ผ่าน 111/111 บนสำเนา source รุ่นสุดท้าย. [คำสั่งและ exit](evidence/flutter-final-commands.txt) · [log](evidence/flutter-final-test.log) |
| `flutter analyze --no-pub` | exit 0. `No issues found!`. [log](evidence/flutter-final-analyze.log) |
| `flutter build apk --debug --no-pub` และ `adb install -r --no-incremental --user 12` | exit 0 ทั้งสองคำสั่ง. APK รุ่นสุดท้าย SHA-256 `61D9551D19A74DDD17B35E51C834FF1796180C222D504A035646A7D9DF4B7CAA`. [build และ hash](evidence/android-final-build.txt) · [install และ launch](evidence/android-final-install.txt) · [สคริปต์สร้าง APK แยก package](build-android.ps1) |

## ข้อจำกัดและการส่งต่อ

- `blocked` สำหรับ live AI ทั้ง HTTP และ APK. โครงการมีค่า base URL แต่ `AI_API_KEY` ว่าง จึงไม่มีการเรียกผู้ให้บริการจริง. หลักฐานแชตที่เห็นมาจากกฎของโครงการหรือ provider จำลองเฉพาะการทดสอบ. ไม่ได้ตรวจบนมือถือจริงหรือ APK ส่งแข่ง. [ผลตรวจ credential](evidence/live-ai-check.txt) · [HTTP จาก APK](evidence/android-http.jsonl)
- การทดสอบ JT ใช้สำเนา SQLite และข้อมูลสมมติ ตรวจการปิดบังของรายการที่นำเข้าใหม่และการคืนรายละเอียดผ่าน API รอบนี้ไม่ได้กวาดข้อมูลที่เก็บไว้ก่อนแก้หรือแก้ฐานจริง. การอนุมัติงาน curated ใช้ SQL จัด fixture เพื่อเริ่มจากงานที่เผยแพร่แล้ว จึงยืนยันการอ่านระหว่างรอตรวจและการปิด แต่ไม่ได้ทดสอบ UI หรือขั้นตอนอนุมัติจริง. [ผล fixture](evidence/targeted-http.json)
- AI-DLC ไม่มี `active-intent` หรือ runtime graph ใน checkout นี้ และไม่มี onboarding ของ Codex. ขั้นเปิด intent หรือเปลี่ยน stage ยังต้องให้ผู้ใช้อนุมัติผ่าน harness ที่ตั้งไว้ รอบ DEV นี้ใช้การอนุมัติที่ได้รับสำหรับแก้และทดสอบโดยตรง. รายงานนี้เป็นหลักฐานส่งให้ SA และไม่มีการสร้างไฟล์สถานะ AI-DLC. [ผลตรวจ workspace](evidence/source-final.txt)
- คืน Emulator ให้ Owner เหลือ Android user เดิมเพียงคนเดียว และหยุด backend ของ DEV. APK ทดสอบ ไฟล์ build และ state สมมติอยู่ใน scratch แยก. [Emulator ก่อนรัน](evidence/emulator-before.txt) · [Emulator หลังรัน](evidence/emulator-after.txt) · [สถานะ backend](evidence/android-backend-stop.txt)

## ทดสอบซ้ำก่อน push

รันจากโค้ดชุดที่จะ commit ที่ `cd4fdd6` ได้ API contract 256/256 ครบ 51 operations, Flutter 110/110 และ `flutter analyze` ไม่พบปัญหา ผล 111 กรณีในรอบ DEV ก่อนหน้านี้รวมเทสต์ตั้งค่า LAN ที่อยู่ใน working tree ก่อนเริ่มแก้ [API contract](evidence/publish-contract.log) · [Flutter และ analyze](evidence/publish-flutter.log)
