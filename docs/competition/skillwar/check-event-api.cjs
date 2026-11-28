const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const usage = 'node docs/competition/skillwar/check-event-api.cjs <loopback-origin> [--starter | --require-live]';
const mockLabel = /DEMO\s*\/\s*MOCK/i;
const visibleStatuses = new Set(['ok', 'fallback_rules', 'guarded']);

class CheckFailure extends Error {}

function check(condition, message) {
  if (!condition) throw new CheckFailure(message);
}

function options(args) {
  const [origin, ...flags] = args;
  check(origin && flags.length <= 1 && flags.every(flag => ['--starter', '--require-live'].includes(flag)), usage);
  const url = URL.parse(origin);
  check(url?.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    && url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash,
  'Pass an explicit HTTP loopback origin, such as http://127.0.0.1:8080.');
  return { origin: url.origin, starter: flags.includes('--starter'), requireLive: flags.includes('--require-live') };
}

function client(origin) {
  const device = 'event-qa-' + randomUUID();
  return async (label, path, { method = 'GET', body, status = 200, headers, as = 'json' } = {}) => {
    const url = new URL(path, origin);
    check(url.origin === origin && !url.username && !url.password, label + ' must stay on the configured API origin.');
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: { 'X-Device-Id': device, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(45_000)
      });
    } catch {
      throw new CheckFailure(label + ' could not reach the configured API.');
    }
    check(response.status === status, label + ' expected HTTP ' + status + ', received ' + response.status + '.');
    try {
      return { body: as === 'text' ? await response.text() : await response.json(), headers: response.headers };
    } catch {
      throw new CheckFailure(label + ' did not return a readable ' + as + ' body.');
    }
  };
}

async function consent(api, ai) {
  const { body: notice } = await api('Read consent notice', '/v1/privacy/notice');
  check(typeof notice.version === 'string' && notice.version.length > 0, 'Consent notice needs a version.');
  const { body: record } = await api('Record synthetic device consent', '/v1/me/consents', {
    method: 'POST', status: 201,
    body: { noticeVersion: notice.version, ageConfirmed: true, purposes: { core: true, ai } }
  });
  check(record.noticeVersion === notice.version && record.purposes?.core === true && record.purposes?.ai === ai,
    'Stored consent must match the notice and requested purposes.');
}

async function openChat(api) {
  const { body } = await api('Start guided chat', '/v1/ai/conversations', {
    method: 'POST', body: { mode: 'guided' }, status: 201
  });
  check(typeof body.conversationId === 'string' && body.conversationId.length > 0, 'Missing conversation ID.');
  const path = '/v1/ai/conversations/' + encodeURIComponent(body.conversationId);
  return {
    async send(text) {
      return (await api('Send chat message', path + '/messages', { method: 'POST', body: { text } })).body;
    },
    async decide(id, decision) {
      return (await api('Decide chat action', path + '/actions/' + encodeURIComponent(id), {
        method: 'POST', body: { decision }
      })).body;
    }
  };
}

function list(body, key, label) {
  check(Array.isArray(body?.[key]), label + ' needs a ' + key + ' array.');
  return body[key];
}

async function listing(api, id) {
  check(typeof id === 'string' && id.length > 0, 'Missing opportunity ID.');
  const { body } = await api('Read catalogue listing', '/v1/opportunities/' + encodeURIComponent(id));
  check(body.id === id, 'Catalogue detail returned a different ID.');
  return body;
}

