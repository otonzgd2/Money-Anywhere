// Export the synthetic run's evidence without retaining device identifiers or raw profiles.
const fs = require('node:fs');
const path = require('node:path');

const run = path.resolve(process.argv[2]);
const evidence = path.join(__dirname, 'evidence');
const read = (file) => fs.readFileSync(path.join(run, file), 'utf8');
const write = (file, data) => fs.writeFileSync(path.join(evidence, file), data);
const rows = (file) => read(file).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));

const state = JSON.parse(read('state.json'));
const devices = state.devices.map(({ id, profile, activity, runtime }, index) => ({
  scope: `${/-demo-(.+)$/.exec(id)?.[1] || 'main'}-state-${index + 1}`,
  skills: profile.profile?.skills || [],
  factKeys: Object.keys(profile.facts || {}),
  largeText: profile.settings?.largeText,
  conversationCount: Object.keys(runtime.conversations || {}).length,
  tasks: (activity.tasks || []).map(({ id, title, moneyId, opportunityId, districtCode, steps, doneCount, status }) => ({
    id, title, moneyId, opportunityId, districtCode, totalSteps: steps.length, doneCount, status,
  })),
  events: (activity.events || []).map(({ taskId, type, at }) => ({ taskId, type, at })),
}));
write('state-summary.json', JSON.stringify({ layout: state.version, appMode: state.appMode, devices }, null, 2) + '\n');

// The initial observer did not project doneCount. The persisted state supplies it.
const stripDerived = (item) => {
  if (!item || typeof item !== 'object') return;
  delete item.completed;
  item.tasks?.forEach(stripDerived);
};
const http = rows('http.jsonl');
for (const row of http) stripDerived(row.result);
write('http.jsonl', http.map((row) => JSON.stringify(row)).join('\n') + '\n');

const trace = rows('ai.jsonl').map((event) => {
  const { at, status, aiStatus, provider, toolCalls, tools, turnNumber, jobSearch, resultCount, turnIds, actionIds } = event;
  return { at, status, aiStatus, provider, toolCalls, tools, turnNumber, jobSearch, resultCount, turnIds, actionIds };
});
write('ai-trace.jsonl', trace.map((event) => JSON.stringify(event)).join('\n') + '\n');

async function captureHttp(base) {
  const captures = [];
  const get = async (device, route, select) => {
    const response = await fetch(new URL(route, base), { headers: { 'X-Device-Id': device.id } });
    const body = await response.json();
    captures.push({ route, status: response.status, data: select(body) });
  };
  const skillDevice = state.devices.find((device) => device.profile.profile?.skills?.includes('ทำขนม/เบเกอรี่'));
  if (skillDevice) {
    await get(skillDevice, '/v1/plans/goal?target=5000', (body) => ({ target: body.target, reach: body.reach, total: body.total,
      parts: body.parts?.filter((part) => part.kind === 'skill').map(({ title, net, numberSource, dataStatus, matched, assumptions, action }) =>
        ({ title, net, numberSource, dataStatus, matched, assumptions, action })) }));
  }
  for (const device of state.devices) {
    for (const task of device.activity.tasks || []) {
      await get(device, `/v1/tasks/${task.id}/events`, (body) => ({
        events: body.items?.map(({ type, at, undone }) => ({ type, at, undone })),
      }));
    }
  }
  write('verified-http.json', JSON.stringify(captures, null, 2) + '\n');
}

if (process.argv[3]) captureHttp(process.argv[3]).catch((error) => { console.error(error.message); process.exitCode = 1; });
