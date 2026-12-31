// Written by Afuy Labs. The studio owns this file: it loads the art direction and the
// scenes, gives each scene its window of the narration and draws transitions and captions.
//   ?scene=<id>  load one scene only, so it can be checked before the others exist
//   ?probe=1     collect errors for the checker instead of stopping the page
import { BPM, DUR, FACTS, LINES, UNIT_S } from '../timing.js';
import { mountCaptions } from './captions.js';
import { loadCharacter } from './character.js';
import { drawFigure } from './figures.js';
import { clamp, ease, lerp, noise, rnd, seg, wrapText } from './kit.js';
import { drawPlane, spring, tracePath, twos } from './motion.js';
import { creditsStart, musicCreditsStart, scheduleScenes } from './schedule.js';

const W = 1080;
const MARGIN = 72;
const TRANSITION_S = 0.4;
const MIN_TEXT = 30;
const THUMB_W = 36;
const THUMB_H = 64;

const query = new URLSearchParams(location.search);
const probing = query.has('probe');
const only = query.get('scene');

const canvas = document.getElementById('film');
canvas.width = innerWidth;
canvas.height = innerHeight;
const g = canvas.getContext('2d');
const scale = canvas.width / W;
const H = canvas.height / scale;
const film = await (await fetch('./film.json', { cache: 'no-store' })).json();
const watermark = Boolean(film.credits?.watermark);
/** Captions live below safe.bottom, platform buttons above safe.y; the watermark takes the strip above that. */
const top = watermark ? 240 : 120;
const safe = { x: MARGIN, y: top, w: W - MARGIN * 2, h: H * 0.84 - top, right: W - MARGIN, bottom: H * 0.84 };
const musicMode = film.mode === 'music';
const windows = musicMode
  ? film.scenes.reduce((list, scene) => {
      const start = list.length ? list[list.length - 1].end : 0;
      list.push({ id: scene.id, start, end: start + (scene.beats ?? 0) * UNIT_S });
      return list;
    }, [])
  : scheduleScenes(film.scenes, LINES, DUR);
if (musicMode && windows.length) windows[windows.length - 1].end = Math.max(windows[windows.length - 1].start + 0.1, DUR);
const broken = {};

async function load(name, file) {
  try {
    return await import(file);
  } catch (error) {
    if (!probing) throw error;
    broken[name] = String(error?.message ?? error);
    return null;
  }
}

function sourceLine(error) {
  const at = /src\/((?:scenes\/)?[\w-]+\.js)[^:]*:(\d+)/.exec(String(error?.stack ?? ''));
  return `${error?.message ?? error}${at ? ` (src/${at[1]} line ${at[2]})` : ''}`;
}

const photos = new Map();
let creditsLogo = null;
const art = (await load('art', '../src/art.js')) ?? {};
const [scenes, drawCaptions, character] = await Promise.all([
  Promise.all(film.scenes.map(({ id }) => (only === null || only === id ? load(id, `../src/scenes/${id}.js`) : null))),
  mountCaptions(),
  loadCharacter(film.character),
  ...Object.entries(film.images).map(async ([key, file]) => {
    const image = new Image();
    image.src = file;
    await image.decode();
    photos.set(key, image);
  }),
  film.credits?.logo &&
    (async () => {
      const image = new Image();
      image.src = film.credits.logo;
      await image.decode();
      creditsLogo = image;
    })()
]);
// Canvas text does not trigger font loading, so every bundled face is loaded up front.
await Promise.all([...document.fonts].map((face) => face.load()));

const hero = character
  ? {
      draw(ctx, size, { expression = 'idle', pose = 'standing', t = 0 } = {}) {
        if (film.character?.render_type === 'code') {
          const w = size * (300 / 420);
          character.draw(ctx, expression, (size - w) / 2, 0, w, size, t, pose);
        } else {
          character.draw(ctx, expression, 0, 0, size, size, t, pose);
        }
      }
    }
  : null;

let worlds = null;
if (scenes.some((scene) => typeof scene?.set === 'function')) {
  const [{ createWorlds }, { buildProp }] = await Promise.all([import('./world.js'), import('./props.js')]);
  worlds = await createWorlds({ W, H, scale, art, drawFigure, buildProp, hero });
  for (const [index, scene] of scenes.entries()) {
    if (typeof scene?.set !== 'function') continue;
    const { id } = film.scenes[index];
    try {
      worlds.add(id, scene.set);
    } catch (error) {
      if (!probing) throw error;
      broken[id] = sourceLine(error);
    }
  }
}

// ---- what the current frame shows, for the checker and window.TEXTS

