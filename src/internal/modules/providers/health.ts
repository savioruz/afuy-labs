// "Uji koneksi & key": the smallest real request per kind of provider.
import { KEYLESS_PROTOCOLS } from '#lib/providerCatalogue.js';
import { AppError, messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { requestJson } from '../research/http.ts';
import { providerFetch, providerImages, providerSearch } from '../research/repository.ts';
import type { ProviderWithSecret, TestResult } from './model.ts';

export async function checkProvider(provider: ProviderWithSecret): Promise<TestResult> {
  if (!provider.secret && !KEYLESS_PROTOCOLS.includes(provider.protocol)) return { ok: false, detail: t('health.noKey') };
  try {
    return { ok: true, detail: await CHECKS[provider.kind](provider) };
  } catch (error) {
    // Keep the message useful but never echo anything key-shaped.
    const message = messageOf(error)
      .replace(/[A-Za-z0-9_-]{24,}/g, '…')
      .slice(0, 260);
    const hint = /^40[13]\b/.test(message) ? t('health.hintRejected') : /^404\b/.test(message) ? t('health.hintEndpoint') : '';
    return { ok: false, detail: `${provider.label}: ${message}${hint}` };
  }
}

const CHECKS: Record<ProviderWithSecret['kind'], (provider: ProviderWithSecret) => Promise<string>> = {
  agent: checkModel,
  async tts(provider) {
    return provider.protocol === 'elevenlabs' ? checkElevenLabs(provider) : checkModel(provider);
  },
  async image_gen(provider) {
    if (provider.protocol !== 'replicate') return checkModel(provider);
    await requestJson(`${provider.base_url}/models/${provider.model}`, { headers: { authorization: `Bearer ${provider.secret}` } });
    return t('health.replicateOk', { model: provider.model });
  },
  async web_search(provider) {
    const rows = await providerSearch(provider, t('health.searchQuery'), 3, 'id');
    if (!rows.length) throw new AppError('health.searchEmpty');
    return t('health.searchOk', { n: rows.length, url: rows[0].url });
  },
  async web_fetch(provider) {
    const page = await providerFetch(provider, 'https://example.com');
    if (!page.text) throw new AppError('health.fetchNoText');
    return t('health.fetchOk', { title: page.title, n: page.text.length });
  },
  async image_search(provider) {
    const rows = await providerImages(provider, t('health.imagesQuery'), 3);
    if (!rows.length) throw new AppError('health.imagesEmpty');
    return t('health.imagesOk', { n: rows.length, url: rows[0].imageUrl });
  }
};

async function checkModel(provider: ProviderWithSecret): Promise<string> {
  const base = provider.base_url;
  if (provider.protocol === 'anthropic') {
    await requestJson(`${base.endsWith('/v1') ? base : `${base}/v1`}/messages`, {
      headers: { 'x-api-key': provider.secret, 'anthropic-version': '2023-06-01' },
      body: { model: provider.model, max_tokens: 1, messages: [{ role: 'user', content: 'ping' }] }
    });
    return t('health.modelOk', { model: provider.model });
  }
  await requestJson(`${base}/models`, { headers: { authorization: `Bearer ${provider.secret}` } });
  return t('health.modelsOk');
}

/** A configured voice is tested end to end: a Library voice never added to the workspace answers voice_not_found. */
async function checkElevenLabs(provider: ProviderWithSecret): Promise<string> {
  const root = provider.base_url.endsWith('/v1') ? provider.base_url : `${provider.base_url}/v1`;
  const headers = { 'xi-api-key': provider.secret };
  if (!provider.voice) {
    const { voices = [] } = await requestJson<{ voices?: { name: string; voice_id: string }[] }>(`${root}/voices`, { headers });
    return t('health.voicesOk', {
      n: voices.length,
      list: voices
        .slice(0, 5)
        .map((voice) => `${voice.name} (${voice.voice_id})`)
        .join(', ')
    });
  }
  const voiceId = encodeURIComponent(provider.voice);
  const voice = await requestJson<{ name?: string; category?: string }>(`${root}/voices/${voiceId}`, { headers }).catch((error) => {
    if (!messageOf(error).includes('voice_not_found')) throw error;
    throw new AppError('health.voiceMissing', { voice: provider.voice ?? '' });
  });
  const res = await fetch(`${root}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ text: t('health.testText'), model_id: provider.model || 'eleven_multilingual_v2' }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!res.ok) throw new AppError('health.synthFailed', { status: res.status, detail: (await res.text()).slice(0, 160) });
  return t('health.voiceOk', {
    voice: [voice.name, voice.category].filter(Boolean).join(' · '),
    kb: Math.round((await res.arrayBuffer()).byteLength / 1024)
  });
}
