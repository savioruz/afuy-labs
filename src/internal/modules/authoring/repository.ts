// The project folder of one film:
//   plan.json, author-state.json     what to make and what is finished
//   narration.json, sources.json     derived from the plan
//   assets/ + assets/images.json     pictures fetched by the studio
//   src/art.js, src/scenes/<id>.js   written by the subagents
//   index.html, timing.js, captions.json, runtime/   owned by the studio
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../shared/config.ts';
import { parseJson } from '../../shared/json.ts';
import type { ProjectImage } from '../images/model.ts';
import type { ChannelBrief } from '../niches/model.ts';
import type { AuthorState, FilmPlan, PlannedScene } from './model.ts';

const MODULES = path.join(config.root, 'src', 'internal', 'modules');
const RUNTIME = path.join(MODULES, 'authoring', 'runtime');
const EMPTY_STATE: AuthorState = { pending: null, art: false, scenes: [] };
/** What a revision or a retry takes over from an earlier job of the same video. */
const CARRIED = ['plan.json', 'author-state.json', 'narration.json', 'sources.json', 'assets', 'src', 'voice'];

export const PROBE = path.join(RUNTIME, 'probe.mjs');
export const ART_FILE = 'src/art.js';
export const sceneFile = (id: string) => `src/scenes/${id}.js`;

function readJson<T>(projectDir: string, name: string, fallback: T): T {
  const file = path.join(projectDir, name);
  return fs.existsSync(file) ? parseJson(fs.readFileSync(file, 'utf8'), fallback) : fallback;
}

function writeJson(projectDir: string, name: string, value: unknown) {
  writeProjectFile(projectDir, name, `${JSON.stringify(value, null, 2)}\n`);
}

export function writeProjectFile(projectDir: string, name: string, content: string) {
  const file = path.join(projectDir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

export function readProjectFile(projectDir: string, name: string): string | null {
  const file = path.join(projectDir, name);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

export const readPlan = (projectDir: string) => readJson<FilmPlan | null>(projectDir, 'plan.json', null);
export const readState = (projectDir: string) => readJson<AuthorState>(projectDir, 'author-state.json', EMPTY_STATE);
export const saveState = (projectDir: string, state: AuthorState) => writeJson(projectDir, 'author-state.json', state);
export const readImages = (projectDir: string) => readJson<ProjectImage[]>(projectDir, 'assets/images.json', []);

export function savePlan(projectDir: string, plan: FilmPlan) {
  writeJson(projectDir, 'plan.json', plan);
  writeJson(projectDir, 'narration.json', plan.narration);
}

/** Photos are credited next to the facts. */
export function saveImages(projectDir: string, images: ProjectImage[], plan: FilmPlan) {
  writeJson(projectDir, 'assets/images.json', images);
  const credits = images.flatMap((image) => (image.page ? [{ url: image.page, title: image.title || image.shows, claim: `Foto: ${image.shows}` }] : []));
  writeJson(projectDir, 'sources.json', [...plan.sources, ...credits]);
}

/** Write the files the studio owns. Refreshed on every run so old projects get runtime fixes. */
export function writeStage(projectDir: string, plan: FilmPlan, scenes: PlannedScene[], images: ProjectImage[], channel: ChannelBrief | null, watermark: boolean) {
  fs.mkdirSync(path.join(projectDir, 'runtime'), { recursive: true });
  // The channel end card; its logo travels with the project so a render never reaches outside it.
  let logo: string | null = null;
  if (channel?.logo) {
    logo = `assets/channel-logo${path.extname(channel.logo)}`;
    fs.mkdirSync(path.join(projectDir, 'assets'), { recursive: true });
    fs.copyFileSync(channel.logo, path.join(projectDir, logo));
  }
  fs.copyFileSync(path.join(RUNTIME, 'index.html'), path.join(projectDir, 'index.html'));
  for (const file of ['stage.js', 'schedule.js', 'kit.js']) fs.copyFileSync(path.join(RUNTIME, file), path.join(projectDir, 'runtime', file));
  fs.copyFileSync(path.join(MODULES, 'captions', 'runtime', 'captions.js'), path.join(projectDir, 'runtime', 'captions.js'));
  writeJson(projectDir, 'film.json', {
    transition: plan.transition,
    scenes: scenes.map(({ id, lines, images: keys }) => ({ id, lines, images: keys })),
    images: Object.fromEntries(images.map((image) => [image.key, `./${image.file}`])),
    credits: channel && { name: channel.name, handle: channel.handle, logo: logo && `./${logo}`, watermark }
  });
}

/** Start from an earlier project of the same video. Without a plan only its words and voice carry over. */
export function carryOver(from: string, to: string) {
  for (const name of fs.existsSync(path.join(from, 'plan.json')) ? CARRIED : ['narration.json', 'voice']) {
    if (fs.existsSync(path.join(from, name))) fs.cpSync(path.join(from, name), path.join(to, name), { recursive: true });
  }
}
