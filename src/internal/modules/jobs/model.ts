export type JobStatus = 'queued' | 'running' | 'awaiting_review' | 'done' | 'failed' | 'cancelled';

export interface Job {
  id: number;
  kind: string;
  payload: string;
  video_id: number | null;
  status: JobStatus;
  stage: string | null;
  attempt: number;
  log: string;
  error_safe: string | null;
  cost_estimate: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface JobWithTitle extends Job {
  video_title: string | null;
}

export interface JobSummary {
  id: number;
  status: JobStatus;
  stage: string | null;
  created_at: string;
  finished_at: string | null;
  error_safe: string | null;
  video_id: number | null;
  title: string | null;
}

export interface JobStage {
  id: number;
  job_id: number;
  name: string;
  status: 'running' | 'done' | 'failed';
  artifact_ref: string | null;
  duration_ms: number | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface RenderStats {
  job_id: number;
  render_ms: number | null;
  cpu: number | null;
  mem_mb: number | null;
  tokens_in: number;
  tokens_out: number;
  tts_chars: number;
  images: number;
}
