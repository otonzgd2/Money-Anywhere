const fs = require('node:fs');
const { randomUUID } = require('node:crypto');

const origin = 'http://172.17.40.29:8080';
const token = randomUUID();
const calls = [];
const checks = [];
const devices = [];
const bodyFields = ['id', 'ideaId', 'title', 'steps', 'doneCount', 'reach', 'total',
  'gap', 'reply', 'quickReplies', 'jobSearch', 'aiStatus', 'guard', 'step', 'conversationId',
  'commit', 'version', 'ai', 'mode', 'featureFlags', 'code', 'purposes', 'status'];

async function request(label, method, path, device, body) {
  const response = await fetch(origin + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(device ? { 'X-Device-Id': device } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json();
  const selected = Object.fromEntries(bodyFields
    .filter(key => data[key] !== undefined).map(key => [key, data[key]]));
  if (data.opportunityLinks) selected.opportunityLinks = data.opportunityLinks
    .map(({ opportunityId, title, district, sourceStatus, dataStatus }) =>
      ({ opportunityId, title, district, sourceStatus, dataStatus }));
  if (data.parts) selected.parts = data.parts
    .map(({ title, kind, net, assumptions }) => ({ title, kind, net, assumptions }));
  calls.push({ label, method, path, status: response.status,
    requestId: response.headers.get('x-request-id'), input: body, response: selected });
  if (!response.ok) throw new Error(label + ' returned ' + response.status + ' ' + (data.code || ''));
  return data;
}

const ok = (condition, details) => { if (!condition) throw new Error(details); };

async function test(issue, label, routine) {
  try {
    await routine();
    checks.push({ issue, label, status: 'PASS' });
  } catch (error) {
    checks.push({ issue, label, status: 'FAIL', reason: error.message });
  }
}

async function person(suffix, profile) {
  const device = 'qa-lan-retest-' + token + '-' + suffix;
  devices.push(device);
  fs.writeFileSync(process.argv[2], JSON.stringify(devices), 'utf8');
  const api = (tag, method, path, body) => request(suffix + ' ' + tag, method, path, device, body);
  const notice = await api('notice', 'GET', '/v1/privacy/notice');
  await api('consent', 'POST', '/v1/me/consents', {
    noticeVersion: notice.version, ageConfirmed: true, purposes: { core: true, ai: true }
  });
  if (profile) await api('profile', 'PUT', '/v1/me/profile', profile);
  async function chat() {
    const first = await api('new chat', 'POST', '/v1/ai/conversations', { mode: 'guided' });
    return (label, text, stepId) => api(label, 'POST',
      '/v1/ai/conversations/' + first.conversationId + '/messages', { text, stepId });
  }
  return { api, chat };
}

async function main() {
  const health = await request('LAN health', 'GET', '/v1/health');
  await request('LAN config', 'GET', '/v1/app-config');
  const input = 'ช่วยหางานที่ใช้ทักษะทำอาหาร ทำได้หลังเลิกงานในบางนา';
  const p05 = 'ขอหางานธุรการที่ทำได้ช่วงเช้าแถวคลองสาน';
  const cook = { skills: ['ทำอาหาร'], hoursPerWeek: 'ไม่เกิน 10' };
  const workers = await person('jobs', cook);
  const turn = await workers.chat();
  await test('T02-10', 'After-work shift', async () => {
    const result = await turn('P04', input);
    ok(result.jobSearch?.shift === 'evening', 'Expected evening shift');
    ok(result.jobSearch?.district === 'บางนา', 'Expected Bang Na scope');
    if (result.opportunityLinks?.length)
      ok(/ไม่ระบุกะ|ตรวจเวลา|ช่วงเย็น|หลังเลิกงาน/.test(result.reply), 'Expected shift disclosure');
  });
  await test('T02-14', 'Empty results and explicit widening', async () => {
    let more;
    for (let index = 0; index < 6; index++) {
      more = await turn('more ' + index, 'ดูงานอื่น');
      if (more.jobSearch?.resultCount === 0) break;
    }
    ok(more?.jobSearch?.resultCount === 0, 'Could not reach an empty scoped result');
    ok(/บางนา/.test(more.reply) && /ทำอาหาร/.test(more.reply) && /เย็น|หลังเลิกงาน/.test(more.reply),
      'No-result message omitted an active filter');
    ok(more.quickReplies.includes('ค้นทั้งกรุงเทพฯ'), 'Missing explicit widening choice');
    const widened = await turn('widen', 'ค้นทั้งกรุงเทพฯ');
    ok(!widened.jobSearch?.district && widened.jobSearch?.shift === 'evening'
      && widened.jobSearch?.skill === 'ทำอาหาร', 'Widen discarded unrelated filters');
  });
  function checkP05(data) {
    const search = data.jobSearch;
    ok(search?.district === 'คลองสาน' && search.shift === 'morning' && search.jobType === 'ธุรการ',
      'Wrong P05 filters');
    ok(search.skill !== 'ทำอาหาร', 'Stale cooking filter');
    ok((data.opportunityLinks || []).every(row => /ธุรการ/.test(row.title)), 'Unexpected job type');
    if (search.resultCount === 0) ok(/คลองสาน/.test(data.reply) && /ธุรการ/.test(data.reply),
      'No-result explanation omitted type or district');
  }
  await test('T02-13', 'P05 after P04 and in new conversation', async () => {
    const same = await workers.chat();
    await same('P04 seed', input);
    checkP05(await same('P05 in same conversation', p05));
    const fresh = await workers.chat();
    checkP05(await fresh('P05 fresh', p05));
  });
  await test('T02-15', 'Scam warning in rules fallback', async () => {
    const user = await person('scam');
    const scam = await (await user.chat())('deposit warning', 'งานขอค่ามัดจำ แล้วช่วยหางานอื่นแถวบางนา');
    ok(scam.guard?.kind === 'scam', 'Expected scam classification');
    ok(/ระวัง.*ค่ามัดจำ/.test(scam.reply) && /ตรวจผู้ว่าจ้าง/.test(scam.reply), 'Missing warning');
    ok(scam.reply.indexOf('ค่ามัดจำ') < (scam.reply.indexOf('งานใกล้คุณ') < 0
      ? scam.reply.length : scam.reply.indexOf('งานใกล้คุณ')), 'Warning came after recommendations');
  });
  await test('T04-ISSUE-01', 'Goal arithmetic and explanation', async () => {
    const user = await person('goal', cook);
    for (const target of [3000, 5000, 8000]) {
      const plan = await user.api('goal ' + target, 'GET', '/v1/plans/goal?target=' + target);
      const gap = Math.max(0, target - plan.total[0]);
      ok(plan.gap === gap, 'Expected gap from the low estimate');
      const result = await (await user.chat())('goal chat ' + target, 'อยากหาเงินเพิ่ม ' + target + ' บาทต่อเดือน');
      if (gap > 0) ok(result.reply.includes(gap.toLocaleString('en-US')), 'Missing gap in chat');
      if (plan.reach === 'maybe') ok(/ช่วงบนอาจถึงเป้า/.test(result.reply), 'Missing possible range');
      const hasAssumptions = plan.parts.some(part => part.assumptions?.includes('20 กล่อง/สัปดาห์'));
      if (hasAssumptions) ok(/20 กล่อง\/สัปดาห์/.test(result.reply), 'Missing underlying assumption');
    }
  });
  await test('T05-10', 'Ideas and a persisted idempotent task', async () => {
    const user = await person('idea', cook);
    const idea = await user.api('idea detail', 'GET', '/v1/plans/ideas/idea_snack');
    ok(idea.id === 'idea_snack' && idea.steps?.length === 4, 'Expected four idea steps');
    const plan = await user.api('save first', 'POST', '/v1/tasks', {ideaId: idea.id});
    const duplicate = await user.api('save again', 'POST', '/v1/tasks', {ideaId: idea.id});
    ok(plan.id === duplicate.id && plan.ideaId === idea.id, 'Expected one deterministic task');
    const saved = await user.api('list saved', 'GET', '/v1/tasks');
    ok(saved.items.filter(item => item.ideaId === idea.id).length === 1, 'Expected one idea in task list');
    const advanced = await user.api('mark step', 'POST', '/v1/tasks/' + plan.id + '/events', {type:'complete_step'});
    const reopened = await user.api('read progress', 'GET', '/v1/tasks/' + plan.id);
    ok(advanced.doneCount === 1 && reopened.doneCount === 1, 'Step was not persisted');
  });
  return { server: origin, health: {version: health.version, commit: health.commit, ai: health.ai}, checks, calls };
}
main().then(result => {
  fs.writeFileSync(process.argv[3], JSON.stringify(result, null, 2) + '\n');
  checks.forEach(check => console.log(check.issue, check.status, check.reason || ''));
}).catch(error => {
  fs.writeFileSync(process.argv[3], JSON.stringify({server: origin, checks, calls, error: error.message}, null, 2) + '\n');
  console.error(error.message);
  process.exitCode = 1;
});
