import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CharacterVersion } from '../src/internal/modules/characters/model.ts';
import { readCharacter, snapshotCharacter, writeMusicStage, writeProjectFile } from '../src/internal/modules/authoring/repository.ts';
import { writeTiming } from '../src/internal/modules/timeline/service.ts';
import { writeCaptions } from '../src/internal/modules/captions/service.ts';
import { openDemo, closeServer } from '../vendor/lemo-opuscar/core/render/page.mjs';

const child = process.env.CHARACTER_RENDER_CHILD === '1';

if (!child) {
  test('renders pinned code and transparent sprite characters in the real film stage', () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'character-render-'));
    try {
      const result = spawnSync(process.execPath, ['run', new URL(import.meta.url).pathname], {
        cwd: process.cwd(), encoding: 'utf8', timeout: 120_000,
        env: { ...process.env, STUDIO_DATA: data, CHARACTER_RENDER_CHILD: '1' }
      });
      assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    } finally {
      fs.rmSync(data, { recursive: true, force: true });
    }
  });
} else {
  await exerciseRenderer();
}

async function exerciseRenderer() {
  const data = process.env.STUDIO_DATA!;
  const base: CharacterVersion = {
    id: 1, character_id: 1, version_no: 1, name: 'Bang Jo', description: '', visual_rules: '',
    expressions: { idle: 'relaxed', shocked: 'surprised' }, reference_image: null, palette: [],
    component_key: 'bang-jo', render_type: 'code', rig: null, created_at: ''
  };
  const scenes = ['idle', 'shocked', 'none'].map((expression, index) => ({
    id: `scene-${index}`, beats: 1, beat: 'beat', picture: 'picture', motion: 'motion', onScreen: [], images: [],
    characterExpression: expression as 'idle' | 'shocked' | 'none'
  }));
  const plan = { look: 'look', transition: 'cut' as const, mood: 'mood', images: [], scenes, sources: [] };
  const project = path.join(data, 'project');
  fs.mkdirSync(project, { recursive: true });
  writeProjectFile(project, 'src/art.js', "export function background(s) { s.g.fillStyle = '#ffffff'; s.g.fillRect(0, 0, s.W, s.H); }\n");
  for (const scene of scenes) writeProjectFile(project, `src/scenes/${scene.id}.js`, 'export function draw() {}\n');
  writeTiming(project, { duration: 6, lines: [] }, { bpm: 30, unitS: 2 });
  writeCaptions(project, []);
  snapshotCharacter(project, base);
  const rig = readCharacter(project)!;
  writeMusicStage(project, plan, scenes, [], null, false, rig);
  let browser;
  try {
    const opened = await openDemo(project, { w: 270, h: 480, gl: false });
    browser = opened.browser;
    const page = opened.page;
    const frame = async (time: number) => page.evaluate((t: number) => {
      (window as unknown as Window & { render: (time: number) => void }).render(t);
      return Array.from((document.querySelector('canvas') as HTMLCanvasElement).getContext('2d')!.getImageData(177, 298, 75, 105).data);
    }, time) as Promise<number[]>;
    const idle = await frame(0.5);
    const shocked = await frame(2.5);
    const absent = await frame(4.5);
    assert.notDeepEqual(idle, absent, 'Bang Jo is visible');
    assert.notDeepEqual(idle, shocked, 'the fixed rig changes expression');
    assert.ok(absent.every((value, index) => index % 4 === 3 || value === 255), 'none hides the rig');

    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 40; canvas.height = 40;
      const g = canvas.getContext('2d')!; g.fillStyle = '#ff0000'; g.fillRect(10, 10, 20, 20);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    const rigSource = path.join(data, 'rig-part.png');
    fs.writeFileSync(rigSource, Buffer.from(png, 'base64'));
    const part = { image: 'rig-part.png', x: 0.35, y: 0.15, width: 0.3, height: 0.2, pivotX: 0.5, pivotY: 0 };
    const articulated: CharacterVersion = {
      ...base, id: 3, render_type: 'rig', component_key: null,
      rig: { parts: { torso: part, upperLegLeft: { ...part, x: 0.35, y: 0.45, height: 0.4 } } }
    };
    snapshotCharacter(project, articulated);
    const frozenRig = readCharacter(project)!;
    assert.equal(frozenRig.rig!.parts.torso!.image, 'assets/character/rig-torso.png');
    assert.equal(frozenRig.rig!.parts.upperLegLeft!.image, 'assets/character/rig-upperLegLeft.png');
    fs.unlinkSync(rigSource);
    articulated.rig!.parts.upperLegLeft!.x = 0;
    assert.equal(frozenRig.rig!.parts.upperLegLeft!.x, 0.35);
    assert.ok(fs.existsSync(path.join(project, frozenRig.rig!.parts.torso!.image)));
    assert.ok(fs.existsSync(path.join(project, frozenRig.rig!.parts.upperLegLeft!.image)));
    await browser.close(); browser = null;
    const poseScenes = scenes.map((scene, index) => ({ ...scene, characterExpression: 'idle' as const, characterPose: (index === 1 ? 'sitting' : 'standing') as 'standing' | 'sitting' }));
    writeMusicStage(project, { ...plan, scenes: poseScenes }, poseScenes, [], null, false, frozenRig);
    const rigOpened = await openDemo(project, { w: 270, h: 480, gl: false });
    browser = rigOpened.browser;
    const poseFrame = async (time: number) => rigOpened.page.evaluate((t: number) => {
      (window as unknown as Window & { render: (time: number) => void }).render(t);
      return Array.from((document.querySelector('canvas') as HTMLCanvasElement).getContext('2d')!.getImageData(177, 298, 75, 105).data);
    }, time) as Promise<number[]>;
    const standing = await poseFrame(0.5);
    const sitting = await poseFrame(2.5);
    assert.notDeepEqual(standing, absent, 'the copied rig assets render after their source is deleted');
    assert.notDeepEqual(standing, sitting, 'sitting changes the articulated character pose');
    await browser.close(); browser = null;
    const source = path.join(data, 'sprite.png');
    fs.writeFileSync(source, Buffer.from(png, 'base64'));
    const sprite: CharacterVersion = { ...base, id: 2, version_no: 2, render_type: 'sprite', component_key: null, expressions: { idle: 'sprite.png', shocked: 'sprite.png' } };
    snapshotCharacter(project, sprite);
    const frozen = readCharacter(project)!;
    fs.unlinkSync(source);
    sprite.expressions.idle = 'changed.png';
    assert.equal(frozen.expressions.idle, 'assets/character/idle.png');
    assert.ok(fs.existsSync(path.join(project, frozen.expressions.idle!)), 'workspace keeps its own sprite after source deletion');
    writeMusicStage(project, plan, scenes, [], null, false, frozen);
    const reopened = await openDemo(project, { w: 270, h: 480, gl: false });
    browser = reopened.browser;
    const pixels = await reopened.page.evaluate(() => {
      (window as unknown as Window & { render: (time: number) => void }).render(0.5);
      const g = (document.querySelector('canvas') as HTMLCanvasElement).getContext('2d')!;
      return { center: Array.from(g.getImageData(214, 350, 1, 1).data), corner: Array.from(g.getImageData(180, 305, 1, 1).data) };
    });
    assert.deepEqual(pixels.center, [255, 0, 0, 255], 'the copied sprite is rendered');
    assert.deepEqual(pixels.corner, [255, 255, 255, 255], 'transparent sprite pixels preserve the scene');
  } finally {
    if (browser) await browser.close();
    closeServer();
  }
}
