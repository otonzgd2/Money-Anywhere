const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { createServer } = require('../../../../contracts/mock-server');
const { sourceRecords } = require('../../../../contracts/fixtures/gov-prefill-demo.json');

const clock = () => Date.parse('2026-11-29T09:00:00+07:00');
const profile = { displayName: 'QA T01 synthetic', district: 'บางนา', skills: ['ทำอาหาร'],
  hoursPerWeek: 'ไม่เกิน 10', constraints: ['ทำงานช่วงเช้า'], incomeGoalPerMonth: 0 };
const main = 'device-t01-primary';
const scopes = ['', '-demo-thang-rot-onboarding', '-demo-gov-prefill-chat',
  '-demo-gov-prefill-selection', '-demo-dmytax'];
const sources = ['thaid', 'tangRat', 'socialSecurity', 'dMyTax'];
const fields = ['identity', 'disabilityCard', 'ss33', 'taxWithheld'];
const personaPath = '/v1/demo/personas/';
const factsPath = '/v1/me/facts';
const exportPath = '/v1/me/export';
const consentPath = '/v1/me/consents';
const log = fs.createWriteStream(path.join(__dirname, 'profile-http.jsonl'));
let origin;
let currentCase;
let noticeVersion;

async function start(options = {}) {
  const server = createServer({
    appMode: 'demo', demo: true, govConnected: true, jobs: false, retentionDays: 0,
    clock, aiLogFile: '', aiOptions: { baseUrl: '', apiKey: '' }, integrationKey: 't01-local-unused',
    fetch: async () => { throw new Error('T01 uses no external services'); },
    ...options,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

const consentBody = (purpose = {}) => ({ noticeVersion, ageConfirmed: true,
  purposes: { core: true, ai: false, gov: false, ...purpose } });

function redact(key, value) {
  if (['state', 'authUrl', 'pid', 'pidMasked', 'pidHash', 'claims', 'scopes'].includes(key)) return undefined;
  return value;
}

async function request(method, route, { device = main, body, status = 200, pick = x => x, label } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (device) headers['X-Device-Id'] = device;
  const response = await fetch(origin + route, { method, headers, signal: AbortSignal.timeout(8000),
    body: body === undefined ? undefined : JSON.stringify(body) });
  const raw = await response.text();
  const data = raw ? JSON.parse(raw) : null;
  write({ case: currentCase, label, method, route, device, sent: body, status: response.status,
    response: data === null || response.status !== status ? data : pick(data) });
  assert.equal(response.status, status, `${method} ${route}`);
  assert.ok(response.headers.get('x-request-id'), `${method} ${route} has a request ID`);
  return data;
}

function write(entry) { log.write(JSON.stringify(entry, redact) + '\n'); }

function api(device) {
  return (method, route, extra = {}) => request(method, route, { device, ...extra });
}

function summary(result) {
  return { summary: result.summary, stored: result.stored, nextQuestion: result.nextQuestion,
    govLink: result.govLink, items: result.items.map(({ id, status, nextQuestion, dataStatus, amount }) =>
      ({ id, status, dataStatus, amount, nextFact: nextQuestion?.fact })) };
}

const snapshot = (call, label) => call('GET', exportPath, { label });

async function check(id, action) {
  currentCase = id;
  try {
    await action();
    write({ case: id, result: 'PASS' });
  } catch (error) {
    write({ case: id, result: 'FAIL', error: error.message });
    process.exitCode = 1;
  }
}

async function verify() {
  const user = api(main);
  currentCase = 'setup';
  write({ command: 'node profile-http.cjs', node: process.version, origin,
    clock: new Date(clock()).toISOString(), store: 'memory', externalServices: false });
  ({ version: noticeVersion } = await user('GET', '/v1/privacy/notice', { pick: ({ version, purposes }) => ({ version, purposes }) }));

  await check('T01-01', async () => {
    const initial = await snapshot(user, 'before consent');
    const none = await user('GET', consentPath);
    assert.equal(none.needsRenewal, true);
    assert.deepEqual(none.items, []);
    for (const [method, route, body] of [['PUT', '/v1/me/profile', profile], ['PATCH', factsPath, { govPension: false }]]) {
      const denied = await user(method, route, { body, status: 403 });
      assert.equal(denied.code, 'CONSENT_REQUIRED');
    }
    assert.deepEqual(await snapshot(user, 'after rejected writes'), initial);
    await user('POST', consentPath, { body: { ...consentBody(), noticeVersion: 't01-old' }, status: 422 });
    await user('POST', consentPath, { body: consentBody(), status: 201 });
    await user('PUT', '/v1/me/profile', { body: profile });
    const facts = { ageBand: '60-69', govPension: false, nationality: false,
      taxWithheld: false, unpaidDays: 0 };
    await user('PATCH', factsPath, { body: facts });
    assert.deepEqual(await user('GET', factsPath), facts);
    const saved = await user('GET', '/v1/me/profile');
    for (const [field, value] of Object.entries(profile)) assert.deepEqual(saved[field], value, field);
    for (const [key, value] of Object.entries(facts)) {
      const entry = saved.factProvenance[key];
      assert.equal(entry.source, 'user');
      assert.equal(entry.value, value);
      assert.ok(Number.isFinite(Date.parse(entry.checkedAt)));
    }
    const reevaluated = await user('GET', '/v1/money', { pick: summary });
    assert.equal(reevaluated.items.find(x => x.id === 'old_age').status, 'unlikely');
    assert.equal(reevaluated.items.find(x => x.id === 'tax_refund').status, 'unlikely');
  });

  await check('T01-02', async () => {
    const call = api('device-t01-preview');
    const before = await snapshot(call, 'before preview');
    const facts = { ageBand: '60-69', nationality: true, govPension: false, registryDistrict: 'บางนา' };
    for (const device of [null, 'device-t01-preview']) {
      const result = await request('POST', '/v1/money/preview', { device, body: { facts }, pick: summary });
      assert.equal(result.stored, false);
      assert.equal(result.nextQuestion.fact, 'oldAgeGets');
    }
    await call('POST', '/v1/money/preview', { body: { facts: { govPension: 'false' } }, status: 422 });
    assert.deepEqual(await snapshot(call, 'after both previews and validation'), before);
  });

  await check('T01-03', async () => {
    const before = await snapshot(user, 'primary before preview or persona load');
    for (let mask = 0; mask < 16; mask++) {
      const selected = sources.filter((_, index) => mask & (1 << index));
      const result = await user('GET', `${personaPath}gov-prefill?sources=${selected.join(',')}`);
      assert.equal(result.dataStatus, 'mock');
      assert.deepEqual(result.sources.map(x => x.field), fields.filter((_, index) => mask & (1 << index)));
      assert.ok(!Object.hasOwn(result, 'facts'));
      assert.ok(!Object.hasOwn(result.identity?.claims ?? {}, 'pid'));
      assert.ok(!Object.hasOwn(result.identity ?? {}, 'pidHash'));
      assert.ok(!JSON.stringify(result).match(/\b\d{13}\b/));
    }
    const isolated = api(main + scopes[1]);
    assert.deepEqual(await isolated('GET', factsPath), {});
    const loaded = await isolated('POST', `${personaPath}gov-prefill?sources=thaid,socialSecurity`);
    assert.equal(loaded.dataStatus, 'mock');
    assert.deepEqual(loaded.sources.map(x => x.field), ['identity', 'ss33']);
    assert.equal(loaded.facts.ss33, true);
    assert.equal(loaded.facts.disabilityCard, undefined);
    assert.equal(loaded.facts.taxWithheld, undefined);
    const computed = await user('POST', '/v1/money/preview', { body: { facts: loaded.facts }, pick: summary });
    assert.equal(computed.stored, false);
    assert.deepEqual(await snapshot(user, 'primary after two-source persona and assessment'), before);
    await snapshot(isolated, 'isolated onboarding device after import');
  });

  await check('T01-04', async () => {
    const call = api('device-t01-skip');
    const before = await snapshot(call, 'skip all initial');
    const assessment = await call('GET', '/v1/money', { pick: summary });
    assert.ok(assessment.items.some(item => item.status === 'need'));
    assert.deepEqual(await snapshot(call, 'skip all after primary assessment'), before);
    await call('POST', consentPath, { body: consentBody(), status: 201 });
    await call('PUT', '/v1/me/profile', { body: { district: 'บางนา', skills: ['ทำอาหาร'] } });
    assert.deepEqual((await snapshot(call, 'after manual entry')).profile.skills, ['ทำอาหาร']);
    assert.deepEqual(await call('GET', factsPath), {});
  });

  await check('T01-05', async () => {
    const tax = api('device-t01-tax');
    const taxPersona = `${personaPath}dmytax-`;
    const sendTax = async (text, label) => {
      const start = await tax('POST', '/v1/ai/conversations', { body: { mode: 'guided' }, status: 201 });
      return tax('POST', `/v1/ai/conversations/${start.conversationId}/messages`, { body: { text }, label });
    };
    await tax('POST', taxPersona + 'before');
    const before = await sendTax('เช็กเงินคืนภาษี ปี 2569', 'before importing');
    assert.equal(before.step.fact, 'taxWithheld');
    await tax('POST', taxPersona + 'after');
    const sameYear = await sendTax('เช็กเงินคืนภาษี ปี 2569', 'same year after importing');
    assert.notEqual(sameYear.step?.fact, 'taxWithheld');
    assert.doesNotMatch(sameYear.reply, /1,?250/);
    const otherYear = await sendTax('เช็กเงินคืนภาษี ปี 2568', 'other tax year');
    assert.equal(otherYear.step.fact, 'taxWithheld');
    const provenance = (await tax('GET', '/v1/me/profile')).factProvenance.taxWithheld;
    assert.equal(provenance.source, 'dMyTax');
    assert.equal(provenance.value, true);
    assert.equal(provenance.taxYear, 2026);
    const overview = await tax('GET', '/v1/money', { pick: summary });
    assert.notEqual(overview.items.find(x => x.id === 'tax_refund').amount.value, 1250);
    assert.equal(overview.summary.once, 0);
  });

  await check('T01-06', async () => {
    const tax = api(main + scopes[4]);
    const beforeMain = await snapshot(user, 'primary before tax persona switch');
    await tax('POST', `${personaPath}dmytax-after`);
    const plan = await tax('POST', '/v1/tasks', { body: { moneyId: 'tax_refund' }, status: 201 });
    const taskRoute = `/v1/tasks/${plan.id}`;
    await tax('POST', `${taskRoute}/events`, { body: { type: 'complete_step' }, status: 201 });
    for (const target of ['before', 'after']) {
      const pick = await tax('POST', `${personaPath}dmytax-${target}?keepPlans=true`);
      assert.equal(pick.facts.taxWithheld, target === 'after' ? true : undefined);
      assert.equal(pick.taskCount, 1);
      assert.equal((await tax('GET', taskRoute)).doneCount, 1);
      assert.equal((await tax('GET', `${taskRoute}/events`)).items[0].type, 'complete_step');
      await snapshot(tax, `scope after switching to ${target}`);
    }
    assert.deepEqual(await snapshot(user, 'primary after tax persona switch'), beforeMain);
  });

  await check('T01-07', async () => {
    const call = api('device-t01-withdraw');
    const original = { displayName: 'QA manual', district: 'บางนา', skills: ['ทำอาหาร'] };
    await call('POST', consentPath, { body: consentBody({ gov: true }), status: 201 });
    await call('PUT', '/v1/me/profile', { body: original });
    await call('PATCH', factsPath, { body: { kidUnder6: false } });
    const start = await call('POST', '/v1/me/gov-link', { status: 201 });
    const linked = await call('POST', '/v1/me/gov-link/callback', { body: { state: start.state, code: 'synthetic' } });
    assert.equal(linked.status, 'connected');
    assert.equal(linked.identity.dataStatus, 'mock');
    const before = await call('GET', '/v1/me/profile', { label: 'connected before edit' });
    const edited = await call('PUT', '/v1/me/profile', { body: { displayName: 'QA dummy overwrite', district: 'บางกะปิ', skills: ['กรอกข้อมูล'] } });
    assert.equal(edited.displayName, original.displayName);
    assert.equal(edited.district, original.district);
    const connected = await call('GET', factsPath, { label: 'allowed facts while linked' });
    assert.ok(Object.hasOwn(connected, 'ageBand') && Object.hasOwn(connected, 'registryDistrict'));
    await call('PATCH', factsPath, { body: { ageBand: '80-89', kidUnder6: false } });
    assert.equal((await call('GET', factsPath)).ageBand, connected.ageBand);
    await snapshot(call, 'before revocation');
    await call('POST', consentPath, { body: consentBody(), status: 201 });
    const after = await snapshot(call, 'after revocation');
    assert.equal(after.govLink.status, 'not_connected');
    assert.equal(after.govLink.identity, undefined);
    assert.deepEqual(await call('GET', factsPath), { kidUnder6: false });
    assert.equal(before.displayName, original.displayName);
    assert.equal(after.profile.displayName, original.displayName);
    assert.deepEqual(after.profile.skills, ['กรอกข้อมูล']);
    const checked = await call('GET', '/v1/money', { pick: summary });
    assert.equal(checked.items.find(x => x.id === 'old_age').nextQuestion.fact, 'ageBand');
  });

  await check('T01-08', async () => {
    const open = Promise.withResolvers();
    const release = Promise.withResolvers();
    const fakeAgent = { available: true, provider: 't01 local double', respond: async () => {
      open.resolve();
      await release.promise;
      return { reply: 'T01 synthetic delayed result', aiStatus: 'ok' };
    } };
    const pendingServer = await start({ guardMode: 'strict', agent: fakeAgent });
    const previousOrigin = origin;
    origin = `http://127.0.0.1:${pendingServer.address().port}`;
    try {
      const call = api('device-t01-pending');
      await call('POST', consentPath, { body: consentBody({ ai: true }), status: 201 });
      const conversation = await call('POST', '/v1/ai/conversations', { body: { mode: 'guided' }, status: 201 });
      const messages = `/v1/ai/conversations/${conversation.conversationId}/messages`;
      const answer = call('POST', messages, { body: { text: 'ช่วยดูเงินของฉันหน่อย' }, status: 403 });
      answer.catch(() => {});
      const guard = AbortSignal.timeout(3000);
      await Promise.race([open.promise, once(guard, 'abort').then(() => { throw new Error('Mock provider did not start'); })]);
      write({ case: currentCase, state: 'local agent entered while HTTP response pending', origin });
      await call('POST', consentPath, { body: consentBody({ ai: false }), status: 201 });
      release.resolve();
      assert.equal((await answer).code, 'CONSENT_REQUIRED');
      const result = await snapshot(call, 'after delayed response released');
      assert.deepEqual(result.facts, {});
      assert.deepEqual(result.memory, []);
      assert.deepEqual(result.tasks, []);
      assert.equal(result.consents.at(-1).purposes.ai, false);
      const preview = await call('POST', '/v1/money/preview', { body: { facts: {} }, pick: summary });
      assert.equal(preview.stored, false);
    } finally {
      release.resolve();
      await new Promise(resolve => pendingServer.close(resolve));
      origin = previousOrigin;
    }
  });

  await check('T01-09', async () => {
    for (const [index, suffix] of scopes.entries()) {
      const call = api(main + suffix);
      if (suffix) await call('POST', `${personaPath}gov-prefill?sources=dMyTax`);
      await call('POST', '/v1/tasks', { body: { moneyId: 'tax_refund' }, status: 201 });
      await call('POST', '/v1/me/memory', { body: { text: `T01 synthetic marker scope ${index}` }, status: 201 });
      await call('PATCH', '/v1/me/settings', { body: { largeText: true } });
    }
    const before = await snapshot(user, 'primary export populated while four demos contain data');
    assert.equal(before.profile.displayName, profile.displayName);
    assert.equal(before.facts.govPension, false);
    assert.equal(before.facts.unpaidDays, 0);
    assert.ok(before.consents.length > 0 && before.tasks.length === 1);
    assert.equal(before.memory[0].text, 'T01 synthetic marker scope 0');
    assert.match(before.notStored.join(' '), /เลขบัตรประชาชน/);
    assert.equal(before.settings.largeText, true);
    for (const [i, suffix] of scopes.entries()) {
      const detail = await snapshot(api(main + suffix), 'before direct DELETE');
      assert.equal(detail.memory[0].text, `T01 synthetic marker scope ${i}`);
    }
  });

  await check('T01-10', async () => {
    const clean = await snapshot(api('device-t01-unused'), 'control with default state');
    for (const [i, suffix] of scopes.entries()) {
      const call = api(main + suffix);
      assert.ok((await snapshot(call, 'target before direct DELETE')).memory.length);
      await call('DELETE', '/v1/me', { status: 204 });
      assert.deepEqual(await snapshot(call, 'same scope after direct DELETE'), clean);
      await call('GET', '/v1/me/profile', { status: 404 });
      assert.equal((await call('GET', consentPath)).needsRenewal, true);
      const next = scopes[i + 1];
      if (next) assert.ok((await snapshot(api(main + next), 'next untouched scope still populated')).memory.length);
    }
  });

  await check('T01-11', async () => {
    const previousOrigin = origin;
    for (const complete of [true, false]) {
      const taxServer = await start({ demoSourceRecords: {
        dMyTax: { ...sourceRecords.dMyTax, withholdingSummary: { complete, amountTHB: 0 } },
      } });
      origin = `http://127.0.0.1:${taxServer.address().port}`;
      try {
        const call = api(`device-t01-zero-${complete}`);
        const label = complete ? 'verified-complete synthetic record at zero' : 'incomplete synthetic record at zero';
        const view = await call('GET', `${personaPath}gov-prefill?sources=dMyTax`, { label });
        assert.equal(view.sources[0].preview.withholding, complete ? '0 บาท' : undefined);
        const imported = await call('POST', `${personaPath}gov-prefill?sources=dMyTax`, { label });
        assert.equal(imported.facts.taxWithheld, complete ? false : undefined);
        const effective = await call('GET', factsPath, { label });
        assert.equal(effective.taxWithheld, complete ? false : undefined);
        const overview = await call('GET', '/v1/money', { pick: summary, label });
        const tax = overview.items.find(x => x.id === 'tax_refund');
        assert.equal(tax.status, complete ? 'unlikely' : 'need');
        assert.equal(overview.summary.once, 0);
      } finally {
        await new Promise(resolve => taxServer.close(resolve));
        origin = previousOrigin;
      }
    }
  });
}

(async () => {
  const server = await start();
  origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await verify();
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  write({ fatal: error.message });
  process.exitCode = 1;
}).finally(() => {
  write({ exit: process.exitCode ?? 0 });
  log.end();
});
