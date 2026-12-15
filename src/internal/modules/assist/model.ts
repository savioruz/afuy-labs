import type { Niche } from '../niches/model.ts';
import type { StyleOption } from '../styles/model.ts';

export type StyleChoice = Pick<StyleOption, 'id' | 'slug' | 'name' | 'category'>;
export type NicheChoice = Pick<Niche, 'id' | 'name' | 'description' | 'audience'>;

export interface BriefRequest {
  title: string;
  /** Current draft to improve, empty for a fresh brief. */
  brief: string;
  styleId: number;
  duration: number;
  language: string;
}

export interface SetupRequest {
  topic: string;
  styles: StyleChoice[];
  niches: NicheChoice[];
  presetName: string;
}

export interface TopicRequest {
  topic: string;
  niches: NicheChoice[];
  language: string;
}

/** Which model answered and what it used, shown next to a suggestion. */
export interface Answered {
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
}

export interface SetupSuggestion {
  title: string;
  brief: string;
  styleId: number;
  styleName: string;
  duration: number;
  language: string;
  nicheId: number | null;
  nicheName: string | null;
  newNiche: string | null;
  voice: string | null;
  voiceLabel: string | null;
  reason: string | null;
}

export interface TopicClassification {
  nicheId: number | null;
  newNiche: string | null;
  confidence: number;
  reason: string | null;
  title: string;
  brief: string;
  duration: number;
}
