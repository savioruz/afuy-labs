// Single worker process: claims one job at a time and runs the production pipeline.
//   bun worker/worker.mjs        (npm/bun script: "worker")
import { appendLog, claimNext, countQueued, finishJob, isCancelled, requeueStale } from '../src/internal/modules/jobs/repository.ts';
import { runPipeline } from '../src/internal/modules/production/service.ts';
import { restoreProvidersIfEmpty } from '../src/internal/modules/providers/backup.ts';
import { preflight } from '../src/internal/modules/toolchain/service.ts';
import { setVideoStatus } from '../src/internal/modules/videos/repository.ts';
import { config } from '../src/internal/shared/config.ts';
import { reopenDb } from '../src/internal/shared/db.ts';
import { safeErrorText } from '../src/internal/shared/errors.ts';
import fs from 'node:fs';
import path from 'node:path';

// One worker per database. A second worker would compete for the same jobs and WAL.
const lockPath = path.join(config.dataDir, 'worker.lock');
try {
  const holder = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  if (holder?.pid && holder.pid !== process.pid) {
    try {
      process.kill(holder.pid, 0);
      console.error(`worker sudah berjalan (pid ${holder.pid}). Hentikan dulu atau hapus ${lockPath}.`);
      process.exit(1);
    } catch {}
  }
} catch {}
fs.mkdirSync(config.dataDir, { recursive: true });
fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
const releaseLock = () => {
  try {
    const holder = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (holder?.pid === process.pid) fs.rmSync(lockPath, { force: true });
  } catch {}
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let stop = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => (stop = true));
process.on('exit', releaseLock);

restoreProvidersIfEmpty();
const n = requeueStale();
const check = preflight();
console.log(`worker up · db ${config.dbPath} · bundle ${config.lemoDir}${n ? ` · requeued ${n}` : ''}`);
for (const c of check.checks) console.log(`${c.ok ? '✓' : '✗'} ${c.label}: ${c.detail}`);
if (!check.ok) console.log('! toolchain belum lengkap; job akan gagal di tahap preflight sampai diperbaiki');

let blind = 0;
while (!stop) {
  const job = claimNext();
  if (!job) {
    // A queued job that never gets claimed means this connection is not seeing the queue.
    if (countQueued() > 0) {
      blind += 1;
      if (blind === 2) {
        console.log('queue tidak terklaim dua kali; menyambung ulang database');
        try {
          reopenDb();
        } catch (e) {
          console.error(`gagal menyambung ulang database: ${e instanceof Error ? e.message : e}`);
        }
      }
    } else {
      blind = 0;
    }
    await sleep(2000);
    continue;
  }
  blind = 0;
  console.log(`job ${job.id} ${job.kind} ${job.payload}`);
  try {
    if (job.kind !== 'produce') throw new Error(`jenis job tidak dikenal: ${job.kind}`);
    const outcome = await runPipeline(job);
    if (outcome === 'done') finishJob(job.id);
    if (outcome === 'cancelled') setVideoStatus(job.video_id, 'cancelled');
    console.log(`job ${job.id} ${{ done: 'selesai', paused: 'menunggu review', cancelled: 'dibatalkan' }[outcome]}`);
  } catch (e) {
    const safe = safeErrorText(e);
    appendLog(job.id, `ERROR: ${safe}`);
    const cancelled = isCancelled(job.id);
    if (!cancelled) finishJob(job.id, safe);
    if (job.video_id) setVideoStatus(job.video_id, cancelled ? 'cancelled' : 'failed', cancelled ? null : safe);
    console.error(`job ${job.id} gagal: ${safe}`);
  }
}
releaseLock();
console.log('worker stopped');
