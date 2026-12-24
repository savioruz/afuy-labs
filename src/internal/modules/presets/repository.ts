import { all, get, run } from '../../shared/db.ts';
import type { PlatformPreset } from './model.ts';

export function listPresets({ enabledOnly = false } = {}) {
  return all<PlatformPreset>(
    `SELECT id, name, width, height, fps, enabled FROM platform_presets ${enabledOnly ? 'WHERE enabled = 1' : ''} ORDER BY id`
  );
}

export function findPreset(id: number) {
  return get<PlatformPreset>('SELECT id, name, width, height, fps, enabled FROM platform_presets WHERE id = ?', id);
}

export function savePresetFormat({ id, width, height, fps }: Pick<PlatformPreset, 'id' | 'width' | 'height' | 'fps'>) {
  run('UPDATE platform_presets SET width = ?, height = ?, fps = ? WHERE id = ?', width, height, fps, id);
}
