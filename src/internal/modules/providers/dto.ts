import { KIND_LABELS, PROTOCOL_LABELS, protocolsFor } from '#lib/providerCatalogue.js';
import type { MessageKey } from '#lib/i18n/index.ts';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import type { ProviderBackup, ProviderKind, ProviderRow } from './model.ts';

export type ProviderInput = Pick<ProviderRow, 'protocol' | 'label' | 'base_url' | 'model' | 'voice'>;
export type ProviderUpdate = ProviderInput & Pick<ProviderRow, 'enabled' | 'price_in' | 'price_out' | 'price_unit'>;

const MODEL_REQUIRED: ProviderKind[] = ['agent', 'image_gen'];

export function parseKind(value: FormDataEntryValue | null): ProviderKind {
  const kind = String(value ?? '');
  if (!(kind in KIND_LABELS)) throw new AppError('errors.provider.kind');
  return kind as ProviderKind;
}

export function parseProvider(form: FormData, kind: ProviderKind): ProviderInput {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  const input = {
    protocol: text('protocol'),
    label: text('label'),
    base_url: text('baseUrl').replace(/\/+$/, ''),
    model: text('model'),
    voice: text('voice') || null
  };
  if (!input.label) throw new AppError('errors.provider.label');
  if (!input.base_url) throw new AppError('errors.provider.baseUrl');
  if (!input.model && MODEL_REQUIRED.includes(kind)) throw new AppError('errors.provider.model');
  const allowed = protocolsFor(kind);
  if (!allowed.includes(input.protocol)) {
    throw new AppError('errors.provider.protocolMismatch', {
      protocol: t((PROTOCOL_LABELS[input.protocol] ?? input.protocol) as MessageKey),
      kind: t(KIND_LABELS[kind] as MessageKey),
      allowed: allowed.join(', ')
    });
  }
  return input;
}

export function parseProviderUpdate(form: FormData, kind: ProviderKind): ProviderUpdate {
  const price = (name: string) => Math.max(0, Number(form.get(name)) || 0);
  return {
    ...parseProvider(form, kind),
    enabled: form.get('enabled') === 'on' ? 1 : 0,
    price_in: price('priceIn'),
    price_out: price('priceOut'),
    price_unit: price('priceUnit')
  };
}

export function parseBackup(text: string): ProviderBackup {
  let data: Partial<ProviderBackup>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AppError('errors.provider.badJson');
  }
  if (!Array.isArray(data.providers) || !data.providers.length) throw new AppError('errors.provider.emptyBackup');
  return {
    version: 1,
    exportedAt: data.exportedAt ?? '',
    providers: data.providers,
    credentials: data.credentials ?? [],
    routes: data.routes ?? []
  };
}
