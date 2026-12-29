import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawPlane, planeTransform, spring, tracePath, twos } from '../src/internal/modules/authoring/runtime/motion.js';

const W = 1080;
const H = 1920;

interface Stroke {
  points: number[][];
  color: string;
  width: number;
  dash: number[];
}

/** Records strokes in frame pixels, following the transform and the save/restore stack like a real canvas. */
function recorder() {
  const strokes: Stroke[] = [];
  const stack: object[] = [];
  let path: number[][] = [];
  const state = { matrix: [1, 0, 0, 1, 0, 0], strokeStyle: 'caller', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', dash: [9, 9] };
  const snapshot = () => {
    const { matrix, strokeStyle, lineWidth, lineCap, lineJoin, dash } = ctx;
    return { matrix, strokeStyle, lineWidth, lineCap, lineJoin, dash };
  };
  const transform = (a: number, b: number, c: number, d: number, e: number, f: number): void => {
    const [A, B, C, D, E, F] = ctx.matrix;
    ctx.matrix = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const add = (x: number, y: number): void => {
    const [a, b, c, d, e, f] = ctx.matrix;
    path.push([a * x + c * y + e, b * x + d * y + f]);
  };
  const ctx: typeof state & Record<string, unknown> = {
    ...state,
    save: () => void stack.push(snapshot()),
    restore: () => void Object.assign(ctx, stack.pop()),
    translate: (x: number, y: number) => transform(1, 0, 0, 1, x, y),
    rotate: (r: number) => transform(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0),
    scale: (x: number, y: number) => transform(x, 0, 0, y, 0, 0),
    setLineDash: (dash: number[]) => void (ctx.dash = dash),
    beginPath: () => void (path = []),
    moveTo: add,
    lineTo: add,
    stroke: () => void strokes.push({ points: path, color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash })
  };
  const assertRestored = () => {
    assert.equal(stack.length, 0);
    assert.deepEqual(snapshot(), state);
  };
  return { g: ctx as unknown as CanvasRenderingContext2D, strokes, assertRestored };
}

function near(actual: number[], expected: number[], tolerance = 1e-6) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) <= tolerance, `[${actual}] is not [${expected}]`));
}

const lengthOf = (points: number[][]) =>
  points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);

function trace(points: number[][], progress: number, options: Parameters<typeof tracePath>[3] = {}) {
  const canvas = recorder();
  const tip = tracePath(canvas.g, points, progress, options);
  canvas.assertRestored();
  return { tip, strokes: canvas.strokes };
}

const corner = [
  [0, 0],
  [100, 0],
  [100, 300]
];
const square = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100]
];

test('twos holds each drawing and never shows it late', () => {
  let summed = 0;
  for (let k = 0; k < 1200; k++) {
    near([twos(k / 12), twos(summed), twos(k / 12 + 0.04)], [k / 12, k / 12, k / 12], 1e-9);
    summed += 1 / 12;
  }
  for (let frame = 0; frame < 3600; frame++) near([twos(frame / 60)], [Math.floor(frame / 5) / 12], 1e-9);
  assert.equal(twos(0.2, 8), 0.125);
});

test('spring starts at 0, rests on exactly 1 and arrives there without a jump', () => {
  for (const bounce of [0, 0.1, 0.3, 0.6, 0.9]) {
    for (const p of [-1, 0]) assert.equal(spring(p, bounce), 0);
    for (const p of [1, 2]) assert.equal(spring(p, bounce), 1);
    near([spring(1e-6, bounce), spring(1 - 1e-6, bounce)], [0, 1], 1e-4);
  }
});

test('spring overshoots more with greater bounce and not at all without it', () => {
  const peak = (bounce: number) => Math.max(...Array.from({ length: 1001 }, (_, i) => spring(i / 1000, bounce)));
  assert.equal(peak(0), 1);
  const peaks = [0, 0.1, 0.3, 0.6, 0.9].map(peak);
  peaks.slice(1).forEach((value, i) => assert.ok(value > peaks[i], peaks.join(', ')));
  assert.equal(spring(0.2, -3), spring(0.2, 0));
  assert.equal(spring(0.2, 7), spring(0.2, 0.9));
});

