import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, jobDir, toDataRef, videoDir } from '../../shared/config.ts';
import { parseJson } from '../../shared/json.ts';
import { cancelVideoJobs, enqueue, findActiveJob, findStats, listStages, listVideoJobs, requeueJob, resumeAwaitingReview } from '../jobs/repository.ts';
import { saveTopicStatus } from '../niches/repository.ts';
import { resolveNiche } from '../niches/service.ts';
import { findPreset } from '../presets/repository.ts';
import { findActiveVersion } from '../styles/repository.ts';
import type { Timeline } from '../timeline/model.ts';
import type { CreateVideoInput } from './dto.ts';
import type { Source, Video } from './model.ts';
import { deleteVideo, findVideo, insertAsset, insertVideo, listAssets, saveReview, saveVideoSettings, setVideoStatus } from './repository.ts';

/** Store a new video, queue its first job and return its id. */
export async function createVideo(input: CreateVideoInput): Promise<number> {
  const preset = findPreset(input.presetId);
  if (!preset?.enabled) throw new Error('Preset platform tidak valid.');
  const version = findActiveVersion(input.styleId);
  if (!version) throw new Error('Style tidak valid atau belum punya versi. Sinkronkan library lebih dulu.');
  const music = input.music ? await storeMusic(input.music) : null;
  const videoId = insertVideo({
    styleVersionId: version.id,
    presetId: preset.id,
    title: input.title,
    brief: input.brief,
    nicheId: input.nicheId ?? (input.newNiche ? resolveNiche(input.newNiche) : null),
    topicId: input.topicId,
    settings: {
      language: input.language,
      duration_s: input.duration,
      review_mode: input.reviewMode,
      voice: input.voice,
      music,
      feedback: null
    }
  });
  if (music) insertAsset(videoId, { kind: 'music', path: music });
  if (input.topicId) saveTopicStatus(input.topicId, 'used');
  enqueue('produce', { videoId }, videoId);
  return videoId;
}

async function storeMusic(file: File): Promise<string> {
  const target = path.join(config.dataDir, 'music', `${crypto.randomUUID()}${path.extname(file.name).toLowerCase()}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return toDataRef(target);
}

export function requireVideo(id: number): Video {
  const video = findVideo(id);
  if (!video) throw new Error('Video tidak ditemukan.');
  return video;
}

/** Approve the storyboard: the paused job continues with narration and render. */
export function approveStoryboard(id: number) {
  const job = findActiveJob(requireVideo(id).id);
  if (job?.status !== 'awaiting_review') throw new Error('Tidak ada job yang menunggu review.');
  resumeAwaitingReview(job.id);
  setVideoStatus(id, 'queued');
}

export function approveVideo(id: number): Video {
  const video = requireVideo(id);
  if (video.status !== 'ready_for_review') throw new Error('Video belum siap ditinjau.');
  saveReview(id, 'approved');
  return video;
}

export function archiveVideo(id: number) {
  requireVideo(id);
  saveReview(id, 'archived');
}

/** Record the note and start a new authoring pass that reads it. */
export function requestChanges(id: number, note: string) {
  const text = note.trim();
  if (!text) throw new Error('Tulis catatan perubahan.');
  const video = requireVideo(id);
  cancelVideoJobs(id);
  saveVideoSettings(id, { ...video.settings, feedback: text });
  saveReview(id, 'queued', text);
  enqueue('produce', { videoId: id, feedback: text }, id);
}

/** Retry with a fresh job; the pinned style version stays the same. */
export function retryVideo(id: number) {
  if (!['failed', 'cancelled', 'changes_requested'].includes(requireVideo(id).status)) throw new Error('Video ini tidak bisa di-retry.');
  cancelVideoJobs(id);
  setVideoStatus(id, 'queued');
  enqueue('produce', { videoId: id }, id);
}

/** Requeue one failed job of this video; its finished stages are reused. */
export function retryVideoJob(id: number, jobId: number) {
  if (!requeueJob(jobId)) throw new Error('Job tidak dalam status gagal/dibatalkan.');
  setVideoStatus(id, 'queued');
}

export function cancelVideo(id: number) {
  requireVideo(id);
  cancelVideoJobs(id);
  setVideoStatus(id, 'cancelled');
}

export function destroyVideo(id: number) {
  requireVideo(id);
  if (findActiveJob(id)) throw new Error('Batalkan job aktif dulu sebelum menghapus.');
  for (const job of listVideoJobs(id)) fs.rmSync(jobDir(job.id), { recursive: true, force: true });
  fs.rmSync(videoDir(id), { recursive: true, force: true });
  deleteVideo(id);
}

/** Everything the video page shows, or null when the video does not exist. */
export function videoDetail(id: number) {
  const video = findVideo(id);
  if (!video) return null;
  const jobs = listVideoJobs(id);
  const latest = jobs[0] ?? null;
  const workspace = latest ? jobDir(latest.id) : null;
  const assets = listAssets(id);
  const sources = assets.find((asset) => asset.kind === 'sources');
  return {
    video,
    jobs,
    latest,
    stats: latest ? (findStats(latest.id) ?? null) : null,
    stages: latest ? listStages(latest.id) : [],
    assets,
    sources: sources ? readJsonFile<Source[]>(path.join(config.dataDir, sources.path), []).slice(0, 30) : [],
    previews: workspace ? listPreviews(path.join(workspace, 'preview')).map((file) => ({ file, url: `/files/jobs/${latest.id}/preview/${file}` })) : [],
    timeline: workspace ? readJsonFile<Timeline | null>(path.join(workspace, 'out', 'timeline.json'), null) : null,
    active: findActiveJob(id) ?? null,
    polling: ['queued', 'running', 'awaiting_review'].includes(video.status)
  };
}

/** Storyboard stills (`t_<seconds>.jpg`) in film order. */
export function listPreviews(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const second = (file: string) => Number.parseFloat(file.slice(2));
  return fs.readdirSync(dir).filter((file) => /^t_[\d.]+\.jpg$/.test(file)).sort((a, b) => second(a) - second(b));
}

function readJsonFile<T>(file: string, fallback: T): T {
  return fs.existsSync(file) ? parseJson(fs.readFileSync(file, 'utf8'), fallback) : fallback;
}
