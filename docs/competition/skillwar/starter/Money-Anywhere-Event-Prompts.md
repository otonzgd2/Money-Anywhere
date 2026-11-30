# Money Anywhere | คำสั่งสำหรับ Kiro วันแข่ง

เปิดไฟล์นี้จากราก repo วันแข่งหลังคนที่ 1 เติม `event-brief.md` ตามโจทย์ผู้จัด แผนเวลาใช้เพื่อจัดคิวงาน เวลา generate เป็นประมาณการรวมการตรวจรอบแรก

## ตั้งต้นครั้งเดียว

P1 สร้าง GitHub repo ใหม่หลัง 09:45 ตาม Booklet แล้วนำ Starter เข้าไป เปิด `START-HERE.md`, รัน `aidlc doctor --offline` และ `--starter` smoke check ก่อนแจก SHA เริ่มต้น เลือก agent `aidlc` ใน Kiro IDE หรือเปิด Kiro CLI ด้วย `kiro-cli --v3` ให้ P2/P3 ตรวจ doctor ใน clone ของตัวเอง เริ่มหนึ่ง AI-DLC intent ต่อคนด้วยคำสั่งด้านล่าง เมื่อ Kiro เปิด gate ให้เจ้าของ branch ตรวจเป้าหมายกับขอบเขตไฟล์ก่อนอนุมัติ

P1 สร้างหรือตรวจ branch `p1-ai` จาก SHA เริ่มต้น P2 ใช้ clone ของตัวเองและ branch `p2-mobile` P3 ใช้ clone ของตัวเองและ branch `p3-backend` P4 ใช้โฟลเดอร์เด็คแยกและส่งคำถามกับคำขอหลักฐานให้ P1 เจ้าของ branch เพิ่มไฟล์ลง Git ด้วย path ที่รับผิดชอบโดยตรง เก็บ session และไฟล์สถานะ AI-DLC แยกตาม clone ให้ P1 ตรวจ staged files และ diff ก่อนรวม ใช้ SHA จริงของแต่ละ branch ในข้อความส่งงาน

### ข้อตกลงที่ P1 ล็อกก่อน 10:00

- สัญญา HTTP ใช้ `contracts/openapi.yaml` โดยเฉพาะ `AgentTurn`, `PendingAction`, `ActionResult` และ `Error` P1 เป็นคนเดียวที่แก้สัญญา ถ้าพบจุดเปลี่ยน ให้ส่งหนึ่งข้อความพร้อม endpoint, ตัวอย่าง input และผลที่คาด แล้ว P1 ตัดสินก่อนแก้ทั้งสองฝั่ง
- P2 เป็นเจ้าของ `app/**` และ widget tests โดยใช้ fixture ใน `app/test/` ระหว่างรอ API ตัวอย่าง API ในเอกสารใช้ตรวจรูปทรง response เท่านั้น
- P3 เป็นเจ้าของ `contracts/starter-server.cjs`, `contracts/event/backend/**`, `contracts/fixtures/**` และสำเนา SQLite P3 จัดการ HTTP, core consent, profile/facts, catalogue และ tasks โดยให้แต่ละ device แยก state
- P1 เป็นเจ้าของ `contracts/event/ai/**`, `contracts/openapi.yaml`, `event-brief.md` และ QA ระดับ repo ห้าม AI ของ P1 แก้ไฟล์ P3 หรือ P2 เพื่อแก้ปัญหาเฉพาะหน้า เมื่อพบปัญหาข้ามขอบเขต P1 แจ้งเจ้าของไฟล์ด้วยอินพุตจริงหรือผล test ที่ล้ม

### เส้นหลักและลำดับเอกสาร

โจทย์และกติกาผู้จัดที่ประกาศจริงมาก่อน จากนั้นใช้ `event-brief.md` ที่ P1 บันทึก, ข้อตกลงร่วมและเช็กลิสต์ในไฟล์นี้ และ `contracts/openapi.yaml` สำหรับรูปทรง API ตามลำดับ หากขัดกันให้ P1 ปรับข้อตกลงและแจ้งทั้งทีมก่อนแยกงาน `full-score-spec.md` เป็นข้อมูลอ้างอิงเดิม รวม baseline และสถานะ gap ในอดีต ไม่ใช่ผลทดสอบหรือขอบเขตล่าสุดของวันแข่ง

