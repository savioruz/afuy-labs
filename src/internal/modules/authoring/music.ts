// The harness for music shorts: the same planner + art + scene subagents, but there is no
// narration. Scenes last a number of beats (or even units) that must add up to the film,
// and the stage cuts between them on the beat grid.
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { mapPool } from '../../shared/pool.ts';
import { writeCaptions } from '../captions/service.ts';
import type { ProjectImage } from '../images/model.ts';
import type { LlmClient } from '../llm/model.ts';
import { clientFor } from '../llm/service.ts';
import type { Timeline } from '../timeline/model.ts';
import { writeTiming } from '../timeline/service.ts';
import { runAgent } from './agent.ts';
import { reviewSceneStills } from './director.ts';
import type { AuthorState, MusicAuthorInput, MusicPlan, MusicScene, Problem, Redraw } from './model.ts';
import { musicPlannerSystem, musicPlannerTask, musicSceneSystem, musicSceneTask } from './prompt.ts';
import {
  ART_FILE,
  readImages,
  readPlan,
  readProjectFile,
  readState,
  saveImages,
  saveMusicPlan,
  saveState,
  sceneFile,
  writeMusicStage
} from './repository.ts';
import { castImages, drawArt, fetchImages } from './service.ts';
import { fileTools, researchTools, submitMusicPlanTool } from './tools.ts';
import { probe } from './validator.ts';

const PLANNER_TURNS = 14;
const SCENE_TURNS = 9;

export async function authorMusic(input: MusicAuthorInput): Promise<{ scenes: number; images: number }> {
  const { projectDir, log, song } = input;
  const client = clientFor(input.agent, { notice: (line) => log(`agent ${input.agent.model} · ${line}`), shouldAbort: input.shouldAbort });
  const metered: LlmClient = {
    async send(...request) {
      const reply = await client.send(...request);
      input.onUsage(reply.usage);
      return reply;
    }
  };
  const state = readState(projectDir);
  const note = state.pending;

  let plan = readPlan(projectDir) as unknown as MusicPlan | null;
  if (!plan || note) {
    plan = await makeMusicPlan(input, metered, plan, state);
    log(t('logs.authoring.musicPlan', { scenes: plan.scenes.length, images: plan.images.length, mood: plan.mood.slice(0, 120) }));
  } else {
    log(t('logs.authoring.resumePlan', { done: state.scenes.length, total: plan.scenes.length }));
  }

  const timeline: Timeline = { duration: input.durationS, lines: [] };
  writeTiming(projectDir, timeline, { bpm: song.sync && song.bpm ? song.bpm : 0, unitS: song.unitS });
  writeCaptions(projectDir, []);

  const [images] = await Promise.all([
    fetchImages(input, plan),
    state.art
      ? null
      : drawArt(input, metered, plan, state, () =>
          writeMusicStage(
            projectDir,
            plan!,
            plan!.scenes.map((scene) => ({ ...scene, images: [] })),
            [],
            input.channel,
            input.watermark,
            input.character ?? null
          )
        )
  ]);
  const scenes = castImages(plan, images);
  writeMusicStage(projectDir, plan, scenes, images, input.channel, input.watermark, input.character ?? null);

  const studio: MusicStudio = { input, client: metered, plan: { ...plan, scenes }, images, state, note };
  const open = scenes.filter((scene) => !state.scenes.includes(scene.id));
  if (open.length) {
    log(
      t('logs.authoring.subagents', {
        open: open.length,
        parallel: Math.min(input.subagents, open.length),
        list: open.map((scene) => scene.id).join(', ')
      })
    );
    await drawMusicScenes(studio, open, {});
  }
  await checkMusicFilm(studio);
  return { scenes: scenes.length, images: images.length };
}

interface MusicStudio {
  input: MusicAuthorInput;
  client: LlmClient;
  plan: MusicPlan;
  images: ProjectImage[];
  state: AuthorState;
  note: string | null;
}

