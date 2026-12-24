import { all, run } from '../../shared/db.ts';
import { parseJson } from '../../shared/json.ts';
import { SETTING_DEFAULTS, type StudioSettings } from './model.ts';

export function getSettings(): StudioSettings {
  const stored = all<{ key: string; value: string }>('SELECT key, value FROM settings')
    .filter((row) => row.key in SETTING_DEFAULTS)
    .map((row) => [row.key, parseJson<unknown>(row.value, row.value)]);
  return { ...SETTING_DEFAULTS, ...Object.fromEntries(stored) };
}

export function saveSettings(settings: StudioSettings) {
  for (const [key, value] of Object.entries(settings)) {
    run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      JSON.stringify(value)
    );
  }
}