เส้นพิช: เปิดแอป → ยินยอมตามวัตถุประสงค์ → เลือก persona จำลองและเชื่อมหรือข้าม ThaID จำลอง → คุยเรื่องสิทธิและงาน → ดูสิทธิที่ควรตรวจต่อและงาน → ผู้ใช้ยืนยันข้อเท็จจริงหรือบันทึกงาน → กลับ Home ดูข้อมูลที่ยืนยันแล้วและเปิดแผน หน้ารอง, map และ onboarding เพิ่มเติมพักไว้ก่อน ห้ามใส่คำตอบ AI สำเร็จรูป

### จุดเชื่อม P1/P3

P1 ส่งออก CommonJS `createChat(ports)` จาก `contracts/event/ai/chat.cjs` คืน object ที่มี async functions `open({ deviceId, body })`, `send({ deviceId, conversationId, body })` และ `decide({ deviceId, conversationId, actionId, body })` ทุกฟังก์ชันคืน `{ status, body }` ตาม OpenAPI P3 ดูแลการ parse HTTP และเรียกสามฟังก์ชันใน route แชต

`ports` มี async functions ด้านล่าง อ่านข้อมูลด้วย `deviceId` เมื่อเป็นข้อมูลของผู้ใช้ แล้วใช้ object จาก OpenAPI ที่ขอบเขต HTTP

| Function | ผลที่ใช้ร่วมกัน |
| --- | --- |
| `hasAiConsent(deviceId)` | `boolean` สำหรับ consent ฉบับปัจจุบัน |
| `readJobContext(deviceId)` | `{ district?, skills?, hoursPerWeek? }` ที่ตัดข้อมูลส่วนตัวและใช้เท่าที่จำเป็น |
| `searchJobs(filters)` | `{ items: Opportunity[] }` ใช้เขต, `skills` หลายทักษะแบบตรงอย่างน้อยหนึ่งทักษะ, `kitchenOnly`, shift/workMode และ IDs ที่แสดงแล้วตามที่ตกลงร่วมกัน; การขอครัวอย่างเดียวแทนตัวกรองทักษะเดิม ไม่รวมงานแม่บ้าน |
| `getOpportunity(id)` | `Opportunity` ล่าสุดหรือ `null` เพื่อแยก 404 จาก closed/expired/broken ที่ต้องคืน 409 |
| `saveJobTask(deviceId, opportunityId)` | `{ status, body }` ตาม API save เดิม ตรวจ core consent และใช้ unique opportunity ต่อ device เพื่อให้ action ต่าง ID ก็ไม่สร้างงานซ้ำ |

เพิ่ม ports ภายในต่อไปนี้ใน `createChat(ports)` เป็นข้อตกลงระหว่างโมดูล ไม่ใช่ HTTP endpoint ใหม่ ให้ P1/P3 ใช้ชื่อและรูปทรงนี้ตรงกัน; object HTTP ยังคงอิง OpenAPI:

| Function | ผลที่ใช้ร่วมกัน |
| --- | --- |
| `readFacts(deviceId)` | `{ facts, version }` เป็น facts ที่ยืนยันแล้วและ version แบบ opaque; ค่า `false` ต่างจากค่าที่ยังไม่ทราบ |
| `previewBenefits(deviceId, facts)` | `{ items }` รายการจากผลคำนวณจริงที่ map ไปเป็น OpenAPI `benefitLinks` ได้; ไม่เขียน ยอดไม่ทราบระบุรอตรวจ |
| `searchBangkokServices(deviceId, filters)` | `{ available, items, notice }` จากชุดเดียวกับ HTTP; `filters` ใช้ `query` หรือ `id` เมื่อมี ไม่แต่งรายการ |
| `confirmFacts(deviceId, actionId, facts, expectedVersion)` | `{ status, body }` เขียนหลังยืนยันและตรวจ core consent ณ เวลาเขียน; action เดิมคืนผลเดิม; version เก่าที่ขัดกับ facts รุ่นใหม่คืน 409 |

