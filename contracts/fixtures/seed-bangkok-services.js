const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const root = join(__dirname, '../..');
const source = join(root, 'docs/product/sources/bangkok-benefits-2026-11-27.md');
const target = process.argv[2];
if (!target || existsSync(target)) throw new Error('Provide a new SQLite output file');
const lines = readFileSync(source, 'utf8').split(/\r?\n/)
  .filter(line => line.startsWith('| ') && !line.startsWith('| ---')).slice(1);
if (lines.length !== 25) throw new Error(`Expected 25 service records; found ${lines.length}`);
const clean = value => value.trim().replace(/\*\*/g, '');
const rows = lines.map((line, index) => {
  const columns = line.split('|');
  if (columns.length !== 10) throw new Error(`Unexpected table format on row ${index + 1}`);
  const sources = [...columns[8].matchAll(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g)]
    .map(([, title, url]) => ({ title, url }));
  if (!sources.length) throw new Error(`Missing source on row ${index + 1}`);
  return { id: `bkk-service-${String(index + 1).padStart(2, '0')}`,
    title: clean(columns[1]), groups: clean(columns[2]), amountDescription: clean(columns[3]),
    scope: clean(columns[4]), criteria: clean(columns[5]), contact: clean(columns[6]),
    documents: clean(columns[7]), sources };
});
const db = new DatabaseSync(target);
try {
  db.exec('CREATE TABLE bangkok_services (id TEXT PRIMARY KEY, title TEXT NOT NULL, groups TEXT NOT NULL, scope TEXT NOT NULL, criteria TEXT NOT NULL, contact TEXT NOT NULL, documents TEXT NOT NULL, sources TEXT NOT NULL CHECK (json_valid(sources)), researched_at TEXT NOT NULL, data_status TEXT NOT NULL, amount_description TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO bangkok_services VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  for (const row of rows) insert.run(row.id, row.title, row.groups, row.scope, row.criteria, row.contact,
    row.documents, JSON.stringify(row.sources), '2026-11-27', 'curated_reference', row.amountDescription);
  db.exec('COMMIT');
  console.log(`Stored ${rows.length} Bangkok service references in ${target}`);
} finally { db.close(); }
