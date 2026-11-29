# ผลทดสอบซ้ำทางรอดกับ API Server บน LAN

รอบวันที่ 29 พฤศจิกายน 2569 หลังต่อ VPN กลับมา **ผ่านบน APK ที่ต่อ LAN 8 ประเด็น พบอาการเดิม 0 ประเด็นจากเคสที่รันครบ และติดขัด 4 ประเด็นสำหรับการตรวจบน LAN** ทั้ง 4 ประเด็นที่ติดขัดผ่านชุด SQLite ในสภาพแวดล้อมแยกจาก working tree ที่ HEAD `8d47c5a` สถานะบน LAN ยังต้องยืนยันกับฐานทดสอบจากชุด deploy เดียวกัน [แผนทดสอบซ้ำ](../dev-remediation/app-api-retest-plan.md) · [ผลตรวจหลักฐานรายประเด็น](evidence/verified-results.json)

## APK และ API ที่ใช้

- ติดตั้ง release APK ทางรอด 1.0.0 build 1, package `com.moneyanywhere.money_anywhere` บน Emulator แยก Android API 36 ใช้ SHA-256 `54DB5C9C8E082E775889729E59BADF5428829DB717A08B9B4F221002A158D69B` hash ของ APK ที่ติดตั้งตรงกับไฟล์ใน workspace [ติดตั้งและ checksum บนเครื่องทดสอบ](evidence/apk-install.txt) · [สภาพแวดล้อมทดสอบ](evidence/environment.txt)
- APK ใช้ `http://172.17.40.29:8080` จริง บันทึก HTTP จาก Emulator 150 คำขอถึงปลายทางนี้ มี request ID ครบตามหลักฐานที่คัดไว้ `GET /v1/plans/ideas/idea_snack` ตอบ HTTP 200 พร้อม 4 ขั้นตอน API รายงาน `0.17.0`, `commit: unknown`, โหมด DEMO และ AI `rules` [ค่า server ใน APP](evidence/04-current-server.png) · [Health หลังต่อ VPN](evidence/lan-health-restored.json) · [HTTP จาก APK](evidence/android-http.jsonl)
- ระหว่างรันครั้งแรก Windows เชื่อม TCP ไปที่พอร์ต 8080 หมดเวลา และ APK แสดง «ต่อ server ไม่ได้» เมื่อผู้ใช้ต่อ VPN กลับมา Windows ได้ health `ok` และ APK โหลดข้อมูลจาก LAN ได้ การทดสอบหลังจากนั้นใช้ปลายทางเดิม [ผล Windows ช่วงขาดการเชื่อมต่อ](evidence/windows-lan-health.txt) · [ภาพ APP กดลองใหม่ก่อนต่อ VPN](evidence/07-lan-after-retry.png) · [ภาพหลังต่อ VPN](evidence/09-onboarding-done.png)

## ผลทดสอบ 12 ประเด็น

