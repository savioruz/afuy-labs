import { KIND_LABELS, PROTOCOL_LABELS, protocolsFor } from '#lib/providerCatalogue.js';
import type { ProviderBackup, ProviderKind, ProviderRow } from './model.ts';

export type ProviderInput = Pick<ProviderRow, 'protocol' | 'label' | 'base_url' | 'model' | 'voice'>;
export type ProviderUpdate = ProviderInput & Pick<ProviderRow, 'enabled' | 'price_in' | 'price_out' | 'price_unit'>;

const MODEL_REQUIRED: ProviderKind[] = ['agent', 'image_gen'];

export function parseKind(value: FormDataEntryValue | null): ProviderKind {
  const kind = String(value ?? '');
  if (!(kind in KIND_LABELS)) throw new Error('Jenis provider tidak dikenal.');
  return kind as ProviderKind;
}

export function parseProvider(form: FormData, kind: ProviderKind): ProviderInput {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  const input = { protocol: text('protocol'), label: text('label'), base_url: text('baseUrl').replace(/\/+$/, ''), model: text('model'), voice: text('voice') || null };
  if (!input.label) throw new Error('Label wajib diisi.');
  if (!input.base_url) throw new Error('Base URL wajib diisi.');
  if (!input.model && MODEL_REQUIRED.includes(kind)) throw new Error('Model wajib diisi.');
  const allowed = protocolsFor(kind);
  if (!allowed.includes(input.protocol)) {
    throw new Error(`Protokol ${PROTOCOL_LABELS[input.protocol] ?? input.protocol} tidak dipakai untuk ${KIND_LABELS[kind]}. Pilihan: ${allowed.join(', ')}.`);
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
    throw new Error('Berkas bukan JSON yang valid.');
  }
  if (!Array.isArray(data.providers) || !data.providers.length) throw new Error('Berkas providers kosong.');
  return { version: 1, exportedAt: data.exportedAt ?? '', providers: data.providers, credentials: data.credentials ?? [], routes: data.routes ?? [] };
}