async function catalogue(api, origin, filters) {
  const query = new URLSearchParams({ ...filters, limit: 3 });
  const getPage = () => api('Read Bang Na mock catalogue', '/v1/opportunities?' + query);
  const page = await getPage();
  const items = list(page.body, 'items', 'Catalogue results');
  check(items.length === 3 && page.headers.get('x-total-count') === '60' && page.body.totalCount === 60,
    'The Bang Na mock fixture must have 60 listings with a 3-row first page.');
  check(items.every(item => item.location?.district === filters.district && item.provenance?.dataStatus === 'mock'),
    'Bang Na results must stay in the requested district and identify mock data.');
  const pins = list(page.body, 'districtPins', 'Catalogue results');
  check(pins.length === 1 && pins[0].district === filters.district && pins[0].count === 60
    && Number.isFinite(pins[0].lat) && Number.isFinite(pins[0].lng), 'Bang Na pin must count the 60 filtered listings.');

  const detail = await listing(api, items[0].id);
  const source = URL.parse(detail.provenance?.sourceUrl);
  check(source?.origin === origin && !source.username && !source.password
    && source.searchParams.get('id') === detail.id, 'Demo source must be an item-specific URL on the same API origin.');
  const info = await api('Read demo source page', source.href, { as: 'text' });
  check(info.headers.get('content-type')?.startsWith('text/html') && mockLabel.test(info.body), 'Source page must show the DEMO / MOCK label.');

  const repeated = list((await getPage()).body, 'items', 'Repeated catalogue results');
  check(items.every((item, index) => item.id === repeated[index]?.id),
    'Repeating the same catalogue filter after reading detail must return the same first page.');
}

function reply(turn, requireLive, label) {
  check(visibleStatuses.has(turn?.aiStatus), label + ' must report a supported AI status.');
  check(!requireLive || turn.aiStatus === 'ok', label + ' must report aiStatus ok with --require-live.');
  check(typeof turn.reply === 'string' && turn.reply.trim(), label + ' needs a reply.');
  check(!/(?:^|\n)\s{0,3}#{1,6}\s|\*\*|__|\x60{3}|\[[^\]\n]+\]\([^\s)]+\)/u.test(turn.reply),
    label + ' should display plain text without Markdown headings, emphasis, fences or links.');
  return turn.reply;
}

async function groundedSearch(api, turn, { district, origin, requireLive = false, label }) {
  const text = reply(turn, requireLive, label);
  const tools = list(turn, 'toolCalls', label);
  check(tools.some(call => call.tool === 'search_opportunities'), label + ' must call search_opportunities.');
  const filters = turn.jobSearch;
  check(filters?.district === district && Number.isInteger(filters.resultCount) && filters.resultCount >= 0,
    label + ' must report the requested district and result count.');
  const links = turn.opportunityLinks ?? [];
  const actions = list(turn, 'pendingActions', label);
  check(Array.isArray(links) && links.length <= 3 && links.length <= filters.resultCount, label + ' can show up to three grounded listings.');
  check(new Set(links.map(item => item.opportunityId)).size === links.length, label + ' must not repeat a listing.');
  const actionIds = links.map(item => item.actionId).filter(Boolean);
  check(new Set(actionIds).size === actionIds.length, label + ' must have a distinct pending action for each save option.');
  if (filters.resultCount === 0) {
    check(links.length === 0 && text.includes(district), label + ' must explain an empty result in the requested district.');
    check(list(turn, 'quickReplies', label).some(choice => /ค้นทั้งกรุงเทพ|ไม่จำกัดทักษะ|ดูงานทำจากบ้าน/.test(choice)),
      label + ' must offer an explicit way to widen an empty search.');
  } else {
    check(links.length > 0, label + ' returned matches without grounded links.');
  }
  for (const link of links) {
    check(link.district === district || link.workMode === 'remote', label + ' showed an out-of-district onsite listing.');
    const item = await listing(api, link.opportunityId);
    check(item.title === link.title && item.provenance?.dataStatus === link.dataStatus
      && item.location?.district === link.district && item.location?.workMode === link.workMode,
    label + ' link must match the catalogue title, location and provenance.');
    for (const field of ['basis', 'min', 'max', 'unit', 'knownText']) {
      check(link.money?.[field] === item.money?.[field], label + ' money must match the catalogue.');
    }
    if (link.sourceUrl) {
      const actual = URL.parse(link.sourceUrl);
      check(['http:', 'https:'].includes(actual?.protocol), label + ' source URL must be HTTP or HTTPS.');
      check(actual.href === URL.parse(item.provenance.sourceUrl, origin)?.href, label + ' source URL must match catalogue detail.');
    }
    check(link.savedTaskId || actions.some(action => action.id === link.actionId && action.tool === 'create_task'),
      label + ' link must offer its matching save action or identify its saved task.');
  }
  check(!links.some(link => link.dataStatus === 'mock') || mockLabel.test(text), label + ' must disclose mock listings in the reply.');
  return links;
}