let texts = [];
let shownPhotos = [];
let signTexts = [];

const toDesign = (x, y) => {
  const m = g.getTransform();
  return [(m.a * x + m.c * y + m.e) / scale, (m.b * x + m.d * y + m.f) / scale];
};

function bounds(x0, y0, x1, y1) {
  const corners = [toDesign(x0, y0), toDesign(x1, y0), toDesign(x0, y1), toDesign(x1, y1)];
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

const fillText = g.fillText.bind(g);
g.fillText = (value, x, y, ...rest) => {
  fillText(value, x, y, ...rest);
  const text = String(value);
  if (!text.trim()) return;
  const box = g.measureText(text);
  const m = g.getTransform();
  texts.push({
    text,
    alpha: g.globalAlpha,
    size: (Number.parseFloat(/([\d.]+)px/.exec(g.font)?.[1] ?? '0') * Math.hypot(m.a, m.b)) / scale,
    ...bounds(
      x - box.actualBoundingBoxLeft,
      y - box.actualBoundingBoxAscent,
      x + box.actualBoundingBoxRight,
      y + box.actualBoundingBoxDescent
    )
  });
};

// ---- drawing helpers for the scenes

/** Text that always fits: it wraps inside maxWidth and shrinks when it needs more than maxLines. */
function text(value, x, y, options = {}) {
  const {
    size = 56,
    weight = 600,
    font = art.fonts?.body ?? 'sans-serif',
    color = art.palette?.text ?? '#fff',
    align = 'left',
    valign = 'top',
    maxLines = 3,
    leading = 1.14,
    tracking = 0,
    alpha = 1
  } = options;
  const room = align === 'center' ? 2 * Math.min(x - MARGIN, W - MARGIN - x) : align === 'right' ? x - MARGIN : W - MARGIN - x;
  const maxWidth = options.maxWidth ?? Math.max(120, room);
  g.save();
  let px = size;
  let rows;
  const measure = (row) => g.measureText(row).width;
  for (;;) {
    g.font = `${weight} ${px}px ${font}`;
    g.letterSpacing = `${tracking}px`;
    rows = wrapText(value, maxWidth, measure);
    if (px <= MIN_TEXT || (rows.length <= maxLines && rows.every((row) => measure(row) <= maxWidth))) break;
    px *= 0.94;
  }
  const height = rows.length * px * leading;
  const top = valign === 'middle' ? y - height / 2 : valign === 'bottom' ? y - height : y;
  const width = Math.max(0, ...rows.map(measure));
  g.globalAlpha *= clamp(alpha);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  rows.forEach((row, index) => g.fillText(row, x, top + px * (0.84 + index * leading)));
  g.restore();
  const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  return { x0: left, y0: top, x1: left + width, y1: top + height, size: px };
}

/** A figure as a designed stat: large value, smaller unit on the same baseline, optional label below. */
function stat(value, unit, x, y, options = {}) {
  const {
    weight = 800,
    font = art.fonts?.number ?? art.fonts?.display ?? 'sans-serif',
    color = art.palette?.accent ?? '#fff',
    align = 'left',
    label = '',
    labelColor,
    alpha = 1,
    maxWidth = safe.w
  } = options;
  let { size = 200 } = options;
  g.save();
  g.globalAlpha *= clamp(alpha);
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const measure = (string, px) => {
    g.font = `${weight} ${px}px ${font}`;
    return g.measureText(string).width;
  };
  const widthAt = (px) => measure(value, px) + (unit ? px * 0.12 + measure(unit, px * 0.5) : 0);
  while (widthAt(size) > maxWidth && size > MIN_TEXT * 2) size *= 0.94;
  const width = widthAt(size);
  const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  const baseline = y + size * 0.78;
  g.fillStyle = color;
  const valueWidth = measure(value, size);
  g.fillText(value, left, baseline);
  if (unit) {
    g.font = `${weight} ${size * 0.5}px ${font}`;
    g.fillText(unit, left + valueWidth + size * 0.12, baseline);
  }
  g.restore();
  let bottom = y + size * 0.9;
  if (label)
    bottom = text(label, x, bottom + 14, { size: Math.max(38, size * 0.2), align, color: labelColor, alpha, maxLines: 2, maxWidth }).y1;
  return { x0: left, y0: y, x1: left + width, y1: bottom, size };
}

/** A photograph cropped to fill (or fit inside) a box. Defaults come from art.photoStyle. */
function photo(key, x, y, w, h, options = {}) {
  const image = photos.get(key);
  if (!image) throw new Error(`photo "${key}" does not exist; available: ${[...photos.keys()].join(', ') || 'none'}`);
  const { zoom = 1, focus = [0.5, 0.5], radius = 0, alpha = 1, filter = 'none', fit = 'cover' } = { ...art.photoStyle, ...options };
  const ratio =
    (fit === 'contain' ? Math.min : Math.max)(w / image.naturalWidth, h / image.naturalHeight) *
    Math.max(fit === 'contain' ? 0.1 : 1, zoom);
  const dw = image.naturalWidth * ratio;
  const dh = image.naturalHeight * ratio;
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, radius);
  g.clip();
  g.globalAlpha *= clamp(alpha);
  if (filter !== 'none') g.filter = filter;
  const left = x + (w - dw) * clamp(focus[0]);
  const top = y + (h - dh) * clamp(focus[1]);
  g.drawImage(image, left, top, dw, dh);
  // Only the part that really shows: a photo fitted inside its box leaves bars beside it.
  shownPhotos.push({
    key,
    alpha: g.globalAlpha,
    ...bounds(Math.max(x, left), Math.max(y, top), Math.min(x + w, left + dw), Math.min(y + h, top + dh))
  });
  g.restore();
}

