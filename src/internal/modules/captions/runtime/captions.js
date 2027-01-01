// Written by Afuy Labs. Do not edit: the studio owns this file.
// Draws the active cue on its own canvas above the film.
// The layout half is pure (it takes a `measure` function) so it can be tested in Bun.

const UNITS =
  '%|mm|cm|km/jam|km/l|km|kg|ml|cc|kW|hp|Nm|L|m|s|milimeter|sentimeter|meter|kilometer|liter|kilogram|detik|menit|jam|persen|juta|ribu|rb';
const STAT = new RegExp(`^([^\\d]*)(\\d+(?:[.,]\\d+)*)\\u00A0?(${UNITS})([^\\p{L}\\d]*)$`, 'iu');
const GLUE = new RegExp(`(\\d+(?:[.,]\\d+)*)\\s+(${UNITS})(?![\\p{L}\\d])`, 'giu');
const FONT_STACK = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const NUMBER_SCALE = 1.18;
const UNIT_SCALE = 0.74;
const MIN_SCALE = 0.62;

/**
 * @typedef {{text: string, weight: number, px: number, width: number}} CaptionRun
 * @typedef {{words: {runs: CaptionRun[], x: number}[], width: number}} CaptionRow
 * @typedef {{size: number, rows: CaptionRow[]}} CaptionLayout
 */

/** One token per word; a number and its unit stay together so a break never splits them. */
export function tokenize(text) {
  return String(text)
    .trim()
    .replace(GLUE, '$1\u00A0$2')
    .split(/[^\S\u00A0]+/)
    .filter(Boolean)
    .map((word) => {
      const stat = STAT.exec(word);
      return stat ? { text: word, lead: stat[1], value: stat[2], unit: stat[3], tail: stat[4] } : { text: word.replace(/\u00A0/g, ' ') };
    });
}

/** The runs of one token: [text, font weight, font size], drawn left to right without gaps. */
function runsOf(token, size) {
  if (!token.value) return [[token.text, 600, size]];
  return [
    [token.lead, 600, size],
    [token.value, 700, size * NUMBER_SCALE],
    ['\u200A' + token.unit, 600, size * UNIT_SCALE],
    [token.tail, 600, size]
  ].filter(([text]) => text);
}

function wrap(tokens, size, maxWidth, measure) {
  const space = measure(' ', 600, size);
  const rows = [];
  let row = null;
  for (const token of tokens) {
    const runs = runsOf(token, size).map(([text, weight, px]) => ({ text, weight, px, width: measure(text, weight, px) }));
    const width = runs.reduce((sum, run) => sum + run.width, 0);
    if (row && row.width + space + width <= maxWidth) {
      row.words.push({ runs, x: row.width + space });
      row.width += space + width;
    } else {
      row = { words: [{ runs, x: 0 }], width };
      rows.push(row);
    }
  }
  return rows;
}

/**
 * Break a cue into rows that all fit `maxWidth`. Text shrinks to reach two rows; past the
 * smallest readable size it takes another row instead. Words are never dropped or clipped.
 * @param {string} text
 * One word longer than the frame (a URL) is the only text that shrinks below that size.
 * @param {{size: number, maxWidth: number, measure: (text: string, weight: number, px: number) => number}} options
 * @returns {CaptionLayout}
 */
export function layoutCue(text, { size, maxWidth, measure }) {
  const tokens = tokenize(text);
  let px = size;
  let rows = wrap(tokens, px, maxWidth, measure);
  while (rows.some((row) => row.width > maxWidth) || (rows.length > 2 && px > size * MIN_SCALE)) {
    px *= 0.94;
    rows = wrap(tokens, px, maxWidth, measure);
  }
  // Even out the rows: the narrowest width that keeps the same number of rows.
  for (let width = maxWidth * 0.96; width > maxWidth * 0.4; width *= 0.96) {
    const tighter = wrap(tokens, px, width, measure);
    if (tighter.length !== rows.length || tighter.some((row) => row.width > width)) break;
    rows = tighter;
  }
  return { size: px, rows };
}

function draw(g, cue, t, vw, vh) {
  const font = (weight, px) => `${weight} ${px.toFixed(1)}px ${FONT_STACK}`;
  const measure = (text, weight, px) => {
    g.font = font(weight, px);
    return g.measureText(text).width;
  };
  g.save();
  const { size, rows } = layoutCue(cue.text, { size: Math.min(58, vw * 0.052), maxWidth: vw * 0.84, measure });
  const lineHeight = size * 1.3;
  const bottom = vh - vh * 0.085;
  const fade = Math.min(1, (t - cue.start + 0.02) / 0.12, (cue.end - t) / 0.12);
  g.globalAlpha = Math.max(0, fade);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(12,12,12,0.92)';
  g.lineWidth = Math.max(5, size * 0.16);
  g.fillStyle = '#ffffff';
  const each = (paint) =>
    rows.forEach((row, index) => {
      const y = bottom - (rows.length - 1 - index) * lineHeight;
      for (const word of row.words) {
        let x = vw / 2 - row.width / 2 + word.x;
        for (const run of word.runs) {
          g.font = font(run.weight, run.px);
          paint(run.text, x, y);
          x += run.width;
        }
      }
    });
  // Soft dark rounded backing behind the rows so captions stay readable over bright busy scenes.
  if (rows.length) {
    const padX = size * 0.45;
    const padY = size * 0.28;
    const boxW = Math.max(0, ...rows.map((row) => row.width)) + padX * 2;
    const boxTop = bottom - (rows.length - 1) * lineHeight - size * 0.88 - padY;
    const boxH = bottom + size * 0.28 + padY - boxTop;
    g.fillStyle = 'rgba(12,12,12,0.45)';
    g.beginPath();
    g.roundRect((vw - boxW) / 2, boxTop, boxW, boxH, size * 0.35);
    g.fill();
  }
  // All outlines first: a later outline must not eat into the previous glyph's fill.
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = size * 0.35;
  g.shadowOffsetY = size * 0.06;
  each((text, x, y) => g.strokeText(text, x, y));
  g.shadowColor = 'transparent';
  g.fillStyle = '#ffffff';
  each((text, x, y) => g.fillText(text, x, y));
  g.restore();
}

/**
 * Load the cues and return `drawAt(t)`, which paints the caption of second t above the page.
 * The stage calls it after each frame, so no frame can be captured without its caption.
 * @returns {Promise<(t: number) => void>}
 */
export async function mountCaptions() {
  const cues = await (await fetch('./captions.json', { cache: 'no-store' })).json();
  if (!cues.length) return () => {};
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const g = canvas.getContext('2d');
  return (t) => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    const cue = cues.find((item) => t >= item.start - 0.02 && t < item.end);
    if (cue) draw(g, cue, t, canvas.width, canvas.height);
  };
}
