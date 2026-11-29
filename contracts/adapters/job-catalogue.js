const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');

const REPORT_HIDE_REASON = 'ผู้ใช้หลายคนแจ้งว่าน่าสงสัย ซ่อนไว้รอทีมตรวจ';
const BANGKOK_DEMO_PROVIDER = 'mock_bangkok_catalogue';
const BANGKOK_INFO_PATH = '/docs/mockups/opportunity-info.html';
const normalizeJobText = value => String(value || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
const jobDedupKey = ({ title, organization }) => normalizeJobText(title) + '|' + normalizeJobText(organization);
const reviewScamSignals = (rules, text) => rules.filter(rule => new RegExp(rule.pattern).test(text)).map(rule => rule.reason);
const enabledSource = "(s.data_status = 'mock' OR (s.approved = 1 AND s.can_store = 1 AND s.can_redisplay = 1))";
// Free-form job text has no way to verify that a contact belongs to an organization.
const redactJobText = text => text == null ? text
  : text.replace(/[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)+/gu, '[ปิดบังอีเมล]')
    .replace(/(?<!\d)(?:\+66[ .-]?|0)[1-9](?:[ .-]?\d){7,8}(?![ .-]?\d)/g, '[ปิดบังเบอร์โทร]');

function listingKey(sourceUrl, dataStatus) {
  const url = URL.parse(sourceUrl);
  if (!url) return null;
  url.hash = '';
  // Keep all query parameters. They may contain a requisition or branch ID.
  return (dataStatus === 'mock' ? 'mock:' : 'real:') + url.href;
}

function collapseJobListings(items) {
  const groups = new Map();
  for (const item of items) {
    if (item.mapGroup !== 'job') continue;
    const { provider, sourceUrl, dataStatus } = item.provenance;
    const key = listingKey(sourceUrl, dataStatus);
    if (!key) continue;
    let group = groups.get(key);
    if (!group) groups.set(key, group = new Map());
    if (!group.has(provider)) group.set(provider, { item, provider, sourceUrl });
  }
  const grouped = new Map();
  for (const group of groups.values()) {
    if (group.size < 2) continue;
    const [first, ...duplicates] = group.values();
    grouped.set(first.item.id, {
      ...first.item,
      provenance: { ...first.item.provenance, sourceLinks: [...group.values()].map(({ provider, sourceUrl }) => ({ provider, sourceUrl })) }
    });
    for (const { item } of duplicates) grouped.set(item.id, null);
  }
  return items.map(item => grouped.has(item.id) ? grouped.get(item.id) : item).filter(Boolean);
}

function openJobDatabase(file, prepare = db => db) {
  const entry = statSync(file, { throwIfNoEntry: false });
  if (!entry) throw new Error('JOB_DB_FILE: SQLite job catalogue does not exist: ' + file);
  if (!entry.isFile()) throw new Error('JOB_DB_FILE: invalid SQLite job catalogue path (expected a file): ' + file);
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000');
    const hasWorkMode = () => db.prepare("SELECT name FROM pragma_table_info('job_posting') WHERE name = 'work_mode'").get();
    if (hasWorkMode()) return prepare(db);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasWorkMode()) {
        db.exec(readFileSync(join(__dirname, '../../docs/entities/database-script/002_job_location_filters.sql'), 'utf8'));
      }
      // Preparing the catalogue checks the schema before committing the existing migration.
      const result = prepare(db);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } catch (error) {
    db.close();
    if (error.code !== 'ERR_SQLITE_ERROR') throw error;
    const sqliteCode = error.errcode & 0xff;
    let reason = 'cannot open';
    if (sqliteCode === 11 || sqliteCode === 26) reason = 'invalid'; // SQLITE_CORRUPT, SQLITE_NOTADB
    else if (/no such (?:table|column)/i.test(error.message)) reason = 'incompatible';
    throw new Error(`JOB_DB_FILE: ${reason} SQLite job catalogue (${file}): ${error.message}`, { cause: error });
  }
}

function approvedJobSnapshot(row) {
  while (row?.status === 'needs_review' && row.review_reason === 'changed' && row.prev_snapshot) {
    row = JSON.parse(row.prev_snapshot);
    if (row?.status === 'active') {
      const { prev_snapshot, ...approved } = row;
      return approved;
    }
  }
  return null;
}

function publishedJob(row, now) {
  if (row?.status === 'active') return row;
  if (!row || row.hidden_by_reports) return null;
  const approved = approvedJobSnapshot(row);
  if (!approved || (approved.expires_at && approved.expires_at <= now)) return null;
  return { ...approved, data_status: row.data_status, attribution: row.attribution };
}

