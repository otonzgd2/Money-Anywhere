# T05 ทดสอบ Android ของทางรอด

29 พฤศจิกายน 2569 เวลา Asia/Bangkok · **22 กรณี · PASS 13 · FAIL 3 · BLOCKED 1 · NOT RUN 5**

สร้างและติดตั้ง APK สำเร็จบน `emulator-5554` ชุด Flutter ผ่าน 111 กรณี และ `flutter analyze` ไม่พบปัญหา บนแอปที่ติดตั้ง เส้นทางตรวจสิทธิและหางานบันทึกแผนและความคืบหน้าได้ เส้นทางรายได้จากทักษะแสดงตัวเลขและสมมติฐาน แต่การ์ดไอเดียที่ทดสอบเปิดขั้นตอนต่อไม่ได้ พบอีกสองปัญหาเกี่ยวกับปุ่มเลิกทำและการคืนโฟกัสของ TalkBack

AC-01 และ AC-05 ในตารางอ้างถึง Product Requirements ส่วนหมายเลขใน Plan Info อ้างถึงสเปก handoff ของหน้านั้น [Product Requirements](../../../product/requirements.md) · [Competition Requirements](../../../competition/skillwar/requirements.md) · [P01–P13](../../../competition/skillwar/qa-scenarios.json) · [Dev spec](../../../competition/skillwar/dev-spec.md) · [Handoff UI](../../../handoff/thang-rot-ui-refresh.md) · [Plan Info](../../../handoff/thang-rot-plan-info-spec.md)

## Build และสภาพแวดล้อม

- `main` ที่ `4ed0b4e911b447cd44074a4d466d87953590e6cb` มีการแก้ค้างใน `app/lib/api.dart` และ `app/test/api_settings_test.dart` ก่อนเริ่ม SHA-256 ของทั้งสองไฟล์ตรงกับ baseline ของ SA และตรงกันหลังจบรอบ รัน test/analyze จากสำเนาไฟล์ tracked ของ working tree แล้วเติม `applicationIdSuffix = ".qa_t05"` ใน build type `debug` ของสำเนาเพื่อให้ Android แยกแพ็กเกจทดสอบ ใช้ `API_BASE_URL` และ `WIFI_API_BASE_URL` ที่ `http://127.0.0.1:18755` [แผน SA](../test-plan.md) · [baseline](../baseline.txt) · [คำสั่งและ exit code](evidence/build-commands.txt) · [SHA ของไฟล์แอป](evidence/app-working-tree.sha256) · [สถานะหลังทดสอบ](evidence/source-after.txt)
- APK `com.moneyanywhere.money_anywhere.qa_t05` รุ่น `1.0.0` build 1, SHA-256 `ACDBD013CA9F7ECA3026420497964EBF14A9C41AB475779FC81608A22C8B9479` ที่ตรวจจากไฟล์เดียวกับที่ใช้ติดตั้ง ไฟล์ APK ทดสอบในเครื่องอยู่ที่ `apk/app-debug.apk` · [ผล SHA และติดตั้ง](evidence/apk-install.txt)
- Flutter 3.50.1, Dart 3.14.0, Android SDK build-tools 36.0.0, Java 25.0.4.1, ADB 37.0.3 และ Node 24.22.1 ใช้ `sdk_gphone64_x86_64` Android 17 API 37 ขนาดปกติ 1080 × 2400 ที่ density 420 และขนาดทดสอบ 900 × 2000 หรือประมาณ 343 dp [Flutter version](evidence/flutter-version.log) · [Flutter doctor](evidence/flutter-doctor.log) · [ADB และ emulator](evidence/emulator-before.txt) · [การตั้งจอแคบ](evidence/large-text.txt)
- Backend 0.16.0 ที่เห็นใน `/v1/health` รายงาน commit `4ed0b4e` และ `provider` กับ `agent` เป็น `rules` ใช้ loopback, state แยก และสำเนา SQLite จาก repo โดย SHA ของฐานตรงกับต้นฉบับ ใช้ Android test user 10 สำหรับ manual และ user 11 สำหรับบัญชีจำลอง จบรอบแล้วกลับ Owner user 0 ลบเฉพาะ test users และ ADB reverse ของ T05 เหลือ mapping เดิม `tcp:8080 → tcp:8082` ยืนยัน `lastUpdateTime` ของแพ็กเกจเดิมตรงกับก่อนทดสอบ [health](evidence/health.json) · [SHA ฐานข้อมูล](evidence/catalogue-sha.txt) · [user 10](evidence/emulator-user.txt) · [user 11](evidence/emulator-demo-user.txt) · [หลังทดสอบ](evidence/emulator-after.txt) · [หยุด backend](evidence/backend-stop.txt)

