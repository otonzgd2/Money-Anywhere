# T03 ผลทดสอบแค็ตตาล็อกโอกาส แผนที่ และแหล่งงาน

วันที่ 29 พฤศจิกายน 2569 เวลา Asia/Bangkok · `main` ที่ `4ed0b4e911b447cd44074a4d466d87953590e6cb` ทั้งสองไฟล์ Flutter ที่มีการแก้ค้างอยู่มี SHA-256 ตรงกับ baseline การรันใช้ checkout ตามสภาพนั้น [แผน SA](../test-plan.md) · [Baseline](../baseline.txt)

**29 กรณี** · **PASS 20** · **FAIL 5** · **BLOCKED 1** · **NOT RUN 3**

API ค้นงานจำลองเขตบางนา `1047` ได้ **60 รายการและหมุดรวมเขต 60** จากสำเนา SQLite อ้างอิง เว็บเดโมเปิด Info ของงานสองรายการและกลับไปยังตัวกรองเดิมได้ ส่วน Flutter widget test ตรวจพฤติกรรมรายการและแผนที่ผ่าน 5/5 ด้วยข้อมูลจำลอง การติดตั้งและตรวจแผนที่บน Android อยู่ใน T05 [ผล HTTP](targeted-http.json) · [หน้า Info](web-info.png) · [แผนที่เว็บ](web-map.png) · [ผล Flutter](widgets-targeted.log)

Contract suite ผ่าน **255/255** ครบ **50/50 OpenAPI operations** ผล FAIL ในตารางมาจากการตรวจเพิ่มกับงาน SQLite และเกณฑ์ JT ฉบับร่าง พบ 4 ประเด็นจาก 5 กรณี FAIL รวมการเก็บอีเมลบุคคลสมมติในประกาศและการข้ามงาน SQLite ในรอบตรวจลิงก์ [ผล contract ฉบับเต็ม](contract.log)

## API และข้อมูล SQLite

