// The checker's judgement, kept pure so it can be tested without a browser. Each problem is
// written for the agent that has to fix it.

const W = 1080;
const STEP_TOLERANCE = 4;

/** @typedef {{fatal: boolean, text: string}} Problem */

const must = (text) => ({ fatal: true, text });
const should = (text) => ({ fatal: false, text });
const seconds = (t) => `${t.toFixed(1)} s`;
/** The opening photo covers at least this share of the frame, any other photo at least the second. */
const OPENING_SHARE = 0.5;
const PHOTO_SHARE = 0.12;
/** Below this share of changed picture a scene looks unfinished. */
const FULL_SCENE = 0.35;
/** Share of the frame that has to be brighter than near-black, for the opening and for other scenes. */
const OPENING_LIT = 0.3;
const SCENE_LIT = 0.2;
const percent = (share) => `${Math.round(share * 100)}%`;
const squash = (value) => value.toLowerCase().replace(/\s+/g, '');
const digits = (value) => value.replace(/[^\d]/g, '');

/** Share of thumbnail cells that differ visibly. */
function difference(a, b) {
  let changed = 0;
  for (let i = 0; i < a.length; i += 1) if (Math.abs(a[i] - b[i]) > 5) changed += 1;
  return changed / a.length;
}

const litShare = (thumb) => thumb.filter((luma) => luma > 40).length / thumb.length;

/** Largest share of thumbnail cells that fall within a single 16-luma band. */
function flatShare(thumb) {
  const counts = new Array(256).fill(0);
  for (const luma of thumb) counts[Math.max(0, Math.min(255, Math.round(luma)))] += 1;
  let windowSum = 0;
  for (let i = 0; i < 16; i += 1) windowSum += counts[i];
  let best = windowSum;
  for (let i = 16; i < 256; i += 1) {
    windowSum += counts[i] - counts[i - 16];
    if (windowSum > best) best = windowSum;
  }
  return best / thumb.length;
}
const area = (box) => Math.max(0, box.x1 - box.x0) * Math.max(0, box.y1 - box.y0);
const overlap = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

/** Share of the frame a photo covers, 0 when it is nearly transparent. */
function coverage(photo, H) {
  return photo.alpha < 0.5 ? 0 : area(overlap(photo, { x0: 0, y0: 0, x1: W, y1: H })) / (W * H);
}

/** Text that holds still since the previous sample; text flying in may cross the edges. */
function settled(sample, previous) {
  const near = (a, b) => Math.abs(a - b) <= STEP_TOLERANCE;
  return sample.texts.filter(
    (item) => item.alpha > 0.35 && previous?.texts.some((old) => old.text === item.text && near(old.x0, item.x0) && near(old.y0, item.y0))
  );
}

/**
 * @param {{loaded: boolean, hasDraw: boolean, dur: number, images: string[], facts: {value: string, unit: string, at: number, end: number}[], onScreen?: string[], notes?: string[]}} scene
 * @param {{t: number, error?: string, texts: any[], signTexts?: string[], photos: any[], thumb: number[], bare: number[]}[]} samples
 * @param {{H: number, opening: boolean, medium?: 'photo' | 'cartoon' | 'world'}} film
 * @returns {Problem[]}
 */
