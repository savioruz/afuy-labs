// Image generator adapters. Each returns the bytes of one finished picture.
import { AppError } from '../../shared/errors.ts';
import type { LlmEndpoint } from '../llm/model.ts';
import { requestJson } from '../research/http.ts';

interface OpenAIImages {
  data?: { b64_json?: string; url?: string }[];
}

interface Prediction {
  status: 'starting' | 'processing' | 'succeeded' | 'failed' | 'canceled';
  output?: string | string[] | null;
  error?: string | null;
  urls: { get: string };
}

const POLL_LIMIT = 90;

/** Generate one vertical picture. */
export async function generateImage(endpoint: LlmEndpoint, prompt: string): Promise<Buffer> {
  const base = endpoint.base_url.replace(/\/+$/, '');
  const headers = { authorization: `Bearer ${endpoint.secret}` };
  if (endpoint.protocol === 'replicate') return download(await replicate(base, headers, endpoint.model, prompt));
  const { data } = await requestJson<OpenAIImages>(base.endsWith('/images/generations') ? base : `${base}/images/generations`, {
    headers,
    body: { model: endpoint.model, prompt, size: '1024x1536', n: 1 },
    timeout: 180_000
  });
  if (data?.[0]?.b64_json) return Buffer.from(data[0].b64_json, 'base64');
  if (data?.[0]?.url) return download(data[0].url);
  throw new AppError('errors.images.emptyResponse');
}

/** Replicate runs a model as a prediction: create it, then poll until it settles. */
async function replicate(base: string, headers: Record<string, string>, model: string, prompt: string): Promise<string> {
  let prediction = await requestJson<Prediction>(`${base}/models/${model}/predictions`, {
    headers: { ...headers, prefer: 'wait=55' },
    body: { input: { prompt, aspect_ratio: '9:16' } },
    timeout: 70_000
  });
  for (let poll = 0; (prediction.status === 'starting' || prediction.status === 'processing') && poll < POLL_LIMIT; poll += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    prediction = await requestJson<Prediction>(prediction.urls.get, { headers });
  }
  const url = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  if (prediction.status !== 'succeeded' || !url)
    throw new AppError('errors.images.predictionFailed', { status: prediction.status, reason: prediction.error ?? '' });
  return url;
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new AppError('errors.images.download', { status: res.status });
  return Buffer.from(await res.arrayBuffer());
}
