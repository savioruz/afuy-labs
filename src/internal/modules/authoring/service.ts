// The film harness. One planner decides everything that has to be consistent; then
// subagents carry the plan out at the same time, each owning exactly one file:
//
//   planner ─▶ plan ─┬─▶ pictures (studio)  ─┐
//                    └─▶ art agent: art.js  ─┴─▶ scene agents: scenes/<id>.js ─▶ check ─▶ repair
//
// Every finished file is recorded, so a retry continues with what is missing.
import fs from 'node:fs';
import path from 'node:path';
import { AppError, messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { mapPool } from '../../shared/pool.ts';
import { writeCaptions } from '../captions/service.ts';
import type { ImageRequest, ProjectImage } from '../images/model.ts';
import { acquireImages } from '../images/service.ts';
import type { LlmClient } from '../llm/model.ts';
import { clientFor } from '../llm/service.ts';
import { imageSize } from '../render/service.ts';
import type { Timeline } from '../timeline/model.ts';
import { estimateTimeline, readNarration, tailSeconds, writeTiming } from '../timeline/service.ts';
import { runAgent } from './agent.ts';
import { reviewSceneStills } from './director.ts';
import type { AuthorInput, AuthorState, FilmPlan, Medium, PlannedScene, Problem, Redraw } from './model.ts';
import {
  artSystem,
  artTask,
  ILLUSTRATION_PROMPT_SUFFIX,
  NO_PEOPLE_PROMPT_SUFFIX,
  plannerSystem,
  plannerTask,
  sceneSystem,
  sceneTask
} from './prompt.ts';
import {
  ART_FILE,
  carryOver,
  readImages,
  readPlan,
  readProjectFile,
  readState,
  saveImages,
  savePlan,
  saveState,
  sceneFile,
  writeStage
} from './repository.ts';
import { scheduleScenes } from './runtime/schedule.js';
import { fileTools, researchTools, submitPlanTool } from './tools.ts';
import { probe } from './validator.ts';

const PLANNER_TURNS = 14;
const ART_TURNS = 8;
const SCENE_TURNS = 9;

/** Prepare a job's folder: take over the previous project and note what the reviewer wants. */
export function startProject(projectDir: string, from: string | null, note: string | null) {
  if (from) carryOver(from, projectDir);
  const state = readState(projectDir);
  saveState(projectDir, { ...state, pending: note ?? state.pending });
}

/** Plan and draw the film in `projectDir`. Returns when every scene renders without a fatal problem. */
export async function authorFilm(input: AuthorInput): Promise<{ scenes: number; images: number }> {
  const { projectDir, log } = input;
  const client = meteredClient(input);
  const state = readState(projectDir);
  const note = state.pending;

  let plan = readPlan(projectDir);
  if (!plan || note) {
    plan = await makePlan(input, client, plan, state);
    log(
      t('logs.authoring.plan', {
        scenes: plan.scenes.length,
        lines: plan.narration.length,
        images: plan.images.length,
        sources: plan.sources.length
      })
    );
  } else {
    log(t('logs.authoring.resumePlan', { done: state.scenes.length, total: plan.scenes.length }));
  }

  const timeline = estimateTimeline(plan.narration, input.durationS, tailSeconds(input.channel !== null));
  writeTiming(projectDir, timeline);
  writeCaptions(projectDir, input.captions ? timeline.lines : []);

  const [images] = await Promise.all([
    fetchImages(input, plan),
    state.art
      ? null
      : drawArt(input, client, plan, state, () =>
          writeStage(
            projectDir,
            plan,
            plan.scenes.map((scene) => ({ ...scene, images: [] })),
            [],
            input.channel,
            input.watermark,
            input.character ?? null
          )
        )
  ]);
  const scenes = castImages(plan, images);
  writeStage(projectDir, plan, scenes, images, input.channel, input.watermark, input.character ?? null);

  const studio: Studio = { input, client, plan: { ...plan, scenes }, timeline, images, state, note };
  const open = scenes.filter((scene) => !state.scenes.includes(scene.id));
  if (open.length) {
    log(
      t('logs.authoring.subagents', {
        open: open.length,
        parallel: Math.min(input.subagents, open.length),
        list: open.map((scene) => scene.id).join(', ')
      })
    );
    await drawScenes(studio, open, {});
  }
  await checkFilm(studio);
  return { scenes: scenes.length, images: images.length };
}

interface Studio {
  input: AuthorInput;
  client: LlmClient;
  /** The plan with only the pictures that were really found. */
  plan: FilmPlan;
  timeline: Timeline;
  images: ProjectImage[];
  state: AuthorState;
  note: string | null;
}

export function meteredClient({ agent, log, onUsage, shouldAbort }: AuthorInput): LlmClient {
  const client = clientFor(agent, { notice: (line) => log(`agent ${agent.model} · ${line}`), shouldAbort });
  return {
    async send(...request) {
      const reply = await client.send(...request);
      onUsage(reply.usage);
      return reply;
    }
  };
}

async function makePlan(input: AuthorInput, client: LlmClient, previous: FilmPlan | null, state: AuthorState): Promise<FilmPlan> {
  const { projectDir, durationS, language, web, log, shouldAbort } = input;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  log(previous ? t('logs.authoring.planningRevision') : t('logs.authoring.planningNew'));
  const research = { found: 0, opened: 0 };
  let accepted: { plan: FilmPlan; redraw: Redraw } | null = null;
  await runAgent({
    name: 'planner',
    client,
    system: plannerSystem(input),
    task: plannerTask(input, { plan: previous, narration: readNarration(projectDir), note: state.pending }),
    tools: [
      ...(illustrationOnly ? [] : researchTools({ ...web, language, research, log })),
      submitPlanTool(
        durationS,
        illustrationOnly || previous ? null : research,
        {
          userKeys: illustrationOnly ? [] : input.photos.map((_, index) => `user${index + 1}`),
          allowWeb: illustrationOnly ? false : input.photoSource === 'web',
          illustrationOnly,
          characterExpressions: input.character
            ? input.character.render_type === 'rig' && !Object.keys(input.character.expressions).length
              ? ['idle']
              : Object.keys(input.character.expressions)
            : undefined
        },
        (plan, redraw) => (accepted = { plan, redraw })
      )
    ],
    maxTurns: PLANNER_TURNS,
    log,
    shouldAbort
  });
  // TypeScript does not see assignments made in callbacks.
  const result = accepted as { plan: FilmPlan; redraw: Redraw } | null;
  if (!result) throw new AppError('errors.authoring.noPlan');

  const { plan, redraw } = result;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keptImages = new Set(plan.images.filter((image) => previous?.images.some((old) => same(old, image))).map((image) => image.key));
  const spoken = (from: FilmPlan | null, scene: PlannedScene) =>
    scene.lines.map((id) => from?.narration.find((line) => line.id === id)?.text);
  const unchanged = (scene: PlannedScene) =>
    !redraw.scenes.includes(scene.id) &&
    scene.images.every((key) => keptImages.has(key)) &&
    previous !== null &&
    previous.scenes.some((old) => same(old, scene)) &&
    same(spoken(previous, scene), spoken(plan, scene));

  state.art = state.art && !redraw.art && previous?.look === plan.look;
  state.scenes = state.art
    ? plan.scenes.filter((scene) => state.scenes.includes(scene.id) && unchanged(scene)).map((scene) => scene.id)
    : [];
  state.pending = null;
  savePlan(projectDir, plan);
  saveImages(
    projectDir,
    readImages(projectDir).filter((image) => keptImages.has(image.key)),
    plan
  );
  saveState(projectDir, state);
  return plan;
}

export async function fetchImages(
  { projectDir, language, images: routes, photos, log, channel }: AuthorInput,
  plan: { medium?: Medium; images: ImageRequest[]; sources: FilmPlan['sources'] }
): Promise<ProjectImage[]> {
  const illustrationOnly = Boolean(channel?.illustrationOnly);
  const medium = plan.medium ?? 'photo';
  const drawn = medium === 'cartoon' || medium === 'world';
  const ready = readImages(projectDir);
  const missing = plan.images.filter((request) => !ready.some((image) => image.key === request.key));
  if (!missing.length) return ready;
  const user = illustrationOnly ? [] : missing.filter((request) => request.source === 'user');
  const web = missing
    .filter((request) => request.source !== 'user')
    .map((request) => {
      let prompt = request.prompt;
      if (illustrationOnly && !prompt.includes(ILLUSTRATION_PROMPT_SUFFIX)) prompt = `${prompt} ${ILLUSTRATION_PROMPT_SUFFIX}`;
      if (drawn && !prompt.includes(NO_PEOPLE_PROMPT_SUFFIX)) prompt = `${prompt} ${NO_PEOPLE_PROMPT_SUFFIX}`;
      return prompt === request.prompt ? request : { ...request, prompt };
    });
  const copied = user.flatMap((request) => {
    const index = Number(request.key.slice(4)) - 1;
    const source = photos[index];
    const image = source && copyUserPhoto(projectDir, request, source, index, log);
    return image ? [image] : [];
  });
  const acquired = web.length
    ? await acquireImages(web, { projectDir, language, routes, log, allowSearch: !illustrationOnly && !drawn })
    : [];
  const images = [...ready, ...copied, ...acquired];
  saveImages(projectDir, images, plan);
  return images;
}

/** A photo the user gave, copied into the project so the render never reaches outside it. */
function copyUserPhoto(
  projectDir: string,
  request: ImageRequest,
  source: { file: string; caption: string },
  index: number,
  log: (line: string) => void
): ProjectImage | null {
  const ext = path.extname(source.file).toLowerCase() || '.jpg';
  const file = path.posix.join('assets', `user${index + 1}${ext}`);
  const target = path.join(projectDir, file);
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source.file, target);
    const size = imageSize(target);
    if (!size) {
      fs.rmSync(target, { force: true });
      return null;
    }
    log(t('logs.images.user', { key: request.key, file, width: size.width, height: size.height }));
    return {
      key: request.key,
      file,
      ...size,
      shows: request.shows || source.caption || 'User photo',
      origin: 'user',
      page: null,
      title: source.caption || ''
    };
  } catch {
    return null;
  }
}

