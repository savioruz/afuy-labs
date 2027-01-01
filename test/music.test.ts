import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateBpm, musicGrid } from '../src/internal/modules/audio/analysis.ts';
import { parseMusicPlan } from '../src/internal/modules/authoring/dto.ts';
import { musicSceneSystem } from '../src/internal/modules/authoring/prompt.ts';
import { submitMusicPlanTool } from '../src/internal/modules/authoring/tools.ts';
import { parseCreateMusic, readMusicForm } from '../src/internal/modules/videos/dto.ts';
import { AppError } from '../src/internal/shared/errors.ts';

function clicks(bpm: number): Float32Array {
  const rate = 44100;
  const samples = new Float32Array(rate * 12);
  const period = 60 / bpm;
  for (let t = 0; t < 12; t += period) {
    const start = Math.round(t * rate);
    for (let j = 0; j < 400 && start + j < samples.length; j += 1) samples[start + j] = Math.sin(j * 0.3) * Math.exp(-j / 80);
  }
  return samples;
}

test('tempo is estimated from a click track and absent on silence', () => {
  for (const bpm of [90, 120, 140]) assert.ok(Math.abs((estimateBpm(clicks(bpm), 44100) ?? 0) - bpm) <= 2, `bpm ${bpm}`);
  assert.equal(estimateBpm(new Float32Array(44100 * 4), 44100), null);
  assert.deepEqual(musicGrid(30, 120, true).units, 60);
  assert.deepEqual(musicGrid(30, 120, false), { unitS: 30 / 16, units: 16, bpm: 0 });
});

const musicPlan = (over: object = {}) => ({
  look: 'A neon rain night with wet asphalt reflections and a slow pulse on every beat.',
  transition: 'dissolve',
  mood: 'lonely, reflective, moving forward',
  images: [],
  scenes: [
    { id: 'open', beats: 6, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] },
    { id: 'close', beats: 10, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] }
  ],
  ...over
});

test('a music plan needs scenes whose beats add up to the film total', () => {
  assert.deepEqual(parseMusicPlan(musicPlan(), { units: 16 }).problems, []);
  assert.ok(parseMusicPlan(musicPlan(), { units: 24 }).problems.some((p) => p.includes('sum to exactly 24')));
  const noMood = musicPlan({ mood: '' });
  assert.ok(parseMusicPlan(noMood, { units: 16 }).problems.some((p) => p.includes('mood')));
});

function musicForm(extra: [string, string | File][] = []): FormData {
  const form = new FormData();
  form.set('song', 'Lagu Uji');
  form.set('artist', 'Artis Uji');
  form.set('styleId', '22');
  form.set('presetId', '1');
  form.set('duration', '30');
  for (const [key, value] of extra) form.set(key, value);
  return form;
}

test('music form: beat sync needs a song file, user-only photos need a photo, duration is optional', () => {
  const withFileForm = musicForm([
    ['syncBeats', 'on'],
    ['music', new File([new Uint8Array(10)], 'song.mp3', { type: 'audio/mpeg' })]
  ]);
  const withFile = parseCreateMusic(readMusicForm(withFileForm), withFileForm);
  assert.equal(withFile.syncBeats, true);
  assert.ok(withFile.file);
  const noFileForm = musicForm([['syncBeats', 'on']]);
  const noFile = parseCreateMusic(readMusicForm(noFileForm), noFileForm);
  assert.equal(noFile.syncBeats, false);
  assert.equal(noFile.duration, 30);
  const noDurationForm = musicForm([['duration', '']]);
  assert.equal(parseCreateMusic(readMusicForm(noDurationForm), noDurationForm).duration, null);
  const userOnly = musicForm([['photoSource', 'user']]);
  assert.throws(
    () => parseCreateMusic(readMusicForm(userOnly), userOnly),
    (error: unknown) => error instanceof AppError && error.key === 'errors.video.photosRequired'
  );
});

test('music plans enforce medium, people, and transition rules and gate the 3D world API prompt', () => {
  const genBg = { key: 'bg', source: 'generate', query: 'sky', prompt: 'flat sky', shows: 'sky', people: false };
  assert.deepEqual(
    parseMusicPlan(
      musicPlan({
        medium: 'world',
        images: [genBg],
        scenes: [
          { id: 'open', beats: 6, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: ['bg'], transition: 'cut' },
          { id: 'close', beats: 10, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [], transition: 'zoom' }
        ]
      }),
      { units: 16 }
    ).problems,
    []
  );
  assert.ok(
    parseMusicPlan(
      musicPlan({
        medium: 'cartoon',
        images: [{ ...genBg, people: true }],
        scenes: [{ id: 'open', beats: 16, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: ['bg'] }]
      }),
      { units: 16 }
    ).problems.some((p) => p.includes('people: false'))
  );
  assert.ok(
    parseMusicPlan(
      musicPlan({
        medium: 'world',
        images: [{ key: 's', source: 'search', query: 'q', prompt: 'p', shows: 's', people: false }],
        scenes: [{ id: 'open', beats: 16, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: ['s'] }]
      }),
      { units: 16 }
    ).problems.some((p) => p.includes('not "search"'))
  );
  assert.ok(parseMusicPlan(musicPlan({ medium: 'invalid' }), { units: 16 }).problems.some((p) => p.includes('medium:')));
  assert.ok(parseMusicPlan(musicPlan({ transition: 'spin' }), { units: 16 }).problems.some((p) => p.includes('transition:')));

  const tool = submitMusicPlanTool(16, null, {}, () => {});
  const schema = tool.parameters as { required: string[]; properties: { images: { items: { required: string[] } } } };
  assert.ok(schema.required.includes('medium'));
  assert.ok(schema.properties.images.items.required.includes('people'));

  const input = {
    projectDir: '/tmp/x',
    title: 't',
    brief: 'b',
    language: 'id',
    durationS: 30,
    size: { width: 1080, height: 1920 },
    style: { name: 's', content: '# S\n' },
    channel: null,
    photos: [],
    photoSource: 'web' as const,
    watermark: false,
    captions: false,
    subagents: 1,
    agent: {} as never,
    web: { search: null, fetch: null },
    images: { search: null, generator: null },
    log: () => {},
    shouldAbort: () => false,
    onUsage: () => {},
    song: { song: 'S', artist: 'A', bpm: 120, sync: true, mood: 'bright', topic: null, sourceLink: null, units: 16, unitS: 0.5 }
  };
  const worldPrompt = musicSceneSystem(input, parseMusicPlan(musicPlan({ medium: 'world' }), { units: 16 }).plan, '');
  const photoPrompt = musicSceneSystem(input, parseMusicPlan(musicPlan({ medium: 'photo' }), { units: 16 }).plan, '');
  assert.ok(worldPrompt.includes('3D WORLD API'));
  assert.ok(!photoPrompt.includes('3D WORLD API'));
});
