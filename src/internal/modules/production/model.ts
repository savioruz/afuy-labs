export const STAGES = ['preflight', 'prepare', 'author', 'preview', 'voice', 'render', 'mux', 'finalize'] as const;
export type Stage = (typeof STAGES)[number];

export type PipelineOutcome = 'done' | 'paused' | 'cancelled';

export interface StageResult {
  artifact: string | null;
  /** The job waits for the storyboard review before the next stage. */
  paused?: boolean;
}
