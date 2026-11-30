# ทางรอด · เปิดชุดตั้งต้นวันแข่ง

ใช้ Node.js 24 และ Flutter 3.50.1 ตามเครื่องที่ซ้อม ชุดนี้มี scaffold ที่รันได้จากไฟล์ใน archive และเป้าหมายตรวจรับสำหรับโค้ดที่ทีมจะสร้างใน Kiro

1. วันแข่งหลัง 09:45 น. แตก ZIP ลงโฟลเดอร์ใหม่ เปิด `event-brief.md` แล้วบันทึกโจทย์ที่ผู้จัดประกาศ สร้าง GitHub repo ใหม่ และใช้ `git init -b main` ในโฟลเดอร์ที่แตก ZIP
2. จากรากโฟลเดอร์ เปิด API ด้วย `node contracts/starter-server.cjs` ค่าเริ่มต้นคือ `http://127.0.0.1:8080` และใช้สำเนา SQLite แยกใน `contracts/.data/` ทุกครั้ง เปลี่ยน port ด้วยตัวแปร `PORT`
3. เปิดอีก terminal แล้วรัน `node docs/competition/skillwar/check-event-api.cjs http://127.0.0.1:8080 --starter` เพื่อยืนยัน health, consent และรายการบางนาจาก SQLite
4. เข้า `app/` แล้วรัน `flutter pub get`, `flutter analyze` และ `flutter test` ใช้ Android Emulator กับ `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080` หรือมือถือ USB กับ `adb reverse tcp:8080 tcp:8080` แล้ว `flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8080`
5. เลือก agent `aidlc` ใน Kiro IDE หรือใช้ `kiro-cli --v3` แล้วเปิด [พรอมต์วันแข่ง](Money-Anywhere-Event-Prompts.md) แล้วทำเส้นแม่มีนบุรีตั้งแต่ consent ถึงสิทธิ งาน การยืนยัน และ Home ตามข้อตกลงและเช็กลิสต์ร่วมก่อน เมื่อกำหนด provider และทำเส้นทางหลักแล้ว ให้รัน `node docs/competition/skillwar/check-event-api.cjs http://127.0.0.1:8080 --require-live` และซ้อมเคสใน [รายการ QA](docs/competition/skillwar/qa-scenarios.json) บน Android

ก่อนแข่งให้ซ้อมในโฟลเดอร์ทิ้ง ใช้ `node preflight-event.cjs` ทันทีหลังแตก ZIP เพื่อตรวจไฟล์, เครื่องมือ และ `aidlc doctor --offline` ชุดนี้มีไฟล์โปรเจกต์ AI-DLC 2.11.4 เครื่องของแต่ละคนต้องมีคำสั่ง `aidlc` ใน PATH และเปิด Kiro ได้อยู่แล้ว ถ้า file hashes เปลี่ยนหลังเริ่มพัฒนา ให้ใช้ `aidlc doctor --offline` โดยตรง

อ่าน [แผนวันแข่งสำหรับทีม](Money-Anywhere-Competition-Playbook.html) สำหรับบทบาททั้งสี่และจุดตัดเวลา

API ตั้งต้นรองรับ health, app-config, taxonomies, privacy notice, consent, ค้น catalogue พร้อมหน้าต้นทาง mock และ preview สิทธิแบบไม่เก็บข้อมูล ใช้ `contracts/starter-server.cjs` เป็น entrypoint หรือปรับตามที่ทีมบันทึกในโจทย์วันแข่ง เก็บ consent ของ scaffold ใน memory แยกตาม device ระหว่างรัน Flutter shell มีแถบหลักและสถานะเชื่อมต่อ ส่วน provider, แชต, UI ผลค้น, API แผนและ confirm/retry เป็นเกณฑ์งาน Kiro ตามพรอมต์

ในการส่งงาน ให้ใช้ `STARTER-INVENTORY.json` ระบุไฟล์เริ่มต้น ไฟล์ SQLite, demo personas และ fixtures ในกลุ่ม `mock-inputs` เป็นข้อมูลที่ทีมเตรียมไว้ แสดง `DEMO / MOCK` กับผลที่อิงข้อมูลนั้นและแจ้งกรรมการ เก็บ `api-examples.json` ไว้ตรวจรูปร่าง response คำนวณผล AI จากอินพุตและ tool ในการรันจริง

เคสพิชแม่มีนบุรีอยู่ใน `contracts/fixtures/minburi-pitch-demo.json` เป็นข้อมูลสมมติ รายการช่วยเหลือสองรายการแสดงยอดรอตรวจและไม่ยืนยันสิทธิ Starter แสดงได้ผ่าน money preview แต่ยังไม่ได้เชื่อมตัวละครกับ ThaID จำลอง แชต การ์ดสิทธิ หรือการกรองงานตามพิช ให้ P1–P3 ทำและทดสอบเส้นนี้ใน Kiro ตาม [พรอมต์วันแข่ง](Money-Anywhere-Event-Prompts.md) อย่าใช้ข้อความตอบสำเร็จรูปเป็นผล AI

ดูสถานะและงานที่ยังต้องทดสอบใน [เคสพิชแม่มีนบุรี](docs/competition/skillwar/pitch-minburi-status.md)

ฐาน `docs/entities/database-script/demo/bangkok-services.db` มี 25 รายการอ้างอิงสิทธิและบริการในกรุงเทพฯ จากการค้นวันที่ 27 พ.ย. 2569 เรียก `GET /v1/bangkok-services` พร้อม `X-Device-Id` เพื่อดูรายการหรือใส่ `query` ค้นคำสั้น ๆ ข้อมูลนี้ไม่ใช่สิทธิรายบุคคล เงินกู้เป็นหนี้ และต้องตรวจเงื่อนไขปัจจุบันกับหน่วยงาน

จดผลจริงใน [เช็กลิสต์พร้อมขึ้นเวที](docs/competition/skillwar/stage-checklist.md) และใช้ [คู่มือวันแข่ง](docs/competition/skillwar/event-runbook.md) สำหรับเวลาส่ง, บทสาธิต, Android, เด็ค และวิดีโอสำรอง

ก่อนแยก branch ให้ P1–P3 อ่านลำดับเอกสาร จุดเชื่อม และเช็กลิสต์แม่มีนบุรีใน [พรอมต์วันแข่ง](Money-Anywhere-Event-Prompts.md) ร่วมกัน ใช้ `full-score-spec.md` เป็นข้อมูลอ้างอิงย้อนหลัง ไม่ใช่ผลทดสอบของ build วันแข่ง