/** An offscreen canvas in design units, drawn once. Use it for textures and heavy static art. */
function layer(w, h, paint) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil(w * scale);
  sheet.height = Math.ceil(h * scale);
  const context = sheet.getContext('2d');
  context.scale(scale, scale);
  paint(context, w, h);
  return sheet;
}

const tools = {
  g,
  W,
  H,
  safe,
  ease,
  seg,
  clamp,
  lerp,
  rnd,
  noise,
  art,
  text,
  stat,
  photo,
  layer,
  twos,
  spring,
  figure: (x, y, height, options) => drawFigure(g, x, y, height, options),
  depth: (camera, z, draw) => drawPlane(g, W, H, camera, z, draw),
  trace: (points, progress, options) => tracePath(g, points, progress, options)
};

const memo = () => {
  const store = new Map();
  return (key, make) => {
    if (!store.has(key)) store.set(key, make());
    return store.get(key);
  };
};

const contexts = film.scenes.map((scene, index) => {
  const { start, end } = windows[index];
  const shift = (item) => ({ ...item, start: item.start - start, end: item.end - start });
  const total = end - start;
  const beats = [];
  if (UNIT_S > 0) for (let beat = 0; beat < total - 1e-6; beat += UNIT_S) beats.push(Number(beat.toFixed(4)));
  return {
    ...tools,
    bpm: BPM || null,
    beatLen: UNIT_S,
    beats,
    index,
    count: film.scenes.length,
    dur: end - start,
    lines: LINES.filter((line) => scene.lines.includes(line.id)).map(shift),
    facts: FACTS.filter((fact) => scene.lines.includes(fact.line)).map((fact) => ({ ...shift(fact), at: fact.at - start })),
    cache: memo(),
    world:
      typeof scenes[index]?.set === 'function'
        ? (camera, place) => worlds.render(scene.id, g, camera, place)
        : () => {
            throw new Error('export function set(w) to use s.world');
          }
  };
});
const artCache = memo();

/** Run one layer with a clean drawing state, whatever the previous one left behind. */
function paint(draw) {
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.save();
  draw();
  g.restore();
}

function drawScene(index, t, onBackground) {
  const local = clamp(t - windows[index].start, 0, contexts[index].dur);
  const s = { ...contexts[index], t: local, u: local / contexts[index].dur };
  g.reset();
  texts = [];
  shownPhotos = [];
  paint(() => art.background?.({ ...s, t, cache: artCache }));
  onBackground?.();
  paint(() => scenes[index]?.draw?.(s));
  signTexts = worlds?.texts(film.scenes[index].id) ?? [];
  if (character && film.scenes[index].characterExpression !== 'none' && !worlds?.usesHero?.(film.scenes[index].id)) {
    const expression = film.scenes[index].characterExpression || 'idle';
    const pose = film.scenes[index].characterPose ?? 'standing';
    const rig = film.character?.render_type === 'rig';
    paint(() =>
      rig
        ? character.draw(g, expression, (W - 720) / 2, safe.bottom - 720, 720, 720, local, pose)
        : character.draw(g, expression, safe.right - 300, safe.bottom - 420, 300, 420, local, pose)
    );
  }
  paint(() => art.overlay?.({ ...s, t, cache: artCache }));
}

const frameCopy = () => Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
/** The outgoing scene and, for a push, the incoming one. */
const held = frameCopy();
const heldContext = held.getContext('2d');
const next = frameCopy();
const nextContext = next.getContext('2d');

