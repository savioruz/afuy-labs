import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { LlmClient, Message, Reply, ToolSpec } from '../src/internal/modules/llm/model.ts';
import { runAgent } from '../src/internal/modules/authoring/agent.ts';
import type { Problem } from '../src/internal/modules/authoring/model.ts';
import { fileTools } from '../src/internal/modules/authoring/tools.ts';
import { type Drawing, drawReviewed } from '../src/internal/modules/authoring/director.ts';
import { readProjectFile, writeProjectFile } from '../src/internal/modules/authoring/repository.ts';
import { normaliseReview } from '../src/internal/modules/review/dto.ts';
import { reviewScene } from '../src/internal/modules/review/service.ts';
import { AppError } from '../src/internal/shared/errors.ts';

const assignment = {
  id: 's1',
  picture: 'hero stands on a wooden pier',
  motion: 'hero waves and camera pushes in',
  onScreen: ['Pier'],
  narration: 'Morning on the pier.'
};

function fakeClient(handler: (system: string, messages: Message[], tools?: ToolSpec[]) => Promise<Reply> | Reply): LlmClient {
  return {
    send(system, messages, tools) {
      return Promise.resolve(handler(system, messages, tools));
    }
  };
}

test('normaliseReview puts musts first, caps, drops blanks and refuses malformed payloads', () => {
  assert.deepEqual(normaliseReview({ problems: [] }), { status: 'ok', problems: [] });
  assert.deepEqual(
    normaliseReview({ problems: [{ severity: 'should', where: 'feet', what: 'faint shadow', fix: 'darken it' }] }),
    { status: 'ok', problems: [{ must: false, text: 'feet: faint shadow — darken it' }] },
    'advice alone passes the scene'
  );

  assert.deepEqual(
    normaliseReview({
      problems: [
        { severity: 'must', where: '  ', what: '', fix: '' },
        { severity: 'should', where: 'center', what: 'hero too small', fix: 'set height to 1.9' },
        { severity: 'must', where: 'bottom', what: 'hand in caption band', fix: 'raise hero y by 0.2' },
        { where: 'left', what: 'missing shadow', fix: 'enable shadow: true' },
        { where: 'top', what: 'text clipped', fix: 'reduce font size' },
        { severity: 'must', where: 'right', what: 'board is empty', fix: 'draw the chart' }
      ]
    }),
    {
      status: 'problems',
      problems: [
        { must: true, text: 'bottom: hand in caption band — raise hero y by 0.2' },
        { must: true, text: 'left: missing shadow — enable shadow: true' },
        { must: true, text: 'top: text clipped — reduce font size' },
        { must: true, text: 'right: board is empty — draw the chart' }
      ]
    }
  );

  assert.deepEqual(normaliseReview({ problems: [{ severity: 'must', where: 'top', what: ' ', fix: ' ' }] }), {
    status: 'ok',
    problems: []
  });

  assert.equal(normaliseReview({}), null);
  assert.equal(normaliseReview({ problems: 'not-an-array' }), null);
});

