import type { Locale } from '#lib/i18n/locales.ts';

export interface StudioSettings {
  concurrency: number;
  review_mode: boolean;
  default_preset_id: number;
  default_language: string;
  /** Interface language; does not change the narration language. */
  ui_language: Locale;
  render_workers: number;
  default_tts_voice: string;
  music_volume_db: number;
  music_mode: 'auto' | 'off';
  captions_mode: 'burn' | 'off';
  /** Scene subagents that write at the same time. */
  subagents: number;
}

export const SETTING_DEFAULTS: StudioSettings = {
  concurrency: 1,
  review_mode: true,
  default_preset_id: 1,
  default_language: 'id',
  ui_language: 'id',
  render_workers: 3,
  default_tts_voice: '',
  music_volume_db: -16,
  music_mode: 'auto',
  captions_mode: 'burn',
  subagents: 4
};
