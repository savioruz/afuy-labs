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
  /** 'user': only the photos supplied on the form; 'web': they come first, the agent may add more. */
  photo_source: 'user' | 'web';
  voice: string | null;
  /** Uploaded score, relative to the data folder. */
  music: string | null;
  /** Latest revision note. */
  feedback: string | null;
  actual_duration?: number;
}

export type VideoKind = 'narrated' | 'music';

export interface VideoRow {
  id: number;
  kind: VideoKind;
  style_version_id: number;
  character_version_id: number | null;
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

/** The song of a music short; the file is only for analysis and in-studio preview. */
export interface VideoSong {
  video_id: number;
  title: string;
  artist: string;
  file: string | null;
  /** Chosen length of the film. */
  duration_s: number;
  /** Full song length when a file was uploaded. */
  song_duration_s: number | null;
  bpm: number | null;
  sync_beats: number;
  mood: string | null;
  topic: string | null;
  source_link: string | null;
}

/** A photo given by the user with the video. */
export interface VideoPhoto {
  id: number;
  video_id: number;
  position: number;
  /** Relative to the data folder, e.g. uploads/photos/<uuid>.jpg */
  path: string;
  caption: string | null;
  source: 'upload' | 'link';
}

/** One entry of a film's sources.json. */
export interface Source {
  url: string;
  title: string;
  claim: string;
}