| Issue | สถานะ | ผลจริงและหลักฐาน |
| --- | --- | --- |
| T05-10 บันทึกไอเดียรายได้ | **PASS · APK + LAN** | เปิดไอเดียทำขนมพร้อม checklist 4 ขั้นและบันทึกผ่าน APP ได้แผน `t2` เมื่อทดสอบบันทึกซ้ำกับ scope เดิมได้ ID เดิม หลังปิดและเปิด APP ใหม่ยังเห็นแผนเดียวที่ `1/4` [หน้ารายละเอียด](evidence/11-idea-detail.png) · [แผนหลังเปิดใหม่](evidence/14-idea-after-reopen.png) · [HTTP ยืนยัน ID และจำนวนแผน](evidence/app-task-audit.json) |
| T04-ISSUE-01 ยอดขาดรายได้ | **PASS · APK + LAN** | ทั้งหน้าแผนและแชตแสดงส่วนขาด 2,000 บาทจากช่วงต่ำเมื่อเป้า 5,000 บาทและช่วงสุทธิ 3,000–7,000 บาท แชตแสดงฐานประมาณการ 20 กล่องต่อสัปดาห์ ตรวจเงื่อนไขเป้า 3,000 และ 8,000 บาทผ่าน LAN API ด้วย [หน้าแผน](evidence/10-goal-view.png) · [แชต](evidence/16-goal-chat.png) · [ผล API สามเป้า](evidence/lan-api-retest.json) |
| T05-16 เลิกทำหลัง Back | **PASS · APK + LAN** | ทำขั้นที่สองแล้วกด Back ขณะข้อความยืนยันยังเปิด ปุ่ม **เลิกทำ** คืนความคืบหน้าจาก `2/4` เป็น `1/4` ประวัติ API มี event `undo` และขั้นที่สองเป็น `undone: true` ตรวจ logcat ของ APK แล้วไม่พบ exception ตามเคสเดิม [ผลใน APP](evidence/15-undo-after-back.png) · [ประวัติ API](evidence/app-task-audit.json) · [ผล logcat](evidence/app-logcat-undo.json) |
| T05-15 TalkBack หลังปิด Contact | **PASS · APK + LAN** | เปิด Contact และกด Android Back สองรอบที่ยืนยันว่าแผ่น Contact เปิดอยู่ กรอบโฟกัสกลับปุ่ม **ข้อมูลติดต่อ** ทั้งสองครั้ง แผนคงที่ `1/4` [ก่อน Back ครั้งแรก](evidence/28-talkback-contact-open.png) · [หลัง Back ครั้งแรก](evidence/29-talkback-back-first.png) · [ก่อน Back ครั้งที่สอง](evidence/33-talkback-second-open.png) · [หลัง Back ครั้งที่สอง](evidence/34-talkback-second-back.png) · [TalkBack service](evidence/talkback-bound.txt) |
| T02-10 งานหลังเลิกงาน | **PASS · APK + LAN** | ข้อความ «หลังเลิกงาน» ส่งผลให้ API ใช้ `shift: evening` และรายการใน APP แจ้งให้ตรวจเวลางานเมื่อประกาศไม่ระบุกะ [ภาพแชต](evidence/17-after-work.png) · [HTTP](evidence/android-http.jsonl) |
| T02-13 เปลี่ยนประเภทงาน | **PASS · APK + LAN** | คำขอเปลี่ยนจากงานทำอาหารไปเป็นงานธุรการช่วงเช้าในคลองสาน แสดงเจ้าหน้าที่ธุรการสำนักงานทั้งในบทสนทนาเดิมและบทสนทนาใหม่ ตัวกรองทำอาหารหายจากคำขอบริบทใหม่ [แชตเดิม](evidence/20-job-type-changed.png) · [แชตใหม่](evidence/21-job-type-fresh.png) · [HTTP](evidence/android-http.jsonl) |
| T02-14 ผลค้นว่างและขยายพื้นที่ | **PASS · APK + LAN** | APP แสดงเขตบางนา ทักษะทำอาหาร และช่วงเย็นหรือหลังเลิกงานเมื่อผลว่าง เมื่อกด **ค้นทั้งกรุงเทพฯ** API ยกตัวกรองเขตและคงทักษะกับช่วงเวลา [ผลว่าง](evidence/18-empty-with-filters.png) · [หลังขยาย](evidence/19-explicit-widening.png) · [HTTP](evidence/android-http.jsonl) |
| T02-15 คำเตือนค่ามัดจำ | **PASS · APK + LAN** | LAN ตอบ `guard.kind: scam` และ `aiStatus: fallback_rules` พร้อมคำเตือนค่ามัดจำที่ APP แสดงก่อนรายการทางเลือก [ภาพคำเตือน](evidence/23-scam-warning-top.png) · [HTTP](evidence/android-http.jsonl) |
| T03-I-01 ข้อมูลติดต่อส่วนตัวในประกาศ | **BLOCKED · LAN / PASS · ฐานแยก** | การนำเข้าข้อมูลสมมติบน SQLite แยกตัดอีเมลจากข้อความประกาศทั้งใน DB และ API รายละเอียดตามเคส T03-10 การตรวจรับบน LAN ต้องใช้ provider ทดสอบแยก [ผล SQLite และ HTTP](evidence/targeted-http.json) |
| T03-I-02 ตรวจลิงก์ใน SQLite | **BLOCKED · LAN / PASS · ฐานแยก** | ชุดแยกยืนยัน 404/410 เป็น broken และหายจากผลค้น ส่วน 403/405/timeout เป็น unknown และยังแสดง การตรวจบน LAN ต้องสั่งรอบตรวจลิงก์กับต้นทางทดสอบที่ควบคุมผลตอบกลับได้ [T03-11 และ T03-12](evidence/targeted-http.json) |
| T03-I-03 ประกาศซ้ำต่างแหล่ง | **BLOCKED · LAN / PASS · ฐานแยก** | ชุดแยกยืนยัน URL ต่างกันแสดงแยก และ URL เดียวกันแสดงหนึ่งผลพร้อมที่มาสองแหล่ง ต้องนำเข้าคู่ประกาศควบคุมใน provider ทดสอบจากชุด deploy เดียวกันเพื่อปิดผลบน LAN [T03-13 และ T03-25](evidence/targeted-http.json) |
| T03-I-04 คงฉบับอนุมัติระหว่างรอตรวจ | **BLOCKED · LAN / PASS · ฐานแยก** | ชุดแยกยืนยันผลค้นและรายละเอียดคงฉบับอนุมัติผ่านการส่งฉบับร่างสองรอบและเริ่ม backend ใหม่ การตรวจบน LAN ต้องใช้ฐานทดลองที่ควบคุมสถานะอนุมัติและ restart ได้ [T03-16 และ T03-29](evidence/targeted-http.json) |

## ตรวจเส้นทางเดิมและเก็บหลักฐาน

เส้นตรวจสิทธิและเส้นหางานผ่านการบันทึกแผนและทำขั้นแรกบน APK หลังปิดและเปิด APK ใหม่ ทั้งแผนเบี้ยยังชีพ แผนงาน และแผนไอเดียยังแสดงความคืบหน้า `1/4` [รายการสามแผนหลังเปิดใหม่](evidence/39-all-tracks-after-restart.png) · [HTTP](evidence/android-http.jsonl)

ชุดแคตตาล็อก SQLite แยกรัน **20/20 checks ผ่าน** จากโค้ดใน workspace LAN รายงาน commit `unknown` และยังขาด test instance จาก deploy เดียวกันสำหรับงานที่ต้องเปลี่ยนข้อมูลแคตตาล็อกหรือควบคุม scheduler [log ชุดแยก](evidence/catalogue-isolated.log) · [HTTP ของชุดแยก](evidence/targeted-http.json)

การตรวจรอบนี้ใช้ข้อมูลสมมติและ AI `rules` ตามที่เซิร์ฟเวอร์รายงาน เก็บหลักฐานก่อนล้างข้อมูลสังเคราะห์ที่สร้างสำหรับการรันนี้ครบ 8 scopes และหยุด Emulator ทดสอบ ตรวจ SHA-256 ของ APK บน Emulator เดิมตรงกับก่อนเริ่มรอบ [ผลเก็บกวาดข้อมูลทดสอบ](evidence/synthetic-cleanup.json) · [checksum Emulator เดิม](evidence/owner-apk-after.txt)
