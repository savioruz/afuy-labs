import { isLocale, type Locale } from '#lib/i18n/locales.ts';
import { AppError } from '../../shared/errors.ts';
import type { StudioSettings } from './model.ts';

/** Read the Studio form; throws an AppError when a value is out of range. */
export function parseStudioForm(form: FormData): StudioSettings {
  const whole = (name: string, min: number, max: number, key: 'errors.settings.concurrency' | 'errors.settings.renderWorkers' | 'errors.settings.subagents') => {
    const value = Number(form.get(name));
    if (!Number.isInteger(value) || value < min || value > max) throw new AppError(key);
    return value;
  };
  const volume = Number(form.get('music_volume_db'));
  if (!Number.isFinite(volume) || volume < -40 || volume > 0) throw new AppError('errors.settings.volume');
  const rawLocale = String(form.get('ui_language') ?? '');
  if (rawLocale && !isLocale(rawLocale)) throw new AppError('errors.settings.localeInvalid');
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
    captions_mode: form.get('captions_mode') === 'off' ? 'off' : 'burn'
  };
}
