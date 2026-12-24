// Speech and music adapters. Each returns the bytes of one finished MP3.
import { requestJson } from '../research/http.ts';
import type { AudioProvider, Voice } from './model.ts';

const ELEVEN_VOICE = '21m00Tcm4TlvDq8ikWAM';
const OPENAI_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'];
const MUSIC_MODELS = ['music_v1', 'music_v2', 'music_v2_5'];

const elevenRoot = (provider: AudioProvider) => `${provider.base_url.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1`;

/** A voice name of the other protocol would fail the call; null means the provider's default. */
export function usableVoice(voice: string | null, protocol: string): string | null {
  return voice && protocol === 'elevenlabs' && OPENAI_VOICES.includes(voice) ? null : voice;
}

export async function listVoices(provider: AudioProvider): Promise<Voice[]> {
  if (provider.protocol !== 'elevenlabs') return OPENAI_VOICES.map((id) => ({ id, label: id }));
  const { voices = [] } = await requestJson<{ voices?: { voice_id: string; name?: string }[] }>(`${elevenRoot(provider)}/voices`, {
    headers: { 'xi-api-key': provider.secret },
    timeout: 8000
  });
  return voices.map((voice) => ({ id: voice.voice_id, label: voice.name ?? voice.voice_id }));
}

export async function synthesize(provider: AudioProvider, text: string, voice: string | null): Promise<Buffer> {
  const chosen = voice || provider.voice;
  if (provider.protocol === 'elevenlabs') {
    return postForAudio(
      'ElevenLabs',
      `${elevenRoot(provider)}/text-to-speech/${encodeURIComponent(chosen || ELEVEN_VOICE)}?output_format=mp3_44100_128`,
      { 'xi-api-key': provider.secret },
      { text, model_id: provider.model || 'eleven_multilingual_v2' },
      120_000
    );
  }
  const base = provider.base_url.replace(/\/+$/, '');
  return postForAudio(
    'TTS',
    base.endsWith('/audio/speech') ? base : `${base}/audio/speech`,
    { authorization: `Bearer ${provider.secret}` },
    { model: provider.model || 'gpt-4o-mini-tts', voice: chosen || OPENAI_VOICES[0], input: text, response_format: 'mp3' },
    120_000
  );
}

/** ElevenLabs Music. The provider's TTS model id is not a music model, so it is not used here. */
export function composeMusic(provider: AudioProvider, prompt: string, seconds: number): Promise<Buffer> {
  const requested = process.env.STUDIO_MUSIC_MODEL ?? '';
  return postForAudio(
    'ElevenLabs Music',
    `${elevenRoot(provider)}/music`,
    { 'xi-api-key': provider.secret },
    {
      prompt,
      music_length_ms: Math.min(600_000, Math.max(3_000, Math.round(seconds * 1000))),
      model_id: MUSIC_MODELS.includes(requested) ? requested : 'music_v1',
      force_instrumental: true
    },
    180_000
  );
}

async function postForAudio(name: string, url: string, headers: Record<string, string>, body: object, timeout: number): Promise<Buffer> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout)
  });
  if (!res.ok) throw new Error(`${name} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200).replace(/\s+/g, ' ')}`);
  return Buffer.from(await res.arrayBuffer());
}
