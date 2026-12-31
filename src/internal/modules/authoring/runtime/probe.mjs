// Checks a film in the real renderer: node probe.mjs <project> --size WxH [--scene <id> | --art] [--shots <dir> --at <s,s,…>]
// Runs with the lemo-opuscar bundle as working directory. The last line is "PROBE <json>",
// a map from scene id (or "art") to its problems.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectArt, inspectScene } from './inspect.js';

const STEP_S = 0.2;
const [project, ...args] = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const [w, h] = flag('--size').split('x').map(Number);
const scene = flag('--scene');
const shotsDir = flag('--shots');
const shotTimes = (flag('--at') ?? '').split(',').filter(Boolean).map(Number);
const artOnly = args.includes('--art');

function hasSetExport(projectDir, sceneId, isArtOnly) {
  if (isArtOnly) return false;
  const ids = sceneId ? [sceneId] : JSON.parse(fs.readFileSync(path.join(projectDir, 'film.json'), 'utf8')).scenes.map((item) => item.id);
  return ids.some((id) => {
    const file = path.join(projectDir, 'src', 'scenes', `${id}.js`);
    return (
      fs.existsSync(file) &&
      /\bexport\s+(?:(?:async\s+)?function\s+set\b|(?:const|let|var)\s+set\b|\{[^}]*\bset\b)/.test(fs.readFileSync(file, 'utf8'))
    );
  });
}

const { openDemo, closeServer } = await import(pathToFileURL(path.resolve('core/render/page.mjs')).href);
const target = artOnly ? '&scene=' : scene ? `&scene=${encodeURIComponent(scene)}` : '';
const gl = hasSetExport(project, scene, artOnly);
const { browser, page } = await openDemo(project, { w, h, q: `probe=1${target}`, gl });
const stage = await page.evaluate(() => {
  const { broken, H, medium, palette, fonts, hasBackground, scenes } = window.PROBE;
  return { broken, H, medium, palette, fonts, hasBackground, scenes };
});
const scan = (index) => page.evaluate(([at, step]) => window.PROBE.scan(at, step), [index, STEP_S]);

const report = {};
if (artOnly || stage.broken.art) {
  report.art = inspectArt(stage, artOnly && !stage.broken.art ? await scan(0) : []);
} else {
  for (const [index, item] of stage.scenes.entries()) {
    if (stage.broken[item.id]) report[item.id] = [{ fatal: true, text: stage.broken[item.id] }];
    else if (item.loaded) {
      report[item.id] = inspectScene(item, item.hasDraw ? await scan(index) : [], {
        H: stage.H,
        opening: index === 0,
        medium: stage.medium
      });
      if (shotsDir && scene === item.id && item.hasDraw) {
        fs.mkdirSync(shotsDir, { recursive: true });
        for (const [shotIndex, at] of shotTimes.entries()) {
          await page.evaluate((t) => window.render(t), at);
          await page.screenshot({ path: path.join(shotsDir, `${scene}-${shotIndex + 1}.jpg`), type: 'jpeg', quality: 80 });
        }
      }
    }
  }
}
await browser.close();
closeServer();
console.log(`PROBE ${JSON.stringify(report)}`);
