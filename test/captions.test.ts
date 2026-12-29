import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutCue, type CaptionLayout } from '../src/internal/modules/captions/runtime/captions.js';
import { buildCues } from '../src/internal/modules/captions/service.ts';

// Average Helvetica advance: close enough to decide where lines break.
const options = {
  size: 56,
  maxWidth: 1080 * 0.84,
  measure: (text: string, weight: number, px: number) => [...text].length * px * (weight >= 700 ? 0.58 : 0.54)
};

function wordsOf(layout: CaptionLayout) {
  return layout.rows.flatMap((row) => row.words.map((word) => word.runs.map((run) => run.text.trim()).join('')));
}

const cases: Record<string, string> = {
  'sentence without numbers': 'Perekaman ini terjadi di wilayah gunung Merapi',
  'very long sentence':
    'Perekaman ini terjadi di wilayah gunung Merapi ketika para peneliti sedang menyiapkan peralatan untuk pengamatan malam hari yang panjang',
  'one word wider than the frame': 'https://contoh.example/halaman-yang-sangat-panjang-sekali-sampai-tidak-muat'
};

for (const [name, text] of Object.entries(cases)) {
  test(`caption: ${name} stays whole and inside the frame`, () => {
    const layout = layoutCue(text, options);
    assert.equal(wordsOf(layout).join(' '), text);
    for (const row of layout.rows)
      assert.ok(row.width <= options.maxWidth, `row ${row.width.toFixed(0)} px > ${options.maxWidth.toFixed(0)} px`);
  });
}

test('caption: a number and its unit never split across rows', () => {
  const words = wordsOf(layoutCue('Yang kita ganti cuma satu benda yaitu piston 62 milimeter, naik dari 50% standar.', options));
  assert.ok(words.includes('62milimeter,'), words.join('|'));
  assert.ok(words.includes('50%'), words.join('|'));
});

test('every word of a long line reaches the screen, in cues of at most two rows', () => {
  const text =
    'Perekaman ini terjadi di wilayah gunung Merapi, ketika kubah lava setinggi 2.930 m runtuh dan awan panas meluncur sejauh 7 km ke arah barat daya.';
  const cues = buildCues([{ id: 'l1', text, start: 1, end: 11, pauses: [[4.1, 4.4]] }]);
  assert.equal(cues.map((cue) => cue.text).join(' '), text);
  assert.ok(cues.every((cue) => cue.text.length <= 58));
  assert.equal(cues[0].start, 1);
  assert.equal(cues.at(-1)?.end, 11);
  cues.slice(1).forEach((cue, index) => assert.equal(cue.start, cues[index].end));
});
