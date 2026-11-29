const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('../../../../contracts/mock-server');

const port = 18763;
const scratch = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ma-dev1129-android-'));
const log = path.join(__dirname, 'evidence/android-http.jsonl');
const catalogue = path.join(scratch, 'catalogue.db');
fs.copyFileSync(path.resolve(__dirname, '../../../entities/database-script/demo/catalogue.db'), catalogue);
const server = createServer({
  appMode: 'demo', demo: true, govConnected: false, live: false, jobs: false,
  autoJobSync: false, jobicySync: false, demoJobRefresh: false, retentionDays: 0,
  guardMode: 'soft', chatJobDataMode: 'mock', aiOptions: { baseUrl: '', apiKey: '' },
  dataFile: path.join(scratch, 'state.json'), jobDbFile: catalogue,
});

const devices = new Map();
server.prependListener('request', (req, res) => {
  if (!req.url.startsWith('/v1/')) return;
  const device = req.headers['x-device-id'];
  if (device && !devices.has(device)) devices.set(device, 'android-' + (devices.size + 1));
  const end = res.end;
  res.end = function (body, ...args) {
    let value;
    try { value = JSON.parse(body); } catch { /* empty or non-JSON */ }
    const selectTask = task => ({ id: task.id, ideaId: task.ideaId, opportunityId: task.opportunityId, moneyId: task.moneyId,
      title: task.title, doneCount: task.doneCount, steps: task.steps, type: task.type, undone: task.undone });
    let result;
    if (req.url.startsWith('/v1/tasks') && value) {
      result = value.items ? value.items.map(selectTask) : selectTask(value);
    } else if (req.url.startsWith('/v1/plans/') || req.url.startsWith('/v1/ai/conversations')) {
      result = value;
    }
    fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), device: devices.get(device), method: req.method,
      url: req.url, status: res.statusCode, result }) + '\n');
    return end.call(this, body, ...args);
  };
});

server.listen(port, '127.0.0.1', () => console.log(`port=${port} pid=${process.pid} scratch=${scratch}`));
