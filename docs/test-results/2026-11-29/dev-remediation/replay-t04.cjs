const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const repo = path.resolve(__dirname, '../../../..');
const p07Id = 'mock_bangkok_catalogue_d20-job_full-01';
const closeId = 'qa_t04_close';
const rejectId = 'qa_t04_reject';
const retryId = 'qa_t04_retry';
const jobSkill = 'จัดแฟ้มทดสอบ';
const stamp = '2026-11-29T05:00:00.000Z';
const evidenceNames = ['run', 'p07', 'p13', 'goal', 'benefit'];

function write(name, data) {
  fs.appendFileSync(path.join(__dirname, 'evidence', `http-${name}.jsonl`), JSON.stringify(data) + '\n');
}

function childMain(scratch) {
  const { createServer } = require(path.join(repo, 'contracts/mock-server.js'));
  const server = createServer({
    appMode: 'demo', demo: true, govConnected: false, jobs: false, demoJobRefresh: false,
    jobDbFile: path.join(scratch, 'catalogue.db'), dataFile: path.join(scratch, 'state.json'),
    aiLogFile: path.join(scratch, 'trace.jsonl'), aiOptions: { baseUrl: '', apiKey: '' },
    aiDailyLimit: 0, retentionDays: 0, guardMode: 'soft', chatJobDataMode: 'mock',
    fetch: async () => { throw new Error('External calls disabled for T04'); }
  });
  process.on('message', message => {
    if (message === 'stop') server.close(() => process.disconnect());
  });
  server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }));
}

function seed(dbFile, sourceBase) {
  const db = new DatabaseSync(dbFile);
  try {
    const schema = path.join(repo, 'docs/entities/database-script');
    db.exec(fs.readFileSync(path.join(schema, '001_create_job_tables.sql'), 'utf8'));
    db.exec(fs.readFileSync(path.join(schema, '002_job_location_filters.sql'), 'utf8'));
    const source = db.prepare(`INSERT INTO job_source
      (provider, name, kind, direction, attribution, data_status, state)
      VALUES (?, ?, 'ทดสอบสังเคราะห์', 'static', ?, 'mock', 'static')`);
    source.run('mock_bangkok_catalogue', 'ประกาศตัวอย่าง T04/P07', 'DEMO / MOCK T04 P07');
    source.run('qa_t04', 'ประกาศตัวอย่าง T04/P13', 'DEMO / MOCK T04 P13');
    const insert = db.prepare(`INSERT INTO job_posting
      (id, provider, external_id, title, organization, category, map_group, search_text, dedup_key,
       province, district, work_mode, loc_precision, loc_text, money_basis, money_min, money_max,
       money_unit, conditions, skills, source_url, updated_at, fetched_at, link_status, link_checked_at, content_hash)
      VALUES (?, ?, ?, ?, 'นายจ้างสังเคราะห์ T04', ?, 'job', ?, ?, 'กรุงเทพมหานคร', 'บางนา', 'onsite',
       'city', 'บางนา', 'listing', ?, ?, ?, ?, ?, ?, ?, ?, 'ok', ?, ?)`);
    const rows = [
      [p07Id, 'mock_bangkok_catalogue', 'd20-job_full-01', 'งานประจำตัวอย่าง P07', 'job_full', 10000, 12000, 'บาท/เดือน', [], `${sourceBase}/p07`],
      [closeId, 'qa_t04', 'close', 'งานตัวอย่างเปลี่ยนสถานะ', 'job_part', 70, 90, 'บาท/ชั่วโมง', [], `${sourceBase}/close`],
      [rejectId, 'qa_t04', 'reject', 'งานตัวอย่างปฏิเสธ', 'job_part', 60, 80, 'บาท/ชั่วโมง', [], 'javascript:void(0)'],
      [retryId, 'qa_t04', 'retry', 'งานตัวอย่างรับจัดแฟ้ม', 'job_part', 50, 70, 'บาท/ชั่วโมง', [jobSkill], `${sourceBase}/retry-v1`]
    ];
    for (const [id, provider, external, title, category, min, max, unit, skills, url] of rows) {
      insert.run(id, provider, external, title, category, title, id, min, max, unit,
        '["ประกาศสังเคราะห์สำหรับ QA"]', JSON.stringify(skills), url, stamp, stamp, stamp, id);
    }
  } finally {
    db.close();
  }
}

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

const stopServer = server => new Promise((resolve, reject) => {
  server.close(error => error ? reject(error) : resolve());
});