export function inspectScene(scene, samples, { H, opening, medium = 'photo' }) {
  if (!scene.hasDraw) return [must('the file must export function draw(s)')];
  const crash = samples.find((sample) => sample.error);
  if (crash) return [must(`draw() throws at t=${seconds(crash.t)}: ${crash.error}`)];

  const problems = [];
  const settledFrames = samples.filter((sample) => sample.t >= Math.min(0.8, scene.dur / 2));
  const filled = Math.max(...settledFrames.map((sample) => difference(sample.thumb, sample.bare)));
  if (filled < 0.03) return [must('the scene draws almost nothing over the background')];
  if (filled < FULL_SCENE)
    problems.push(
      should(`the picture fills only ${percent(filled)} of the frame and the rest is empty background; make the main picture larger`)
    );

  const lit = opening
    ? litShare(samples.find((sample) => sample.t >= 0.4)?.thumb ?? samples[0].thumb)
    : Math.max(...settledFrames.map((sample) => litShare(sample.thumb)));
  const needed = opening ? OPENING_LIT : SCENE_LIT;
  if (lit < needed) {
    const text = `the picture is too dark for a phone: only ${percent(lit)} of the frame is brighter than near-black, at least ${percent(needed)} is needed. Pass s.photo a filter such as "brightness(1.8)" (it replaces the default filter) and lighten or remove dark shading over it`;
    problems.push(opening ? must(text) : should(text));
  }

  const openingPhoto = opening && medium === 'photo';
  for (const [index, key] of scene.images.entries()) {
    const needed = openingPhoto && index === 0 ? OPENING_SHARE : PHOTO_SHARE;
    const frames = openingPhoto && index === 0 ? samples.filter((sample) => sample.t <= 1) : samples;
    const best = Math.max(
      0,
      ...frames.flatMap((sample) => sample.photos.filter((photo) => photo.key === key).map((photo) => coverage(photo, H)))
    );
    if (Math.round(best * 100) >= Math.round(needed * 100)) continue;
    problems.push(
      must(
        openingPhoto && index === 0
          ? `the film must open on photo "${key}": s.photo("${key}", …) has to cover at least ${percent(OPENING_SHARE)} of the frame within the first second (now ${percent(best)}); crop it with fit "cover" and choose the visible part with focus`
          : `photo "${key}" belongs to this scene but is never shown at a useful size (at least ${percent(PHOTO_SHARE)} of the frame, now ${percent(best)})`
      )
    );
  }

  for (const fact of scene.facts) {
    const frames = samples.filter((sample) => sample.t >= fact.at + 0.5 && sample.t <= fact.end + 0.2);
    const shown = (sample) => sample.texts.some((item) => item.alpha > 0.5 && digits(item.text).includes(digits(fact.value)));
    if (frames.length && !frames.some(shown)) {
      problems.push(
        should(
          `the narrator says "${fact.value} ${fact.unit}" at t=${seconds(fact.at)} but the figure is not on screen; show it with s.stat() from that moment`
        )
      );
    }
  }

  for (const note of scene.notes ?? []) problems.push(should(note));
  for (const label of scene.onScreen ?? []) {
    // Joined, so a label that wraps or is set word by word still counts.
    const shown = (sample) =>
      squash([...sample.texts.filter((item) => item.alpha > 0.35).map((item) => item.text), ...(sample.signTexts ?? [])].join('')).includes(
        squash(label)
      );
    if (!samples.some(shown))
      problems.push(
        should(
          `the text "${label}" belongs on screen but is never drawn in the whole scene; check that the code that draws it really runs (an early return, a "visible" test, a wrong time) and that what it labels is there too`
        )
      );
  }

  const reported = new Set();
  const once = (key, text) => {
    if (reported.has(key)) return;
    reported.add(key);
    problems.push(should(text));
  };
  samples.forEach((sample, index) => {
    const still = settled(sample, samples[index - 1]);
    still.forEach((item, position) => {
      const label = `"${item.text.slice(0, 40)}"`;
      if (item.x0 < 20 || item.x1 > W - 20 || item.y0 < 30)
        once(
          `out ${item.text}`,
          `text ${label} runs out of the frame at t=${seconds(sample.t)} (x ${Math.round(item.x0)}–${Math.round(item.x1)}, y ${Math.round(item.y0)}); keep it inside s.safe`
        );
      if (item.y1 > H * 0.865)
        once(`low ${item.text}`, `text ${label} sits in the caption band at t=${seconds(sample.t)}; keep it above s.safe.bottom`);
      if (item.size < 28)
        once(`small ${item.text}`, `text ${label} is ${Math.round(item.size)} px; nothing below 30 px is readable on a phone`);
      for (const other of still.slice(position + 1)) {
        const shared = area(overlap(item, other));
        if (other.text !== item.text && shared > 0.2 * Math.min(area(item), area(other))) {
          once(
            `over ${[item.text, other.text].sort().join()}`,
            `text ${label} overlaps "${other.text.slice(0, 40)}" at t=${seconds(sample.t)}`
          );
        }
      }
    });
  });

  let since = 0;
  let longest = { from: 0, length: 0 };
  samples.forEach((sample, index) => {
    if (index === 0 || difference(sample.thumb, samples[since].thumb) > 0.004) since = index;
    const length = sample.t - samples[since].t;
    if (length > longest.length) longest = { from: samples[since].t, length };
  });
  if (longest.length > 2.5)
    problems.push(
      should(
        `nothing moves for ${seconds(longest.length)} from t=${seconds(longest.from)}; add a slow camera move or a new beat timed to the narration`
      )
    );

  if (medium !== 'photo') {
    if (settledFrames.length >= 2) {
      const change = difference(settledFrames[0].thumb, settledFrames.at(-1).thumb);
      if (change < 0.15)
        problems.push(
          should(
            `the camera or picture hardly changes over the scene (only ${percent(change)} of the frame differs between start and end); pan, dolly or orbit the camera or animate the background`
          )
        );
    }
    const flat = Math.max(0, ...settledFrames.map((sample) => flatShare(sample.thumb)));
    if (flat > 0.7)
      problems.push(
        should(`the frame is too uniform (${percent(flat)} is one flat tone); add varied lighting, props, ground detail or contrast`)
      );
  }
  return problems;
}

/** @param {{broken: Record<string, string>, palette: any, fonts: any, hasBackground: boolean}} stage @returns {Problem[]} */
export function inspectArt({ broken, palette, fonts, hasBackground }, backgroundSamples) {
  if (broken.art) return [must(broken.art)];
  const problems = [];
  for (const name of ['bg', 'text', 'accent', 'muted'])
    if (typeof palette?.[name] !== 'string') problems.push(must(`palette.${name} is missing (a CSS colour string)`));
  for (const name of ['display', 'body', 'number'])
    if (typeof fonts?.[name] !== 'string') problems.push(must(`fonts.${name} is missing (a CSS font-family list)`));
  if (!hasBackground) problems.push(must('export function background(s) is missing'));
  const crash = backgroundSamples.find((sample) => sample.error);
  if (crash) problems.push(must(`background() or overlay() throws: ${crash.error}`));
  const ratio = contrast(palette?.bg, palette?.text);
  if (ratio && ratio < 4.5) problems.push(must(`palette.text on palette.bg has contrast ${ratio.toFixed(1)}; it needs at least 4.5`));
  return problems;
}

/** WCAG contrast of two #rrggbb colours, or null for other notations. */
export function contrast(a, b) {
  const luminance = (hex) => {
    const channels = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(String(hex));
    if (!channels) return null;
    const [r, g, bl] = channels.slice(1).map((pair) => {
      const c = Number.parseInt(pair, 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luminance(a), luminance(b)];
  return x === null || y === null ? null : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
