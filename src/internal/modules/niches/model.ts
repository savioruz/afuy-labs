export const TOPIC_STATUSES = ['inbox', 'planned', 'used', 'dropped'] as const;
export type TopicStatus = (typeof TOPIC_STATUSES)[number];

export interface Niche {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface NicheWithCounts extends Niche {
  topic_count: number;
  inbox_count: number;
}

export interface Topic {
  id: number;
  niche_id: number | null;
  topic: string;
  status: TopicStatus;
  source: 'manual' | 'ai';
  classifier: string | null;
  confidence: number | null;
  reason: string | null;
  created_at: string;
  updated_at: string;
  niche_name: string | null;
  video_count: number;
}