/** Leave out pictures that were not found; a photo film still opens on one when there is any. */
export function castImages<S extends { images: string[] }>(
  plan: { medium?: Medium; images: ImageRequest[]; scenes: S[] },
  images: ProjectImage[]
): S[] {
  const found = new Set(images.map((image) => image.key));
  const medium = plan.medium ?? 'photo';
  return plan.scenes.map((scene, index) => {
    const keys = scene.images.filter((key) => found.has(key));
    const opener = plan.images.find((image) => found.has(image.key));
    return { ...scene, images: medium === 'photo' && index === 0 && !keys.length && opener ? [opener.key] : keys };
  });
}

export async function drawArt(
  input: AuthorInput,
  client: LlmClient,
  plan: { look: string; scenes: { id: string; picture: string }[]; medium?: Medium },
  state: AuthorState,
  prepare: () => void
) {
  const { projectDir, size, log, shouldAbort } = input;
  prepare();
  let problems: Problem[] | null = null;
  const finished = await runAgent({
    name: 'art',
    client,
    system: artSystem(input, plan),
    task: artTask(plan, readProjectFile(projectDir, ART_FILE)),
    tools: fileTools({
      projectDir,
      file: ART_FILE,
      check: async () => Object.values(await probe(projectDir, size, 'art', shouldAbort)).flat(),
      onProblems: (found) => (problems = found)
    }),
    maxTurns: ART_TURNS,
    log,
    shouldAbort
  });
  assertUsable(t('errors.authoring.artLabel'), finished, problems);
  state.art = true;
  saveState(projectDir, state);
}

