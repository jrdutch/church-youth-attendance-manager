#!/usr/bin/env node
/**
 * Decrypt an encrypted backup downloaded from Google Drive.
 *
 * Usage:
 *   node scripts/decrypt-backup.js path/to/church-....db.enc
 *
 * Reads BACKUP_ENCRYPTION_KEY from .env.local (or the environment) and
 * writes the decrypted .db file next to the input file.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAGIC = Buffer.from('CHATTENC1');

function loadKey() {
  if (process.env.BACKUP_ENCRYPTION_KEY) return process.env.BACKUP_ENCRYPTION_KEY;
  const envPath = path.join(__dirname, '..', '.env.local');
  if (fs.existsSync(envPath)) {
    const m = fs.readFileSync(envPath, 'utf8').match(/^BACKUP_ENCRYPTION_KEY=([0-9a-fA-F]{64})/m);
    if (m) return m[1];
  }
  return null;
}

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/decrypt-backup.js <backup-file.db.enc>');
  process.exit(1);
}

const keyHex = loadKey();
if (!keyHex) {
  console.error('BACKUP_ENCRYPTION_KEY not found in .env.local or environment.');
  process.exit(1);
}

const data = fs.readFileSync(input);
if (!data.subarray(0, MAGIC.length).equals(MAGIC)) {
  console.error('This does not look like an encrypted backup (bad header).');
  process.exit(1);
}

const iv = data.subarray(MAGIC.length, MAGIC.length + 12);
const tag = data.subarray(MAGIC.length + 12, MAGIC.length + 28);
const ciphertext = data.subarray(MAGIC.length + 28);

const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
decipher.setAuthTag(tag);

let plain;
try {
  plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
} catch {
  console.error('Decryption failed — wrong key, or the file is corrupted.');
  process.exit(1);
}

const output = input.endsWith('.enc') ? input.slice(0, -4) : `${input}.decrypted.db`;
fs.writeFileSync(output, plain);
console.log(`Decrypted -> ${output}`);
console.log('To restore: stop the app, replace church.db with this file, restart.');
