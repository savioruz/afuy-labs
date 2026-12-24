import { all, count, get, run } from '../../shared/db.ts';
import type { ProviderInput, ProviderUpdate } from './dto.ts';
import type { CredentialRow, Provider, ProviderKind, ProviderRow, Task, TaskRoute } from './model.ts';

const PROVIDER_SELECT = `SELECT p.id, p.kind, p.protocol, p.label, p.base_url, p.model, p.voice, p.price_in, p.price_out, p.price_unit, p.enabled, p.created_at, c.last4, c.status AS credential_status, c.key_id, c.last_checked_at
  FROM providers p LEFT JOIN credentials c ON c.provider_id = p.id`;

export const countProviders = () => count('SELECT COUNT(*) AS n FROM providers');

export function listProviders() {
  return all<Provider>(`${PROVIDER_SELECT} ORDER BY p.kind, p.label`);
}

export function findProvider(id: number) {
  return get<Provider>(`${PROVIDER_SELECT} WHERE p.id = ?`, id);
}

export function insertProvider(kind: ProviderKind, { protocol, label, base_url, model, voice }: ProviderInput): number {
  return Number(
    run(
      'INSERT INTO providers (kind, protocol, label, base_url, model, voice) VALUES (?, ?, ?, ?, ?, ?)',
      kind,
      protocol,
      label,
      base_url,
      model,
      voice
    ).lastInsertRowid
  );
}

export function saveProvider(id: number, provider: ProviderUpdate) {
  run(
    `UPDATE providers SET protocol = ?, label = ?, base_url = ?, model = ?, voice = ?, enabled = ?, price_in = ?, price_out = ?, price_unit = ? WHERE id = ?`,
    provider.protocol,
    provider.label,
    provider.base_url,
    provider.model,
    provider.voice,
    provider.enabled,
    provider.price_in,
    provider.price_out,
    provider.price_unit,
    id
  );
}

export function deleteProvider(id: number) {
  run('DELETE FROM providers WHERE id = ?', id);
}

export function findCredential(providerId: number) {
  return get<CredentialRow>(
    'SELECT id, provider_id, secret_enc, key_id, last4, status, last_checked_at FROM credentials WHERE provider_id = ?',
    providerId
  );
}

export function saveCredential(credential: CredentialRow) {
  run(
    `INSERT INTO credentials (provider_id, secret_enc, key_id, last4, status, last_checked_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(provider_id) DO UPDATE SET secret_enc = excluded.secret_enc, key_id = excluded.key_id,
       last4 = excluded.last4, status = excluded.status, last_checked_at = excluded.last_checked_at`,
    credential.provider_id,
    credential.secret_enc,
    credential.key_id,
    credential.last4,
    credential.status,
    credential.last_checked_at
  );
}

export function saveCheck(providerId: number, ok: boolean) {
  run(`UPDATE credentials SET status = ?, last_checked_at = datetime('now') WHERE provider_id = ?`, ok ? 'ok' : 'error', providerId);
}

export function listRoutes() {
  return all<TaskRoute>('SELECT task, provider_id, fallback_provider_id FROM task_routes ORDER BY task');
}

export function findRoute(task: Task) {
  return get<TaskRoute>('SELECT task, provider_id, fallback_provider_id FROM task_routes WHERE task = ?', task);
}

export function saveRoute({ task, provider_id, fallback_provider_id }: TaskRoute) {
  run(
    `INSERT INTO task_routes (task, provider_id, fallback_provider_id) VALUES (?, ?, ?)
     ON CONFLICT(task) DO UPDATE SET provider_id = excluded.provider_id, fallback_provider_id = excluded.fallback_provider_id`,
    task,
    provider_id,
    fallback_provider_id
  );
}

// ---- backup: whole rows with their ids, so routes and credentials keep their relations

export function dumpProviders() {
  return {
    providers: all<ProviderRow>(
      'SELECT id, kind, protocol, label, base_url, model, voice, price_in, price_out, price_unit, enabled, created_at FROM providers ORDER BY id'
    ),
    credentials: all<CredentialRow>(
      'SELECT provider_id, secret_enc, key_id, last4, status, last_checked_at FROM credentials ORDER BY provider_id'
    )
  };
}

export function restoreProvider(provider: ProviderRow) {
  run(
    `INSERT INTO providers (id, kind, protocol, label, base_url, model, voice, price_in, price_out, price_unit, enabled, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
     ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, protocol = excluded.protocol, label = excluded.label,
       base_url = excluded.base_url, model = excluded.model, voice = excluded.voice, price_in = excluded.price_in,
       price_out = excluded.price_out, price_unit = excluded.price_unit, enabled = excluded.enabled`,
    provider.id,
    provider.kind,
    provider.protocol,
    provider.label,
    provider.base_url,
    provider.model ?? '',
    provider.voice ?? null,
    provider.price_in ?? 0,
    provider.price_out ?? 0,
    provider.price_unit ?? 0,
    provider.enabled ? 1 : 0,
    provider.created_at ?? null
  );
}

export function clearProviders() {
  run('DELETE FROM task_routes');
  run('DELETE FROM providers');
}
