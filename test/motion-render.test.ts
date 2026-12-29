import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TRANSITIONS, type MusicPlan } from '../src/internal/modules/authoring/model.ts';
import { writeMusicStage, writeProjectFile } from '../src/internal/modules/authoring/repository.ts';
import { writeCaptions } from '../src/internal/modules/captions/service.ts';
import { writeTiming } from '../src/internal/modules/timeline/service.ts';
import { closeServer, openDemo } from '../vendor/lemo-opuscar/core/render/page.mjs';

if (process.env.MOTION_RENDER_CHILD === '1') await exerciseRenderer();
else {
  test('the motion kit and every transition draw through the real film stage', { timeout: 120_000 }, () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-render-'));
    try {
      const result = spawnSync(process.execPath, ['run', new URL(import.meta.url).pathname], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 120_000,
        env: { ...process.env, STUDIO_DATA: data, MOTION_RENDER_CHILD: '1' }
      });
      assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    } finally {
      fs.rmSync(data, { recursive: true, force: true });
    }
  });
}

async function exerciseRenderer() {
  const project = path.join(process.env.STUDIO_DATA!, 'project');
  fs.mkdirSync(project, { recursive: true });
  writeProjectFile(project, 'src/art.js', "export function background(s) { s.g.fillStyle = '#ffffff'; s.g.fillRect(0, 0, s.W, s.H); }\n");
  writeProjectFile(
    project,
    'src/scenes/kit.js',
    `export function draw(s) {
  const camera = { x: s.t * 100 };
  s.depth(camera, 3, () => { s.g.fillStyle = '#ff0000'; s.g.fillRect(100, 100, 100, 100); });
  s.depth(camera, 1, () => { s.g.fillStyle = '#0000ff'; s.g.fillRect(500, 100, 100, 100); });
  s.trace([[100, 400], [900, 400]], s.u, { color: '#00ff00', width: 30 });
  s.figure(540, 1500, 800, { action: 'walk', t: s.twos(s.t), shirt: '#ff00ff' });
}\n`
  );
  writeProjectFile(
    project,
    'src/scenes/after.js',
    "export function draw(s) { s.g.fillStyle = '#222222'; s.g.fillRect(0, 0, s.W, s.H); }\n"
  );
  const scenes = ['kit', 'after'].map((id) => ({ id, beats: 1, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] }));
  writeTiming(project, { duration: 4, lines: [] }, { bpm: 30, unitS: 2 });
  writeCaptions(project, []);

  try {
    for (const transition of TRANSITIONS) {
      const plan: MusicPlan = { look: 'look', transition, mood: 'mood', images: [], scenes, sources: [] };
      writeMusicStage(project, plan, scenes, [], null, false, null);
      const { browser, page } = await openDemo(project, { w: 270, h: 480, gl: false });
      try {
        const frame = (time: number) =>
          page.evaluate((t: number) => {
            (window as unknown as Window & { render: (time: number) => void }).render(t);
            const canvas = document.querySelector('canvas') as HTMLCanvasElement;
            return Array.from(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data);
          }, time) as Promise<number[]>;
        const at = (data: number[], x: number, y: number) => data.slice((y * 270 + x) * 4, (y * 270 + x) * 4 + 3);
        const middle = await frame(2.2);
        assert.deepEqual(await frame(2.2), middle, `${transition} is deterministic`);
        const settled = await frame(2.6);
        assert.deepEqual(at(settled, 135, 240), [34, 34, 34], `${transition} ends on the new scene`);
        if (transition === 'cut') assert.deepEqual(middle, settled);
        else assert.notDeepEqual(middle, settled, `${transition} is visible halfway`);
        // Every frame is opaque: a gap at an edge would flash in the film.
        assert.ok(
          middle.every((value, index) => index % 4 !== 3 || value === 255),
          `${transition} leaves no gap`
        );

        if (transition === 'cut') {
          const count = (data: number[], match: (r: number, g: number, b: number) => boolean) => {
            const xs: number[] = [];
            for (let i = 0; i < data.length; i += 4) if (match(data[i], data[i + 1], data[i + 2])) xs.push((i / 4) % 270);
            return { size: xs.length, left: Math.min(...xs) };
          };
          const early = await frame(0);
          const late = await frame(1.5);
          const far = (data: number[]) => count(data, (r, g, b) => r > 240 && g < 20 && b < 20).left;
          const near = (data: number[]) => count(data, (r, g, b) => r < 20 && g < 20 && b > 240).left;
          assert.ok(near(early) - near(late) > 2 * (far(early) - far(late)), 'the near plane moves more than the far one');
          assert.ok(far(early) > far(late));
          const green = (data: number[]) => count(data, (r, g, b) => r < 20 && g > 240 && b < 20).size;
          assert.equal(green(early), 0);
          assert.ok(green(late) > 100, 'the line draws itself');
          assert.ok(count(late, (r, g, b) => r > 240 && g < 20 && b > 240).size > 100, 'the figure is drawn');
        }
      } finally {
        await browser.close();
      }
    }

    writeProjectFile(
      project,
      'src/scenes/third.js',
      "export function draw(s) { s.g.fillStyle = '#00aa88'; s.g.fillRect(0, 0, s.W, s.H); }\n"
    );
    const mixed = [
      { id: 'kit', beats: 1, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] },
      { id: 'after', beats: 1, transition: 'wipe' as const, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] },
      { id: 'third', beats: 1, transition: 'iris' as const, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] }
    ];
    writeTiming(project, { duration: 6, lines: [] }, { bpm: 30, unitS: 2 });
    const mixedPlan: MusicPlan = { look: 'look', transition: 'cut', mood: 'mood', images: [], scenes: mixed, sources: [] };
    writeMusicStage(project, mixedPlan, mixed, [], null, false, null);
    const { browser, page } = await openDemo(project, { w: 270, h: 480, gl: false });
    try {
      const frame = (time: number) =>
        page.evaluate((t: number) => {
          (window as unknown as Window & { render: (time: number) => void }).render(t);
          const canvas = document.querySelector('canvas') as HTMLCanvasElement;
          return Array.from(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data);
        }, time) as Promise<number[]>;
      const at = (data: number[], x: number, y: number) => data.slice((y * 270 + x) * 4, (y * 270 + x) * 4 + 3);
      const wipeMid = await frame(2.2);
      const wipeSettled = await frame(2.6);
      assert.notDeepEqual(wipeMid, wipeSettled, 'per-scene wipe transition is active');
      assert.deepEqual(at(wipeSettled, 135, 240), [34, 34, 34]);
      const irisMid = await frame(4.2);
      const irisSettled = await frame(4.6);
      assert.notDeepEqual(irisMid, irisSettled, 'per-scene iris transition is active');
      assert.deepEqual(at(irisMid, 5, 5), [0, 0, 0], 'iris transition fills corners with ink');
      assert.deepEqual(at(irisSettled, 135, 240), [0, 170, 136]);
    } finally {
      await browser.close();
    }
  } finally {
    closeServer();
  }
}