## ผลรายกรณี

| Case ID | Requirement / P ID | คาดหวัง | ผลจริง | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T05-01 | AC-05 | Flutter test จบสำเร็จ | ผ่าน 111 กรณี exit 0 | PASS | [test](evidence/flutter-test.log) · [exit](evidence/build-commands.txt) |
| T05-02 | AC-05 | Flutter analyze จบโดยไม่มี issue | `No issues found!` exit 0 | PASS | [analyze](evidence/flutter-analyze.log) · [exit](evidence/build-commands.txt) |
| T05-03 | AC-05, REQ-11, P11 | สร้าง APK ระบุ SHA และติดตั้งบน emulator | `assembleDebug` สำเร็จและ `adb install --user 10` exit 0 ติดตั้งแพ็กเกจ QA ใน test user | PASS | [build](evidence/flutter-build.log) · [ติดตั้งและ SHA](evidence/apk-install.txt) |
| T05-04 | REQ-11, P11, Handoff UI | เปิดจาก cold start เห็นโลโก้และเข้าแท็บหลักทั้งห้าได้ | เห็นโลโก้ทางรอด เปิดหน้าแรก คุยกับ AI โอกาส แผนของฉัน และบัญชีจริงผ่านแถบล่าง | PASS | [splash](evidence/launch-frame.png) · [หน้าแรก](evidence/21-home.xml) · [แชต](evidence/04-chat-tab.xml) · [โอกาส](evidence/03-launch-catalogue.xml) · [แผน](evidence/50-persisted-plans.xml) · [บัญชี](evidence/23-account-manual.xml) |
| T05-05 | REQ-01, P02 | ข้ามบริการทั้งหมดและเริ่มด้วยตนเอง โดยไม่บันทึก persona จำลอง | เห็น 0/4 บริการ ยอมรับประกาศแล้วเข้าโอกาส บัญชีขึ้นข้ามตอนเริ่มต้นทั้งสี่ และ API โปรไฟล์หลักตอบ 404 ก่อนกรอกข้อเท็จจริง | PASS | [ก่อนเริ่ม](evidence/02-manual-ready.png) · [บัญชี](evidence/23-account-manual.xml) · [HTTP](evidence/http.jsonl) |
| T05-06 | REQ-01, REQ-07, P01 | เลือกเฉพาะ ThaID กับ SSO+ เห็นป้ายจำลอง จำชุดหลัง restart และแยกจากโปรไฟล์หลัก | แสดง 2/4 ก่อนและหลัง restart ทางรัฐกับ D-MyTax คงสถานะข้าม `POST` persona ใช้ scope onboarding เฉพาะและโปรไฟล์หลักกลับ 404 ก่อนกรอกข้อมูล | PASS | [ก่อนเริ่ม](evidence/58-demo-two-ready.xml) · [ผลประเมิน](evidence/59-demo-assessment.png) · [หลังเปิดใหม่](evidence/60-demo-accounts-reopened.xml) · [HTTP](evidence/http.jsonl) |
| T05-07 | AC-01 A, REQ-02, REQ-05, P03 | ในโหมด rules ตอบข้อมูลสิทธิ เปิด checklist กับช่องทาง และบันทึกความคืบหน้า | อายุ 60–69 ปี ได้ผลประเมิน 600 บาท/เดือน พร้อมหน่วยงานและปุ่มยืนยัน ได้ `t10` คืบหน้า 1/4 และปิดข้อมูลติดต่อแล้วคงสถานะ | PASS | [ผลจากกฎ](evidence/08-rights-outcome.xml) · [ขั้นตอน](evidence/10-rights-progress.png) · [ติดต่อ](evidence/11-rights-contact.xml) · [กลับ](evidence/12-rights-back.xml) · [API](evidence/verified-http.json) |
| T05-08 | AC-01 B, REQ-03, REQ-05, P04 | ในโหมด rules ใช้ทักษะและเขตในคำขอเพื่อแสดงงานจำลอง เปิดรายละเอียดและบันทึกแผน | ค้นทำอาหารในบางนาได้ 2 ผล mock พร้อม `search_opportunities` และ `fallback_rules` กดบันทึกที่แถว เปิด checklist กับข้อมูลติดต่อ และได้ `t16` คืบหน้า 1/4 | PASS | [แชต](evidence/13-jobs-chat.png) · [รายละเอียด](evidence/14-job-detail.xml) · [บันทึกจากแชต](evidence/15-job-save-confirm.xml) · [ติดต่อ](evidence/17-job-contact.xml) · [ความคืบหน้า](evidence/20-job-progress.xml) · [AI trace](evidence/ai-trace.jsonl) |
| T05-09 | AC-01 C, REQ-06, P08 | ผลแผนรายได้ระบุทักษะ ค่าประมาณ และสมมติฐาน | โปรไฟล์ `ทำขนม/เบเกอรี่` เป้า 5,000 บาท/เดือน ได้ไอเดีย mock 2 รายการ พร้อมช่วงรายได้และสมมติฐานต้นทุนหรือจำนวนวันขาย | PASS | [โปรไฟล์](evidence/24-skill-profile.xml) · [ผลประมาณการ](evidence/26-skill-income-result.png) · [API](evidence/verified-http.json) |
| T05-10 | AC-01 C, REQ-05 | เปิดไอเดียรายได้จากทักษะเพื่อดูขั้นตอน บันทึกแผนและความคืบหน้า | การ์ดทำขนมขายออนไลน์มีสถานะกดได้ กดสองครั้งแล้วยังคงหน้าแผนรายได้ เปิด checklist หรือบันทึกไอเดียไม่ได้ | FAIL | [ผล](evidence/26-skill-income-result.xml) · [กดซ้ำ](evidence/28-skill-idea-repeat.png) · [API](evidence/verified-http.json) |
| T05-11 | REQ-04, P06 | รายการงานจำลองบางนามี 60 รายการ เปิด Info และย้อนกลับโดยจำตัวกรอง `GET` มีหมุดรวมเขต 60 | Android แสดง 60 รายการ เปิดเจาะจงงานบริการลูกค้าแล้วกลับมาที่บางนา หมวดงาน และตำแหน่งรายการเดิม API คืนหมุดรวมหนึ่งหมุดนับ 60 | PASS | [รายการ](evidence/46-narrow-job-bangna.xml) · [รายละเอียด](evidence/47-narrow-job-detail.xml) · [กลับ](evidence/49-catalogue-back.xml) · [HTTP หมุด](evidence/p06-http.json) |
| T05-12 | REQ-11, P11, Plan Info AC-13/17 | จอแคบและเปิดตัวอักษรใหญ่ยังใช้แท็บ อ่านแผน กดบันทึก เปิดติดต่อ และย้อนกลับได้ | ที่ประมาณ 343 dp เปิดแผนและข้อมูลติดต่อได้ ป้ายหมวด สถานะ ชื่อ และ 1/4 อ่านได้ แท็บแผนขึ้นสองบรรทัด กดบันทึกงานอีกชิ้นได้และกลับเข้ารายการเดิม | PASS | [รายการแผน](evidence/35-narrow-large-plans-ready.png) · [รายละเอียด](evidence/31-narrow-large-job.xml) · [ติดต่อ](evidence/32-narrow-large-contact.png) · [บันทึก](evidence/48-narrow-job-saved.png) · [กลับ](evidence/49-catalogue-back.xml) |
| T05-13 | REQ-05, P07 | ปิดและเปิดแอปใหม่แล้วยังคงรายการและความคืบหน้าที่แสดง | user 10 เห็น 3 แผนหลัง cold restart สองแผนที่ทำขั้นแล้วคง 1/4 งานที่เพิ่งบันทึกคง 0/4 ตรงกับ `doneCount` ใน state | PASS | [restart](evidence/restart-main.txt) · [รายการ](evidence/50-persisted-plans.xml) · [state](evidence/state-summary.json) |
| T05-14 | REQ-11, P11, Plan Info AC-17 | TalkBack เปิดจริง โฟกัสได้ และเข้าหน้าแผนกับข้อมูลติดต่อได้ | TalkBack 17.0.0 bind เป็นบริการ `FEEDBACK_SPOKEN` มีกรอบโฟกัสจริง เปิดแผนและ Contact ได้ขณะเปิดบริการ | PASS | [บริการ](evidence/talkback-bound.txt) · [โฟกัสแผน](evidence/37-talkback-swipe1.png) · [เปิดแผน](evidence/40-talkback-job-open.png) · [เปิดติดต่อ](evidence/42-talkback-contact.png) |
| T05-15 | REQ-11, P11, Plan Info AC-11 | หลัง Android Back จาก Contact โฟกัสกลับปุ่มที่เปิด Contact | กลับถึงแผนเดิมและ 1/4 คงเดิม กรอบ TalkBack ไปที่ปุ่ม Back ด้านบนทั้งสองครั้ง | FAIL | [กลับครั้งแรก](evidence/43-talkback-back.png) · [เปิดซ้ำ](evidence/44-talkback-contact-repeat.png) · [กลับครั้งที่สอง](evidence/45-talkback-back-repeat.png) |
| T05-16 | REQ-05, REQ-09, Plan Info AC-11 | ปุ่ม **เลิกทำ** ที่ยังแสดงหลังกลับหน้าแผนจะย้อนความคืบหน้า | กดแล้วคง 1/4 มี `setState() called after dispose()` และ API events เหลือ `complete_step` ที่ `undone: false` | FAIL | [ปุ่มหลังกลับ](evidence/64-undo-snackbar-on-list.png) · [หลังกด](evidence/65-undo-still-done.xml) · [logcat](evidence/undo-repro-logcat.txt) · [API](evidence/verified-http.json) |
| T05-17 | REQ-04, REQ-05, P11 | กดเปิดรายละเอียดงานตัวอย่างจาก Contact และดูหน้าปลายทาง | Intent เปิด Chrome แล้วหยุดที่การตั้งค่าครั้งแรกของ test user จึงตรวจหน้าเว็บปลายทางไม่ได้ กดย้อนกลับถึงแอปได้ | BLOCKED | [หน้าติดต่อ](evidence/17-job-contact.xml) · [Activity](evidence/job-contact-browser.txt) · [Chrome first run](evidence/19-job-browser-fre.png) · [กลับแอป](evidence/20-job-progress.xml) |
| T05-18 | AC-01, AC-02, AC-05, P04 | สาธิต end-to-end ผ่าน live model บน Android ทั้งสามเส้นทาง | รอบ Android ใช้ rules ตามแผน T05 และมี trace ระบุโหมดจริง งาน provider อยู่ใน T02 | NOT RUN | [health](evidence/health.json) · [AI trace](evidence/ai-trace.jsonl) · [แผน SA](../test-plan.md) |
| T05-19 | REQ-11, P11 | ตรวจบนมือถือ Android จริง | อุปกรณ์ที่ ADB พบและใช้ทดสอบมี emulator เครื่องเดียว | NOT RUN | [ADB devices](evidence/emulator-before.txt) |
| T05-20 | REQ-11, P11 | ทดสอบภาพผ่าน HDMI บนชุดเวที | รอบนี้ใช้ภาพจาก emulator | NOT RUN | [แผน SA](../test-plan.md) · [เครื่องที่ใช้](evidence/emulator-before.txt) |
| T05-21 | REQ-11, P11 | ซ้อมพร้อมสไลด์ 7 นาที ตอบคำถาม 2 นาที และระบบทำงานถึง 10 นาที | รันกรณี QA แบบแยกทีละเส้นทาง | NOT RUN | [แผน SA](../test-plan.md) · [คำสั่งและ runtime](evidence/build-commands.txt) |
| T05-22 | AC-05, REQ-11, P11 | เปรียบเทียบ SHA ของ APK ที่ส่งงานและ API เวที | ยืนยันได้เฉพาะ APK ทดสอบที่มี suffix และ backend ในเครื่องของรอบนี้ | NOT RUN | [APK ที่ติดตั้ง](evidence/apk-install.txt) · [commit ของ API](evidence/health.json) |

