// Job queue shared by the web app and the worker. Stages are append-only records so a
// failed job can resume from the stage that broke without redoing finished work.
import { all, count, get, run } from '../../shared/db.ts';
import type { Job, JobStage, JobStatus, JobSummary, JobWithTitle, RenderStats } from './model.ts';

const ACTIVE = `('queued','running','awaiting_review')`;

export function enqueue(kind: string, payload: object = {}, videoId: number | null = null): number {
  return Number(run('INSERT INTO jobs (kind, payload, video_id) VALUES (?, ?, ?)', kind, JSON.stringify(payload), videoId).lastInsertRowid);
}

/** Atomically take the oldest queued job. Used by the worker. */
export function claimNext() {
  return get<Job>(
    `UPDATE jobs SET status = 'running', started_at = datetime('now')
     WHERE id = (SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1)
     RETURNING id, video_id, kind, status, stage, attempt, payload, log, error_safe, cost_estimate, created_at, started_at, finished_at`
  );
}

export const countQueued = () => count(`SELECT COUNT(*) AS n FROM jobs WHERE status = 'queued'`);
export const countActive = () => count(`SELECT COUNT(*) AS n FROM jobs WHERE status IN ${ACTIVE}`);
export const countAll = () => count('SELECT COUNT(*) AS n FROM jobs');

export function findJob(id: number) {
  return get<Job>(
    'SELECT id, video_id, kind, status, stage, attempt, payload, log, error_safe, cost_estimate, created_at, started_at, finished_at FROM jobs WHERE id = ?',
    id
  );
}

export function listJobs(status: string | null, limit = 100) {
  return all<JobWithTitle>(
    `SELECT j.id, j.video_id, j.kind, j.status, j.stage, j.attempt, j.payload, j.log, j.error_safe, j.cost_estimate, j.created_at, j.started_at, j.finished_at, v.title AS video_title FROM jobs j LEFT JOIN videos v ON v.id = j.video_id
     ${status ? 'WHERE j.status = ?' : ''} ORDER BY j.id DESC LIMIT ?`,
    ...(status ? [status, limit] : [limit])
  );
}

export function countByStatus(): Record<string, number> {
  return Object.fromEntries(
    all<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM jobs GROUP BY status').map((row) => [row.status, row.n])
  );
}

/** Compact rows for the dashboard. */
export function listSummaries(filter: 'active' | 'failed', limit: number) {
  return all<JobSummary>(
    `SELECT j.id, j.status, j.stage, j.created_at, j.finished_at, j.error_safe, j.video_id, v.title
     FROM jobs j LEFT JOIN videos v ON v.id = j.video_id
     WHERE j.status IN ${filter === 'active' ? ACTIVE : `('failed')`} ORDER BY j.id DESC LIMIT ?`,
    limit
  );
}

export function listFinishedIds() {
  return all<{ id: number }>(`SELECT id FROM jobs WHERE status IN ('done','failed','cancelled')`).map((row) => row.id);
}

export function listVideoJobs(videoId: number) {
  return all<Job>(
    'SELECT id, video_id, kind, status, stage, attempt, payload, log, error_safe, cost_estimate, created_at, started_at, finished_at FROM jobs WHERE video_id = ? ORDER BY id DESC',
    videoId
  );
}

/** Ids of this video's earlier jobs, newest first. */
export function listEarlierJobIds(videoId: number, beforeJobId: number, limit = 12) {
  return all<{ id: number }>('SELECT id FROM jobs WHERE video_id = ? AND id < ? ORDER BY id DESC LIMIT ?', videoId, beforeJobId, limit).map(
    (row) => row.id
  );
}

export function findActiveJob(videoId: number) {
  return get<Job>(
    `SELECT id, video_id, kind, status, stage, attempt, payload, log, error_safe, cost_estimate, created_at, started_at, finished_at FROM jobs WHERE video_id = ? AND status IN ${ACTIVE} ORDER BY id DESC LIMIT 1`,
    videoId
  );
}

export function appendLog(id: number, line: string) {
  const text = String(line ?? '')
    .replace(/\r/g, '')
    .trimEnd();
  if (!text) return;
  const stamp = new Date().toTimeString().slice(0, 8);
  run(`UPDATE jobs SET log = substr(log || ? || char(10), -60000) WHERE id = ?`, `[${stamp}] ${text}`.slice(0, 4000), id);
}

export function setJobStage(id: number, stage: string) {
  run('UPDATE jobs SET stage = ? WHERE id = ?', stage, id);
}

export function setJobPayload(id: number, payload: object) {
  run('UPDATE jobs SET payload = ? WHERE id = ?', JSON.stringify(payload), id);
}

