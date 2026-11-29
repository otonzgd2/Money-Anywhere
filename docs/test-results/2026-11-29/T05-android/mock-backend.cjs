// Runs from this report directory. It refuses to overwrite a prior run.
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.argv[2] || '18755');
const run = path.resolve(process.argv[3] || path.join(__dirname, 'evidence', 'backend-run'));
const root = path.resolve(__dirname, '../../../..');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port');
fs.mkdirSync(run);
const catalogue = path.join(run, 'catalogue.db');
fs.copyFileSync(path.join(root, 'docs/entities/database-script/demo/catalogue.db'), catalogue, fs.constants.COPYFILE_EXCL);

const { createServer } = require(path.join(root, 'contracts/mock-server.js'));
const server = createServer({
  appMode: 'demo', demo: true, govConnected: true, live: false,
  autoJobSync: false, jobicySync: false, demoJobRefresh: false,
  retentionDays: 0, chatJobDataMode: 'mock',
  aiOptions: { baseUrl: '', apiKey: '', model: '' },
  dataFile: path.join(run, 'state.json'), jobDbFile: catalogue,
  aiLogFile: path.join(run, 'ai.jsonl'),
});

const ids = new Map();
const scope = (id) => {
  if (!id) return undefined;
  const label = /-demo-(.+)$/.exec(id)?.[1] || 'main';
  if (!ids.has(id)) ids.set(id, `${label}#${ids.size + 1}`);
  return ids.get(id);
};

const selectResponse = (url, response) => {
  if (url.pathname === '/v1/health') return response;
  if (/\/v1\/opportunities(?:\/.+)?$/.test(url.pathname)) {
    return { id: response.id, category: response.category, title: response.title,
      dataStatus: response.provenance?.dataStatus, total: response.total,
      listLength: Array.isArray(response.items) ? response.items.length : undefined };
  }
  if (/\/v1\/ai\/conversations/.test(url.pathname)) {
    return { id: response.id || response.conversation?.id, source: response.source,
      aiStatus: response.aiStatus, resultCount: response.jobSearch?.resultCount,
      toolCalls: response.toolCalls, stepKind: response.step?.kind,
      links: response.opportunityLinks?.map((item) => ({ id: item.opportunityId || item.id, dataStatus: item.dataStatus })),
      actions: response.pendingActions?.map((action) => ({ id: action.id, kind: action.kind || action.type || action.tool })),
      task: response.task?.id || response.result?.taskId };
  }
  if (/\/v1\/tasks/.test(url.pathname)) {
    const selectTask = (task) => ({ id: task.id, sourceId: task.sourceId, title: task.title,
      status: task.status, doneCount: task.doneCount, totalSteps: task.steps?.length });
    return { ...selectTask(response.task || response),
      tasks: (response.tasks || response.items || (Array.isArray(response) ? response : undefined))?.map(selectTask) };
  }
  return undefined;
};

server.prependListener('request', (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  if (!url.pathname.startsWith('/v1/') && !url.pathname.startsWith('/docs/')) return;
  const end = res.end;
  res.end = function (body, ...args) {
    let result;
    if (typeof body === 'string' || Buffer.isBuffer(body)) {
      try { result = selectResponse(url, JSON.parse(body.toString())); } catch { /* HTML and empty responses do not need their body captured. */ }
    }
    const record = { at: new Date().toISOString(), method: req.method, url: url.pathname + url.search,
      scope: scope(req.headers['x-device-id']), status: res.statusCode, result };
    fs.appendFileSync(path.join(run, 'http.jsonl'), JSON.stringify(record) + '\n');
    return end.call(this, body, ...args);
  };
});

server.listen(port, '127.0.0.1', () => console.log(`Listening on 127.0.0.1:${port} pid=${process.pid}`));
