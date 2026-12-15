import type { StudioSettings } from './model.ts';

/** Read the Studio form; throws the message to show when a value is out of range. */
export function parseStudioForm(form: FormData): StudioSettings {
  const whole = (name: string, min: number, max: number, label: string) => {
    const value = Number(form.get(name));
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label} ${min}–${max}.`);
    return value;
  };
  const volume = Number(form.get('music_volume_db'));
  if (!Number.isFinite(volume) || volume < -40 || volume > 0) throw new Error('Volume musik -40–0 dB.');
  return {
    concurrency: whole('concurrency', 1, 4, 'Konkurensi'),
    render_workers: whole('render_workers', 1, 12, 'Render workers'),
    subagents: whole('subagents', 1, 8, 'Subagent paralel'),
    default_preset_id: Number(form.get('default_preset_id')),
    music_volume_db: volume,
    review_mode: form.get('review_mode') === 'on',
    default_language: String(form.get('default_language') ?? '').trim() || 'id',
    default_tts_voice: String(form.get('default_tts_voice') ?? '').trim(),
    music_mode: form.get('music_mode') === 'off' ? 'off' : 'auto',
    captions_mode: form.get('captions_mode') === 'off' ? 'off' : 'burn'
  };
}
