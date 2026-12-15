// One-off recovery: rebuild the database rows from the artifacts left on disk
// (job workspaces + finished MP4s) after the studio.db was lost.
//   bun scripts/restore-from-artifacts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/internal/shared/config.ts';
import { t } from './i18n.mjs';
import { db, get, run } from '../src/internal/shared/db.ts';
import { syncStyles } from '../src/internal/modules/styles/service.ts';

const jobsRoot = path.join(config.dataDir, 'jobs');
const videosRoot = path.join(config.dataDir, 'videos');

/** Films made before manifest.json held their own brief, preset and usage. */
const USAGE = {
  1: { tokensIn: 661343, tokensOut: 203244, ttsChars: 170 },
  2: { tokensIn: 62709, tokensOut: 15887, ttsChars: 732 },
  3: { tokensIn: 220882, tokensOut: 23583, ttsChars: 670 }
};
const STATUS = { 1: 'approved', 2: 'ready_for_review', 3: 'ready_for_review' };
const PRESET = { 1: 1, 2: 3, 3: 3 };

const synced = syncStyles();
console.log(t('cli.restore.styles', { summary: JSON.stringify(synced) }));

const manifests = [];
for (const dir of fs.readdirSync(jobsRoot)) {
  const file = path.join(jobsRoot, dir, 'manifest.json');
  if (!fs.existsSync(file)) continue;
  manifests.push(JSON.parse(fs.readFileSync(file, 'utf8')));
}

for (const manifest of manifests) {
  const videoId = Number(manifest.video);
  const brief = manifest.title ? manifest : JSON.parse(fs.readFileSync(path.join(jobsRoot, String(manifest.job), 'brief.json'), 'utf8'));
  const style = get('SELECT id FROM styles WHERE name = ?', manifest.style.name);
  if (!style) {
    console.warn(t('cli.restore.styleMissing', { name: manifest.style.name, id: videoId }));
    continue;
  }
  const version =
    get('SELECT id FROM style_versions WHERE style_id = ? AND version_no = ?', style.id, manifest.style.version ?? 1) ??
    get('SELECT id FROM style_versions WHERE style_id = ? AND is_active = 1', style.id);
  if (!version) {
    console.warn(t('cli.restore.versionMissing', { id: videoId }));
    continue;
  }

  const finalPath = `videos/${videoId}/final.mp4`;
  const posterPath = `videos/${videoId}/poster.jpg`;
  const createdAt = fs.statSync(path.join(jobsRoot, String(manifest.job))).birthtime.toISOString().slice(0, 19).replace('T', ' ');

  run(
    `INSERT INTO videos (id, style_version_id, preset_id, title, brief, settings, status, output_path, poster_path, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET style_version_id = excluded.style_version_id, title = excluded.title,
       brief = excluded.brief, settings = excluded.settings, status = excluded.status,
       output_path = excluded.output_path, poster_path = excluded.poster_path`,
    videoId,
    version.id,
    manifest.preset ?? PRESET[videoId] ?? 3,
    brief.title,
    brief.brief ?? '',
    JSON.stringify(manifest.settings ?? {}),
    STATUS[videoId] ?? 'ready_for_review',
    fs.existsSync(path.join(config.dataDir, finalPath)) ? finalPath : null,
    fs.existsSync(path.join(config.dataDir, posterPath)) ? posterPath : null,
    createdAt,
    createdAt
  );

  run(
    `INSERT INTO jobs (id, video_id, kind, status, stage, attempt, payload, log, finished_at, created_at)
     VALUES (?, ?, 'produce', 'done', 'finish', 1, ?, '', ?, ?)
     ON CONFLICT(id) DO UPDATE SET video_id = excluded.video_id, status = 'done', stage = 'finish'`,
    manifest.job,
    videoId,
    JSON.stringify({ videoId, restored: true }),
    createdAt,
    createdAt
  );

  const old = { ...manifest.render, ...USAGE[videoId] };
  const stats = manifest.stats ?? { render_ms: old.ms, cpu: old.cpu, mem_mb: old.memMb, tokens_in: old.tokensIn, tokens_out: old.tokensOut, tts_chars: old.ttsChars };
  run(
    `INSERT INTO render_stats (job_id, render_ms, cpu, mem_mb, tokens_in, tokens_out, tts_chars, images)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(job_id) DO UPDATE SET render_ms = excluded.render_ms, cpu = excluded.cpu, mem_mb = excluded.mem_mb,
       tokens_in = excluded.tokens_in, tokens_out = excluded.tokens_out, tts_chars = excluded.tts_chars`,
    manifest.job,
    stats.render_ms ?? null,
    stats.cpu ?? null,
    stats.mem_mb ?? null,
    stats.tokens_in ?? 0,
    stats.tokens_out ?? 0,
    stats.tts_chars ?? 0,
    stats.images ?? 0
  );

  run('DELETE FROM assets WHERE video_id = ?', videoId);
  const assets = [
    ['final', finalPath],
    ['poster', posterPath],
    ['narration', `jobs/${manifest.job}/out/narration.srt`],
    ['timeline', `jobs/${manifest.job}/out/timeline.json`],
    ['sources', `jobs/${manifest.job}/sources.json`]
  ];
  for (const [kind, ref] of assets) {
    if (fs.existsSync(path.join(config.dataDir, ref))) run('INSERT INTO assets (video_id, kind, path) VALUES (?, ?, ?)', videoId, kind, ref);
  }
  console.log(t('cli.restore.video', { id: videoId, title: brief.title, style: manifest.style.name, version: manifest.style.version }));
}

const videos = db.prepare('SELECT id, title, status, output_path FROM videos ORDER BY id').all();
console.log(videos);
console.log(t('cli.restore.done', { n: videos.length }));
