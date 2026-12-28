// Providers live in SQLite, so a re-created database used to mean re-entering every
// provider and API key. This file beside the database is rewritten on every provider change
// and restored when the table is empty. Keys stay encrypted by data/secret.key.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../shared/config.ts';
import { tx } from '../../shared/db.ts';
import { messageOf } from '../../shared/errors.ts';
import { parseJson } from '../../shared/json.ts';
import { keyId } from '../../shared/secretbox.ts';
import { parseBackup } from './dto.ts';
import type { ProviderBackup } from './model.ts';
import { clearProviders, countProviders, dumpProviders, listRoutes, restoreProvider, saveCredential, saveRoute } from './repository.ts';

const file = path.join(config.dataDir, 'providers-backup.json');

export function exportProviders(): ProviderBackup {
  return { version: 1, exportedAt: new Date().toISOString(), ...dumpProviders(), routes: listRoutes() };
}

export function saveProviderBackup() {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(exportProviders(), null, 2));
  fs.renameSync(temp, file);
}

export function backupInfo() {
  if (!fs.existsSync(file)) return null;
  const data = parseJson<Partial<ProviderBackup>>(fs.readFileSync(file, 'utf8'), {});
  return { exportedAt: data.exportedAt ?? null, providers: data.providers?.length ?? 0, credentials: data.credentials?.length ?? 0 };
}

/** Import a backup. Keys sealed with a different secret.key cannot be read, so they are skipped. */
export function importProviders(text: string, { replace = false } = {}) {
  const { providers, credentials, routes } = parseBackup(text);
  const currentKey = keyId();
  const readable = credentials.filter((credential) => credential.key_id === currentKey);
  tx(() => {
    if (replace) clearProviders();
    providers.forEach(restoreProvider);
    readable.forEach(saveCredential);
    routes.forEach(saveRoute);
  });
  return { providers: providers.length, keys: readable.length, skippedKeys: credentials.length - readable.length, routes: routes.length };
}

/** Refill an empty providers table after the database was re-created; says so in the log. */
export function restoreProvidersIfEmpty() {
  if (countProviders() > 0 || !backupInfo()?.providers) return;
  try {
    const result = importProviders(fs.readFileSync(file, 'utf8'));
    console.warn(
      `providers restored from ${file}: ${result.providers} providers, ${result.keys} keys, ${result.skippedKeys} keys skipped (different encryption key)`
    );
  } catch (error) {
    console.warn(`provider backup could not be restored: ${messageOf(error)}`);
  }
}
