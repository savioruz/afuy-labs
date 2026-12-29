import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  actorPixelSize,
  mapJointFromBillboard,
  mapReachToBillboard,
  projectPoint,
  validateCamera,
  WORLD_LIGHTS
} from '../src/internal/modules/authoring/runtime/world.js';

const PRESETS = ['day', 'morning', 'sunset', 'night', 'indoor', 'rain'] as const;

test('WORLD_LIGHTS defines all six distinct presets', () => {
  assert.deepEqual(Object.keys(WORLD_LIGHTS).sort(), [...PRESETS].sort());
  const sunColors = new Set(PRESETS.map((k) => WORLD_LIGHTS[k].sun.color));
  const fogColors = new Set(PRESETS.map((k) => WORLD_LIGHTS[k].fog.color));
  const sunDirs = new Set(PRESETS.map((k) => WORLD_LIGHTS[k].sun.dir.join(',')));
  assert.equal(sunColors.size, 6);
  assert.equal(fogColors.size, 6);
  assert.equal(sunDirs.size, 6);
  assert.ok(WORLD_LIGHTS.rain.groundTint < 0.8);
  assert.equal(WORLD_LIGHTS.day.groundTint, 1);
  assert.equal(WORLD_LIGHTS.night.sky.stars, true);
  assert.ok(WORLD_LIGHTS.night.ambient.intensity >= 1);
});

test('validateCamera normalizes defaults and rejects invalid inputs', () => {
  const ok = validateCamera({ from: [0, 2, 6], at: [0, 1, 0] });
  assert.equal(ok.fov, 38);
  assert.equal(ok.roll, 0);
  assert.throws(() => validateCamera(null as never));
  assert.throws(() => validateCamera({ from: [0, Number.NaN, 6], at: [0, 1, 0] }));
  assert.throws(() => validateCamera({ from: [0, 2, 6], at: [0, 1, Number.POSITIVE_INFINITY] }));
  assert.throws(() => validateCamera({ from: [1, 1, 1], at: [1, 1, 1] }));
  assert.throws(() => validateCamera({ from: [0, 2, 6], at: [0, 1, 0], fov: 0 }));
  assert.throws(() => validateCamera({ from: [0, 2, 6], at: [0, 1, 0], fov: 180 }));
  assert.throws(() => validateCamera({ from: [0, 2, 6], at: [0, 1, 0], roll: Number.NaN }));
});

test('projectPoint maps world coordinates to design units and checks visibility', () => {
  const camera = { from: [0, 1, 6], at: [0, 1, 0], fov: 40, roll: 0 };
  const center = projectPoint([0, 1, 0], camera, 1080, 1920);
  assert.equal(center.visible, true);
  assert.ok(Math.abs(center.x - 540) < 1e-6);
  assert.ok(Math.abs(center.y - 960) < 1e-6);

  const upRight = projectPoint([0.6, 1.8, 0], camera, 1080, 1920);
  assert.equal(upRight.visible, true);
  assert.ok(upRight.x > 540 && upRight.y < 960);

  const behind = projectPoint([0, 1, 8], camera, 1080, 1920);
  assert.equal(behind.visible, false);

  const offscreen = projectPoint([50, 1, 0], camera, 1080, 1920);
  assert.equal(offscreen.visible, false);

  const rolled = projectPoint([0.5, 1, 0], { ...camera, roll: Math.PI / 2 }, 1080, 1920);
  assert.ok(Math.abs(rolled.x - 540) < 1e-6);
  assert.ok(rolled.y > 960);

  assert.throws(() => projectPoint([Number.NaN, 0, 0], camera, 1080, 1920));
});

test('actorPixelSize clamps billboard resolution between 512 and 1024', () => {
  const far = actorPixelSize(1.7, 40, 38, 1920);
  const mid = actorPixelSize(1.7, 6, 38, 1920);
  const near = actorPixelSize(1.7, 1.5, 38, 1920);
  assert.equal(far, 512);
  assert.ok(mid >= 512 && mid <= 1024);
  assert.equal(near, 1024);
});

test('billboard reach and joint mapping round-trip in world space', () => {
  const actorPos = [2, 0.2, -3];
  const actorScale = 1.2;
  const figHeight = 1.7;
  const size = 768;
  const figPx = size / 1.5;
  const cx = size / 2;
  const feetY = (size * 1.4) / 1.5;

  for (const yaw of [0, Math.PI / 4, -Math.PI / 3]) {
    const localX = 0.45;
    const localY = 1.35;
    const worldPoint = [actorPos[0] + localX * Math.cos(yaw), actorPos[1] + localY, actorPos[2] - localX * Math.sin(yaw)];
    const [bx, by] = mapReachToBillboard(worldPoint, actorPos, actorScale, yaw, figHeight, cx, feetY, figPx);
    const recovered = mapJointFromBillboard({ x: bx, y: by }, actorPos, actorScale, yaw, figHeight, cx, feetY, figPx);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(recovered[i] - worldPoint[i]) < 1e-9, `yaw ${yaw} axis ${i}`);
    }
  }
  assert.throws(() => mapReachToBillboard([1, Number.NaN, 0], actorPos, actorScale, 0, figHeight, cx, feetY, figPx));
});
