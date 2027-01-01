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
import type { CharacterVersion } from '../characters/model.ts';
import type { ProjectImage } from '../images/model.ts';
import type { ChannelBrief } from '../niches/model.ts';
import type { MusicPlan, Transition } from './model.ts';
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
export const readCharacter = (projectDir: string) => readJson<CharacterVersion | null>(projectDir, 'character.json', null);

/** Freeze the selected version and its files inside the job workspace. */
export function snapshotCharacter(projectDir: string, version: CharacterVersion) {
  const existing = readCharacter(projectDir);
  if (existing?.id === version.id) return;
  const copy = (source: string, name: string) => {
    const destination = `assets/character/${name}${path.extname(source)}`;
    fs.mkdirSync(path.join(projectDir, 'assets', 'character'), { recursive: true });
    fs.copyFileSync(path.join(config.dataDir, source), path.join(projectDir, destination));
    return destination;
  };
  const expressions =
    version.render_type === 'sprite'
      ? Object.fromEntries(Object.entries(version.expressions).map(([expression, source]) => [expression, copy(source, expression)]))
      : version.expressions;
  const rig = version.rig
    ? {
        parts: Object.fromEntries(
          Object.entries(version.rig.parts).flatMap(([name, part]) =>
            part ? [[name, { ...part, image: copy(part.image, `rig-${name}`) }]] : []
          )
        )
      }
    : null;
  writeJson(projectDir, 'character.json', {
    ...version,
    expressions,
    rig,
    reference_image: version.reference_image ? copy(version.reference_image, 'reference') : null
  });
}

export function savePlan(projectDir: string, plan: FilmPlan) {
  writeJson(projectDir, 'plan.json', plan);
  writeJson(projectDir, 'narration.json', plan.narration);
}

/** Music plans have no narration file. */
export function saveMusicPlan(projectDir: string, plan: MusicPlan) {
  writeJson(projectDir, 'plan.json', plan);
}

/** Photos are credited next to the facts. */
export function saveImages(projectDir: string, images: ProjectImage[], plan: { sources: FilmPlan['sources'] }) {
  writeJson(projectDir, 'assets/images.json', images);
  const credits = images.flatMap((image) =>
    image.page ? [{ url: image.page, title: image.title || image.shows, claim: `Foto: ${image.shows}` }] : []
  );
  writeJson(projectDir, 'sources.json', [...plan.sources, ...credits]);
}

/** Write the files the studio owns. Refreshed on every run so old projects get runtime fixes. */
function copyRuntime(projectDir: string) {
  fs.mkdirSync(path.join(projectDir, 'runtime'), { recursive: true });
  fs.copyFileSync(path.join(RUNTIME, 'index.html'), path.join(projectDir, 'index.html'));
  for (const file of ['stage.js', 'schedule.js', 'kit.js', 'figures.js', 'motion.js', 'character.js', 'world.js', 'props.js'])
    fs.copyFileSync(path.join(RUNTIME, file), path.join(projectDir, 'runtime', file));
  const figureLook = path.join(RUNTIME, 'figure-look.js');
  if (fs.existsSync(figureLook)) fs.copyFileSync(figureLook, path.join(projectDir, 'runtime', 'figure-look.js'));
  fs.copyFileSync(path.join(MODULES, 'captions', 'runtime', 'captions.js'), path.join(projectDir, 'runtime', 'captions.js'));
}

/** Copy the channel logo into the project; returns its project-relative path. */
function copyChannelLogo(projectDir: string, channel: ChannelBrief | null): string | null {
  if (!channel?.logo) return null;
  const logo = `assets/channel-logo${path.extname(channel.logo)}`;
  fs.mkdirSync(path.join(projectDir, 'assets'), { recursive: true });
  fs.copyFileSync(channel.logo, path.join(projectDir, logo));
  return logo;
}

const creditsOf = (channel: ChannelBrief | null, logo: string | null, watermark: boolean) =>
  channel && { name: channel.name, handle: channel.handle, logo: logo && `./${logo}`, watermark };

export function writeStage(
  projectDir: string,
  plan: FilmPlan,
  scenes: PlannedScene[],
  images: ProjectImage[],
  channel: ChannelBrief | null,
  watermark: boolean,
  character: CharacterVersion | null = null
) {
  copyRuntime(projectDir);
  // The channel end card; its logo travels with the project so a render never reaches outside it.
  const logo = copyChannelLogo(projectDir, channel);
  writeJson(projectDir, 'film.json', {
    mode: 'narrated',
    medium: plan.medium ?? 'photo',
    transition: plan.transition,
    scenes: scenes.map(({ id, lines, onScreen, images: keys, transition, characterExpression, characterPose }) => ({
      id,
      lines,
      images: keys,
      onScreen,
      transition,
      characterExpression,
      characterPose: characterPose ?? 'standing'
    })),
    images: Object.fromEntries(images.map((image) => [image.key, `./${image.file}`])),
    character,
    credits: creditsOf(channel, logo, watermark)
  });
}

/** Film description for a music short: scenes carry beat counts instead of narration lines. */
export function writeMusicStage(
  projectDir: string,
  plan: MusicPlan,
  scenes: MusicPlan['scenes'],
  images: ProjectImage[],
  channel: ChannelBrief | null,
  watermark: boolean,
  character: CharacterVersion | null = null
) {
  copyRuntime(projectDir);
  const logo = copyChannelLogo(projectDir, channel);
  writeJson(projectDir, 'film.json', {
    mode: 'music',
    medium: plan.medium ?? 'photo',
    transition: plan.transition,
    scenes: scenes.map(({ id, beats, onScreen, images: keys, transition, characterExpression, characterPose }) => ({
      id,
      lines: [],
      beats,
      images: keys,
      onScreen,
      transition,
      characterExpression,
      characterPose: characterPose ?? 'standing'
    })),
    images: Object.fromEntries(images.map((image) => [image.key, `./${image.file}`])),
    character,
    credits: creditsOf(channel, logo, watermark)
  });
}

/** Start from an earlier project of the same video. Without a plan only its words and voice carry over. */
export function carryOver(from: string, to: string) {
  for (const name of fs.existsSync(path.join(from, 'plan.json')) ? CARRIED : ['narration.json', 'voice']) {
    if (fs.existsSync(path.join(from, name))) fs.cpSync(path.join(from, name), path.join(to, name), { recursive: true });
  }
}
