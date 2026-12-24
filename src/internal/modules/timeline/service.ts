// The studio owns the film's clock. `timing.js` is rewritten after the narration is
// synthesized, so the picture follows the real audio instead of a preset length.
import fs from 'node:fs';
import path from 'node:path';
import { parseJson } from '../../shared/json.ts';
import type { Fact, NarrationLine, TimedFact, TimedLine, Timeline } from './model.ts';

export const START_S = 0.5;
export const GAP_S = 0.35;
/** Room after the last spoken word for the score to resolve, never a hard cut. */
export const TAIL_S = 2.4;
/** With the channel end card the tail holds the card long enough to read. */
export const CREDITS_TAIL_S = 3.6;
export const tailSeconds = (credits: boolean) => (credits ? CREDITS_TAIL_S : TAIL_S);
/** Indonesian and English TTS at a natural pace. */
export const CHARS_PER_SECOND = 14;

const UNITS =
  '%|mm|cm|km/jam|km/l|km|kg|ml|cc|kW|hp|Nm|L|m|s|milimeter|sentimeter|meter|kilometer|liter|kilogram|detik|menit|jam|persen|juta|ribu|rb';
const FIGURE = new RegExp(`(\\d+(?:[.,]\\d+)*)\\s*(${UNITS})(?![\\p{L}\\d])`, 'giu');

export function extractFacts(text: string): Fact[] {
  return [...text.matchAll(FIGURE)].map((match) => ({ value: match[1], unit: match[2] }));
}

/** Narration lines in any shape a project may hold: strings, {text}, or {lines: […]}. */
export function readNarration(projectDir: string): NarrationLine[] {
  const file = path.join(projectDir, 'narration.json');
  if (!fs.existsSync(file)) return [];
  type Line = string | { id?: string; text?: string };
  const parsed = parseJson<Line[] | { lines?: Line[] }>(fs.readFileSync(file, 'utf8'), []);
  const lines = Array.isArray(parsed) ? parsed : (parsed.lines ?? []);
  return lines
    .map((line, index) => ({
      id: (typeof line === 'object' && line.id) || `line-${String(index + 1).padStart(2, '0')}`,
      text: String(typeof line === 'string' ? line : (line.text ?? '')).trim()
    }))
    .filter((line) => line.text);
}

/** Place spoken lines one after another; a longer hint widens the pauses between them. */
export function layOut(
  lines: (NarrationLine & { seconds: number; pauses: [number, number][] })[],
  hintSeconds: number,
  tail = TAIL_S
): Timeline {
  const speech = lines.reduce((sum, line) => sum + line.seconds, 0);
  const spare = hintSeconds - START_S - tail - speech;
  const gap = Math.min(2, Math.max(GAP_S, spare / Math.max(1, lines.length - 1)));
  let cursor = START_S;
  const timed = lines.map(({ id, text, seconds, pauses }): TimedLine => {
    const start = cursor;
    cursor += seconds + gap;
    return {
      id,
      text,
      start: round(start),
      end: round(start + seconds),
      pauses: pauses.map(([from, to]) => [round(start + from), round(start + to)])
    };
  });
  return { duration: Math.max(5, round((timed.at(-1)?.end ?? START_S) + tail)), lines: timed };
}

/** Timings before the voice exists, so scenes and captions are authored against real beats. */
export function estimateTimeline(lines: NarrationLine[], hintSeconds: number, tail = TAIL_S): Timeline {
  return layOut(
    lines.map((line) => ({ ...line, seconds: Math.max(1.2, line.text.length / CHARS_PER_SECOND), pauses: [] })),
    hintSeconds,
    tail
  );
}

/** Each spoken figure with its line's window and the moment the narrator reaches it. */
export function timeFacts(lines: TimedLine[]): TimedFact[] {
  return lines.flatMap((line) =>
    [...line.text.matchAll(FIGURE)].map((match) => ({
      line: line.id,
      value: match[1],
      unit: match[2],
      at: round(line.start + (line.end - line.start) * (match.index / line.text.length)),
      start: line.start,
      end: line.end
    }))
  );
}

export interface Rhythm {
  /** Tempo used for scene cuts; 0 when the film is cut on even units. */
  bpm: number;
  /** Seconds per beat (or per even unit). */
  unitS: number;
}

export function writeTiming(projectDir: string, { duration, lines }: Timeline, rhythm: Rhythm = { bpm: 0, unitS: 0 }) {
  const exported = {
    DUR: duration,
    LINES: lines.map(({ id, text, start, end }) => ({ id, text, start, end })),
    FACTS: timeFacts(lines),
    BPM: rhythm.bpm,
    UNIT_S: rhythm.unitS
  };
  fs.writeFileSync(
    path.join(projectDir, 'timing.js'),
    `// Written by Afuy Labs. Do not edit: the studio rewrites it after the narration.\n${Object.entries(exported)
      .map(([name, value]) => `export const ${name} = ${JSON.stringify(value, null, 2)};\n`)
      .join('')}`
  );
}

function round(seconds: number): number {
  return Number(seconds.toFixed(3));
}
