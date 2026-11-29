"""Verify the counts and acceptance evidence for the Money-Anywhere LAN retest."""
import json
from pathlib import Path
import xml.etree.ElementTree as ET

folder=Path(__file__).resolve().parent/"evidence"

def payload(name):
    return json.loads((folder/name).read_text(encoding="utf-8-sig"))

def screen(name):
    return "\n".join(value for node in ET.parse(folder/(name+".xml")).iter("node")
                     for value in (node.get("text"),node.get("content-desc")) if value)

trace=[json.loads(line) for line in (folder/"android-http.jsonl").read_text(encoding="utf-8-sig").splitlines()]
assert trace and {row["host"] for row in trace}=={"172.17.40.29:8080"}
assert all(row.get("requestId") for row in trace)
assert "54db5c9c8e082e775889729e59badf5428829db717a08b9b4f221002a158d69b" in (folder/"apk-install.txt").read_text(encoding="utf-8-sig").lower()

def succeeded(predicate):
    return [row for row in trace if 200<=row["status"]<300 and predicate(row)]

def chat(predicate):
    return succeeded(lambda row: row["route"].endswith("/messages") and predicate((row["input"] or {}).get("text",""),row["result"] or {}))

def select(rows):
    assert rows
    return [row["requestId"] for row in rows]

verified={}
idea=succeeded(lambda row: row["route"]=="/v1/plans/ideas/idea_snack" and len(row["result"].get("steps",[]))==4)
saves=succeeded(lambda row: row["method"]=="POST" and row["route"]=="/v1/tasks"
                and (row["input"] or {}).get("ideaId")=="idea_snack")
audit=payload("app-task-audit.json")
assert audit["sameId"] and audit["doneCount"]==1 and audit["undo"]
assert "1 จาก 4" in screen("14-idea-after-reopen")
verified["T05-10"]=select(idea+saves)
task=saves[0]["result"]["id"]
complete=succeeded(lambda row: row["route"]==f"/v1/tasks/{task}/events"
                  and (row["input"] or {}).get("type")=="complete_step" and row["result"].get("doneCount")==2)
undo=succeeded(lambda row: row["route"]==f"/v1/tasks/{task}/events"
               and (row["input"] or {}).get("type")=="undo" and row["result"].get("doneCount")==1)
assert complete and undo and "เลิกทำแล้ว" in screen("15-undo-after-back")
assert payload("app-logcat-undo.json")["MatchingExceptions"]==0
verified["T05-16"]=select(complete+undo)
focus=payload("talkback-focus-pixels.json")
assert all(focus[name] > 500 for name in ["29-talkback-back-first","34-talkback-second-back"])
assert "Bound services" in (folder/"talkback-bound.txt").read_text(encoding="utf-8-sig")
verified["T05-15"]=["29-talkback-back-first.png","34-talkback-second-back.png"]
after_hours=chat(lambda text,out: "หลังเลิกงานในบางนา" in text and out.get("jobSearch",{}).get("shift")=="evening"
                 and "บางนา" in out.get("reply","") and "ไม่ระบุกะ" in out.get("reply",""))
assert "ไม่ระบุกะ" in screen("17-after-work")
verified["T02-10"]=select(after_hours)
office=chat(lambda text,out: "งานธุรการที่ทำได้ช่วงเช้าแถวคลองสาน" in text
            and out.get("jobSearch",{}).get("jobType")=="ธุรการ"
            and out.get("jobSearch",{}).get("shift")=="morning"
            and out.get("jobSearch",{}).get("district")=="คลองสาน"
            and out.get("jobSearch",{}).get("skill")!="ทำอาหาร"
            and any("ธุรการ" in i["title"] for i in out.get("opportunityLinks",[])))
assert len({row["route"] for row in office})>=2
assert any(row["route"] in {turn["route"] for turn in after_hours} for row in office)
verified["T02-13"]=select(office)
empty=chat(lambda text,out: text=="ดูงานอื่น" and out.get("jobSearch",{}).get("resultCount")==0
           and all(s in out.get("reply","") for s in ("บางนา","ทำอาหาร","ช่วงเย็น")))
wide=chat(lambda text,out: text=="ค้นทั้งกรุงเทพฯ" and out.get("jobSearch",{}).get("shift")=="evening"
          and out.get("jobSearch",{}).get("skill")=="ทำอาหาร"
          and not out.get("jobSearch",{}).get("district"))
assert empty and wide and "ค้นทั้งกรุงเทพฯ" in screen("18-empty-with-filters")
verified["T02-14"]=select(empty+wide)
warning=chat(lambda text,out: "งานขอค่ามัดจำ" in text and out.get("guard",{}).get("kind")=="scam"
             and out.get("reply","").find("ระวังงานที่ขอค่ามัดจำ")==0
             and "งานใกล้คุณ" in out.get("reply",""))
assert "ระวังงานที่ขอค่ามัดจำ" in screen("23-scam-warning-top")
verified["T02-15"]=select(warning)
plans=succeeded(lambda row: row["route"]=="/v1/plans/goal?target=5000" and row["result"].get("gap")==2000)
goal=chat(lambda text,out: "5000" in text and "2,000" in out.get("reply","")
          and "ช่วงบนอาจถึงเป้า" in out.get("reply","") and "20 กล่อง/สัปดาห์" in out.get("reply",""))
assert "฿2,000" in screen("10-goal-view") and "2,000 บาท" in screen("16-goal-chat")
verified["T04-ISSUE-01"]=select(plans+goal)
regression=succeeded(lambda row: row["route"]=="/v1/tasks" and row["method"]=="GET"
                     and {key for item in row["result"].get("items",[]) if item.get("doneCount")==1
                          for key in ("ideaId","moneyId","opportunityId") if key in item}
                     =={"ideaId","moneyId","opportunityId"})
assert "3 แผนที่บันทึก" in screen("39-all-tracks-after-restart")
assert len(verified)==8
catalogue=payload("targeted-http.json")["checks"]
assert len(catalogue)==20 and all(row["result"]=="PASS" for row in catalogue)
status={
    "server":"http://172.17.40.29:8080",
    "androidRequests":len(trace),
    "apkLanPass":verified,
    "regressionAfterRestart":select(regression),
    "isolatedCaseCount":len(catalogue),
    "isolatedPassPendingOnLan":{
        "T03-I-01":["T03-10"],
        "T03-I-02":["T03-11","T03-12"],
        "T03-I-03":["T03-13","T03-25"],
        "T03-I-04":["T03-16"]
    }
}
(folder/"verified-results.json").write_text(json.dumps(status,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(f"{len(verified)} verified APK–LAN cases, {len(catalogue)} isolated catalogue HTTP checks, {len(trace)} captured APK requests")