const BLENDS = {
  dissolve(p) {
    g.globalAlpha = 1 - p;
    g.drawImage(held, 0, 0);
  },
  push(p) {
    const offset = Math.round(canvas.height * p);
    nextContext.drawImage(canvas, 0, 0);
    g.drawImage(held, 0, -offset);
    g.drawImage(next, 0, canvas.height - offset);
  },
  wipe(p) {
    const edge = canvas.height * (1 - p);
    if (edge >= 1) g.drawImage(held, 0, 0, canvas.width, edge, 0, 0, canvas.width, edge);
  },
  slide(p) {
    const offset = Math.round(canvas.width * p);
    nextContext.drawImage(canvas, 0, 0);
    g.drawImage(held, -offset, 0);
    g.drawImage(next, canvas.width - offset, 0);
  },
  // The old picture grows past the viewer over the new one, which fills the frame throughout so no edge shows.
  zoom(p) {
    const w = canvas.width * (1 + p * 0.7);
    const h = canvas.height * (1 + p * 0.7);
    g.globalAlpha = 1 - seg(p, 0.2, 0.9);
    g.drawImage(held, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  },
  iris(p) {
    nextContext.drawImage(canvas, 0, 0);
    const closing = p < 0.5;
    const radius = (Math.hypot(canvas.width, canvas.height) / 2) * Math.abs(1 - 2 * p);
    g.fillStyle = art.palette?.ink ?? '#000';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.beginPath();
    g.arc(canvas.width / 2, canvas.height / 2, radius, 0, Math.PI * 2);
    g.clip();
    g.drawImage(closing ? held : next, 0, 0);
  }
};

function drawFilm(t) {
  const found = windows.findIndex((window) => t < window.end);
  const index = found < 0 ? windows.length - 1 : found;
  const p = (t - windows[index].start) / TRANSITION_S;
  const transition = film.scenes[index].transition ?? film.transition;
  const blend = index > 0 && p < 1 && scenes[index - 1] ? BLENDS[transition] : null;
  if (blend) {
    drawScene(index - 1, t);
    heldContext.clearRect(0, 0, held.width, held.height);
    heldContext.drawImage(canvas, 0, 0);
  }
  drawScene(index, t);
  if (blend) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.save();
    blend(ease.inOut(p));
    g.restore();
  }
}

// ---- the checker's view

const thumb = document.createElement('canvas');
thumb.width = THUMB_W;
thumb.height = THUMB_H;
const thumbContext = thumb.getContext('2d', { willReadFrequently: true });

function thumbnail() {
  thumbContext.drawImage(canvas, 0, 0, THUMB_W, THUMB_H);
  const { data } = thumbContext.getImageData(0, 0, THUMB_W, THUMB_H);
  return Array.from({ length: THUMB_W * THUMB_H }, (_, i) =>
    Math.round(data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11)
  );
}

if (probing) {
  window.PROBE = {
    broken,
    H,
    medium: film.medium ?? 'photo',
    palette: art.palette ?? null,
    fonts: art.fonts ?? null,
    hasBackground: typeof art.background === 'function',
    scenes: film.scenes.map((scene, index) => ({
      ...scene,
      start: windows[index].start,
      loaded: Boolean(scenes[index]),
      hasDraw: typeof scenes[index]?.draw === 'function',
      dur: contexts[index].dur,
      facts: contexts[index].facts,
      notes: worlds?.notes(scene.id) ?? []
    })),
    /** Draw scene `index` every `step` seconds and report what each frame shows. */
    scan(index, step) {
      const { start } = windows[index];
      const samples = [];
      for (let t = 0; t < contexts[index].dur; t += step) {
        let bare = null;
        try {
          drawScene(index, start + t, () => (bare = thumbnail()));
          samples.push({ t, texts, signTexts, photos: shownPhotos, thumb: thumbnail(), bare });
        } catch (error) {
          samples.push({ t, error: sourceLine(error) });
          break;
        }
      }
      return samples;
    }
  };
}

// ---- the channel end card, drawn by the studio over the last scene

const creditsFrom = film.credits ? (musicMode ? musicCreditsStart(DUR) : creditsStart(LINES, DUR)) : null;
const LOGO_SIZE = 200;
const LOGO_GAP = 36;
const NAME_SIZE = 76;
const HANDLE_SIZE = 44;

