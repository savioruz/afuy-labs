import fs from 'node:fs';
import { jobDir } from '../../shared/config.ts';
import { setVideoStatus } from '../videos/repository.ts';
import { cancelJob, findJob, listFinishedIds, requeueJob } from './repository.ts';

/** Cancel a job and show it on its video. Returns false when the job does not exist. */
export function cancel(id: number): boolean {
  const job = findJob(id);
  if (!job) return false;
  cancelJob(id);
  if (job.video_id) setVideoStatus(job.video_id, 'cancelled');
  return true;
}

/** Requeue a failed/cancelled job; finished stages are reused. */
export function retry(id: number): void {
  const job = findJob(id);
  if (!job) throw new Error('Job tidak ditemukan.');
  if (!requeueJob(id)) throw new Error('Job ini tidak bisa diulang.');
  if (job.video_id) setVideoStatus(job.video_id, 'queued');
}

/** Delete the workspaces of finished jobs. Rows and final videos stay. */
export function cleanupWorkspaces(): number {
  const dirs = listFinishedIds().map(jobDir).filter((dir) => fs.existsSync(dir));
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  return dirs.length;
}
