import type { LlmClient } from '../llm/model.ts';

export type ReviewMedium = 'photo' | 'cartoon' | 'world';

export interface ReviewStill {
  t: number;
  file: string;
}

export interface ReviewAssignment {
  id: string;
  picture: string;
  motion: string;
  onScreen: string[];
  narration: string;
}

export interface ReviewInput {
  client: LlmClient;
  stills: ReviewStill[];
  previous: ReviewStill | null;
  assignment: ReviewAssignment;
  look: string;
  medium: ReviewMedium;
  log: (line: string) => void;
}

export interface ReviewResult {
  status: 'ok' | 'problems' | 'skipped';
  problems: string[];
}