/** Draw scenes in parallel. One that fails does not stop the others; the failures are reported together. */
async function drawScenes(studio: Studio, scenes: PlannedScene[], known: Record<string, Problem[]>) {
  const { input, state } = studio;
  const art = readProjectFile(input.projectDir, ART_FILE) ?? '';
  const system = sceneSystem(input, studio.plan, art);
  const windows = scheduleScenes(studio.plan.scenes, studio.timeline.lines, studio.timeline.duration);
  const failures = await mapPool(scenes, input.subagents, async (scene): Promise<string | null> => {
    const started = Date.now();
    try {
      const window = windows.find((item) => item.id === scene.id);
      if (!window) throw new AppError('errors.authoring.sceneNoWindow');
      const earlier = studio.plan.scenes.indexOf(scene);
      const previousId = earlier > 0 ? studio.plan.scenes[earlier - 1].id : null;
      const previous = previousId ? { id: previousId, window: windows.find((item) => item.id === previousId)! } : null;
      await drawScene(studio, system, scene, window, known[scene.id] ?? [], previous);
      state.scenes = [...new Set([...state.scenes, scene.id])];
      saveState(input.projectDir, state);
      input.log(t('logs.authoring.sceneDone', { id: scene.id, seconds: ((Date.now() - started) / 1000).toFixed(0) }));
      return null;
    } catch (error) {
      input.log(t('logs.authoring.sceneFailed', { id: scene.id, reason: messageOf(error) }));
      return messageOf(error);
    }
  });
  const failed = failures.filter((failure) => failure !== null);
  if (failed.length)
    throw new AppError('errors.authoring.scenesFailed', { failed: failed.length, total: scenes.length, reason: failed[0] });
}

