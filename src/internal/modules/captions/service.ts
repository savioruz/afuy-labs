// Captions are studio-owned: cues come from the narration timeline and the stage draws them
// after every frame (this ffmpeg build has no libass/subtitles/drawtext to burn them later).
import fs from 'node:fs';
import path from 'node:path';
import type { TimedLine } from '../timeline/model.ts';
import type { Cue } from './model.ts';

/** Two rows of a phone screen. */
const MAX_CHARS = 58;
/** A guessed boundary moves to a real pause at most this far away. */
const SNAP_S = 1.2;

/** Split every spoken line into cues that fit the screen and change where the voice pauses. */
export function buildCues(lines: TimedLine[]): Cue[] {
  return lines.flatMap((line) => {
    const { start } = line;
    // Silence at the end of the clip must not keep the caption up after the words.
    const tail = line.pauses.at(-1);
    const end = tail && tail[1] > line.end - 0.15 ? tail[0] : line.end;
    const parts = splitText(line.text);
    const length = parts.reduce((sum, part) => sum + part.length, 0);
    const pauses = line.pauses.filter(([from, to]) => from > start + 0.3 && to < end - 0.2);
    let spoken = 0;
    let from = start;
    return parts.map((text, index) => {
      spoken += text.length;
      let to = end;
      if (index < parts.length - 1) {
        const guess = start + ((end - start) * spoken) / length;
        const distance = (pause: [number, number]) => Math.abs(pause[1] - guess);
        const pause = pauses
          .filter((candidate) => candidate[1] > from + 0.4 && distance(candidate) <= SNAP_S)
          .sort((a, b) => distance(a) - distance(b))[0];
        to = Math.max(from + 0.4, pause?.[1] ?? guess);
      }
      const cue = { text, start: from, end: to };
      from = to;
      return cue;
    });
  });
}

/**
 * Even parts of at most MAX_CHARS, preferring to break after punctuation. Even parts avoid a
 * last cue that flashes a single word.
 */
export function splitText(text: string): string[] {
  const words = text.trim().split(/\s+/);
  const total = words.join(' ').length;
  const count = Math.ceil(total / MAX_CHARS);
  const parts: string[] = [];
  let rest = words;
  for (let left = count; rest.length; left -= 1) {
    const remaining = rest.join(' ').length;
    if (remaining <= MAX_CHARS) {
      parts.push(rest.join(' '));
      break;
    }
    const target = remaining / Math.max(2, left);
    let best = { words: 1, score: Infinity };
    let length = -1;
    for (let index = 0; index < rest.length - 1; index += 1) {
      length += rest[index].length + 1;
      if (length > MAX_CHARS) break;
      const splitsFigure = /\d$/.test(rest[index]);
      const score = Math.abs(length - target) - (/[,.;:!?]$/.test(rest[index]) ? 14 : 0) + (splitsFigure ? 40 : 0);
      if (score < best.score) best = { words: index + 1, score };
    }
    parts.push(rest.slice(0, best.words).join(' '));
    rest = rest.slice(best.words);
  }
  return parts;
}

/** The cues the stage draws. An empty list turns captions off. */
export function writeCaptions(projectDir: string, lines: TimedLine[]) {
  fs.writeFileSync(path.join(projectDir, 'captions.json'), JSON.stringify(buildCues(lines), null, 2));
}
