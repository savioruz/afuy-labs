// "Uji koneksi & key": the smallest real request per kind of provider.
import { KEYLESS_PROTOCOLS } from '#lib/providerCatalogue.js';
import { messageOf } from '../../shared/errors.ts';
import { requestJson } from '../research/http.ts';
import { providerFetch, providerImages, providerSearch } from '../research/repository.ts';
import type { ProviderWithSecret, TestResult } from './model.ts';

export async function checkProvider(provider: ProviderWithSecret): Promise<TestResult> {
  if (!provider.secret && !KEYLESS_PROTOCOLS.includes(provider.protocol)) return { ok: false, detail: 'Belum ada API key tersimpan.' };
  try {
    return { ok: true, detail: await CHECKS[provider.kind](provider) };
  } catch (error) {
    // Keep the message useful but never echo anything key-shaped.
    const message = messageOf(error).replace(/[A-Za-z0-9_-]{24,}/g, '…').slice(0, 260);
    const hint = /^40[13]\b/.test(message) ? ' (kunci ditolak)' : /^404\b/.test(message) ? ' (endpoint tidak cocok dengan base URL)' : '';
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
    return `Kunci diterima; model ${provider.model} tersedia.`;
  },
  async web_search(provider) {
    const rows = await providerSearch(provider, 'berita teknologi', 3, 'id');
    if (!rows.length) throw new Error('menjawab tanpa hasil');
    return `${rows.length} hasil, mis. ${rows[0].url}`;
  },
  async web_fetch(provider) {
    const page = await providerFetch(provider, 'https://example.com');
    if (!page.text) throw new Error('menjawab tanpa teks');
    return `“${page.title}”, ${page.text.length} karakter.`;
  },
  async image_search(provider) {
    const rows = await providerImages(provider, 'gunung merapi', 3);
    if (!rows.length) throw new Error('menjawab tanpa kandidat gambar');
    return `${rows.length} kandidat gambar, mis. ${rows[0].imageUrl}`;
  }
};

async function checkModel(provider: ProviderWithSecret): Promise<string> {
  const base = provider.base_url;
  if (provider.protocol === 'anthropic') {
    await requestJson(`${base.endsWith('/v1') ? base : `${base}/v1`}/messages`, {
      headers: { 'x-api-key': provider.secret, 'anthropic-version': '2023-06-01' },
      body: { model: provider.model, max_tokens: 1, messages: [{ role: 'user', content: 'ping' }] }
    });
    return `Model ${provider.model} menjawab.`;
  }
  await requestJson(`${base}/models`, { headers: { authorization: `Bearer ${provider.secret}` } });
  return 'Kunci diterima; endpoint /models menjawab 200.';
}

/** A configured voice is tested end to end: a Library voice never added to the workspace answers voice_not_found. */
async function checkElevenLabs(provider: ProviderWithSecret): Promise<string> {
  const root = provider.base_url.endsWith('/v1') ? provider.base_url : `${provider.base_url}/v1`;
  const headers = { 'xi-api-key': provider.secret };
  if (!provider.voice) {
    const { voices = [] } = await requestJson<{ voices?: { name: string; voice_id: string }[] }>(`${root}/voices`, { headers });
    return `Kunci diterima · ${voices.length} voice: ${voices.slice(0, 5).map((voice) => `${voice.name} (${voice.voice_id})`).join(', ')}`;
  }
  const voiceId = encodeURIComponent(provider.voice);
  const voice = await requestJson<{ name?: string; category?: string }>(`${root}/voices/${voiceId}`, { headers }).catch((error) => {
    if (!messageOf(error).includes('voice_not_found')) throw error;
    throw new Error(`voice ${provider.voice} tidak ada di workspace ini. Voice dari Library harus ditambahkan dulu (ElevenLabs → Voices → Add to my voices)`);
  });
  const res = await fetch(`${root}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'Uji suara.', model_id: provider.model || 'eleven_multilingual_v2' }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!res.ok) throw new Error(`${res.status} sintesis gagal: ${(await res.text()).slice(0, 160)}`);
  return `Voice ${[voice.name, voice.category].filter(Boolean).join(' · ')} siap: 1 kalimat uji → ${Math.round((await res.arrayBuffer()).byteLength / 1024)} KB audio.`;
}
