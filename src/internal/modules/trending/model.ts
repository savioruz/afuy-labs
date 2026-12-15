export type TrendPlatform = 'tiktok' | 'youtube';
export type TrendKind = 'song' | 'hashtag' | 'video';

export interface Trend {
  id: number;
  run_date: string;
  platform: TrendPlatform;
  kind: TrendKind;
  title: string;
  author: string | null;
  link: string | null;
  duration_s: number | null;
  rank: number | null;
  plays: number | null;
  region: string | null;
  query: string;
  channel_id: number | null;
  channel_name: string | null;
  fetched_at: string;
  used_at: string | null;
}

export interface NewTrend {
  platform: TrendPlatform;
  kind: TrendKind;
  title: string;
  author?: string | null;
  link?: string | null;
  durationS?: number | null;
  rank?: number | null;
  plays?: number | null;
  raw?: unknown;
}

export interface FetchSummary {
  runDate: string;
  queries: number;
  credits: number;
  items: number;
  classified: number;
  notes: string[];
  skipped?: 'today' | 'running' | 'budget';
}

export interface TrendFilters {
  date?: string | null;
  platform?: TrendPlatform | null;
  channelId?: number | null;
  kind?: TrendKind | null;
}
