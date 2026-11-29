# ทางรอด Android starter

เปิดจากไดเรกทอรี `app` ในชุดตั้งต้น Flutter 3.50.1 และ Dart 3.14.0 ใช้ต่อได้จากการซ้อมเดิม

## ตรวจและเปิดบนโทรศัพท์

```powershell
flutter pub get
flutter analyze
flutter test
adb reverse tcp:8080 tcp:8080
flutter run --debug
```

เปิด API ที่พอร์ต 8080 ก่อนกด **ตรวจการเชื่อมต่อ** หน้าแรกอ่านสถานะจาก `GET /v1/health` โดยตรง

สำหรับ Android Emulator ใช้ `flutter run --debug --dart-define=API_BASE_URL=http://10.0.2.2:8080` ถ้าทดสอบข้าม Wi-Fi ให้แทนที่ URL ด้วย IP ของเครื่องที่เปิด API โหมด debug รองรับ HTTP ส่วน build อื่นให้ใช้ HTTPS

ต่อหน้าจอและ flow ตาม `event-brief.md` บน repo วันแข่ง ตัว shell มีแท็บหน้าแรก โอกาส แผนของฉัน และบัญชี เพิ่มแท็บ AI เมื่อเชื่อมแชตเข้ากับ backend `lib/api.dart` มี JSON client, timeout และ device ID ต่อการติดตั้ง
