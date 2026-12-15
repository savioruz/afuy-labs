import { findPreset } from '../presets/repository.ts';
import { parseStudioForm } from './dto.ts';
import { saveSettings } from './repository.ts';

export function updateStudioSettings(form: FormData) {
  const settings = parseStudioForm(form);
  if (!findPreset(settings.default_preset_id)) throw new Error('Preset default tidak valid.');
  saveSettings(settings);
}
