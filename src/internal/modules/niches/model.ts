export const TOPIC_STATUSES = ['inbox', 'planned', 'used', 'dropped'] as const;
export type TopicStatus = (typeof TOPIC_STATUSES)[number];

/** One channel: an account on the platforms it publishes to. Stored as a niche. */
export interface Niche {
  id: number;
  name: string;
  /** @name on the platforms, or null. */
  handle: string | null;
  /** What the channel is about; agents read it when they classify topics and plan films. */
  description: string | null;
  audience: string | null;
  /** Logo relative to the data folder, or null. */
  logo_path: string | null;
  /** Keyword for the daily TikTok trend query; empty means skipped. */
  trend_keyword: string | null;
  default_character_id: number | null;
  /** This channel is full 2D illustration: no uploaded or web photos. */
  illustration_only: boolean;
  created_at: string;
  updated_at: string;
}

export interface NicheWithCounts extends Niche {
  /** Platform presets the channel publishes to, in preset order. */
  platform_ids: number[];
  topic_count: number;
  inbox_count: number;
  video_count: number;
}

/** What the film planner is told about the channel a video is made for. */
export interface ChannelBrief {
  name: string;
  handle: string | null;
  /** Absolute path of the logo file, or null. */
  logo: string | null;
  about: string | null;
  audience: string | null;
  platforms: string[];
  illustrationOnly: boolean;
}

/** Topics shown: every topic, those without a channel, or those of one channel. */
export type TopicScope = number | 'none' | null;

export interface Topic {
  id: number;
  niche_id: number | null;
  topic: string;
  status: TopicStatus;
  source: 'manual' | 'ai';
  classifier: string | null;
  confidence: number | null;
  reason: string | null;
  /** Where a link-sourced topic came from. */
  source_url: string | null;
  /** Draft brief and duration saved with a link/trend topic. */
  brief: string | null;
  duration_s: number | null;
  created_at: string;
  updated_at: string;
  niche_name: string | null;
  video_count: number;
}