test('reviewScene sends stills and previous as images and returns normalised problems', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'review-test-'));
  try {
    const f1 = join(dir, 's1-0.jpg');
    const f2 = join(dir, 's1-1.jpg');
    const f3 = join(dir, 's1-2.jpg');
    const prev = join(dir, 's0-end.jpg');
    await Promise.all([writeFile(f1, 'img-1'), writeFile(f2, 'img-2'), writeFile(f3, 'img-3'), writeFile(prev, 'img-prev')]);

    const seen: { messages: Message[]; tools?: ToolSpec[] }[] = [];
    const logs: string[] = [];
    const client = fakeClient((_system, messages, tools) => {
      seen.push({ messages, tools });
      return {
        text: '',
        calls: [
          {
            id: 'c1',
            name: 'submit_review',
            input: {
              problems: [{ severity: 'must', where: 'center', what: 'figure too small', fix: 'move camera closer' }]
            }
          }
        ],
        truncated: false,
        usage: { in: 10, out: 5 }
      };
    });

    const result = await reviewScene({
      client,
      stills: [
        { t: 0.2, file: f1 },
        { t: 1.0, file: f2 },
        { t: 1.8, file: f3 }
      ],
      previous: { t: 2.0, file: prev },
      assignment,
      look: 'warm morning light',
      medium: 'world',
      log: (line) => logs.push(line)
    });

    assert.deepEqual(result, {
      status: 'problems',
      problems: [{ must: true, text: 'center: figure too small — move camera closer' }]
    });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].tools?.length, 1);
    assert.equal(seen[0].tools?.[0].name, 'submit_review');
    const userMsg = seen[0].messages[0];
    assert.equal(userMsg.role, 'user');
    assert.deepEqual(userMsg.images, [
      { mediaType: 'image/jpeg', base64: Buffer.from('img-1').toString('base64') },
      { mediaType: 'image/jpeg', base64: Buffer.from('img-2').toString('base64') },
      { mediaType: 'image/jpeg', base64: Buffer.from('img-3').toString('base64') },
      { mediaType: 'image/jpeg', base64: Buffer.from('img-prev').toString('base64') }
    ]);
    assert.match(logs[0], /s1/);
    assert.match(logs[1], /figure too small — move camera closer/, 'the findings themselves are in the job log');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('drawReviewed looks at every repair and never loses a working scene', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'review-loop-'));
  const file = 'src/scenes/s1.js';
  const run = async (reviews: string[][], repair: (round: number) => Drawing, shouldAbort = () => false) => {
    const seen: string[][] = [];
    let drawn = 0;
    let reviewed = 0;
    await drawReviewed({
      projectDir: dir,
      file,
      id: 's1',
      known: [],
      log: () => {},
      shouldAbort,
      async draw(_agent, problems) {
        seen.push(problems.map((problem) => problem.text));
        drawn += 1;
        writeProjectFile(dir, file, `version ${drawn}`);
        return drawn === 1 ? { finished: true, problems: [] } : repair(drawn - 1);
      },
      review: async () => reviews[reviewed++] ?? []
    });
    return { seen, reviewed, code: readProjectFile(dir, file) };
  };
  const done: Drawing = { finished: true, problems: [] };
  try {
    assert.deepEqual(await run([[]], () => done), { seen: [[]], reviewed: 1, code: 'version 1' });
    assert.deepEqual(await run([['a'], []], () => done), { seen: [[], ['a']], reviewed: 2, code: 'version 2' });
    assert.deepEqual(await run([['a'], ['b'], ['c']], () => done), { seen: [[], ['a'], ['b']], reviewed: 3, code: 'version 3' });
    const timeout = () => {
      throw new Error('timeout');
    };
    assert.equal((await run([['a']], timeout)).code, 'version 1');
    const broken: Drawing = { finished: false, problems: [{ fatal: true, text: 'x is not defined' }] };
    assert.equal((await run([['a'], ['b']], (round) => (round === 1 ? done : broken))).code, 'version 2');
    await assert.rejects(
      run([['a']], timeout, () => true),
      /timeout/
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('reviewScene returns skipped on no tool call, malformed reply or provider error', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'review-skip-'));
  try {
    const f1 = join(dir, 's1-0.jpg');
    await writeFile(f1, 'img-1');
    const stills = [{ t: 0.5, file: f1 }];

    const cases: LlmClient[] = [
      fakeClient(() => ({ text: 'looks fine', calls: [], truncated: false, usage: { in: 1, out: 1 } })),
      fakeClient(() => ({
        text: '',
        calls: [{ id: 'c1', name: 'submit_review', input: { problems: 'bad' } }],
        truncated: false,
        usage: { in: 1, out: 1 }
      })),
      fakeClient(() => {
        throw new Error('provider does not support images');
      })
    ];

    for (const client of cases) {
      const logs: string[] = [];
      const result = await reviewScene({
        client,
        stills,
        previous: null,
        assignment,
        look: 'warm',
        medium: 'cartoon',
        log: (line) => logs.push(line)
      });
      assert.deepEqual(result, { status: 'skipped', problems: [] });
      assert.equal(logs.length, 1);
      assert.match(logs[0], /s1/);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('reviewScene rethrows job cancellation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'review-cancel-'));
  try {
    const f1 = join(dir, 's1-0.jpg');
    await writeFile(f1, 'img-1');
    const client = fakeClient(() => {
      throw new AppError('errors.llm.cancelled');
    });

    await assert.rejects(
      reviewScene({
        client,
        stills: [{ t: 0.5, file: f1 }],
        previous: null,
        assignment,
        look: 'warm',
        medium: 'photo',
        log: () => {}
      }),
      (error: unknown) => error instanceof AppError && error.key === 'errors.llm.cancelled'
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a drawing agent works on until it calls finish', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'finish-'));
  const file = 'src/scenes/s1.js';
  const edit = (from: string, to: string) => ({ name: 'edit_file', input: { old_string: from, new_string: to } });
  const finish = { name: 'finish', input: {} };
  const play = async (turns: { name: string; input: Record<string, unknown> }[][], verdicts: Problem[][] = []) => {
    writeProjectFile(dir, file, 'const laptop = 1;\nconst dust = 1;\n');
    const heard: string[] = [];
    let turn = 0;
    const finished = await runAgent({
      name: 's1',
      client: fakeClient((_system, messages) => {
        const last = messages.at(-1)!;
        if (last.role === 'tool') heard.push(last.content);
        const calls = (turns[turn++] ?? []).map((call, index) => ({ id: `${turn}-${index}`, ...call }));
        return { text: '', calls, truncated: false, usage: { in: 1, out: 1 } };
      }),
      system: '',
      task: '',
      tools: fileTools({ projectDir: dir, file, check: async () => verdicts.shift() ?? [], onProblems: () => {} }),
      maxTurns: 9,
      log: () => {},
      shouldAbort: () => false
    });
    return { finished, turns: turn, heard, code: readProjectFile(dir, file) };
  };
  try {
    const spread = await play([[edit('laptop = 1', 'laptop = 2')], [edit('dust = 1', 'dust = 2'), finish]]);
    assert.equal(spread.code, 'const laptop = 2;\nconst dust = 2;\n', 'a clean first edit does not end the job');
    assert.deepEqual([spread.finished, spread.turns], [true, 2], 'finish may come with the last edit');

    const early = await play([[finish], [edit('laptop = 1', 'laptop = 2'), finish]]);
    assert.match(early.heard[0], /Nothing was saved yet/);
    assert.equal(early.finished, true);

    const fatal = [{ fatal: true, text: 'x is not defined' }];
    const broken = await play([[edit('laptop = 1', 'laptop = x'), finish], [finish], [finish], [finish]], [fatal]);
    assert.equal(broken.finished, false, 'a broken file is never finished');
    assert.match(broken.heard[0], /MUST: x is not defined/);

    const minor = [{ fatal: false, text: 'text is small' }];
    const polished = await play([[edit('laptop = 1', 'laptop = 2')], [finish], [finish], [finish]], [minor]);
    assert.deepEqual([polished.finished, polished.turns], [true, 4], 'minor problems are refused twice, then accepted');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
