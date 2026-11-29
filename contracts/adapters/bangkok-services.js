const { existsSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

function loadBangkokServices(file) {
  if (!existsSync(file)) return { available: false, items: [] };
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const items = db.prepare('SELECT * FROM bangkok_services ORDER BY id').all().map(row => ({
      id: row.id, title: row.title, groups: row.groups, scope: row.scope,
      amountDescription: row.amount_description, criteria: row.criteria, contact: row.contact,
      documents: row.documents, sources: JSON.parse(row.sources), researchedAt: row.researched_at,
      dataStatus: row.data_status
    }));
    return { available: true, items };
  } finally { db.close(); }
}

function searchBangkokServices(catalogue, { id, query } = {}) {
  const normalize = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const needle = normalize(query).slice(0, 100).replace('บัตรคนพิการ', 'บัตรประจำตัวคนพิการ');
  const tokens = [...new Intl.Segmenter('th', { granularity: 'word' }).segment(needle)]
    .filter(segment => segment.isWordLike && segment.segment.length >= 3)
    .map(segment => segment.segment).filter(word => !['ข้อมูล', 'อยาก', 'เกี่ยวกับ', 'ช่วยเหลือ', 'รายการ', 'ตรวจสอบ', 'อะไร', 'หน่อย'].includes(word));
  const candidates = catalogue.items.filter(item => !id || item.id === id);
  const textOf = item => normalize([item.title, item.groups, item.scope, item.criteria].join(' '));
  const exact = needle ? candidates.filter(item => textOf(item).includes(needle)) : candidates;
  const items = exact.length || !needle ? exact : candidates
    .map(item => ({ item, score: tokens.filter(word => textOf(item).includes(word)).length }))
    .filter(entry => entry.score > 0).sort((a, b) => b.score - a.score).map(entry => entry.item);
  return { available: catalogue.available, items, notice: 'ข้อมูลอ้างอิงที่ค้นเมื่อ 27 พ.ย. 2569 ไม่ใช่การยืนยันสิทธิรายบุคคล ตรวจประกาศล่าสุดและเงื่อนไขกับหน่วยงานก่อนดำเนินการ เงินกู้เป็นหนี้และบริการที่ไม่ใช่เงินสดไม่ใช่ยอดเงินรอรับ' };
}

module.exports = { loadBangkokServices, searchBangkokServices };