// SQLite stores nullable fields as NULL, while the API omits absent optional fields.
function toOpportunity(row) {
  const remote = row.work_mode === 'remote' || row.provider === 'jobicy';
  const exact = row.loc_precision === 'exact' && !remote && row.data_status !== 'mock'
    && Number.isFinite(row.lat) && Math.abs(row.lat) <= 90
    && Number.isFinite(row.lng) && Math.abs(row.lng) <= 180;
  return {
    id: row.id,
    title: redactJobText(row.title),
    organization: redactJobText(row.organization) ?? undefined,
    status: row.status === 'active' ? undefined : row.status,
    category: row.category,
    mapGroup: row.map_group,
    location: {
      precision: row.loc_precision,
      text: redactJobText(row.loc_text) ?? undefined,
      province: row.province ?? undefined,
      district: row.district ?? undefined,
      workMode: row.work_mode ?? (row.provider === 'jobicy' ? 'remote' : undefined),
      isRemote: remote ? true : undefined,
      lat: row.lat ?? undefined,
      lng: row.lng ?? undefined,
      coordinateSource: exact ? 'database' : undefined
    },
    money: {
      basis: row.money_basis,
      min: row.money_min ?? undefined,
      max: row.money_max ?? undefined,
      unit: row.money_unit ?? undefined,
      knownText: redactJobText(row.money_known_text) ?? undefined
    },
    conditions: JSON.parse(row.conditions).map(redactJobText),
    provenance: {
      provider: row.provider,
      dataStatus: row.data_status,
      sourceUrl: row.source_url,
      postedAt: row.posted_at ?? undefined,
      updatedAt: row.updated_at ?? undefined,
      expiresAt: row.expires_at ?? undefined,
      fetchedAt: row.fetched_at,
      attribution: row.attribution,
      linkStatus: row.link_status,
      linkCheckedAt: row.link_checked_at ?? undefined
    },
    suspicious: Boolean(row.suspicious),
    suspiciousReasons: JSON.parse(row.suspicious_reasons),
    checklistTemplateId: row.category,
    skills: JSON.parse(row.skills).map(redactJobText),
    forOlder: Boolean(row.for_older)
  };
}

