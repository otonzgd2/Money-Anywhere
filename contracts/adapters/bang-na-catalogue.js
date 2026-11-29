const { createHash } = require('node:crypto');
const { statSync } = require('node:fs');
const { join } = require('node:path');

const localCatalogueFile = join(__dirname, '../../docs/entities/database-script/catalogue.db');

function loadBangNaOpportunities(file, categories) {
  if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) return [];

  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    // Earlier catalogues may have no Bang Na seed or only the original three-column table.
    const { count } = db.prepare(`
      SELECT count(*) AS count FROM sqlite_schema
      WHERE type = 'table' AND name IN ('bang_na_opportunity', 'bang_na_opportunity_category')
    `).get();
    if (count !== 2) return [];

    const mapGroups = new Map(categories.map(({ id, mapGroup }) => [id, mapGroup]));
    return db.prepare(`
      SELECT o.title, o.summary, o.source_url AS sourceUrl, c.category
      FROM bang_na_opportunity o
      JOIN bang_na_opportunity_category c ON c.source_url = o.source_url
      ORDER BY o.rowid
    `).all().map(({ title, summary, sourceUrl, category }) => {
      const mapGroup = mapGroups.get(category);
      if (!mapGroup) throw new Error('Unknown Bang Na opportunity category: ' + category);
      return {
        externalId: createHash('sha256').update(sourceUrl).digest('hex'),
        title, summary, sourceUrl, category, mapGroup,
        location: { precision: 'city', text: 'บางนา กรุงเทพมหานคร', province: 'กรุงเทพมหานคร', district: 'บางนา', districtCode: '1047' },
        money: { basis: 'none' }
      };
    });
  } finally {
    db.close();
  }
}

module.exports = { localCatalogueFile, loadBangNaOpportunities };
