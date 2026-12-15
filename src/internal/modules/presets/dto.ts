import { AppError } from '../../shared/errors.ts';
import type { PlatformPreset } from './model.ts';

const FPS = [12, 15, 24, 25, 30, 48, 50, 60];

export function parsePresetForm(form: FormData): Pick<PlatformPreset, 'id' | 'width' | 'height' | 'fps'> {
  const [id, width, height, fps] = ['id', 'width', 'height', 'fps'].map((name) => Number(form.get(name)));
  if (![width, height].every((n) => Number.isInteger(n) && n >= 256 && n <= 4096 && n % 2 === 0)) {
    throw new AppError('errors.preset.size');
  }
  if (!FPS.includes(fps)) throw new AppError('errors.preset.fps', { list: FPS.join('/') });
  return { id, width, height, fps };
}