function openJobCatalogue(file, { includeBangkokDemo = true } = {}) {
  return openJobDatabase(file, db => {
    const isBangkokDemo = "(s.provider = '" + BANGKOK_DEMO_PROVIDER + "' AND s.data_status = 'mock')";
    const visibleSources = enabledSource + (includeBangkokDemo ? '' : ' AND NOT ' + isBangkokDemo);
    const visibleGroup = "(p.map_group = 'job'" + (includeBangkokDemo ? ' OR ' + isBangkokDemo : '') + ')';
    const visibleListings = "FROM job_posting p JOIN job_source s ON s.provider = p.provider"
      + " WHERE " + visibleSources + " AND " + visibleGroup;
    const active = " AND p.status = 'active'";
    const pending = "s.data_status = 'curated' AND p.status = 'needs_review' AND p.review_reason = 'changed'"
      + ' AND p.prev_snapshot IS NOT NULL AND p.hidden_by_reports = 0';
    const published = visibleListings + ' AND (p.status = \'active\' OR (' + pending + '))';
    const postingFields = `p.id, p.provider, p.title, p.organization, p.status, p.category, p.map_group,
      p.loc_precision, p.loc_text, p.province, p.district, p.work_mode, p.lat, p.lng,
      p.money_basis, p.money_min, p.money_max, p.money_unit, p.money_known_text, p.conditions,
      p.source_url, p.posted_at, p.updated_at, p.expires_at, p.fetched_at, p.link_status, p.link_checked_at,
      p.suspicious, p.suspicious_reasons, p.skills, p.for_older, p.review_reason, p.prev_snapshot, p.hidden_by_reports`;
    const selectPosting = `SELECT ${postingFields}, s.data_status, s.attribution `;
    const selectJobs = selectPosting + published;
    const list = db.prepare(selectJobs + ' ORDER BY p.rowid');
    const get = db.prepare(selectJobs + ' AND p.id = ?');
    const activeLinkCandidates = db.prepare('SELECT p.id, p.source_url AS url, p.link_checked_at AS checkedAt ' + visibleListings + active
      + " AND s.data_status <> 'mock' AND (p.expires_at IS NULL OR p.expires_at > ?) ORDER BY p.link_checked_at, p.rowid LIMIT ?");
    const pendingLinkCandidates = db.prepare('SELECT p.*, s.data_status, s.attribution ' + visibleListings + ' AND ' + pending);
    const recordLinkCheck = db.prepare('UPDATE job_posting SET link_status = ?, link_checked_at = ? WHERE id = ? AND source_url = ?'
      + " AND status = 'active' AND (link_checked_at IS NULL OR link_checked_at <= ?)");
    const recordApprovedLinkCheck = db.prepare('UPDATE job_posting SET prev_snapshot = ?,'
      + ' link_status = CASE WHEN source_url = ? THEN ? ELSE link_status END,'
      + ' link_checked_at = CASE WHEN source_url = ? THEN ? ELSE link_checked_at END'
      + " WHERE id = ? AND status = 'needs_review' AND review_reason = 'changed' AND prev_snapshot = ?");
    const getClosed = db.prepare(selectPosting + "FROM job_posting p JOIN job_source s ON s.provider = p.provider"
      + " WHERE " + visibleSources + " AND " + visibleGroup + " AND p.status IN ('closed', 'expired') AND p.id = ?");
    const duplicate = db.prepare('SELECT p.id ' + visibleListings + active
      + " AND NOT " + isBangkokDemo + " AND p.dedup_key = ? AND p.provider <> ? ORDER BY p.rowid LIMIT 1");
    const sources = db.prepare(
      "SELECT s.provider, s.name, s.kind, s.direction, s.attribution, s.state,"
      + " s.last_fetched_at, s.error, COUNT(p.id) AS item_count"
      + " FROM job_source s LEFT JOIN job_posting p ON p.provider = s.provider AND " + visibleGroup
      + " WHERE " + visibleSources + " GROUP BY s.provider ORDER BY s.rowid"
    );
    const insertReport = db.prepare('INSERT INTO job_report (job_id, device_hash, reason, note, at)'
      + ' SELECT p.id, ?, ?, ?, ? ' + published + ' AND p.id = ?');
    const hideReportedJob = db.prepare(
      "UPDATE job_posting SET hidden_by_reports = 1, suspicious = 1,"
      + " suspicious_reasons = json_insert(suspicious_reasons, '$[#]', ?)"
      + " WHERE id = ? AND hidden_by_reports = 0 AND"
      + " (SELECT COUNT(DISTINCT device_hash) FROM job_report WHERE job_id = ? AND reason = 'suspicious') >= ?"
    );

    return {
      all() {
        const now = new Date().toISOString();
        return list.all().map(row => publishedJob(row, now)).filter(Boolean).map(toOpportunity);
      },
      linksToCheck(now, limit) {
        const candidates = activeLinkCandidates.all(now, limit);
        for (const row of pendingLinkCandidates.all()) {
          const approved = publishedJob(row, now);
          if (approved) candidates.push({ id: row.id, url: approved.source_url, checkedAt: approved.link_checked_at, snapshot: row.prev_snapshot });
        }
        return candidates;
      },
      recordLinkCheck({ id, url, snapshot }, status, checkedAt, startedAt) {
        if (!snapshot) return recordLinkCheck.run(status, checkedAt, id, url, startedAt);
        const approved = approvedJobSnapshot({ status: 'needs_review', review_reason: 'changed', prev_snapshot: snapshot });
        const updated = { ...approved, link_status: status, link_checked_at: checkedAt };
        return recordApprovedLinkCheck.run(JSON.stringify(updated), url, status, url, checkedAt, id, snapshot);
      },
      get(id) {
        if (id == null) return undefined;
        const row = publishedJob(get.get(id), new Date().toISOString());
        return row && toOpportunity(row);
      },
      getClosed(id) {
        const row = getClosed.get(id);
        return row && toOpportunity(row);
      },
      findDuplicate: (key, provider) => duplicate.get(key, provider),
      providers: () => db.prepare('SELECT provider FROM job_source').all().map(row => row.provider),
      source: provider => readJobSource(db, provider),
      sources: () => sources.all().map(row => ({
        provider: row.provider, name: row.name, kind: row.kind, direction: row.direction, attribution: row.attribution,
        state: row.state, itemCount: row.item_count, lastFetchedAt: row.last_fetched_at ?? undefined, error: row.error ?? undefined
      })),
      report(id, deviceHash, reason, note, at, threshold) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const row = publishedJob(get.get(id), at);
          const { changes } = row ? insertReport.run(deviceHash, reason, note ?? null, at, id) : { changes: 0 };
          if (changes && reason === 'suspicious') hideReportedJob.run(REPORT_HIDE_REASON, id, id, threshold);
          db.exec('COMMIT');
          return Boolean(changes);
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
      close: () => db.close()
    };
  });
}

function readJobSource(db, provider) {
  return db.prepare('SELECT s.*, ' + enabledSource + ' AS enabled FROM job_source s WHERE s.provider = ?').get(provider);
}

module.exports = { BANGKOK_DEMO_PROVIDER, BANGKOK_INFO_PATH, openJobDatabase, openJobCatalogue, readJobSource, enabledSource, collapseJobListings, listingKey,
  normalizeJobText, jobDedupKey, reviewScamSignals, redactJobText, approvedJobSnapshot, REPORT_HIDE_REASON };
