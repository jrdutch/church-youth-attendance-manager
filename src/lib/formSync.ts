import fs from 'fs';
import path from 'path';
import { getDb } from './db';

/**
 * Syncs the "Form A returned" / "Form B returned" checklists from the
 * Google Drive folder that Drive for Desktop mirrors onto this Mac.
 *
 * The app has no Google API credentials, so it reads the local mirror at
 * FORMS_FOLDER (override in .env.local). That means the sync is only as
 * fresh as Drive for Desktop — so this is deliberately ADDITIVE: it ticks
 * boxes it finds evidence for and never un-ticks one. A folder that is
 * stale, partially synced, or missing can therefore never lose data.
 */

const DEFAULT_FOLDER = path.join(
  process.env.HOME || '',
  'Library/CloudStorage/GoogleDrive-joshd@olqpwf.org/My Drive',
  'Religious Education/A - Religious Ed - 2026-27/A & B Forms'
);

export const FORMS_FOLDER = process.env.FORMS_FOLDER || DEFAULT_FOLDER;

export const CHECKLIST_SPEC = [
  { form: 'A' as const, name: 'Form A returned', description: 'Annual parental liability waiver, permission & medical information' },
  { form: 'B' as const, name: 'Form B returned', description: 'Consent to participate, code of conduct & emergency medical treatment' },
];

/** Filename spellings that differ from the student's record. */
const ALIASES: Record<string, string> = {
  gregorysenneder: 'gregoryschneider',
  gregoryserender: 'gregoryschneider',
  jacobgeneewick: 'jacobpetergenewick',
  addisonveitenheime: 'addisonveitenheimer',
  gabrielnader: 'gabrielanader',
};

const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export interface FormSyncResult {
  ok: boolean;
  error?: string;
  folder: string;
  files_seen: number;
  newest_file?: string;
  newly_ticked: { form: 'A' | 'B'; student: string; date: string }[];
  already_ticked: number;
  unmatched: string[];
  totals: { form: 'A' | 'B'; name: string; done: number; total: number }[];
}

/** Parse "Jane Doe_Form A.pdf" → { name: 'Jane Doe', form: 'A' } */
function parseFormFile(filename: string): { name: string; form: 'A' | 'B' } | null {
  if (!/\.pdf$/i.test(filename)) return null;
  const m = filename.replace(/\.pdf$/i, '').match(/^(.*?)[_\s-]*Form\s*([AB])\s*$/i);
  if (!m) return null;
  const name = m[1].trim();
  if (!name) return null;
  return { name, form: m[2].toUpperCase() as 'A' | 'B' };
}

export function syncFormsFromDrive(): FormSyncResult {
  const db = getDb();
  const result: FormSyncResult = {
    ok: false, folder: FORMS_FOLDER, files_seen: 0,
    newly_ticked: [], already_ticked: 0, unmatched: [], totals: [],
  };

  if (!fs.existsSync(FORMS_FOLDER)) {
    result.error =
      'Forms folder not found on this Mac. Make sure Google Drive for Desktop is installed, running, and syncing this folder.';
    return result;
  }

  let entries: string[];
  try {
    entries = fs.readdirSync(FORMS_FOLDER);
  } catch {
    result.error = 'Could not read the forms folder — check Drive for Desktop and folder permissions.';
    return result;
  }

  // Make sure both checklists exist
  const findList = db.prepare('SELECT id FROM checklists WHERE name = ? AND is_active = 1');
  const insList = db.prepare('INSERT INTO checklists (name, description, group_id, created_by) VALUES (?, ?, NULL, NULL)');
  const listIds: Record<'A' | 'B', number> = { A: 0, B: 0 };
  for (const spec of CHECKLIST_SPEC) {
    const row = findList.get(spec.name) as { id: number } | undefined;
    listIds[spec.form] = row ? row.id : (insList.run(spec.name, spec.description).lastInsertRowid as number);
  }

  const students = db.prepare(
    'SELECT id, first_name, last_name FROM students WHERE is_active = 1'
  ).all() as { id: number; first_name: string; last_name: string }[];
  const byKey = new Map(students.map(s => [norm(s.first_name + s.last_name), s]));

  // Earliest file date per (form, student)
  const found = new Map<string, { form: 'A' | 'B'; studentId: number; name: string; date: string }>();
  let newest = '';
  for (const entry of entries) {
    const parsed = parseFormFile(entry);
    if (!parsed) continue;
    result.files_seen++;

    let mtime = '';
    try {
      mtime = fs.statSync(path.join(FORMS_FOLDER, entry)).mtime.toISOString().slice(0, 10);
    } catch { mtime = new Date().toISOString().slice(0, 10); }
    if (mtime > newest) newest = mtime;

    let key = norm(parsed.name);
    key = ALIASES[key] || key;
    const student = byKey.get(key);
    if (!student) {
      if (!result.unmatched.includes(parsed.name)) result.unmatched.push(parsed.name);
      continue;
    }
    const mapKey = `${parsed.form}:${student.id}`;
    const existing = found.get(mapKey);
    if (!existing || mtime < existing.date) {
      found.set(mapKey, {
        form: parsed.form, studentId: student.id,
        name: `${student.first_name} ${student.last_name}`, date: mtime,
      });
    }
  }
  result.newest_file = newest || undefined;

  const isDone = db.prepare('SELECT done FROM checklist_items WHERE checklist_id = ? AND student_id = ?');
  const tick = db.prepare(`
    INSERT INTO checklist_items (checklist_id, student_id, done, done_at, done_by)
    VALUES (?, ?, 1, ?, NULL)
    ON CONFLICT(checklist_id, student_id) DO UPDATE SET done = 1, done_at = excluded.done_at
  `);

  const tx = db.transaction(() => {
    for (const item of found.values()) {
      const listId = listIds[item.form];
      const cur = isDone.get(listId, item.studentId) as { done: number } | undefined;
      if (cur?.done === 1) { result.already_ticked++; continue; }
      tick.run(listId, item.studentId, `${item.date} 00:00:00`);
      result.newly_ticked.push({ form: item.form, student: item.name, date: item.date });
    }
  });
  tx();

  for (const spec of CHECKLIST_SPEC) {
    const id = listIds[spec.form];
    const done = (db.prepare(
      'SELECT COUNT(*) c FROM checklist_items WHERE checklist_id = ? AND done = 1'
    ).get(id) as { c: number }).c;
    result.totals.push({ form: spec.form, name: spec.name, done, total: students.length });
  }

  result.ok = true;
  return result;
}
