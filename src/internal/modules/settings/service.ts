import { setServerLocale } from '../../shared/i18n.ts';
import { findPreset } from '../presets/repository.ts';
import { AppError } from '../../shared/errors.ts';
import { parseStudioForm } from './dto.ts';
import { saveSettings } from './repository.ts';

export function updateStudioSettings(form: FormData) {
  const settings = parseStudioForm(form);
  if (!findPreset(settings.default_preset_id)) throw new AppError('errors.settings.presetInvalid');
  saveSettings(settings);
  setServerLocale(settings.ui_language);
}
