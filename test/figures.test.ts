import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  drawFigure,
  FIGURE_ACTIONS,
  FIGURE_BUILDS,
  FIGURE_HAIR_STYLES,
  FIGURE_MOODS,
  FIGURE_OUTFITS,
  poseFigure
} from '../src/internal/modules/authoring/runtime/figures.js';

type Point = { x: number; y: number };

const EPSILON = 1e-9;
const times = Array.from({ length: 160 }, (_, i) => -2 + i * 0.0371);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** A canvas context that writes down every call and property change. */
function recorder() {
  const log: string[] = [];
  const g = new Proxy({ globalAlpha: 1 } as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : (...args: unknown[]) => void log.push(`${String(key)}(${args.join()})`)),
    set: (target, key, value) => {
      log.push(`${String(key)}=${value}`);
      target[key] = value;
      return true;
    }
  });
  return { g: g as unknown as CanvasRenderingContext2D, log };
}

test('bones keep their length in every action at every time', () => {
  const bones = (action: string, t: number) => {
    const pose = poseFigure(action, t);
    return {
      neck: distance(pose.neck, pose.head),
      torso: distance(pose.hip, pose.neck),
      upperArmLeft: distance(pose.neck, pose.elbowLeft),
      upperArmRight: distance(pose.neck, pose.elbowRight),
      forearmLeft: distance(pose.elbowLeft, pose.handLeft),
      forearmRight: distance(pose.elbowRight, pose.handRight),
      thighLeft: distance(pose.hip, pose.kneeLeft),
      thighRight: distance(pose.hip, pose.kneeRight),
      shinLeft: distance(pose.kneeLeft, pose.footLeft),
      shinRight: distance(pose.kneeRight, pose.footRight)
    };
  };
  const expected = Object.entries(bones('stand', 0));
  for (const action of FIGURE_ACTIONS)
    for (const t of times) {
      const actual: Record<string, number> = bones(action, t);
      for (const [name, length] of expected)
        assert.ok(Math.abs(actual[name] - length) < EPSILON, `${action} ${name} at ${t}: ${actual[name]} is not ${length}`);
    }
});

test('feet stay on or above the ground, and only a run leaves it', () => {
  for (const action of FIGURE_ACTIONS) {
    let airborne = false;
    for (const t of times) {
      const { footLeft, footRight } = poseFigure(action, t);
      const lowest = Math.max(footLeft.y, footRight.y);
      assert.ok(lowest < EPSILON, `${action} is under the ground at ${t}`);
      if (lowest < -EPSILON) airborne = true;
    }
    assert.equal(airborne, action === 'run' || action === 'cheer-jump', `${action} airborne`);
  }
});

test('walk and run swing opposite limbs and bend the knees forward', () => {
  for (const action of ['walk', 'run']) {
    let opposite = 0;
    for (const t of times) {
      const pose = poseFigure(action, t);
      if ((pose.footRight.x - pose.footLeft.x) * (pose.handRight.x - pose.handLeft.x) < 0) opposite++;
      for (const [knee, foot] of [
        [pose.kneeLeft, pose.footLeft],
        [pose.kneeRight, pose.footRight]
      ]) {
        const forward = (knee.x - pose.hip.x) * (foot.y - pose.hip.y) - (knee.y - pose.hip.y) * (foot.x - pose.hip.x);
        assert.ok(forward > 0, `${action} knee bends backwards at ${t}`);
      }
    }
    assert.ok(opposite > times.length * 0.8, `${action} arms oppose the legs in ${opposite} of ${times.length} frames`);
  }
});

test('the leading hand lands on a target, or points straight at one that is too far', () => {
  const [x, y, height] = [400, 1500, 800];
  for (const facing of [1, -1]) {
    const hand = facing > 0 ? 'handRight' : 'handLeft';
    const elbow = facing > 0 ? 'elbowRight' : 'elbowLeft';
    const { g } = recorder();
    const { neck } = drawFigure(g, x, y, height, { facing, t: 0.4 });
    for (const [dx, dy] of [
      [180, -60],
      [90, 150],
      [-40, -200]
    ]) {
      const target = { x: neck.x + dx * facing, y: neck.y + dy };
      const joints = drawFigure(g, x, y, height, { facing, t: 0.4, reach: [target.x, target.y] });
      assert.ok(distance(joints[hand], target) < 1e-6, `facing ${facing} misses ${dx},${dy}`);
    }
    const far = { x: neck.x + 3000 * facing, y: neck.y - 4000 };
    const joints = drawFigure(g, x, y, height, { facing, t: 0.4, reach: [far.x, far.y] });
    const length = distance(neck, joints[elbow]) + distance(joints[elbow], joints[hand]);
    assert.ok(Math.abs(distance(neck, joints[hand]) - length) < 1e-6, 'the arm is straight');
    assert.ok(Math.abs(distance(joints[hand], far) + length - 5000) < 1e-6, 'the arm points at the target');
  }
});