## Issue ที่ทำซ้ำได้

### T05-10 กดไอเดียรายได้จากทักษะแล้วไม่มีขั้นตอนต่อ · Major

1. ใน **บัญชี → โปรไฟล์ → แก้ไขโปรไฟล์** เพิ่มทักษะ **ทำขนม/เบเกอรี่** แล้วบันทึก
2. เปิด **บัญชี → แผนรายได้** ระบุ `5000` และแตะ **วางแผน**
3. แตะการ์ด **ทำขนมขายออนไลน์และฝากร้านในชุมชน** แล้วแตะซ้ำ

คาดว่าจะเปิดรายละเอียดพร้อม checklist และทางบันทึกแผนตาม MVP เส้นทาง C ผลจริงคือการ์ดปรากฏเป็นปุ่มที่กดได้ใน UI dump แต่ยังอยู่จอเดิมทั้งสองครั้ง `GET /v1/plans/goal?target=5000` ตอบ 200 พร้อม `action.type = idea` และ `id = idea_snack` จึงยืนยันได้ว่าข้อเสนอจาก API มาถึงแล้ว ผู้ใช้เดินต่อจากการ์ดเพื่อสร้างหรือบันทึกความคืบหน้าของไอเดียนี้ไม่ได้ [โปรไฟล์](evidence/24-skill-profile.xml) · [ก่อนกด](evidence/26-skill-income-result.xml) · [กดครั้งแรก](evidence/27-skill-idea.xml) · [กดซ้ำ](evidence/28-skill-idea-repeat.xml) · [API](evidence/verified-http.json)

