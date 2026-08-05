import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { getDb } from './db';

const BACKUP_DIR = process.env.BACKUP_DIR
  ? path.resolve(process.cwd(), process.env.BACKUP_DIR)
  : path.resolve(process.cwd(), 'backups');

const KEEP_BACKUPS = 14; // keep two weeks of daily backups
const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface BackupInfo {
  filename: string;
  size: number;
  created_at: string;
}

function ensureDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// ── Google Drive mirroring ───────────────────────────────────────
// If Google Drive for desktop is installed, every backup is also copied
// into "My Drive/Church App Backups" and the Drive client syncs it to
// the cloud automatically. Override with GDRIVE_BACKUP_DIR in .env.local.

function findDriveBackupDir(): string | null {
  if (process.env.GDRIVE_BACKUP_DIR) {
    return path.resolve(process.env.GDRIVE_BACKUP_DIR);
  }
  try {
    const cloudStorage = path.join(os.homedir(), 'Library', 'CloudStorage');
    const drives = fs.readdirSync(cloudStorage).filter(d => d.startsWith('GoogleDrive-'));
    if (drives.length === 0) return null;
    const myDrive = path.join(cloudStorage, drives[0], 'My Drive');
    if (!fs.existsSync(myDrive)) return null;
    return path.join(myDrive, 'Church App Backups');
  } catch {
    return null;
  }
}

// ── Encryption for cloud copies ─────────────────────────────────
// The Google Drive copy leaves this computer, so it is encrypted with
// AES-256-GCM using BACKUP_ENCRYPTION_KEY from .env.local. Without a key,
// nothing is uploaded (fail secure) — local backups still work.
// Decrypt with:  node scripts/decrypt-backup.js <file.enc>

const ENC_MAGIC = Buffer.from('CHATTENC1');

function getEncryptionKey(): Buffer | null {
  const hex = process.env.BACKUP_ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  return Buffer.from(hex, 'hex');
}

function encryptFile(data: Buffer, key: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([ENC_MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

export function getDriveStatus(): { enabled: boolean; location: string | null; encrypted: boolean } {
  const dir = findDriveBackupDir();
  const hasKey = !!getEncryptionKey();
  return { enabled: !!dir && hasKey, location: dir, encrypted: hasKey };
}

function mirrorToDrive(localFile: string, filename: string) {
  const driveDir = findDriveBackupDir();
  if (!driveDir) return;
  const key = getEncryptionKey();
  if (!key) {
    console.warn(
      'Backup NOT copied to Google Drive: BACKUP_ENCRYPTION_KEY is not set in .env.local.\n' +
      'Generate one with: openssl rand -hex 32  (cloud copies are only uploaded encrypted).'
    );
    return;
  }
  try {
    if (!fs.existsSync(driveDir)) fs.mkdirSync(driveDir, { recursive: true });
    const encrypted = encryptFile(fs.readFileSync(localFile), key);
    fs.writeFileSync(path.join(driveDir, `${filename}.enc`), encrypted);
    // Prune Drive copies to the same retention as local; also remove any
    // old unencrypted copies from before encryption was enabled
    for (const f of fs.readdirSync(driveDir)) {
      if (f.endsWith('.db')) { try { fs.unlinkSync(path.join(driveDir, f)); } catch {} }
    }
    const driveFiles = fs.readdirSync(driveDir)
      .filter(f => f.endsWith('.enc'))
      .map(f => ({ f, mtime: fs.statSync(path.join(driveDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const old of driveFiles.slice(KEEP_BACKUPS)) {
      try { fs.unlinkSync(path.join(driveDir, old.f)); } catch {}
    }
  } catch (err) {
    console.error('Google Drive mirror failed (backup still saved locally):', err);
  }
}

export function listBackups(): BackupInfo[] {
  ensureDir();
  return fs.readdirSync(BACKUP_DIR)
    .filter(f => f.endsWith('.db'))
    .map(f => {
      const stat = fs.statSync(path.join(BACKUP_DIR, f));
      return { filename: f, size: stat.size, created_at: stat.mtime.toISOString() };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function createBackup(label = 'manual'): Promise<BackupInfo> {
  ensureDir();
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const filename = `church-${stamp}-${label}.db`;
  const dest = path.join(BACKUP_DIR, filename);

  // better-sqlite3's backup API produces a consistent snapshot even mid-write
  await getDb().backup(dest);

  mirrorToDrive(dest, filename);
  pruneOldBackups();
  const stat = fs.statSync(dest);
  return { filename, size: stat.size, created_at: stat.mtime.toISOString() };
}

function pruneOldBackups() {
  const backups = listBackups();
  for (const b of backups.slice(KEEP_BACKUPS)) {
    try { fs.unlinkSync(path.join(BACKUP_DIR, b.filename)); } catch {}
  }
}

export function getBackupPath(filename: string): string | null {
  // Prevent path traversal — only allow plain filenames that exist in the backup dir
  if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) return null;
  const full = path.join(BACKUP_DIR, filename);
  return fs.existsSync(full) ? full : null;
}

/** Create a backup if the newest one is older than 24h. Called opportunistically. */
export async function maybeAutoBackup(): Promise<void> {
  try {
    const backups = listBackups();
    const newest = backups[0];
    if (!newest || Date.now() - new Date(newest.created_at).getTime() > AUTO_BACKUP_INTERVAL_MS) {
      await createBackup('auto');
    }
  } catch (err) {
    console.error('Auto-backup failed:', err);
  }
}
