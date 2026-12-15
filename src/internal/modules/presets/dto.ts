import type { PlatformPreset } from './model.ts';

const FPS = [12, 15, 24, 25, 30, 48, 50, 60];

export function parsePresetForm(form: FormData): Pick<PlatformPreset, 'id' | 'width' | 'height' | 'fps'> {
  const [id, width, height, fps] = ['id', 'width', 'height', 'fps'].map((name) => Number(form.get(name)));
  if (![width, height].every((n) => Number.isInteger(n) && n >= 256 && n <= 4096 && n % 2 === 0)) {
    throw new Error('Lebar/tinggi harus bilangan genap 256–4096.');
  }
  if (!FPS.includes(fps)) throw new Error(`FPS tidak didukung (${FPS.join('/')}).`);
  return { id, width, height, fps };
}
