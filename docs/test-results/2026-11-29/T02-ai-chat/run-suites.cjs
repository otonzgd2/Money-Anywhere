const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../../../..');
const evidence = path.join(__dirname, 'evidence');
const scratch = fs.mkdtempSync(path.join(__dirname, 'suite-tmp-'));
const env = { ...process.env, TEMP: scratch, TMP: scratch, DATA_FILE: '',
  AI_BASE_URL: '', AI_API_KEY: '', AI_LOG_FILE: '', RETENTION_DAYS: '0',
  GUARD_MODE: 'soft', JOB_AUTO_SYNC: '0' };
delete env.CHAT_JOB_DATA_MODE;
fs.mkdirSync(evidence, { recursive: true });

try {
  for (const suite of ['guard', 'manual']) {
    const args = ['--test', '--test-reporter=spec', `contracts/test-thang-rot-${suite}.js`];
    const run = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 120_000 });
    fs.writeFileSync(path.join(evidence, `${suite}.log`), [
      `command: node ${args.join(' ')}`, `node: ${process.version}`,
      `exit code: ${run.status ?? 'none'}`, `signal: ${run.signal ?? 'none'}`, '',
      run.stdout, run.stderr, run.error?.code,
    ].filter(value => value !== undefined).join('\n'));
    console.log(`${suite}: exit ${run.status ?? 'none'}`);
    if (run.status !== 0) process.exitCode = 1;
  }
} finally {
  const ownScratch = fs.realpathSync(scratch);
  if (path.dirname(ownScratch) === fs.realpathSync(__dirname) && path.basename(ownScratch).startsWith('suite-tmp-')) {
    fs.rmSync(ownScratch, { recursive: true, force: true });
  }
}
