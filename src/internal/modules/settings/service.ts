import { setServerLocale } from '../../shared/i18n.ts';
import { findPreset } from '../presets/repository.ts';
import { AppError } from '../../shared/errors.ts';
import { saveTrendKeyword } from '../niches/repository.ts';
import { parseStudioForm, parseTrendingForm } from './dto.ts';
import { getSettings, saveSettings } from './repository.ts';

export function updateStudioSettings(form: FormData) {
  const settings = parseStudioForm(form);
  if (!findPreset(settings.default_preset_id)) throw new AppError('errors.settings.presetInvalid');
  saveSettings({ ...getSettings(), ...settings });
  setServerLocale(settings.ui_language);
}

export function updateTrendingSettings(form: FormData) {
  const parsed = parseTrendingForm(form);
  saveSettings({
    ...getSettings(),
    trending_auto: parsed.trending_auto,
    trending_hour: parsed.trending_hour,
    trending_region: parsed.trending_region,
    serpapi_budget: parsed.serpapi_budget
  });
  for (const entry of parsed.keywords) saveTrendKeyword(entry.id, entry.keyword);
}
