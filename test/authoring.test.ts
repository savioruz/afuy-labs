import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMusicPlan, parsePlan } from '../src/internal/modules/authoring/dto.ts';
import { NO_PEOPLE_PROMPT_SUFFIX, sceneSystem } from '../src/internal/modules/authoring/prompt.ts';
import { inspectScene } from '../src/internal/modules/authoring/runtime/inspect.js';
import { creditsStart, previewMoments, scheduleScenes } from '../src/internal/modules/authoring/runtime/schedule.js';
import { castImages } from '../src/internal/modules/authoring/service.ts';
import { submitPlanTool } from '../src/internal/modules/authoring/tools.ts';
import { sourceProblems } from '../src/internal/modules/authoring/validator.ts';

const image = (key: string) => ({ key, source: 'search', query: 'Gunung Merapi', prompt: 'a volcano at dusk', shows: 'Merapi' });
const scene = (id: string, lines: string[], images: string[] = []) => ({
  id,
  lines,
  beat: 'b',
  picture: 'p',
  motion: 'm',
  onScreen: [],
  images
});
const line = (id: string) => ({ id, text: 'Perekaman ini terjadi di wilayah gunung Merapi pada malam hari.' });
const plan = (over: object = {}) => ({
  look: 'Dark volcanic paper with a single warm light from the crater side.',
  transition: 'dissolve',
  narration: [line('l1'), line('l2'), line('l3')],
  images: [image('hero')],
  scenes: [scene('open', ['l1'], ['hero']), scene('rest', ['l2', 'l3'])],
  sources: [],
  ...over
});

test('a complete plan is accepted', () => {
  assert.deepEqual(parsePlan(plan(), 15).problems, []);
});