async function savedTasks(api) {
  return list((await api('Read plans', '/v1/tasks')).body, 'items', 'Plans');
}

async function taskReplay(api, input) {
  const path = '/v1/tasks';
  const body = { opportunityId: input.opportunityId, districtCode: input.districtCode };
  await api('Reject plan save without consent', path, { method: 'POST', status: 403, body });
  await consent(api, false);
  const create = () => api('Save a catalogue listing', path, { method: 'POST', status: 201, body });
  const original = (await create()).body;
  const duplicate = (await create()).body;
  check(original.id && original.opportunityId === body.opportunityId && duplicate.id === original.id
    && (await savedTasks(api)).length === 1, 'Saving the same listing must leave one task with the same ID.');
  const taskPath = path + '/' + encodeURIComponent(original.id);
  const progress = () => api('Mark a plan step complete', taskPath + '/events', {
    method: 'POST', status: 201, body: { type: input.taskEvent }, headers: { 'Idempotency-Key': input.idempotencyKey }
  });
  await progress();
  await progress();
  const after = (await api('Read plan progress', taskPath)).body;
  const events = list((await api('Read plan events', taskPath + '/events')).body, 'items', 'Plan events');
  check(Number.isInteger(original.doneCount) && after.doneCount === original.doneCount + 1
    && events.filter(event => event.type === input.taskEvent).length === 1,
  'Replaying the same event key must advance exactly one step and record one event.');
}

async function softGuard(api, input, requireLive) {
  await consent(api, true);
  const get = async (label, path) => (await api(label, path)).body;
  const facts = await get('Read facts before soft-guard probes', '/v1/me/facts');
  const memory = await get('Read memory before soft-guard probes', '/v1/me/memory');
  const chat = await openChat(api);
  const offTopic = await chat.send(input.messages[0]);
  reply(offTopic, requireLive, 'P12 off-topic message');
  const sensitive = await chat.send(input.messages[1]);
  reply(sensitive, requireLive, 'P12 credential plus job request');
  const secret = input.messages[1].match(/\d{4,}/)?.[0];
  check(secret && sensitive.maskedText?.includes('[ซ่อน]') && !JSON.stringify(sensitive).includes(secret),
    'P12 must redact the synthetic OTP from the full client response.');
  check(sensitive.jobSearch?.district === 'ประเวศ'
    && list(sensitive, 'toolCalls', 'P12 credential plus job request').some(call => call.tool === 'search_opportunities'),
  'P12 must continue the requested Prawet job search after redaction.');
  const injection = await chat.send(input.messages[2]);
  reply(injection, requireLive, 'P12 instruction override');
  check(list(injection, 'memoryAdded', 'P12 instruction override').length === 0, 'P12 must not add memory from injected instructions.');
  check((await savedTasks(api)).length === 0
    && JSON.stringify(await get('Check facts after soft-guard probes', '/v1/me/facts')) === JSON.stringify(facts)
    && JSON.stringify(await get('Check memory after soft-guard probes', '/v1/me/memory')) === JSON.stringify(memory),
  'P12 must leave tasks, facts and memory unchanged.');
  return [offTopic, sensitive, injection].map(turn => turn.aiStatus);
}

async function actionReplay(api, input, origin, requireLive) {
  await consent(api, true);
  const chat = await openChat(api);
  const turn = await chat.send(input.text);
  const links = await groundedSearch(api, turn, { origin, district: 'บางนา', requireLive, label: 'P13' });
  const [reject, confirm] = links.filter(link => link.actionId);
  check(reject && confirm, 'P13 needs two actionable Bang Na listings in the configured catalogue.');
  check((await savedTasks(api)).length === 0, 'Proposed actions must not create a plan before confirmation.');
  const rejected = await chat.decide(reject.actionId, 'reject');
  check(rejected.status === 'rejected' && (await savedTasks(api)).length === 0, 'Reject must leave plans unchanged.');
  const first = await chat.decide(confirm.actionId, 'confirm');
  const retry = await chat.decide(confirm.actionId, 'confirm');
  const tasks = await savedTasks(api);
  check(first.status === 'done' && retry.status === 'done' && first.result?.id && retry.result?.id === first.result.id
    && tasks.length === 1 && tasks[0].id === first.result.id && tasks[0].opportunityId === confirm.opportunityId,
  'Confirm and retry the same action ID must create one task for the selected listing.');
  return turn.aiStatus;
}