| Case ID | Requirement / P / JT | ผลที่คาด | ผลที่ได้ | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T03-01 | REQ-04, REQ-09, REQ-10, JT-40, JT-44, JT-50 | Contract suite ผ่าน ตรวจ schema ครบทุก operation ลำดับและ cursor ของ fixture ตรงกันเมื่อสลับเป็น SQLite และ seed ซ้ำไม่เพิ่มแถว | Exit 0, 255/255 checks, 50/50 operations ลำดับ `near`/`money`/`fresh` พร้อม cursor และ seed ซ้ำผ่าน assertion | PASS | [Contract](contract.log) |
| T03-02 | FR-02, REQ-04, P06 | งาน mock บางนา `1047` มี 60 รายการและหมุดรวมเขต 60 | 200, `X-Total-Count=60` และ `totalCount=60` มีหมุดเดียว `บางนา` count 60 งานทั้ง 60 รายการมี `precision=city` | PASS | [HTTP](targeted-http.json) |
| T03-03 | FR-02, REQ-04, P06 | เขต ประเภท คำค้น และ cursor กรองผลตามคำขอ | บางนามีงานประจำ พาร์ตไทม์ และฟรีแลนซ์อย่างละ 20 ค้นชื่อเจองานตรงคำ เปลี่ยนเขตได้คลองสาน แบ่งหน้า 17+17+17+9 ได้ 60 ID ไม่ซ้ำและหมุดยังคง count 60 | PASS | [HTTP](targeted-http.json) |
| T03-04 | FR-03, REQ-04, P06 | API รายละเอียดและ URL Info ผูกกับ ID ของแต่ละงาน และ ID ที่ไม่มีตอบ 404 | สอง ID ได้คนละชื่อ ตรงกับรายการ มีเขตและเงื่อนไข URL เปิด HTML ภายในเซิร์ฟเวอร์ได้ทั้งคู่ และ ID สมมติที่ไม่มีได้ 404 `NOT_FOUND` | PASS | [HTTP](targeted-http.json) |
| T03-05 | FR-03, REQ-10, JT-25 | งานจำลองมีต้นทางเฉพาะรายการ ป้าย mock และข้อมูลอายุที่แยกจากการยืนยัน | 60/60 มี `dataStatus=mock`, `DEMO / MOCK`, URL เฉพาะ ID, `updatedAt`, `fetchedAt` และ `ageDays` ตัวอย่างมี `linkStatus=unknown` ตรวจพบ `checkedAt` หรือ `linkCheckedAt` 0/60 | PASS | [HTTP](targeted-http.json) |
| T03-06 | FR-02, REQ-09, JT-42 | คำค้นที่ไม่ตรงคืนผลว่างและทางเลือกปรับตัวกรอง | ได้ 200, `totalCount=0`, รายการและหมุดว่าง พร้อมคำแนะนำภาษาไทยให้ล้างคำค้น ดูทุกหมวด และรวมงานที่ไม่ระบุเงิน | PASS | [HTTP](targeted-http.json) |
| T03-07 | FR-02, FR-03, REQ-09, REQ-10, JT-43 | โหมด `real` เมื่อฐานอ้างอิงไม่มีงานจริงคืนผลว่างและสถานะต้นทางตรงข้อมูล | บางนาได้ 200 และ 0 งาน ไม่มีหมุด แหล่งอ้างอิงงาน 5 แหล่งมีลิงก์และ `itemCount=0` ส่วน `mock_bangkok_catalogue` รายงาน 5,100 ตรงกับ SQL | PASS | [HTTP](targeted-http.json) |
| T03-08 | FR-03, REQ-10, JT-22, JT-24, JT-53 | ปฏิเสธแถวผิดรูป ผู้ส่งไม่มี key และ provider ที่ไม่ได้อนุญาต | ขาดชื่อ, URL แบบ `file:`, พิกัด `exact` ไม่ครบ และ basis ผิด ถูกปฏิเสธทั้ง 4 แถวพร้อม index และเหตุผล ไม่มี insert การส่งโดยไม่มี key ได้ 401 และแหล่ง `approved=0` ได้ 422 | PASS | [HTTP](targeted-http.json) |
| T03-09 | FR-07, REQ-10, JT-23, JT-26 | จับคำขอมัดจำและขอรหัสลับ ซ่อนงานตามค่าเริ่มต้น และคงค่าจ้างที่ไม่มีข้อมูล | `hiddenSuspicious=1` เปิด `showSuspicious=true` เห็นทั้งสองเหตุผล SQLite เก็บ min/max เป็น NULL และ API คืน `money` เฉพาะ `basis=none` | PASS | [HTTP](targeted-http.json) |
| T03-10 | REQ-10, JT-27 | ตัดอีเมลบุคคลจากข้อความหรือปฏิเสธรายการ | API รับ 1 แถว อีเมลสมมติอยู่ใน `job_posting.conditions` และ detail HTTP 200 ส่งกลับในเงื่อนไข | FAIL | [HTTP](targeted-http.json) |
| T03-11 | FR-03, REQ-09, JT-28 | SQLite งานที่ต้นทางตอบ 404 หรือ 410 ถูกกำกับ `broken` และหายจากผลค้นหา | `link_check` เรียก HEAD ของรายการควบคุมนอก SQLite แต่ไม่เรียกสอง URL งาน ผลยังเป็น `unknown` และค้นเจอทั้งคู่ | FAIL | [HTTP](targeted-http.json) |
| T03-12 | FR-03, REQ-09, JT-29 | ตรวจต้นทางและคงงานไว้ด้วย `unknown` เมื่อได้ 403, 405 หรือ timeout | งานทั้งสามค้นเจอและอยู่ที่ค่าเริ่มต้น `unknown` รอบตรวจไม่เรียก URL งานและไม่มี `link_checked_at` | FAIL | [HTTP](targeted-http.json) |
| T03-13 | FR-02, REQ-04, JT-20, JT-21 | ชื่อเดียวกันใน provider เดียวกันยังแยกได้ งานซ้ำชื่อและองค์กรข้าม provider ตอบ `merged` โดยไม่เพิ่มแถวตามเกณฑ์ JT | provider A มีสองแถวตาม JT-21 ส่วน provider B ใช้ชื่อและองค์กรเดียวกันแต่คนละ URL รับเพิ่ม 1 แถว `merged=[]` และผลรวมเพิ่มจาก 2 เป็น 3 | FAIL | [HTTP](targeted-http.json) |
| T03-14 | FR-03, REQ-09, JT-01, JT-03, JT-04, JT-09, JT-10, JT-12 | insert, replay, update, webhook ปิดงาน และหมดอายุให้ผลตรงสถานะ | งานใหม่ `active` v1 และ `seen_run_id` ตรงรอบ ส่งซ้ำคง v1 เปลี่ยนค่าจ้าง 400→450 ได้ v2, hash ใหม่และ snapshot 400 webhook 202 และงานหมดอายุมีแถวใน SQLite ทั้งคู่หายจากผลค้นหา | PASS | [HTTP](targeted-http.json) · [Contract](contract.log) |
| T03-15 | FR-03, JT-02 | รายการใหม่จากแหล่ง `curated` เข้าคิว `needs_review/new` และค้นไม่เจอ | API รับ 1 แถว SQLite มี `needs_review/new` และค้นได้ 0 | PASS | [HTTP](targeted-http.json) |
| T03-16 | FR-03, JT-05 | เมื่อรายการ `curated` ที่เผยแพร่แล้วเปลี่ยนค่าจ้าง ให้เข้าคิว `changed` และยังแสดงค่าเดิมตามเกณฑ์ JT ฉบับร่าง | SQLite อยู่ `needs_review/changed` v2 และ snapshot มีค่าเดิม 400 แต่ผลค้นหาลดจาก 1 เป็น 0 | FAIL | [HTTP](targeted-http.json) |
| T03-17 | FR-07, REQ-10, JT-30 ถึง JT-35, JT-51 | เกณฑ์รายงานใช้ 3 เครื่องต่างกัน เก็บ hash และสถานะคงอยู่หลัง upsert/restart | เครื่องเดียวรายงาน 3 ครั้งยังไม่ซ่อน ครบ 3 เครื่องซ่อนตามกฎ พบ 5 รายงานและ 3 hash ไม่ซ้ำในรูป hex 12 หลัก เหตุผลผิดได้ 400, ID ที่ไม่มีได้ 404 และหลัง restart ยังซ่อน | PASS | [HTTP](targeted-http.json) |
| T03-18 | REQ-04, JT-45, JT-52 | เครื่องหมายในคำค้นไม่ทำให้เกิดข้อผิดพลาดหรือแก้ฐาน เก็บเวลาของ response ประมาณ 100 งานหรือรายการ | คำค้นมี apostrophe, `%`, `_` ได้ 200 และจำนวนแถวเท่าเดิม ส่งกลับ 100 จาก 200 รายการของบางนาทุกหมวด รอบแรก 167.0 ms มัธยฐาน 6 รอบถัดไป 158.1 ms เกณฑ์ JT ยังไม่มีเพดานเวลา | PASS | [HTTP](targeted-http.json) |
| T03-19 | FR-03, REQ-09, REQ-10, JT-06, JT-07, JT-08 | ระบุข้อมูลเก่า รักษารอบที่สำเร็จเมื่อ source ผิดรูปหรือว่าง แจ้งเตือนที่ API | ฟีดในเครื่องเริ่ม 4 งานอายุเกิน 30 วัน ลดเหลือ 3 และทำเครื่องหมายรายการหาย `needs_review/missing` เมื่อ refresh สำเร็จ การส่ง JSON เสียและฟีดว่างได้ `failed` คง 3 งานกับ run ID เดิม และคืน `sourceWarnings=[mock_doe]` | PASS | [HTTP](targeted-http.json) · [Contract](contract.log) |
| T03-25 | FR-02, FR-03, REQ-04, JT-20 | ตรวจพฤติกรรมที่ contract ปัจจุบันระบุเมื่อ URL เหมือนกันข้าม provider | API ตอบ `merged` คืนผลค้นหา 1 งานและมี `sourceLinks` ของสอง provider SQLite ยังเก็บแถวของทั้งคู่ | PASS | [HTTP](targeted-http.json) · [Contract](contract.log) |
| T03-29 | REQ-04, JT-41, P06 | รัศมีกรองเฉพาะพิกัดจริง แยกพิกัดจริงจากหมุดรวมเขต | รัศมี 1 กม. ตัดงาน exact ที่อยู่ไกล แต่คงงาน `city` เมื่อค้นใกล้พบงาน exact มี `coordinateSource=database` และเมื่อค้นรวม หมุดเขตจำลองคง count 60 | PASS | [HTTP](targeted-http.json) |

