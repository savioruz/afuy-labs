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

/** The video a topic was taken from; only its idea is used, the film is written fresh. */
export interface TopicReference {
  platform: 'tiktok' | 'youtube';
  url: string;
  author: string | null;
  title: string | null;
  caption: string;
  hashtags: string[];
  music: { title: string; author: string | null } | null;
}

export interface TopicRequest {
  topic: string;
  niches: NicheChoice[];
  language: string;
  reference?: TopicReference;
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

/** Moods the music form offers; the suggestion must pick one of these or none. */
export const MUSIC_MOODS = ['sad', 'energetic', 'calm', 'tense', 'cheerful', 'romantic'] as const;

export interface MusicIdeaRequest {
  song: string;
  artist: string;
  /** Current topic draft, empty for a fresh one. */
  topic: string;
  /** The mood the user already picked, if any. */
  mood: string;
  nicheName: string | null;
  styles: StyleChoice[];
  language: string;
}

export interface MusicIdea {
  topic: string;
  styleId: number;
  styleName: string;
  mood: string | null;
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