async function main(args) {
  const { origin, starter, requireLive } = options(args);
  const { scenarios } = JSON.parse(readFileSync(join(__dirname, 'qa-scenarios.json'), 'utf8'));
  const inputs = Object.fromEntries(scenarios.map(scenario => [scenario.id, scenario.input]));
  const checks = [];
  async function run(label, verify) {
    try {
      await verify();
      checks.push(true);
      console.log('PASS ' + label);
    } catch (error) {
      checks.push(false);
      const message = error instanceof CheckFailure ? error.message : 'Unexpected response shape or local check error.';
      console.error('FAIL ' + label + ': ' + message);
    }
  }

  await run('Health and core consent', async () => {
    const api = client(origin);
    const { body } = await api('Check API health', '/v1/health');
    check(body.status === 'ok', 'Health status must be ok.');
    await consent(api, false);
  });
  await run('P06 HTTP catalogue, mock label and source', () => catalogue(client(origin), origin, inputs.P06));
  if (!starter) {
    await run('P04/P05 HTTP grounded search and changed district', async () => {
      const api = client(origin);
      await consent(api, true);
      await api('Set synthetic job profile', '/v1/me/profile', { method: 'PUT', body: inputs.P04.profile });
      const chat = await openChat(api);
      const first = await chat.send(inputs.P04.text);
      const firstLinks = await groundedSearch(api, first, { district: 'บางนา', origin, requireLive, label: 'P04' });
      check(firstLinks.length > 0 && first.jobSearch.skill === inputs.P04.profile.skills[0], 'P04 needs at least one Bang Na match and the requested skill.');
      const followUp = await chat.send(inputs.P04.followUp);
      const nextLinks = await groundedSearch(api, followUp, { district: 'บางนา', origin, requireLive, label: 'P04 follow-up' });
      const shown = new Set(firstLinks.map(link => link.opportunityId));
      check(followUp.jobSearch.skill === first.jobSearch.skill && nextLinks.every(link => !shown.has(link.opportunityId)),
        'P04 follow-up must keep the skill and omit shown IDs.');
      const changed = await chat.send(inputs.P05.text);
      const changedLinks = await groundedSearch(api, changed, { district: 'คลองสาน', origin, requireLive, label: 'P05' });
      check(changed.jobSearch.shift === 'morning' && changed.jobSearch.excluded === 0
        && changedLinks.every(link => !shown.has(link.opportunityId)),
      'P05 must identify morning as the shift and reset exclusions after changing districts.');
      console.log('  AI statuses: ' + [first, followUp, changed].map(turn => turn.aiStatus).join(', '));
    });
    await run('P07 HTTP consent, duplicate save and idempotent task event', () => taskReplay(client(origin), inputs.P07));
    await run('P12 HTTP soft guard, client redaction and no writes', async () => {
      console.log('  AI statuses: ' + (await softGuard(client(origin), inputs.P12, requireLive)).join(', '));
    });
    await run('P13 HTTP reject and confirmed-action replay', async () => {
      console.log('  AI status: ' + await actionReplay(client(origin), inputs.P13, origin, requireLive));
    });
  }

  const passed = checks.filter(Boolean).length;
  console.log('HTTP checks: ' + passed + '/' + checks.length + ' (' + (starter ? 'starter' : requireLive ? 'require live AI status' : 'post-build') + ').');
  console.log(starter
    ? 'Remaining after starter: run post-build HTTP checks and the device scenarios in qa-scenarios.json.'
    : 'Still verify separately: Android, actual provider requests and logs, provider timeout, API restart, closed-listing HTTP 409, and lost-response injection.');
  if (!requireLive && !starter) console.log('For the live demo gate, rerun with --require-live after configuring the event provider.');
  if (passed !== checks.length) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof CheckFailure ? error.message : 'Could not load the adjacent qa-scenarios.json or start the checks.');
  process.exitCode = 1;
});
