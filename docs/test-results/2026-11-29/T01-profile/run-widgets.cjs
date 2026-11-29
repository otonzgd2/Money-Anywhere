const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createServer } = require('../../../../contracts/mock-server');

const app = path.resolve(__dirname, '../../../../app');
const staging = fs.mkdtempSync(path.join(__dirname, 'widget-temp-'));
const flags = process.argv.slice(2);
const flutter = flags.find(arg => arg !== '--app-only') ?? 'C:/src/flutter';
const temp = path.join(staging, 'temp');
const trace = fs.createWriteStream(path.join(__dirname, 'widget-http.jsonl'));
const traces = [];
const env = Object.fromEntries(['Path', 'SystemRoot', 'WINDIR', 'ComSpec', 'PATHEXT', 'NUMBER_OF_PROCESSORS',
  'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432', 'ProgramData', 'SystemDrive', 'PROCESSOR_ARCHITECTURE']
  .map(key => [key, process.env[key]]));
Object.assign(env, { TEMP: temp, TMP: temp, TMPDIR: temp, APPDATA: temp, LOCALAPPDATA: temp,
  USERPROFILE: temp, CI: 'true', FLUTTER_SUPPRESS_ANALYTICS: 'true', DART_SUPPRESS_ANALYTICS: 'true' });

function stage(relative) {
  const output = path.join(staging, relative);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.cpSync(path.join(app, relative), output, { recursive: true });
}

async function runFlutter(filename, args) {
  const dart = path.join(flutter, 'bin/cache/dart-sdk/bin/dart.exe');
  const snapshot = path.join(flutter, 'bin/cache/flutter_tools.snapshot');
  const fd = fs.openSync(path.join(__dirname, filename), 'w');
  const parameters = [snapshot, '--no-version-check', '--suppress-analytics', ...args];
  const flutterTemp = fs.mkdtempSync(path.join(temp, 'suite-'));
  try {
    fs.writeSync(fd, `> ${dart} ${parameters.join(' ')}\n`);
    const child = spawn(dart, parameters, { cwd: staging, timeout: 90_000,
      env: { ...env, TEMP: flutterTemp, TMP: flutterTemp, TMPDIR: flutterTemp }, stdio: ['ignore', fd, fd] });
    const [exit, signal] = await once(child, 'close');
    fs.writeSync(fd, `\nexit=${exit}${signal ? ` signal=${signal}` : ''}\n`);
    return exit;
  } finally {
    fs.closeSync(fd);
  }
}

(async () => {
  fs.mkdirSync(temp);
  for (const entry of ['lib', 'assets', 'pubspec.yaml', 'pubspec.lock', '.dart_tool/package_config.json',
    '.dart_tool/package_graph.json', 'test/thang_rot_flow_test.dart', 'test/profile_overview_test.dart',
    'test/thang_rot_profile_handoff_test.dart']) stage(entry);
  fs.copyFileSync(path.join(__dirname, 'profile_ui_test.dart'), path.join(staging, 'test/profile_ui_test.dart'));
  const flowPath = path.join(staging, 'test/thang_rot_flow_test.dart');
  const existing = fs.readFileSync(flowPath, 'utf8');
  const extra = fs.readFileSync(path.join(__dirname, 'onboarding_cases.dart.txt'), 'utf8');
  fs.writeFileSync(flowPath, existing
    .replace('Completer<Map<String, dynamic>>? pendingSave;', 'Completer<Map<String, dynamic>>? pendingSave, pendingAssessment;')
    .replace("case '/v1/money':", "case '/v1/money':\n        if (pendingAssessment case final pending?) return pending.future;")
    .replace('  const jobCategories', `${extra}\n  const jobCategories`));
  const server = createServer({ appMode: 'demo', demo: true, govConnected: true, jobs: false, retentionDays: 0,
    clock: () => Date.parse('2026-11-29T09:00:00+07:00'), integrationKey: 't01-local-unused',
    aiLogFile: '', aiOptions: { baseUrl: '', apiKey: '' }, fetch: async () => { throw new Error('External fetch blocked'); } });
  server.on('request', (req, res) => res.on('finish', () => {
    const device = req.headers['x-device-id'];
    const scope = device?.includes('-demo-') ? device.split('-demo-').at(-1) : device ? 'primary' : 'public';
    const entry = { method: req.method, path: req.url, scope, status: res.statusCode };
    traces.push(entry);
    trace.write(JSON.stringify(entry) + '\n');
  }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const args = ['test', '--no-pub', '--reporter', 'expanded', '--concurrency=1'];
    const widgetExit = await runFlutter('widget-app-http.log', [...args,
      `--dart-define=T01_HTTP_URL=${origin}`, 'test/profile_ui_test.dart']);
    const deletes = traces.filter(x => x.method === 'DELETE' && x.path === '/v1/me');
    const expected = ['primary', 'thang-rot-onboarding', 'gov-prefill-chat', 'gov-prefill-selection', 'dmytax'];
    const deletesMatch = deletes.length === expected.length && expected.every(scope => deletes.some(x => x.scope === scope && x.status === 204));
    trace.write(JSON.stringify({ check: 'five UI-initiated DELETE requests', expected, deletesMatch, widgetExit }) + '\n');
    if (widgetExit !== 0 || !deletesMatch) process.exitCode = 1;
    if (flags.includes('--app-only')) return;
    const profileExit = await runFlutter('widget-profile.log', [...args, 'test/profile_overview_test.dart']);
    const handoffExit = await runFlutter('widget-profile-handoff.log', [...args, 'test/thang_rot_profile_handoff_test.dart']);
    const flowExit = await runFlutter('widget-onboarding.log', [...args,
      '--name', 'T01-|AC-0[234]|connection error|synthetic previews render|unavailable preview', 'test/thang_rot_flow_test.dart']);
    if ([profileExit, handoffExit, flowExit].some(exit => exit !== 0)) process.exitCode = 1;
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  trace.write(JSON.stringify({ fatal: error.message }) + '\n');
  process.exitCode = 1;
}).finally(() => {
  trace.write(JSON.stringify({ exit: process.exitCode ?? 0 }) + '\n');
  trace.end();
  if (path.dirname(path.resolve(staging)) === path.resolve(__dirname)) {
    fs.rmSync(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
