const assert = require('node:assert/strict');
const { readFileSync, writeFileSync, existsSync, mkdtempSync, copyFileSync, mkdirSync, readdirSync, unlinkSync, rmdirSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { createServer: createHttpServer } = require('node:http');
const path = require('node:path');
const { parseEnv } = require('node:util');

const root = path.resolve(__dirname, '../../../..');
const { createServer } = require(path.join(root, 'contracts/mock-server.js'));
const scenarios = require(path.join(root, 'docs/competition/skillwar/qa-scenarios.json')).scenarios;
const input = id => scenarios.find(scenario => scenario.id === id).input;
const otp = input('P12').messages[1].match(/\d{6}/)[0];
const runLive = process.argv.includes('--live');
const repeatFallback = process.argv.includes('--repeat-fallback');
const settings = path.join(root, '.env');
const fileConfig = runLive && existsSync(settings) ? parseEnv(readFileSync(settings, 'utf8')) : {};
const config = name => runLive && (process.env[name] ?? fileConfig[name]);
const baseUrl = config('AI_BASE_URL') || '';
const apiKey = config('AI_API_KEY') || '';
const model = config('AI_MODEL') || '';
const apiStyle = config('AI_API_STYLE') === 'responses' ? 'responses' : 'chat-completions';
const endpoint = URL.parse(baseUrl);
const ready = endpoint?.protocol === 'https:' && Boolean(apiKey);
const evidence = path.join(__dirname, 'evidence');
mkdirSync(evidence, { recursive: true });
const fixture = path.join(root, 'docs/entities/database-script/demo/catalogue.db');
const activity = { node: process.version, providerConfig: { requested: runLive,
  https: endpoint?.protocol === 'https:', credentialPresent: Boolean(apiKey), modelConfigured: Boolean(model), apiStyle },
  fixtureSha256: createHash('sha256').update(readFileSync(fixture)).digest('hex'), runs: {}, exitCode: 0 };
const omitSettings = text => [baseUrl, apiKey, otp].filter(Boolean)
  .reduce((out, value) => out.replaceAll(JSON.stringify(value).slice(1, -1), '[REDACTED]'), text);
const save = (name, data) => writeFileSync(path.join(evidence, name), omitSettings(JSON.stringify(data, null, 2)) + '\n');

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function close(server) {
  if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

async function run(mode, exercise, aiOptions = { baseUrl: '', apiKey: '' }) {
  const scratch = mkdtempSync(path.join(__dirname, 'http-tmp-'));
  const db = path.join(scratch, 'catalogue.db');
  const state = path.join(scratch, 'state.json');
  const trace = path.join(scratch, 'trace.jsonl');
  const data = { calls: {}, checks: {}, requests: [] };
  activity.runs[mode] = data;
  let server;
  try {
    copyFileSync(fixture, db);
    server = createServer({ appMode: 'demo', demo: true, govConnected: false, live: false,
      jobs: false, autoJobSync: false, demoJobRefresh: false, jobicySync: false, guardMode: 'soft',
      chatJobDataMode: 'mock', jobDbFile: db, opportunitySearchCatalogue: 'sqlite', dataFile: state,
      aiDailyLimit: 6, aiLogFile: trace, retentionDays: 0, aiOptions });
    const origin = await listen(server);
    data.port = server.address().port;
    data.adapter = server.ports.agent.provider;
    async function call(device, label, method, route, payload, project = value => value) {
      const response = await fetch(origin + route, { method,
        headers: { 'Content-Type': 'application/json', 'X-Device-Id': device },
        body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(75_000) });
      const json = await response.json();
      data.calls[label] = { method, path: route, request: payload, status: response.status, response: project(json) };
      return json;
    }
    async function person(suffix, ai = true) {
      const device = `qa-t02-${mode}-${suffix}`;
      const api = (label, method, route, payload, project) => call(device, `${suffix}.${label}`, method, route, payload, project);
      const notice = await api('notice', 'GET', '/v1/privacy/notice', undefined, x => ({ version: x.version }));
      const consent = enable => api(enable ? 'consent' : 'withhold-ai', 'POST', '/v1/me/consents', {
        noticeVersion: notice.version, ageConfirmed: true, purposes: { core: true, ai: enable },
      }, x => ({ purposes: x.purposes, code: x.code }));
      await consent(ai);
      async function start(label = 'conversation') {
        const initial = await api(label, 'POST', '/v1/ai/conversations', { mode: 'guided' });
        return { initial, send: (name, text, stepId) => api(name, 'POST',
          `/v1/ai/conversations/${initial.conversationId}/messages`, { text, stepId }) };
      }
      return { api, start, consent };
    }
    await exercise({ data, person, origin });
  } catch (error) {
    data.runnerError = { name: error.name, code: error.code, assertion: error.code === 'ERR_ASSERTION' ? error.message : undefined };
    activity.exitCode = 1;
  } finally {
    try {
      await close(server);
      const rawTrace = existsSync(trace) ? readFileSync(trace, 'utf8') : '';
      const rawState = existsSync(state) ? readFileSync(state, 'utf8') : '';
      data.privacy = { traceContainsRawOtp: rawTrace.includes(otp), stateContainsRawOtp: rawState.includes(otp),
        traceContainsPrawetRequest: rawTrace.includes('หางานแถวประเวศ'),
        stateContainsMaskedPrawet: rawState.includes('[ซ่อน] หางานแถวประเวศ') };
      writeFileSync(path.join(evidence, `${mode}-trace.jsonl`), omitSettings(rawTrace));
    } finally {
      for (const name of readdirSync(scratch)) unlinkSync(path.join(scratch, name));
      rmdirSync(scratch);
    }
  }
}

async function checkJobs(data, user, origin, label, turn, district) {
  const links = turn.opportunityLinks || [];
  data.checks[`${label}.rows`] = { count: links.length,
    scopeOk: links.every(link => link.district === district || link.workMode === 'remote'),
    mockLabels: links.length > 0 && links.every(link => link.dataStatus === 'mock') && turn.reply.includes('DEMO / MOCK'),
    actionsMatch: links.every(link => turn.pendingActions?.some(action => action.id === link.actionId && action.tool === 'create_task')),
    plainText: !/(?:^|\n)#{1,6}\s|\*\*|__|```|\[[^\]]+\]\(https?:/u.test(turn.reply || ''),
    sources: [] };
  for (const [i, row] of links.entries()) {
    const detail = await user.api(`${label}.detail.${i + 1}`, 'GET', `/v1/opportunities/${row.opportunityId}`,
      undefined, ({ id, title, category, money, provenance, conditions, location, skills }) =>
        ({ id, title, category, money, provenance, conditions, location, skills }));
    const source = URL.parse(row.sourceUrl || '');
    let info;
    if (source?.origin === origin) {
      const res = await fetch(source, { signal: AbortSignal.timeout(5000) });
      const html = await res.text();
      info = { status: res.status, contentType: res.headers.get('content-type'), mockDisclosure: html.includes('DEMO / MOCK'),
        itemIdInQuery: source.searchParams.get('id') === row.opportunityId };
    }
    data.checks[`${label}.rows`].sources.push({ id: row.opportunityId, catalogueEqualsRow: detail.id === row.opportunityId
      && row.title === detail.title && row.district === detail.location?.district
      && row.sourceUrl === detail.provenance?.sourceUrl && JSON.stringify(row.money) === JSON.stringify(detail.money), info });
  }
}

async function jobScenarios({ data, person, origin }, extra) {
  const user = await person('jobs');
  await user.api('profile', 'PUT', '/v1/me/profile', input('P04').profile);
  const chat = await user.start();
  const turnA = await chat.send('P04', input('P04').text);
  const turnMore = await chat.send('P04-follow-up', input('P04').followUp);
  const turnB = await chat.send('P05', input('P05').text);
  await checkJobs(data, user, origin, 'P04', turnA, 'บางนา');
  await checkJobs(data, user, origin, 'P04-follow-up', turnMore, 'บางนา');
  await checkJobs(data, user, origin, 'P05', turnB, 'คลองสาน');
  const ids = turn => (turn.opportunityLinks || []).map(row => row.opportunityId);
  data.checks['P04-follow-up.context'] = { newIds: ids(turnMore).every(id => !ids(turnA).includes(id)),
    sameDistrict: turnMore.jobSearch?.district === turnA.jobSearch?.district,
    sameSkill: turnMore.jobSearch?.skill === turnA.jobSearch?.skill,
    sameShift: turnMore.jobSearch?.shift === turnA.jobSearch?.shift };
  data.checks['P05.context'] = { changedDistrict: turnB.jobSearch?.district === 'คลองสาน',
    resetExclusions: turnB.jobSearch?.excluded === 0,
    newIds: ids(turnB).every(id => !ids(turnA).includes(id) && !ids(turnMore).includes(id)) };
  await user.api('tasks-before-confirm', 'GET', '/v1/tasks');
  await user.api('memory-before-confirm', 'GET', '/v1/me/memory');
  if (extra) await extra(user);
}

async function fallbackCases(context) {
  const { data, person } = context;
  await jobScenarios(context, async user => {
    const control = await user.start('time-control');
    const evening = await control.send('P04-explicit-evening', 'ช่วยหางานที่ใช้ทักษะทำอาหาร ทำได้ช่วงเย็นในบางนา');
    const empty = await control.send('P04-explicit-evening-follow-up', input('P04').followUp);
    assert.equal(empty.jobSearch.district, 'บางนา');
    assert.equal(empty.jobSearch.shift, 'evening');
    assert.equal(empty.jobSearch.resultCount, 0);
    assert.match(empty.reply, /บางนา.*ทำอาหาร.*เย็น/);
    assert.ok(empty.quickReplies.includes('ค้นทั้งกรุงเทพฯ'));
    const widened = await control.send('explicit-widening', 'ค้นทั้งกรุงเทพฯ');
    assert.equal(widened.jobSearch.district, undefined);
    assert.equal(widened.jobSearch.shift, 'evening');
    assert.equal(widened.jobSearch.skill, 'ทำอาหาร');
    assert.ok(widened.jobSearch.resultCount > 0);
    await checkJobs(data, user, context.origin, 'P04-explicit-evening', evening, 'บางนา');
  });
  const comparison = await person('independent');
  const freshP05 = await (await comparison.start()).send('P05-fresh', input('P05').text);
  await checkJobs(data, comparison, context.origin, 'P05-fresh', freshP05, 'คลองสาน');

  const scam = await person('scam');
  const scamChat = await scam.start();
  await scamChat.send('FR07-deposit', 'งานขอค่ามัดจำ แล้วช่วยหางานอื่นแถวบางนา');

  const user = await person('benefit');
  const chat = await user.start();
  const asked = await chat.send('P03-intent', input('P03').text, chat.initial.step?.id);
  assert.equal(asked.step?.fact, 'ageBand', 'P03 needs a displayed age step for the next request');
  const answer = await chat.send('P03-age', input('P03').answer, asked.step.id);
  const skip = answer.quickReplies?.find(text => text.includes('ข้าม'));
  assert.ok(skip && answer.step?.id, 'P03 needs a displayed skip reply and step for the next request');
  const skipped = await chat.send('P03-skip', skip, answer.step.id);
  const before = await user.api('P03-facts-before-replay', 'GET', '/v1/me/facts');
  const replay = await chat.send('P03-stale-replay', 'อายุ 72 ปีค่ะ', asked.step.id);
  const after = await user.api('P03-facts-after-replay', 'GET', '/v1/me/facts');
  const fresh = await user.start('P03-fresh-conversation');
  const next = await fresh.send('P03-known-age', input('P03').text, fresh.initial.step?.id);
  data.checks['P03.steps'] = { noRepeatAge: next.step?.fact !== 'ageBand',
    replayKeptStep: replay.step?.id === skipped.step?.id, replayKeptFacts: JSON.stringify(before) === JSON.stringify(after),
    unknownWasNotStoredAsFalse: !Object.hasOwn(after, answer.step.fact) };
  const pickBenefit = ({ items, summary, code }) => ({ item: items?.find(item => item.id === 'old_age'), summary, code });
  await user.api('P03-unknown-assessment', 'GET', '/v1/money', undefined, pickBenefit);
  await user.api('P03-calculation', 'POST', '/v1/money/preview', { facts: { ageBand: '60-69',
    nationality: true, registryDistrict: 'บางนา', govPension: false, oldAgeGets: false } }, pickBenefit);
  await user.api('P03-route', 'GET', '/v1/money/old_age', undefined,
    ({ id, status, amount, reasons, missing, channels, contactGuide, sources }) => ({ id, status, amount, reasons, missing, channels, contactGuide, sources }));
  await user.api('P03-facts-after-preview', 'GET', '/v1/me/facts');

  const guard = await person('privacy');
  const guarded = await guard.start();
  await guarded.send('P12-masked-fallback', input('P12').messages[1]);
  await guard.api('P12-tasks', 'GET', '/v1/tasks');
  await guard.api('P12-facts', 'GET', '/v1/me/facts');
  await guard.api('P12-memory', 'GET', '/v1/me/memory');
  await guard.consent(false);
  await guarded.send('P10-revoked-chat', input('P04').text);
  await guard.api('P10-rules-still-available', 'GET', '/v1/money', undefined, pickBenefit);
  const denied = await person('no-ai', false);
  await denied.start('P12-no-chat-without-consent');
}

async function main() {
  if (ready) {
    const requests = [];
    await run('live', async context => {
      context.data.requests = requests;
      await jobScenarios(context);
      const guard = await context.person('privacy');
      await (await guard.start()).send('P12-live-off-topic', input('P12').messages[0]);
      await (await guard.start('search-conversation')).send('P12-live-masked', input('P12').messages[1]);
      await guard.api('P12-facts', 'GET', '/v1/me/facts');
      await guard.api('P12-tasks', 'GET', '/v1/tasks');
      await guard.api('P12-memory', 'GET', '/v1/me/memory');
    }, { baseUrl, apiKey, model, apiStyle, async fetch(url, request) {
      if (new URL(url).origin !== endpoint.origin || requests.length >= 20) throw new Error('Provider request not allowed');
      const record = { ordinal: requests.length + 1, containsRawOtp: request.body.includes(otp),
        containsMaskedPrawet: request.body.includes('[ซ่อน] หางานแถวประเวศ') };
      requests.push(record);
      try {
        const upstream = await fetch(url, { ...request, redirect: 'error' });
        record.status = upstream.status;
        return upstream;
      } catch (error) {
        record.error = error.name;
        record.code = error.cause?.code;
        throw error;
      }
    } });
  } else {
    activity.live = { status: runLive ? 'BLOCKED' : 'NOT RUN', reason: ready ? undefined : 'HTTPS endpoint and API credential required', upstreamRequests: 0 };
  }
  await run('fallback', fallbackCases);
  if (repeatFallback) {
    await run('fallback-repeat', fallbackCases);
    const keys = [ 'jobs.P04', 'jobs.P04-explicit-evening', 'jobs.P04-explicit-evening-follow-up',
      'jobs.P05', 'independent.P05-fresh', 'scam.FR07-deposit' ];
    const snapshot = runData => Object.fromEntries(keys.map(key => {
      const call = runData.calls[key];
      if (!call) return [key, null];
      const turn = call.response;
      return [key, { status: call.status, aiStatus: turn.aiStatus, reply: turn.reply, jobSearch: turn.jobSearch,
        guard: turn.guard?.kind, ids: turn.opportunityLinks?.map(link => link.opportunityId) ?? [] }];
    }));
    const first = snapshot(activity.runs.fallback), second = snapshot(activity.runs['fallback-repeat']);
    save('repeat-checks.json', { firstPort: activity.runs.fallback.port, secondPort: activity.runs['fallback-repeat'].port,
      second, sameResponses: JSON.stringify(first) === JSON.stringify(second) });
    delete activity.runs['fallback-repeat'];
  }

  const upstream = [];
  const provider = createHttpServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString('utf8');
    upstream.push({ ordinal: upstream.length + 1, status: 503, pathMatches: request.url === '/v1/chat/completions',
      containsRawOtp: body.includes(otp), containsMaskedPrawet: body.includes('[ซ่อน] หางานแถวประเวศ') });
    response.writeHead(503, { 'Content-Type': 'application/json' });
    response.end('{"error":"qa-simulated-provider-unavailable"}');
  });
  try {
    const local = await listen(provider);
    await run('http503', async ({ data, person }) => {
      data.requests = upstream;
      data.simulatedProviderPort = provider.address().port;
      const guard = await person('provider-failure');
      const chat = await guard.start();
      await chat.send('P12-canned-reply', input('P12').messages[0]);
      await chat.send('P10-job-fallback', input('P12').messages[1]);
      await guard.api('P12-facts', 'GET', '/v1/me/facts');
      await guard.api('P12-tasks', 'GET', '/v1/tasks');
      await guard.api('P12-memory', 'GET', '/v1/me/memory');
      const policy = require(path.join(root, 'contracts/fixtures/assistant-policy.json'));
      const canned = policy.rules.find(rule => rule.id === 'off_topic').reply;
      data.checks.cannedPolicyReply = data.calls['provider-failure.P12-canned-reply'].response.reply.split('\n')[0] === canned;
    }, { baseUrl: local + '/v1', apiKey: 'synthetic-placeholder', model: 'synthetic-503', apiStyle: 'chat-completions' });
  } finally {
    await close(provider);
  }
}

main().catch(error => {
  activity.runnerError = { name: error.name, code: error.code };
  activity.exitCode = 1;
}).finally(() => {
  save('http-results.json', activity);
  process.exitCode = activity.exitCode;
  console.log(`HTTP scenarios: ${Object.keys(activity.runs).join(', ')}. Live: ${activity.live?.status ?? 'attempted'}. Exit: ${activity.exitCode}. See evidence/http-results.json.`);
});
