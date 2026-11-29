// Node 22+, Chrome/Edge. Run: node docs/product/sources/check-bangkok-benefits.cjs
// CHROME_PATH overrides the browser. --artifacts <directory> keeps QA screenshots.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');

const option = name => process.argv[process.argv.indexOf(name) + 1];
const baseline = process.argv.includes('--baseline');
const artifacts = process.argv.includes('--artifacts') ? path.resolve(option('--artifacts')) : null;
const browserPath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(file => fs.existsSync(file));
assert.ok(browserPath, 'Set CHROME_PATH to a Chrome/Edge executable');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'bangkok-benefits-browser-'));
const browser = spawn(browserPath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--disable-background-networking', `--user-data-dir=${temporary}`, 'about:blank',
], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
let socket;
let nextId = 0;
const pending = new Map();
const errors = [];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const failures = [];
async function check(name, run) {
  try { await run(); console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL ${name}: ${error.message}`); }
}
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const file = path.join(__dirname, 'bangkok-benefits-2026-11-27.html');
const url = pathToFileURL(file).href;
async function open(hash = '') {
  await send('Page.navigate', { url: url + hash });
  for (let i = 0; i < 100; i++) {
    if (await evaluate(`location.href === ${JSON.stringify(url + hash)} && document.readyState === 'complete' && !document.querySelector('#filters').hidden`)) {
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      return;
    }
    await pause(30);
  }
  throw new Error('Page did not load');
}
const visibleIds = () => evaluate("Array.from(document.querySelectorAll('tbody tr:not([hidden])'), row => row.id)");
async function setFilter(selector, value) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(value)}; document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new Event('input', {bubbles:true}))`);
}
async function screenshot(name) {
  if (!artifacts) return;
  const result = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(artifacts, name + '.png'), Buffer.from(result.data, 'base64'));
}
async function main() {
  let stderr = '';
  browser.stderr.on('data', chunk => { stderr += chunk.toString(); });
  for (let i = 0; i < 150 && !stderr.includes('DevTools listening on'); i++) {
    if (browser.exitCode !== null) throw new Error(`Browser exited: ${stderr}`);
    await pause(40);
  }
  const endpoint = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
  assert.ok(endpoint, `No browser debugging endpoint: ${stderr}`);
  const origin = new URL(endpoint).origin.replace('ws:', 'http:');
  const targets = await (await fetch(origin + '/json/list')).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await open();
  const snapshot = await evaluate(`Array.from(document.querySelectorAll('tbody tr'), row => ({
    id: row.id, groups: row.dataset.groups, scope: row.dataset.scope,
    cells: Array.from(row.cells, cell => Array.from(cell.childNodes).filter(node => node.nodeType !== 1 || !node.matches('.detail-toggle')).map(node => node.textContent).join('').trim()),
    links: Array.from(row.querySelectorAll('a'), link => link.href)
  }))`);
  if (artifacts) {
    fs.mkdirSync(artifacts, { recursive: true });
    fs.writeFileSync(path.join(artifacts, baseline ? 'before.json' : 'after.json'), JSON.stringify(snapshot, null, 2));
    if (!baseline && fs.existsSync(path.join(artifacts, 'before.json'))) {
      await check('25 records, amounts, conditions and source links match before', () => {
        assert.deepEqual(snapshot, JSON.parse(fs.readFileSync(path.join(artifacts, 'before.json'), 'utf8')));
      });
    }
  }
  await check('all 25 records are available', async () => assert.equal((await visibleIds()).length, 25));
  const cases = [
    ['#group', 'work', snapshot.filter(row => row.groups.split(' ').includes('work')).map(row => row.id)],
    ['#group', 'senior', snapshot.filter(row => row.groups.split(' ').includes('senior')).map(row => row.id)],
    ['#group', 'disabled', snapshot.filter(row => row.groups.split(' ').includes('disabled')).map(row => row.id)],
    ['#scope', 'bma', snapshot.filter(row => row.scope === 'bma').map(row => row.id)],
    ['#query', 'ว่างงาน', snapshot.filter(row => row.cells.join(' ').includes('ว่างงาน')).map(row => row.id)],
  ];
  for (const [selector, value, expected] of cases) {
    await open();
    await check(`filter ${selector}=${value}`, async () => {
      await setFilter(selector, value);
      assert.deepEqual(await visibleIds(), expected);
    });
  }
  for (const width of [320, 375, 390, 768, 1024, 1440, 1600]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 600 });
    await open('#unemployment');
    const metrics = await evaluate(`(() => {
      const controls = [...document.querySelectorAll('#filters input, #filters select, #filters button, .quick-links a, #unemployment .detail-toggle')].filter(el => el.getClientRects().length);
      return {width:innerWidth, scroll:document.documentElement.scrollWidth,
        controls:controls.map(el => ({name:el.id || el.textContent.trim(), height:el.getBoundingClientRect().height, left:el.getBoundingClientRect().left, right:el.getBoundingClientRect().right})),
        targetTop:document.querySelector('#unemployment').getBoundingClientRect().top,
        headerBottom: document.querySelector('thead').getBoundingClientRect().bottom,
        card: getComputedStyle(document.querySelector('tbody tr')).display,
        filterColumns:getComputedStyle(document.querySelector('#filters')).gridTemplateColumns};
    })()`);
    console.log(`VIEWPORT ${width}: ${metrics.card}, page width ${metrics.scroll}, filter columns ${metrics.filterColumns}, anchor top ${Math.round(metrics.targetTop)}`);
    await screenshot(`${baseline ? 'before' : 'after'}-${width}`);
    if (baseline) continue;
    await check(`${width}px layout and 44px touch targets`, () => {
      assert.ok(metrics.scroll <= width, `Page overflows: ${metrics.scroll}`);
      for (const control of metrics.controls) {
        assert.ok(control.height >= 44, `${control.name}: height ${control.height}`);
        assert.ok(control.left >= 0 && control.right <= width, `${control.name} outside viewport`);
      }
      assert.ok(metrics.targetTop >= 0 && metrics.targetTop < 160, `Anchor top ${metrics.targetTop}`);
      if (metrics.card === 'table-row') assert.ok(metrics.targetTop >= metrics.headerBottom, 'Sticky header covers anchor');
    });
  }
  if (!baseline) {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
    await open('#unemployment');
    await check('anchor opens details; keyboard toggles and retains focus', async () => {
      assert.equal(await evaluate("document.querySelector('#unemployment .detail-toggle').getAttribute('aria-expanded')"), 'true');
      await evaluate("document.querySelector('#unemployment .detail-toggle').focus()");
      await send('Page.bringToFront');
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await pause(30);
      assert.equal(await evaluate("document.querySelector('#unemployment .detail-toggle').getAttribute('aria-expanded')"), 'false');
      assert.equal(await evaluate("document.querySelector('#unemployment .contact').getClientRects().length"), 0);
      assert.equal(await evaluate("document.activeElement.matches('#unemployment .detail-toggle')"), true);
    });
    await check('empty state resets filters and restores 25 records', async () => {
      await setFilter('#query', 'zzzz-no-benefit');
      assert.equal((await visibleIds()).length, 0);
      assert.equal(await evaluate("document.querySelector('#empty').hidden"), false);
      await evaluate("document.querySelector('#empty button').click()");
      await pause(50);
      assert.equal((await visibleIds()).length, 25);
      assert.equal(await evaluate("document.activeElement.id"), 'query');
    });
    await check('quick link clears conflicting filters and opens the same hash', async () => {
      await setFilter('#group', 'senior');
      await evaluate("document.querySelector('.quick-links a').click()");
      await pause(50);
      assert.equal((await visibleIds()).length, 25);
      assert.equal(await evaluate("document.querySelector('#unemployment .detail-toggle').getAttribute('aria-expanded')"), 'true');
    });
    await check('desktop and print show every detail without toggling', async () => {
      await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
      await open();
      assert.equal(await evaluate("getComputedStyle(document.querySelector('tbody tr')).display"), 'table-row');
      assert.equal(await evaluate("document.querySelector('#severance .contact').getClientRects().length"), 1);
      await send('Emulation.setEmulatedMedia', { media: 'print' });
      assert.equal(await evaluate("document.querySelector('#severance .contact').getClientRects().length"), 1);
      assert.equal(await evaluate("document.querySelector('.detail-toggle').getClientRects().length"), 0);
      await send('Emulation.setEmulatedMedia', { media: '' });
    });
    await check('no JavaScript exceptions', () => assert.deepEqual(errors, []));
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 844, deviceScaleFactor: 1, mobile: true });
    await open();
    await screenshot('after-320-top');
    await evaluate("document.querySelector('#filters').scrollIntoView({block:'start'})");
    await screenshot('after-320-filters');
    await check('without JavaScript all records and details remain readable at 320px', async () => {
      await send('Emulation.setScriptExecutionDisabled', { value: true });
      await send('Page.navigate', { url });
      for (let i = 0; i < 100; i++) {
        if (await evaluate("document.readyState === 'complete' && document.querySelector('#filters')?.hidden")) break;
        await pause(30);
      }
      assert.equal(await evaluate("document.querySelectorAll('tbody tr').length"), 25);
      assert.equal(await evaluate("document.querySelector('#severance .contact').getClientRects().length"), 1);
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
      await send('Emulation.setScriptExecutionDisabled', { value: false });
    });
  }
  assert.equal(failures.length, 0, failures.join(', '));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (socket) socket.close();
  if (browser.exitCode === null) {
    browser.kill();
    await Promise.race([once(browser, 'exit'), pause(5000)]);
  }
  // Only this run's mkdtemp directory is removed; symlinks are not traversed.
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
  for (let attempt = 0; ; attempt++) {
    try { fs.rmSync(temporary, { recursive: true, force: true }); break; }
    catch (error) { if (attempt >= 10) throw error; await pause(200); }
  }
});