P3 ดูแล routes ตาม OpenAPI: `GET/POST /v1/demo/personas/{id}` (GET preview ไม่เขียน, POST โหลด mock ตาม consent), profile/facts, `POST /v1/money/preview`, `GET /v1/money` และ `/v1/money/{id}`, Bangkok services และ tasks รวม event ที่เส้นหลักใช้ P1 ดูแล pending `update_facts` และ decide ผ่าน chat; P2 แสดง `benefitLinks` เป็นสิทธิที่ควรตรวจต่อ ไม่ใช่สิทธิที่ยืนยัน Home อ่านข้อมูลที่ยืนยันแล้วจาก API ข้อเท็จจริงชั่วคราวใช้ preview ได้แต่ห้ามเขียนก่อนผู้ใช้กดยืนยัน การ reject ไม่เขียน การ retry ใช้ actionId เดิม ตรวจ consent ซ้ำตอนเขียน และแยก state ต่อ device เก็บ consent, facts, profile และ tasks ที่จำเป็นใน scratch store เพื่อทดสอบ restart ไม่จำเป็นต้องเก็บ chat ทั้งหมด

P1 เขียน unit test ด้วย fake ports ใน branch ตัวเอง P3 ทดสอบ HTTP และ ports ใน branch ตัวเองด้วยข้อมูล mock ที่โหลดจริง ถ้ายังไม่มี `chat.cjs` ให้ chat routes คืน 503 ที่อ่านได้ระหว่างซ้อม branch พอรวมแล้วต้องเรียก module จริงทั้งสาม route และทดสอบใหม่ การเชื่อม route เริ่มที่ P3 และใช้ approval path เดิมของ chat ตาม OpenAPI

### ข้อตกลงเพิ่มเติมจาก Main ล่าสุดสำหรับวันแข่ง

Source ที่ตรวจ: `2020bc5f13c289aad89d899b1e7592009bdce53f` (30 พ.ย. 2569) ไม่ใช่ SHA ของ build วันแข่งหรือหลักฐานว่า ZIP ถูก export จากรุ่นนี้ ตรวจ `STARTER-INVENTORY.json` และ preflight ของชุดที่ได้รับจริงก่อนเริ่ม

