/** A scene appears this long before its first word. */
const LEAD_S = 0.3;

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
