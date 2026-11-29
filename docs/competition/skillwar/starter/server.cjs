const { randomUUID } = require('node:crypto');
const { copyFileSync, mkdirSync, readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { BANGKOK_INFO_PATH, BANGKOK_DEMO_PROVIDER, normalizeJobText, openJobCatalogue } = require('./adapters/job-catalogue');
const { createMoney } = require('./adapters/money');
const { loadBangkokServices, searchBangkokServices } = require('./adapters/bangkok-services');
const ref = require('./fixtures/reference.json');
const pitch = require('./fixtures/minburi-pitch-demo.json');
Object.assign(ref.facts, pitch.facts);
ref.moneyPrograms.push(...pitch.moneyPrograms);
const config = require('./app-config.sample.json');

const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1–65535');
const root = join(__dirname, '..');
const bangkokServices = loadBangkokServices(join(root, 'docs/entities/database-script/demo/bangkok-services.db'));
const data = join(__dirname, '.data');
const dbFile = process.env.JOB_DB_FILE || join(data, `starter-${port}.db`);
if (!process.env.JOB_DB_FILE) {
  mkdirSync(data, { recursive: true });
  copyFileSync(join(root, 'docs/entities/database-script/demo/catalogue.db'), dbFile);
}
const catalogue = openJobCatalogue(dbFile);
const money = createMoney(ref);
const notice = { ...ref.privacyNotice, purposes: ref.privacyNotice.purposes.filter(p => !p.feature) };
const consents = new Map();
const sourcePages = new Map([BANGKOK_INFO_PATH, '/docs/mockups/opportunity-map.html']
  .map(path => [path, readFileSync(join(root, path))]));
const startedAt = new Date().toISOString();
const publicPaths = new Set(['/v1/health', '/v1/app-config', '/v1/taxonomies', '/v1/privacy/notice', '/v1/money/preview', ...sourcePages.keys()]);
const modes = { real: ['live', 'curated', 'open_data'], mock: ['mock'], all: null };
const districtKey = value => normalizeJobText(value).replace(/^เขต/, '');
const bangkok = new Set(['กรุงเทพมหานคร', 'กรุงเทพฯ', 'กรุงเทพ', 'กทม', 'bangkok'].map(normalizeJobText));

function sourceLink(item, origin) {
  if (item.provenance.provider !== BANGKOK_DEMO_PROVIDER) return item;
  const sourceUrl = new URL(BANGKOK_INFO_PATH, origin);
  sourceUrl.searchParams.set('id', item.id);
  return { ...item, provenance: { ...item.provenance, sourceUrl: sourceUrl.href } };
}

function search(params) {
  const mode = params.get('dataMode') || 'all';
  if (!Object.hasOwn(modes, mode)) return null;
  const group = params.get('group') || 'all';
  const district = districtKey(params.get('district'));
  const districtCode = params.get('districtCode');
  const area = params.get('area');
  const skill = normalizeJobText(params.get('skill'));
  const workMode = params.get('workMode');
  const text = normalizeJobText(params.get('q'));
  return catalogue.all().filter(item => {
    const { location, provenance } = item;
    return !item.suspicious && provenance.linkStatus !== 'broken' &&
      (!provenance.expiresAt || Date.parse(provenance.expiresAt) > Date.now()) &&
      (group === 'all' || item.mapGroup === group) && (!modes[mode] || modes[mode].includes(provenance.dataStatus)) &&
      (area !== 'bangkok' || bangkok.has(normalizeJobText(location.province))) &&
      (!district || districtKey(location.district) === district) &&
      (!districtCode || (location.districtCode != null ? String(location.districtCode) === districtCode : Boolean(district))) &&
      (!workMode || location.workMode === workMode) &&
      (!skill || item.skills.some(value => normalizeJobText(value) === skill)) &&
      (!text || normalizeJobText(`${item.title} ${item.organization || ''}`).includes(text));
  });
}

function districtPins(items) {
  const pins = new Map();
  for (const { location, provenance } of items) {
    if (provenance.provider !== BANGKOK_DEMO_PROVIDER || location.precision !== 'city') continue;
    const { district, lat, lng } = location;
    if (!district || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const pin = pins.get(district) || { district, lat, lng, count: 0 };
    pin.count++;
    pins.set(district, pin);
  }
  return [...pins.values()];
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 32768) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return null; }
}