async function makeMusicPlan(
  input: MusicAuthorInput,
  client: LlmClient,
  previous: MusicPlan | null,
  state: AuthorState
): Promise<MusicPlan> {
  const { projectDir, log, shouldAbort, song } = input;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  log(previous ? t('logs.authoring.planningRevision') : t('logs.authoring.planningNew'));
  const research = { found: 0, opened: 0 };
  let accepted: { plan: MusicPlan; redraw: Redraw } | null = null;
  await runAgent({
    name: 'planner',
    client,
    system: musicPlannerSystem(input),
    task: musicPlannerTask(input, { plan: previous, note: state.pending }),
    tools: [
      ...(illustrationOnly ? [] : researchTools({ ...input.web, language: input.language, research, log })),
      submitMusicPlanTool(
        song.units,
        illustrationOnly ? null : research,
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
  const result = accepted as { plan: MusicPlan; redraw: Redraw } | null;
  if (!result) throw new AppError('errors.authoring.noPlan');

  const { plan, redraw } = result;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keptImages = new Set(plan.images.filter((image) => previous?.images.some((old) => same(old, image))).map((image) => image.key));
  const unchanged = (scene: MusicScene) =>
    !redraw.scenes.includes(scene.id) &&
    scene.images.every((key) => keptImages.has(key)) &&
    previous !== null &&
    previous.scenes.some((old) => same(old, scene));

  state.art = state.art && !redraw.art && previous?.look === plan.look;
  state.scenes = state.art
    ? plan.scenes.filter((scene) => state.scenes.includes(scene.id) && unchanged(scene)).map((scene) => scene.id)
    : [];
  state.pending = null;
  saveMusicPlan(projectDir, plan);
  saveImages(
    projectDir,
    readImages(projectDir).filter((image) => keptImages.has(image.key)),
    plan
  );
  saveState(projectDir, state);
  return plan;
}

/** Scene windows on the film clock, from the beat counts of the plan. */
function sceneWindows(plan: MusicPlan, unitS: number) {
  let cursor = 0;
  return plan.scenes.map((scene) => {
    const start = cursor;
    cursor += scene.beats * unitS;
    return { id: scene.id, start, end: cursor };
  });
}

async function drawMusicScenes(studio: MusicStudio, scenes: MusicScene[], known: Record<string, Problem[]>) {
  const { input, state } = studio;
  const art = readProjectFile(input.projectDir, ART_FILE) ?? '';
  const system = musicSceneSystem(input, studio.plan, art);
  const windows = sceneWindows(studio.plan, input.song.unitS);
  const failures = await mapPool(scenes, input.subagents, async (scene): Promise<string | null> => {
    const started = Date.now();
    try {
      if (!windows.some((item) => item.id === scene.id)) throw new AppError('errors.authoring.sceneNoWindow');
      const earlier = studio.plan.scenes.indexOf(scene);
      const previousId = earlier > 0 ? studio.plan.scenes[earlier - 1].id : null;
      const previous = previousId ? { id: previousId, window: windows.find((item) => item.id === previousId)! } : null;
      await drawMusicScene(studio, system, scene, input.song.unitS, known[scene.id] ?? [], previous);
      state.scenes = [...new Set([...state.scenes, scene.id])];
      saveState(input.projectDir, state);
      input.log(t('logs.authoring.sceneDone', { id: scene.id, seconds: ((Date.now() - started) / 1000).toFixed(0) }));
      return null;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      input.log(t('logs.authoring.sceneFailed', { id: scene.id, reason }));
      return reason;
    }
  });
  const failed = failures.filter((failure) => failure !== null);
  if (failed.length)
    throw new AppError('errors.authoring.scenesFailed', { failed: failed.length, total: scenes.length, reason: failed[0] });
}

async function drawMusicScene(
  studio: MusicStudio,
  system: string,
  scene: MusicScene,
  unitS: number,
  known: Problem[],
  previous: { id: string; window: { start: number; end: number } } | null
) {
  const { input, client, plan, images, note } = studio;
  const { projectDir, size, log, shouldAbort } = input;
  const file = sceneFile(scene.id);
  const bpm = input.song.sync ? input.song.bpm : null;
  const windows = sceneWindows(plan, unitS);
  const window = windows.find((item) => item.id === scene.id)!;
  let problems: Problem[] | null = null;
  let reviewed = false;
  for (const attempt of [1, 2]) {
    const finished = await runAgent({
      name: attempt === 1 ? scene.id : `${scene.id} #2`,
      client,
      system,
      task: musicSceneTask({
        plan,
        scene,
        unitS,
        bpm,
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
      const findings = await reviewSceneStills({
        projectDir,
        size,
        client,
        log,
        shouldAbort,
        plan,
        medium: plan.medium ?? 'photo',
        scene,
        narration: '',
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
  throwNotDrawable(scene.id, problems);
}

function throwNotDrawable(id: string, problems: Problem[] | null): never {
  throw new AppError('errors.authoring.notDrawable', {
    label: t('errors.authoring.sceneLabel', { id }),
    reason: problems?.find((problem) => problem.fatal)?.text ?? t('errors.authoring.agentNoFile')
  });
}

async function checkMusicFilm(studio: MusicStudio) {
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
    await drawMusicScenes(studio, scenes, Object.fromEntries(broken));
    broken = await inspect();
  }
  if (broken.length) throw new AppError('errors.authoring.filmNotRenderable', { scene: broken[0][0], reason: broken[0][1][0].text });
  input.log(t('logs.authoring.filmChecked', { n: plan.scenes.length }));
}

const usable = (problems: Problem[] | null) => problems !== null && !problems.some((problem) => problem.fatal);