export function startStage(jobId: number, name: string): number {
  return Number(
    run(`INSERT INTO job_stages (job_id, name, status, started_at) VALUES (?, ?, 'running', datetime('now'))`, jobId, name).lastInsertRowid
  );
}

export function finishStage(stageId: number, status: 'done' | 'failed', artifactRef: string | null, durationMs: number) {
  run(
    `UPDATE job_stages SET status = ?, artifact_ref = ?, duration_ms = ?, finished_at = datetime('now') WHERE id = ?`,
    status,
    artifactRef,
    Math.round(durationMs),
    stageId
  );
}

export function listStages(jobId: number) {
  return all<JobStage>(
    'SELECT id, job_id, name, status, artifact_ref, duration_ms, started_at, finished_at FROM job_stages WHERE job_id = ? ORDER BY id',
    jobId
  );
}

/** Stages that completed in an earlier attempt: their artifacts are reused. */
export function doneStages(jobId: number): Set<string> {
  return new Set(
    all<{ name: string }>(`SELECT DISTINCT name FROM job_stages WHERE job_id = ? AND status = 'done'`, jobId).map((row) => row.name)
  );
}

/** Close a job: done, or failed when there is an error to show. */
export function finishJob(id: number, errorSafe: string | null = null) {
  const status: JobStatus = errorSafe === null ? 'done' : 'failed';
  run(`UPDATE jobs SET status = ?, stage = 'finish', error_safe = ?, finished_at = datetime('now') WHERE id = ?`, status, errorSafe, id);
}

export function markAwaitingReview(id: number, stage: string) {
  run(`UPDATE jobs SET status = 'awaiting_review', stage = ?, error_safe = NULL WHERE id = ?`, stage, id);
}

export function cancelJob(id: number): boolean {
  return run(`UPDATE jobs SET status = 'cancelled', finished_at = datetime('now') WHERE id = ? AND status IN ${ACTIVE}`, id).changes > 0;
}

export function cancelVideoJobs(videoId: number) {
  run(`UPDATE jobs SET status = 'cancelled', finished_at = datetime('now') WHERE video_id = ? AND status IN ${ACTIVE}`, videoId);
}

/** Put a failed/cancelled job back in the queue; completed stages are kept. */
export function requeueJob(id: number): boolean {
  return (
    run(
      `UPDATE jobs SET status = 'queued', attempt = attempt + 1, error_safe = NULL, finished_at = NULL
       WHERE id = ? AND status IN ('failed','cancelled')`,
      id
    ).changes > 0
  );
}

/** Continue a job paused at the storyboard checkpoint. */
export function resumeAwaitingReview(id: number) {
  run(`UPDATE jobs SET status = 'queued', started_at = NULL WHERE id = ? AND status = 'awaiting_review'`, id);
}

export function isCancelled(id: number): boolean {
  const row = get<{ status: JobStatus }>('SELECT status FROM jobs WHERE id = ?', id);
  return !row || row.status === 'cancelled';
}

/** On worker start, jobs left 'running' by a crash go back to the queue. */
export function requeueStale(): number {
  return Number(run(`UPDATE jobs SET status = 'queued', started_at = NULL, stage = NULL WHERE status = 'running'`).changes);
}

export function findStats(jobId: number) {
  return get<RenderStats>(
    'SELECT job_id, render_ms, cpu, mem_mb, tokens_in, tokens_out, tts_chars, images FROM render_stats WHERE job_id = ?',
    jobId
  );
}

/** Update the named columns and keep the rest of the job's statistics. */
export function mergeStats(jobId: number, patch: Partial<Omit<RenderStats, 'job_id'>>) {
  const next = {
    render_ms: null,
    cpu: null,
    mem_mb: null,
    tokens_in: 0,
    tokens_out: 0,
    tts_chars: 0,
    images: 0,
    ...findStats(jobId),
    ...patch
  };
  run(
    `INSERT INTO render_stats (job_id, render_ms, cpu, mem_mb, tokens_in, tokens_out, tts_chars, images)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(job_id) DO UPDATE SET render_ms = excluded.render_ms, cpu = excluded.cpu, mem_mb = excluded.mem_mb,
       tokens_in = excluded.tokens_in, tokens_out = excluded.tokens_out, tts_chars = excluded.tts_chars, images = excluded.images`,
    jobId,
    next.render_ms,
    next.cpu,
    next.mem_mb,
    next.tokens_in,
    next.tokens_out,
    next.tts_chars,
    next.images
  );
}

export function addCost(jobId: number, usd: number) {
  if (usd) run('UPDATE jobs SET cost_estimate = cost_estimate + ? WHERE id = ?', usd, jobId);
}
