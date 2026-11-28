# ทางรอด · เปิดชุดตั้งต้นวันแข่ง

ใช้ Node.js 24 และ Flutter 3.50.1 ตามเครื่องที่ซ้อม ชุดนี้มี scaffold ที่รันได้จากไฟล์ใน archive และเป้าหมายตรวจรับสำหรับโค้ดที่ทีมจะสร้างใน Kiro

1. วันแข่งหลัง 09:45 น. แตก ZIP ลงโฟลเดอร์ใหม่ เปิด `event-brief.md` และบันทึกโจทย์ที่ผู้จัดประกาศ จากนั้นสร้าง GitHub repo ใหม่สำหรับส่งงาน
2. จากรากโฟลเดอร์ เปิด API ด้วย `node contracts/starter-server.cjs` ค่าเริ่มต้นคือ `http://127.0.0.1:8080` และใช้สำเนา SQLite แยกใน `contracts/.data/` ทุกครั้ง เปลี่ยน port ด้วยตัวแปร `PORT`
3. เปิดอีก terminal แล้วรัน `node docs/competition/skillwar/check-event-api.cjs http://127.0.0.1:8080 --starter` เพื่อยืนยัน health, consent และรายการบางนาจาก SQLite
4. เข้า `app/` แล้วรัน `flutter pub get`, `flutter analyze` และ `flutter test` ใช้ Android Emulator กับ `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080` หรือมือถือ USB กับ `adb reverse tcp:8080 tcp:8080` แล้ว `flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8080`
5. เปิด [พรอมต์วันแข่ง](docs/competition/skillwar/event-day-ai-brief.md) ใน Kiro แล้วทำเส้นแชตค้นงานและบันทึกแผนก่อน เมื่อกำหนด provider และทำเส้นทางหลักแล้ว ให้รัน `node docs/competition/skillwar/check-event-api.cjs http://127.0.0.1:8080 --require-live` และซ้อมเคสใน [รายการ QA](docs/competition/skillwar/qa-scenarios.json) บน Android

API ตั้งต้นรองรับ health, app-config, taxonomies, privacy notice, consent, ค้น catalogue พร้อมหน้าต้นทาง mock และ preview สิทธิแบบไม่เก็บข้อมูล ใช้ `contracts/starter-server.cjs` เป็น entrypoint หรือปรับตามที่ทีมบันทึกในโจทย์วันแข่ง เก็บ consent ของ scaffold ใน memory แยกตาม device ระหว่างรัน Flutter shell มีแถบหลักและสถานะเชื่อมต่อ ส่วน provider, แชต, UI ผลค้น, API แผนและ confirm/retry เป็นเกณฑ์งาน Kiro ตามพรอมต์

ในการส่งงาน ให้ใช้ `STARTER-INVENTORY.json` ระบุไฟล์เริ่มต้น ไฟล์ SQLite, demo personas และ fixtures ในกลุ่ม `mock-inputs` เป็นข้อมูลที่ทีมเตรียมไว้ แสดง `DEMO / MOCK` กับผลที่อิงข้อมูลนั้นและแจ้งกรรมการ เก็บ `api-examples.json` ไว้ตรวจรูปร่าง response คำนวณผล AI จากอินพุตและ tool ในการรันจริง

จดผลจริงใน [เช็กลิสต์พร้อมขึ้นเวที](docs/competition/skillwar/stage-checklist.md) และใช้ [คู่มือวันแข่ง](docs/competition/skillwar/event-runbook.md) สำหรับเวลาส่ง, บทสาธิต, Android, เด็ค และวิดีโอสำรอง