test('a plan without an opening picture is refused', () => {
  const missing = parsePlan(plan({ images: [], scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'])] }), 15).problems;
  assert.ok(missing.some((problem) => problem.includes('images[0] is required')));
  const unused = parsePlan(plan({ scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'], ['hero'])] }), 15).problems;
  assert.ok(unused.some((problem) => problem.includes('first scene opens on images[0]')));
});

test('narration lines that are skipped, repeated or reordered are refused', () => {
  for (const scenes of [
    [scene('open', ['l1'], ['hero']), scene('rest', ['l3'])],
    [scene('open', ['l1', 'l2'], ['hero']), scene('rest', ['l2', 'l3'])],
    [scene('open', ['l2'], ['hero']), scene('rest', ['l1', 'l3'])]
  ]) {
    assert.ok(parsePlan(plan({ scenes }), 15).problems.some((problem) => problem.includes('exactly the narration ids')));
  }
});

test('scene windows cover the whole film without gaps', () => {
  const lines = [
    { id: 'l1', start: 0.5, end: 4 },
    { id: 'l2', start: 4.35, end: 8 },
    { id: 'l3', start: 8, end: 11 }
  ];
  const windows = scheduleScenes([scene('a', ['l1']), scene('b', ['l2']), scene('c', ['l3'])], lines, 13.4);
  assert.equal(windows[0].start, 0);
  assert.equal(windows[2].end, 13.4);
  assert.equal(windows[0].end, windows[1].start);
  assert.equal(windows[1].end, windows[2].start);
  assert.ok(windows[1].start >= 4 && windows[1].start < 4.35);
});

test('source checks report syntax errors with their line and refuse nondeterminism', () => {
  assert.deepEqual(sourceProblems('export function draw(s) { s.g.fillRect(0, 0, s.W, s.H); }'), []);
  assert.match(sourceProblems('const a = 1;\nexport function draw(s) {\n  s.g.foo(;\n}')[0].text, /line 3/);
  assert.equal(sourceProblems('export function draw(s) { const x = Math.random(); }').length, 1);
  assert.equal(sourceProblems("import x from './x.js';\nexport function draw(s) {}").length, 1);
});

const H = 1920;
const cells = (value: number) => new Array(100).fill(value);
const sample = (t: number, over: object = {}) => ({ t, texts: [], photos: [], bare: cells(0), thumb: cells(50 + t * 20), ...over });
const frames = (over: (t: number) => object) => Array.from({ length: 16 }, (_, i) => i * 0.2).map((t) => sample(t, over(t)));
const info = (over: object = {}) => ({ loaded: true, hasDraw: true, dur: 3, images: [] as string[], facts: [], ...over });
const texts = (problems: { text: string }[]) => problems.map((problem) => problem.text).join('\n');

test('the opening scene must show its photo large within the first second', () => {
  const photo = (w: number) => ({ key: 'hero', alpha: 1, x0: 0, y0: 0, x1: w, y1: H });
  const opening = { H, opening: true };
  assert.deepEqual(
    inspectScene(
      info({ images: ['hero'] }),
      frames(() => ({ photos: [photo(1080)] })),
      opening
    ),
    []
  );
  const late = inspectScene(
    info({ images: ['hero'] }),
    frames((t) => ({ photos: t > 1.5 ? [photo(1080)] : [] })),
    opening
  );
  assert.ok(late[0].fatal && late[0].text.includes('must open on photo'));
  const small = inspectScene(
    info({ images: ['hero'] }),
    frames(() => ({ photos: [photo(400)] })),
    opening
  );
  assert.ok(small[0].fatal);
});

test('blank scenes and crashes are fatal, missing figures and cut text are not', () => {
  const film = { H, opening: false };
  assert.ok(
    inspectScene(
      info(),
      frames(() => ({ thumb: cells(0) })),
      film
    )[0].fatal
  );
  assert.ok(inspectScene(info(), [{ ...sample(0), error: 'x is not defined' }], film)[0].fatal);
  const facts = [{ value: '2.930', unit: 'm', at: 1, end: 3 }];
  const box = { alpha: 1, size: 60, x0: 100, y0: 400, x1: 400, y1: 460 };
  assert.deepEqual(
    inspectScene(
      info({ facts }),
      frames(() => ({ texts: [{ ...box, text: '2.930' }] })),
      film
    ),
    []
  );
  const missing = inspectScene(
    info({ facts }),
    frames(() => ({})),
    film
  );
  assert.match(texts(missing), /2\.930 m/);
  assert.ok(missing.every((problem) => !problem.fatal));
  assert.match(
    texts(
      inspectScene(
        info(),
        frames(() => ({ texts: [{ ...box, text: 'Merapi', x0: -90 }] })),
        film
      )
    ),
    /runs out of the frame/
  );
});

test('an opening that looks like a black screen is refused', () => {
  const photo = { key: 'hero', alpha: 1, x0: 0, y0: 0, x1: 1080, y1: H };
  const dim = (t: number) => ({ photos: [photo], thumb: [...new Array(90).fill(12 + t * 6), ...new Array(10).fill(120)] });
  const problems = inspectScene(info({ images: ['hero'] }), frames(dim), { H, opening: true });
  assert.ok(problems.some((problem) => problem.fatal && problem.text.includes('too dark')));
});

test('the end card follows the last word and is left out when the film has no room for it', () => {
  const lines = [{ end: 4 }, { end: 10 }];
  assert.equal(creditsStart(lines, 13.6), 10.25);
  assert.equal(creditsStart(lines, 10.8), null);
  assert.equal(creditsStart([], 3), 0.25);
});

const userPhoto = (key: string) => ({ key, source: 'user', query: '', prompt: '', shows: `foto ${key}` });
const illustration = (key: string) => ({
  key,
  source: 'generate',
  query: 'Gunung Merapi',
  prompt: 'flat cel-shaded cartoon of a volcano',
  shows: 'Merapi'
});

test('an illustration-only channel accepts generated illustrations and rejects search or user photos', () => {
  const rules = { illustrationOnly: true, allowWeb: false, userKeys: [] };
  assert.deepEqual(parsePlan(plan({ images: [illustration('hero')] }), 15, rules).problems, []);

  const searched = parsePlan(plan(), 15, rules).problems;
  assert.ok(searched.some((p) => p.includes('illustration-only') && p.includes('source "generate"')));

  const userScenes = [scene('open', ['l1'], ['user1']), scene('rest', ['l2', 'l3'])];
  const user = parsePlan(plan({ images: [userPhoto('user1')], scenes: userScenes }), 15, rules).problems;
  assert.ok(user.some((p) => p.includes('illustration-only')));

  const incomplete = parsePlan(plan({ images: [{ ...illustration('hero'), query: '', prompt: '' }] }), 15, rules).problems;
  assert.ok(incomplete.some((p) => p.includes('key, query, prompt and shows')));
});

test('a music plan for an illustration-only channel accepts generated illustrations and rejects search', () => {
  const musicPlan = (images: object[]) => ({
    look: 'Warm paper with flat cel-shaded cartoon shapes and thick dark ink outlines.',
    transition: 'dissolve',
    mood: 'Bright and playful.',
    images,
    scenes: [{ id: 'open', beats: 4, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: ['hero'] }],
    sources: []
  });
  const rules = { units: 4, illustrationOnly: true, allowWeb: false, userKeys: [] };
  assert.deepEqual(parseMusicPlan(musicPlan([illustration('hero')]), rules).problems, []);
  assert.ok(parseMusicPlan(musicPlan([image('hero')]), rules).problems.some((p) => p.includes('illustration-only')));
});

test('onScreen text cannot repeat narration or repeat within a scene', () => {
  const narration = [{ id: 'l1', text: 'Ketinggian gunung ini 2.930 m di atas permukaan laut.' }, line('l2'), line('l3')];
  const custom = (onScreen: string[]) =>
    plan({
      narration,
      scenes: [{ ...scene('open', ['l1'], ['hero']), onScreen }, scene('rest', ['l2', 'l3'])]
    });
  assert.ok(parsePlan(custom(['2.930 m']), 15).problems.some((p) => p.includes('repeats the narration')));
  assert.ok(parsePlan(custom(['2930 m']), 15).problems.some((p) => p.includes('repeats the narration')));
  assert.ok(parsePlan(custom(['Kabut', 'Kabut']), 15).problems.some((p) => p.includes('is repeated')));
  assert.deepEqual(parsePlan(custom(['Kabut', 'Kawah']), 15).problems, []);
});

test('a plan for user photos must open on user1 and use every one, with no web pictures when asked', () => {
  const images = [userPhoto('user1'), userPhoto('user2')];
  const scenes = [scene('open', ['l1'], ['user1']), scene('rest', ['l2', 'l3'], ['user2'])];
  assert.deepEqual(parsePlan(plan({ images, scenes }), 15, { userKeys: ['user1', 'user2'], allowWeb: false }).problems, []);

  const reversed = [userPhoto('user2'), userPhoto('user1')];
  assert.ok(
    parsePlan(plan({ images: reversed, scenes }), 15, { userKeys: ['user1', 'user2'] }).problems.some((p) => p.includes('must come first'))
  );

  const missing = [userPhoto('user1')];
  assert.ok(
    parsePlan(plan({ images: missing, scenes }), 15, { userKeys: ['user1', 'user2'] }).problems.some((p) => p.includes('must come first'))
  );

  const web = [userPhoto('user1'), userPhoto('user2'), image('extra')];
  const webScenes = [scene('open', ['l1'], ['user1']), scene('rest', ['l2', 'l3'], ['user2', 'extra'])];
  assert.ok(
    parsePlan(plan({ images: web, scenes: webScenes }), 15, { userKeys: ['user1', 'user2'], allowWeb: true }).problems.length === 0
  );
  assert.ok(
    parsePlan(plan({ images: web, scenes: webScenes }), 15, { userKeys: ['user1', 'user2'], allowWeb: false }).problems.some((p) =>
      p.includes('own photos only')
    )
  );

  const forged = [userPhoto('user1'), userPhoto('stranger')];
  assert.ok(
    parsePlan(plan({ images: forged, scenes }), 15, { userKeys: ['user1', 'user2'] }).problems.some((p) => p.includes('source "user"'))
  );
  const swapped = [image('user1'), userPhoto('user2')];
  assert.ok(
    parsePlan(plan({ images: swapped, scenes }), 15, { userKeys: ['user1', 'user2'] }).problems.some((p) => p.includes('must come first'))
  );
});

test('cartoon and world plans allow zero images, forbid search, require people: false on generated images, and validate medium/transition', () => {
  const genBg = (over: object = {}) => ({
    key: 'bg',
    source: 'generate',
    query: 'empty street',
    prompt: 'toon street',
    shows: 'street',
    people: false,
    ...over
  });
  for (const medium of ['cartoon', 'world'] as const) {
    assert.deepEqual(
      parsePlan(plan({ medium, images: [], scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'])] }), 15).problems,
      []
    );
    assert.deepEqual(
      parsePlan(plan({ medium, images: [genBg()], scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'], ['bg'])] }), 15).problems,
      []
    );
    assert.ok(parsePlan(plan({ medium }), 15).problems.some((p) => p.includes('not "search"')));
    assert.ok(
      parsePlan(
        plan({ medium, images: [genBg({ people: true })], scenes: [scene('open', ['l1'], ['bg']), scene('rest', ['l2', 'l3'])] }),
        15
      ).problems.some((p) => p.includes('people: false'))
    );
    assert.ok(
      parsePlan(
        plan({
          medium,
          images: [{ key: 'bg', source: 'generate', query: 'q', prompt: 'p', shows: 's' }],
          scenes: [scene('open', ['l1'], ['bg']), scene('rest', ['l2', 'l3'])]
        }),
        15
      ).problems.some((p) => p.includes('people: false'))
    );
    assert.ok(
      parsePlan(
        plan({ medium, images: [userPhoto('user1')], scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'], ['user1'])] }),
        15,
        { userKeys: ['user1'] }
      ).problems.some((p) => p.includes('first scene opens on images[0]'))
    );
  }

  assert.ok(parsePlan(plan({ medium: 'clay' }), 15).problems.some((p) => p.includes('medium:')));
  assert.ok(parsePlan(plan({ transition: 'spin' }), 15).problems.some((p) => p.includes('transition:')));
  const badSceneTrans = [scene('open', ['l1'], ['hero']), { ...scene('rest', ['l2', 'l3']), transition: 'fade' }];
  assert.ok(parsePlan(plan({ scenes: badSceneTrans }), 15).problems.some((p) => p.includes('transition must be one of')));
  const okSceneTrans = [scene('open', ['l1'], ['hero']), { ...scene('rest', ['l2', 'l3']), transition: 'slide' }];
  const parsed = parsePlan(plan({ scenes: okSceneTrans }), 15);
  assert.deepEqual(parsed.problems, []);
  assert.equal(parsed.plan.scenes[1].transition, 'slide');
});

test('castImages forces an opener only for photo films, and world prompts appear only for world medium', () => {
  const imgs = [
    { key: 'bg', file: 'assets/bg.png', width: 1080, height: 1920, shows: 'bg', origin: 'generate' as const, page: null, title: '' }
  ];
  const reqs = [{ key: 'bg', source: 'generate' as const, query: 'q', prompt: 'p', shows: 's', people: false }];
  const scenes = [
    { id: 'open', images: [] },
    { id: 'rest', images: ['bg'] }
  ];
  assert.deepEqual(castImages({ medium: 'photo', images: reqs, scenes }, imgs)[0].images, ['bg']);
  assert.deepEqual(castImages({ medium: 'cartoon', images: reqs, scenes }, imgs)[0].images, []);
  assert.deepEqual(castImages({ medium: 'world', images: reqs, scenes }, imgs)[0].images, []);

  assert.ok(NO_PEOPLE_PROMPT_SUFFIX.includes('no people') && NO_PEOPLE_PROMPT_SUFFIX.includes('no text'));
  const tool = submitPlanTool(15, null, {}, () => {});
  const schema = tool.parameters as { required: string[]; properties: { images: { items: { required: string[] } } } };
  assert.ok(schema.required.includes('medium'));
  assert.ok(schema.properties.images.items.required.includes('people'));

  const dummyInput = {
    projectDir: '/tmp/x',
    title: 't',
    brief: 'b',
    language: 'id',
    durationS: 15,
    size: { width: 1080, height: 1920 },
    style: { name: 's', content: '# S\n' },
    channel: null,
    photos: [],
    photoSource: 'web' as const,
    watermark: false,
    captions: true,
    subagents: 1,
    agent: {} as never,
    web: { search: null, fetch: null },
    images: { search: null, generator: null },
    log: () => {},
    shouldAbort: () => false,
    onUsage: () => {}
  };
  const worldPrompt = sceneSystem(
    dummyInput,
    parsePlan(plan({ medium: 'world', images: [], scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'])] }), 15).plan,
    ''
  );
  const cartoonPrompt = sceneSystem(
    dummyInput,
    parsePlan(plan({ medium: 'cartoon', images: [], scenes: [scene('open', ['l1']), scene('rest', ['l2', 'l3'])] }), 15).plan,
    ''
  );
  assert.ok(worldPrompt.includes('3D WORLD API') && worldPrompt.includes('shophouse') && worldPrompt.includes('cloud-puff'));
  assert.ok(!cartoonPrompt.includes('3D WORLD API'));
});

test('the storyboard shows the last scene before the end card covers it', () => {
  const windows = [
    { start: 0, end: 4 },
    { start: 4, end: 14 }
  ];
  // The end card covers the last scene from second 9.
  assert.deepEqual(previewMoments(windows, 14, 9), [0.5, 2.6, 7.25, 13.6]);
  assert.deepEqual(previewMoments(windows, 14, null), [0.5, 2.6, 10.5]);
});
