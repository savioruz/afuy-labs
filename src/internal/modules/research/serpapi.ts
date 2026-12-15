// One SerpAPI client for link lookups and trending. Every call is written to serpapi_calls,
// so the monthly budget in Settings counts real usage.
import { AppError, messageOf } from '../../shared/errors.ts';
import { run } from '../../shared/db.ts';
import { providerWithProtocol } from '../providers/service.ts';
import { requestJson } from './http.ts';

export type SerpapiParams = Record<string, string | number>;

interface SerpapiResponse {
  error?: string;
  search_metadata?: { status?: string };
  [key: string]: unknown;
}

/** Any enabled SerpAPI provider with a key, preferring the web search route. */
export function requireSerpapi() {
  const provider = providerWithProtocol('serpapi');
  if (!provider) throw new AppError('errors.serpapi.missing');
  return provider;
}

export async function serpapiCall<T extends SerpapiResponse>(params: SerpapiParams, purpose: string, query = ''): Promise<T> {
  const provider = requireSerpapi();
  const base = provider.base_url.replace(/\/+$/, '');
  const url = `${base}/search?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: provider.secret })}`;
  let rows: T | null = null;
  let reason: string | null = null;
  try {
    rows = await requestJson<T & SerpapiResponse>(url, { timeout: 45_000 });
    if (rows.error) throw new Error(rows.error);
  } catch (error) {
    reason = messageOf(error);
  }
  run(
    'INSERT INTO serpapi_calls (purpose, query, credits, ok, note) VALUES (?, ?, ?, ?, ?)',
    purpose,
    query.slice(0, 200),
    rows ? 1 : 0,
    rows ? 1 : 0,
    reason
  );
  if (!rows) throw new AppError('errors.serpapi.failed', { reason: reason ?? '' });
  return rows;
}
