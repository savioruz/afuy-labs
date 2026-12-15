import { json, type RequestHandler } from '@sveltejs/kit';
import { parseTopic } from '../modules/assist/dto.ts';
import { suggestBrief, suggestSetup } from '../modules/assist/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { findPreset } from '../modules/presets/repository.ts';
import { listStyleOptions } from '../modules/styles/repository.ts';
import { messageOf } from '../shared/errors.ts';

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: 'Permintaan tidak valid.' }, { status: 400 });
  try {
    return json(await (body.mode === 'auto' ? setup(body) : brief(body)));
  } catch (error) {
    return json({ error: messageOf(error) }, { status: 502 });
  }
};

function brief(body: Record<string, unknown>) {
  const text = (name: string) => String(body[name] ?? '').trim();
  return suggestBrief({ title: text('title'), brief: text('brief'), styleId: Number(body.styleId), duration: Number(body.duration) || 30, language: text('language') || 'id' });
}

function setup(body: Record<string, unknown>) {
  const preset = findPreset(Number(body.presetId));
  if (!preset?.enabled) throw new Error('Preset platform tidak valid.');
  const styles = listStyleOptions();
  if (!styles.length) throw new Error('Belum ada style aktif. Sinkronkan library dulu.');
  return suggestSetup({ topic: parseTopic(body.topic), styles, niches: listNiches(), presetName: preset.name });
}