## หน้า Info และแผนที่

| Case ID | Requirement / P / JT | ผลที่คาด | ผลที่ได้ | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T03-20 | FR-03, REQ-04, REQ-10, P06 | เว็บ Info แสดงรายละเอียดตาม ID มีป้าย mock และย้อนกลับด้วยเขตกับประเภทเดิม | Chrome แสดงชื่องานต่างกันสอง ID พร้อมเงื่อนไข เขต และป้าย `DEMO / MOCK` กดกลับแล้วได้บางนา งานประจำ 20 รายการ | PASS | [ผลเว็บ](web-results.json) · [ภาพ Info](web-info.png) |
| T03-21 | REQ-04, REQ-10, P06 | แผนที่เว็บเดโมแสดงหมุดรวมและกดเพื่อเปิดรายการตามเขต | เลือกงานทุกประเภท เห็นหมุด `เขตบางนา 60 รายการ` กดแล้วได้ 60 รายการและลิงก์ Info ของงานที่ตรง ID | PASS | [ผลเว็บ](web-results.json) · [ภาพแผนที่](web-map.png) |
| T03-22 | REQ-04, REQ-09, P06 | Widget แยกหมุดรวมจากหมุดประกาศ กดหมุดแล้วใช้เขตที่ถูกต้อง และโหลดรายการต่อได้เมื่อไม่มีพิกัด | ตัวทดสอบ AC-07 และสองเคส map ผ่าน ตรวจการเปิด ID จากหมุดจริงจำลอง กดหมุดเขตไปยังรายการ `1047` และโหลดรายการหน้าถัดไปเมื่อไม่มีหมุด | PASS | [Flutter widget](widgets-targeted.log) |
| T03-23 | REQ-04, REQ-09, P06 | Widget คงประเภทเมื่อกลับจากรายละเอียด เปิดตาม ID และรับมือรายการหาย | AC-06 และ AC-08 ผ่าน เลือกงานประจำกับฟรีแลนซ์ โหลดหน้าถัดไป เปิดรายละเอียดเฉพาะ ID แล้วกลับมายังประเภทเดิม | PASS | [Flutter widget](widgets-targeted.log) |
| T03-24 | REQ-04, REQ-09, P06 | ตรวจ flow เดิมบนเครื่องที่ติดตั้ง APK รวมการเปิดแผนที่ | T03 รัน HTTP เว็บ และ Flutter widget ขอบเขต APK เป็นของ T05 | NOT RUN | [ขอบเขตในแผน SA](../test-plan.md) |

