import Database from 'better-sqlite3';
import path from 'path';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import type { Role } from './roles';
import { gradeGroupName } from './gradeGroup';

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.resolve(process.cwd(), 'church.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database.Database) {
  // Migrations for columns added after initial release
  try { db.exec('ALTER TABLE groups ADD COLUMN parent_id INTEGER REFERENCES groups(id)'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN is_new_student INTEGER NOT NULL DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN enrolled_date TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN family_id INTEGER REFERENCES families(id)'); } catch {}
  // Flocknote registration fields
  try { db.exec('ALTER TABLE students ADD COLUMN gender TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN shirt_size TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN school TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN sacraments_received TEXT'); } catch {}
  try { db.exec("ALTER TABLE students ADD COLUMN photo_release INTEGER NOT NULL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE students ADD COLUMN parents_are_members INTEGER NOT NULL DEFAULT 0"); } catch {}
  try { db.exec('ALTER TABLE medical_info ADD COLUMN food_allergies TEXT'); } catch {}
  try { db.exec('ALTER TABLE medical_info ADD COLUMN special_needs TEXT'); } catch {}
  try { db.exec('ALTER TABLE attendance ADD COLUMN picked_up_by TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN sacrament_prep TEXT'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN flocknote_id TEXT'); } catch {}
  try { db.exec('ALTER TABLE families ADD COLUMN household_id TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN family_last_name TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN re_last_year TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN custody TEXT'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN limited_release INTEGER NOT NULL DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE students ADD COLUMN safe_env_training INTEGER NOT NULL DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE attendance ADD COLUMN event_id INTEGER'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN kiosk_pin_hash TEXT'); } catch {}
  // Opt-out for the weekly catechist / core team summary email. On by default.
  try { db.exec('ALTER TABLE users ADD COLUMN weekly_email INTEGER NOT NULL DEFAULT 1'); } catch {}
  // last_login_at: last successful password sign-in. last_seen_at: last time
  // they used the app at all (sessions last 12h, so this catches in-between use).
  try { db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN last_seen_at TEXT'); } catch {}

  // One-time links that let a new user choose their own password, so an admin
  // A tablet signed in as a device rather than a person: it never expires, so
  // nobody has to sign in before Sunday, but it reaches only the kiosk.
  db.exec(`
    CREATE TABLE IF NOT EXISTS kiosk_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at TEXT,
      revoked_at TEXT
    )
  `);

  // never has to invent one and send it around.
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_setup_tokens (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'staff',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      type TEXT NOT NULL DEFAULT 'general',
      color TEXT NOT NULL DEFAULT '#4263eb',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      date_of_birth TEXT,
      grade TEXT,
      group_id INTEGER REFERENCES groups(id),
      photo_url TEXT,
      notes TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medical_info (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER UNIQUE REFERENCES students(id) ON DELETE CASCADE,
      allergies TEXT,
      conditions TEXT,
      medications TEXT,
      doctor_name TEXT,
      doctor_phone TEXT,
      insurance_info TEXT,
      notes TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      is_primary INTEGER NOT NULL DEFAULT 0,
      can_pickup INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      check_in_time TEXT,
      check_out_time TEXT,
      checked_in_by INTEGER REFERENCES users(id),
      checked_out_by INTEGER REFERENCES users(id),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_group_access (
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
      can_view_medical INTEGER NOT NULL DEFAULT 0,
      can_view_contacts INTEGER NOT NULL DEFAULT 1,
      can_edit_students INTEGER NOT NULL DEFAULT 0,
      can_take_attendance INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (user_id, group_id)
    );

    CREATE TABLE IF NOT EXISTS families (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS guests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      visit_count INTEGER NOT NULL DEFAULT 0,
      converted_student_id INTEGER REFERENCES students(id),
      last_visit TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS guest_visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guest_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS service_event_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      base_points INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      event_type_id INTEGER REFERENCES service_event_types(id),
      event_name TEXT NOT NULL,
      date TEXT NOT NULL,
      base_points INTEGER NOT NULL DEFAULT 0,
      leadership_bonus INTEGER NOT NULL DEFAULT 0,
      reflection_bonus INTEGER NOT NULL DEFAULT 0,
      bonus_points INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      logged_by_id INTEGER REFERENCES users(id),
      logged_by_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      ministry TEXT NOT NULL,           -- 'religious_education' | 'youth_group'
      type TEXT NOT NULL,               -- 'class' | 'retreat' | 'conference' | 'service' | 'play'
      date TEXT NOT NULL,               -- YYYY-MM-DD
      location TEXT,
      description TEXT,
      recurrence TEXT NOT NULL DEFAULT 'none',  -- none|daily|weekdays|weekly|monthly
      recurrence_group TEXT,            -- shared id across generated occurrences
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    /* Ministry Moments — meaningful conversations, decisions, milestones. */
    CREATE TABLE IF NOT EXISTS ministry_moments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      occurred_on TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'conversation',
      body TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      created_by_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    /* Checklists — track anything across a roster (forms returned, fees paid…). */
    CREATE TABLE IF NOT EXISTS checklists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      group_id INTEGER REFERENCES groups(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS checklist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checklist_id INTEGER NOT NULL REFERENCES checklists(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      done INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      done_at TEXT,
      done_by INTEGER REFERENCES users(id),
      UNIQUE(checklist_id, student_id)
    );

    /* Path of Discipleship — Five Thresholds of Conversion (Weddell).
       SENSITIVE: a pastoral care aid, never a label. Admin/DRE access only. */
    CREATE TABLE IF NOT EXISTS threshold_assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      threshold INTEGER NOT NULL,
      next_step TEXT,
      notes TEXT,
      ministry_connection TEXT,
      assessed_on TEXT NOT NULL,
      assessed_by INTEGER REFERENCES users(id),
      assessed_by_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    /* Catechists, Core Team, aides and approved substitutes. Deliberately
       separate from the users table — most classroom leaders never log in,
       and safe-environment clearance is a staffing concern, not a login one. */
    CREATE TABLE IF NOT EXISTS leaders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'catechist',
      group_id INTEGER REFERENCES groups(id),
      is_approved_sub INTEGER NOT NULL DEFAULT 0,
      safe_env_current INTEGER NOT NULL DEFAULT 0,
      phone TEXT,
      email TEXT,
      notes TEXT,
      user_id INTEGER REFERENCES users(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leader_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      leader_id INTEGER NOT NULL REFERENCES leaders(id) ON DELETE CASCADE,
      event_id INTEGER REFERENCES events(id),
      date TEXT NOT NULL,
      check_in_time TEXT,
      check_out_time TEXT,
      is_sub INTEGER NOT NULL DEFAULT 0,
      covering_group_id INTEGER REFERENCES groups(id),
      covering_leader_id INTEGER REFERENCES leaders(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(leader_id, event_id)
    );

    CREATE INDEX IF NOT EXISTS idx_leader_att_event ON leader_attendance(event_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_event ON attendance(event_id);
    CREATE INDEX IF NOT EXISTS idx_moments_student ON ministry_moments(student_id);
    CREATE INDEX IF NOT EXISTS idx_checklist_items_list ON checklist_items(checklist_id);
    CREATE INDEX IF NOT EXISTS idx_threshold_student ON threshold_assessments(student_id);
    CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);
    CREATE INDEX IF NOT EXISTS idx_events_group ON events(recurrence_group);
    CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_id);
    CREATE INDEX IF NOT EXISTS idx_contacts_student ON contacts(student_id);
    CREATE INDEX IF NOT EXISTS idx_service_logs_student ON service_logs(student_id);
    CREATE INDEX IF NOT EXISTS idx_service_logs_date ON service_logs(date);
  `);

  backfillEvents(db);
  seedDefaults(db);
}

/**
 * One-time migration to the event-based model: any legacy attendance rows that
 * predate events (event_id IS NULL) are grouped by date and attached to a
 * generated "Religious Education Class" event so history is preserved.
 */
function backfillEvents(db: Database.Database) {
  const orphanDates = db.prepare(
    'SELECT DISTINCT date FROM attendance WHERE event_id IS NULL AND date IS NOT NULL ORDER BY date'
  ).all() as { date: string }[];
  if (orphanDates.length === 0) return;
  const insEvent = db.prepare(
    `INSERT INTO events (name, ministry, type, date, recurrence) VALUES (?, 'religious_education', 'class', ?, 'none')`
  );
  const linkRows = db.prepare('UPDATE attendance SET event_id = ? WHERE event_id IS NULL AND date = ?');
  const tx = db.transaction(() => {
    for (const { date } of orphanDates) {
      const id = insEvent.run(`Religious Education Class`, date).lastInsertRowid as number;
      linkRows.run(id, date);
    }
  });
  tx();
}

function seedDefaults(db: Database.Database) {
  const adminExists = db.prepare('SELECT id FROM users WHERE role = ? LIMIT 1').get('admin');
  if (!adminExists) {
    const hash = bcrypt.hashSync('admin123', 10);
    // must_change_password=1: the default credentials only work long enough
    // to set a real password
    db.prepare(`INSERT INTO users (name, email, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 1)`)
      .run('Administrator', 'admin@church.local', hash, 'admin');

    db.prepare(`INSERT INTO groups (name, description, type, color) VALUES (?, ?, ?, ?)`)
      .run('Youth Group', 'Middle & High School Youth Ministry', 'youth', '#4263eb');

    db.prepare(`INSERT INTO groups (name, description, type, color) VALUES (?, ?, ?, ?)`)
      .run('Religious Education', 'Elementary Age Children (K-6)', 'elementary', '#10b981');

    console.log('Database initialized with default admin account and groups.');
    console.log('Default login: admin@church.local / admin123');
  }

  // Flag any account still using the well-known default password so the
  // app forces a change at next login (checked every boot; one bcrypt
  // compare per user is negligible)
  const allUsers = db.prepare('SELECT id, password_hash, must_change_password FROM users WHERE is_active = 1').all() as
    { id: number; password_hash: string; must_change_password: number }[];
  for (const u of allUsers) {
    if (!u.must_change_password && bcrypt.compareSync('admin123', u.password_hash)) {
      db.prepare('UPDATE users SET must_change_password = 1 WHERE id = ?').run(u.id);
      console.warn(`SECURITY: user #${u.id} is using the default password — forcing a change at next login.`);
    }
  }

  // Always ensure service event types exist (idempotent seed)
  const SERVICE_EVENTS = [
    { name: 'Enchilada Dinner Volunteer',      description: 'Serve, prep, or clean up at parish dinner',            base_points: 10 },
    { name: 'Nursery (Sunday Mornings)',        description: 'Supervise children during Mass/services',              base_points: 8  },
    { name: 'Parish Breakfast Set-up/Cleanup', description: 'Help with parish breakfast, before/after',             base_points: 6  },
    { name: 'Vacation Bible School',           description: 'Help with VBS (per day served)',                       base_points: 8  },
    { name: 'RE Classroom Helper',             description: 'Assist teacher during Religious Ed class',             base_points: 7  },
    { name: 'RE Cleanup',                      description: 'Clean up after Religious Ed classes',                   base_points: 3  },
    { name: 'Altar Server',                    description: 'Serve at Mass (per service)',                           base_points: 5  },
    { name: 'Lector',                          description: 'Read at Mass',                                         base_points: 7  },
    { name: 'Choir',                           description: 'Sing/play for Mass or events',                         base_points: 6  },
    { name: 'Usher',                           description: 'Greet, collect offering, help during Mass',            base_points: 5  },
    { name: 'Community Service Project',       description: 'Parish/community project (e.g., service day)',         base_points: 12 },
    { name: 'Parish Picnic Volunteer',         description: 'Set up, serve, lead games, or clean up',              base_points: 9  },
    { name: 'Trunk or Treat Volunteer',        description: 'Set up, host trunk, or cleanup',                       base_points: 7  },
    { name: 'Attending Sanctus Retreat',       description: 'Full weekend retreat attendance',                      base_points: 10 },
    { name: 'Turkey Dinner Volunteer',         description: 'Serve, prep, or clean up',                             base_points: 10 },
    { name: 'Easter Egg Hunt Volunteer',       description: 'Set up, run, or clean up event',                       base_points: 8  },
    { name: 'Leading Stations of the Cross',   description: 'Participate as leader/reader',                         base_points: 10 },
    { name: '90%+ Youth Group Attendance',     description: 'Consistent attendance for semester/year (bonus)',      base_points: 20 },
  ];
  for (const ev of SERVICE_EVENTS) {
    const exists = db.prepare('SELECT id FROM service_event_types WHERE name = ?').get(ev.name);
    if (!exists) {
      db.prepare('INSERT INTO service_event_types (name, description, base_points) VALUES (?, ?, ?)')
        .run(ev.name, ev.description, ev.base_points);
    }
  }

  // Always ensure RE sub-groups exist (idempotent migration)
  const re = db.prepare("SELECT id FROM groups WHERE name = 'Religious Education' AND (parent_id IS NULL) LIMIT 1")
    .get() as { id: number } | undefined;
  if (re) {
    const subGroups = [
      'Kindergarten', '1st Grade', '2nd Grade', '3rd Grade',
      '4th Grade', '5th Grade', '6th Grade',
    ];
    for (const name of subGroups) {
      const exists = db.prepare('SELECT id FROM groups WHERE name = ? AND parent_id = ?').get(name, re.id);
      if (!exists) {
        db.prepare(`INSERT INTO groups (name, type, color, parent_id) VALUES (?, ?, ?, ?)`)
          .run(name, 'elementary', '#10b981', re.id);
      }
    }
  }
}

// ─── User queries ──────────────────────────────────────────────
export function getUserByEmail(email: string) {
  return getDb().prepare('SELECT * FROM users WHERE email = ? AND is_active = 1').get(email) as DbUser | undefined;
}

export function getUserById(id: number) {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUser | undefined;
}

export function getAllUsers() {
  return getDb().prepare(
    'SELECT id, name, email, role, is_active, created_at, last_login_at, last_seen_at FROM users ORDER BY name'
  ).all() as PublicUser[];
}

export function recordUserLogin(userId: number) {
  getDb().prepare("UPDATE users SET last_login_at = datetime('now'), last_seen_at = datetime('now') WHERE id = ?")
    .run(userId);
}

/** Throttled to one write per 5 minutes per user — this runs on every page load. */
export function recordUserSeen(userId: number) {
  getDb().prepare(`
    UPDATE users SET last_seen_at = datetime('now')
    WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < datetime('now', '-5 minutes'))
  `).run(userId);
}

export function createUser(name: string, email: string, password: string, role: string) {
  const hash = bcrypt.hashSync(password, 10);
  // New users get a temp password from the admin — force them to set their own
  const result = getDb().prepare(`
    INSERT INTO users (name, email, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 1)
  `).run(name, email, hash, role);
  return result.lastInsertRowid as number;
}

// ── Kiosk devices ───────────────────────────────────────────────────
// The tablet activates once with a pairing code, then holds a long-lived
// cookie. The code is shown to the admin once and only its hash is stored,
// so a copy of the database doesn't let anyone pair a new device.

export interface KioskDevice {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_by_name?: string | null;
}

/** Creates a device and returns the pairing code — shown once, never stored. */
export function createKioskDevice(name: string, createdBy: number): { id: number; code: string } {
  const secret = randomBytes(24).toString('base64url');
  const id = getDb().prepare(
    'INSERT INTO kiosk_devices (name, token_hash, created_by) VALUES (?, ?, ?)'
  ).run(name.trim(), bcrypt.hashSync(secret, 10), createdBy).lastInsertRowid as number;
  // The id prefix lets verification find the one row to compare against.
  return { id, code: `${id}.${secret}` };
}

/** Checks a pairing code. Returns the device, or null if unknown or revoked. */
export function verifyKioskDeviceCode(code: string): KioskDevice | null {
  const [idPart, secret] = String(code || '').split('.');
  const id = Number(idPart);
  if (!id || !secret) return null;
  const row = getDb().prepare('SELECT * FROM kiosk_devices WHERE id = ?').get(id) as
    (KioskDevice & { token_hash: string }) | undefined;
  if (!row || row.revoked_at) return null;
  if (!bcrypt.compareSync(secret, row.token_hash)) return null;
  return row;
}

/** Still allowed to act? Called on every kiosk request, so revoking is immediate. */
export function isKioskDeviceActive(id: number): boolean {
  const row = getDb().prepare('SELECT revoked_at FROM kiosk_devices WHERE id = ?').get(id) as
    { revoked_at: string | null } | undefined;
  return !!row && !row.revoked_at;
}

export function touchKioskDevice(id: number) {
  getDb().prepare("UPDATE kiosk_devices SET last_used_at = datetime('now') WHERE id = ?").run(id);
}

export function listKioskDevices(): KioskDevice[] {
  return getDb().prepare(`
    SELECT d.id, d.name, d.created_at, d.last_used_at, d.revoked_at, u.name as created_by_name
    FROM kiosk_devices d LEFT JOIN users u ON u.id = d.created_by
    ORDER BY d.revoked_at IS NOT NULL, d.created_at DESC
  `).all() as KioskDevice[];
}

export function revokeKioskDevice(id: number) {
  getDb().prepare("UPDATE kiosk_devices SET revoked_at = datetime('now') WHERE id = ?").run(id);
}

// ── Password setup links ────────────────────────────────────────────
// A new user gets a one-time link instead of a password over email. Old
// tokens for the same person are dropped so only the newest link works.

const SETUP_TOKEN_DAYS = 7;

export function createSetupToken(userId: number): { token: string; expiresAt: string } {
  const db = getDb();
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SETUP_TOKEN_DAYS * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('DELETE FROM user_setup_tokens WHERE user_id = ?').run(userId);
  db.prepare('INSERT INTO user_setup_tokens (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, userId, expiresAt);
  return { token, expiresAt };
}

export interface SetupTokenInfo { userId: number; name: string; email: string; }

/** Returns the user a live token belongs to, or null if unknown/used/expired. */
export function getSetupToken(token: string): SetupTokenInfo | null {
  const row = getDb().prepare(`
    SELECT t.user_id as userId, u.name, u.email
    FROM user_setup_tokens t JOIN users u ON u.id = t.user_id
    WHERE t.token = ? AND t.used_at IS NULL AND t.expires_at > datetime('now')
      AND u.is_active = 1
  `).get(token) as SetupTokenInfo | undefined;
  return row || null;
}

/** Sets the password and burns the token. Returns false if it was no longer valid. */
export function consumeSetupToken(token: string, password: string): boolean {
  const db = getDb();
  const info = getSetupToken(token);
  if (!info) return false;
  const hash = bcrypt.hashSync(password, 10);
  const tx = db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?')
      .run(hash, info.userId);
    db.prepare("UPDATE user_setup_tokens SET used_at = datetime('now') WHERE token = ?").run(token);
  });
  tx();
  return true;
}

export function updateUser(id: number, data: Partial<{ name: string; email: string; role: string; is_active: number; password_hash: string; must_change_password: number }>) {
  const db = getDb();
  const allowed = ['name', 'email', 'role', 'is_active', 'password_hash', 'must_change_password'];
  const fields = Object.keys(data).filter(k => allowed.includes(k) && (data as Record<string, unknown>)[k] !== undefined).map(k => `${k} = ?`).join(', ');
  if (!fields) return;
  const values = Object.keys(data).filter(k => allowed.includes(k) && (data as Record<string, unknown>)[k] !== undefined).map(k => (data as Record<string, unknown>)[k]);
  db.prepare(`UPDATE users SET ${fields} WHERE id = ?`).run(...values, id);
}

export function updateOwnProfile(userId: number, data: { name?: string; email?: string; newPassword?: string }) {
  const db = getDb();
  const updates: Record<string, unknown> = {};
  if (data.name?.trim()) updates.name = data.name.trim();
  if (data.email?.trim()) updates.email = data.email.toLowerCase().trim();
  if (data.newPassword) {
    updates.password_hash = bcrypt.hashSync(data.newPassword, 10);
    updates.must_change_password = 0; // user has now set their own password
  }
  const fields = Object.keys(updates).map(k => `${k} = ?`).join(', ');
  if (!fields) return;
  db.prepare(`UPDATE users SET ${fields} WHERE id = ?`).run(...Object.values(updates), userId);
}

export function deleteUser(id: number) {
  getDb().prepare('DELETE FROM users WHERE id = ?').run(id);
}

// ─── User permissions ──────────────────────────────────────────
/**
 * A parent group stands for everything under it: picking "Religious Education"
 * means Kindergarten through 7th & 8th, which is where the students actually
 * sit. Returns the given ids plus all descendants, de-duplicated.
 */
export function expandGroupIds(ids: number[]): number[] {
  if (!ids.length) return [];
  const rows = getDb().prepare('SELECT id, parent_id FROM groups').all() as { id: number; parent_id: number | null }[];
  const childrenOf = new Map<number, number[]>();
  for (const r of rows) {
    if (r.parent_id == null) continue;
    childrenOf.set(r.parent_id, [...(childrenOf.get(r.parent_id) || []), r.id]);
  }
  const out = new Set<number>();
  const queue = [...ids];
  while (queue.length) {
    const id = queue.shift()!;
    if (out.has(id)) continue;   // also guards against a cycle in the data
    out.add(id);
    queue.push(...(childrenOf.get(id) || []));
  }
  return [...out];
}

export function getUserGroupAccess(userId: number) {
  return getDb().prepare(`
    SELECT uga.*, g.name as group_name, g.color as group_color
    FROM user_group_access uga
    JOIN groups g ON g.id = uga.group_id
    WHERE uga.user_id = ?
  `).all(userId) as UserGroupAccess[];
}

export function setUserGroupAccess(userId: number, groupId: number, perms: {
  can_view_medical: number;
  can_view_contacts: number;
  can_edit_students: number;
  can_take_attendance: number;
}) {
  getDb().prepare(`
    INSERT INTO user_group_access (user_id, group_id, can_view_medical, can_view_contacts, can_edit_students, can_take_attendance)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, group_id) DO UPDATE SET
      can_view_medical = excluded.can_view_medical,
      can_view_contacts = excluded.can_view_contacts,
      can_edit_students = excluded.can_edit_students,
      can_take_attendance = excluded.can_take_attendance
  `).run(userId, groupId, perms.can_view_medical, perms.can_view_contacts, perms.can_edit_students, perms.can_take_attendance);
}

export function removeUserGroupAccess(userId: number, groupId: number) {
  getDb().prepare('DELETE FROM user_group_access WHERE user_id = ? AND group_id = ?').run(userId, groupId);
}

export function userCanAccessGroup(userId: number, groupId: number, role: string): boolean {
  if (role === 'admin') return true;
  const access = getDb().prepare(
    'SELECT id FROM user_group_access WHERE user_id = ? AND group_id = ?'
  ).get(userId, groupId);
  return !!access;
}

export function userGroupPermissions(userId: number, groupId: number, role: string) {
  if (role === 'admin') {
    return { can_view_medical: 1, can_view_contacts: 1, can_edit_students: 1, can_take_attendance: 1 };
  }
  return getDb().prepare(
    'SELECT * FROM user_group_access WHERE user_id = ? AND group_id = ?'
  ).get(userId, groupId) as UserGroupAccess | undefined;
}

// ─── Group queries ─────────────────────────────────────────────
export function getAllGroups() {
  return getDb().prepare('SELECT * FROM groups WHERE is_active = 1 ORDER BY name').all() as Group[];
}

export function getGroupById(id: number) {
  return getDb().prepare('SELECT * FROM groups WHERE id = ?').get(id) as Group | undefined;
}

export function createGroup(data: { name: string; description?: string; type: string; color: string; parent_id?: number }) {
  const result = getDb().prepare(`
    INSERT INTO groups (name, description, type, color, parent_id) VALUES (?, ?, ?, ?, ?)
  `).run(data.name, data.description || null, data.type, data.color, data.parent_id || null);
  return result.lastInsertRowid as number;
}

export function updateGroup(id: number, data: Partial<Group>) {
  const allowed = ['name', 'description', 'type', 'color', 'is_active', 'parent_id'];
  const fields = Object.keys(data).filter(k => allowed.includes(k)).map(k => `${k} = ?`).join(', ');
  const values = Object.keys(data).filter(k => allowed.includes(k)).map(k => (data as Record<string, unknown>)[k]);
  if (!fields) return;
  getDb().prepare(`UPDATE groups SET ${fields} WHERE id = ?`).run(...values, id);
}

export function deleteGroup(id: number) {
  getDb().prepare('DELETE FROM groups WHERE id = ?').run(id);
}

// ─── Leaders (catechists, Core Team, aides, subs) ──────────────
export const LEADER_ROLES = ['catechist', 'core_team', 'aide'] as const;

export interface Leader {
  id: number; name: string; role: string; group_id?: number;
  is_approved_sub: number; safe_env_current: number;
  phone?: string; email?: string; notes?: string;
  user_id?: number; is_active: number; created_at: string;
  group_name?: string; group_color?: string;
}

export function getLeaders(opts: { approvedSubsOnly?: boolean } = {}): Leader[] {
  const where = ['l.is_active = 1'];
  if (opts.approvedSubsOnly) where.push('l.is_approved_sub = 1');
  return getDb().prepare(`
    SELECT l.*, g.name AS group_name, g.color AS group_color
    FROM leaders l LEFT JOIN groups g ON g.id = l.group_id
    WHERE ${where.join(' AND ')}
    ORDER BY g.name IS NULL, g.name, l.name
  `).all() as Leader[];
}

export function getLeaderById(id: number): Leader | undefined {
  return getDb().prepare('SELECT * FROM leaders WHERE id = ?').get(id) as Leader | undefined;
}

export function createLeader(data: {
  name: string; role?: string; group_id?: number | null;
  is_approved_sub?: number; safe_env_current?: number;
  phone?: string; email?: string; notes?: string;
}) {
  const r = getDb().prepare(`
    INSERT INTO leaders (name, role, group_id, is_approved_sub, safe_env_current, phone, email, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.name.trim(),
    LEADER_ROLES.includes((data.role || '') as typeof LEADER_ROLES[number]) ? data.role : 'catechist',
    data.group_id || null, data.is_approved_sub ?? 0, data.safe_env_current ?? 0,
    data.phone?.trim() || null, data.email?.trim() || null, data.notes?.trim() || null
  );
  return r.lastInsertRowid as number;
}

export function updateLeader(id: number, data: Partial<{
  name: string; role: string; group_id: number | null;
  is_approved_sub: number; safe_env_current: number;
  phone: string; email: string; notes: string; is_active: number;
}>) {
  const allowed = ['name', 'role', 'group_id', 'is_approved_sub', 'safe_env_current', 'phone', 'email', 'notes', 'is_active'];
  const keys = Object.keys(data).filter(k => allowed.includes(k));
  if (!keys.length) return;
  getDb().prepare(`UPDATE leaders SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`)
    .run(...keys.map(k => (data as Record<string, unknown>)[k]), id);
}

export function deleteLeader(id: number) {
  getDb().prepare('UPDATE leaders SET is_active = 0 WHERE id = ?').run(id);
}

/** Check a leader into an event, optionally as a substitute covering a class. */
export function checkInLeader(opts: {
  leaderId: number; eventId: number; isSub?: boolean;
  coveringGroupId?: number | null; coveringLeaderId?: number | null;
}) {
  const ev = getDb().prepare('SELECT date FROM events WHERE id = ?').get(opts.eventId) as { date: string } | undefined;
  if (!ev) throw new Error('Event not found');
  getDb().prepare(`
    INSERT INTO leader_attendance
      (leader_id, event_id, date, check_in_time, is_sub, covering_group_id, covering_leader_id)
    VALUES (?, ?, ?, datetime('now'), ?, ?, ?)
    ON CONFLICT(leader_id, event_id) DO UPDATE SET
      check_in_time = datetime('now'), check_out_time = NULL,
      is_sub = excluded.is_sub,
      covering_group_id = excluded.covering_group_id,
      covering_leader_id = excluded.covering_leader_id
  `).run(opts.leaderId, opts.eventId, ev.date, opts.isSub ? 1 : 0,
    opts.coveringGroupId || null, opts.coveringLeaderId || null);
}

export function checkOutLeader(leaderId: number, eventId: number) {
  getDb().prepare(
    "UPDATE leader_attendance SET check_out_time = datetime('now') WHERE leader_id = ? AND event_id = ?"
  ).run(leaderId, eventId);
}

export interface LeaderAttendanceRow {
  id: number; leader_id: number; name: string; role: string;
  check_in_time?: string; check_out_time?: string;
  is_sub: number; covering_group_id?: number;
  group_name?: string; covering_group_name?: string; covering_leader_name?: string;
}

export function getLeaderAttendanceByEvent(eventId: number): LeaderAttendanceRow[] {
  return getDb().prepare(`
    SELECT a.id, a.leader_id, l.name, l.role, a.check_in_time, a.check_out_time,
           a.is_sub, a.covering_group_id,
           g.name AS group_name, cg.name AS covering_group_name,
           cl.name AS covering_leader_name
    FROM leader_attendance a
    JOIN leaders l ON l.id = a.leader_id
    LEFT JOIN groups g ON g.id = l.group_id
    LEFT JOIN groups cg ON cg.id = a.covering_group_id
    LEFT JOIN leaders cl ON cl.id = a.covering_leader_id
    WHERE a.event_id = ?
    ORDER BY a.check_in_time
  `).all(eventId) as LeaderAttendanceRow[];
}

/**
 * Adults present vs students present, per class — the two-adult rule made
 * visible. `covering_group_id` means a sub counts toward the class they
 * are actually covering, not their home class.
 */
export function getRatioByGroup(eventId: number) {
  return getDb().prepare(`
    SELECT g.id AS group_id, g.name AS group_name, g.color AS group_color,
      (SELECT COUNT(*) FROM attendance a JOIN students s ON s.id = a.student_id
        WHERE a.event_id = ? AND a.check_in_time IS NOT NULL AND a.check_out_time IS NULL
          AND s.group_id = g.id) AS students,
      (SELECT COUNT(*) FROM leader_attendance la JOIN leaders l ON l.id = la.leader_id
        WHERE la.event_id = ? AND la.check_in_time IS NOT NULL AND la.check_out_time IS NULL
          AND COALESCE(la.covering_group_id, l.group_id) = g.id) AS adults
    FROM groups g
    WHERE g.is_active = 1
    ORDER BY g.name
  `).all(eventId, eventId) as {
    group_id: number; group_name: string; group_color?: string;
    students: number; adults: number;
  }[];
}

// ─── Kiosk exit PIN ────────────────────────────────────────────
// Each leader may set their own PIN. The kiosk runs without a session, so
// exiting is verified against every active user's PIN.

export function setKioskPin(userId: number, pin: string | null) {
  const hash = pin ? bcrypt.hashSync(pin, 10) : null;
  getDb().prepare('UPDATE users SET kiosk_pin_hash = ? WHERE id = ?').run(hash, userId);
}

export function hasKioskPin(userId: number): boolean {
  const row = getDb().prepare('SELECT kiosk_pin_hash FROM users WHERE id = ?')
    .get(userId) as { kiosk_pin_hash?: string } | undefined;
  return !!row?.kiosk_pin_hash;
}

/** Does this PIN belong to any active user? Returns that user, or null. */
export function verifyKioskPin(pin: string): { id: number; name: string } | null {
  const rows = getDb().prepare(
    'SELECT id, name, kiosk_pin_hash FROM users WHERE is_active = 1 AND kiosk_pin_hash IS NOT NULL'
  ).all() as { id: number; name: string; kiosk_pin_hash: string }[];
  for (const u of rows) {
    if (bcrypt.compareSync(pin, u.kiosk_pin_hash)) return { id: u.id, name: u.name };
  }
  return null;
}

/** How many leaders have a PIN — the kiosk needs at least one to allow exit. */
export function kioskPinCount(): number {
  return (getDb().prepare(
    'SELECT COUNT(*) c FROM users WHERE is_active = 1 AND kiosk_pin_hash IS NOT NULL'
  ).get() as { c: number }).c;
}

/** The ministry group a grade maps to (by name), e.g. '7'/'8' → "7th & 8th Grades". */
export function groupIdForGrade(grade?: string | null): number | undefined {
  const name = gradeGroupName(grade);
  if (!name) return undefined;
  const g = getDb().prepare('SELECT id FROM groups WHERE lower(name) = lower(?) LIMIT 1').get(name) as { id: number } | undefined;
  return g?.id;
}

// ─── Student queries ───────────────────────────────────────────
export function getStudents(groupIds?: number[]) {
  // An empty list means "this user has been granted no groups" — return nothing.
  // Only `undefined` means "no filtering", which is the admin path. Collapsing
  // the two would show every student to a user with no assignments.
  if (groupIds && groupIds.length === 0) return [] as StudentWithGroup[];
  if (!groupIds) {
    return getDb().prepare(`
      SELECT s.*, g.name as group_name, g.color as group_color, g.type as group_type
      FROM students s LEFT JOIN groups g ON g.id = s.group_id
      WHERE s.is_active = 1 ORDER BY s.last_name, s.first_name
    `).all() as StudentWithGroup[];
  }
  const placeholders = groupIds.map(() => '?').join(',');
  return getDb().prepare(`
    SELECT s.*, g.name as group_name, g.color as group_color, g.type as group_type
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1 AND s.group_id IN (${placeholders})
    ORDER BY s.last_name, s.first_name
  `).all(...groupIds) as StudentWithGroup[];
}

export interface RosterContact {
  first_name: string;
  last_name: string;
  relationship: string;
  phone?: string;
  email?: string;
  is_primary: number;
  can_pickup: number;
}

export interface RosterStudent {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  gender?: string;
  date_of_birth?: string;
  photo_url?: string;
  group_name?: string;
  group_color?: string;
  // student profile
  school?: string;
  shirt_size?: string;
  enrolled_date?: string;
  is_new_student?: number;
  family_last_name?: string;
  re_last_year?: string;
  custody?: string;
  limited_release?: number;
  safe_env_training?: number;
  sacrament_prep?: string;
  sacraments_received?: string;
  photo_release?: number;
  parents_are_members?: number;
  notes?: string;
  // medical
  allergies?: string;
  food_allergies?: string;
  conditions?: string;
  special_needs?: string;
  medications?: string;
  doctor_name?: string;
  doctor_phone?: string;
  insurance_info?: string;
  medical_notes?: string;
  // contacts
  contacts: RosterContact[];
}

/** Full profile-roster data for a group (or all): every student field + medical + all contacts. */
export function getRosterData(groupId?: number): RosterStudent[] {
  // A parent group covers its classes, same as the reports do.
  const groupIds = groupId ? expandGroupIds([groupId]) : [];
  const where = groupIds.length ? `AND s.group_id IN (${groupIds.map(() => '?').join(',')})` : '';
  const args = groupIds;
  const students = getDb().prepare(`
    SELECT s.id, s.first_name, s.last_name, s.grade, s.gender, s.date_of_birth,
           s.photo_url, s.school, s.shirt_size, s.enrolled_date, s.is_new_student,
           s.family_last_name, s.re_last_year, s.custody, s.limited_release, s.safe_env_training,
           s.sacrament_prep, s.sacraments_received, s.photo_release, s.parents_are_members, s.notes,
           g.name as group_name, g.color as group_color,
           m.allergies, m.food_allergies, m.conditions, m.special_needs, m.medications,
           m.doctor_name, m.doctor_phone, m.insurance_info, m.notes as medical_notes
    FROM students s
    LEFT JOIN groups g ON g.id = s.group_id
    LEFT JOIN medical_info m ON m.student_id = s.id
    WHERE s.is_active = 1 ${where}
    ORDER BY s.last_name, s.first_name
  `).all(...args) as RosterStudent[];

  if (students.length === 0) return [];

  // Attach all contacts (primary first) to each student in one query.
  const ids = students.map(s => s.id);
  const contacts = getDb().prepare(`
    SELECT student_id, first_name, last_name, relationship, phone, email, is_primary, can_pickup
    FROM contacts
    WHERE student_id IN (${ids.map(() => '?').join(',')})
    ORDER BY is_primary DESC, id
  `).all(...ids) as (RosterContact & { student_id: number })[];

  const byStudent = new Map<number, RosterContact[]>();
  for (const c of contacts) {
    const { student_id, ...rest } = c;
    if (!byStudent.has(student_id)) byStudent.set(student_id, []);
    byStudent.get(student_id)!.push(rest);
  }
  for (const s of students) s.contacts = byStudent.get(s.id) || [];
  return students;
}

export function getStudentById(id: number) {
  return getDb().prepare(`
    SELECT s.*, g.name as group_name, g.color as group_color
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.id = ?
  `).get(id) as StudentWithGroup | undefined;
}

export function createStudent(data: {
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  grade?: string;
  group_id?: number;
  photo_url?: string;
  notes?: string;
  is_new_student?: number;
  enrolled_date?: string;
  family_id?: number;
  gender?: string;
  shirt_size?: string;
  school?: string;
  sacraments_received?: string;
  photo_release?: number;
  parents_are_members?: number;
  sacrament_prep?: string;
  flocknote_id?: string;
  family_last_name?: string;
  re_last_year?: string;
  custody?: string;
  limited_release?: number;
  safe_env_training?: number;
}) {
  // Grade drives the ministry group — auto-assign when none was chosen.
  const groupId = data.group_id || groupIdForGrade(data.grade) || null;
  const result = getDb().prepare(`
    INSERT INTO students (first_name, last_name, date_of_birth, grade, group_id, photo_url, notes,
      is_new_student, enrolled_date, family_id, gender, shirt_size, school,
      sacraments_received, photo_release, parents_are_members, sacrament_prep, flocknote_id,
      family_last_name, re_last_year, custody, limited_release, safe_env_training)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.first_name, data.last_name,
    data.date_of_birth || null, data.grade || null,
    groupId, data.photo_url || null, data.notes || null,
    data.is_new_student ?? 0, data.enrolled_date || null, data.family_id || null,
    data.gender || null, data.shirt_size || null, data.school || null,
    data.sacraments_received || null, data.photo_release ?? 0, data.parents_are_members ?? 0,
    data.sacrament_prep || null, data.flocknote_id || null,
    data.family_last_name || null, data.re_last_year || null, data.custody || null,
    data.limited_release ?? 0, data.safe_env_training ?? 0
  );
  return result.lastInsertRowid as number;
}

/** Dedup helpers for Flocknote sync. */
export function findStudentByFlocknoteId(flocknoteId: string): { id: number } | undefined {
  // Active first: a student can have an archived record carrying the same id.
  return getDb().prepare(
    'SELECT id FROM students WHERE flocknote_id = ? ORDER BY is_active DESC, id DESC LIMIT 1'
  ).get(flocknoteId) as { id: number } | undefined;
}

export function findStudentByName(first: string, last: string): { id: number } | undefined {
  return getDb().prepare(
    'SELECT id FROM students WHERE LOWER(first_name) = LOWER(?) AND LOWER(last_name) = LOWER(?) AND is_active = 1'
  ).get(first.trim(), last.trim()) as { id: number } | undefined;
}

export function updateStudent(id: number, data: Partial<{
  first_name: string; last_name: string; date_of_birth: string;
  grade: string; group_id: number; photo_url: string; notes: string; is_active: number;
  is_new_student: number; enrolled_date: string; family_id: number | null;
  gender: string; shirt_size: string; school: string;
  sacraments_received: string; photo_release: number; parents_are_members: number;
  sacrament_prep: string;
  family_last_name: string; re_last_year: string; custody: string; limited_release: number;
  safe_env_training: number; flocknote_id: string;
}>) {
  const allowed = [
    'first_name', 'last_name', 'date_of_birth', 'grade', 'group_id', 'photo_url', 'notes',
    'is_active', 'is_new_student', 'enrolled_date', 'family_id',
    'gender', 'shirt_size', 'school', 'sacraments_received', 'photo_release', 'parents_are_members',
    'sacrament_prep', 'family_last_name', 're_last_year', 'custody', 'limited_release',
    'safe_env_training', 'flocknote_id',
  ];
  // When a grade is set without an explicit group in the same update, keep the
  // ministry group in sync with the grade (7/8 → "7th & 8th Grades", etc.).
  if ('grade' in data && !('group_id' in data)) {
    const derived = groupIdForGrade(data.grade as string);
    if (derived) (data as Record<string, unknown>).group_id = derived;
  }
  const fields = Object.keys(data).filter(k => allowed.includes(k)).map(k => `${k} = ?`).join(', ');
  const values = Object.keys(data).filter(k => allowed.includes(k)).map(k => (data as Record<string, unknown>)[k]);
  if (!fields) return;
  getDb().prepare(`UPDATE students SET ${fields} WHERE id = ?`).run(...values, id);
}

export function deleteStudent(id: number) {
  getDb().prepare('UPDATE students SET is_active = 0 WHERE id = ?').run(id);
}

// ─── Medical info ──────────────────────────────────────────────
export function getMedicalInfo(studentId: number) {
  return getDb().prepare('SELECT * FROM medical_info WHERE student_id = ?').get(studentId) as MedicalInfo | undefined;
}

export function upsertMedicalInfo(studentId: number, data: Partial<MedicalInfo>) {
  const allowed = ['food_allergies', 'allergies', 'conditions', 'special_needs', 'medications', 'doctor_name', 'doctor_phone', 'insurance_info', 'notes'];
  getDb().prepare(`
    INSERT INTO medical_info (student_id, ${allowed.join(', ')}, updated_at)
    VALUES (?, ${allowed.map(() => '?').join(', ')}, datetime('now'))
    ON CONFLICT(student_id) DO UPDATE SET
      ${allowed.map(k => `${k} = excluded.${k}`).join(', ')},
      updated_at = datetime('now')
  `).run(studentId, ...allowed.map(k => (data as Record<string, unknown>)[k] ?? null));
}

// ─── Contacts ──────────────────────────────────────────────────
export function getContacts(studentId: number) {
  return getDb().prepare('SELECT * FROM contacts WHERE student_id = ? ORDER BY is_primary DESC').all(studentId) as Contact[];
}

export function createContact(studentId: number, data: Omit<Contact, 'id' | 'student_id' | 'created_at'>) {
  const result = getDb().prepare(`
    INSERT INTO contacts (student_id, first_name, last_name, relationship, phone, email, is_primary, can_pickup)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(studentId, data.first_name, data.last_name, data.relationship, data.phone || null, data.email || null, data.is_primary ? 1 : 0, data.can_pickup ? 1 : 0);
  return result.lastInsertRowid as number;
}

export function updateContact(id: number, data: Partial<Contact>) {
  const allowed = ['first_name', 'last_name', 'relationship', 'phone', 'email', 'is_primary', 'can_pickup'];
  const fields = Object.keys(data).filter(k => allowed.includes(k)).map(k => `${k} = ?`).join(', ');
  const values = Object.keys(data).filter(k => allowed.includes(k)).map(k => (data as Record<string, unknown>)[k]);
  if (!fields) return;
  getDb().prepare(`UPDATE contacts SET ${fields} WHERE id = ?`).run(...values, id);
}

export function deleteContact(id: number) {
  getDb().prepare('DELETE FROM contacts WHERE id = ?').run(id);
}

// ─── Attendance ────────────────────────────────────────────────
export function getAttendanceByDate(date: string, groupIds?: number[]) {
  // An empty list means "this user has been granted no groups" — return nothing.
  // Only `undefined` means "no filtering", which is the admin path. Collapsing
  // the two would show every student to a user with no assignments.
  if (groupIds && groupIds.length === 0) return [];
  if (!groupIds) {
    return getDb().prepare(`
      SELECT a.*, s.first_name, s.last_name, s.photo_url, s.group_id,
             g.name as group_name, g.color as group_color,
             u.name as checked_in_by_name
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      LEFT JOIN groups g ON g.id = s.group_id
      LEFT JOIN users u ON u.id = a.checked_in_by
      WHERE a.date = ?
      ORDER BY a.check_in_time
    `).all(date) as AttendanceRecord[];
  }
  const placeholders = groupIds.map(() => '?').join(',');
  return getDb().prepare(`
    SELECT a.*, s.first_name, s.last_name, s.photo_url, s.group_id,
           g.name as group_name, g.color as group_color,
           u.name as checked_in_by_name
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    LEFT JOIN groups g ON g.id = s.group_id
    LEFT JOIN users u ON u.id = a.checked_in_by
    WHERE a.date = ? AND s.group_id IN (${placeholders})
    ORDER BY a.check_in_time
  `).all(date, ...groupIds) as AttendanceRecord[];
}

export function getStudentAttendance(studentId: number, limit = 20) {
  return getDb().prepare(`
    SELECT * FROM attendance WHERE student_id = ? ORDER BY date DESC LIMIT ?
  `).all(studentId, limit) as AttendanceRecord[];
}

export function getTodayCheckedIn(date: string, groupIds?: number[]): number {
  // An empty list means "this user has been granted no groups" — return nothing.
  // Only `undefined` means "no filtering", which is the admin path. Collapsing
  // the two would show every student to a user with no assignments.
  if (groupIds && groupIds.length === 0) return 0;
  if (!groupIds) {
    const row = getDb().prepare('SELECT COUNT(*) as count FROM attendance WHERE date = ? AND check_in_time IS NOT NULL').get(date) as { count: number };
    return row.count;
  }
  const placeholders = groupIds.map(() => '?').join(',');
  const row = getDb().prepare(`
    SELECT COUNT(*) as count FROM attendance a
    JOIN students s ON s.id = a.student_id
    WHERE a.date = ? AND a.check_in_time IS NOT NULL AND s.group_id IN (${placeholders})
  `).get(date, ...groupIds) as { count: number };
  return row.count;
}

/** Check a student into a specific event. The event's date is copied onto the
 * attendance row so all date-based reporting keeps working. Keyed by
 * (student_id, event_id) so a student can attend multiple events on one day. */
export function checkInStudent(studentId: number, eventId: number, checkedInBy: number, notes?: string) {
  const ev = getDb().prepare('SELECT date FROM events WHERE id = ?').get(eventId) as { date: string } | undefined;
  if (!ev) throw new Error('Event not found');
  const existing = getDb().prepare(
    'SELECT id FROM attendance WHERE student_id = ? AND event_id = ?'
  ).get(studentId, eventId);
  if (existing) {
    getDb().prepare(
      "UPDATE attendance SET check_in_time = datetime('now'), checked_in_by = ?, check_out_time = NULL, checked_out_by = NULL, picked_up_by = NULL WHERE student_id = ? AND event_id = ?"
    ).run(checkedInBy, studentId, eventId);
  } else {
    getDb().prepare(`
      INSERT INTO attendance (student_id, event_id, date, check_in_time, checked_in_by, notes)
      VALUES (?, ?, ?, datetime('now'), ?, ?)
    `).run(studentId, eventId, ev.date, checkedInBy, notes || null);
  }
}

export function checkOutStudent(studentId: number, eventId: number, checkedOutBy: number | null, pickedUpBy?: string) {
  getDb().prepare(
    "UPDATE attendance SET check_out_time = datetime('now'), checked_out_by = ?, picked_up_by = ? WHERE student_id = ? AND event_id = ?"
  ).run(checkedOutBy, pickedUpBy || null, studentId, eventId);
}

export interface AttendanceRow {
  id: number; student_id: number; event_id: number; date: string;
  check_in_time: string | null; check_out_time: string | null; picked_up_by: string | null;
}

export function getAttendanceRecord(studentId: number, eventId: number) {
  return getDb().prepare(
    'SELECT id, student_id, event_id, date, check_in_time, check_out_time, picked_up_by FROM attendance WHERE student_id = ? AND event_id = ?'
  ).get(studentId, eventId) as AttendanceRow | undefined;
}

/** Undo "present": the row goes entirely so every report stops counting the
 *  student for that event. Returns the removed row for the audit log. */
export function removeAttendance(studentId: number, eventId: number) {
  const row = getAttendanceRecord(studentId, eventId);
  if (!row) return undefined;
  getDb().prepare('DELETE FROM attendance WHERE id = ?').run(row.id);
  return row;
}

export function getPickupContacts(studentId: number) {
  return getDb().prepare(
    'SELECT first_name, last_name, relationship FROM contacts WHERE student_id = ? AND can_pickup = 1 ORDER BY is_primary DESC'
  ).all(studentId) as { first_name: string; last_name: string; relationship: string }[];
}

export function isCheckedIn(studentId: number, eventId: number): boolean {
  const row = getDb().prepare(
    'SELECT id FROM attendance WHERE student_id = ? AND event_id = ? AND check_in_time IS NOT NULL'
  ).get(studentId, eventId);
  return !!row;
}

// ─── Events ────────────────────────────────────────────────────
export const EVENT_MINISTRIES = ['religious_education', 'youth_group'] as const;
export const EVENT_TYPES = ['class', 'retreat', 'conference', 'service', 'play'] as const;
export const EVENT_RECURRENCES = ['none', 'daily', 'weekdays', 'weekly', 'monthly'] as const;

export interface EventRow {
  id: number;
  name: string;
  ministry: string;
  type: string;
  date: string;
  location?: string;
  description?: string;
  recurrence: string;
  recurrence_group?: string;
  is_active: number;
  created_by?: number;
  created_at: string;
}

const toYMD = (d: Date) => d.toISOString().slice(0, 10);

/** Expand a recurrence rule into a list of YYYY-MM-DD occurrence dates
 * (inclusive of start, up to and including endDate). Capped at 400. */
export function expandRecurrence(start: string, recurrence: string, end?: string): string[] {
  if (recurrence === 'none' || !end) return [start];
  const dates: string[] = [];
  const endD = new Date(end + 'T00:00:00Z');
  const d = new Date(start + 'T00:00:00Z');
  const CAP = 400;
  while (d.getTime() <= endD.getTime() && dates.length < CAP) {
    const dow = d.getUTCDay(); // 0 Sun … 6 Sat
    if (recurrence !== 'weekdays' || (dow !== 0 && dow !== 6)) dates.push(toYMD(d));
    if (recurrence === 'daily' || recurrence === 'weekdays') d.setUTCDate(d.getUTCDate() + 1);
    else if (recurrence === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
    else if (recurrence === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
    else break;
  }
  return dates.length ? dates : [start];
}

/** Create one event, or a whole recurring series. Returns the created ids. */
export function createEvent(data: {
  name: string; ministry: string; type: string; date: string;
  location?: string; description?: string;
  recurrence?: string; recurrence_end?: string; created_by?: number | null;
}): { ids: number[]; recurrence_group: string | null } {
  const recurrence = data.recurrence && EVENT_RECURRENCES.includes(data.recurrence as typeof EVENT_RECURRENCES[number]) ? data.recurrence : 'none';
  const dates = recurrence === 'none' ? [data.date] : expandRecurrence(data.date, recurrence, data.recurrence_end);
  const group = dates.length > 1 ? `rg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` : null;
  const ins = getDb().prepare(`
    INSERT INTO events (name, ministry, type, date, location, description, recurrence, recurrence_group, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const ids: number[] = [];
  const tx = getDb().transaction(() => {
    for (const date of dates) {
      const r = ins.run(data.name, data.ministry, data.type, date, data.location || null,
        data.description || null, recurrence, group, data.created_by ?? null);
      ids.push(r.lastInsertRowid as number);
    }
  });
  tx();
  return { ids, recurrence_group: group };
}

export interface EventWithCount extends EventRow { attendance_count: number; }

/** Searchable event list. Filters: q (name/location), ministry, type, from, to (dates). */
export function getEvents(opts: {
  q?: string; ministry?: string; type?: string; from?: string; to?: string; limit?: number;
} = {}): EventWithCount[] {
  const where: string[] = ['e.is_active = 1'];
  const args: unknown[] = [];
  if (opts.q) { where.push('(e.name LIKE ? OR e.location LIKE ?)'); args.push(`%${opts.q}%`, `%${opts.q}%`); }
  if (opts.ministry) { where.push('e.ministry = ?'); args.push(opts.ministry); }
  if (opts.type) { where.push('e.type = ?'); args.push(opts.type); }
  if (opts.from) { where.push('e.date >= ?'); args.push(opts.from); }
  if (opts.to) { where.push('e.date <= ?'); args.push(opts.to); }
  const limit = Math.min(opts.limit ?? 500, 1000);
  return getDb().prepare(`
    SELECT e.*, (SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id AND a.check_in_time IS NOT NULL) AS attendance_count
    FROM events e
    WHERE ${where.join(' AND ')}
    ORDER BY e.date DESC, e.id DESC
    LIMIT ?
  `).all(...args, limit) as EventWithCount[];
}

export function getEventById(id: number): EventWithCount | undefined {
  return getDb().prepare(`
    SELECT e.*, (SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id AND a.check_in_time IS NOT NULL) AS attendance_count
    FROM events e WHERE e.id = ?
  `).get(id) as EventWithCount | undefined;
}

export function updateEvent(id: number, data: Partial<{
  name: string; ministry: string; type: string; date: string; location: string; description: string;
}>) {
  const allowed = ['name', 'ministry', 'type', 'date', 'location', 'description'];
  const keys = Object.keys(data).filter(k => allowed.includes(k));
  if (!keys.length) return;
  const fields = keys.map(k => `${k} = ?`).join(', ');
  const values = keys.map(k => (data as Record<string, unknown>)[k]);
  getDb().prepare(`UPDATE events SET ${fields} WHERE id = ?`).run(...values, id);
}

/** How many active events share this recurrence group (0 for a one-off). */
export function countSeriesEvents(recurrenceGroup?: string | null): number {
  if (!recurrenceGroup) return 0;
  return (getDb().prepare(
    'SELECT COUNT(*) c FROM events WHERE recurrence_group = ? AND is_active = 1'
  ).get(recurrenceGroup) as { c: number }).c;
}

/** Soft-delete an event (or the whole series when deleteSeries is set). */
export function deleteEvent(id: number, deleteSeries = false) {
  const ev = getDb().prepare('SELECT recurrence_group FROM events WHERE id = ?').get(id) as { recurrence_group?: string } | undefined;
  if (deleteSeries && ev?.recurrence_group) {
    getDb().prepare('UPDATE events SET is_active = 0 WHERE recurrence_group = ?').run(ev.recurrence_group);
  } else {
    getDb().prepare('UPDATE events SET is_active = 0 WHERE id = ?').run(id);
  }
}

// ─── Ministry Moments ──────────────────────────────────────────
export const MOMENT_TYPES = ['conversation', 'decision', 'prayer', 'milestone', 'concern', 'follow_up'] as const;

export interface MinistryMoment {
  id: number; student_id: number; occurred_on: string; type: string; body: string;
  created_by?: number; created_by_name?: string; created_at: string;
  first_name?: string; last_name?: string; grade?: string;
}

export function getMomentsForStudent(studentId: number): MinistryMoment[] {
  return getDb().prepare(
    'SELECT * FROM ministry_moments WHERE student_id = ? ORDER BY occurred_on DESC, id DESC'
  ).all(studentId) as MinistryMoment[];
}

/** Searchable moments library across all students. */
export function searchMoments(opts: { q?: string; type?: string; studentId?: number; limit?: number } = {}): MinistryMoment[] {
  const where: string[] = ['1=1'];
  const args: unknown[] = [];
  if (opts.q) {
    where.push('(m.body LIKE ? OR s.first_name LIKE ? OR s.last_name LIKE ?)');
    args.push(`%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`);
  }
  if (opts.type) { where.push('m.type = ?'); args.push(opts.type); }
  if (opts.studentId) { where.push('m.student_id = ?'); args.push(opts.studentId); }
  return getDb().prepare(`
    SELECT m.*, s.first_name, s.last_name, s.grade
    FROM ministry_moments m JOIN students s ON s.id = m.student_id
    WHERE ${where.join(' AND ')}
    ORDER BY m.occurred_on DESC, m.id DESC
    LIMIT ?
  `).all(...args, Math.min(opts.limit ?? 200, 500)) as MinistryMoment[];
}

export function createMoment(data: {
  student_id: number; occurred_on: string; type: string; body: string;
  created_by?: number | null; created_by_name?: string | null;
}) {
  const r = getDb().prepare(`
    INSERT INTO ministry_moments (student_id, occurred_on, type, body, created_by, created_by_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(data.student_id, data.occurred_on, data.type, data.body.trim(),
    data.created_by ?? null, data.created_by_name ?? null);
  return r.lastInsertRowid as number;
}

export function deleteMoment(id: number) {
  getDb().prepare('DELETE FROM ministry_moments WHERE id = ?').run(id);
}

// ─── Checklists ────────────────────────────────────────────────
export interface Checklist {
  id: number; name: string; description?: string; group_id?: number;
  is_active: number; created_at: string;
  group_name?: string; done_count?: number; total_count?: number;
}

export function getChecklists(): Checklist[] {
  return getDb().prepare(`
    SELECT c.*, g.name AS group_name,
      (SELECT COUNT(*) FROM checklist_items i WHERE i.checklist_id = c.id AND i.done = 1) AS done_count,
      (SELECT COUNT(*) FROM students s WHERE s.is_active = 1 AND (c.group_id IS NULL OR s.group_id = c.group_id)) AS total_count
    FROM checklists c LEFT JOIN groups g ON g.id = c.group_id
    WHERE c.is_active = 1
    ORDER BY c.created_at DESC
  `).all() as Checklist[];
}

export function getChecklistById(id: number): Checklist | undefined {
  return getDb().prepare(`
    SELECT c.*, g.name AS group_name FROM checklists c
    LEFT JOIN groups g ON g.id = c.group_id WHERE c.id = ?
  `).get(id) as Checklist | undefined;
}

/** Roster for a checklist: every eligible student with their done state. */
export function getChecklistRoster(id: number) {
  const list = getChecklistById(id);
  if (!list) return [];
  const where = list.group_id ? 'AND s.group_id = ?' : '';
  const args = list.group_id ? [list.group_id] : [];
  return getDb().prepare(`
    SELECT s.id AS student_id, s.first_name, s.last_name, s.grade, s.photo_url,
           g.name AS group_name, g.color AS group_color,
           COALESCE(i.done, 0) AS done, i.note, i.done_at
    FROM students s
    LEFT JOIN groups g ON g.id = s.group_id
    LEFT JOIN checklist_items i ON i.student_id = s.id AND i.checklist_id = ?
    WHERE s.is_active = 1 ${where}
    ORDER BY s.last_name, s.first_name
  `).all(id, ...args) as {
    student_id: number; first_name: string; last_name: string; grade?: string; photo_url?: string;
    group_name?: string; group_color?: string; done: number; note?: string; done_at?: string;
  }[];
}

export function createChecklist(data: { name: string; description?: string; group_id?: number | null; created_by?: number | null }) {
  const r = getDb().prepare('INSERT INTO checklists (name, description, group_id, created_by) VALUES (?, ?, ?, ?)')
    .run(data.name.trim(), data.description?.trim() || null, data.group_id || null, data.created_by ?? null);
  return r.lastInsertRowid as number;
}

export function setChecklistItem(checklistId: number, studentId: number, done: boolean, userId?: number | null, note?: string) {
  getDb().prepare(`
    INSERT INTO checklist_items (checklist_id, student_id, done, note, done_at, done_by)
    VALUES (?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, ?)
    ON CONFLICT(checklist_id, student_id) DO UPDATE SET
      done = excluded.done,
      note = COALESCE(excluded.note, checklist_items.note),
      done_at = CASE WHEN excluded.done = 1 THEN datetime('now') ELSE NULL END,
      done_by = excluded.done_by
  `).run(checklistId, studentId, done ? 1 : 0, note ?? null, done ? 1 : 0, userId ?? null);
}

export function deleteChecklist(id: number) {
  getDb().prepare('UPDATE checklists SET is_active = 0 WHERE id = ?').run(id);
}

// ─── Event quick stats ─────────────────────────────────────────
/** Breakdown of who actually attended one event. */
export function getEventStats(eventId: number) {
  const rows = getDb().prepare(`
    SELECT s.grade, s.gender, s.school, g.name AS group_name, s.is_new_student
    FROM attendance a JOIN students s ON s.id = a.student_id
    LEFT JOIN groups g ON g.id = s.group_id
    WHERE a.event_id = ? AND a.check_in_time IS NOT NULL
  `).all(eventId) as { grade?: string; gender?: string; school?: string; group_name?: string; is_new_student?: number }[];

  const tally = (key: 'grade' | 'gender' | 'school' | 'group_name') => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const v = (r[key] || '').toString().trim() || 'Not set';
      m.set(v, (m.get(v) || 0) + 1);
    }
    return [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
  };

  return {
    total: rows.length,
    new_students: rows.filter(r => r.is_new_student === 1).length,
    by_grade: tally('grade'),
    by_gender: tally('gender'),
    by_group: tally('group_name'),
    by_school: tally('school'),
  };
}

// ─── Streaks & attendance consistency ──────────────────────────
export interface StreakRow {
  student_id: number; first_name: string; last_name: string; grade?: string;
  group_name?: string; group_color?: string;
  attended: number; sessions: number; rate: number;
  current_streak: number; longest_streak: number; last_seen?: string;
}

/**
 * Attendance consistency over a date range, optionally limited to one
 * ministry/type of event. Sessions = the events matching the filter.
 */
export function getStreaks(opts: {
  from: string; to: string; ministry?: string; type?: string; groupId?: number;
}): StreakRow[] {
  const evWhere: string[] = ['e.is_active = 1', 'e.date >= ?', 'e.date <= ?'];
  const evArgs: unknown[] = [opts.from, opts.to];
  if (opts.ministry) { evWhere.push('e.ministry = ?'); evArgs.push(opts.ministry); }
  if (opts.type) { evWhere.push('e.type = ?'); evArgs.push(opts.type); }
  const events = getDb().prepare(
    `SELECT e.id, e.date FROM events e WHERE ${evWhere.join(' AND ')} ORDER BY e.date, e.id`
  ).all(...evArgs) as { id: number; date: string }[];
  if (events.length === 0) return [];

  const stuWhere = opts.groupId ? 'AND s.group_id = ?' : '';
  const stuArgs = opts.groupId ? [opts.groupId] : [];
  const students = getDb().prepare(`
    SELECT s.id, s.first_name, s.last_name, s.grade, g.name AS group_name, g.color AS group_color
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1 ${stuWhere}
    ORDER BY s.last_name, s.first_name
  `).all(...stuArgs) as { id: number; first_name: string; last_name: string; grade?: string; group_name?: string; group_color?: string }[];

  const ids = events.map(e => e.id);
  const present = getDb().prepare(`
    SELECT student_id, event_id FROM attendance
    WHERE check_in_time IS NOT NULL AND event_id IN (${ids.map(() => '?').join(',')})
  `).all(...ids) as { student_id: number; event_id: number }[];

  const seen = new Map<number, Set<number>>();
  for (const p of present) {
    if (!seen.has(p.student_id)) seen.set(p.student_id, new Set());
    seen.get(p.student_id)!.add(p.event_id);
  }

  return students.map(s => {
    const mine = seen.get(s.id) || new Set<number>();
    let attended = 0, longest = 0, run = 0, current = 0, lastSeen: string | undefined;
    for (const e of events) {
      if (mine.has(e.id)) {
        attended++; run++; lastSeen = e.date;
        if (run > longest) longest = run;
      } else {
        run = 0;
      }
    }
    current = run; // trailing run of the most recent sessions
    return {
      student_id: s.id, first_name: s.first_name, last_name: s.last_name, grade: s.grade,
      group_name: s.group_name, group_color: s.group_color,
      attended, sessions: events.length,
      rate: events.length ? Math.round((attended / events.length) * 100) : 0,
      current_streak: current, longest_streak: longest, last_seen: lastSeen,
    };
  });
}

// ─── Path of Discipleship: Five Thresholds ─────────────────────
// Weddell, "Forming Intentional Disciples" — as adopted in the parish
// Path of Discipleship plan. A pastoral care aid, NEVER a label.
export const THRESHOLDS = [
  { level: 1, name: 'Initial Trust', looks_like: 'A positive association with Jesus, the Church, or a Christian believer — even if vague.', next_step: 'Affirm, strengthen, and if possible broaden whatever trust exists.' },
  { level: 2, name: 'Spiritual Curiosity', looks_like: 'Genuine interest in knowing more about Jesus or the Faith.', next_step: 'Answer questions honestly; invite to low-commitment events; simple resources (Sunday Gospel reflections, FORMED, Hallow).' },
  { level: 3, name: 'Openness', looks_like: 'Often triggered by a life event. The hardest threshold to cross. Openness to who Jesus is in their life and the possibility of really following Him.', next_step: 'Share stories of struggles and wins in faith; personal invitation to Daily Mass or Adoration; easy commitments.' },
  { level: 4, name: 'Spiritual Seeking', looks_like: 'Actively trying out a relationship with Jesus Christ specifically. Seeking or in the midst of an encounter with Him.', next_step: 'Small group, mentor or sponsor relationship, deeper formation content. Attending Mass regularly.' },
  { level: 5, name: 'Intentional Discipleship', looks_like: 'A conscious decision to follow Christ and reorder one’s life within His Church.', next_step: 'Formation for mission: invite into ministry, leadership, evangelization.' },
] as const;

export interface ThresholdAssessment {
  id: number; student_id: number; threshold: number;
  next_step?: string; notes?: string; ministry_connection?: string;
  assessed_on: string; assessed_by?: number; assessed_by_name?: string; created_at: string;
}

export function getThresholdHistory(studentId: number): ThresholdAssessment[] {
  return getDb().prepare(
    'SELECT * FROM threshold_assessments WHERE student_id = ? ORDER BY assessed_on DESC, id DESC'
  ).all(studentId) as ThresholdAssessment[];
}

export function getCurrentThreshold(studentId: number): ThresholdAssessment | undefined {
  return getDb().prepare(
    'SELECT * FROM threshold_assessments WHERE student_id = ? ORDER BY assessed_on DESC, id DESC LIMIT 1'
  ).get(studentId) as ThresholdAssessment | undefined;
}

export function createThresholdAssessment(data: {
  student_id: number; threshold: number; next_step?: string; notes?: string;
  ministry_connection?: string; assessed_on: string;
  assessed_by?: number | null; assessed_by_name?: string | null;
}) {
  const r = getDb().prepare(`
    INSERT INTO threshold_assessments
      (student_id, threshold, next_step, notes, ministry_connection, assessed_on, assessed_by, assessed_by_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.student_id, data.threshold, data.next_step?.trim() || null, data.notes?.trim() || null,
    data.ministry_connection?.trim() || null, data.assessed_on, data.assessed_by ?? null, data.assessed_by_name ?? null);
  return r.lastInsertRowid as number;
}

/** The Path roster: every active student with their latest assessment (if any). */
export function getThresholdRoster(opts: { groupId?: number; threshold?: number; unassessed?: boolean } = {}) {
  const rows = getDb().prepare(`
    SELECT s.id AS student_id, s.first_name, s.last_name, s.grade,
           g.name AS group_name, g.color AS group_color,
           t.threshold, t.next_step, t.ministry_connection,
           t.assessed_on, t.assessed_by_name
    FROM students s
    LEFT JOIN groups g ON g.id = s.group_id
    LEFT JOIN threshold_assessments t ON t.id = (
      SELECT id FROM threshold_assessments x WHERE x.student_id = s.id
      ORDER BY x.assessed_on DESC, x.id DESC LIMIT 1
    )
    WHERE s.is_active = 1 ${opts.groupId ? 'AND s.group_id = ?' : ''}
    ORDER BY s.last_name, s.first_name
  `).all(...(opts.groupId ? [opts.groupId] : [])) as {
    student_id: number; first_name: string; last_name: string; grade?: string;
    group_name?: string; group_color?: string; threshold?: number;
    next_step?: string; ministry_connection?: string; assessed_on?: string; assessed_by_name?: string;
  }[];
  if (opts.unassessed) return rows.filter(r => !r.threshold);
  if (opts.threshold) return rows.filter(r => r.threshold === opts.threshold);
  return rows;
}

/** Attendance records (checked-in / out) for a single event, with student info. */
export function getAttendanceByEvent(eventId: number) {
  return getDb().prepare(`
    SELECT a.*, s.first_name, s.last_name, s.photo_url, s.group_id,
           g.name as group_name, g.color as group_color,
           u.name as checked_in_by_name
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    LEFT JOIN groups g ON g.id = s.group_id
    LEFT JOIN users u ON u.id = a.checked_in_by
    WHERE a.event_id = ?
    ORDER BY a.check_in_time
  `).all(eventId) as AttendanceRecord[];
}

export function getAttendanceStats(groupId?: number) {
  const db = getDb();
  const last30 = db.prepare(`
    SELECT a.date, COUNT(*) as count
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    WHERE a.check_in_time IS NOT NULL
    ${groupId ? 'AND s.group_id = ?' : ''}
    AND a.date >= date('now', '-30 days')
    GROUP BY a.date ORDER BY a.date
  `).all(...(groupId ? [groupId] : [])) as { date: string; count: number }[];
  return last30;
}

// ─── Birthday reminders ────────────────────────────────────────
export function getUpcomingBirthdays(days = 7): StudentWithGroup[] {
  const students = getDb().prepare(`
    SELECT s.*, g.name as group_name, g.color as group_color, g.type as group_type
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1 AND s.date_of_birth IS NOT NULL
  `).all() as StudentWithGroup[];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return students.filter(s => {
    if (!s.date_of_birth) return false;
    const dob = new Date(s.date_of_birth + 'T00:00:00');
    // Compute birthday this year and next year
    const birthdayThisYear = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
    const birthdayNextYear = new Date(today.getFullYear() + 1, dob.getMonth(), dob.getDate());
    const target = birthdayThisYear >= today ? birthdayThisYear : birthdayNextYear;
    const diff = Math.floor((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diff >= 0 && diff <= days;
  });
}

// ─── Attendance trend ──────────────────────────────────────────
export function getAttendanceTrend(groupIds?: number[]): { week: string; count: number }[] {
  // An empty list means "this user has been granted no groups" — return nothing.
  // Only `undefined` means "no filtering", which is the admin path. Collapsing
  // the two would show every student to a user with no assignments.
  if (groupIds && groupIds.length === 0) return [];
  const db = getDb();
  const results: { week: string; count: number }[] = [];

  for (let w = 7; w >= 0; w--) {
    const weekStart = new Date();
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - (w * 7 + 6));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const startStr = weekStart.toISOString().split('T')[0];
    const endStr = weekEnd.toISOString().split('T')[0];
    const label = weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    let row: { count: number };
    if (!groupIds) {
      row = db.prepare(`
        SELECT COUNT(DISTINCT a.student_id) as count
        FROM attendance a
        WHERE a.date >= ? AND a.date <= ? AND a.check_in_time IS NOT NULL
      `).get(startStr, endStr) as { count: number };
    } else {
      const placeholders = groupIds.map(() => '?').join(',');
      row = db.prepare(`
        SELECT COUNT(DISTINCT a.student_id) as count
        FROM attendance a JOIN students s ON s.id = a.student_id
        WHERE a.date >= ? AND a.date <= ? AND a.check_in_time IS NOT NULL
        AND s.group_id IN (${placeholders})
      `).get(startStr, endStr, ...groupIds) as { count: number };
    }
    results.push({ week: label, count: row?.count ?? 0 });
  }
  return results;
}

// ─── Attendance report ─────────────────────────────────────────
export function getAttendanceReport(startDate: string, endDate: string, groupIds?: number[]) {
  // An empty list means "this user has been granted no groups" — return nothing.
  // Only `undefined` means "no filtering", which is the admin path. Collapsing
  // the two would show every student to a user with no assignments.
  if (groupIds && groupIds.length === 0) return [];
  const db = getDb();

  // Count total session days in range
  let sessionRows: { date: string }[];
  if (!groupIds) {
    sessionRows = db.prepare(
      `SELECT DISTINCT date FROM attendance WHERE date >= ? AND date <= ? AND check_in_time IS NOT NULL`
    ).all(startDate, endDate) as { date: string }[];
  } else {
    const ph = groupIds.map(() => '?').join(',');
    sessionRows = db.prepare(`
      SELECT DISTINCT a.date FROM attendance a
      JOIN students s ON s.id = a.student_id
      WHERE a.date >= ? AND a.date <= ? AND a.check_in_time IS NOT NULL
      AND s.group_id IN (${ph})
    `).all(startDate, endDate, ...groupIds) as { date: string }[];
  }
  const totalSessions = sessionRows.length;

  let rows: { student_id: number; first_name: string; last_name: string; group_name: string; count: number }[];
  if (!groupIds) {
    rows = db.prepare(`
      SELECT s.id as student_id, s.first_name, s.last_name,
             COALESCE(g.name, 'No Group') as group_name,
             COUNT(a.id) as count
      FROM students s
      LEFT JOIN groups g ON g.id = s.group_id
      LEFT JOIN attendance a ON a.student_id = s.id AND a.date >= ? AND a.date <= ? AND a.check_in_time IS NOT NULL
      WHERE s.is_active = 1
      GROUP BY s.id
      ORDER BY s.last_name, s.first_name
    `).all(startDate, endDate) as typeof rows;
  } else {
    const ph = groupIds.map(() => '?').join(',');
    rows = db.prepare(`
      SELECT s.id as student_id, s.first_name, s.last_name,
             COALESCE(g.name, 'No Group') as group_name,
             COUNT(a.id) as count
      FROM students s
      LEFT JOIN groups g ON g.id = s.group_id
      LEFT JOIN attendance a ON a.student_id = s.id AND a.date >= ? AND a.date <= ? AND a.check_in_time IS NOT NULL
      WHERE s.is_active = 1 AND s.group_id IN (${ph})
      GROUP BY s.id
      ORDER BY s.last_name, s.first_name
    `).all(startDate, endDate, ...groupIds) as typeof rows;
  }

  return rows.map(r => ({
    ...r,
    total_sessions: totalSessions,
    rate: totalSessions > 0 ? Math.round((r.count / totalSessions) * 100) : 0,
  }));
}

// ─── Family queries ─────────────────────────────────────────────
export function getAllFamilies() {
  return getDb().prepare('SELECT * FROM families ORDER BY name').all() as Family[];
}

// Families with a member count + a color swatch, for the family list view.
export function getFamiliesWithCounts() {
  return getDb().prepare(`
    SELECT f.id, f.name, f.notes, f.household_id,
           COUNT(s.id) as member_count
    FROM families f
    LEFT JOIN students s ON s.family_id = f.id AND s.is_active = 1
    GROUP BY f.id
    HAVING member_count > 0
    ORDER BY f.name
  `).all() as (Family & { member_count: number })[];
}

export function findFamilyByHousehold(householdId: string): { id: number } | undefined {
  return getDb().prepare('SELECT id FROM families WHERE household_id = ?').get(householdId) as { id: number } | undefined;
}

// Families with their student members nested — for the Families view.
export function getFamiliesWithMembers() {
  const families = getFamiliesWithCounts();
  return families.map(f => ({
    ...f,
    members: getDb().prepare(`
      SELECT s.id, s.first_name, s.last_name, s.grade, s.photo_url,
             g.name as group_name, g.color as group_color
      FROM students s LEFT JOIN groups g ON g.id = s.group_id
      WHERE s.family_id = ? AND s.is_active = 1
      ORDER BY CASE s.grade WHEN 'K' THEN 0 ELSE CAST(s.grade AS INTEGER) END DESC, s.first_name
    `).all(f.id) as { id: number; first_name: string; last_name: string; grade?: string; photo_url?: string; group_name?: string; group_color?: string }[],
  }));
}

export function createFamilyWithHousehold(name: string, householdId: string) {
  const result = getDb().prepare('INSERT INTO families (name, household_id) VALUES (?, ?)').run(name, householdId);
  return result.lastInsertRowid as number;
}

export function getFamilyById(id: number) {
  return getDb().prepare('SELECT * FROM families WHERE id = ?').get(id) as Family | undefined;
}

export function createFamily(name: string, notes?: string) {
  const result = getDb().prepare('INSERT INTO families (name, notes) VALUES (?, ?)').run(name, notes || null);
  return result.lastInsertRowid as number;
}

export function updateFamily(id: number, data: Partial<{ name: string; notes: string }>) {
  const allowed = ['name', 'notes'];
  const fields = Object.keys(data).filter(k => allowed.includes(k)).map(k => `${k} = ?`).join(', ');
  const values = Object.keys(data).filter(k => allowed.includes(k)).map(k => (data as Record<string, unknown>)[k]);
  if (!fields) return;
  getDb().prepare(`UPDATE families SET ${fields} WHERE id = ?`).run(...values, id);
}

export function deleteFamily(id: number) {
  getDb().prepare('DELETE FROM families WHERE id = ?').run(id);
}

export function getStudentsByFamily(familyId: number) {
  return getDb().prepare(`
    SELECT s.*, g.name as group_name, g.color as group_color
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.family_id = ? AND s.is_active = 1
    ORDER BY s.last_name, s.first_name
  `).all(familyId) as StudentWithGroup[];
}

export function updateStudentFamily(studentId: number, familyId: number | null) {
  getDb().prepare('UPDATE students SET family_id = ? WHERE id = ?').run(familyId, studentId);
}

// ─── Audit log ─────────────────────────────────────────────────
export function addAuditLog(
  userId: number | null,
  userName: string,
  action: string,
  entityType?: string,
  entityId?: number,
  details?: string
) {
  getDb().prepare(`
    INSERT INTO audit_log (user_id, user_name, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, userName, action, entityType || null, entityId || null, details || null);
}

export function getAuditLogs(limit = 100) {
  return getDb().prepare(
    'SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?'
  ).all(limit) as AuditLog[];
}

// ─── Guest queries ─────────────────────────────────────────────
export function findGuestByPhone(phone: string) {
  // Normalize phone to digits only for comparison
  const digits = phone.replace(/\D/g, '');
  return getDb().prepare(
    "SELECT * FROM guests WHERE replace(replace(replace(replace(replace(phone,' ',''),'-',''),'(',')',')',''),' ','') = ? OR phone = ?"
  ).get(digits, phone) as Guest | undefined;
}

export function getAllGuests() {
  return getDb().prepare(`
    SELECT g.*, s.first_name as student_first, s.last_name as student_last
    FROM guests g
    LEFT JOIN students s ON s.id = g.converted_student_id
    ORDER BY g.last_visit DESC, g.created_at DESC
  `).all() as (Guest & { student_first?: string; student_last?: string })[];
}

export function getGuestById(id: number) {
  return getDb().prepare('SELECT * FROM guests WHERE id = ?').get(id) as Guest | undefined;
}

/** Find guest by phone (digit-normalised), create if not found. Returns guest record. */
export function findOrCreateGuest(firstName: string, lastName: string, phone: string): Guest {
  const db = getDb();
  const normalised = phone.replace(/\D/g, '');
  // Try matching by stripped phone digits
  let guest = db.prepare(`SELECT * FROM guests WHERE replace(replace(replace(phone,'(',''),')',''),'-','') = ? OR phone = ?`)
    .get(normalised, phone) as Guest | undefined;
  if (!guest) {
    const res = db.prepare('INSERT INTO guests (first_name, last_name, phone) VALUES (?, ?, ?)')
      .run(firstName, lastName, phone);
    guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(res.lastInsertRowid) as Guest;
  }
  return guest;
}

/** Record a guest visit. Returns updated visit_count and whether conversion was triggered. */
export function recordGuestVisit(guestId: number, date: string): { visitCount: number; converted: boolean; studentId?: number } {
  const db = getDb();
  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(guestId) as Guest;
  if (!guest) return { visitCount: 0, converted: false };

  // Don't double-count same-day visits
  const alreadyToday = db.prepare('SELECT id FROM guest_visits WHERE guest_id = ? AND date = ?').get(guestId, date);
  if (alreadyToday) return { visitCount: guest.visit_count, converted: !!guest.converted_student_id, studentId: guest.converted_student_id ?? undefined };

  // Record the visit
  db.prepare('INSERT INTO guest_visits (guest_id, date) VALUES (?, ?)').run(guestId, date);
  const newCount = guest.visit_count + 1;
  db.prepare("UPDATE guests SET visit_count = ?, last_visit = ? WHERE id = ?").run(newCount, date, guestId);

  // Auto-convert after 3 visits (i.e., on the 4th check-in)
  if (newCount > 3 && !guest.converted_student_id) {
    const studentId = convertGuestToStudent(guestId);
    return { visitCount: newCount, converted: true, studentId };
  }

  return { visitCount: newCount, converted: false };
}

/** Convert a guest to a new student record with onboarding flag. */
export function convertGuestToStudent(guestId: number): number {
  const db = getDb();
  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(guestId) as Guest;
  if (!guest) throw new Error('Guest not found');

  const studentId = createStudent({
    first_name: guest.first_name,
    last_name: guest.last_name,
    notes: `Converted from guest. Emergency contact: ${guest.phone}`,
    is_new_student: 1,
    enrolled_date: new Date().toISOString().split('T')[0],
  });

  // Add phone as emergency contact
  createContact(studentId, {
    first_name: guest.first_name,
    last_name: guest.last_name,
    relationship: 'emergency',
    phone: guest.phone,
    is_primary: 1,
    can_pickup: 1,
  });

  db.prepare('UPDATE guests SET converted_student_id = ? WHERE id = ?').run(studentId, guestId);

  addAuditLog(null, 'System', 'guest_converted', 'guest', guestId,
    `Guest ${guest.first_name} ${guest.last_name} converted to student #${studentId} after ${guest.visit_count + 1} visits`);

  return studentId;
}

export function getGuestVisits(guestId: number) {
  return getDb().prepare('SELECT * FROM guest_visits WHERE guest_id = ? ORDER BY date DESC').all(guestId) as GuestVisit[];
}

// ─── Types ─────────────────────────────────────────────────────
export interface DbUser {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  is_active: number;
  created_at: string;
  must_change_password: number;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
  last_seen_at: string | null;
}

export interface Group {
  id: number;
  name: string;
  description?: string;
  type: string;
  color: string;
  parent_id?: number;
  is_active: number;
  created_at: string;
}

export interface Student {
  id: number;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  grade?: string;
  group_id?: number;
  photo_url?: string;
  notes?: string;
  is_active: number;
  created_at: string;
  is_new_student?: number;
  enrolled_date?: string;
  family_id?: number;
  // Flocknote registration fields
  gender?: string;
  shirt_size?: string;
  school?: string;
  sacraments_received?: string;
  photo_release?: number;
  parents_are_members?: number;
  sacrament_prep?: string;
}

export interface Family {
  id: number;
  name: string;
  notes?: string;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_id?: number;
  user_name?: string;
  action: string;
  entity_type?: string;
  entity_id?: number;
  details?: string;
  created_at: string;
}

export interface Guest {
  id: number;
  first_name: string;
  last_name: string;
  phone: string;
  visit_count: number;
  converted_student_id?: number;
  last_visit?: string;
  created_at: string;
}

export interface GuestVisit {
  id: number;
  guest_id: number;
  date: string;
  created_at: string;
}

export interface StudentWithGroup extends Student {
  group_name?: string;
  group_color?: string;
  group_type?: string;
}

export interface MedicalInfo {
  id: number;
  student_id: number;
  food_allergies?: string;
  allergies?: string;
  conditions?: string;
  special_needs?: string;
  medications?: string;
  doctor_name?: string;
  doctor_phone?: string;
  insurance_info?: string;
  notes?: string;
  updated_at: string;
}

export interface Contact {
  id: number;
  student_id: number;
  first_name: string;
  last_name: string;
  relationship: string;
  phone?: string;
  email?: string;
  is_primary: number;
  can_pickup: number;
  created_at: string;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  date: string;
  check_in_time?: string;
  check_out_time?: string;
  checked_in_by?: number;
  checked_out_by?: number;
  notes?: string;
  created_at: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
  group_id?: number;
  group_name?: string;
  group_color?: string;
  checked_in_by_name?: string;
}

export interface UserGroupAccess {
  user_id: number;
  group_id: number;
  can_view_medical: number;
  can_view_contacts: number;
  can_edit_students: number;
  can_take_attendance: number;
  group_name?: string;
  group_color?: string;
}

export interface ServiceEventType {
  id: number;
  name: string;
  description?: string;
  base_points: number;
  is_active: number;
  created_at: string;
}

export interface ServiceLog {
  id: number;
  student_id: number;
  event_type_id?: number;
  event_name: string;
  date: string;
  base_points: number;
  leadership_bonus: number;
  reflection_bonus: number;
  bonus_points: number;
  notes?: string;
  logged_by_id?: number;
  logged_by_name?: string;
  created_at: string;
  // joined fields
  first_name?: string;
  last_name?: string;
}

export interface ServiceSummary {
  student_id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  group_name?: string;
  total_points: number;
  entry_count: number;
  scholarship_label: string;
  scholarship_amount: number;
}

// ─── Service helpers ───────────────────────────────────────────
const SCHOLARSHIP_TIERS = [
  { min: 125, label: 'Full Event', amount: 125 },
  { min: 75,  label: '$75 Credit', amount: 75  },
  { min: 50,  label: '$50 Credit', amount: 50  },
  { min: 25,  label: '$25 Credit', amount: 25  },
];

export function getScholarshipTier(points: number) {
  return SCHOLARSHIP_TIERS.find(t => points >= t.min) ?? null;
}

const ELIGIBLE_GRADES = ['6', '7', '8', '9', '10', '11', '12'];

// ─── Service queries ───────────────────────────────────────────
export function getAllServiceEventTypes() {
  return getDb().prepare(
    'SELECT * FROM service_event_types WHERE is_active = 1 ORDER BY name'
  ).all() as ServiceEventType[];
}

export function logServiceEntry(data: {
  student_id: number;
  event_type_id?: number;
  event_name: string;
  date: string;
  base_points: number;
  leadership_bonus?: number;
  reflection_bonus?: number;
  bonus_points?: number;
  notes?: string;
  logged_by_id?: number;
  logged_by_name?: string;
}) {
  const result = getDb().prepare(`
    INSERT INTO service_logs
      (student_id, event_type_id, event_name, date, base_points,
       leadership_bonus, reflection_bonus, bonus_points, notes, logged_by_id, logged_by_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.student_id, data.event_type_id ?? null, data.event_name, data.date, data.base_points,
    data.leadership_bonus ? 1 : 0, data.reflection_bonus ? 1 : 0, data.bonus_points ?? 0,
    data.notes ?? null, data.logged_by_id ?? null, data.logged_by_name ?? null
  );
  return result.lastInsertRowid as number;
}

export function getStudentServiceLogs(studentId: number) {
  return getDb().prepare(`
    SELECT sl.*, set2.base_points as event_base_points
    FROM service_logs sl
    LEFT JOIN service_event_types set2 ON set2.id = sl.event_type_id
    WHERE sl.student_id = ?
    ORDER BY sl.date DESC, sl.created_at DESC
  `).all(studentId) as ServiceLog[];
}

export function getStudentServiceTotal(studentId: number): number {
  const row = getDb().prepare(`
    SELECT COALESCE(SUM(base_points + (leadership_bonus * 5) + (reflection_bonus * 3) + bonus_points), 0) as total
    FROM service_logs WHERE student_id = ?
  `).get(studentId) as { total: number };
  return row.total;
}

export function deleteServiceLog(id: number) {
  getDb().prepare('DELETE FROM service_logs WHERE id = ?').run(id);
}

export function getAllServiceSummaries(): ServiceSummary[] {
  const rows = getDb().prepare(`
    SELECT
      s.id as student_id, s.first_name, s.last_name, s.grade,
      g.name as group_name,
      COALESCE(SUM(sl.base_points + (sl.leadership_bonus * 5) + (sl.reflection_bonus * 3) + sl.bonus_points), 0) as total_points,
      COUNT(sl.id) as entry_count
    FROM students s
    LEFT JOIN groups g ON g.id = s.group_id
    LEFT JOIN service_logs sl ON sl.student_id = s.id
    WHERE s.is_active = 1 AND s.grade IN (${ELIGIBLE_GRADES.map(() => '?').join(',')})
    GROUP BY s.id
    ORDER BY total_points DESC, s.last_name
  `).all(...ELIGIBLE_GRADES) as (Omit<ServiceSummary, 'scholarship_label' | 'scholarship_amount'> & { total_points: number })[];

  return rows.map(r => {
    const tier = getScholarshipTier(r.total_points);
    return {
      ...r,
      scholarship_label: tier?.label ?? 'None',
      scholarship_amount: tier?.amount ?? 0,
    };
  });
}

export function getRecentServiceLogs(limit = 50) {
  return getDb().prepare(`
    SELECT sl.*, s.first_name, s.last_name
    FROM service_logs sl
    JOIN students s ON s.id = sl.student_id
    ORDER BY sl.date DESC, sl.created_at DESC
    LIMIT ?
  `).all(limit) as ServiceLog[];
}

// ─── App settings (key/value) ──────────────────────────────────
export function getSetting(key: string): string | null {
  const row = getDb().prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string) {
  getDb().prepare(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

// ─── Absence follow-up ─────────────────────────────────────────
export interface AbsentStudent {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  group_name?: string;
  group_color?: string;
  last_seen: string;
  contact_name?: string;
  contact_phone?: string;
}

/** Students who have attended before but not in the last `days` days. */
export function getAbsentStudents(days = 21): AbsentStudent[] {
  return getDb().prepare(`
    SELECT s.id, s.first_name, s.last_name, s.grade,
           g.name as group_name, g.color as group_color,
           MAX(a.date) as last_seen,
           (SELECT c.first_name || ' ' || c.last_name FROM contacts c
             WHERE c.student_id = s.id AND c.phone IS NOT NULL
             ORDER BY c.is_primary DESC LIMIT 1) as contact_name,
           (SELECT c.phone FROM contacts c
             WHERE c.student_id = s.id AND c.phone IS NOT NULL
             ORDER BY c.is_primary DESC LIMIT 1) as contact_phone
    FROM students s
    JOIN attendance a ON a.student_id = s.id AND a.check_in_time IS NOT NULL
    LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1
    GROUP BY s.id
    HAVING MAX(a.date) < date('now', ?)
    ORDER BY last_seen ASC
  `).all(`-${days} days`) as AbsentStudent[];
}

// ─── Kiosk service-point lookup (grades 6-12, minimal fields) ──
export function lookupServicePoints(nameQuery: string) {
  const q = `%${nameQuery.trim().toLowerCase()}%`;
  const students = getDb().prepare(`
    SELECT id, first_name, last_name, grade FROM students
    WHERE is_active = 1 AND grade IN ('6','7','8','9','10','11','12')
      AND LOWER(first_name || ' ' || last_name) LIKE ?
    ORDER BY last_name LIMIT 5
  `).all(q) as { id: number; first_name: string; last_name: string; grade: string }[];

  return students.map(s => {
    const total = getStudentServiceTotal(s.id);
    return {
      first_name: s.first_name,
      last_name: s.last_name,
      grade: s.grade,
      total,
      tier: getScholarshipTier(total),
    };
  });
}

// ─── 90% attendance bonus eligibility ──────────────────────────
const ATTENDANCE_BONUS_EVENT = '90%+ Youth Group Attendance';

export interface BonusCandidate {
  student_id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  attended: number;
  sessions: number;
  rate: number;
  already_awarded: boolean;
}

/** Teens (6-12) whose attendance over the last `weeks` weeks is >= 90% of session dates. */
export function getAttendanceBonusCandidates(weeks = 16): BonusCandidate[] {
  const db = getDb();
  const since = `-${weeks * 7} days`;

  // Session dates = distinct dates where anyone checked in
  const sessionRows = db.prepare(`
    SELECT DISTINCT date FROM attendance
    WHERE check_in_time IS NOT NULL AND date >= date('now', ?)
  `).all(since) as { date: string }[];
  const sessions = sessionRows.length;
  if (sessions < 4) return []; // not enough history to judge fairly

  const rows = db.prepare(`
    SELECT s.id as student_id, s.first_name, s.last_name, s.grade,
           COUNT(DISTINCT a.date) as attended
    FROM students s
    JOIN attendance a ON a.student_id = s.id
      AND a.check_in_time IS NOT NULL AND a.date >= date('now', ?)
    WHERE s.is_active = 1 AND s.grade IN ('6','7','8','9','10','11','12')
    GROUP BY s.id
  `).all(since) as { student_id: number; first_name: string; last_name: string; grade?: string; attended: number }[];

  const yearStart = `${new Date().getFullYear()}-01-01`;
  return rows
    .map(r => {
      const rate = r.attended / sessions;
      const awarded = db.prepare(
        'SELECT id FROM service_logs WHERE student_id = ? AND event_name = ? AND date >= ?'
      ).get(r.student_id, ATTENDANCE_BONUS_EVENT, yearStart);
      return { ...r, sessions, rate, already_awarded: !!awarded };
    })
    .filter(r => r.rate >= 0.9)
    .sort((a, b) => b.rate - a.rate);
}

// ─── Sacrament prep report ─────────────────────────────────────
export interface SacramentPrepRow {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  group_name?: string;
  sacraments_received?: string;
  sacrament_prep?: string;
  /** Whole years as of today; null when there's no usable birthdate. */
  age: number | null;
  missing: string[];
}

export const FIRST_SACRAMENTS_MIN_AGE = 7;   // Reconciliation & First Communion
export const CONFIRMATION_MIN_AGE = 15;

function ageToday(dob?: string | null): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob || '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age >= 0 && age < 120 ? age : null;
}

/**
 * Students who still need a sacrament, plus everyone enrolled in a prep
 * program (so the enrollment filters are complete). Needs are by age:
 *  - Baptism: everyone
 *  - Reconciliation & First Communion: age 7 and older
 *  - Confirmation: age 15 and older
 * With no birthdate on file, falls back to grade (2nd+ / 9th+).
 */
export function getSacramentPrepReport(): SacramentPrepRow[] {
  const rows = getDb().prepare(`
    SELECT s.id, s.first_name, s.last_name, s.grade, s.date_of_birth,
           s.sacraments_received, s.sacrament_prep, g.name as group_name
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1
    ORDER BY s.last_name, s.first_name
  `).all() as (Omit<SacramentPrepRow, 'missing' | 'age'> & { date_of_birth?: string })[];

  return rows.map(({ date_of_birth, ...r }) => {
    const have = (r.sacraments_received || '').toLowerCase();
    const age = ageToday(date_of_birth);
    const gradeNum = r.grade === 'K' ? 0 : parseInt(r.grade || '', 10);
    const firstEligible = age !== null
      ? age >= FIRST_SACRAMENTS_MIN_AGE
      : !Number.isNaN(gradeNum) && gradeNum >= 2;
    const confEligible = age !== null
      ? age >= CONFIRMATION_MIN_AGE
      : !Number.isNaN(gradeNum) && gradeNum >= 9;

    const missing: string[] = [];
    if (!have.includes('baptism')) missing.push('Baptism');
    if (firstEligible) {
      if (!have.includes('reconciliation')) missing.push('Reconciliation');
      if (!have.includes('first communion')) missing.push('First Communion');
    }
    if (confEligible && !have.includes('confirmation')) missing.push('Confirmation');
    return { ...r, sacrament_prep: r.sacrament_prep || undefined, age, missing };
  }).filter(r => r.missing.length > 0 || !!r.sacrament_prep);
}

// ─── Sacramental prep attendance alerts ────────────────────────
export interface PrepAlert {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  group_name?: string;
  sacrament_prep: string;
  attended: number;
  sessions: number;
  missed_pct: number;
  contact_name?: string;
  contact_phone?: string;
}

/** Start of the current school year (Aug 1). */
function schoolYearStart(): string {
  const now = new Date();
  const year = now.getMonth() + 1 >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${year}-08-01`;
}

/**
 * Students enrolled in sacramental prep who have missed more than 75% of
 * their group's class sessions this school year. A "session" is any date
 * where someone in the same group checked in (or any check-in date at all,
 * for students without a group). Needs at least 4 sessions to flag anyone.
 */
export function getSacramentPrepAlerts(): PrepAlert[] {
  const db = getDb();
  const since = schoolYearStart();

  const prepStudents = db.prepare(`
    SELECT s.id, s.first_name, s.last_name, s.grade, s.group_id, s.sacrament_prep,
           g.name as group_name,
           (SELECT c.first_name || ' ' || c.last_name FROM contacts c
             WHERE c.student_id = s.id AND c.phone IS NOT NULL
             ORDER BY c.is_primary DESC LIMIT 1) as contact_name,
           (SELECT c.phone FROM contacts c
             WHERE c.student_id = s.id AND c.phone IS NOT NULL
             ORDER BY c.is_primary DESC LIMIT 1) as contact_phone
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1 AND s.sacrament_prep IS NOT NULL AND s.sacrament_prep != ''
  `).all() as (Omit<PrepAlert, 'attended' | 'sessions' | 'missed_pct'> & { group_id?: number })[];

  const alerts: PrepAlert[] = [];
  for (const s of prepStudents) {
    // Class sessions = distinct dates their group met this school year
    const sessions = (s.group_id
      ? db.prepare(`
          SELECT COUNT(DISTINCT a.date) as n FROM attendance a
          JOIN students st ON st.id = a.student_id
          WHERE a.check_in_time IS NOT NULL AND a.date >= ? AND st.group_id = ?
        `).get(since, s.group_id)
      : db.prepare(`
          SELECT COUNT(DISTINCT date) as n FROM attendance
          WHERE check_in_time IS NOT NULL AND date >= ?
        `).get(since)) as { n: number };

    if (sessions.n < 4) continue; // not enough class history to judge

    const attended = (db.prepare(`
      SELECT COUNT(DISTINCT date) as n FROM attendance
      WHERE student_id = ? AND check_in_time IS NOT NULL AND date >= ?
    `).get(s.id, since) as { n: number }).n;

    const missedPct = 1 - attended / sessions.n;
    if (missedPct > 0.75) {
      alerts.push({
        id: s.id,
        first_name: s.first_name,
        last_name: s.last_name,
        grade: s.grade,
        group_name: s.group_name,
        sacrament_prep: s.sacrament_prep,
        attended,
        sessions: sessions.n,
        missed_pct: Math.round(missedPct * 100),
        contact_name: s.contact_name,
        contact_phone: s.contact_phone,
      });
    }
  }
  return alerts.sort((a, b) => b.missed_pct - a.missed_pct);
}

// ─── Weekly summary data ───────────────────────────────────────
/**
 * SQL fragment matching birthdays in the next 7 days. Written as an explicit
 * CASE because a plain BETWEEN on 'MM-DD' silently returns nothing across the
 * new year, when the window start ('12-28') sorts after its end ('01-04').
 * Expects the students table to be aliased `s`.
 */
const BIRTHDAY_WINDOW = `(
  CASE WHEN strftime('%m-%d','now') <= strftime('%m-%d','now','+7 days')
    THEN strftime('%m-%d', s.date_of_birth) BETWEEN strftime('%m-%d','now') AND strftime('%m-%d','now','+7 days')
    ELSE strftime('%m-%d', s.date_of_birth) >= strftime('%m-%d','now')
      OR strftime('%m-%d', s.date_of_birth) <= strftime('%m-%d','now','+7 days')
  END
)`;

export function getWeeklySummaryData() {
  const db = getDb();
  const attendance = db.prepare(`
    SELECT date, COUNT(*) as count FROM attendance
    WHERE check_in_time IS NOT NULL AND date >= date('now', '-7 days')
    GROUP BY date ORDER BY date
  `).all() as { date: string; count: number }[];

  const newStudents = db.prepare(`
    SELECT first_name, last_name FROM students
    WHERE is_active = 1 AND enrolled_date >= date('now', '-7 days')
  `).all() as { first_name: string; last_name: string }[];

  const newGuests = db.prepare(`
    SELECT first_name, last_name, visit_count FROM guests
    WHERE created_at >= datetime('now', '-7 days')
  `).all() as { first_name: string; last_name: string; visit_count: number }[];

  const birthdays = db.prepare(`
    SELECT s.first_name, s.last_name, s.date_of_birth FROM students s
    WHERE s.is_active = 1 AND s.date_of_birth IS NOT NULL AND ${BIRTHDAY_WINDOW}
  `).all() as { first_name: string; last_name: string; date_of_birth: string }[];

  return {
    attendance, newStudents, newGuests, birthdays,
    absent: getAbsentStudents(21),
    prepAlerts: getSacramentPrepAlerts(),
  };
}

export interface GroupSummaryData {
  attendance: { date: string; count: number }[];
  newStudents: { first_name: string; last_name: string; group_name: string | null }[];
  birthdays: { first_name: string; last_name: string; date_of_birth: string }[];
  absent: {
    first_name: string; last_name: string; group_name: string | null;
    last_seen: string; contact_name: string | null; contact_phone: string | null;
  }[];
  groupNames: string[];
}

/**
 * The weekly recap a catechist or core team member sees: their own groups only.
 * `groupIds` empty means the person has no group assignments and so gets nothing
 * — never the whole parish. `includeContacts` reflects can_view_contacts and
 * decides whether follow-up phone numbers appear at all.
 */
export function getGroupSummaryData(groupIds: number[], includeContacts: boolean): GroupSummaryData {
  const db = getDb();
  if (groupIds.length === 0) {
    return { attendance: [], newStudents: [], birthdays: [], absent: [], groupNames: [] };
  }
  const ph = groupIds.map(() => '?').join(',');

  const groupNames = (db.prepare(`SELECT name FROM groups WHERE id IN (${ph}) ORDER BY name`)
    .all(...groupIds) as { name: string }[]).map(g => g.name);

  const attendance = db.prepare(`
    SELECT a.date, COUNT(*) as count
    FROM attendance a JOIN students s ON s.id = a.student_id
    WHERE a.check_in_time IS NOT NULL AND a.date >= date('now','-7 days')
      AND s.group_id IN (${ph})
    GROUP BY a.date ORDER BY a.date
  `).all(...groupIds) as { date: string; count: number }[];

  const newStudents = db.prepare(`
    SELECT s.first_name, s.last_name, g.name as group_name
    FROM students s LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1 AND s.enrolled_date >= date('now','-7 days')
      AND s.group_id IN (${ph})
    ORDER BY s.last_name
  `).all(...groupIds) as GroupSummaryData['newStudents'];

  const birthdays = db.prepare(`
    SELECT s.first_name, s.last_name, s.date_of_birth
    FROM students s
    WHERE s.is_active = 1 AND s.date_of_birth IS NOT NULL
      AND s.group_id IN (${ph}) AND ${BIRTHDAY_WINDOW}
  `).all(...groupIds) as GroupSummaryData['birthdays'];

  const contactCols = includeContacts
    ? `(SELECT c.first_name || ' ' || c.last_name FROM contacts c
         WHERE c.student_id = s.id AND c.phone IS NOT NULL
         ORDER BY c.is_primary DESC LIMIT 1) as contact_name,
       (SELECT c.phone FROM contacts c
         WHERE c.student_id = s.id AND c.phone IS NOT NULL
         ORDER BY c.is_primary DESC LIMIT 1) as contact_phone`
    : `NULL as contact_name, NULL as contact_phone`;

  const absent = db.prepare(`
    SELECT s.first_name, s.last_name, g.name as group_name,
           MAX(a.date) as last_seen, ${contactCols}
    FROM students s
    JOIN attendance a ON a.student_id = s.id AND a.check_in_time IS NOT NULL
    LEFT JOIN groups g ON g.id = s.group_id
    WHERE s.is_active = 1 AND s.group_id IN (${ph})
    GROUP BY s.id
    HAVING MAX(a.date) < date('now','-21 days')
    ORDER BY last_seen ASC
  `).all(...groupIds) as GroupSummaryData['absent'];

  return { attendance, newStudents, birthdays, absent, groupNames };
}

export interface SummaryRecipient {
  id: number;
  name: string;
  email: string;
  role: string;
  groupIds: number[];
  includeContacts: boolean;
}

/** Active users in `role` who haven't opted out and have at least one group. */
export function getSummaryRecipients(role: string): SummaryRecipient[] {
  const db = getDb();
  const users = db.prepare(`
    SELECT id, name, email, role FROM users
    WHERE role = ? AND is_active = 1 AND weekly_email = 1 AND email IS NOT NULL AND email != ''
  `).all(role) as { id: number; name: string; email: string; role: string }[];

  return users.map(u => {
    const access = db.prepare(
      'SELECT group_id, can_view_contacts FROM user_group_access WHERE user_id = ?'
    ).all(u.id) as { group_id: number; can_view_contacts: number }[];
    return {
      ...u,
      groupIds: access.map(a => a.group_id),
      // Only share phone numbers if they may see contacts for every group they'd
      // be reading about — the email has no per-group permission granularity.
      includeContacts: access.length > 0 && access.every(a => a.can_view_contacts === 1),
    };
  }).filter(r => r.groupIds.length > 0);
}
