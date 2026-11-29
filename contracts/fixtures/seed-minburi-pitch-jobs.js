const { createHash } = require('node:crypto');
const { openJobDatabase, BANGKOK_DEMO_PROVIDER, BANGKOK_INFO_PATH, jobDedupKey } = require('../adapters/job-catalogue');

const jobs = [
  { key: 'housekeeping-01', title: 'แม่บ้านทำความสะอาดสำนักงาน · เขตมีนบุรี', detail: 'ดูแลความสะอาดพื้นที่สำนักงานและห้องส่วนกลาง', skill: 'ทำความสะอาด', min: 450, max: 550 },
  { key: 'housekeeping-02', title: 'แม่บ้านทำความสะอาดร้านค้า · เขตมีนบุรี', detail: 'ทำความสะอาดพื้นที่ร้านก่อนและหลังเปิดบริการ', skill: 'ทำความสะอาด', min: 460, max: 560 },
  { key: 'kitchen-01', title: 'ผู้ช่วยครัวช่วงเช้า · เขตมีนบุรี', detail: 'ล้าง หั่น และเตรียมวัตถุดิบสำหรับร้านอาหารตัวอย่าง', skill: 'ช่วยงานครัว', min: 450, max: 570 }
];

function seedMinburiPitchJobs(file) {
  const db = openJobDatabase(file);
  try {
    const template = db.prepare('SELECT * FROM job_posting WHERE id = ?').get('mock_bangkok_catalogue_d34-job_part-06');
    if (!template) throw new Error('Seed the Bangkok demo catalogue before the Min Buri pitch data');
    const columns = Object.keys(template);
    const insert = db.prepare('INSERT INTO job_posting (' + columns.join(', ') + ') VALUES (' + columns.map(key => ':' + key).join(', ') + ') ON CONFLICT (provider, external_id) DO NOTHING');
    const get = db.prepare('SELECT content_hash FROM job_posting WHERE id = ?');
    let inserted = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const job of jobs) {
        const externalId = 'pitch-minburi-' + job.key;
        const id = BANGKOK_DEMO_PROVIDER + '_' + externalId;
        const organization = 'ผู้ว่าจ้างตัวอย่าง เขตมีนบุรี (สมมติ)';
        const record = { ...template, id, external_id: externalId, title: job.title, organization,
          search_text: (job.title + ' ' + organization).toLowerCase(), dedup_key: jobDedupKey({ title: job.title, organization }),
          money_min: job.min, money_max: job.max, money_unit: 'บาท/วัน (สมมติ)',
          conditions: JSON.stringify([job.detail, 'ข้อมูลสำหรับเดโม ไม่ใช่ประกาศรับสมัครจริง', 'DEMO / MOCK']),
          skills: JSON.stringify([job.skill]), source_url: 'http://localhost:8080' + BANGKOK_INFO_PATH + '?id=' + encodeURIComponent(id),
          posted_at: null, updated_at: '2026-11-29T00:00:00.000Z', fetched_at: '2026-11-29T00:00:00.000Z', expires_at: null,
          link_status: 'unknown', link_checked_at: null, suspicious: 0, suspicious_reasons: '[]', hidden_by_reports: 0,
          status: 'active', seen_run_id: null, version: 1, prev_snapshot: null, review_reason: null, verified_at: null, verified_by: null };
        record.content_hash = createHash('sha256').update(JSON.stringify({ id, title: job.title, detail: job.detail, skill: job.skill, min: job.min, max: job.max })).digest('hex');
        if (insert.run(record).changes) inserted++;
        else if (get.get(id)?.content_hash !== record.content_hash) throw new Error('Existing pitch record differs: ' + id);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    return { total: jobs.length, inserted };
  } finally { db.close(); }
}

module.exports = { seedMinburiPitchJobs };
if (require.main === module) {
  if (!process.argv[2]) throw new Error('Usage: node contracts/fixtures/seed-minburi-pitch-jobs.js <catalogue.db>');
  console.log('DEMO / MOCK', seedMinburiPitchJobs(process.argv[2]));
}
