import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProp, PROP_NAMES, PROPS } from '../src/internal/modules/authoring/runtime/props.js';

type RecordedCall = {
  kind: string;
  nums: number[];
  color?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
};

type MatState = {
  x: number;
  y: number;
  z: number;
  ry: number;
};

function rotateEuler(px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0): [number, number, number] {
  let x = px;
  let y = py;
  let z = pz;
  if (rx) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    const ny = y * c - z * s;
    const nz = y * s + z * c;
    y = ny;
    z = nz;
  }
  if (ry) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const nx = x * c + z * s;
    const nz = -x * s + z * c;
    x = nx;
    z = nz;
  }
  if (rz) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    const nx = x * c - y * s;
    const ny = x * s + y * c;
    x = nx;
    y = ny;
  }
  return [x, y, z];
}

function toWorld(lx: number, ly: number, lz: number, parent: MatState): [number, number, number] {
  const [rx, ry, rz] = rotateEuler(lx, ly, lz, 0, parent.ry, 0);
  return [parent.x + rx, parent.y + ry, parent.z + rz];
}

function boundsFromCorners(corners: [number, number, number][]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, y, z] of corners) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function makeHandle(x = 0, y = 0, z = 0, ry = 0) {
  return { x, y, z, rx: 0, ry, rz: 0, scale: 1, visible: true };
}

type Builder = {
  box: (x: number, y: number, z: number, w: number, h: number, d: number, color?: string, options?: Record<string, unknown>) => unknown;
  cylinder: (x: number, y: number, z: number, r: number, h: number, color?: string, options?: Record<string, unknown>) => unknown;
  cone: (x: number, y: number, z: number, r: number, h: number, color?: string, options?: Record<string, unknown>) => unknown;
  ball: (x: number, y: number, z: number, r: number, color?: string) => unknown;
  sign: (x: number, y: number, z: number, w: number, h: number, paint: unknown) => unknown;
  lamp: (x: number, y: number, z: number, opts?: { color?: string; power?: number; reach?: number }) => unknown;
  group: (x: number, y: number, z: number, ry: number, build: (w2: Builder) => void) => unknown;
  rnd: (seed: number) => number;
};

function makeFakeBuilder() {
  const calls: RecordedCall[] = [];
  let lamps = 0;

  function createScope(parent: MatState): Builder {
    const recordBoxLike = (
      kind: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: string | undefined,
      options: Record<string, unknown> = {}
    ) => {
      const rx = Number(options.rx ?? 0);
      const ry = Number(options.ry ?? 0);
      const rz = Number(options.rz ?? 0);
      const corners: [number, number, number][] = [];
      for (const sx of [-w / 2, w / 2]) {
        for (const sy of [0, h]) {
          for (const sz of [-d / 2, d / 2]) {
            const [ox, oy, oz] = rotateEuler(sx, sy, sz, rx, ry, rz);
            corners.push(toWorld(x + ox, y + oy, z + oz, parent));
          }
        }
      }
      const b = boundsFromCorners(corners);
      calls.push({ kind, nums: [x, y, z, w, h, d, rx, ry, rz], color, ...b });
      return makeHandle(x, y, z, ry);
    };

    const scope = {
      box(x: number, y: number, z: number, w: number, h: number, d: number, color?: string, options?: Record<string, unknown>) {
        return recordBoxLike('box', x, y, z, w, h, d, color, options);
      },
      cylinder(x: number, y: number, z: number, r: number, h: number, color?: string, options?: Record<string, unknown>) {
        const topR = Number(options?.radiusTop ?? r);
        const maxR = Math.max(r, topR);
        return recordBoxLike('cylinder', x, y, z, maxR * 2, h, maxR * 2, color, options);
      },
      cone(x: number, y: number, z: number, r: number, h: number, color?: string, options?: Record<string, unknown>) {
        const topR = Number(options?.radiusTop ?? 0);
        const maxR = Math.max(r, topR);
        return recordBoxLike('cone', x, y, z, maxR * 2, h, maxR * 2, color, options);
      },
      ball(x: number, y: number, z: number, r: number, color?: string) {
        const corners: [number, number, number][] = [];
        for (const sx of [-r, r]) {
          for (const sy of [0, 2 * r]) {
            for (const sz of [-r, r]) {
              corners.push(toWorld(x + sx, y + sy, z + sz, parent));
            }
          }
        }
        const b = boundsFromCorners(corners);
        calls.push({ kind: 'ball', nums: [x, y, z, r], color, ...b });
        return makeHandle(x, y, z);
      },
      sign(x: number, y: number, z: number, w: number, h: number, paint: unknown) {
        assert.equal(typeof paint, 'function');
        return recordBoxLike('sign', x, y, z, w, h, 0, undefined);
      },
      lamp(x: number, y: number, z: number, opts: { color?: string; power?: number; reach?: number } = {}) {
        lamps++;
        const [wx, wy, wz] = toWorld(x, y, z, parent);
        calls.push({
          kind: 'lamp',
          nums: [x, y, z, opts.power ?? 1, opts.reach ?? 1],
          color: opts.color,
          minX: wx,
          maxX: wx,
          minY: wy,
          maxY: wy,
          minZ: wz,
          maxZ: wz
        });
        return makeHandle(x, y, z);
      },
      group(x: number, y: number, z: number, ry: number, build: (w2: Builder) => void) {
        const [wx, wy, wz] = toWorld(x, y, z, parent);
        const child = createScope({ x: wx, y: wy, z: wz, ry: parent.ry + ry });
        build(child);
        return makeHandle(x, y, z, ry);
      },
      rnd(seed: number) {
        const raw = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
        return raw - Math.floor(raw);
      }
    };
    return scope;
  }

  return {
    w: createScope({ x: 0, y: 0, z: 0, ry: 0 }),
    calls,
    getLamps: () => lamps
  };
}

