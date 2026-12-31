import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast, inspectArt, inspectScene } from '../src/internal/modules/authoring/runtime/inspect.js';

const H = 1920;
const variedThumb = (shift = 0) => Array.from({ length: 100 }, (_, i) => ((i * 17 + shift) % 240) + 10);
const sample = (t: number, over: object = {}) => ({
  t,
  texts: [],
  photos: [],
  bare: new Array(100).fill(0),
  thumb: variedThumb(Math.round(t * 60)),
  ...over
});
const frames = (over: (t: number) => object = () => ({})) => Array.from({ length: 16 }, (_, i) => i * 0.2).map((t) => sample(t, over(t)));
const info = (over: object = {}) => ({ loaded: true, hasDraw: true, dur: 3, images: [] as string[], facts: [], ...over });

test('cartoon and world films need no opening photo on scene 1', () => {
  for (const medium of ['cartoon', 'world'] as const) {
    assert.deepEqual(inspectScene(info(), frames(), { H, opening: true, medium }), []);
    const smallPhoto = { key: 'hero', alpha: 1, x0: 0, y0: 0, x1: 400, y1: 600 };
    assert.deepEqual(
      inspectScene(
        info({ images: ['hero'] }),
        frames(() => ({ photos: [smallPhoto] })),
        { H, opening: true, medium }
      ),
      []
    );
  }
});

test('cartoon and world scenes warn when camera or picture hardly changes', () => {
  const staticScene = inspectScene(
    info(),
    frames(() => ({ thumb: variedThumb(0) })),
    { H, opening: false, medium: 'world' }
  );
  assert.ok(staticScene.some((p) => !p.fatal && /hardly changes/.test(p.text)));

  // A lone small moving object (5% of cells) does not count as a camera move.
  const base = variedThumb(0);
  const smallMover = (t: number) => {
    const thumb = [...base];
    const start = Math.round(t * 10) % 90;
    for (let i = start; i < start + 5; i += 1) thumb[i] = 250;
    return { thumb };
  };
  const smallMove = inspectScene(info(), frames(smallMover), { H, opening: false, medium: 'cartoon' });
  assert.ok(smallMove.some((p) => !p.fatal && /hardly changes/.test(p.text)));

  const cameraMove = inspectScene(info(), frames(), { H, opening: false, medium: 'world' });
  assert.equal(cameraMove.filter((p) => /hardly changes/.test(p.text)).length, 0);
});

test('cartoon and world scenes warn when a frame is too uniform', () => {
  const flat = (t: number) => ({
    thumb: [...new Array(78).fill(Math.min(240, 120 + Math.round(t * 25))), ...new Array(22).fill(40)]
  });
  const problems = inspectScene(info(), frames(flat), { H, opening: false, medium: 'world' });
  assert.ok(problems.some((p) => !p.fatal && /too uniform/.test(p.text)));
});

test('planned texts that never appear and floating walls are reported', () => {
  const about = (over: object, frame: object = {}) =>
    inspectScene(
      info(over),
      frames(() => frame),
      { H, opening: false, medium: 'world' }
    ).map((problem) => problem.text);
  const row = (text: string, alpha = 1) => ({ text, alpha, size: 60, x0: 100, x1: 500, y0: 400, y1: 460 });
  assert.match(about({ onScreen: ['Tingkat stres'] })[0], /"Tingkat stres" belongs on screen but is never drawn/);
  assert.match(about({ onScreen: ['Tingkat stres'] }, { texts: [row('Tingkat stres', 0.1)] })[0], /never drawn/);
  assert.deepEqual(about({ onScreen: ['Tingkat stres'] }, { texts: [row('TINGKAT'), { ...row('stres'), y0: 470, y1: 530 }] }), []);
  assert.deepEqual(about({ onScreen: ['Tingkat stres'] }, { signTexts: ['Tingkat stres'] }), []);
  assert.deepEqual(about({ notes: ['a wall floats'] }), ['a wall floats']);
});

test('inspectArt checks palette, fonts, background and contrast', () => {
  const ok = {
    broken: {},
    palette: { bg: '#101014', text: '#f5f5f5', accent: '#ff9900', muted: '#888899' },
    fonts: { display: 'sans-serif', body: 'sans-serif', number: 'monospace' },
    hasBackground: true
  };
  assert.deepEqual(inspectArt(ok, []), []);
  const bad = { ...ok, palette: { ...ok.palette, text: '#222228' } };
  assert.ok(inspectArt(bad, []).some((p) => p.fatal && /contrast/.test(p.text)));
  assert.ok((contrast('#000000', '#ffffff') ?? 0) > 20);
});
