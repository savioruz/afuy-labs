import { json, type RequestHandler } from '@sveltejs/kit';
import { parseTopic } from '../modules/assist/dto.ts';
import { getSettings } from '../modules/settings/repository.ts';
import { suggestBrief, suggestMusicIdea, suggestSetup } from '../modules/assist/service.ts';
import { listNiches } from '../modules/niches/repository.ts';
import { findPreset } from '../modules/presets/repository.ts';
import { listStyleOptions } from '../modules/styles/repository.ts';
import { AppError, messageOf } from '../shared/errors.ts';
import { t } from '../shared/i18n.ts';

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: t('errors.video.suggestInvalid') }, { status: 400 });
  try {
    return json(await (body.mode === 'auto' ? setup(body) : body.mode === 'music' ? music(body) : brief(body)));
  } catch (error) {
    return json({ error: messageOf(error) }, { status: 502 });
  }
};

function brief(body: Record<string, unknown>) {
  const text = (name: string) => String(body[name] ?? '').trim();
  return suggestBrief({
    title: text('title'),
    brief: text('brief'),
    styleId: Number(body.styleId),
    duration: Number(body.duration) || 30,
    language: text('language') || 'id'
  });
}

function music(body: Record<string, unknown>) {
  const text = (name: string) => String(body[name] ?? '').trim();
  const song = text('song').slice(0, 120);
  const artist = text('artist').slice(0, 120);
  if (!song || !artist) throw new AppError('errors.video.musicSongRequired');
  const nicheId = Number(body.nicheId) || null;
  return suggestMusicIdea({
    song,
    artist,
    topic: text('topic').slice(0, 900),
    mood: text('mood'),
    nicheName: listNiches().find((niche) => niche.id === nicheId)?.name ?? null,
    styles: listStyleOptions(),
    language: getSettings().default_language
  });
}

function setup(body: Record<string, unknown>) {
  const preset = findPreset(Number(body.presetId));
  if (!preset?.enabled) throw new AppError('errors.video.presetInvalid');
  const styles = listStyleOptions();
  if (!styles.length) throw new AppError('errors.video.noStylesActive');
  return suggestSetup({ topic: parseTopic(body.topic), styles, niches: listNiches(), presetName: preset.name });
}