test('a camera at rest leaves every plane where it was laid out', () => {
  for (const z of [0.25, 1, 6]) {
    assert.deepEqual(planeTransform({}, z), { scale: 1, dx: 0, dy: 0, roll: 0 });
    assert.deepEqual(planeTransform({ x: 0, y: 0, zoom: 1, roll: 0 }, z), { scale: 1, dx: 0, dy: 0, roll: 0 });
  }
});

test('near planes pan and zoom more than far ones', () => {
  assert.deepEqual(planeTransform({ x: 100, y: -40, zoom: 2, roll: 0.1 }, 2), { scale: 1.5, dx: -50, dy: 20, roll: 0.1 });
  const planes = [0.5, 1, 2, 5].map((z) => planeTransform({ x: 100, y: 60, zoom: 1.4 }, z));
  planes.slice(1).forEach((far, i) => {
    assert.ok(Math.abs(far.dx) < Math.abs(planes[i].dx));
    assert.ok(Math.abs(far.dy) < Math.abs(planes[i].dy));
    assert.ok(far.scale < planes[i].scale);
  });
});

test('zooming far out never flips or collapses a near plane', () => {
  assert.equal(planeTransform({ zoom: 0.1 }, 0.5).scale, 0.05);
});

test('an impossible distance or camera is refused by name', () => {
  for (const z of [0, -1, NaN, Infinity]) assert.throws(() => planeTransform({}, z), /z must be/);
  for (const key of ['x', 'y', 'zoom', 'roll']) {
    for (const value of [NaN, Infinity]) assert.throws(() => planeTransform({ [key]: value }, 1), new RegExp(`camera\\.${key}`));
  }
  for (const zoom of [0, -2]) assert.throws(() => planeTransform({ zoom }, 1), /camera\.zoom must be above 0/);
});

test('drawPlane turns and scales about the frame centre, then pans', () => {
  const { g, strokes, assertRestored } = recorder();
  const result = drawPlane(g, W, H, { x: 100, y: -50, zoom: 2, roll: Math.PI / 2 }, 1, () => {
    g.beginPath();
    g.moveTo(W / 2, H / 2);
    g.lineTo(W / 2 + 10, H / 2);
    g.stroke();
    return 'drawn';
  });
  assert.equal(result, 'drawn');
  near(strokes[0].points[0], [W / 2 - 100, H / 2 + 50]);
  near(strokes[0].points[1], [W / 2 - 100, H / 2 + 70]);
  assertRestored();
});

test('drawPlane restores the canvas when draw throws', () => {
  const { g, assertRestored } = recorder();
  const fail = () => {
    throw new Error('broken scene');
  };
  assert.throws(() => drawPlane(g, W, H, { x: 30 }, 2, fail), /broken scene/);
  assertRestored();
});

test('a trace is measured by length, not by number of points', () => {
  const { tip, strokes } = trace(corner, 0.5, { smooth: false });
  assert.ok(tip);
  near([tip.x, tip.y, tip.angle], [100, 100, Math.PI / 2]);
  assert.equal(strokes.length, 1);
  near(strokes[0].points.flat(), [0, 0, 100, 0, 100, 100]);

  const full = lengthOf(trace(corner, 1).strokes[0].points);
  for (const progress of [0.1, 0.25, 0.8]) near([lengthOf(trace(corner, progress).strokes[0].points)], [full * progress]);
});

