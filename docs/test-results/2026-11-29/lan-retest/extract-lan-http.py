"""Extract JSON requests and replies to the QA LAN API from an emulator PCAP."""
import argparse
import bisect
import gzip
import ipaddress
import json
import struct
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

SERVER = ipaddress.IPv4Address("172.17.40.29").packed
PORT = 8080


def packets(capture):
    with capture.open("rb") as file:
        header = file.read(24)
        assert header[:4] == b"\xd4\xc3\xb2\xa1", "Expected little-endian PCAP"
        assert struct.unpack_from("<I", header, 20)[0] == 1, "Expected Ethernet"
        while len(preamble := file.read(16)) == 16:
            seconds, microseconds, captured, _ = struct.unpack("<IIII", preamble)
            frame = file.read(captured)
            if len(frame) != captured:
                break
            if len(frame) < 54 or frame[12:14] != b"\x08\x00" or frame[23] != 6:
                continue
            ip = frame[14:]
            head = (ip[0] & 15) * 4
            source, destination = ip[12:16], ip[16:20]
            total = struct.unpack_from(">H", ip, 2)[0]
            tcp = ip[head:total]
            if len(tcp) < 20:
                continue
            src_port, dst_port, sequence = struct.unpack_from(">HHI", tcp)
            if destination == SERVER and dst_port == PORT:
                key, direction = (source, src_port), "requests"
            elif source == SERVER and src_port == PORT:
                key, direction = (destination, dst_port), "responses"
            else:
                continue
            payload = tcp[(tcp[12] >> 4) * 4:]
            if payload:
                yield key, direction, sequence, seconds + microseconds / 1_000_000, payload


def assemble(segments):
    result, starts, times = bytearray(), [], []
    expected = None
    for sequence, stamp, payload in sorted(segments, key=lambda item: (item[0], -len(item[2]))):
        if expected is None:
            expected = sequence
        if sequence > expected:
            break
        unseen = payload[expected - sequence:]
        if unseen:
            starts.append(len(result))
            times.append(stamp)
            result.extend(unseen)
            expected += len(unseen)
    return bytes(result), starts, times


def chunks(stream, cursor):
    output = bytearray()
    while True:
        stop = stream.index(b"\r\n", cursor)
        length = int(stream[cursor:stop].split(b";", 1)[0], 16)
        cursor = stop + 2
        if length == 0:
            if stream[cursor:cursor + 2] == b"\r\n":
                return bytes(output), cursor + 2
            return bytes(output), stream.index(b"\r\n\r\n", cursor) + 4
        if stream[cursor + length:cursor + length + 2] != b"\r\n":
            raise ValueError("Incomplete chunk")
        output.extend(stream[cursor:cursor + length])
        cursor += length + 2


def messages(segments):
    stream, starts, times = assemble(segments)
    cursor = 0
    while cursor < len(stream):
        try:
            stop = stream.index(b"\r\n\r\n", cursor)
            head = stream[cursor:stop].decode("iso-8859-1").split("\r\n")
            first = head.pop(0)
            headers = {key.lower(): value.strip() for key, value in
                       (line.split(":", 1) for line in head if ":" in line)}
            begin = stop + 4
            if "chunked" in headers.get("transfer-encoding", "").lower():
                body, next_message = chunks(stream, begin)
            else:
                length = int(headers.get("content-length", 0))
                next_message = begin + length
                if len(stream) < next_message:
                    break
                body = stream[begin:next_message]
            if "gzip" in headers.get("content-encoding", "").lower():
                body = gzip.decompress(body)
            try:
                data = json.loads(body) if body else None
            except (ValueError, UnicodeError):
                data = None
            stamp = times[bisect.bisect_right(starts, cursor) - 1]
            yield stamp, first, headers, data
            cursor = next_message
        except (ValueError, EOFError):
            break


def select(route, response):
    if not isinstance(response, dict):
        return None
    fields = ("code", "message", "id", "title", "ideaId", "moneyId", "opportunityId",
              "doneCount", "steps", "events", "purpose", "purposes", "version", "commit",
              "ai", "dataStatus", "mode", "aiStatus", "conversationId", "reply",
              "quickReplies", "step", "guard", "jobSearch", "pendingActions",
              "target", "total", "gap", "reach", "status", "monthly", "oneTime")
    subset = {key: response[key] for key in fields if key in response}
    if "/opportunity" in route or "/ai/conversations" in route:
        links = ("opportunityId", "title", "district", "sourceStatus", "dataStatus", "actionId")
        if "opportunityLinks" in response:
            subset["opportunityLinks"] = [
                {key: row[key] for key in links if key in row} for row in response["opportunityLinks"]
            ]
    if route.split("?")[0] == "/v1/tasks" and "items" in response:
        subset["items"] = [
            {key: row[key] for key in ("id", "title", "ideaId", "moneyId", "opportunityId",
                                      "doneCount", "status") if key in row}
            for row in response["items"]
        ]
    if "/plans/goal" in route:
        subset["parts"] = [
            {key: row[key] for key in ("title", "net", "kind", "assumptions") if key in row}
            for row in response.get("parts", [])
        ]
    if "/actions/" in route and isinstance(response.get("result"), dict):
        subset["actionResult"] = {
            key: response["result"][key] for key in ("id", "title", "ideaId", "moneyId",
                                                    "opportunityId", "doneCount", "status")
            if key in response["result"]
        }
    return subset


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("capture", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("private_devices", type=Path)
    args = cli.parse_args()
    flows = defaultdict(lambda: defaultdict(list))
    for key, direction, sequence, stamp, payload in packets(args.capture):
        flows[key][direction].append((sequence, stamp, payload))
    joined = []
    for flow in flows.values():
        requests = list(messages(flow["requests"]))
        responses = list(messages(flow["responses"]))
        for request, reply in zip(requests, responses):
            if request[1].startswith("HTTP/") or not reply[1].startswith("HTTP/"):
                continue
            joined.append((request, reply))
    aliases, result = {}, []
    for (stamp, first, head, payload), (_, status_line, headers, data) in sorted(joined, key=lambda pair: pair[0][0]):
        method, route, _ = first.split(" ", 2)
        if not route.startswith("/v1/"):
            continue
        device = head.get("x-device-id")
        alias = aliases.setdefault(device, f"android-{len(aliases) + 1}") if device else None
        result.append({
            "pcapTimestamp": datetime.fromtimestamp(stamp, timezone.utc).isoformat(),
            "host": head.get("host"),
            "device": alias, "method": method, "route": route,
            "status": int(status_line.split(" ", 2)[1]),
            "requestId": headers.get("x-request-id"),
            "input": payload if method in {"POST", "PATCH", "PUT"} else None,
            "result": select(route, data)
        })
    args.output.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in result), encoding="utf-8")
    args.private_devices.write_text(json.dumps({alias: device for device, alias in aliases.items()}), encoding="utf-8")
    print(f"{len(result)} APP requests to LAN, {len(aliases)} Android device scopes")

if __name__ == "__main__":
    main()