- P1/P3 ล็อก seam สำหรับอ่านสิทธิ/preview จาก facts และค้นบริการ กทม. ก่อนแยก branch; P2 ใช้ OpenAPI เดียวกัน. `POST /v1/money/preview` ไม่เก็บข้อมูลและไม่ยืนยันสิทธิ; ถ้าต้องเปิดข้อมูลเดิมบน Home ให้ตกลงการเก็บ facts/state ต่อ device และ consent.
- Starter มี `GET /v1/bangkok-services` (ส่ง `X-Device-Id`, optional `query` หรือ `id`) คืน `available, items, notice` จาก `contracts/adapters/bangkok-services.js` และ `docs/entities/database-script/demo/bangkok-services.db`. ชุดอ้างอิง 25 รายการค้นเมื่อ 27 พ.ย. 2569 มีสถานะ `curated_reference` ไม่ใช่การยืนยันสิทธิรายบุคคล; แยกจาก persona/งาน DEMO / MOCK. ไม่รวมเงินกู้หรือบริการเป็นยอดเงินรอรับ. หากฐานหาย (`available: false`) หรือผลว่าง ห้ามแต่งรายการ ยอดเงิน หรือ URL.
- ใช้ SQLite ชุดที่เลือกและ provenance เดียวกันใน UI, AI และ fallback; ไม่สลับไป JSON คนละชุดโดยเงียบ. ล็อกกฎหางานให้ตรงกัน: เขตในคำขอก่อน ตามด้วยเขตที่ผู้ใช้กรอกเองที่รองรับ แล้วเขต ThaID ที่รองรับ; ถ้าไม่มีหรือกำกวมให้ถาม และขยายพื้นที่เมื่อผู้ใช้เลือก. ไม่เปลี่ยนกฎที่อยู่ทะเบียนสำหรับตรวจสิทธิ.
- P2 ใช้ [UI design reference](https://github.com/otonzgd2/Money-Anywhere/blob/2020bc5f13c289aad89d899b1e7592009bdce53f/docs/handoff/thang-rot-ui-refresh.md) เป็นแบบหน้าตาเมื่อกติกาอนุญาต ไม่คัดลอกแอปที่ทำเสร็จแล้ว. ห้าแท็บ: หน้าแรก / คุยกับ AI / โอกาส / แผนของฉัน / บัญชี. ให้เส้นพิชมาก่อน; ป้าย/ยอด/สถานะมาจาก API. ลิงก์เสียหรือไม่พร้อมให้แจ้งตามจริง ฟอร์มสมัครตัวอย่างเปิดเฉพาะ DEMO.
- P1 ตรวจ guard จากพฤติกรรมอ้างอิงล่าสุด: ใช้ยอดจากฟิลด์เงินของ tool เท่านั้น ไม่ใช้ ID/เขต/วันที่เป็นยอด ไม่แสดงเปอร์เซ็นต์ที่ยืนยันไม่ได้ ตัด tool markup และไม่ชวนกดยืนยันหรืออ้างบันทึกเมื่อไม่มี action จริง.
- ก่อน freeze ตรวจทั้งเส้นแม่มีนบุรีและ smoke บางนา รวม endpoint บริการ กทม. (ฐานพร้อม, รายการมี sources/วันที่ค้น, ผลว่าง), กรณีบ้านไม่ท่วม งานครัวเท่านั้น ยืนยันซ้ำ และ timeout. จด SHA วันแข่ง, APK/DB hash, API URL และ provider/model; ทดสอบบนเครื่องจริงโดยไม่พึ่ง LAN/VPN เดิม. `--starter` ไม่ยืนยัน live AI หรือพิชทั้งเส้น.

## 10:00–10:45 | วางสามพรอมต์นี้คนละ branch

### P1 | หัวหน้าทีมและ AI orchestration | 30–40 นาที

```text
/aidlc --scope express Own the Money Anywhere AI module as P1. Read event-brief.md and Money-Anywhere-Event-Prompts.md (document precedence, Min Buri flow, shared ports and acceptance), then contracts/openapi.yaml (AgentTurn/PendingAction/ActionResult) and docs/competition/skillwar/full-score-spec.md (D2, S1 and S2). Edit only contracts/event/ai/** on p1-ai. Implement chat.cjs with createChat(ports) and open/send/decide. Use a configured live provider selected in event-brief.md for app inference. Use previewBenefits and searchBangkokServices for benefit questions and searchJobs for jobs; ground every row in the current tool result. Support pending update_facts with explicit confirm/reject and safe stale/retry behavior. Keep district/skill/shift/work mode across turns, handle missing or ambiguous districts, and let the user widen a no-match result explicitly. Mask credentials before model input/history and omit raw prompts from logs. Limit opportunityLinks to three, preserve mock status, use an explicit confirm/reject, look up the listing again before save, and let the same actionId return the same result. Add a timeout fallback which actually recomputes from the catalogue and reports fallback_rules. Test through fake ports covering masking, consent, scoping and retry. Work locally; do not deploy or create a remote. Report SHA, commands, counts and one real blocker if any.
```

### P2 | Flutter และทดสอบ Android | 25–35 นาที

```text
/aidlc --scope express Own app/** on p2-mobile. Read event-brief.md, Money-Anywhere-Event-Prompts.md (Min Buri pitch, shared data policy and UI reference), contracts/openapi.yaml and docs/competition/skillwar/full-score-spec.md (S3–S4). Keep the starter shell and implement the Min Buri route in the shared checklist: consent, mock persona and optional ThaID, Thai chat, provisional benefitLinks and details, job filters, explicit fact or job confirmation, saved plan and confirmed Home readback. Keep five tabs and defer non-core screens. Start with contract-shaped widget fixtures stored only under app/test while the API is built. Render DEMO / MOCK on every mock row; launch only http/https and show unavailable status. Support old replies without opportunityLinks, fallback_rules, maskedText, action retry with the same actionId after lost confirmation, and a closed listing message on 409. Run flutter analyze and targeted widget tests, then build/install debug APK with the actual local API URL. Test on device when one is attached. Work locally; do not deploy or edit contracts. Report SHA, APK path/URL, tests and what was actually driven on Android.
```

### P3 | API และ mock data | 25–40 นาที

```text
/aidlc --scope express Own contracts/starter-server.cjs, contracts/event/backend/** and contracts/fixtures/** on p3-backend. Read event-brief.md, Money-Anywhere-Event-Prompts.md (P1/P3 seam) and the shared OpenAPI. Keep the starter endpoints. Implement every shared port including confirmed facts, non-writing benefits preview, Bangkok services and stale-safe confirmed facts. Implement consent, job search, latest listing lookup and idempotent task creation. Wire the chat routes to createChat(ports) through the specified seam and preserve standard HTTP/error shapes. Provide the persona, mock ThaID, profile/facts, money, services and task routes in the shared checklist; persist needed consent, confirmed facts, profile and tasks per device in a scratch store for restart testing. Never write provisional facts on preview. Use a SQLite copy; label all mock results, expose source URLs from records, and keep real vs mock scope explicit. Test health, consent, sources, multi-skill and kitchen-only filters, no match, preview non-write, confirm/reject/retry/stale, device isolation, restart and repeat task write. Work locally; do not deploy or edit OpenAPI/app/AI files. Report SHA, API command, test counts, dataset provenance and blocker.
```

### P4 | Pitch ระหว่างทีม dev | ร่างรอบแรก 25–35 นาที

```text
Prepare a Thai deck and a seven-minute demonstration for Money Anywhere using event-brief.md and the stage checklist. Work in the pitch folder and use approved evidence sent by P1. Draft six content slides: Bangkok user and problem, persona, demo flow, actual AI orchestration, data/source labelling and recovery, and an experiment/pilot proposal. Keep real results, screenshots, SHA and claims marked pending until P1 sends evidence. Include a two-minute Q&A with an explanation of why district changes affect results, how consent/save/retry work and how mock is disclosed. List repo, official Kiro Activity Log JSON, deck and backup video of at most three minutes for submission. Send proposed messaging or demo changes to P1. Do not require development changes to finish the pitch.
```

## 10:45–11:00 | P1 รวมและตัดสิน

P1 รับรายงานรูปแบบ `branch | SHA | test/ผล | blocker` จาก P2/P3 ตรวจ path แล้วรวม API + AI ก่อน Flutter ทดสอบผ่าน HTTP และเปิดแอปด้วย SHA ที่รวมแล้ว กดบันทึกและเปิดแผนจริงหนึ่งครั้ง

```text
Resume the P1 AI-DLC intent in the same Kiro session. Inspect the merged API and mobile handoff against event-brief.md. First run starter smoke, then the HTTP checker with --require-live once the live provider is configured. Exercise Bang Na, another district or no match, and one confirm followed by a repeat confirm. Verify a live aiStatus:ok and a search tool call on the real happy path. Record the commit, counts, tool/record IDs and evidence observed; do not infer Android or live success. Point any fix to the owner of the failing path, and defer features outside this one usable flow.
```

## เวลาและแผนกู้

| เวลาไทย | ส่งอะไร |
| --- | --- |
| 09:45–10:00 | P1 init, doctor, สัญญาและ SHA เริ่มต้น |
| 10:00–10:45 | ผลรอบแรก P1 ใน 30–40 นาที, P2 ใน 25–35 นาที, P3 ใน 25–40 นาที รวมตรวจรอบแรก P4 ร่างเด็ค 25–35 นาที |
| 10:45–11:00 | รวมครั้งแรกและตัดสินว่าจะเก็บฟีเจอร์ใด P1 จด SHA ที่เปิด flow ได้จริง |
| 11:00–12:00 | แก้เฉพาะ blocker ของ AI/ค้น/บันทึก/Android รัน P04, P05, P12, P13 ตามความพร้อมของระบบ |
| 12:00–13:00 | เปิดสิทธิ์ pre-read ซ้อม 7 นาที + Q&A 2 นาที ส่งหลักฐานให้ P4 และลองบันทึกวิดีโอจาก build วันงาน |
| 13:00–13:30 | แก้ blocker ที่ทำให้เดโมหรือส่งงานไม่ได้เท่านั้น |
| 13:30–13:45 | Freeze ที่ SHA ที่ตรวจแล้ว ตรวจลิงก์ GitHub, official Kiro JSON, deck และวิดีโอจากเครื่องอื่น ตั้งเป้าส่ง 13:45 เส้นตายจริง 14:00 |

- ถ้าหลังเริ่ม 20 นาที AI ยังวนแผน ให้เจ้าของระบุ path เดียวกับเคสที่ล้ม ขอแก้ให้ผ่านจุดนั้นใน intent เดิม แล้วรายงาน P1 ถ้าจะเกินเวลา
- ถ้า 11:00 ยังไม่ครบ ให้ตัด map, onboarding เพิ่มเติม, หน้ารองและการขัด UI เก็บ consent → persona → สิทธิและงานผ่าน live tool → mock disclosure → confirm → Home และแผนเป็นเส้นหลัก ซ้อม fallback แบบตอบจาก catalogue จริงและติดป้ายเมื่อ provider ล้ม ยืนยัน live อีกครั้งเมื่อ provider กลับมา
- ถ้าติดหลัง 13:30 ให้ใช้ SHA ล่าสุดที่เคยทดสอบจริง เก็บคำสั่ง, ผล และข้อจำกัดตามที่เห็น ไม่อ้างว่า tests หรือ Android ผ่านจากผลของอีก SHA
- P1 จัดเก็บ Kiro Activity Log JSON ที่ export จากการพัฒนาจริงและเก็บต้นฉบับของแต่ละเครื่องไว้ เผื่อขั้นตอนส่งของผู้จัดขอหลักฐานเพิ่มเติม ให้ P4 ตรวจเฉพาะความครบของไฟล์และสิทธิ์เปิด

## คำสั่งตรวจซ้ำ

```powershell
node preflight-event.cjs  # Run before editing starter files
aidlc doctor --offline   # Recheck AI-DLC after editing
node docs/competition/skillwar/check-event-api.cjs http://127.0.0.1:8080 --starter
node docs/competition/skillwar/check-event-api.cjs http://127.0.0.1:8080 --require-live
```

ชี้ URL ที่ backend ทำงานจริง หากใช้มือถือ USB ให้รัน backend บนเครื่องที่เสียบมือถือแล้วใช้ `adb reverse tcp:8080 tcp:8080` Kiro ที่เขียนโค้ดใช้การตั้งค่าของ Kiro ส่วน provider ที่แอปเรียกตอนรันใช้ credential และ URL ของ app backend ตามโจทย์วันแข่ง สองส่วนนี้ตรวจแยกกัน
## เคสพิชแม่มีนบุรี: เพิ่มในงานของ P1–P3

ข้อมูลเคสอยู่ใน `contracts/fixtures/minburi-pitch-demo.json` เป็นข้อมูลสมมติ รายการสิทธิมีแหล่งอ้างอิง แต่ต้องตรวจเงื่อนไขและยอดกับหน่วยงาน แสดง `DEMO / MOCK` และ `รอตรวจยอด` เสมอ ห้ามนำบทพูดมาตอบแทนผล AI ที่รันจริง

P1 ให้ AI รับทั้งคำขอเช็กน้ำท่วมและหางานในบทสนทนาเดียว ถามข้อมูลบ้านที่ยังไม่ทราบ ใช้ผลจากเครื่องมือคืนสิทธิที่เกี่ยวข้อง และเปลี่ยนตัวกรองตามคำตอบล่าสุด โดยไม่เขียนข้อมูลหรือบันทึกแผนก่อนผู้ใช้ยืนยัน P3 เชื่อม persona และสองรายการสิทธิกับข้อมูลจำลอง ตรวจว่าบ้านไม่ท่วมไม่คืนผลบ้าน และเตรียมงานครัวกับแม่บ้านในมีนบุรีอย่างน้อยประเภทละสองรายการ P2 ต่อหน้าความยินยอม ThaID จำลอง การ์ดสิทธิ รายละเอียด ตัวกรองงาน บันทึก และ Home โดยให้ข้ามการเชื่อมได้ P4 ใช้ภาพและผลจากเส้นที่ทีมทดสอบผ่านจริง

ตรวจบนเครื่องก่อนซ้อมพิช: ใช้บัญชีเดโมใหม่ → เชื่อมหรือข้าม ThaID → เล่าเหตุและงาน → ตอบเรื่องบ้าน → ตรวจสิทธิและยอดที่ยังไม่ทราบ → ตรวจงานแม่บ้านหรือครัว → บอกว่าทำครัวอย่างเดียว → บันทึกหนึ่งงาน → กลับ Home และเปิดสิทธิเดิม กดยืนยันซ้ำต้องไม่เกิดงานซ้ำ ตรวจกรณีบ้านไม่ท่วมและ AI timeout แยกด้วย

## เช็กลิสต์ร่วมก่อน freeze: แม่มีนบุรี

P1 จด SHA รวม, API URL, provider/model, APK และ DB hash พร้อมผลที่เห็นจริง P2 กดบน Android เมื่อมีเครื่อง P3 ตรวจ HTTP และฐานเดียวกับที่ AI ใช้ ไม่ใช้ `--starter` แทนผล live หรือผล UI

1. เริ่ม persona ใหม่ ยินยอม แล้วลองเชื่อมและข้าม ThaID จำลอง เปิดแชตถามสิทธิและงานในเรื่องเดียวกัน การ์ดสิทธิเป็นข้อมูลควรตรวจต่อและยอดที่ไม่ทราบแสดงรอตรวจ
2. ลองบ้านเสียหายและไม่เสียหายแยกกัน ตรวจผล preview ไม่เขียน facts กดปฏิเสธแล้วข้อมูลเดิมไม่เปลี่ยน กดยืนยันแล้ว Home อ่านค่าที่บันทึก ลอง retry action เดิมและ action เก่าหลังข้อมูลใหม่ ต้องไม่เขียนซ้ำหรือทับค่าล่าสุด
3. ค้นงานแม่บ้านและครัวในมีนบุรี ตรวจทั้งสองประเภท จากนั้นขอครัวอย่างเดียว ตรวจว่าไม่เหลืองานแม่บ้าน ลองไม่พบงานและขยายเขตเมื่อผู้ใช้เลือก ตรวจ ID, source URL และป้าย mock จากฐานจริง
4. บันทึกงานหนึ่งรายการ ยืนยันซ้ำต้องได้ task เดิม ทดลองอีก device และ restart แล้วตรวจข้อมูลแยกเครื่องและอ่านกลับได้ ทดสอบบริการ กทม. ฐานพร้อม ผลว่าง และฐานไม่พร้อมโดยไม่แต่งผล
5. ทดสอบ provider timeout แล้วแสดง fallback ตามจริง และทดสอบ live provider แยก จดผลผ่าน/ไม่ผ่าน พร้อมเหตุขัดข้อง ส่งผลและหลักฐานจริงให้ P4

ตรวจ schema, จำนวนรายการ, ID และ source ในสำเนา SQLite ที่ export ก่อนใช้ สคริปต์ `contracts/fixtures/seed-minburi-pitch-jobs.js` ใช้เฉพาะเมื่อจำเป็นด้วย `node contracts/fixtures/seed-minburi-pitch-jobs.js <scratch-catalogue.db>` หลังตรวจฐานและตรวจผลบนฐาน scratch ห้าม seed ฐานต้นฉบับหรือสรุปจำนวนจากสคริปต์เพียงอย่างเดียว
