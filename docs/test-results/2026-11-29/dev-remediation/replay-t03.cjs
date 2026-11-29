const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { setTimeout: pause } = require('node:timers/promises');
const { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { DatabaseSync } = require('node:sqlite');

const root = path.resolve(__dirname, '../../../..');
const reference = path.join(root, 'docs/entities/database-script/demo/catalogue.db');
const { createServer } = require(path.join(root, 'contracts/mock-server.js'));
const { openJobDatabase } = require(path.join(root, 'contracts/adapters/job-catalogue.js'));
const bytesHash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const district = { area: 'bangkok', districtCode: '1047', district: 'บางนา', group: 'job', dataMode: 'mock', includeDistrictPins: true, catalogue: 'sqlite' };
const device = 't03-synthetic-device';
const key = 't03-fixture-only';
const batchRoute = '/v1/integrations/opportunities/batch';
const prefix = 'T03 fixture';
const reportRoute = id => `/v1/opportunities/${id}/reports`;
const detailRoute = id => `/v1/opportunities/${id}`;
const events = [];
const checks = [];

async function check(id, description, test) {
  const at = events.length;
  try {
    await test();
    checks.push({ id, description, result: 'PASS', events: [at, events.length] });
  } catch (error) {
    checks.push({ id, description, result: 'FAIL', error: error.message, events: [at, events.length] });
  }
}

async function run() {
  const temp = mkdtempSync(path.join(__dirname, 'runtime-http-'));
  const file = path.join(temp, 'catalogue.db');
  const mockFeed = path.join(temp, 'mock-feed.json');
  const hash = bytesHash(reference);
  const servers = new Set();
  const requestedLinks = [];
  const linkStates = { gone: 404, removed: 410, forbidden: 403, method: 405 };
  let base;
  let server;
  let items = [];
  let first;

  function db(action) {
    const database = new DatabaseSync(file, { readOnly: true });
    try { return action(database); } finally { database.close(); }
  }
  const posting = id => db(d => d.prepare('SELECT * FROM job_posting WHERE id = ?').get(id));
  const source = provider => db(d => d.prepare('SELECT * FROM job_source WHERE provider = ?').get(provider));

  async function start() {
    server = createServer({
      jobDbFile: file, appMode: 'demo', demo: true, govConnected: false, live: false, jobs: false,
      aiOptions: { baseUrl: '', apiKey: '' }, aiLogFile: null, retentionDays: 0, integrationKey: key,
      opportunitySearchCatalogue: 'sqlite', mockJobFeedFile: mockFeed,
      store: require(path.join(root, 'contracts/adapters/store.js')).createStore({ file: '' }),
      fetch: async (input, options) => {
        const url = new URL(input);
        if (url.hostname !== 't03-links.invalid') return new Response(null, { status: 403 });
        const name = url.pathname.split('/').at(-1);
        requestedLinks.push({ method: options?.method, name });
        if (name === 'timeout') {
          // Wait for the actual scheduler deadline without a network request.
          await pause(10_000, undefined, { signal: options.signal });
        }
        return new Response(null, { status: linkStates[name] || 200 });
      }
    });
    servers.add(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
    events.push({ event: 'start', base, storage: 'memory', catalogue: 'private reference copy' });
  }

  async function close(service) {
    if (!service?.listening) return;
    const closed = once(service, 'close');
    service.close();
    await closed;
    servers.delete(service);
  }

  async function request(route, { query, method = 'GET', body, who = device, integration = false, select } = {}) {
    const url = new URL(route, base);
    assert.equal(url.origin, base);
    if (query) url.search = new URLSearchParams(query);
    const then = performance.now();
    const response = await fetch(url, {
      method, headers: { 'X-Device-Id': who, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(integration ? { 'X-Api-Key': key } : {}) },
      body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(8000)
    });
    const type = response.headers.get('content-type') || '';
    const content = await response.text();
    const value = type.includes('application/json') && content ? JSON.parse(content) : content;
    const result = { status: response.status, value, type, total: response.headers.get('x-total-count'), ms: +(performance.now() - then).toFixed(2) };
    events.push({ method, path: url.pathname + url.search, status: result.status, ms: result.ms,
      ...(result.total === null ? {} : { totalHeader: result.total }),
      response: select ? select(value, result) : value?.code ? { code: value.code, message: value.message } : undefined });
    return result;
  }

  const summarize = value => ({ totalCount: value.totalCount, nextCursor: value.nextCursor, hiddenSuspicious: value.hiddenSuspicious,
    districtPins: value.districtPins, sourceWarnings: value.sourceWarnings, suggestions: value.suggestions,
    hasMoreMapLocations: value.hasMoreMapLocations, ids: value.items?.map(item => item.id) });
  const evidence = value => ({ id: value.id, title: value.title, category: value.category, district: value.location?.district,
    precision: value.location?.precision, coordinateSource: value.location?.coordinateSource, checkedAt: value.checkedAt,
    provenance: value.provenance, money: value.money, conditions: value.conditions, suspicious: value.suspicious,
    suspiciousReasons: value.suspiciousReasons });
  const recordState = value => ({ id: value?.id, status: value?.status, reviewReason: value?.review_reason,
    version: value?.version, moneyMin: value?.money_min, linkStatus: value?.link_status,
    hasLinkCheckedAt: Boolean(value?.link_checked_at), hiddenByReports: value?.hidden_by_reports,
    previousMoney: value?.prev_snapshot ? JSON.parse(value.prev_snapshot).money_min : undefined });
  const search = (query, select = summarize) => request('/v1/opportunities', { query, select });
  const noMatch = { ...district, q: 'T03-ไม่พบแน่นอน-20261129', onlyMoney: true };
  const listing = (id, fields) => ({ externalId: id, title: `${prefix} ${id}`, organization: 'T03 synthetic employer',
    sourceUrl: `https://t03-links.invalid/${id}`, category: 'job_part', mapGroup: 'job', money: { basis: 'none' },
    location: { precision: 'city', district: 'บางนา', province: 'กรุงเทพมหานคร' }, ...fields });
  const push = (provider, dataStatus, items, integration = true) => request(batchRoute, {
    method: 'POST', integration, body: { provider, dataStatus, items },
    select: value => ({ accepted: value.accepted, rejected: value.rejected, merged: value.merged, code: value.code })
  });

  try {
    copyFileSync(reference, file);
    const database = openJobDatabase(file);
    const rows = database.prepare("SELECT COUNT(*) AS count FROM job_posting WHERE provider = 'mock_bangkok_catalogue'").get().count;
    const register = database.prepare("INSERT INTO job_source (provider, name, kind, direction, attribution, data_status, approved, can_store, can_redisplay) VALUES (?, ?, 'fixture', 'push', ?, ?, ?, ?, ?)");
    for (const [provider, mode, approval] of [['t03_a', 'live', 1], ['t03_b', 'live', 1], ['t03_curated', 'curated', 1], ['t03_denied', 'live', 0]]) {
      register.run(provider, provider, 'T03 synthetic fixture', mode, approval, approval, approval);
    }
    database.close();
    events.push({ event: 'reference', sha256: hash, mockBangkokRows: rows, fixtureProvidersRegisteredWithoutRows: 4 });
    await start();

    await check('T03-02', 'P06 Bangkok district job count and aggregate pin', async () => {
      const result = await search({ ...district, limit: 100 });
      items = result.value.items;
      first = items[0];
      assert.equal(result.status, 200);
      assert.equal(result.total, '60');
      assert.equal(result.value.totalCount, 60);
      assert.equal(items.length, 60);
      assert.ok(items.every(item => item.mapGroup === 'job' && item.location.district === 'บางนา' && item.location.precision === 'city' && !item.location.coordinateSource));
      assert.equal(result.value.districtPins.length, 1);
      const [pin] = result.value.districtPins;
      assert.equal(pin.district, 'บางนา');
      assert.equal(pin.count, 60);
      assert.ok(Number.isFinite(pin.lat) && Number.isFinite(pin.lng));
    });

    await check('T03-03', 'District, category, keyword and pagination', async () => {
      const counts = {};
      for (const category of ['job_full', 'job_part', 'freelance']) {
        const { status, value } = await search({ ...district, category, limit: 100 });
        assert.equal(status, 200);
        assert.ok(value.items.every(item => item.category === category && item.location.district === 'บางนา'));
        assert.equal(value.districtPins[0]?.count, value.totalCount);
        counts[category] = value.totalCount;
        if (category === 'job_full') {
          const title = value.items[0].title;
          const found = await search({ ...district, category, q: title, limit: 100 });
          assert.equal(found.status, 200);
          assert.ok(found.value.items.length && found.value.items.every(item => item.title.includes(title)));
        }
      }
      assert.deepEqual(counts, { job_full: 20, job_part: 20, freelance: 20 });
      const outside = await search({ ...district, district: 'คลองสาน', districtCode: '1018', limit: 1 });
      assert.equal(outside.status, 200);
      assert.equal(outside.value.items[0]?.location.district, 'คลองสาน');
      const ids = [], sizes = [];
      let cursor;
      for (let page = 0; page < 4; page++) {
        const result = await search({ ...district, limit: 17, ...(cursor ? { cursor } : {}) });
        assert.equal(result.status, 200);
        assert.equal(result.value.totalCount, 60);
        assert.equal(result.value.districtPins[0]?.count, 60);
        sizes.push(result.value.items.length);
        ids.push(...result.value.items.map(item => item.id));
        cursor = result.value.nextCursor;
      }
      assert.deepEqual(sizes, [17, 17, 17, 9]);
      assert.equal(cursor, undefined);
      assert.equal(new Set(ids).size, 60);
      if (items.length === 60) assert.deepEqual(ids, items.map(item => item.id));
    });

    await check('T03-04', 'Item-specific API and HTML Info URLs', async () => {
      assert.ok(first && items[1]);
      for (const item of items.slice(0, 2)) {
        const detail = await request(detailRoute(item.id), { select: evidence });
        assert.equal(detail.status, 200);
        assert.equal(detail.value.id, item.id);
        assert.equal(detail.value.title, item.title);
        assert.equal(detail.value.location.district, 'บางนา');
        assert.ok(detail.value.conditions.length);
        const link = new URL(detail.value.provenance.sourceUrl);
        assert.equal(link.origin, base);
        assert.equal(link.pathname, '/docs/mockups/opportunity-info.html');
        assert.equal(link.searchParams.get('id'), item.id);
        const info = await request(link.href, { select: (html, result) => ({ contentType: result.type, demoBadge: html.includes('DEMO / MOCK') }) });
        assert.equal(info.status, 200);
        assert.match(info.type, /^text\/html/);
        assert.match(info.value, /DEMO \/ MOCK/);
      }
      assert.notEqual(items[0].title, items[1].title);
      const missing = await request(detailRoute('t03-does-not-exist'));
      assert.equal(missing.status, 404);
      assert.equal(missing.value.code, 'NOT_FOUND');
    });

    await check('T03-05', 'Demo provenance and freshness fields', async () => {
      const data = (await search({ ...district, limit: 100 })).value;
      assert.equal(data.items.length, 60);
      const flags = data.items.map(item => ({ mock: item.provenance.dataStatus === 'mock' && item.provenance.attribution.includes('DEMO / MOCK'),
        dated: ['updatedAt', 'fetchedAt'].every(key => Number.isFinite(Date.parse(item.provenance[key]))),
        age: Number.isFinite(item.provenance.ageDays), checked: Boolean(item.checkedAt || item.provenance.linkCheckedAt),
        ownLink: new URL(item.provenance.sourceUrl).searchParams.get('id') === item.id }));
      const counts = Object.fromEntries(Object.keys(flags[0]).map(key => [key, flags.filter(flag => flag[key]).length]));
      events.push({ event: 'mock provenance field counts', counts, sample: evidence(data.items[0]) });
      assert.equal(counts.mock, 60);
      assert.equal(counts.dated, 60);
      assert.equal(counts.age, 60);
      assert.equal(counts.ownLink, 60);
    });

    await check('T03-06', 'No match and deliberate widening suggestions', async () => {
      const result = await search(noMatch);
      assert.equal(result.status, 200);
      assert.equal(result.total, '0');
      assert.equal(result.value.totalCount, 0);
      assert.deepEqual(result.value.items, []);
      assert.deepEqual(result.value.districtPins, []);
      const types = result.value.suggestions.map(item => item.type);
      assert.ok(['clear_query', 'all_groups', 'include_unknown_money'].every(type => types.includes(type)));
    });

    await check('T03-07', 'Real mode with the reference dataset and no real jobs', async () => {
      const result = await search({ ...district, dataMode: 'real', limit: 100 });
      assert.equal(result.status, 200);
      assert.deepEqual(result.value.items, []);
      assert.deepEqual(result.value.districtPins, []);
      assert.equal(result.value.totalCount, 0);
      const providers = ['smartjob', 'jobthai', 'jobbkk', 'jobtopgun', 'jobsdb', 'mock_bangkok_catalogue'];
      const pick = value => value.items.filter(item => providers.includes(item.provider));
      const sources = await request('/v1/sources', { select: pick });
      assert.equal(sources.status, 200);
      const real = pick(sources.value).filter(item => item.provider !== 'mock_bangkok_catalogue');
      assert.equal(real.length, 5);
      assert.ok(real.every(item => item.itemCount === 0 && item.websiteUrl?.startsWith('https://')));
      const mock = pick(sources.value).find(item => item.provider === 'mock_bangkok_catalogue');
      assert.equal(mock.itemCount, rows);
    });

    await check('T03-08', 'Invalid source payloads and unauthorized integration', async () => {
      const unauthenticated = await push('t03_a', 'live', [listing('auth-denied')], false);
      assert.equal(unauthenticated.status, 401);
      assert.equal(unauthenticated.value.code, 'UNAUTHORIZED');
      const bad = await push('t03_a', 'live', [
        listing('bad-missing', { title: undefined }), listing('bad-url', { sourceUrl: 'file:///t03-synthetic' }),
        listing('bad-exact', { location: { precision: 'exact' } }), listing('bad-basis', { money: { basis: 'other' } })
      ]);
      assert.equal(bad.status, 200);
      assert.equal(bad.value.accepted, 0);
      assert.deepEqual(bad.value.rejected.map(item => item.index), [0, 1, 2, 3]);
      assert.ok(bad.value.rejected.every(item => item.reason));
      assert.equal(db(d => d.prepare("SELECT COUNT(*) AS count FROM job_posting WHERE provider = 't03_a'").get().count), 0);
      const denied = await push('t03_denied', 'live', [listing('denied')]);
      assert.equal(denied.status, 422);
      assert.equal(posting('t03_denied_denied'), undefined);
    });

    await check('T03-09', 'Suspicious job filtering and unavailable salary', async () => {
      const item = listing('suspicious', { conditions: ['โอนมัดจำก่อนเริ่มงาน', 'ขอรหัส OTP'] });
      assert.equal((await push('t03_a', 'live', [item])).value.accepted, 1);
      const hidden = await search({ ...district, dataMode: 'real', q: item.title });
      assert.equal(hidden.value.totalCount, 0);
      assert.equal(hidden.value.hiddenSuspicious, 1);
      const shown = await search({ ...district, dataMode: 'real', q: item.title, showSuspicious: true }, value => value.items.map(evidence));
      assert.equal(shown.value.items.length, 1);
      assert.ok(shown.value.items[0].suspicious);
      assert.deepEqual(shown.value.items[0].suspiciousReasons, ['ขอให้โอนเงินก่อน', 'ขอข้อมูลลับ']);
      assert.deepEqual(shown.value.items[0].money, { basis: 'none' });
      const row = posting('t03_a_suspicious');
      assert.equal(row.money_min, null);
      assert.equal(row.money_max, null);
    });

    await check('T03-10', 'Discard or reject a personal email in listing text', async () => {
      const email = 'personal@example.invalid';
      const item = listing('personal', { conditions: ['ติดต่อบุคคล ' + email] });
      const result = await push('t03_a', 'live', [item]);
      const entry = posting('t03_a_personal');
      const info = await request(detailRoute('t03_a_personal'), { select: value => ({ containsSyntheticEmail: value.conditions?.some(text => text.includes(email)) }) });
      const stored = Boolean(entry?.conditions.includes(email));
      events.push({ event: 'PII check', accepted: result.value.accepted, persistedSyntheticEmail: stored, detailStatus: info.status });
      assert.equal(stored, false, 'synthetic personal email persisted in job_posting.conditions');
      assert.equal(Boolean(info.value.conditions?.some(text => text.includes(email))), false);
      assert.match(info.value.conditions.join(' '), /\[ปิดบังอีเมล\]/);
      assert.equal(info.value.provenance.sourceUrl, item.sourceUrl);

      const officialRoute = { type: 'email', label: 'ฝ่ายบริการองค์กรจำลอง', destination: 'support@agency.example.invalid' };
      const official = listing('official-contact', { category: 'grant', mapGroup: 'money', contacts: [officialRoute] });
      assert.equal((await push('t03_official_contact', 'curated', [official])).value.accepted, 1);
      const publicContact = await request(detailRoute('t03_official_contact_official-contact'), { select: value => value.contacts });
      assert.deepEqual(publicContact.value.contacts, [officialRoute]);
    });

    await check('T03-11', 'SQLite live links reflect fixture 404 and 410', async () => {
      assert.equal((await push('t03_a', 'live', ['gone', 'removed', 'forbidden', 'method', 'timeout'].map(id => listing(id)))).value.accepted, 5);
      const control = await push('t03_link_control', 'curated', [listing('control', {
        category: 'grant', mapGroup: 'money', sourceUrl: 'https://t03-links.invalid/control'
      })]);
      assert.equal(control.value.accepted, 1);
      const before = requestedLinks.length;
      const run = await server.ports.jobs.run('link_check', { limit: 300 });
      const links = requestedLinks.slice(before);
      const after = await Promise.all(['gone', 'removed'].map(id => request(detailRoute('t03_a_' + id), { select: evidence })));
      const list = await search({ ...district, dataMode: 'real', q: prefix, limit: 100 });
      events.push({ event: 'SQLite link-check', run, fixtureRequests: links,
        sqlite: ['gone', 'removed', 'forbidden', 'method', 'timeout'].map(name => recordState(posting('t03_a_' + name))) });
      assert.ok(links.some(link => link.method === 'HEAD' && link.name === 'control'));
      assert.deepEqual(after.map(result => result.value.provenance?.linkStatus), ['broken', 'broken']);
      assert.ok(!list.value.items.some(item => ['t03_a_gone', 't03_a_removed'].includes(item.id)));
    });

    await check('T03-12', 'SQLite live links reflect fixture 403, 405 and timeout', async () => {
      const list = await search({ ...district, dataMode: 'real', q: prefix, limit: 100 });
      const expected = ['forbidden', 'method', 'timeout'];
      const observed = expected.map(name => recordState(posting('t03_a_' + name)));
      events.push({ event: 'unverified sources', observed });
      assert.ok(expected.every(name => list.value.items.some(item => item.id === 't03_a_' + name)));
      assert.ok(observed.every(entry => entry.linkStatus === 'unknown'));
      assert.ok(expected.every(name => requestedLinks.some(link => link.name === name)) && observed.every(entry => entry.hasLinkCheckedAt),
        'SQLite records stayed at the default unknown status and fixture provider was never called');
    });

    await check('T03-13', 'Identical titles and employers with different URLs remain distinct', async () => {
      const title = `${prefix} dedup same title`;
      const a = [listing('dedup-a1', { title }), listing('dedup-a2', { title })];
      const b = listing('dedup-other-url', { title });
      assert.equal((await push('t03_a', 'live', a)).value.accepted, 2);
      const original = await search({ ...district, dataMode: 'real', q: title });
      assert.equal(original.value.totalCount, 2);
      const other = await push('t03_b', 'live', [b]);
      const after = await search({ ...district, dataMode: 'real', q: title });
      const exists = Boolean(posting('t03_b_dedup-other-url'));
      events.push({ event: 'dedup by title and employer', persistedSecondProvider: exists, visibleCount: after.value.totalCount });
      assert.equal(other.value.accepted, 1);
      assert.equal(other.value.merged.length, 0);
      assert.equal(exists, true);
      assert.equal(after.value.totalCount, 3);
    });

    await check('T03-25', 'Same URL is collapsed across providers and retains both sources', async () => {
      const primary = listing('same-url-primary');
      const second = listing('same-url-second', { title: primary.title, sourceUrl: primary.sourceUrl });
      assert.equal((await push('t03_a', 'live', [primary])).value.accepted, 1);
      const response = await push('t03_b', 'live', [second]);
      const list = await search({ ...district, dataMode: 'real', q: primary.title }, value => value.items.map(evidence));
      assert.equal(response.value.merged[0]?.existingId, 't03_a_same-url-primary');
      assert.equal(list.value.items.length, 1);
      assert.equal(list.value.items[0].id, 't03_a_same-url-primary');
      assert.deepEqual(list.value.items[0].provenance.sourceLinks.map(link => link.provider), ['t03_a', 't03_b']);
      assert.ok(posting('t03_b_same-url-second'));
    });

    await check('T03-14', 'New, identical, changed, webhook-closed and expired live jobs', async () => {
      const job = listing('lifecycle', { money: { basis: 'listing', min: 400, max: 600, unit: 'บาท/วัน' } });
      await push('t03_a', 'live', [job]);
      const firstRow = posting('t03_a_lifecycle'), firstSource = source('t03_a');
      await push('t03_a', 'live', [job]);
      const replayed = posting('t03_a_lifecycle'), replaySource = source('t03_a');
      await push('t03_a', 'live', [{ ...job, money: { ...job.money, min: 450 } }, listing('expired', { expiresAt: '2020-01-01' })]);
      const changed = posting('t03_a_lifecycle'), changedSource = source('t03_a');
      const expired = posting('t03_a_expired');
      const webhook = await request('/v1/integrations/webhooks/t03_a', { method: 'POST', integration: true,
        body: { event: 'opportunity.closed', externalId: job.externalId } });
      const closed = posting('t03_a_lifecycle');
      const visibility = await search({ ...district, dataMode: 'real', q: prefix, limit: 100 });
      const sameVersion = replayed.version === firstRow.version;
      const hashChanged = changed.content_hash !== firstRow.content_hash;
      const seenCurrent = [firstRow, replayed, changed].every((entry, i) => entry.seen_run_id === [firstSource, replaySource, changedSource][i].last_run_id);
      const anyNewRun = replayed.seen_run_id !== firstRow.seen_run_id;
      const statistics = [firstSource, replaySource, changedSource].map(entry => JSON.parse(entry.last_run_stat));
      events.push({ event: 'live lifecycle', first: recordState(firstRow), replayed: recordState(replayed), changed: recordState(changed),
        expired: recordState(expired), closed: recordState(closed), sameVersion, hashChanged, seenCurrent, anyNewRun, statistics });
      assert.equal(firstRow.status, 'active');
      assert.equal(firstRow.version, 1);
      assert.ok(seenCurrent && anyNewRun && sameVersion && hashChanged);
      assert.deepEqual(statistics.map(entry => [entry.new, entry.unchanged, entry.changed]), [[1, 0, 0], [0, 1, 0], [1, 0, 1]]);
      assert.equal(changed.version, 2);
      assert.equal(changed.money_min, 450);
      assert.equal(JSON.parse(changed.prev_snapshot).money_min, 400);
      assert.equal(webhook.status, 202);
      assert.equal(closed.status, 'closed');
      assert.equal(expired.status, 'expired');
      assert.ok(!visibility.value.items.some(item => [closed.id, expired.id].includes(item.id)));
    });

    await check('T03-15', 'Curated new posting enters review with reason new', async () => {
      const item = listing('new-curated', { money: { basis: 'listing', min: 400, max: 600, unit: 'บาท/วัน' } });
      const result = await push('t03_curated', 'curated', [item]);
      const row = posting('t03_curated_new-curated');
      const found = await search({ ...district, dataMode: 'real', q: item.title });
      events.push({ event: 'curated new review', database: recordState(row) });
      assert.equal(result.value.accepted, 1);
      assert.equal(row.status, 'needs_review');
      assert.equal(row.review_reason, 'new');
      assert.equal(found.value.totalCount, 0);
    });

    await check('T03-16', 'An active curated posting keeps serving the prior approved values until review', async () => {
      const item = listing('new-curated', { money: { basis: 'listing', min: 450, max: 600, unit: 'บาท/วัน' } });
      const writable = openJobDatabase(file);
      try {
        // Establish the already-reviewed starting state. This is fixture setup, not an approval test.
        writable.prepare("UPDATE job_posting SET status = 'active', review_reason = NULL WHERE id = ?").run('t03_curated_new-curated');
      } finally { writable.close(); }
      const before = await search({ ...district, dataMode: 'real', q: item.title }, value => value.items.map(evidence));
      assert.equal(before.value.items[0]?.money.min, 400);
      await push('t03_curated', 'curated', [item]);
      const found = await search({ ...district, dataMode: 'real', q: item.title }, value => value.items.map(evidence));
      const row = posting('t03_curated_new-curated');
      events.push({ event: 'curated revised review', database: recordState(row), visibleBefore: before.value.totalCount, visibleAfter: found.value.totalCount });
      assert.equal(row.status, 'needs_review');
      assert.equal(row.review_reason, 'changed');
      assert.equal(found.value.items[0]?.money.min, 400, 'the previous approved posting disappeared from normal search');
      const id = 't03_curated_new-curated';
      const originalUrl = found.value.items[0].provenance.sourceUrl;
      const read = () => request(detailRoute(id), { select: evidence });
      assert.equal((await read()).value.money.min, 400);
      await push('t03_curated', 'curated', [{ ...item, title: item.title + ' draft',
        sourceUrl: 'https://t03-links.invalid/pending-url', money: { ...item.money, min: 500 } }]);
      const second = posting(id);
      assert.deepEqual([second.status, second.review_reason, second.money_min, JSON.parse(second.prev_snapshot).money_min],
        ['needs_review', 'changed', 500, 400]);
      events.push({ event: 'curated pending update', database: recordState(second) });
      await close(server);
      await start();
      const restarted = await read();
      assert.equal(restarted.status, 200);
      assert.equal(restarted.value.title, item.title);
      assert.equal(restarted.value.money.min, 400);
      assert.equal(restarted.value.provenance.sourceUrl, originalUrl);
      const afterRestart = await search({ ...district, dataMode: 'real', q: item.title }, value => value.items.map(evidence));
      assert.deepEqual(afterRestart.value.items.map(x => x.money.min), [400]);
      assert.equal((await search({ ...district, dataMode: 'real', q: item.title + ' draft' })).value.totalCount, 0);

      const requestedUrls = [];
      const approvedLinkRun = await server.ports.jobs.run('link_check', { fetch: async (url, options) => {
        if (url === originalUrl || url.includes('/pending-url')) requestedUrls.push({ url, method: options.method });
        return new Response(null, { status: 200 });
      } });
      assert.deepEqual(requestedUrls, [{ url: originalUrl, method: 'HEAD' }]);
      const approvedLink = await read();
      assert.equal(approvedLink.value.provenance.linkStatus, 'ok');
      assert.ok(approvedLink.value.provenance.linkCheckedAt);
      events.push({ event: 'link check during review', run: approvedLinkRun, requestedUrls });

      for (const name of ['new-pending', 'expired-pending', 'suspended-pending']) {
        const pending = listing(name);
        await push('t03_curated', 'curated', [pending]);
        if (name !== 'new-pending') {
          const db = openJobDatabase(file);
          try {
            db.prepare('UPDATE job_posting SET status = ?, review_reason = NULL, expires_at = ? WHERE id = ?')
              .run('active', name === 'expired-pending' ? '2020-01-01' : null, 't03_curated_' + name);
            if (name === 'suspended-pending') db.prepare('UPDATE job_posting SET hidden_by_reports = 1 WHERE id = ?').run('t03_curated_' + name);
          } finally { db.close(); }
        }
        await push('t03_curated', 'curated', [{ ...pending, conditions: ['ฉบับแก้ไข'], sourceUrl: pending.sourceUrl + '-draft' }]);
        assert.equal((await request(detailRoute('t03_curated_' + name))).status, 404);
        assert.equal((await search({ ...district, dataMode: 'real', q: pending.title, showSuspicious: true })).value.totalCount, 0);
      }

      assert.equal((await request('/v1/integrations/webhooks/t03_curated', { method: 'POST', integration: true,
        body: { event: 'opportunity.closed', externalId: item.externalId } })).status, 202);
      assert.equal((await read()).status, 404);
      assert.equal((await search({ ...district, dataMode: 'real', q: item.title })).value.totalCount, 0);
    });

    await check('T03-17', 'Report threshold, status codes, hash, persistence and restart', async () => {
      const item = listing('reportable');
      await push('t03_a', 'live', [item]);
      const id = 't03_a_reportable';
      const report = (who, reason = 'suspicious', target = id) => request(reportRoute(target), { method: 'POST', who, body: { reason } });
      assert.equal((await report(device, 'invalid-reason')).status, 400);
      assert.equal((await report(device, 'suspicious', 't03-missing')).status, 404);
      for (let i = 0; i < 3; i++) assert.equal((await report(device)).status, 202);
      const afterOne = posting(id);
      assert.equal((await report(device + '-2')).status, 202);
      assert.equal((await report(device + '-3')).status, 202);
      const afterThree = posting(id);
      const hashes = db(d => d.prepare('SELECT device_hash FROM job_report WHERE job_id = ?').all(id)).map(entry => entry.device_hash);
      const hashFormat = hashes.every(hash => /^[a-f0-9]{12}$/.test(hash) && ![device, device + '-2', device + '-3'].includes(hash));
      await push('t03_a', 'live', [item]);
      const afterUpsert = posting(id);
      await close(server);
      await start();
      const afterRestart = await request(detailRoute(id), { select: evidence });
      const visible = await search({ ...district, dataMode: 'real', q: item.title });
      events.push({ event: 'report persistence', reportCount: hashes.length, distinctHashes: new Set(hashes).size, hashFormat,
        afterOne: recordState(afterOne), afterThree: recordState(afterThree), afterUpsert: recordState(afterUpsert), afterRestart: recordState(posting(id)) });
      assert.equal(afterOne.hidden_by_reports, 0);
      assert.equal(afterThree.hidden_by_reports, 1);
      assert.ok(afterThree.suspicious && JSON.parse(afterThree.suspicious_reasons).length);
      assert.equal(hashes.length, 5);
      assert.equal(new Set(hashes).size, 3);
      assert.ok(hashFormat);
      assert.equal(afterUpsert.hidden_by_reports, 1);
      assert.equal(afterRestart.value.suspicious, true);
      assert.equal(visible.value.hiddenSuspicious, 1);
      assert.equal(visible.value.totalCount, 0);
    });

    await check('T03-18', 'Literal punctuation does not change the database, and 100-row response timings', async () => {
      const all = { area: 'bangkok', districtCode: '1047', district: 'บางนา', dataMode: 'mock', catalogue: 'sqlite', group: 'job', limit: 100 };
      const count = db(d => d.prepare('SELECT COUNT(*) AS count FROM job_posting').get().count);
      const probe = await search({ ...all, q: "QA 'apostrophe' 50%_literal" });
      assert.equal(probe.status, 200);
      assert.equal(probe.value.totalCount, 0);
      const after = db(d => d.prepare('SELECT COUNT(*) AS count FROM job_posting').get().count);
      assert.equal(count, after);
      const timings = [];
      for (let i = 0; i < 7; i++) {
        const result = await search({ ...all, group: 'all' }, value => ({ totalCount: value.totalCount, returned: value.items?.length }));
        assert.equal(result.status, 200);
        assert.ok(result.value.items.length >= 75);
        timings.push(result.ms);
      }
      const measured = timings.slice(1).sort((a, b) => a - b);
      events.push({ event: 'local HTTP elapsed ms including response read', cold: timings[0], measured, median: (measured[2] + measured[3]) / 2, rowCountUnchanged: count === after });
    });

    await check('T03-19', 'Successful mock source, invalid/empty refresh and retained last valid listings', async () => {
      const provider = 'mock_doe';
      const feedItems = Array.from({ length: 4 }, (_, index) => ({ ...listing('refresh-' + index), provider, updatedAt: '2025-01-01' }));
      const writeFeed = values => writeFileSync(mockFeed, JSON.stringify({ items: values }));
      async function refresh(matches) {
        const started = await request('/v1/sources/mock_doe/refresh', { method: 'POST' });
        assert.equal(started.status, 202);
        for (let i = 0; i < 100; i++) {
          const row = source(provider);
          if (row && matches(row)) return row;
          await pause(20);
        }
        throw new Error('test did not observe the source finish refresh');
      }
      const list = () => search({ ...district, q: `${prefix} refresh-`, limit: 100 }, value => ({ ...summarize(value), sample: value.items?.[0] && evidence(value.items[0]) }));
      writeFeed(feedItems);
      const good = await refresh(row => row.state === 'ok');
      const before = await list();
      assert.equal(before.value.totalCount, 4);
      assert.ok(before.value.items.every(item => item.provenance.ageDays > 30 && item.provenance.dataStatus === 'mock'));
      writeFeed(feedItems.slice(1));
      const smaller = await refresh(row => row.state === 'ok' && row.last_run_id !== good.last_run_id);
      const missing = posting('mock_doe_refresh-0');
      const now = await list();
      assert.equal(now.value.totalCount, 3);
      assert.equal(missing.status, 'needs_review');
      assert.equal(missing.review_reason, 'missing');
      assert.equal(JSON.parse(smaller.last_run_stat).missing, 1);
      writeFileSync(mockFeed, '{ invalid fixture');
      const invalid = await refresh(row => row.state === 'failed');
      const stale = await list();
      writeFeed([]);
      const empty = await refresh(row => row.state === 'failed' && row.error !== invalid.error);
      const last = await list();
      const unchangedRun = [invalid, empty].every(row => row.last_run_id === smaller.last_run_id);
      const sourceResponse = await request('/v1/sources', { select: value => value.items.find(item => item.provider === provider) });
      events.push({ event: 'refresh state', lastGoodStats: JSON.parse(smaller.last_run_stat), missing: recordState(missing),
        invalid: { state: invalid.state, error: invalid.error }, empty: { state: empty.state, error: empty.error }, unchangedRun });
      assert.ok(unchangedRun && invalid.error && empty.error);
      assert.deepEqual(stale.value.items.map(item => item.id), now.value.items.map(item => item.id));
      assert.deepEqual(last.value.items.map(item => item.id), now.value.items.map(item => item.id));
      assert.ok(stale.value.sourceWarnings.includes(provider) && last.value.sourceWarnings.includes(provider));
      assert.equal(sourceResponse.value.items.find(item => item.provider === provider).state, 'failed');
    });

    await check('T03-29', 'Radius filters exact rows and aggregate map pins stay separate', async () => {
      const title = `${prefix} location precision`;
      const city = listing('precision-city', { title });
      const exact = listing('precision-exact', { title, location: { ...city.location, precision: 'exact', workMode: 'onsite', lat: 13.667, lng: 100.607 } });
      const pushed = await push('t03_a', 'live', [city, exact]);
      assert.equal(pushed.value.accepted, 2);
      const origin = { catalogue: 'sqlite', group: 'job', q: title, dataMode: 'real', radiusKm: 1, includeDistrictPins: true };
      const far = await search({ ...origin, lat: 13.712, lng: 100.607 });
      assert.deepEqual(far.value.items.map(item => item.id), ['t03_a_precision-city']);
      const close = await search({ ...origin, lat: 13.667, lng: 100.607 }, value => ({ pins: value.districtPins, items: value.items.map(evidence) }));
      assert.equal(close.value.items.length, 2);
      assert.equal(close.value.items.find(item => item.id === 't03_a_precision-exact').location.coordinateSource, 'database');
      assert.deepEqual(close.value.districtPins, []);
      const mixed = await search({ ...district, dataMode: 'all', limit: 100 }, value => ({ totalCount: value.totalCount, pins: value.districtPins,
        exact: value.items.filter(item => item.location.coordinateSource === 'database').map(evidence) }));
      assert.equal(mixed.value.districtPins[0].count, 60);
      assert.ok(mixed.value.items.some(item => item.id === 't03_a_precision-exact' && item.location.coordinateSource === 'database'));
    });
  } finally {
    await Promise.all([...servers].map(close));
    events.push({ event: 'reference unchanged at end', originalSha256: hash, finalSha256: bytesHash(reference) });
    rmSync(temp, { recursive: true, force: true });
  }
}

(async () => {
  let fatal;
  try { await run(); } catch (error) { fatal = error.stack; }
  const exit = fatal ? 2 : checks.some(caseResult => caseResult.result === 'FAIL') ? 1 : 0;
  const result = { command: 'node docs/test-results/2026-11-29/dev-remediation/replay-t03.cjs', node: process.version, exit, fatal, checks, events };
  writeFileSync(path.join(__dirname, 'evidence/targeted-http.json'), JSON.stringify(result, null, 2) + '\n');
  for (const { id, result, error } of checks) console.log(`${result} ${id}${error ? ' ' + error : ''}`);
  if (fatal) console.error(fatal);
  console.log('Process exit code ' + exit);
  process.exitCode = exit;
})();