### T05-15 TalkBack คืนโฟกัสไปปุ่ม Back หลังปิดข้อมูลติดต่อ · Medium

1. เปิด TalkBack ใน test user และเปิดแผน **พนักงานเตรียมอาหาร · เขตบางนา**
2. เปิด **ข้อมูลติดต่อ** แล้วกด Android Back ทำซ้ำสองรอบ

คาดว่าโฟกัสกลับ **ข้อมูลติดต่อ** ตาม Plan Info AC-11 ผลจริงกลับแผนเดิมและคงความคืบหน้า แต่กรอบโฟกัส TalkBack อยู่ที่ปุ่ม Back บนหัวจอทั้งสองรอบ ผู้ใช้ต้องเลื่อนโฟกัสกลับไปหาตำแหน่งเดิม [ก่อนปิด](evidence/42-talkback-contact.png) · [กลับครั้งแรก](evidence/43-talkback-back.png) · [กลับครั้งที่สอง](evidence/45-talkback-back-repeat.png)

### T05-16 ปุ่มเลิกทำหลังออกจากรายละเอียดแผนย้อนขั้นไม่ได้ · Medium

1. บันทึกและเปิดแผน **สอบถามเบี้ยยังชีพผู้สูงอายุ · เขตปทุมวัน** ที่ 0/4
2. เลื่อนไปที่ checklist แล้วกด **ทำขั้นนี้เสร็จแล้ว** เห็น 1/4 และ snackbar **เลิกทำ**
3. กด Android Back กลับ **แผนของฉัน** แล้วกด **เลิกทำ** ที่ยังแสดงอยู่