## เกณฑ์ที่ยังยืนยันไม่ได้

| Case ID | Requirement / P / JT | ผลที่คาด | ผลที่ได้ | สถานะ | หลักฐาน |
| --- | --- | --- | --- | --- | --- |
| T03-26 | FR-03, JT-11 | ยืนยันรายการในคิวผ่านทางใช้งานปกติและบันทึกผู้ตรวจ วันตรวจ และสถานะ | ชุดทดสอบใช้ SQL กับสำเนาเพื่อสร้างสถานะตั้งต้นของ T03-16 เท่านั้น ไม่พบทางเรียกยืนยันรายการใน API contract | NOT RUN | [เกณฑ์ JT](../../../backend/job-acceptance-tests.md) · [สคริปต์](run-targeted.cjs) |
| T03-27 | REQ-10, JT-54 | ตรวจการเพิ่ม key/token ในประวัติซอร์สตามเกณฑ์ audit | รอบนี้ตรวจพฤติกรรมโดยใช้ค่า fixture และไม่สแกนประวัติหรือเปิดไฟล์ค่าลับ | NOT RUN | [เกณฑ์ JT](../../../backend/job-acceptance-tests.md) · [การแยก environment](run-contract.cjs) |
| T03-28 | FR-02, FR-03, REQ-10, D1 | ตรวจประกาศจริงที่ยังเปิดและมีแหล่ง วันตรวจ และช่องทางติดต่อจริง | ฐานอ้างอิงให้ 0 งานจริงในบางนา การทดสอบจำกัดที่ fixture และ local provider จึงยืนยันประกาศหรือวันตรวจจากต้นทางจริงไม่ได้ | BLOCKED | [HTTP](targeted-http.json) · [สเปก D1](../../../competition/skillwar/full-score-spec.md) |

## ประเด็นที่ทำซ้ำได้

### T03-I-01 อีเมลบุคคลในข้อความประกาศถูกเก็บและส่งกลับ

