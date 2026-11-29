"""Capture the active emulator and execute explicit ADB UI actions for T05."""
import base64
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

ADB = r'D:/Android/Sdk/platform-tools/adb.exe'
SERIAL = 'emulator-5554'
PACKAGE = 'com.moneyanywhere.money_anywhere.qa_dev1129'
EVIDENCE = Path(__file__).resolve().parent / 'evidence'
REMOTE_XML = '/data/local/tmp/ma-dev1129-hierarchy.xml'


def adb(*args, check=True):
    return subprocess.run([ADB, '-s', SERIAL, *map(str, args)], check=check, capture_output=True)


def command(*args):
    result = adb(*args)
    return result.stdout.decode('utf-8', 'replace').strip()


def dump():
    command('shell', 'uiautomator', 'dump', REMOTE_XML)
    return adb('exec-out', 'cat', REMOTE_XML).stdout


def nodes(xml):
    for node in ET.fromstring(xml).iter('node'):
        label = node.get('text') or node.get('content-desc')
        if not label:
            continue
        coords = tuple(map(int, re.findall(r'\d+', node.attrib['bounds'])))
        yield label, coords, node.attrib


def items(xml):
    for label, coords, attrs in nodes(xml):
        print(f'{coords} {attrs["class"]} clickable={attrs["clickable"]} {label!r}')


def click(match, which=0):
    candidates = [(label, coords) for label, coords, _ in nodes(dump()) if re.search(match, label)]
    if len(candidates) <= which:
        raise SystemExit(f'No match {match!r} index {which}; candidates={candidates!r}')
    label, (x1, y1, x2, y2) = candidates[which]
    print(f'Tap {label!r} at {(x1 + x2) // 2}, {(y1 + y2) // 2}')
    command('shell', 'input', 'tap', (x1 + x2) // 2, (y1 + y2) // 2)


def capture(name):
    xml = dump()
    (EVIDENCE / f'{name}.xml').write_bytes(xml)
    (EVIDENCE / f'{name}.png').write_bytes(adb('exec-out', 'screencap', '-p').stdout)
    items(xml)


def main():
    op, *args = sys.argv[1:]
    if op == 'cap':
        capture(args[0])
    elif op == 'screen':
        (EVIDENCE / f'{args[0]}.png').write_bytes(adb('exec-out', 'screencap', '-p').stdout)
    elif op == 'show':
        items(dump())
    elif op == 'click':
        click(args[0], int(args[1]) if len(args) > 1 else 0)
    elif op in ('tap', 'swipe', 'keyevent'):
        command('shell', 'input', op, *args)
    elif op == 'start':
        print(command('shell', 'am', 'start', '-W', '--user', args[0], '-n',
                      PACKAGE + '/com.moneyanywhere.money_anywhere.MainActivity'))
    elif op == 'stop':
        print(command('shell', 'am', 'force-stop', '--user', args[0], PACKAGE))
    elif op == 'type':
        value = base64.b64encode(args[1].encode('utf-8')).decode('ascii')
        print(command('shell', 'am', 'broadcast', '--user', args[0], '-a', 'local.maqat05.TYPE',
                      '-p', 'local.maqat05.ime', '--es', 'utf8', value))
    elif op == 'cmd':
        print(command(*args))
    elif op == 'sequence':
        for action in args:
            x, y = action.split(',')
            command('shell', 'input', 'tap', x, y)
            time.sleep(0.6)
    else:
        raise SystemExit(f'Unknown operation: {op}')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