test('joints come back in the caller coordinates, mirrored when facing left', () => {
  const right = drawFigure(recorder().g, 300, 900, 500, { action: 'walk', t: 0.3 });
  const left = drawFigure(recorder().g, 300, 900, 500, { action: 'walk', t: 0.3, facing: -1 });
  const pose = poseFigure('walk', 0.3);
  assert.ok(distance(right.head, { x: 300 + pose.head.x * 500, y: 900 + pose.head.y * 500 }) < 1e-6);
  assert.ok(Math.abs(right.head.r - pose.head.r * 500) < 1e-6);
  assert.ok(distance(left.footLeft, { x: 600 - right.footRight.x, y: right.footRight.y }) < 1e-6);
});

test('the same arguments draw the same picture, whatever was drawn before', () => {
  const picture = (t: number, options = {}) => {
    const { g, log } = recorder();
    drawFigure(g, 100, 200, 300, { action: 'wave', mood: 'happy', shirt: '#336699', talking: true, t, ...options });
    return log;
  };
  const first = picture(1.25);
  assert.notDeepEqual(picture(1.6), first);
  assert.deepEqual(picture(1.25), first);
  assert.deepEqual(poseFigure('run', 0.5, { speed: 2, phase: 0.25 }), poseFigure('run', 1.25));
  const faces = FIGURE_MOODS.map((mood) => picture(0, { mood, talking: false }).join('\n'));
  assert.equal(new Set(faces).size, FIGURE_MOODS.length, 'every mood has its own face');
});

test('bad names and numbers are refused with a message that helps', () => {
  const { g, log } = recorder();
  assert.throws(() => poseFigure('fly', 0), /"fly".*stand, walk, run/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { action: 'constructor' }), /"constructor"/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { mood: 'bored' }), /"bored".*neutral, happy/);
  assert.throws(() => drawFigure(g, NaN, 0, 100), /x must be a finite number/);
  assert.throws(() => drawFigure(g, 0, Infinity, 100), /y must be a finite number/);
  assert.throws(() => drawFigure(g, 0, 0, NaN), /height must be a finite number/);
  assert.throws(() => drawFigure(g, 0, 0, 0), /greater than 0/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { line: -2 }), /greater than 0/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { t: NaN }), /t must be a finite number/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { reach: [1, NaN] }), /reach/);
  assert.deepEqual(log, [], 'nothing is drawn before the arguments are accepted');
});

test('drawing leaves the context as it was and never emits a broken number', () => {
  for (const action of FIGURE_ACTIONS)
    for (const mood of FIGURE_MOODS)
      // The second look is drawn in the middle of a blink.
      for (const look of [{ blink: false }, { shirt: '#cc3344', pants: '#223355', hair: '#442211' }]) {
        const { g, log } = recorder();
        drawFigure(g, 100, 900, 400, { action, mood, t: 1.9, phase: -3.3, talking: true, look: [1, -1], ...look });
        let depth = 0;
        for (const [i, call] of log.entries()) {
          if (call === 'save()') depth++;
          if (call === 'restore()') depth--;
          assert.ok(depth > 0 || i === log.length - 1, `${action} ${mood}: ${call} runs outside save and restore`);
          assert.ok(!/NaN|undefined|Infinity/.test(call), `${action} ${mood}: ${call}`);
        }
        assert.equal(depth, 0);
      }
});