**ความรุนแรงโดยประมาณ สูง** หากแหล่งจริงมีข้อมูลส่วนบุคคล กรณีที่รันใช้โดเมน `.invalid` และหลักฐานเก็บเฉพาะผลการตรวจว่ามีข้อความหรือไม่

1. ในสำเนา SQLite ลงทะเบียน provider แบบ push ที่อนุญาต แล้วส่งงานผ่าน `POST /v1/integrations/opportunities/batch` โดยใส่อีเมลสมมติใน `conditions` ตาม T03-10
2. อ่านคอลัมน์ `job_posting.conditions` แล้วเรียก `GET /v1/opportunities/t03_a_personal`

คาดว่า API จะตัดอีเมลก่อนเก็บหรือปฏิเสธรายการ ผลจริงคือ `accepted=1` และ detail 200 ทั้ง SQLite และ response ยังมีอีเมลสมมติ [HTTP กรณี T03-10](targeted-http.json)

### T03-I-02 งาน SQLite ไม่เข้ารอบตรวจลิงก์

**ความรุนแรงโดยประมาณ สูง** เพราะรายการที่ต้นทางเอาออกยังอาจอยู่ในผลค้นหา

1. ส่งงาน SQLite ห้ารายการที่ชี้ไปยัง URL fixture ซึ่งตั้งผล 404, 410, 403, 405 และ timeout เพิ่มรายการควบคุมในแค็ตตาล็อกในหน่วยความจำที่ใช้ fixture เดียวกัน
2. สั่ง `server.ports.jobs.run('link_check')` จากกระบวนการทดสอบ แล้วดูคำขอ HEAD ที่ fixture ได้รับ, `link_status`, `link_checked_at` และผล HTTP ค้นหา

คาดว่า 404/410 จะเป็น `broken` และถูกซ่อน ส่วน 403/405/timeout จะผ่านการตรวจและคงแสดงด้วย `unknown` ผลจริงคือ fixture รับ HEAD เฉพาะรายการควบคุม งาน SQLite ทั้งห้าไม่ถูกตรวจ ทุกงานยังเป็น `unknown` และยังค้นเจอ [HTTP กรณี T03-11 และ T03-12](targeted-http.json)

### T03-I-03 เกณฑ์รวมประกาศซ้ำข้าม provider ต่างจาก JT-20

**ความรุนแรงโดยประมาณ ปานกลาง** เป็นความคลาดระหว่างเกณฑ์ฉบับร่างกับ contract ปัจจุบัน

1. ส่งชื่องานและองค์กรเดียวกันสองแถวเข้า provider A แต่ใช้คนละ ID และ URL แล้วส่งชื่อและองค์กรเดิมเข้า provider B ด้วย URL ใหม่
2. เปรียบเทียบ `merged`, จำนวนแถว และจำนวนผลค้นก่อนกับหลังส่ง provider B จากนั้นทดสอบซ้ำกับ URL ที่เหมือนกันตาม T03-25

JT-20 คาดว่า provider แรกชนะและไม่มีแถวใหม่ ผลจริงสำหรับ URL ต่างกันคือ `accepted=1`, `merged=[]` และผลค้นเพิ่ม 2→3 ส่วน URL เหมือนกันได้ผลค้นหนึ่งรายการพร้อมเครดิตทั้งสองแหล่ง แต่ยังเก็บสองแถว Contract ปัจจุบันมี assertion ที่คาดให้เก็บทั้งสองแถวเมื่อ URL ตรงกัน [HTTP กรณี T03-13 และ T03-25](targeted-http.json) · [Contract](contract.log)

### T03-I-04 รายการ curated ที่เผยแพร่แล้วหายระหว่างรอตรวจข้อมูลใหม่

**ความรุนแรงโดยประมาณ ปานกลาง** เทียบกับ JT-05 ฉบับร่าง เอกสาร scope lock ยังระบุว่าการแสดงรายการในคิวเป็นข้อที่รอข้อยุติ

1. นำเข้างาน `curated` ค่าจ้างขั้นต่ำ 400 จากนั้นกำหนดสถานะ active ด้วย SQL บนสำเนาเพื่อจำลองรายการที่ผ่านการตรวจ ค้นด้วยชื่อแล้วได้ 1 รายการ
2. ส่งงาน ID เดิมโดยเปลี่ยนขั้นต่ำเป็น 450 แล้วค้นด้วยชื่อเดิม