const server = createServer(async (req, res) => {
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
    res.end(JSON.stringify(body));
  };
  const fail = (status, code, message, extra = {}) => send(status, { status, code, message, retryable: status >= 500, ...extra });
  try {
    const origin = new URL('http://' + (req.headers.host || `127.0.0.1:${port}`)).origin;
    const url = new URL(req.url, origin);
    const path = url.pathname, method = req.method, device = req.headers['x-device-id'];
    const detailId = /^\/v1\/opportunities\/([^/]+)$/.exec(path)?.[1];
    if (!publicPaths.has(path) && !detailId && (typeof device !== 'string' || device.length < 8)) {
      return fail(400, 'MISSING_DEVICE', 'ต้องมี X-Device-Id');
    }
    if (method === 'GET' && path === '/v1/health') return send(200, { status: 'ok', version: '0.16.0-starter',
      commit: process.env.GIT_COMMIT || 'starter', startedAt, ai: { provider: 'unconfigured', agent: 'unimplemented' },
      features: { govConnected: false, demo: true }, sources: catalogue.sources().map(s => ({ provider: s.provider, state: s.state })) });
    if (method === 'GET' && path === '/v1/app-config') return send(200, { ...config, mode: 'demo', noticeVersion: notice.version,
      featureFlags: { ...config.featureFlags, govConnected: false, demo: true } });
    if (method === 'GET' && path === '/v1/taxonomies') return send(200, { ...ref.taxonomies, facts: ref.facts });
    if (method === 'GET' && path === '/v1/privacy/notice') return send(200, notice);
    if (method === 'GET' && path === '/v1/bangkok-services') return send(200, searchBangkokServices(bangkokServices, { id: url.searchParams.get('id'), query: url.searchParams.get('query') }));
    if (path === '/v1/me/consents') {
      if (method === 'GET') {
        const items = consents.get(device) || [];
        return send(200, { current: items.at(-1), noticeVersion: notice.version, needsRenewal: !items.length, items });
      }
      if (method === 'POST') {
        const body = await readJson(req);
        if (!body?.purposes) return fail(400, 'VALIDATION', 'ต้องมี noticeVersion, ageConfirmed และ purposes');
        const fields = [body.noticeVersion !== notice.version && 'noticeVersion', body.ageConfirmed !== true && 'ageConfirmed',
          body.purposes.core !== true && 'purposes.core'].filter(Boolean);
        if (fields.length) return fail(422, 'VALIDATION', 'ยังยืนยันความยินยอมไม่ได้', { missingFields: fields });
        const purposes = Object.fromEntries(notice.purposes.map(({ id }) => [id, body.purposes[id] === true]));
        const consent = { id: randomUUID(), purposes, noticeVersion: notice.version, ageConfirmed: true, at: new Date().toISOString() };
        consents.set(device, [...(consents.get(device) || []), consent]);
        return send(201, consent);
      }
    }
    if (method === 'GET' && path === '/v1/opportunities') {
      const items = search(url.searchParams);
      if (!items) return fail(400, 'VALIDATION', 'dataMode ไม่ถูกต้อง');
      const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('limit'), 10) || 30));
      const cursor = url.searchParams.get('cursor') || '';
      const start = Math.max(0, Number.parseInt(Buffer.from(cursor, 'base64url').toString(), 10) || 0);
      const end = start + limit;
      return send(200, { items: items.slice(start, end).map(item => sourceLink(item, origin)), totalCount: items.length,
        nextCursor: end < items.length ? Buffer.from(String(end)).toString('base64url') : undefined,
        hasMoreMapLocations: items.slice(end).some(item => item.location.coordinateSource === 'database'),
        hiddenSuspicious: 0, districtPins: url.searchParams.get('includeDistrictPins') === 'true' ? districtPins(items) : undefined },
      { 'X-Total-Count': String(items.length) });
    }
    if (method === 'GET' && detailId) {
      const item = catalogue.get(detailId);
      return item ? send(200, sourceLink(item, origin)) : fail(404, 'NOT_FOUND', 'ไม่พบรายการนี้');
    }
    if (method === 'GET' && sourcePages.has(path)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(sourcePages.get(path));
    }
    if (method === 'POST' && path === '/v1/money/preview') {
      const { errors, clean } = money.validateFacts((await readJson(req))?.facts);
      if (errors.length) return fail(422, 'VALIDATION', 'ข้อมูลไม่ถูกต้อง', { missingFields: errors });
      const result = money.list(clean, null), next = result.items.find(item => item.status === 'need' && item.nextQuestion);
      return send(200, { ...result, stored: false, nextQuestion: next ? { ...next.nextQuestion, moneyId: next.id } : undefined });
    }
    return fail(404, 'NOT_FOUND', 'ยังไม่มีเส้นทางนี้ในชุดตั้งต้น');
  } catch (error) {
    console.error(error);
    return fail(500, 'INTERNAL', 'ระบบขัดข้อง');
  }
});
server.once('close', () => catalogue.close());
server.listen(port, '127.0.0.1', () => console.log(`Starter API (DEMO / MOCK) http://127.0.0.1:${port}`));