test('PROP_NAMES matches PROPS keys and contains expected props', () => {
  assert.deepEqual(PROP_NAMES, Object.keys(PROPS));
  assert.equal(PROP_NAMES.length, 53);
  for (const name of ['shophouse', 'kiosk', 'stall', 'angkot', 'plastic-chair', 'desk', 'river', 'cloud-puff']) {
    assert.ok(PROP_NAMES.includes(name), `missing prop ${name}`);
  }
});

test('buildProp throws on unknown name and lists valid names', () => {
  const { w } = makeFakeBuilder();
  assert.throws(
    () => buildProp(w, 'spaceship'),
    (err: unknown) => err instanceof Error && err.message.includes('shophouse') && err.message.includes('cloud-puff')
  );
});

test('every prop builds without options, uses finite numbers, stays in bounds, and has <= 40 primitives', () => {
  for (const name of PROP_NAMES) {
    const spec = (PROPS as Record<string, { size: number[]; about: string }>)[name];
    assert.equal(spec.size.length, 3);
    assert.equal(typeof spec.about, 'string');
    assert.ok(spec.about.length > 5);

    const builder = makeFakeBuilder();
    buildProp(builder.w, name);
    assert.ok(builder.calls.length > 0, `${name} produced no primitives`);
    assert.ok(builder.calls.length <= 40, `${name} produced ${builder.calls.length} primitives (limit 40)`);
    assert.ok(builder.getLamps() <= 4, `${name} produced ${builder.getLamps()} lamps`);

    const [W, H, D] = spec.size;
    for (const call of builder.calls) {
      for (const n of call.nums) {
        assert.ok(Number.isFinite(n), `${name} has non-finite number in ${call.kind}`);
      }
      if (name !== 'river') {
        assert.ok(call.minY >= -1e-6, `${name} (${call.kind}) went below y=0: ${call.minY}`);
      }
      if (name !== 'cloud-puff' && call.kind !== 'lamp') {
        assert.ok(call.minX >= -(W / 2) * 1.1 - 1e-6, `${name} minX ${call.minX} < -${(W / 2) * 1.1}`);
        assert.ok(call.maxX <= (W / 2) * 1.1 + 1e-6, `${name} maxX ${call.maxX} > ${(W / 2) * 1.1}`);
        assert.ok(call.maxY <= H * 1.1 + 1e-6, `${name} maxY ${call.maxY} > ${H * 1.1}`);
        assert.ok(call.minZ >= -(D / 2) * 1.1 - 1e-6, `${name} minZ ${call.minZ} < -${(D / 2) * 1.1}`);
        assert.ok(call.maxZ <= (D / 2) * 1.1 + 1e-6, `${name} maxZ ${call.maxZ} > ${(D / 2) * 1.1}`);
      }
    }
  }
});

test('every prop respects color option and is deterministic per seed', () => {
  for (const name of PROP_NAMES) {
    const customColor = '#123456';
    const b1 = makeFakeBuilder();
    const b2 = makeFakeBuilder();
    buildProp(b1.w, name, { color: customColor, seed: 42, lit: true });
    buildProp(b2.w, name, { color: customColor, seed: 42, lit: true });

    assert.ok(b1.getLamps() <= 4, `${name} with lit:true exceeded 4 lamps`);
    assert.ok(
      b1.calls.some((c) => c.color === customColor),
      `${name} ignored color option`
    );
    assert.deepEqual(b1.calls, b2.calls, `${name} is not deterministic for seed 42`);
  }
});

test('prop-specific options work cleanly', () => {
  const b = makeFakeBuilder();
  buildProp(b.w, 'shophouse', { signText: 'KOPI', lit: true });
  buildProp(b.w, 'wall', { hasWindow: true });
  buildProp(b.w, 'shelf', { contents: 'jars' });
  buildProp(b.w, 'clock', { time: '03:30' });
  buildProp(b.w, 'laptop', { screenPaint: () => {} });
  buildProp(b.w, 'poster', { paint: () => {} });
  assert.ok(b.calls.length > 0);
});