test('a smooth trace rounds corners and still passes through every point', () => {
  const uneven = [
    [0, 0],
    [200, 0],
    [210, 10],
    [40, 400]
  ];
  // Closing the line folds it back by about 150 degrees, so that corner stays the tightest.
  for (const [closed, limit] of [
    [false, 0.6],
    [true, 1.2]
  ] as const) {
    const drawn = trace(uneven, 1, { closed }).strokes[0].points;
    for (const [x, y] of uneven)
      assert.ok(
        drawn.some((point) => point[0] === x && point[1] === y),
        `misses ${x},${y}`
      );
    assert.ok(lengthOf(drawn) > lengthOf(closed ? [...uneven, uneven[0]] : uneven));
    const turns = drawn.slice(2).map((point, i) => {
      const [a, b] = [drawn[i], drawn[i + 1]];
      const turn = Math.atan2(point[1] - b[1], point[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    });
    assert.ok(Math.max(...turns) < limit, `sharpest turn ${Math.max(...turns)}`);
  }
});

test('a trace that has not started draws nothing and one past the end stops exactly there', () => {
  for (const smooth of [true, false]) {
    for (const progress of [0, -2]) {
      const { tip, strokes } = trace(corner, progress, { smooth, arrow: true });
      assert.equal(strokes.length, 0);
      assert.ok(tip);
      assert.deepEqual([tip.x, tip.y], [0, 0]);
    }
    for (const progress of [1, 1.7]) {
      const { tip, strokes } = trace(
        [
          [0.1, 0.2],
          [0.7, 0.3],
          [33.3, 77.7]
        ],
        progress,
        { smooth }
      );
      assert.ok(tip);
      assert.deepEqual([tip.x, tip.y], [33.3, 77.7]);
      assert.deepEqual(strokes[0].points.at(-1), [33.3, 77.7]);
    }
  }
});

test('a closed trace returns to its start, whether or not the first point is repeated', () => {
  for (const points of [square, [...square, [0, 0]]]) {
    const { tip } = trace(points, 0.875, { closed: true, smooth: false });
    assert.ok(tip);
    near([tip.x, tip.y, tip.angle], [0, 50, -Math.PI / 2]);
    for (const smooth of [true, false]) {
      const end = trace(points, 1, { closed: true, smooth }).tip;
      assert.deepEqual([end?.x, end?.y], [0, 0]);
    }
  }
});

test('repeated points change nothing and a line without length is only a place', () => {
  const doubled = corner.flatMap((point) => [point, [...point]]);
  for (const smooth of [true, false]) assert.deepEqual(trace(doubled, 0.6, { smooth }), trace(corner, 0.6, { smooth }));
  for (const closed of [true, false]) {
    for (const progress of [0, 0.5, 1]) {
      const { tip, strokes } = trace(
        [
          [5, 6],
          [5, 6],
          [5, 6]
        ],
        progress,
        { closed, arrow: true }
      );
      assert.deepEqual(tip, { x: 5, y: 6, angle: 0 });
      assert.equal(strokes.length, 0);
    }
  }
});

test('fewer than two points are not a line', () => {
  for (const points of [[], [[1, 2]]]) assert.deepEqual(trace(points, 1), { tip: null, strokes: [] });
});

test('an arrowhead sits on the tip, points forward and grows with the line', () => {
  const headSize = (width: number) => {
    const { tip, strokes } = trace(
      [
        [0, 0],
        [200, 0]
      ],
      0.5,
      { arrow: true, width, dash: [12, 8] }
    );
    assert.ok(tip);
    assert.equal(strokes.length, 2);
    assert.deepEqual(strokes[0].dash, [12, 8]);
    assert.deepEqual(strokes[1].dash, []);
    const [left, point, right] = strokes[1].points;
    near(point, [tip.x, tip.y]);
    assert.ok(left[0] < tip.x && right[0] < tip.x);
    assert.ok(left[1] * right[1] < 0);
    return lengthOf([left, point]);
  };
  near([headSize(12)], [headSize(6) * 2]);
});

test('a trace uses its own style, not the one left on the canvas', () => {
  const [plain] = trace(corner, 1).strokes;
  assert.deepEqual([plain.color, plain.width, plain.dash], ['#1c1b1a', 8, []]);
  const [styled] = trace(corner, 1, { color: 'red', width: 3, dash: [4, 2] }).strokes;
  assert.deepEqual([styled.color, styled.width, styled.dash], ['red', 3, [4, 2]]);
});

test('coordinates and progress that are not numbers are refused', () => {
  assert.throws(
    () =>
      trace(
        [
          [0, 0],
          [NaN, 5]
        ],
        1
      ),
    /points\[1\]/
  );
  assert.throws(() => trace(corner, NaN), /progress/);
});
