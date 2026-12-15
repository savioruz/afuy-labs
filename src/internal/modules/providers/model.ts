export type ProviderKind = 'agent' | 'tts' | 'image_gen' | 'web_search' | 'web_fetch' | 'image_search';
/** Work that is routed to a provider. Every kind of provider serves the task of the same name. */
export type Task = ProviderKind;

export interface ProviderRow {
  id: number;
  kind: ProviderKind;
  protocol: string;
  label: string;
  base_url: string;
  model: string;
  voice: string | null;
  price_in: number;
  price_out: number;
  price_unit: number;
  enabled: number;
  created_at: string;
}

/** What pages may show: the provider and the state of its key, never the key itself. */
export interface Provider extends ProviderRow {
  last4: string | null;
  credential_status: 'unchecked' | 'ok' | 'error' | null;
  key_id: string | null;
  last_checked_at: string | null;
}

/** Server-side only. Never return this from a page load. */
export interface ProviderWithSecret extends Provider {
  secret: string;
}

export interface CredentialRow {
  provider_id: number;
  secret_enc: string;
  key_id: string;
  last4: string;
  status: 'unchecked' | 'ok' | 'error';
  last_checked_at: string | null;
}

export interface TaskRoute {
  task: Task;
  provider_id: number | null;
  fallback_provider_id: number | null;
}

export interface TestResult {
  ok: boolean;
  detail: string;
}

/** data/providers-backup.json: providers outside the database, keys still encrypted. */
export interface ProviderBackup {
  version: 1;
  exportedAt: string;
  providers: ProviderRow[];
  credentials: CredentialRow[];
  routes: TaskRoute[];
}
