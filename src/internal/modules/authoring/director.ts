// The art director's second pair of eyes: after the checks pass, render stills of the scene
// and ask a model that can see them whether the frame looks right. Every repair is looked at again.
import fs from 'node:fs';
import path from 'node:path';
import { AppError, messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import type { FrameSize } from '../render/model.ts';
import type { LlmClient } from '../llm/model.ts';
import type { ReviewMedium, ReviewStill } from '../review/model.ts';
import { reviewScene } from '../review/service.ts';
import type { FilmPlan, Medium, MusicPlan, Problem } from './model.ts';
import { readProjectFile, writeProjectFile } from './repository.ts';
import { probe } from './validator.ts';

/** Where the three review stills sit inside the scene window. */
const SHOTS = [0.12, 0.5, 0.85];
/** Repairs a review may ask for. */
const REPAIRS = 2;

export interface DirectorInput {
  projectDir: string;
  size: FrameSize;
  client: LlmClient;
  log: (line: string) => void;
  shouldAbort: () => boolean;
  plan: FilmPlan | MusicPlan;
  medium: Medium;
  scene: { id: string; picture: string; motion: string; onScreen: string[] };
  narration: string;
  window: { start: number; end: number };
  /** Where the channel end card starts, or the end of the film: later frames do not show the scene. */
  contentEnd: number;
  /** Previous scene in the film, for the consistency check; null for the first. */
  previous: { id: string; window: { start: number; end: number } } | null;
}

const mediumOf = (medium: Medium | undefined): ReviewMedium => medium ?? 'photo';

/** Render stills of a scene, captions included, into `dir`. */
async function shoot(input: DirectorInput, sceneId: string, times: number[], dir: string): Promise<ReviewStill[]> {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // The verdict of this probe run is not used here; the scene already passed the checks.
  await probe(input.projectDir, input.size, { scene: sceneId }, input.shouldAbort, { dir, times });
  return times
    .map((at, index) => ({ t: at, file: path.join(dir, `${sceneId}-${index + 1}.jpg`) }))
    .filter(({ file }) => fs.existsSync(file));
}

/** Returns what the scene agent has to repair, or an empty list when the scene passes. Advice only goes to the log. */
export async function reviewSceneStills(input: DirectorInput): Promise<string[]> {
  try {
    const { start, end } = input.window;
    const length = (input.contentEnd > start ? Math.min(end, input.contentEnd) : end) - start;
    const dir = path.join(input.projectDir, 'review', input.scene.id);
    const stills = await shoot(
      input,
      input.scene.id,
      SHOTS.map((share) => start + length * share),
      dir
    );
    // One frame of the previous scene is enough to compare people and style. It gets its own
    // folder: that scene's agent may be reviewing its stills at this very moment.
    const earlier = input.previous;
    const [previous = null] = earlier
      ? await shoot(input, earlier.id, [(earlier.window.start + earlier.window.end) / 2], path.join(dir, 'previous'))
      : [];
    const result = await reviewScene({
      client: input.client,
      stills,
      previous,
      assignment: {
        id: input.scene.id,
        picture: input.scene.picture,
        motion: input.scene.motion,
        onScreen: input.scene.onScreen,
        narration: input.narration
      },
      look: input.plan.look,
      medium: mediumOf(input.medium),
      log: input.log
    });
    return result.problems.filter((problem) => problem.must).map((problem) => problem.text);
  } catch (error) {
    // A cancelled job stops here; any other failure must not fail a film that passed its checks.
    if (error instanceof Error && error.message && input.shouldAbort()) throw error;
    input.log(`art review ${input.scene.id}: skipped (${error instanceof Error ? error.message : String(error)})`);
    return [];
  }
}

/** What one agent run left behind. */
export interface Drawing {
  finished: boolean;
  problems: Problem[] | null;
}

const isDrawable = ({ finished, problems }: Drawing) => finished || (problems !== null && !problems.some((problem) => problem.fatal));

export function assertDrawable(label: string, drawing: Drawing) {
  if (isDrawable(drawing)) return;
  throw new AppError('errors.authoring.notDrawable', {
    label,
    reason: drawing.problems?.find((problem) => problem.fatal)?.text ?? t('errors.authoring.agentNoFile')
  });
}

interface ReviewedDrawing {
  projectDir: string;
  file: string;
  id: string;
  known: Problem[];
  log: (line: string) => void;
  shouldAbort: () => boolean;
  draw: (agent: string, problems: Problem[]) => Promise<Drawing>;
  review: () => Promise<string[]>;
}

/**
 * Draw a scene, then review and repair it until the reviewer passes it or the repairs run out.
 * The last repair is reviewed too, so what remains is in the log. A repair that fails gives the
 * working version back: a review may improve a scene, never cost it.
 */
export async function drawReviewed({ projectDir, file, id, known, log, shouldAbort, draw, review }: ReviewedDrawing) {
  let drawing = await draw(id, known);
  // A second, fresh agent often solves what the first one got stuck on.
  if (!isDrawable(drawing)) drawing = await draw(`${id} #2`, drawing.problems ?? known);
  const label = t('errors.authoring.sceneLabel', { id });
  assertDrawable(label, drawing);
  for (let round = 1; ; round += 1) {
    const findings = await review();
    if (!findings.length || round > REPAIRS) return;
    const working = readProjectFile(projectDir, file);
    try {
      const repaired = await draw(`${id} fix ${round}`, [...(drawing.problems ?? []), ...findings.map((text) => ({ fatal: true, text }))]);
      assertDrawable(label, repaired);
      drawing = repaired;
    } catch (error) {
      if (shouldAbort() || working === null) throw error;
      writeProjectFile(projectDir, file, working);
      log(t('logs.review.kept', { id, reason: messageOf(error) }));
      return;
    }
  }
}
