#!/usr/bin/env node
/**
 * Weekly form-checklist sync (run by launchd every Tuesday morning).
 *
 * Reads the locally-mirrored Google Drive folder of Form A / Form B PDFs and
 * ticks the matching students on the "Form A returned" / "Form B returned"
 * checklists. Additive only — it never un-ticks anyone, so a stale or
 * partially-synced Drive folder can't lose data.
 *
 * Run by hand:  node scripts/sync-forms.js
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const ROOT = path.resolve(__dirname, '..');
const DB_PATH = path.join(ROOT, 'church.db');

// Keep in step with src/lib/formSync.ts
const FORMS_FOLDER = process.env.FORMS_FOLDER || path.join(
  process.env.HOME || '',
  'Library/CloudStorage/GoogleDrive-joshd@olqpwf.org/My Drive',
  'Religious Education/A - Religious Ed - 2026-27/A & B Forms'
);

const SPEC = [
  { form: 'A', name: 'Form A returned', description: 'Annual parental liability waiver, permission & medical information' },
  { form: 'B', name: 'Form B returned', description: 'Consent to participate, code of conduct & emergency medical treatment' },
];
const ALIASES = {
  gregorysenneder: 'gregoryschneider',
  gregoryserender: 'gregoryschneider',
  jacobgeneewick: 'jacobpetergenewick',
  addisonveitenheime: 'addisonveitenheimer',
  gabrielnader: 'gabrielanader',
};
const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = m => console.log(`[${stamp()}] ${m}`);

function parseFormFile(filename) {
  if (!/\.pdf$/i.test(filename)) return null;
  const m = filename.replace(/\.pdf$/i, '').match(/^(.*?)[_\s-]*Form\s*([AB])\s*$/i);
  if (!m || !m[1].trim()) return null;
  return { name: m[1].trim(), form: m[2].toUpperCase() };
}

function main() {
  if (!fs.existsSync(FORMS_FOLDER)) {
    log(`SKIP — forms folder not found: ${FORMS_FOLDER}`);
    log('Is Google Drive for Desktop running and syncing this folder?');
    process.exit(0); // not an error worth alerting on; just nothing to do
  }

  const db = new Database(DB_PATH);
  const findList = db.prepare('SELECT id FROM checklists WHERE name = ? AND is_active = 1');
  const insList = db.prepare('INSERT INTO checklists (name, description, group_id, created_by) VALUES (?, ?, NULL, NULL)');
  const listIds = {};
  for (const s of SPEC) {
    const row = findList.get(s.name);
    listIds[s.form] = row ? row.id : insList.run(s.name, s.description).lastInsertRowid;
  }

  const students = db.prepare('SELECT id, first_name, last_name FROM students WHERE is_active = 1').all();
  const byKey = new Map(students.map(s => [norm(s.first_name + s.last_name), s]));

  const found = new Map();
  const unmatched = new Set();
  let seen = 0, newest = '';
  for (const entry of fs.readdirSync(FORMS_FOLDER)) {
    const parsed = parseFormFile(entry);
    if (!parsed) continue;
    seen++;
    let mtime;
    try { mtime = fs.statSync(path.join(FORMS_FOLDER, entry)).mtime.toISOString().slice(0, 10); }
    catch { mtime = new Date().toISOString().slice(0, 10); }
    if (mtime > newest) newest = mtime;

    let key = norm(parsed.name);
    key = ALIASES[key] || key;
    const student = byKey.get(key);
    if (!student) { unmatched.add(parsed.name); continue; }
    const k = `${parsed.form}:${student.id}`;
    const prev = found.get(k);
    if (!prev || mtime < prev.date) {
      found.set(k, { form: parsed.form, studentId: student.id, name: `${student.first_name} ${student.last_name}`, date: mtime });
    }
  }

  const isDone = db.prepare('SELECT done FROM checklist_items WHERE checklist_id = ? AND student_id = ?');
  const tick = db.prepare(`
    INSERT INTO checklist_items (checklist_id, student_id, done, done_at, done_by)
    VALUES (?, ?, 1, ?, NULL)
    ON CONFLICT(checklist_id, student_id) DO UPDATE SET done = 1, done_at = excluded.done_at
  `);
  const audit = db.prepare(`INSERT INTO audit_log (user_id, user_name, action, entity_type, details)
    VALUES (NULL, 'Scheduled sync', 'sync_forms', 'checklist', ?)`);

  const added = [];
  db.transaction(() => {
    for (const item of found.values()) {
      const cur = isDone.get(listIds[item.form], item.studentId);
      if (cur && cur.done === 1) continue;
      tick.run(listIds[item.form], item.studentId, `${item.date} 00:00:00`);
      added.push(`${item.name} (Form ${item.form})`);
    }
    audit.run(`Weekly form sync: ${added.length} newly ticked from ${seen} files`);
  })();

  log(`Folder: ${FORMS_FOLDER}`);
  log(`Read ${seen} form files (newest ${newest || 'n/a'})`);
  log(added.length ? `Newly ticked (${added.length}): ${added.join(', ')}` : 'Nothing new — already up to date');
  if (unmatched.size) log(`No student match: ${[...unmatched].join(', ')}`);
  for (const s of SPEC) {
    const done = db.prepare('SELECT COUNT(*) c FROM checklist_items WHERE checklist_id = ? AND done = 1').get(listIds[s.form]).c;
    log(`  ${s.name}: ${done}/${students.length}`);
  }
  db.close();
}

try { main(); }
catch (err) { log(`ERROR: ${err.message}`); process.exit(1); }
