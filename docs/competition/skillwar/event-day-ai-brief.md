# พรอมต์ Kiro สำหรับวันแข่งทางรอด

เริ่มที่ `event-brief.md` แล้วใช้โจทย์ที่ผู้จัดประกาศวันงานตัดสินขอบเขต หากโจทย์เปลี่ยน ให้บันทึกว่า REQ ใดเปลี่ยนและปรับกรณีตรวจรับนั้น ส่วนชื่อคนและเครื่องที่รับผิดชอบค่อยเติมในไฟล์เดียวกัน

ชุดตั้งต้นมี Flutter shell, API พื้นฐาน, โครงสร้าง SQLite, ตัวอ่าน catalogue, กฎสวัสดิการและตัวเก็บข้อมูลที่ใช้ซ้ำได้ พร้อมสัญญา API และชุดตรวจ HTTP จากข้อมูลสมมติ โค้ดที่ทีมสร้างด้วย Kiro วันแข่งต้องเชื่อม AI กับเส้นทางใช้งานจริง และสะท้อนใน Activity Log ตาม Booklet หน้า 5–7 และ 11

## 1. เปิดโครงการและอ่านโจทย์

- เปิดโฟลเดอร์ชุดตั้งต้นใน Kiro หลังเริ่มงาน เปิด `event-brief.md` แล้วบันทึกโจทย์ขยาย ข้อมูลที่อนุญาต และผู้รับผิดชอบ
- เปิด API และแอปจาก `START-HERE.md` ตรวจ `--starter` ก่อนแก้โค้ด และจด commit กับผลตรวจ
- ให้คนดู API เริ่มพรอมต์ A ขณะที่คนดู Flutter เตรียม layout และเชื่อม health จาก shell ทั้งสองฝั่งยึด `contracts/openapi.yaml`

## 2. พรอมต์ A สำหรับ AI และ API

```text
Read event-brief.md first, then contracts/openapi.yaml (AgentTurn, PendingAction,
and ActionResult), docs/competition/skillwar/full-score-spec.md (D2 and S1–S2),
and the P04, P05, P12 and P13 cases in qa-scenarios.json. Inspect the running
starter and reuse its catalogue, consent and storage interfaces.

Build the first end-to-end path with Kiro. Add a consent-gated conversation,
a configurable live provider and a read-only search_opportunities tool. Scope
search to the validated district, skill, shift and work mode; retain them when
asking for other jobs and exclude IDs shown. With missing or multiple districts,
ask instead of searching. Render a sourced no-match result with explicit
widening choices. Handle a provider timeout using live rule-based computation.

Mask OTP/PIN/passwords, account and card numbers at the input and profile
boundary before any provider request, history or trace. Report the real aiStatus.
Build up to three opportunityLinks from this turn's catalogue matches only.
Strip unsupported links, amounts and promises. Add confirm/reject using the
existing OpenAPI routes, verify listing availability at confirm, and make
retries with the same actionId return the original result with no duplicate.
Do not send prepared or recorded AI answers; keep trace to filter, tool/action
IDs and real outcomes. Record the Kiro changes and run the starter checks, then
the full HTTP checker when ready. Report failures with scenario IDs.
```

## 3. พรอมต์ B สำหรับ Flutter

```text
Read event-brief.md, the screen behavior in dev-spec.md, S3–S4 in
full-score-spec.md, and AgentTurn in contracts/openapi.yaml. Extend the existing
Flutter shell and API client. Build this path first: consent → Thai chat →
source-backed result → explicit save → open the saved plan. Keep the source
label on every mock row. Allow source launch only for HTTP(S) and show a clear
unavailable state. Preserve legacy replies without opportunityLinks and display
fallback status. On lost confirmation response, let users retry the same
action ID. On a closed-listing conflict, keep their other actions usable.
Verify large text, disabled source, old response, save/retry and plan navigation.
Run flutter analyze, flutter test, then build the debug APK.
```

## 4. พรอมต์ C สำหรับตรวจระบบและเตรียมขึ้นเวที

```text
Read event-brief.md and qa-scenarios.json. Start the built app and API without
altering the acceptance checks. Run the HTTP checker with --require-live after
configuring the event provider. Compare Bang Na, another district and a no-match
query; verify follow-up exclusion and consent before confirmation. Verify P12 and
P13 on Android with synthetic credentials, an unavailable source and a dropped
confirm response. Exercise a provider timeout and show its true fallback label.
Record the running SHA, test results, source data disclosure and remaining gaps.
Do not mark an Android or live check passed unless you observed it.
```

## 5. ตรวจส่งก่อน 14:00

- [ ] Repo ใหม่ในวันแข่ง กรรมการเปิดเข้าได้ และไม่มี commit ก่อน 09:45 น.
- [ ] Kiro Activity Log JSON มีหลักฐานพัฒนา AI จริง รวม prompt, tool, test และ commit ที่เกี่ยวข้อง
- [ ] Live Demo ใช้ APK และ backend จาก SHA ที่บันทึกไว้ ใช้คำขอสดและแสดงที่มาของผล
- [ ] ระบุรายการ pre-built, ชุดข้อมูล และ `DEMO / MOCK` ใน README ส่งงานและเด็ค
- [ ] วิดีโอสำรองไม่เกิน 3 นาที เด็คไม่เกิน 8 หน้าเนื้อหา และเปิดไฟล์จากอีกเครื่องได้
- [ ] ซ้อม 7 นาทีและ Q&A 2 นาที ตรวจ Android, ตัวอักษรใหญ่, USB/HDMI และ fallback

ใช้ [ตารางเวลาและสคริปต์สาธิต](event-runbook.md) กับ [กรณีทดสอบ P01–P13](qa-scenarios.json) ถ้าถึง checkpoint แล้วยังเชื่อมระบบไม่ครบ ให้รันเส้นทางแชตค้นงานและบันทึกแผนเส้นเดียวก่อนขยายหน้ารอง
