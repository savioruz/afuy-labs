// Provider registry: base URL + model + protocol, with the secret kept in a separate
// encrypted row. Every change also rewrites the backup file beside the database.
import { KEYLESS_PROTOCOLS, KIND_LABELS } from '#lib/providerCatalogue.js';
import type { MessageKey } from '#lib/i18n/index.ts';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { open, seal } from '../../shared/secretbox.ts';
import type { WebProvider } from '../research/model.ts';
import { saveProviderBackup } from './backup.ts';
import { parseKind, parseProvider, parseProviderUpdate } from './dto.ts';
import { checkProvider } from './health.ts';
import type { Provider, ProviderRow, ProviderWithSecret, Task, TestResult } from './model.ts';
import {
  deleteProvider,
  findCredential,
  findProvider,
  findRoute,
  insertProvider,
  listProviders,
  saveCheck,
  saveCredential,
  saveProvider,
  saveRoute
} from './repository.ts';

const TASKS = Object.keys(KIND_LABELS) as Task[];

function requireProvider(id: number): Provider {
  const provider = findProvider(id);
  if (!provider) throw new AppError('errors.provider.notFound');
  return provider;
}

export function addProvider(form: FormData): number {
  const kind = parseKind(form.get('kind'));
  const id = insertProvider(kind, parseProvider(form, kind));
  saveProviderBackup();
  return id;
}

export function updateProvider(id: number, form: FormData) {
  saveProvider(id, parseProviderUpdate(form, requireProvider(id).kind));
  saveProviderBackup();
}

export function removeProvider(id: number): Provider {
  const provider = requireProvider(id);
  deleteProvider(id);
  saveProviderBackup();
  return provider;
}

/** Store/replace the API key. Only the last four characters stay visible afterwards. */
export function saveSecret(id: number, secret: string) {
  const value = secret.trim();
  if (!value) throw new AppError('errors.provider.emptySecret');
  const { secretEnc, keyId } = seal(value);
  saveCredential({
    provider_id: requireProvider(id).id,
    secret_enc: secretEnc,
    key_id: keyId,
    last4: value.slice(-4),
    status: 'unchecked',
    last_checked_at: null
  });
  saveProviderBackup();
}

export async function testProvider(id: number): Promise<TestResult> {
  const result = await checkProvider(withSecret(requireProvider(id)));
  saveCheck(id, result.ok);
  saveProviderBackup();
  return result;
}

export function saveRoutes(form: FormData) {
  for (const task of TASKS) {
    saveRoute({
      task,
      provider_id: Number(form.get(`primary_${task}`)) || null,
      fallback_provider_id: Number(form.get(`fallback_${task}`)) || null
    });
  }
  saveProviderBackup();
}

function withSecret(provider: Provider): ProviderWithSecret {
  const credential = findCredential(provider.id);
  return { ...provider, secret: credential ? open(credential.secret_enc) : '' };
}

/**
 * The provider that serves a task: primary, then fallback; it must be enabled and have a key
 * unless its protocol needs none. Image search falls back to the web search route.
 */
export function providerFor(task: Task): ProviderWithSecret | null {
  const route = findRoute(task);
  for (const id of [route?.provider_id, route?.fallback_provider_id]) {
    const provider = id ? findProvider(id) : undefined;
    if (provider?.enabled && (provider.last4 || KEYLESS_PROTOCOLS.includes(provider.protocol))) return withSecret(provider);
  }
  return task === 'image_search' ? providerFor('web_search') : null;
}

/** The routed provider when it speaks this protocol, else any enabled provider that does. */
export function providerWithProtocol(protocol: string): ProviderWithSecret | null {
  const routed = providerFor('web_search');
  if (routed?.protocol === protocol) return routed;
  const row = listProviders().find((provider) => provider.enabled && provider.protocol === protocol && provider.last4);
  return row ? withSecret(row) : null;
}

export function requireProviderFor(task: Task): ProviderWithSecret {
  const provider = providerFor(task);
  if (!provider) throw new AppError('errors.provider.routeMissing', { task: t(KIND_LABELS[task] as MessageKey) });
  return provider;
}

export function webProviderFor(task: 'web_search' | 'web_fetch' | 'image_search'): WebProvider | null {
  const provider = providerFor(task);
  return (
    provider && {
      protocol: provider.protocol,
      base_url: provider.base_url,
      model: provider.model,
      secret: provider.secret,
      label: provider.label
    }
  );
}

export function estimateCost(
  provider: Pick<ProviderRow, 'price_in' | 'price_out' | 'price_unit'>,
  { tokensIn = 0, tokensOut = 0, units = 0 }
): number {
  return (tokensIn / 1_000_000) * provider.price_in + (tokensOut / 1_000_000) * provider.price_out + units * provider.price_unit;
}
