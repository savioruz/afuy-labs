import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { MusicPlan } from '../src/internal/modules/authoring/model.ts';
import { writeMusicStage, writeProjectFile } from '../src/internal/modules/authoring/repository.ts';
import { writeCaptions } from '../src/internal/modules/captions/service.ts';
import { writeTiming } from '../src/internal/modules/timeline/service.ts';
import { closeServer, openDemo } from '../vendor/lemo-opuscar/core/render/page.mjs';

if (process.env.WORLD_RENDER_CHILD === '1') await exerciseRenderer();
else {
  test('3D world scenes render deterministically and 2D films never load Three.js', { timeout: 120_000 }, () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'world-render-'));
    try {
      const result = spawnSync(process.execPath, ['run', new URL(import.meta.url).pathname], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 120_000,
        env: { ...process.env, STUDIO_DATA: data, WORLD_RENDER_CHILD: '1' }
      });
      assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    } finally {
      fs.rmSync(data, { recursive: true, force: true });
    }
  });
}

async function exerciseRenderer() {
  const root = process.env.STUDIO_DATA!;
  const worldProject = path.join(root, 'world-project');
  const flatProject = path.join(root, 'flat-project');
  fs.mkdirSync(worldProject, { recursive: true });
  fs.mkdirSync(flatProject, { recursive: true });

  const artCode = "export function background(s) { s.g.fillStyle = '#1b1d26'; s.g.fillRect(0, 0, s.W, s.H); }\n";
  const twoDCode = "export function draw(s) { s.g.fillStyle = '#335577'; s.g.fillRect(80, 200, 920, 1200); }\n";
  const worldCode = `export function set(w) {
  w.light('sunset');
  w.ground({ color: '#4c5244' });
  w.box(2.2, 0, -4, 1.4, 1.8, 1.4, '#d97706');
  w.prop('shophouse', -3.2, 0, -6);
  const actor = w.actor('pedestrian', { x: 0, z: -2.2, shirt: '#ff00ff' });
  return { actor };
}

export function draw(s) {
  s.world({ from: [s.u * 2 - 1, 1.7, 3.6], at: [0, 1.0, -2.2] }, (set) => {
    set.actor.x = s.u * 0.8 - 0.4;
    set.actor.pose({ action: 'walk', t: s.t });
  });
}
`;

  writeProjectFile(worldProject, 'src/art.js', artCode);
  writeProjectFile(worldProject, 'src/scenes/intro.js', twoDCode);
  writeProjectFile(worldProject, 'src/scenes/street.js', worldCode);
  const scenes = [
    { id: 'intro', beats: 1, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] },
    { id: 'street', beats: 1, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] }
  ];
  writeTiming(worldProject, { duration: 4, lines: [] }, { bpm: 30, unitS: 2 });
  writeCaptions(worldProject, []);
  const plan: MusicPlan = { look: 'look', transition: 'cut', mood: 'mood', medium: 'world', images: [], scenes, sources: [] };
  writeMusicStage(worldProject, plan, scenes, [], null, false, null);

  writeProjectFile(flatProject, 'src/art.js', artCode);
  writeProjectFile(flatProject, 'src/scenes/intro.js', twoDCode);
  const flatScenes = [{ id: 'intro', beats: 1, beat: 'b', picture: 'p', motion: 'm', onScreen: [], images: [] }];
  writeTiming(flatProject, { duration: 2, lines: [] }, { bpm: 30, unitS: 2 });
  writeCaptions(flatProject, []);
  const flatPlan: MusicPlan = {
    look: 'look',
    transition: 'cut',
    mood: 'mood',
    medium: 'cartoon',
    images: [],
    scenes: flatScenes,
    sources: []
  };
  writeMusicStage(flatProject, flatPlan, flatScenes, [], null, false, null);

  const capture = async (page: Awaited<ReturnType<typeof openDemo>>['page'], time: number) =>
    page.evaluate((t: number) => {
      (window as unknown as Window & { render: (time: number) => void }).render(t);
      const canvas = document.querySelector('canvas') as HTMLCanvasElement;
      return Array.from(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data);
    }, time) as Promise<number[]>;

  try {
    let frame35First: number[];
    const first = await openDemo(worldProject, { w: 270, h: 480, gl: true });
    try {
      frame35First = await capture(first.page, 3.5);
      const frame25 = await capture(first.page, 2.5);
      const frame35Revisit = await capture(first.page, 3.5);

      assert.deepEqual(frame35Revisit, frame35First, 'world scene is deterministic when frames are requested out of order');
      assert.notDeepEqual(frame25, frame35First, 'world scene changes over time');

      const unique = new Set<number>();
      let magentaPixels = 0;
      for (let i = 0; i < frame35First.length; i += 4) {
        const [r, g, b] = [frame35First[i], frame35First[i + 1], frame35First[i + 2]];
        unique.add((r << 16) | (g << 8) | b);
        if (r > 150 && g < 100 && b > 150) magentaPixels += 1;
      }
      assert.ok(unique.size > 20, 'world scene is not blank');
      assert.ok(magentaPixels > 20, 'world scene shows the actor shirt colour');
    } finally {
      await first.browser.close();
    }

    const second = await openDemo(worldProject, { w: 270, h: 480, gl: true });
    try {
      const frame35Second = await capture(second.page, 3.5);
      assert.deepEqual(frame35Second, frame35First, 'world scene is deterministic in a second browser');
    } finally {
      await second.browser.close();
    }

    // The camera moves closer, then holds still: whatever changes after that is the person acting.
    writeProjectFile(
      worldProject,
      'src/scenes/street.js',
      `export function set(w) {
  w.light('day');
  return { actor: w.actor('dancer', { shirt: '#ff00ff' }) };
}
export function draw(s) {
  s.world({ from: [0, 1.2, s.t < 1 ? 12 : 3], at: [0, 1, 0] }, (set) => set.actor.pose({ action: 'walk', t: s.t }));
}
`
    );
    const acting = await openDemo(worldProject, { w: 1080, h: 1920, gl: true });
    try {
      await capture(acting.page, 2.5);
      assert.notDeepEqual(
        await capture(acting.page, 3.2),
        await capture(acting.page, 3.6),
        'people keep acting after the camera distance changes'
      );
    } finally {
      await acting.browser.close();
    }

    const flat = await openDemo(flatProject, { w: 270, h: 480, gl: false });
    try {
      const resources = (await flat.page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name))) as string[];
      assert.ok(!resources.some((url) => url.includes('three.module.js')), 'film without set() must not request three.module.js');
    } finally {
      await flat.browser.close();
    }
  } finally {
    closeServer();
  }
}
