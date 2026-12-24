import { isLocale, type Locale } from '#lib/i18n/locales.ts';
import { AppError } from '../../shared/errors.ts';
import type { StudioSettings } from './model.ts';

/** Read the Studio form; throws an AppError when a value is out of range. */
export function parseStudioForm(
  form: FormData
): Omit<StudioSettings, 'trending_auto' | 'trending_hour' | 'trending_region' | 'serpapi_budget'> {
  const whole = (
    name: string,
    min: number,
    max: number,
    key: 'errors.settings.concurrency' | 'errors.settings.renderWorkers' | 'errors.settings.subagents'
  ) => {
    const value = Number(form.get(name));
    if (!Number.isInteger(value) || value < min || value > max) throw new AppError(key);
    return value;
  };
  const volume = Number(form.get('music_volume_db'));
  if (!Number.isFinite(volume) || volume < -40 || volume > 0) throw new AppError('errors.settings.volume');
  const rawLocale = String(form.get('ui_language') ?? '');
  if (rawLocale && !isLocale(rawLocale)) throw new AppError('errors.settings.localeInvalid');
  const musicMax = Number(form.get('music_max_duration'));
  if (!Number.isInteger(musicMax) || musicMax < 3 || musicMax > 600) throw new AppError('errors.settings.musicMax');
  return {
    concurrency: whole('concurrency', 1, 4, 'errors.settings.concurrency'),
    render_workers: whole('render_workers', 1, 12, 'errors.settings.renderWorkers'),
    subagents: whole('subagents', 1, 8, 'errors.settings.subagents'),
    default_preset_id: Number(form.get('default_preset_id')),
    music_volume_db: volume,
    review_mode: form.get('review_mode') === 'on',
    default_language: String(form.get('default_language') ?? '').trim() || 'id',
    ui_language: (rawLocale || 'id') as Locale,
    default_tts_voice: String(form.get('default_tts_voice') ?? '').trim(),
    music_mode: form.get('music_mode') === 'off' ? 'off' : 'auto',
    captions_mode: form.get('captions_mode') === 'off' ? 'off' : 'burn',
    music_max_duration: musicMax
  };
}

export interface TrendingForm {
  trending_auto: boolean;
  trending_hour: number;
  trending_region: string;
  serpapi_budget: number;
  /** Channel id → keyword; empty string clears it. */
  keywords: { id: number; keyword: string | null }[];
}

/** Read the Trending settings form, including each channel's trend keyword. */
export function parseTrendingForm(form: FormData): TrendingForm {
  const hour = Number(form.get('trending_hour'));
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new AppError('errors.settings.trendHour');
  const region = String(form.get('trending_region') ?? '')
    .trim()
    .toLowerCase();
  if (!/^[a-z]{2}$/.test(region)) throw new AppError('errors.settings.trendRegion');
  const budget = Number(form.get('serpapi_budget'));
  if (!Number.isInteger(budget) || budget < 0 || budget > 100000) throw new AppError('errors.settings.trendBudget');
  const keywords: TrendingForm['keywords'] = [];
  for (const key of form.keys()) {
    const match = /^keyword_(\d+)$/.exec(key);
    if (!match) continue;
    const keyword = String(form.get(key) ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 100);
    keywords.push({ id: Number(match[1]), keyword: keyword || null });
  }
  return {
    trending_auto: form.get('trending_auto') === 'on',
    trending_hour: hour,
    trending_region: region,
    serpapi_budget: budget,
    keywords
  };
}
