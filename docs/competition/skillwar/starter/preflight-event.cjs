const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = __dirname;
const inventory = JSON.parse(readFileSync(join(root, 'STARTER-INVENTORY.json'), 'utf8'));
const mismatches = inventory.files.filter(({ path, sha256 }) => {
  try { return createHash('sha256').update(readFileSync(join(root, path))).digest('hex') !== sha256; }
  catch { return true; }
});
if (mismatches.length) {
  console.error('FAIL Starter files changed or missing: ' + mismatches.map(file => file.path).join(', '));
  process.exitCode = 1;
} else {
  console.log(`PASS ${inventory.files.length} starter file hashes`);
}

const nodeOk = Number(process.versions.node.split('.')[0]) >= 24;
console.log(`${nodeOk ? 'PASS' : 'FAIL'} Node ${process.versions.node} (24+)`);
if (!nodeOk) process.exitCode = 1;

function check(command, args, { optional = false, windowsBatch = false } = {}) {
  const useCmd = process.platform === 'win32' && windowsBatch;
  const proc = spawnSync(useCmd ? 'cmd.exe' : command,
    useCmd ? ['/d', '/c', command, ...args] : args,
    { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 90000 });
  const ok = proc.status === 0;
  if (!ok && !optional) process.exitCode = 1;
  const lines = (proc.stdout || proc.stderr || proc.error?.message || '').trim();
  console.log(`${ok ? 'PASS' : optional ? 'CHECK' : 'FAIL'} ${command} ${args.join(' ')}${lines ? '\n' + lines : ''}`);
  return ok ? lines : '';
}

check('git', ['--version']);
check('flutter', ['--version'], { windowsBatch: true });
check('kiro-cli', ['--version'], { optional: true });
if (check('aidlc', ['--version'], { windowsBatch: true })) check('aidlc', ['doctor', '--offline', '--quiet'], { windowsBatch: true });
const adb = check('adb', ['devices'], { optional: true });
if (!/^\S+\s+device\s*$/m.test(adb)) console.log('CHECK Attach a USB device or start an emulator and retry before rehearsal.');
