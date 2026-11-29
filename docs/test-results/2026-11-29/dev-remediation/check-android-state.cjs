const assert = require('node:assert/strict');
const fs = require('node:fs');
const state = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const main = state.devices.filter(device => device.activity.tasks.some(task => task.ideaId === 'idea_snack'));
assert.equal(main.length, 1, 'Expected one fixture device with the snack plan');

async function api(path, method = 'GET', payload) {
  const response = await fetch('http://127.0.0.1:18763' + path, { method,
    headers: { 'X-Device-Id': main[0].id, 'Content-Type': 'application/json' },
    body: payload && JSON.stringify(payload), signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200, method + ' ' + path);
  return response.json();
}

async function run() {
  if (process.argv.includes('--goal-fixture')) {
    await api('/v1/me/profile', 'PUT', { skills: ['ทำอาหาร'], hoursPerWeek: 'ไม่เกิน 10' });
    await api('/v1/me/facts', 'PATCH', { govPension: true });
    const plan = await api('/v1/plans/goal?target=5000');
    assert.deepEqual([plan.total, plan.reach, plan.gap], [[3000, 7000], 'maybe', 2000]);
    console.log(JSON.stringify({ fixture: 'Android synthetic profile for goal bands', total: plan.total, reach: plan.reach, gap: plan.gap }));
    return;
  }
  const { items } = await api('/v1/tasks');
  const idea = items.find(task => task.ideaId === 'idea_snack');
  const job = items.find(task => task.opportunityId);
  const benefit = items.find(task => task.moneyId);
  assert.ok(idea && job && benefit);
  assert.ok([idea, job, benefit].every(task => task.doneCount === 1));
  assert.equal(items.filter(task => task.ideaId === 'idea_snack').length, 1);
  const { items: events } = await api(`/v1/tasks/${idea.id}/events`);
  assert.deepEqual(events.slice(-3).map(event => [event.type, event.undone]),
    [['undo', false], ['complete_step', true], ['undo', false]]);
  console.log(JSON.stringify({ count: items.length, progress: [idea, job, benefit], ideaEvents: events }, null, 2));
}

run().catch(error => { console.error(error); process.exitCode = 1; });