คาดว่าปุ่มที่เปิดให้กดจะย้อนขั้นกลับ 0/4 ผลจริงคง 1/4 และ `GET /v1/tasks/t2/events` คืน `complete_step` ที่ `undone: false` เวลา 14:18:21 น. logcat รายงาน `setState() called after dispose()` ที่ `TaskScreen._event` จาก `SnackBarAction` ข้อผิดพลาดชนิดเดียวกันปรากฏใน logcat ของ user 10 ด้วย [ทำขั้น](evidence/63-undo-step-done.xml) · [ปุ่มหลังกดย้อน](evidence/64-undo-snackbar-on-list.png) · [หลังเลิกทำ](evidence/65-undo-still-done.xml) · [logcat ครั้งแรก](evidence/app-diagnostics.txt) · [logcat ทำซ้ำ](evidence/undo-repro-logcat.txt) · [API events](evidence/verified-http.json)

## ข้อจำกัดการตรวจรับ

- รูปแบบ demo และ rules ทำให้ตรวจพฤติกรรมบน Android และการเปลี่ยน state ได้ เส้นทาง A ใช้ `guarded` กับ `get_money_route` และเส้นทาง B ใช้ `fallback_rules` กับ `search_opportunities` เส้นทาง C ใช้ผลคำนวณจาก API การผ่านย่อยจึงยังไม่ครบ AC-01 ที่รวม meaningful AI ครบสามเส้นทาง และหลักฐาน build/install ยังไม่ครบ AC-05 ที่รวม live E2E [AI trace](evidence/ai-trace.jsonl) · [API](evidence/verified-http.json)
- ผล P11 ฝั่ง emulator ครอบคลุมตัวอักษรใหญ่ จอจำลองแคบ แท็บ บันทึก Contact และ Back ตรวจ TalkBack จากบริการที่ bind และกรอบโฟกัสบนจอ คุณภาพเสียงอ่านภาษาไทยยังไม่ได้ตรวจ REQ-11/P11 ทั้งชุดยังขาดอุปกรณ์จริง HDMI การซ้อมพร้อมสไลด์และ Q&A และ SHA ของงานส่ง [TalkBack](evidence/talkback-bound.txt) · [แผน SA](../test-plan.md)
- เมื่อสลับไป user 11 การจับจอผิดรูปและ `uiautomator` คืน exit 137 ชั่วคราว จากนั้นพบว่า emulator หลับ ปลุกจอและปลดล็อก test user แล้วเก็บภาพและ XML ของ flow บัญชีจำลองได้ครบ ช่วงก่อนตั้งค่า Android test user เสร็จมีแถบระบบบังขอบล่าง จึงตรวจตำแหน่งแท็บบนจอแคบอีกครั้งหลังระบบจัดพื้นที่แถบนำทางแล้ว [สถานะ emulator](evidence/demo-status.txt) · [ผล dump](evidence/demo-uiautomator.txt) · [แท็บหลังตั้งค่า](evidence/35-narrow-large-plans-ready.png) · [บัญชีจำลอง](evidence/60-demo-accounts-reopened.png)
- หลักฐาน HTTP เก็บเฉพาะ path, สถานะ, alias ของ device และฟิลด์ที่ใช้ตรวจ ส่วน state เก็บ `doneCount` และชนิด event โดยไม่เผย device ID หรือค่าข้อเท็จจริงเต็ม จับ logcat เฉพาะ PID ของแอป QA และปิดบัง URL ของ Dart VM service [HTTP](evidence/http.jsonl) · [state](evidence/state-summary.json) · [logcat](evidence/app-diagnostics.txt)
- การตรวจอัตโนมัติของเครื่องปฏิเสธคำสั่งลบไดเรกทอรีชั่วคราวแบบ recursive ด้วย `blocked by policy` จึงยังมีสำเนา build ใน `D:/ma-t05-25816` คีย์บอร์ดทดสอบใน `D:/ma-t05-ime-14908` และ state จำลองใน `D:/ma-t05-backend-18755` โปรเซส backend หยุดแล้วและพอร์ต 18755 ไม่มี listener [ตรวจหลังหยุด backend](evidence/backend-stop.txt)