// Read the completed upstream response, then drop the downstream connection without sending any headers or body.
function lostResponseProxy(base, record) {
  return http.createServer((incoming, outgoing) => {
    const request = http.request(new URL(incoming.url, base), {
      method: incoming.method, headers: incoming.headers, timeout: 5000
    }, upstream => {
      let received = '';
      upstream.setEncoding('utf8');
      upstream.on('data', chunk => { received += chunk; });
      upstream.on('end', () => {
        const body = JSON.parse(received);
        record({ status: upstream.statusCode, path: incoming.url, body });
        outgoing.destroy();
      });
    });
    request.on('timeout', () => request.destroy(new Error('Proxy upstream timed out')));
    request.on('error', error => {
      record({ error: error.code || error.message });
      outgoing.destroy();
    });
    incoming.pipe(request);
  });
}

function getOverWire(url) {
  assert.equal(url.hostname, '127.0.0.1');
  return fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
}

async function run() {
  for (const name of evidenceNames) fs.writeFileSync(path.join(__dirname, 'evidence', `http-${name}.jsonl`), '');
  const scratch = fs.mkdtempSync(path.join(__dirname, '.t04-http-'));
  const dbFile = path.join(scratch, 'catalogue.db');
  const traceFile = path.join(scratch, 'trace.jsonl');
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  const childEnv = Object.fromEntries(['Path', 'SystemRoot', 'WINDIR', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP']
    .filter(name => process.env[name] !== undefined).map(name => [name, process.env[name]]));
  const results = [];
  let generation = 0;
  let child;
  let base;
  let sourceServer;
  let sourceBase;
  write('run', { command: 'node docs/test-results/2026-11-29/dev-remediation/replay-t04.cjs', commit, node: process.version, utc: new Date().toISOString() });

  async function startBackend() {
    generation++;
    child = spawn(process.execPath, [__filename, '--backend', scratch], {
      cwd: scratch, env: { ...childEnv, GIT_COMMIT: commit }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], windowsHide: true
    });
    const processGeneration = generation;
    child.stderr.setEncoding('utf8').on('data', message => write('run', { generation: processGeneration, stderr: message }));
    const startup = new AbortController();
    const timer = setTimeout(() => startup.abort(new Error('Backend did not announce a loopback port')), 10000);
    try {
      const [info] = await Promise.race([
        once(child, 'message', { signal: startup.signal }),
        once(child, 'exit', { signal: startup.signal }).then(([code]) => { throw new Error(`Backend exited with ${code}`); })
      ]);
      base = `http://127.0.0.1:${info.port}`;
      write('run', { generation, processId: child.pid, base });
      const health = await api('run', 'health', 'qa-t04-health', 'GET', '/v1/health', undefined, {
        select: ({ status, version, commit, startedAt, ai, features, store, storeLayout }) => ({ status, version, commit, startedAt, ai, features, store, storeLayout })
      });
      assert.equal(health.status, 200);
      assert.deepEqual(health.body.ai, { provider: 'rules', agent: 'rules' });
    } finally {
      clearTimeout(timer);
      startup.abort();
    }
  }

  async function stopBackend() {
    if (!child) return;
    const target = child;
    child = undefined;
    if (target.exitCode === null && target.signalCode === null) {
      const exited = once(target, 'exit');
      const timer = setTimeout(() => target.kill(), 5000);
      if (target.connected) target.send('stop');
      else target.kill();
      try { await exited; } finally { clearTimeout(timer); }
    }
    write('run', { generation, processId: target.pid, backendExitCode: target.exitCode, signal: target.signalCode });
  }

  async function api(file, label, device, method, route, payload, { key, at = base, select = x => x } = {}) {
    const url = new URL(route, at);
    assert.equal(url.hostname, '127.0.0.1');
    const entry = { case: label, generation, device, method, path: route, key, request: payload };
    const response = await fetch(url, {
      method, headers: { 'X-Device-Id': device, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
      body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(5000), redirect: 'error'
    }).catch(error => {
      write(file, { ...entry, transport: error.cause?.code || error.message });
      throw error;
    });
    const body = response.status === 204 ? null : await response.json();
    write(file, { ...entry, status: response.status, body: select(body) });
    return { status: response.status, body };
  }

  async function check(id, fn) {
    const file = id <= 'T04-06' ? 'p07' : id <= 'T04-12' ? 'p13' : id === 'T04-18' ? 'benefit' : 'goal';
    const device = `qa-t04-${id.slice(-2)}`;
    const req = (label, method, url, payload, options) => api(file, `${id} ${label}`, device, method, url, payload, options);
    try {
      await fn(req, entry => write(file, { case: id, ...entry }));
      results.push({ id, status: 'PASS' });
    } catch (error) {
      results.push({ id, status: 'FAIL', assertion: error.message });
    }
    write('run', results.at(-1));
    console.log(JSON.stringify(results.at(-1)));
  }

  function mutate(log, id, sql, parameters = []) {
    const db = new DatabaseSync(dbFile);
    try {
      const info = db.prepare(sql).run(...parameters, id);
      log({ fixture: id, sql, parameters, rowsChanged: info.changes });
      assert.equal(info.changes, 1);
    } finally {
      db.close();
    }
  }

  const count = response => {
    assert.equal(response.status, 200);
    return response.body.items.length;
  };
  const tasks = req => req('tasks', 'GET', '/v1/tasks');
  const detail = (req, id, query = '') => req('source detail', 'GET', `/v1/opportunities/${id}${query}`);
  const planTask = (req, body = { opportunityId: p07Id, districtCode: '1047' }) => req('save', 'POST', '/v1/tasks', body);
  const createChat = req => req('start chat', 'POST', '/v1/ai/conversations', { mode: 'guided' });
  const consent = async (req, ai = true) => {
    const notice = await req('notice', 'GET', '/v1/privacy/notice', undefined, { select: x => ({ version: x.version }) });
    assert.equal(notice.status, 200);
    const response = await req('consent', 'POST', '/v1/me/consents', {
      noticeVersion: notice.body.version, ageConfirmed: true, purposes: { core: true, ai }
    });
    assert.equal(response.status, 201);
    return response.body;
  };
  const message = (req, chat, text, stepId) => req('message', 'POST', `/v1/ai/conversations/${chat}/messages`, { text, stepId });
  const actionPath = (chat, id) => `/v1/ai/conversations/${chat}/actions/${id}`;
  const decide = (req, chat, id, decision, options) => req(decision, 'POST', actionPath(chat, id), { decision }, options);
  const getTask = (req, id) => req('saved task', 'GET', `/v1/tasks/${id}`);
  const events = (req, id) => req('event history', 'GET', `/v1/tasks/${id}/events`);
  const event = (req, id, payload, key) => req('task event', 'POST', `/v1/tasks/${id}/events`, payload, { key });
  const profile = (req, fields) => req('profile', fields ? 'PUT' : 'GET', '/v1/me/profile', fields);
  const goal = (req, target) => req('structured goal', 'GET', `/v1/plans/goal?target=${target}`);
  const searchMessage = 'หางานแถวบางนา';

  async function offer(req, id) {
    await consent(req);
    const open = await createChat(req);
    assert.equal(open.status, 201);
    const chat = open.body.conversationId;
    const result = await message(req, chat, searchMessage);
    assert.equal(result.status, 200);
    assert.equal(result.body.aiStatus, 'fallback_rules');
    assert.ok(result.body.toolCalls.some(({ tool }) => tool === 'search_opportunities'));
    const row = result.body.opportunityLinks?.find(({ opportunityId }) => opportunityId === id);
    assert.ok(row?.actionId, `No row action for ${id}`);
    assert.ok(result.body.pendingActions.some(({ id, tool }) => id === row.actionId && tool === 'create_task'));
    assert.equal(row.dataStatus, 'mock');
    return { chat, row, result };
  }

  async function goalConversation(req, fields) {
    await consent(req);
    assert.equal((await profile(req, { incomeGoalPerMonth: 3000, hoursPerWeek: 'ไม่เกิน 10', ...fields })).status, 200);
    const before = await profile(req);
    const open = await createChat(req);
    assert.equal(open.status, 201);
    const first = await message(req, open.body.conversationId, 'อยากหาเงินเพิ่ม ๕,๐๐๐');
    const second = await message(req, open.body.conversationId, 'รายเดือน', first.body.step?.id);
    const after = await profile(req);
    return { before, first, second, after, chat: open.body.conversationId };
  }

  try {
    sourceServer = http.createServer((req, res) => {
      res.writeHead(req.url === '/retry-v2' ? 503 : 200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.url === '/retry-v2' ? 'T04 synthetic source temporarily unavailable' : 'T04 synthetic source');
    });
    sourceBase = await listen(sourceServer);
    seed(dbFile, sourceBase);
    write('run', { fixtureSource: sourceBase, seededRows: [p07Id, closeId, rejectId, retryId] });
    await startBackend();

    await check('T04-01', async req => {
      const prior = await req('before consent', 'GET', '/v1/me/consents');
      const before = await tasks(req);
      const deniedSave = await planTask(req);
      const deniedChat = await createChat(req);
      const deniedAfter = await tasks(req);
      const core = await consent(req, false);
      const afterCoreChat = await createChat(req);
      const saved = await planTask(req);
      const after = await tasks(req);
      assert.equal(prior.body.needsRenewal, true);
      assert.deepEqual([count(before), count(deniedAfter), count(after)], [0, 0, 1]);
      assert.deepEqual([deniedSave.status, deniedSave.body.code, deniedSave.body.missingFields], [403, 'CONSENT_REQUIRED', ['core']]);
      for (const r of [deniedChat, afterCoreChat]) assert.deepEqual([r.status, r.body.missingFields], [403, ['ai']]);
      assert.deepEqual([core.purposes.core, core.purposes.ai, saved.status], [true, false, 201]);
    });

    await check('T04-02', async req => {
      await consent(req, false);
      const before = await tasks(req);
      const created = await planTask(req);
      const retry = await planTask(req);
      const after = await tasks(req);
      const task = await getTask(req, created.body.id);
      assert.deepEqual([count(before), created.status, retry.status, count(after), task.status], [0, 201, 201, 1, 200]);
      assert.deepEqual(created.body, retry.body);
      assert.deepEqual(created.body, task.body);
      assert.deepEqual([task.body.opportunityId, task.body.districtCode, task.body.doneCount, task.body.status, task.body.reportedBy], [p07Id, '1047', 0, 'active', 'user']);
      assert.ok(task.body.steps.length >= 2);
    });

    await check('T04-03', async req => {
      await consent(req, false);
      const created = await planTask(req);
      assert.equal(created.status, 201);
      const previous = await events(req, created.body.id);
      const changed = await event(req, created.body.id, { type: 'complete_step' }, 'qa-step-01');
      const replay = await event(req, created.body.id, { type: 'complete_step' }, 'qa-step-01');
      const current = await getTask(req, created.body.id);
      const eventList = await events(req, created.body.id);
      assert.deepEqual([count(previous), changed.status, replay.status, count(eventList)], [0, 201, 201, 1]);
      assert.deepEqual(changed.body, replay.body);
      assert.deepEqual([changed.body.doneCount, replay.body.doneCount, current.body.doneCount, eventList.body.items[0].type], [1, 1, 1, 'complete_step']);
    });

    await check('T04-04', async (req, log) => {
      await consent(req, false);
      const listing = await detail(req, p07Id);
      const created = await planTask(req);
      assert.equal(created.status, 201);
      const id = created.body.id;
      const progress = await event(req, id, { type: 'complete_step' }, 'qa-step-01');
      const oldEvents = await events(req, id);
      mutate(log, p07Id, 'DELETE FROM job_posting WHERE id = ?');
      assert.ok(fs.statSync(path.join(scratch, 'state.json')).size > 0);
      await stopBackend();
      await startBackend();
      const absent = await detail(req, p07Id, '?includeClosed=true');
      const saved = await getTask(req, id);
      const replay = await event(req, id, { type: 'complete_step' }, 'qa-step-01');
      const newEvents = await events(req, id);
      const after = await tasks(req);
      assert.deepEqual([listing.status, absent.status, saved.status, replay.status, count(after)], [200, 404, 200, 201, 1]);
      assert.deepEqual([saved.body.doneCount, saved.body.status, saved.body.districtCode], [1, 'active', '1047']);
      assert.deepEqual(progress.body, saved.body);
      assert.deepEqual(progress.body, replay.body);
      assert.deepEqual(oldEvents.body, newEvents.body);
    });

    await check('T04-05', async req => {
      await consent(req, false);
      const created = await planTask(req, { opportunityId: retryId, districtCode: '1047' });
      assert.equal(created.status, 201);
      const changed = await event(req, created.body.id, { type: 'report_outcome', result: 'received', amountReported: 375 }, 'qa-outcome-01');
      const actual = await getTask(req, created.body.id);
      const listing = await detail(req, retryId);
      const eventList = await events(req, created.body.id);
      assert.deepEqual([changed.status, actual.status, count(eventList), actual.body.status, actual.body.reportedBy], [201, 200, 1, 'finished', 'user']);
      assert.deepEqual(actual.body.outcome, changed.body.outcome);
      assert.deepEqual([actual.body.outcome.result, actual.body.outcome.amountReported, actual.body.outcome.reportedBy], ['received', 375, 'user']);
      assert.equal(actual.body.doneCount, actual.body.steps.length);
      assert.equal(listing.body.provenance.dataStatus, 'mock');
    });

    await check('T04-06', async req => {
      await consent(req, false);
      const before = await tasks(req);
      const created = await planTask(req, { moneyId: 'old_age', districtCode: '1047' });
      const retry = await planTask(req, { moneyId: 'old_age', districtCode: '1047' });
      const route = await req('official guidance metadata', 'GET', '/v1/money/old_age');
      const after = await tasks(req);
      assert.deepEqual([count(before), created.status, retry.status, count(after), route.status], [0, 201, 201, 1, 200]);
      assert.deepEqual(created.body, retry.body);
      assert.equal(created.body.moneyId, 'old_age');
      assert.match(created.body.steps[0], /เตรียมเอกสาร/);
      assert.ok(route.body.documents.length > 0 && route.body.channels.length > 0);
      assert.ok(route.body.sources.some(({ url, checkedAt }) => url.startsWith('https://gov.bangkok.go.th/') && checkedAt));
    });

    await check('T04-07', async req => {
      const before = await tasks(req);
      const savedOffer = await offer(req, retryId);
      const awaiting = await tasks(req);
      await consent(req, false);
      const denied = await decide(req, savedOffer.chat, savedOffer.row.actionId, 'confirm');
      const after = await tasks(req);
      assert.deepEqual([count(before), count(awaiting), denied.status, count(after)], [0, 0, 403, 0]);
      assert.deepEqual([denied.body.code, denied.body.missingFields], ['CONSENT_REQUIRED', ['ai']]);
    });

    await check('T04-08', async req => {
      const { chat, row } = await offer(req, rejectId);
      const before = await tasks(req);
      const rejected = await decide(req, chat, row.actionId, 'reject');
      const replay = await decide(req, chat, row.actionId, 'reject');
      const wrongReplay = await decide(req, chat, row.actionId, 'confirm');
      const after = await tasks(req);
      assert.deepEqual([count(before), rejected.status, replay.status, wrongReplay.status, count(after)], [0, 200, 200, 409, 0]);
      assert.deepEqual(rejected.body, { status: 'rejected' });
      assert.deepEqual(rejected.body, replay.body);
    });

    await check('T04-09', async (req, log) => {
      const { chat, row } = await offer(req, closeId);
      const before = await tasks(req);
      mutate(log, closeId, "UPDATE job_posting SET status = 'closed' WHERE id = ?");
      const regular = await detail(req, closeId);
      const closed = await detail(req, closeId, '?includeClosed=true');
      const result = await decide(req, chat, row.actionId, 'confirm');
      const after = await tasks(req);
      assert.deepEqual([count(before), regular.status, closed.status, closed.body.status, result.status, count(after)], [0, 404, 200, 'closed', 409, 0]);
      assert.equal(result.body.message, 'ประกาศนี้ปิดรับแล้ว ไม่ได้บันทึก');
    });

    await check('T04-10', async (req, log) => {
      const { chat, row } = await offer(req, retryId);
      const before = await tasks(req);
      let upstream;
      const proxy = lostResponseProxy(base, value => {
        upstream = value;
        log({ fault: 'proxy receives backend response then drops downstream connection', upstream: value });
      });
      let loss;
      try {
        const at = await listen(proxy);
        try { await decide(req, chat, row.actionId, 'confirm', { at }); }
        catch (error) { loss = error.cause?.code; }
      } finally {
        await stopServer(proxy);
      }
      const afterDrop = await tasks(req);
      const retry = await decide(req, chat, row.actionId, 'confirm');
      const afterRetry = await tasks(req);
      assert.ok(['ECONNRESET', 'UND_ERR_SOCKET'].includes(loss), `Expected a connection drop, received ${loss}`);
      assert.deepEqual([count(before), upstream?.status, count(afterDrop), retry.status, count(afterRetry)], [0, 200, 1, 200, 1]);
      assert.equal(upstream.path, actionPath(chat, row.actionId));
      assert.deepEqual(upstream.body, retry.body);
      assert.equal(afterRetry.body.items[0].id, retry.body.result.id);
    });

    await check('T04-11', async req => {
      const { row, result } = await offer(req, rejectId);
      const raw = await detail(req, rejectId);
      const valid = result.body.opportunityLinks.find(({ opportunityId }) => opportunityId === retryId);
      assert.equal(raw.body.provenance.sourceUrl, 'javascript:void(0)');
      assert.equal(row.sourceUrl, undefined);
      assert.equal(valid?.sourceStatus, 'ok');
      assert.equal(valid?.sourceUrl, `${sourceBase}/retry-v1`);
      assert.equal(valid?.checkedAt, stamp);
      assert.match(result.body.reply, /DEMO \/ MOCK/);
    });

    await check('T04-12', async (req, log) => {
      const { chat, row } = await offer(req, retryId);
      const created = await decide(req, chat, row.actionId, 'confirm');
      assert.equal(created.status, 200);
      const id = created.body.result.id;
      const progress = await event(req, id, { type: 'complete_step' }, 'qa-source-step');
      const first = await detail(req, retryId);
      const forwarded = await getOverWire(new URL(first.body.provenance.sourceUrl));
      log({ faultTarget: '/retry-v1', status: forwarded.status, body: await forwarded.text() });
      try {
        const changedUrl = `${sourceBase}/retry-v2`;
        const checkedAt = '2026-11-29T06:00:00.000Z';
        mutate(log, retryId, "UPDATE job_posting SET source_url = ?, link_status = 'broken', link_checked_at = ? WHERE id = ?", [changedUrl, checkedAt]);
        const changed = await detail(req, retryId);
        const unavailable = await getOverWire(new URL(changed.body.provenance.sourceUrl));
        log({ faultTarget: '/retry-v2', status: unavailable.status, body: await unavailable.text() });
        const reopen = await createChat(req);
        const fresh = await message(req, reopen.body.conversationId, searchMessage);
        const finalTask = await getTask(req, id);
        assert.deepEqual([first.status, forwarded.status, changed.status, unavailable.status, finalTask.status], [200, 200, 200, 503, 200]);
        assert.deepEqual([first.body.provenance.linkStatus, changed.body.provenance.sourceUrl, changed.body.provenance.linkStatus, changed.body.provenance.linkCheckedAt], ['ok', changedUrl, 'broken', checkedAt]);
      assert.equal(fresh.status, 200);
      assert.equal((fresh.body.opportunityLinks || []).some(item => item.opportunityId === retryId), false);
        assert.deepEqual(finalTask.body, progress.body);
      } finally {
        mutate(log, retryId, "UPDATE job_posting SET source_url = ?, link_status = 'ok', link_checked_at = ? WHERE id = ?", [`${sourceBase}/retry-v1`, stamp]);
      }
    });

    await check('T04-13', async req => {
      const { before, first, second, after } = await goalConversation(req, { skills: ['ทำอาหาร'] });
      assert.deepEqual([first.status, second.status, first.body.step?.fact, first.body.aiStatus, second.body.aiStatus], [200, 200, 'goalPeriod', 'guarded', 'guarded']);
      assert.match(first.body.reply, /5,000/);
      assert.match(second.body.reply, /เป้า 5,000 บาท\/เดือน/);
      assert.deepEqual(first.body.toolCalls, []);
      assert.deepEqual(second.body.toolCalls, [{ tool: 'plan_income_goal' }]);
      assert.equal(before.body.incomeGoalPerMonth, 3000);
      assert.deepEqual(before.body, after.body);
      assert.ok(second.body.pendingActions.some(item => item.tool === 'save_income_goal'));
      assert.equal(count(await tasks(req)), 0);
    });

    await check('T04-14', async req => {
      const { second } = await goalConversation(req, { skills: ['ทำอาหาร'] });
      const calculated = await goal(req, 5000);
      assert.equal(calculated.status, 200);
      const item = calculated.body.parts.find(({ id }) => id === 'idea_lunchbox');
      assert.deepEqual([calculated.body.target, calculated.body.total, calculated.body.gap, calculated.body.reach, item?.numberSource], [5000, [3000, 7000], 2000, 'maybe', 'estimate']);
      assert.ok(item.assumptions.includes('20 กล่อง/สัปดาห์'));
      assert.match(second.body.reply, /3,000–7,000|3,000-7,000/);
      // P08 asks for the rate basis and gap in the two-turn result, including when only the high estimate reaches the target.
      const missing = [!/20 กล่อง\/สัปดาห์/.test(second.body.reply) && 'rate/volume basis', !/2,000/.test(second.body.reply) && 'low-end gap'].filter(Boolean);
      assert.deepEqual(missing, [], 'Chat is missing: ' + missing.join(', '));
    });

    await check('T04-14-range-branches', async req => {
      await consent(req);
      assert.equal((await profile(req, { skills: ['ทำอาหาร'], hoursPerWeek: 'ไม่เกิน 10' })).status, 200);
      for (const [target, reach, gap, phrase] of [
        [3000, 'likely', 0, /ช่วงล่างถึงเป้า/],
        [5000, 'maybe', 2000, /ช่วงล่างยังขาดจากเป้า 2,000 บาท\nช่วงบนอาจถึงเป้า/],
        [8000, 'short', 5000, /ช่วงล่างยังขาดจากเป้า 5,000 บาท/],
      ]) {
        const plan = await goal(req, target);
        const chat = await createChat(req);
        const turn = await message(req, chat.body.conversationId, `อยากหาเงินเพิ่ม ${target} บาทต่อเดือน`);
        assert.deepEqual([plan.body.reach, plan.body.gap, plan.body.total], [reach, gap, [3000, 7000]]);
        assert.match(turn.body.reply, phrase);
        assert.match(turn.body.reply, /20 กล่อง\/สัปดาห์/);
        assert.equal(/ช่วงบนอาจถึงเป้า/.test(turn.body.reply), reach === 'maybe');
      }
    });

    await check('T05-10-plan-storage', async req => {
      const idea = await req('idea detail', 'GET', '/v1/plans/ideas/idea_snack');
      const body = { ideaId: 'idea_snack' };
      assert.equal((await planTask(req, body)).status, 403);
      await consent(req, false);
      const created = await planTask(req, body);
      assert.equal(created.status, 201);
      const id = created.body.id;
      assert.deepEqual(created.body.steps, idea.body.steps);
      assert.equal((await planTask(req, body)).body.id, id);
      assert.equal(count(await tasks(req)), 1);
      const finished = await event(req, id, { type: 'complete_step' }, 'qa-idea-progress');
      assert.equal(finished.body.doneCount, 1);
      await stopBackend();
      await startBackend();
      assert.equal((await getTask(req, id)).body.doneCount, 1);
      assert.equal((await planTask(req, body)).body.id, id);
      assert.equal(count(await tasks(req)), 1);
      assert.deepEqual((await events(req, id)).body.items.map(e => [e.type, e.undone]), [['complete_step', false]]);
    });

    await check('T04-15', async req => {
      const { second } = await goalConversation(req, { skills: [jobSkill] });
      const job = await detail(req, retryId);
      const calculated = await goal(req, 5000);
      const part = calculated.body.parts.find(({ id }) => id === retryId);
      assert.deepEqual([job.body.money.min, job.body.money.max, job.body.money.unit], [50, 70, 'บาท/ชั่วโมง']);
      const assumedHours = 8;
      const monthly = [50, 70].map(rate => Math.round(rate * assumedHours * 4.33));
      const gap = 5000 - monthly[0];
      assert.deepEqual([calculated.status, calculated.body.hoursPerWeek, calculated.body.total, calculated.body.gap, calculated.body.reach], [200, assumedHours, monthly, gap, 'short']);
      assert.deepEqual([part?.numberSource, part?.dataStatus], ['listing', 'mock']);
      assert.match(part.assumptions.join('\n'), /8 ชม\.\/สัปดาห์/);
      assert.match(part.assumptions.join('\n'), /ยังไม่หักค่าเดินทางและค่าใช้จ่าย/);
      assert.match(second.body.reply, /3,268/);
      assert.match(second.body.reply, /ตามประกาศ/);
    });

    await check('T04-16', async req => {
      await consent(req);
      assert.equal((await profile(req, { skills: ['ทำอาหาร', jobSkill], hoursPerWeek: '10-20' })).status, 200);
      const facts = await req('synthetic facts', 'PATCH', '/v1/me/facts', {
        ageBand: '60-69', nationality: true, registryDistrict: 'บางนา', govPension: false, oldAgeGets: false
      });
      const money = await req('money overview', 'GET', '/v1/money', undefined, { select: x => ({ items: x.items?.map(({ id, status, amount }) => ({ id, status, amount })) }) });
      const calculated = await goal(req, 8000);
      const parts = calculated.body.parts;
      assert.deepEqual([facts.status, money.status, calculated.status, calculated.body.target], [200, 200, 200, 8000]);
      const sources = Object.fromEntries(parts.map(item => [item.kind, item.numberSource]));
      assert.deepEqual(sources, { benefit: 'official', job: 'listing', skill: 'estimate' });
      assert.deepEqual(calculated.body.total, [0, 1].map(i => parts.reduce((sum, item) => sum + item.net[i], 0)));
      assert.equal(calculated.body.gap, Math.max(0, 8000 - calculated.body.total[0]));
      assert.ok(calculated.body.missing.some(item => item.id === 'money_check'));
      assert.ok(parts.some(p => p.id === 'old_age' && p.net[0] === 600 && /ยังไม่ยืนยัน/.test(p.why)));
    });

    await check('T04-17', async req => {
      const ideas = () => req('MVP C ideas', 'GET', '/v1/plans/ideas');
      await consent(req);
      assert.equal((await profile(req, { skills: ['ทำอาหาร', 'ทำขนม/เบเกอรี่'] })).status, 200);
      const cooking = await ideas();
      assert.equal((await profile(req, { skills: ['พิมพ์เอกสาร'] })).status, 200);
      const typing = await ideas();
      await consent(req, false);
      const withoutAi = await ideas();
      assert.deepEqual([cooking.status, typing.status, withoutAi.status], [200, 200, 200]);
      assert.deepEqual([cooking.body.aiStatus, typing.body.aiStatus, withoutAi.body.aiStatus], ['fallback_rules', 'fallback_rules', 'skipped_no_consent']);
      assert.deepEqual(cooking.body.items.map(item => item.id).sort(), ['idea_lunchbox', 'idea_snack']);
      assert.deepEqual(typing.body.items.map(item => item.id), ['idea_typing']);
      assert.deepEqual(typing.body.items, withoutAi.body.items);
      for (const item of [...cooking.body.items, ...typing.body.items]) {
        assert.deepEqual([item.track, item.numberSource], ['C', 'estimate']);
        assert.deepEqual(item.netPerMonth, [item.grossPerMonth[0] - item.costPerMonth[1], item.grossPerMonth[1] - item.costPerMonth[0]]);
        assert.ok(item.payDays > 0 && item.effort > 0 && item.risk && item.assumptions.length > 0 && item.matchedSkills.length > 0);
      }
    });

    await check('T04-18', async req => {
      const { chat, before, second, after } = await goalConversation(req, { skills: ['ทำอาหาร'] });
      const action = second.body.pendingActions.find(item => item.tool === 'save_income_goal');
      assert.ok(action);
      const saved = await decide(req, chat, action.id, 'confirm');
      const replay = await decide(req, chat, action.id, 'confirm');
      const savedProfile = await profile(req);
      assert.deepEqual([before.body.incomeGoalPerMonth, after.body.incomeGoalPerMonth, saved.status, replay.status, savedProfile.body.incomeGoalPerMonth], [3000, 3000, 200, 200, 5000]);
      assert.deepEqual(saved.body, replay.body);
      assert.equal(count(await tasks(req)), 0);
    });

    await check('T04-19', async req => {
      const compared = await req('option comparisons', 'GET', '/v1/plans/options');
      assert.equal(compared.status, 200);
      const priced = compared.body.items.filter(item => item.grossPerMonth);
      const unpriced = compared.body.items.filter(item => item.numberSource === 'none');
      assert.ok(priced.some(item => item.numberSource === 'listing'));
      assert.ok(priced.some(item => item.numberSource === 'estimate'));
      for (const item of priced) {
        assert.deepEqual(item.netPerMonth, [item.grossPerMonth[0] - item.costPerMonth[1], item.grossPerMonth[1] - item.costPerMonth[0]]);
        assert.ok(item.payDays > 0 && item.effort > 0 && item.risk && item.assumptions.length > 0);
      }
      assert.ok(unpriced.length > 0);
      for (const item of unpriced) assert.ok(item.unknownReason && !item.netPerMonth);
    });
  } finally {
    await stopBackend();
    if (sourceServer) await stopServer(sourceServer);
    if (fs.existsSync(traceFile)) fs.copyFileSync(traceFile, path.join(__dirname, 'evidence/http-agent-trace.jsonl'));
    const resolved = fs.realpathSync(scratch);
    assert.equal(path.dirname(resolved), fs.realpathSync(__dirname));
    assert.match(path.basename(resolved), /^\.t04-http-/);
    for (const entry of fs.readdirSync(resolved, { withFileTypes: true })) {
      assert.ok(entry.isFile(), `Unexpected entry in scratch: ${entry.name}`);
      fs.unlinkSync(path.join(resolved, entry.name));
    }
    fs.rmdirSync(resolved);
  }
  const counts = Object.fromEntries(['PASS', 'FAIL'].map(status => [status, results.filter(row => row.status === status).length]));
  process.exitCode = Number(counts.FAIL > 0);
  write('run', { counts, exitCode: process.exitCode });
}

if (process.argv[2] === '--backend') childMain(process.argv[3]);
else run().catch(error => {
  write('run', { fatal: error.message, exitCode: 2 });
  console.error(error.message);
  process.exitCode = 2;
});
