/** A scene appears this long before its first word. */
const LEAD_S = 0.3;
/** The end card follows the last word after this pause. */
const CREDITS_GAP_S = 0.25;
/** Less room than this and the card would only flash. */
const CREDITS_MIN_S = 1;

/**
 * When the channel end card starts, or null when the film leaves no room for it.
 * @param {{end: number}[]} lines
 * @param {number} duration
 * @returns {number | null}
 */
export function creditsStart(lines, duration) {
  const start = (lines.at(-1)?.end ?? 0) + CREDITS_GAP_S;
  return duration - start >= CREDITS_MIN_S ? start : null;
}

/** Length of the channel end card on a music short, which has no last word to follow. */
const MUSIC_CREDITS_S = 3.35;

/** @param {number} duration @returns {number} */
export const musicCreditsStart = (duration) => Math.max(0, duration - MUSIC_CREDITS_S);

/**
 * Storyboard moments: the opening, every scene once its entrances have settled, and the end card.
 * The last scene shares its window with the end card, so it is measured up to where the card starts.
 * @param {{start: number, end: number}[]} windows
 * @param {number} duration
 * @param {number | null} creditsFrom
 * @returns {number[]}
 */
export function previewMoments(windows, duration, creditsFrom) {
  const until = creditsFrom ?? duration;
  const settled = windows
    .filter(({ start }) => start < until)
    .map(({ start, end }) => start + (Math.min(end, until) - start) * 0.65)
    .filter((t) => t > 1);
  return [...new Set([0.5, ...settled, ...(creditsFrom === null ? [] : [duration - 0.4])])];
}

/**
 * Give every scene its window on the film's clock. Windows touch each other: the first
 * starts at 0 and the last ends with the film, so no frame is left without a scene.
 * @param {{id: string, lines: string[]}[]} scenes in film order
 * @param {{id: string, start: number, end: number}[]} lines
 * @param {number} duration
 * @returns {{id: string, start: number, end: number}[]}
 */
export function scheduleScenes(scenes, lines, duration) {
  const byId = new Map(lines.map((line) => [line.id, line]));
  const starts = scenes.map((scene, index) => {
    if (index === 0) return 0;
    const first = byId.get(scene.lines[0]);
    const before = byId.get(scenes[index - 1].lines.at(-1));
    return first.start - Math.min(LEAD_S, Math.max(0, first.start - before.end) / 2);
  });
  return scenes.map((scene, index) => ({ id: scene.id, start: starts[index], end: starts[index + 1] ?? duration }));
}