test('transitions keep bone lengths, stay continuous, and keep planted feet still', () => {
  const boneLengths = (pose: ReturnType<typeof poseFigure>) => [
    distance(pose.neck, pose.head),
    distance(pose.hip, pose.neck),
    distance(pose.neck, pose.elbowLeft),
    distance(pose.neck, pose.elbowRight),
    distance(pose.elbowLeft, pose.handLeft),
    distance(pose.elbowRight, pose.handRight),
    distance(pose.hip, pose.kneeLeft),
    distance(pose.hip, pose.kneeRight),
    distance(pose.kneeLeft, pose.footLeft),
    distance(pose.kneeRight, pose.footRight)
  ];
  const expected = boneLengths(poseFigure('stand', 0));
  const pairs: [string, string][] = [
    ['stand', 'wave'],
    ['think', 'celebrate'],
    ['sit', 'stand'],
    ['walk', 'run'],
    ['phone', 'give']
  ];
  const jointNames = [
    'head',
    'neck',
    'hip',
    'elbowLeft',
    'elbowRight',
    'handLeft',
    'handRight',
    'kneeLeft',
    'kneeRight',
    'footLeft',
    'footRight'
  ] as const;

  for (const [fromAction, toAction] of pairs) {
    const from = { action: fromAction, at: 0.3, over: 0.45 };
    let prev = poseFigure(toAction, 0.2, { from });
    for (let t = 0.2 + 1 / 60; t <= 0.85; t += 1 / 60) {
      const curr = poseFigure(toAction, t, { from });
      const actual = boneLengths(curr);
      for (const [i, length] of expected.entries())
        assert.ok(Math.abs(actual[i] - length) < EPSILON, `${fromAction}->${toAction} bone ${i} at ${t}`);
      for (const name of jointNames) {
        const step = distance(prev[name], curr[name]);
        assert.ok(step < 0.06, `${fromAction}->${toAction} ${name} jumped ${step} at ${t}`);
      }
      prev = curr;
    }
  }

  const base = poseFigure('stand', 0.5);
  for (let t = 0.3; t <= 0.75; t += 0.03) {
    const blended = poseFigure('wave', t, { from: { action: 'stand', at: 0.3, over: 0.45 } });
    assert.ok(distance(blended.footLeft, base.footLeft) < EPSILON, `planted left foot slid at ${t}`);
    assert.ok(distance(blended.footRight, base.footRight) < EPSILON, `planted right foot slid at ${t}`);
  }
});

test('run has a genuine airborne phase and a wide stride', () => {
  let maxSpread = 0;
  let bothAirborne = false;
  for (const t of times) {
    const { footLeft, footRight } = poseFigure('run', t);
    maxSpread = Math.max(maxSpread, Math.abs(footRight.x - footLeft.x));
    if (footLeft.y < -0.02 && footRight.y < -0.02) bothAirborne = true;
  }
  assert.ok(bothAirborne, 'run has an airborne phase with both feet off the ground');
  assert.ok(maxSpread > 0.36, `run stride spread ${maxSpread} should be wide`);
});

test('all builds, hair styles, outfits, accessories, and mood takes draw cleanly', () => {
  for (const build of FIGURE_BUILDS)
    for (const hairStyle of FIGURE_HAIR_STYLES)
      for (const outfit of FIGURE_OUTFITS) {
        const { g, log } = recorder();
        drawFigure(g, 200, 900, 720, {
          action: 'type',
          mood: 'happy',
          from: { action: 'stand', mood: 'sad', at: 0.1, over: 0.45 },
          t: 0.3,
          shirt: '#336699',
          pants: '#222833',
          hair: '#553311',
          shoes: '#111111',
          build,
          hairStyle,
          outfit,
          glasses: true,
          beard: true,
          light: 1,
          talking: true
        });
        let depth = 0;
        for (const [i, call] of log.entries()) {
          if (call === 'save()') depth++;
          if (call === 'restore()') depth--;
          assert.ok(depth > 0 || i === log.length - 1, `${build} ${hairStyle} ${outfit}: outside save/restore`);
          assert.ok(!/NaN|undefined|Infinity/.test(call), `${build} ${hairStyle} ${outfit}: ${call}`);
        }
        assert.equal(depth, 0);
      }

  const { g } = recorder();
  assert.throws(() => drawFigure(g, 0, 0, 100, { build: 'giant' }), /"giant".*slim, round/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { hairStyle: 'mohawk' }), /"mohawk".*short, spiky/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { outfit: 'tux' }), /"tux".*tee, shirt/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { from: { action: 'fly', at: 0 } }), /"fly"/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { from: { mood: 'bored', at: 0 } }), /"bored"/);
  assert.throws(() => drawFigure(g, 0, 0, 100, { from: { at: 0, over: 0 } }), /greater than 0/);
});
