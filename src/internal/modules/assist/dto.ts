// Model replies are untrusted input: every field is bounded and every id must exist.
import type { Voice } from '../audio/model.ts';
import type { NicheChoice, SetupRequest, SetupSuggestion, StyleChoice, TopicClassification, TopicRequest } from './model.ts';

type Raw = Record<string, unknown>;

const line = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);

function parseObject(text: string): Raw {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Model tidak mengembalikan JSON. Coba lagi.');
  try {
    return JSON.parse(text.slice(start, end + 1)) as Raw;
  } catch {
    throw new Error('JSON dari model tidak valid. Coba lagi.');
  }
}

export function parseTopic(value: unknown): string {
  const topic = line(value, 400);
  if (topic.length < 3) throw new Error('Tulis topik minimal 3 karakter.');
  return topic;
}

export function parseBrief(text: string): string {
  const brief = text.trim().replace(/^["“]|["”]$/g, '').trim();
  if (!brief) throw new Error('Model mengembalikan brief kosong. Coba lagi atau ganti model.');
  return brief.slice(0, 900);
}

export function parseSetup(text: string, { styles, niches }: SetupRequest, voices: Voice[]): SetupSuggestion {
  const raw = parseObject(text);
  const style = findStyle(styles, raw.styleId);
  if (!style) throw new Error(`Model memilih style yang tidak tersedia (${line(raw.styleId, 40)}). Coba lagi.`);
  const asked = line(raw.voice, 80).toLowerCase();
  const voice = voices.find((item) => item.id.toLowerCase() === asked || item.label.toLowerCase() === asked);
  const { niche, newNiche } = parseNiche(raw, niches);
  return {
    ...parseStory(raw),
    styleId: style.id,
    styleName: style.name,
    language: line(raw.language, 12) || 'id',
    nicheId: niche?.id ?? null,
    nicheName: niche?.name ?? newNiche,
    newNiche,
    voice: voice?.id ?? null,
    voiceLabel: voice?.label ?? null,
    reason: line(raw.reason, 200) || null
  };
}

export function parseClassification(text: string, { niches }: TopicRequest): TopicClassification {
  const raw = parseObject(text);
  const { niche, newNiche } = parseNiche(raw, niches);
  return {
    ...parseStory(raw),
    nicheId: niche?.id ?? null,
    newNiche,
    confidence: Math.min(1, Math.max(0, Number(raw.confidence) || 0)),
    reason: line(raw.reason, 200) || null
  };
}

function parseStory(raw: Raw) {
  const title = line(raw.title, 120);
  const brief = line(raw.brief, 900);
  if (title.length < 3 || brief.length < 20) throw new Error('Model tidak memberi judul/brief yang layak. Coba lagi.');
  return { title, brief, duration: Math.min(180, Math.max(5, Math.round(Number(raw.duration) || 30))) };
}

function parseNiche(raw: Raw, niches: NicheChoice[]) {
  const niche = niches.find((item) => item.id === Number(raw.nicheId));
  return { niche, newNiche: niche ? null : line(raw.newNiche, 60) || null };
}

/** The id, or the name/slug some models echo instead of it. */
function findStyle(styles: StyleChoice[], value: unknown): StyleChoice | undefined {
  const text = line(value, 120).toLowerCase();
  return styles.find((style) => style.id === Number(text)) ?? styles.find((style) => [style.slug, style.name].some((name) => name.toLowerCase() === text));
}