async function drawScene(
  { input, client, plan, timeline, images, note }: Studio,
  system: string,
  scene: PlannedScene,
  window: { start: number; end: number },
  known: Problem[],
  previous: { id: string; window: { start: number; end: number } } | null
) {
  const { projectDir, size, log, shouldAbort } = input;
  const file = sceneFile(scene.id);
  let problems: Problem[] | null = null;
  let reviewed = false;
  // A second, fresh agent often solves what the first one got stuck on.
  for (const attempt of [1, 2]) {
    const finished = await runAgent({
      name: attempt === 1 ? scene.id : `${scene.id} #2`,
      client,
      system,
      task: sceneTask({
        plan,
        scene,
        window,
        lines: timeline.lines.filter((line) => scene.lines.includes(line.id)),
        images: scene.images.flatMap((key) => images.find((image) => image.key === key) ?? []),
        current: readProjectFile(projectDir, file),
        note,
        problems: problems ?? known,
        illustrationOnly: Boolean(input.channel?.illustrationOnly)
      }),
      tools: fileTools({
        projectDir,
        file,
        check: async () => Object.values(await probe(projectDir, size, { scene: scene.id }, shouldAbort)).flat(),
        onProblems: (found) => (problems = found)
      }),
      maxTurns: SCENE_TURNS,
      log,
      shouldAbort
    });
    if (!(finished || usable(problems))) continue;
    if (attempt === 1 && !reviewed) {
      reviewed = true;
      const spoken = timeline.lines
        .filter((line) => scene.lines.includes(line.id))
        .map((line) => line.text)
        .join(' ');
      const findings = await reviewSceneStills({
        projectDir,
        size,
        client,
        log,
        shouldAbort,
        plan,
        medium: plan.medium ?? 'photo',
        scene,
        narration: spoken,
        window,
        previous
      });
      if (findings.length) {
        problems = [...(problems ?? []), ...findings.map((text) => ({ fatal: false, text }))];
        continue;
      }
    }
    return;
  }
  assertUsable(t('errors.authoring.sceneLabel', { id: scene.id }), false, problems);
}

/** Draw the whole film once; scenes that only break together with the others get one repair. */
async function checkFilm(studio: Studio) {
  const { input, plan, state } = studio;
  const inspect = async () => {
    const report = await probe(input.projectDir, input.size, 'film', input.shouldAbort);
    return Object.entries(report).filter(([, problems]) => problems.some((problem) => problem.fatal));
  };
  let broken = await inspect();
  if (broken.length) {
    const ids = broken.map(([id]) => id);
    const scenes = plan.scenes.filter((scene) => ids.includes(scene.id));
    state.scenes = state.scenes.filter((id) => !ids.includes(id));
    saveState(input.projectDir, state);
    input.log(t('logs.authoring.repair', { list: ids.join(', ') }));
    await drawScenes(studio, scenes, Object.fromEntries(broken));
    broken = await inspect();
  }
  if (broken.length) throw new AppError('errors.authoring.filmNotRenderable', { scene: broken[0][0], reason: broken[0][1][0].text });
  input.log(t('logs.authoring.filmChecked', { n: plan.scenes.length }));
}

const usable = (problems: Problem[] | null) => problems !== null && !problems.some((problem) => problem.fatal);

function assertUsable(label: string, finished: boolean, problems: Problem[] | null) {
  if (finished || usable(problems)) return;
  throw new AppError('errors.authoring.notDrawable', {
    label,
    reason: problems?.find((problem) => problem.fatal)?.text ?? t('errors.authoring.agentNoFile')
  });
}
