import collections, ipaddress, json, struct, sys
from datetime import datetime,timezone
from pathlib import Path
captures=collections.Counter(); times=[]
peer=ipaddress.IPv4Address("172.17.40.29").packed
with Path(sys.argv[1]).open("rb") as file:
    hdr=file.read(24)
    assert hdr[:4]==b"\xd4\xc3\xb2\xa1" and struct.unpack_from("<I",hdr,20)[0]==1
    while len(pre:=file.read(16))==16:
        s,us,sz,_=struct.unpack("<IIII",pre); raw=file.read(sz)
        if len(raw)!=sz: break
        if len(raw)<54 or raw[12:14]!=b"\x08\x00" or raw[23]!=6: continue
        ip=raw[14:]; tcp=ip[(ip[0]&15)*4:]
        if len(tcp)<20: continue
        src,dst=struct.unpack_from(">HH",tcp)
        syn=bool(tcp[13]&2); ack=bool(tcp[13]&16)
        if ip[16:20]==peer and dst==8080 and syn and not ack:
            captures["outboundSyn"]+=1
            times.append(datetime.fromtimestamp(s+us/1e6,timezone.utc).isoformat())
        if ip[12:16]==peer and src==8080 and syn and ack: captures["inboundSynAck"]+=1
summary={"target":"172.17.40.29:8080","outboundSyn":captures["outboundSyn"],
"inboundSynAck":captures["inboundSynAck"],"firstSyn":times[0] if times else None,
"lastSyn":times[-1] if times else None}
Path(sys.argv[2]).write_text(json.dumps(summary,indent=2)+"\n",encoding="utf-8")
print(json.dumps(summary))