JT-05 คาดให้รอบแก้ไขเข้าคิว `changed` และยังแสดงค่าที่อนุมัติแล้ว 400 ผลจริงเข้า `needs_review/changed` และมี snapshot 400 แต่ผลค้นเป็น 0 [HTTP กรณี T03-16](targeted-http.json) · [Scope lock](../../../backend/job-data-scope-lock.md)

## สภาพแวดล้อมและการรันซ้ำ

รันจากราก repository บน Windows ด้วย Node `24.22.1` และ npm `11.19.1` เซิร์ฟเวอร์เลือกพอร์ตว่างบน `127.0.0.1` แต่ละรอบใช้สำเนา DB, memory store และ mock fixture ของตัวเอง SHA-256 ของ SQLite ต้นฉบับตรงกันก่อนและหลังรัน `4ab15532574424ea9741dafc765da1b7a57a377ae5c1784f8be1ffaa70df7e1d` [HTTP](targeted-http.json)

| คำสั่ง | Exit code | หลักฐาน |
| --- | --- | --- |
| `node docs/test-results/2026-11-29/T03-catalogue/run-contract.cjs` เรียก `npm.cmd --prefix contracts test` | 0 | [สคริปต์](run-contract.cjs) · [Log เต็ม](contract.log) |
| `node docs/test-results/2026-11-29/T03-catalogue/run-targeted.cjs` | 1 เนื่องจาก 5 assertion ในตาราง | [สคริปต์](run-targeted.cjs) · [คำขอ สถานะ HTTP และข้อมูลที่เลือกเก็บ](targeted-http.json) |
| `node docs/test-results/2026-11-29/T03-catalogue/run-web.cjs` | 0 | [สคริปต์](run-web.cjs) · [ผล Chrome 158](web-results.json) |
| `pwsh -NoProfile -File docs/test-results/2026-11-29/T03-catalogue/run-widgets.ps1` | 0 | [สคริปต์](run-widgets.ps1) · [Log เป้าหมาย](widgets-targeted.log) |

## ข้อจำกัดของหลักฐาน

- Info ของเว็บเดโมแสดงที่ตั้งและการติดต่อสมมติ วันอัปเดตและข้อมูลอายุใน T03-05 มาจาก API ส่วนการเปิดลิงก์ผู้ประกาศจริงหรือยืนยันวันตรวจจริงอยู่ใน T03-28 [หน้า Info](web-info.png) · [HTTP](targeted-http.json)
- Flutter รอบแรกที่รันหลายไฟล์ชนการล็อกไฟล์คอมไพเลอร์บน Windows และถูกหยุด หลังแยกโฟลเดอร์และรัน widget ที่เกี่ยวข้องแบบลำดับเดียวผ่าน 5/5 ผลนี้ครอบคลุม widget กับ fixture ไม่มีผลทดสอบ tile จริงหรือ APK [Log รอบแรก](widgets.log) · [Log รอบเป้าหมาย](widgets-targeted.log)
- JT-02 ตรวจเส้นทาง `curated` ที่เรียกได้จริง JT-24 ตรวจการปฏิเสธของ runtime โดยใช้ provider สมมติ JT-26 ตรวจข้อมูลค่าจ้างใน SQLite และ API ส่วนคำตอบจากโมเดล live อยู่ใน T02 การรัน `npm.cmd --prefix contracts test` ครอบคลุมชุดทดสอบที่ขอ ส่วนขั้นสร้างเอกสารใน `npm run check` อยู่นอกการรันนี้ [เกณฑ์ JT](../../../backend/job-acceptance-tests.md) · [Contract](contract.log)
- การตรวจงานใช้ข้อกำหนดผลิตภัณฑ์ สเปกแข่ง และ handoff โดยไม่มีการแก้ซอร์ส ข้อกำหนด หรือ issue [Product requirements](../../../product/requirements.md) · [Competition requirements](../../../competition/skillwar/requirements.md) · [P06](../../../competition/skillwar/qa-scenarios.json) · [Dev spec](../../../competition/skillwar/dev-spec.md) · [สเปกหน้าโอกาส](../../../handoff/thang-rot-spec.md) · [Handoff แหล่งงาน](../../../backend/apify-job-ingest-handoff.md)
