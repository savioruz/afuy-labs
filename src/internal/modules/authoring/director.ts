// The art director's second pair of eyes: after the checks pass, render stills of the scene
// and ask a model that can see them whether the frame looks right. One review, one repair.
import fs from 'node:fs';
import path from 'node:path';
import type { FrameSize } from '../render/model.ts';
import type { LlmClient } from '../llm/model.ts';
import type { ReviewMedium, ReviewStill } from '../review/model.ts';
import { reviewScene } from '../review/service.ts';
import type { FilmPlan, Medium, MusicPlan } from './model.ts';
import { probe } from './validator.ts';

/** Where the three review stills sit inside the scene window. */
const SHOTS = [0.12, 0.5, 0.85];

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
  /** Previous scene in the film, for the consistency check; null for the first. */
  previous: { id: string; window: { start: number; end: number } } | null;
}

const mediumOf = (medium: Medium | undefined): ReviewMedium => medium ?? 'photo';

/** Stills a probe run wrote for one scene, in shot order. */
function stillsOf(dir: string, id: string, window: { start: number; end: number }): ReviewStill[] {
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(`${id}-`) && name.endsWith('.jpg'))
    .sort((a, b) => Number(/(\d+)\.jpg$/.exec(a)?.[1]) - Number(/(\d+)\.jpg$/.exec(b)?.[1]));
  const length = window.end - window.start;
  return files.map((name, index) => ({
    t: window.start + (SHOTS[index] ?? 0.5) * length,
    file: path.join(dir, name)
  }));
}

/** Render stills of a scene with captions included; returns the files and their times. */
async function shoot(input: DirectorInput, sceneId: string, window: { start: number; end: number }): Promise<ReviewStill[]> {
  const dir = path.join(input.projectDir, 'review', sceneId);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // The verdict of this probe run is not used here; the scene already passed the checks.
  await probe(input.projectDir, input.size, { scene: sceneId }, input.shouldAbort, { dir });
  return stillsOf(dir, sceneId, window);
}

/** Returns review problems to hand back to the scene agent, or an empty list when the frame passes. */
export async function reviewSceneStills(input: DirectorInput): Promise<string[]> {
  try {
    const stills = await shoot(input, input.scene.id, input.window);
    let previous: ReviewStill | null = null;
    if (input.previous) {
      const earlier = await shoot(input, input.previous.id, input.previous.window);
      // One frame of the previous scene is enough to compare people and style.
      previous = earlier[Math.min(1, earlier.length - 1)] ?? null;
    }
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
    return result.status === 'problems' ? result.problems : [];
  } catch (error) {
    // A cancelled job stops here; any other failure must not fail a film that passed its checks.
    if (error instanceof Error && error.message && input.shouldAbort()) throw error;
    input.log(`art review ${input.scene.id}: skipped (${error instanceof Error ? error.message : String(error)})`);
    return [];
  }
}
