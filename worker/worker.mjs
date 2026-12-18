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
import { getSettings } from '../src/internal/modules/settings/repository.ts';
import { runDueTrending } from '../src/internal/modules/trending/service.ts';
import { setServerLocale, t } from '../src/internal/shared/i18n.ts';
import fs from 'node:fs';
import path from 'node:path';

setServerLocale(getSettings().ui_language);

// One worker per database. A second worker would compete for the same jobs and WAL.
const lockPath = path.join(config.dataDir, 'worker.lock');
try {
  const holder = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  if (holder?.pid && holder.pid !== process.pid) {
    try {
      process.kill(holder.pid, 0);
      console.error(t('logs.worker.lock', { pid: holder.pid, path: lockPath }));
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
console.log(t('logs.worker.up', { db: config.dbPath, lemo: config.lemoDir, requeued: n ? t('logs.worker.requeued', { n }) : '' }));
for (const c of check.checks) console.log(`${c.ok ? '✓' : '✗'} ${c.label}: ${c.detail}`);
if (!check.ok) console.log(t('logs.worker.incomplete'));
if (process.env.AFUY_DESKTOP_READY_FILE) fs.writeFileSync(process.env.AFUY_DESKTOP_READY_FILE, 'ready');

let blind = 0;
let trendCheckedAt = 0;
while (!stop) {
  const job = claimNext();
  if (!job) {
    // Daily trending: once at or after the configured hour, checked at most once a minute.
    if (Date.now() - trendCheckedAt > 60_000) {
      trendCheckedAt = Date.now();
      try {
        const summary = await runDueTrending();
        if (summary) console.log(t('logs.trending.fetched', { queries: summary.queries, items: summary.items, credits: summary.credits, notes: summary.notes.join(' · ') }));
      } catch (e) {
        console.error(t('logs.trending.failed', { reason: safeErrorText(e) }));
      }
    }
    // A queued job that never gets claimed means this connection is not seeing the queue.
    if (countQueued() > 0) {
      blind += 1;
      if (blind === 2) {
        console.log(t('logs.worker.reconnect'));
        try {
          reopenDb();
        } catch (e) {
          console.error(t('logs.worker.reconnectFailed', { reason: e instanceof Error ? e.message : String(e) }));
        }
      }
    } else {
      blind = 0;
    }
    await sleep(2000);
    continue;
  }
  blind = 0;
  // The studio locale can change between jobs; refresh it from the settings.
  setServerLocale(getSettings().ui_language);
  console.log(t('logs.worker.jobStart', { id: job.id, kind: job.kind, payload: job.payload }));
  try {
    if (job.kind !== 'produce') throw new Error(t('logs.worker.unknownKind', { kind: job.kind }));
    const outcome = await runPipeline(job);
    if (outcome === 'done') finishJob(job.id);
    if (outcome === 'cancelled') setVideoStatus(job.video_id, 'cancelled');
    console.log(t({ done: 'logs.worker.done', paused: 'logs.worker.paused', cancelled: 'logs.worker.cancelled' }[outcome], { id: job.id }));
  } catch (e) {
    const safe = safeErrorText(e);
    appendLog(job.id, t('logs.worker.error', { reason: safe }));
    const cancelled = isCancelled(job.id);
    if (!cancelled) finishJob(job.id, safe);
    if (job.video_id) setVideoStatus(job.video_id, cancelled ? 'cancelled' : 'failed', cancelled ? null : safe);
    console.error(t('logs.worker.failed', { id: job.id, reason: safe }));
  }
}
releaseLock();
console.log(t('logs.worker.stopped'));