## รันซ้ำ

จากราก repo ใน PowerShell กำหนดพอร์ตว่างและใช้โฟลเดอร์ใหม่สำหรับแต่ละรอบ ตัวอย่างใช้ `18755` และโปรเซส backend แยกหนึ่งหน้าต่าง สคริปต์ build ใช้เครื่องมือ ADB/Flutter ที่ระบุข้างต้น ตั้ง `PUB_CACHE` ไว้ไดรฟ์ D และใช้ Gradle cache ของเครื่อง

```powershell
$qa = 'docs/test-results/2026-11-29/T05-android'
node "$qa/mock-backend.cjs" 18755 D:/ma-t05-backend-rerun
```

จากอีกหน้าต่าง PowerShell

```powershell
$qa = 'docs/test-results/2026-11-29/T05-android'
pwsh -NoProfile -File "$qa/build-test.ps1" -Port 18755 `
  -EvidenceDir D:/ma-t05-rerun-evidence -ApkOutput D:/ma-t05-rerun-evidence/app-debug.apk
$adb = 'D:/Android/Sdk/platform-tools/adb.exe'
& $adb -s emulator-5554 shell am get-current-user
& $adb -s emulator-5554 shell pm create-user --ephemeral MA-QA-T05-rerun
# ใช้หมายเลขผู้ใช้ที่เพิ่งสร้างและจดหมายเลขผู้ใช้เดิมก่อนสลับ
$qaUser = Read-Host 'ID ของ test user ที่เพิ่งสร้าง'
& $adb -s emulator-5554 shell am start-user -w $qaUser
& $adb -s emulator-5554 shell am switch-user $qaUser
& $adb -s emulator-5554 reverse tcp:18755 tcp:18755
& $adb -s emulator-5554 install --user $qaUser D:/ma-t05-rerun-evidence/app-debug.apk
python "$qa/ui.py" start $qaUser
python "$qa/ui.py" show
```

เดินตามอินพุตในตารางและลำดับรันด้านล่าง ใช้ `ui.py click '<ข้อความ>'` หาองค์ประกอบตาม XML หรือ `tap x y` ส่งการแตะจริง คำสั่ง `cap <ชื่อใหม่>` จับคู่ PNG กับ XML ในโฟลเดอร์ evidence ใช้ชื่อใหม่เพื่อเก็บหลักฐานรอบนี้ สำหรับข้อความไทยใช้คีย์บอร์ดปกติหรือ [คีย์บอร์ด QA](qa-ime/build.ps1) ใน test user แล้วส่ง `ui.py type <user> "ข้อความไทย"` เข้า field ที่เลือก ส่วน TalkBack ใช้ `ui.py screen` เพื่อจับภาพโดยไม่ปิดบริการชั่วคราวผ่าน UIAutomator

- เส้นทาง A · ข้ามบริการทั้งหมด → **คุยกับ AI** → `เช็กสิทธิเบี้ยผู้สูงอายุ` → อายุ `60-69` → มีสัญชาติไทย → `บางนา` → ไม่ได้รับบำนาญจากรัฐ → ยังไม่ได้รับเบี้ย → ยืนยัน → เปิดแผน → ทำขั้น → ติดต่อ → Back
- เส้นทาง B · เริ่มแชตใหม่ → `ช่วยหางานที่ใช้ทักษะทำอาหาร ทำได้หลังเลิกงานในบางนา` → ดูรายละเอียดแถวแรก → Back → บันทึกเข้าแผน → เปิดแผน → ติดต่อและทำขั้น สำหรับการกรองในแท็บโอกาส เลือก **หางาน → เขตบางนา**
- เส้นทาง C · แก้โปรไฟล์เพิ่ม **ทำขนม/เบเกอรี่** → เปิด **แผนรายได้** → วางแผนที่ `5000` → เปิดการ์ด **ทำขนมขายออนไลน์และฝากร้านในชุมชน** สองครั้ง
- P01 · ใช้ test user ใหม่ เชื่อม ThaID กับ SSO+ และข้ามสองบัญชีที่เหลือ → เริ่มใช้งาน → ปิดและเปิดเฉพาะแพ็กเกจ QA → ตรวจแท็บ **บัญชี**

ส่งออกหลักฐานจาก state จำลองด้วย `node "$qa/export-evidence.cjs" D:/ma-t05-backend-rerun http://127.0.0.1:18755` หลังสำรองชุด evidence เดิม เมื่อจบให้คืนขนาดหน้าจอและ user เดิม ลบเฉพาะ test user และ reverse ที่สร้างในรอบนั้น แล้วหยุด Node ที่เปิดไว้สำหรับรอบนั้น [สคริปต์ build](build-test.ps1) · [backend](mock-backend.cjs) · [คำสั่ง UI](ui.py) · [ส่งออกหลักฐาน](export-evidence.cjs)
