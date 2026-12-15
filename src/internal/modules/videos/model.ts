export type VideoStatus =
  | 'draft'
  | 'queued'
  | 'running'
  | 'awaiting_review'
  | 'ready_for_review'
  | 'changes_requested'
  | 'approved'
  | 'archived'
  | 'failed'
  | 'cancelled';

export interface VideoSettings {
  language: string;
  /** Requested length in seconds; the narration decides the real one. */
  duration_s: number;
  review_mode: boolean;
  /** Channel logo and @handle in a top corner for the whole film; only used when the video has a channel. */
  watermark: boolean;
  voice: string | null;
  /** Uploaded score, relative to the data folder. */
  music: string | null;
  /** Latest revision note. */
  feedback: string | null;
  actual_duration?: number;
}

export interface VideoRow {
  id: number;
  style_version_id: number;
  preset_id: number | null;
  title: string;
  brief: string;
  settings: string;
  status: VideoStatus;
  output_path: string | null;
  poster_path: string | null;
  review_note: string | null;
  error_safe: string | null;
  niche_id: number | null;
  topic_id: number | null;
  created_at: string;
  updated_at: string;
  style_version_no: number;
  content_ref: string;
  style_id: number;
  style_slug: string;
  style_name: string;
  style_category: string | null;
  requires_image_gen: number;
  niche_name: string | null;
  source_topic: string | null;
  preset_name: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  cost_estimate: number | null;
}

export interface Video extends Omit<VideoRow, 'settings'> {
  settings: VideoSettings;
}

export interface VideoAsset {
  id: number;
  video_id: number;
  kind: 'final' | 'poster' | 'narration' | 'timeline' | 'sources' | 'music';
  path: string;
}

/** One entry of a film's sources.json. */
export interface Source {
  url: string;
  title: string;
  claim: string;
}
