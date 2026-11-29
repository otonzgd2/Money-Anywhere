const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');

const root = path.resolve(__dirname, '../../../..');
const { createServer } = require(path.join(root, 'contracts/mock-server.js'));
const { createStore } = require(path.join(root, 'contracts/adapters/store.js'));
const command = 'node docs/test-results/2026-11-29/T03-catalogue/run-web.cjs';
const evidence = { command, checks: [] };

async function repeat(fn, message) {
  for (let i = 0; i < 125; i++) {
    const value = await fn();
    if (value) return value;
    await pause(80);
  }
  throw new Error(message);
}

async function withDebugger(socketUrl) {
  const socket = new WebSocket(socketUrl);
  await once(socket, 'open');
  const requests = new Map();
  let sequence = 0;
  socket.addEventListener('message', ({ data }) => {
    const response = JSON.parse(data);
    const pending = requests.get(response.id);
    if (pending) pending(response);
  });
  async function send(method, params) {
    const id = ++sequence;
    try {
      const response = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(method + ' timed out')), 8000);
        requests.set(id, result => { clearTimeout(timeout); resolve(result); });
        socket.send(JSON.stringify({ id, method, params }));
      });
      if (response.error) throw new Error(response.error.message);
      return response.result;
    } finally { requests.delete(id); }
  }
  return { socket, send };
}

async function run() {
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (!existsSync(chrome)) throw new Error('The local Chrome test binary was unavailable');
  const temp = mkdtempSync(path.join(__dirname, 'runtime-web-'));
  const db = path.join(temp, 'catalogue.db');
  const profile = path.join(temp, 'profile');
  let server, browser, browserExit, debuggerConnection;
  try {
    copyFileSync(path.join(root, 'docs/entities/database-script/demo/catalogue.db'), db);
    server = createServer({ jobDbFile: db, store: createStore({ file: '' }), appMode: 'demo', demo: true,
      govConnected: false, aiOptions: { baseUrl: '', apiKey: '' }, aiLogFile: null, retentionDays: 0,
      live: false, autoJobSync: false, jobs: false, demoJobRefresh: false, opportunitySearchCatalogue: 'sqlite' });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const original = await fetch(base + '/v1/opportunities?' + new URLSearchParams({ area: 'bangkok', districtCode: '1047', district: 'บางนา', group: 'job', dataMode: 'mock', limit: 2 }),
      { headers: { 'X-Device-Id': 't03-web-synthetic' } });
    assert.equal(original.status, 200);
    const { items } = await original.json();

    browser = spawn(chrome, ['--headless=new', '--window-size=1280,1000', '--disable-background-networking', '--disable-component-update',
      '--disable-sync', '--disable-extensions', '--disable-crash-reporter', '--no-first-run', '--no-default-browser-check',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
      `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
    browserExit = new Promise(resolve => { browser.once('exit', resolve); browser.once('error', resolve); });
    const port = await repeat(() => {
      try { return readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0]; } catch { return null; }
    }, 'Chrome did not start an isolated headless session');
    const info = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(5000) });
    evidence.browser = (await info.json()).Browser;
    const tabs = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) });
    debuggerConnection = await withDebugger((await tabs.json()).find(tab => tab.type === 'page').webSocketDebuggerUrl);
    const { send } = debuggerConnection;
    await send('Network.enable');
    await send('Network.setBlockedURLs', { urls: ['https://*'] });
    await send('Page.enable');
    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      return result.result?.value;
    }
    const documentWait = (expr, message) => repeat(() => evaluate(expr), message);
    async function screenshot(name) {
      const image = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      writeFileSync(path.join(__dirname, name), Buffer.from(image.data, 'base64'));
    }
    async function check(id, action) {
      try { evidence.checks.push({ id, result: 'PASS', observed: await action() }); }
      catch (error) { evidence.checks.push({ id, result: 'FAIL', error: error.message }); }
    }

    await check('T03-20', async () => {
      const records = [];
      for (const item of items) {
        assert.equal(new URL(item.provenance.sourceUrl).origin, base);
        await send('Page.navigate', { url: item.provenance.sourceUrl });
        const titleExpr = `document.querySelector('#record:not([hidden]) #record-title')?.textContent === ${JSON.stringify(item.title)}`;
        await documentWait(titleExpr, 'The Info page never showed the expected title ' + item.title);
        const record = await evaluate(`({ title: document.querySelector('#record-title').textContent, area: document.querySelector('#record-area').textContent,
          mock: document.querySelector('#record .badge').textContent, itemId: new URLSearchParams(location.search).get('id'),
          back: document.querySelector('#back').getAttribute('href'), conditions: document.querySelectorAll('#record-conditions li').length })`);
        assert.equal(record.itemId, item.id);
        assert.match(record.area, /บางนา/);
        assert.equal(record.mock, 'DEMO / MOCK');
        assert.ok(record.conditions > 0);
        records.push(record);
      }
      await screenshot('web-info.png');
      await evaluate(`document.querySelector('#back').click()`);
      await documentWait(`document.querySelectorAll('#results li').length === 20`, 'The list did not return with 20 full-time Bang Na jobs');
      const back = await evaluate(`({ district: document.querySelector('#district').value, category: document.querySelector('#category').value,
        entries: document.querySelectorAll('#results li').length })`);
      assert.deepEqual(back, { district: 'บางนา', category: 'job_full', entries: 20 });
      return { records, back };
    });

    await check('T03-21', async () => {
      await send('Page.navigate', { url: base + '/docs/mockups/opportunity-map.html' });
      await documentWait(`document.querySelectorAll('#pins .pin').length === 50`, 'Mockup never rendered the 50 district pins');
      await evaluate(`document.querySelector('#category').value = 'job'; document.querySelector('#category').dispatchEvent(new Event('change')); true`);
      const marker = `document.querySelector('#pins [title="เขตบางนา"]')`;
      await documentWait(`${marker}?.textContent === '60'`, 'Bang Na pin never showed 60 jobs');
      await evaluate(`${marker}.click()`);
      await documentWait(`document.querySelectorAll('#results li').length === 60`, 'The pin did not open a list of 60 jobs');
      const observed = await evaluate(`({ pin: ${marker}.getAttribute('aria-label'), district: document.querySelector('#district').value,
        category: document.querySelector('#category').value, listCount: document.querySelectorAll('#results li').length,
        firstId: new URL(document.querySelector('#results a').href).searchParams.get('id') })`);
      assert.deepEqual(observed, { pin: 'เขตบางนา 60 รายการ', district: 'บางนา', category: 'job', listCount: 60, firstId: items[0].id });
      await screenshot('web-map.png');
      return observed;
    });
  } finally {
    if (debuggerConnection) {
      try { await debuggerConnection.send('Browser.close'); } catch { browser?.kill(); }
      debuggerConnection.socket.close();
    } else if (browser && browser.exitCode === null) { browser.kill(); }
    if (browserExit) await Promise.race([browserExit, pause(2500)]);
    if (server?.listening) { const closed = once(server, 'close'); server.close(); await closed; }
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  }
}

(async () => {
  try { await run(); } catch (error) { evidence.error = error.message; }
  evidence.exit = evidence.error ? 2 : evidence.checks.some(result => result.result === 'FAIL') ? 1 : 0;
  const output = JSON.stringify(evidence, null, 2) + '\n';
  writeFileSync(path.join(__dirname, 'web-results.json'), output);
  process.stdout.write(output);
  process.exitCode = evidence.exit;
})();
