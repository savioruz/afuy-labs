// Credentials at rest: AES-256-GCM, key from env or a 0600 file next to the database.
// The key never lives in SQLite, so a copied studio.db alone cannot reveal a secret.
import crypto from 'node:crypto';
import { AppError } from './errors.ts';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';

let cachedKey: Buffer | undefined;

function loadKey() {
  if (cachedKey) return cachedKey;
  const fromEnv = process.env.STUDIO_SECRET_KEY;
  if (fromEnv) {
    const raw = Buffer.from(fromEnv, 'base64');
    if (raw.length !== 32) throw new AppError('errors.secret.keyEnv');
    cachedKey = raw;
    return raw;
  }
  fs.mkdirSync(path.dirname(config.secretKeyPath), { recursive: true });
  if (fs.existsSync(config.secretKeyPath)) {
    const raw = Buffer.from(fs.readFileSync(config.secretKeyPath, 'utf8').trim(), 'base64');
    if (raw.length !== 32) throw new AppError('errors.secret.keyFile', { path: config.secretKeyPath });
    cachedKey = raw;
    return raw;
  }
  const raw = crypto.randomBytes(32);
  fs.writeFileSync(config.secretKeyPath, raw.toString('base64') + '\n', { mode: 0o600 });
  try {
    fs.chmodSync(config.secretKeyPath, 0o600);
  } catch {}
  cachedKey = raw;
  return raw;
}

export function keyId() {
  return crypto.createHash('sha256').update(loadKey()).digest('hex').slice(0, 8);
}

export function seal(plain: string): { secretEnc: string; keyId: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', loadKey(), iv);
  const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return {
    secretEnc: Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64'),
    keyId: keyId()
  };
}

export function open(sealed: string): string {
  const raw = Buffer.from(sealed, 'base64');
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const body = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', loadKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
}