function drawCredits(t) {
  if (creditsFrom === null || t < creditsFrom) return;
  const p = ease.out(seg(t, creditsFrom, creditsFrom + 0.5));
  const { name, handle } = film.credits;
  const display = art.fonts?.display ?? 'sans-serif';
  const body = art.fonts?.body ?? 'sans-serif';
  paint(() => {
    g.globalAlpha = p;
    g.fillStyle = art.palette?.bg ?? '#000';
    g.fillRect(0, 0, W, H);
    // Logo beside the name and handle, the pair centred as one block.
    const logo = creditsLogo ? LOGO_SIZE + LOGO_GAP : 0;
    const room = safe.w - logo;
    const measure = (size, weight, font) => {
      g.font = `${weight} ${size}px ${font}`;
      return (value) => g.measureText(value).width;
    };
    // Measure the name as text() will wrap it, so the block is centred on what is really drawn.
    const nameWidth = measure(NAME_SIZE, 700, display);
    const rows = wrapText(name, room, nameWidth);
    const widest = Math.max(...rows.map(nameWidth));
    const handleWidth = handle ? measure(HANDLE_SIZE, 500, body)(handle) : 0;
    const textWidth = Math.min(room, Math.max(handleWidth, widest));
    const left = (W - logo - textWidth) / 2;
    const middle = H * 0.44 + (1 - p) * 40;
    if (creditsLogo) {
      const ratio = Math.min(LOGO_SIZE / creditsLogo.naturalWidth, LOGO_SIZE / creditsLogo.naturalHeight);
      const w = creditsLogo.naturalWidth * ratio;
      const h = creditsLogo.naturalHeight * ratio;
      g.drawImage(creditsLogo, left + (LOGO_SIZE - w) / 2, middle - h / 2, w, h);
    }
    const align = creditsLogo ? 'left' : 'center';
    const x = creditsLogo ? left + logo : W / 2;
    const block = Math.min(2, rows.length) * NAME_SIZE * 1.14 + (handle ? 14 + HANDLE_SIZE * 1.14 : 0);
    const title = text(name, x, middle - block / 2, { size: NAME_SIZE, weight: 700, font: display, align, maxLines: 2, maxWidth: room });
    if (handle)
      text(handle, x, title.y1 + 14, {
        size: HANDLE_SIZE,
        weight: 500,
        font: body,
        color: art.palette?.accent ?? art.palette?.text ?? '#fff',
        align,
        maxLines: 1,
        maxWidth: room
      });
  });
}

// ---- the channel watermark, top left for the whole film; the end card covers it

const MARK_Y = 138;
const MARK_LOGO = 64;
const MARK_TEXT = 34;

function drawWatermark() {
  if (!watermark) return;
  const label = film.credits.handle ?? film.credits.name;
  paint(() => {
    g.font = `600 ${MARK_TEXT}px ${art.fonts?.body ?? 'sans-serif'}`;
    const logo = creditsLogo ? MARK_LOGO + 14 : 0;
    const width = Math.min(safe.w * 0.6, logo + g.measureText(label).width + 36);
    // A backing in the style's own ground keeps the mark legible over any scene.
    g.globalAlpha = 0.72;
    g.fillStyle = art.palette?.bg ?? '#000';
    g.beginPath();
    g.roundRect(MARGIN - 18, MARK_Y - 10, width, MARK_LOGO + 20, (MARK_LOGO + 20) / 2);
    g.fill();
    g.globalAlpha = 0.95;
    if (creditsLogo) {
      const ratio = Math.min(MARK_LOGO / creditsLogo.naturalWidth, MARK_LOGO / creditsLogo.naturalHeight);
      const w = creditsLogo.naturalWidth * ratio;
      const h = creditsLogo.naturalHeight * ratio;
      g.drawImage(creditsLogo, MARGIN + (MARK_LOGO - w) / 2 - 6, MARK_Y + (MARK_LOGO - h) / 2, w, h);
    }
    text(label, MARGIN + logo, MARK_Y + MARK_LOGO / 2, {
      size: MARK_TEXT,
      weight: 600,
      valign: 'middle',
      maxLines: 1,
      maxWidth: width - logo - 30
    });
  });
}

window.DUR = DUR;
window.TEXTS = (t) => {
  drawFilm(t);
  drawWatermark();
  drawCredits(t);
  return texts.map((item, id) => ({
    id: String(id),
    text: item.text,
    x0: item.x0 * scale,
    y0: item.y0 * scale,
    x1: item.x1 * scale,
    y1: item.y1 * scale
  }));
};
window.render = (t) => {
  drawFilm(t);
  drawWatermark();
  drawCredits(t);
  drawCaptions(t);
};
window.READY = true;
