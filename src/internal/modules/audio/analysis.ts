// Song timing for music shorts: full length and tempo (BPM). Tempo only decides where
// scene cuts land when the user asks for beat sync; mood never comes from the audio.
import { spawnSync } from 'node:child_process';
import { envWithFfmpeg } from '../../shared/config.ts';
import { mediaDuration } from '../render/service.ts';

const RATE = 11025;
const FRAME = 128;
const MAX_SECONDS = 60;

/** Decode up to a minute of mono audio as float samples; empty when ffmpeg cannot read it. */
function decode(file: string): Float32Array {
  const run = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-t', String(MAX_SECONDS), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'],
    {
      env: envWithFfmpeg(),
      maxBuffer: RATE * MAX_SECONDS * 4 + 1_000_000
    }
  );
  const buffer = run.stdout;
  if (!buffer || buffer.length < FRAME * 4) return new Float32Array();
  const samples = new Float32Array(Math.floor(buffer.length / 4));
  for (let i = 0; i < samples.length; i += 1) samples[i] = buffer.readFloatLE(i * 4);
  return samples;
}

/**
 * Estimate tempo from an onset envelope by autocorrelation over 60–180 BPM.
 * Needs rhythm in the sound: returns null for silence, drones or speech.
 */
export function estimateBpm(samples: Float32Array, rate = RATE): number | null {
  const frames = Math.floor(samples.length / FRAME);
  if (frames < 40) return null;
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) {
    let sum = 0;
    for (let i = f * FRAME; i < (f + 1) * FRAME; i += 1) sum += samples[i] * samples[i];
    energy[f] = Math.sqrt(sum / FRAME);
  }
  const onset = new Float32Array(frames);
  let onsetSum = 0;
  for (let f = 1; f < frames; f += 1) {
    const value = Math.max(0, energy[f] - energy[f - 1]);
    onset[f] = value;
    onsetSum += value;
  }
  if (onsetSum <= 1e-6) return null;
  const fps = rate / FRAME;
  const minLag = Math.floor((fps * 60) / 180);
  const maxLag = Math.ceil((fps * 60) / 60);
  // Correlate at quarter-frame lags so a half-frame beat period (e.g. 120 BPM at 43 fps)
  // is not missed in favour of its double period.
  const step = 0.25;
  const corr = new Float32Array(Math.ceil((maxLag + 1) / step) + 2);
  const valueAt = (lag: number) => {
    const index = Math.round(lag / step);
    return corr[index];
  };
  let maxCorr = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag += step) {
    let sum = 0;
    for (let i = Math.ceil(lag); i < frames; i += 1) {
      const pos = i - lag;
      const k = Math.floor(pos);
      const frac = pos - k;
      const shifted = onset[k] * (1 - frac) + (onset[k + 1] ?? 0) * frac;
      sum += onset[i] * shifted;
    }
    corr[Math.round(lag / step)] = sum;
    if (sum > maxCorr) maxCorr = sum;
  }
  let bestLag = minLag;
  let bestValue = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag += step) {
    const value = valueAt(lag);
    if (value > bestValue) {
      bestValue = value;
      bestLag = lag;
    }
  }
  // A beat also repeats at double its period (a 120 BPM click matches every 1 s too, and
  // integer-frame alignment can make that lag look stronger). Prefer the half period while
  // it is still a clear peak, so 60-180 BPM lands on the real beat.
  for (let halving = 0; halving < 2; halving += 1) {
    const half = bestLag / 2;
    if (half < minLag) break;
    const value = valueAt(half);
    const peak = value >= valueAt(half - step) && value >= valueAt(half + step);
    if (!peak || value < 0.5 * maxCorr) break;
    bestLag = half;
  }
  if (!bestLag) return null;
  const lag = bestLag;
  const bpm = (fps * 60) / lag;
  // Fold into 60–180 so half/double tempos land in the same range.
  let folded = bpm;
  while (folded < 60) folded *= 2;
  while (folded > 180) folded /= 2;
  return Math.round(folded * 10) / 10;
}

export function analyzeSong(file: string): { duration: number | null; bpm: number | null } {
  const duration = mediaDuration(file);
  const samples = decode(file);
  const bpm = samples.length ? estimateBpm(samples) : null;
  return { duration, bpm };
}

/** Even unit lengths when there is no tempo sync: 16 units across the film. */
export const FREE_UNITS = 16;

/** How a music film is cut: beats from the tempo when synced, else 16 even units. */
export function musicGrid(durationS: number, bpm: number | null, sync: boolean): { unitS: number; units: number; bpm: number } {
  if (sync && bpm && bpm >= 30) {
    const unitS = 60 / bpm;
    return { unitS, units: Math.max(1, Math.round(durationS / unitS)), bpm };
  }
  return { unitS: durationS / FREE_UNITS, units: FREE_UNITS, bpm: 0 };
}
