import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, jobDir, toDataRef, videoDir } from '../../shared/config.ts';
import { AppError, messageOf } from '../../shared/errors.ts';
import { parseJson } from '../../shared/json.ts';
import { findCharacter } from '../characters/service.ts';
import {
  cancelVideoJobs,
  enqueue,
  findActiveJob,
  findStats,
  listStages,
  listVideoJobs,
  requeueJob,
  resumeAwaitingReview
} from '../jobs/repository.ts';
import { findNiche, saveTopicStatus } from '../niches/repository.ts';
import { findPreset } from '../presets/repository.ts';
import { findActiveVersion } from '../styles/repository.ts';
import type { Timeline } from '../timeline/model.ts';
import { analyzeSong } from '../audio/analysis.ts';
import { getSettings } from '../settings/repository.ts';
import { photoExtension, type CreateMusicInput, type CreateVideoInput, type PhotoInput } from './dto.ts';
import { getImage } from '../research/http.ts';
import { imageSize } from '../render/service.ts';
import type { Source, Video } from './model.ts';
import {
  deleteVideo,
  findSong,
  findVideo,
  insertAsset,
  insertPhoto,
  insertSong,
  insertVideo,
  listAssets,
  listVideoPhotos,
  saveReview,
  saveVideoSettings,
  setVideoStatus
} from './repository.ts';

/** Resolve a character to the immutable version used by this video. */
function characterVersionId(id: number | null | undefined): number | null {
  if (id == null) return null;
  const character = Number.isSafeInteger(id) && id > 0 ? findCharacter(id) : undefined;
  if (!character) throw new AppError('errors.generic');
  return character.version_id;
}

/** Store a new video, queue its first job and return its id. */
export async function createVideo(input: CreateVideoInput): Promise<number> {
  const preset = findPreset(input.presetId);
  if (!preset?.enabled) throw new AppError('errors.video.presetInvalid');
  const version = findActiveVersion(input.styleId);
  if (!version) throw new AppError('errors.video.styleInvalid');
  const niche = input.nicheId ? findNiche(input.nicheId) : null;
  if (input.nicheId && !niche) throw new AppError('errors.niche.notFound');
  if (niche?.illustration_only && input.photos.length) throw new AppError('errors.video.illustrationOnlyPhotos');
  const characterVersion = characterVersionId(input.characterId);
  const music = input.music ? await storeMusic(input.music) : null;
  let photos: StoredPhoto[];
  try {
    photos = await storePhotos(input.photos);
  } catch (error) {
    if (music) fs.rmSync(path.join(config.dataDir, music), { force: true });
    throw error;
  }
  const videoId = insertVideo({
    styleVersionId: version.id,
    characterVersionId: characterVersion,
    presetId: preset.id,
    title: input.title,
    brief: input.brief,
    nicheId: input.nicheId,
    topicId: input.topicId,
    settings: {
      language: input.language,
      duration_s: input.duration,
      review_mode: input.reviewMode,
      watermark: input.watermark,
      photo_source: input.photoSource,
      voice: input.voice,
      music,
      feedback: null
    }
  });
  if (music) insertAsset(videoId, { kind: 'music', path: music });
  photos.forEach((photo, position) => insertPhoto({ video_id: videoId, position, ...photo }));
  if (input.topicId) saveTopicStatus(input.topicId, 'used');
  enqueue('produce', { videoId }, videoId);
  return videoId;
}

/** Smaller photos turn to mush when cropped to a 1080 px wide frame. */
const PHOTO_MIN_SIDE = 200;

interface StoredPhoto {
  path: string;
  caption: string | null;
  source: 'upload' | 'link';
}

/** Save photos locally at creation: links expire, and the film needs them after a retry. */
async function storePhotos(photos: PhotoInput[]): Promise<StoredPhoto[]> {
  const dir = path.join(config.dataDir, 'uploads', 'photos');
  if (photos.length) fs.mkdirSync(dir, { recursive: true });
  const stored: StoredPhoto[] = [];
  try {
    for (const [index, photo] of photos.entries()) {
      const n = index + 1;
      let bytes: Buffer;
      let ext: string;
      if (photo.file) {
        bytes = Buffer.from(await photo.file.arrayBuffer());
        ext = photoExtension(photo.file) ?? 'png';
      } else {
        try {
          ({ bytes, ext } = await getImage(photo.url));
        } catch (error) {
          throw new AppError('errors.video.photoDownload', { n, reason: messageOf(error) });
        }
      }
      const file = path.join(dir, `${crypto.randomUUID()}.${ext}`);
      fs.writeFileSync(file, bytes);
      const size = imageSize(file);
      if (!size || Math.min(size.width, size.height) < PHOTO_MIN_SIDE) {
        fs.rmSync(file, { force: true });
        throw new AppError('errors.video.photoInvalid', { n });
      }
      stored.push({ path: toDataRef(file), caption: photo.caption || null, source: photo.file ? 'upload' : 'link' });
    }
    return stored;
  } catch (error) {
    for (const photo of stored) fs.rmSync(path.join(config.dataDir, photo.path), { force: true });
    throw error;
  }
}

/** Store a music short: no narration; the song file is kept only for analysis and studio preview. */
export async function createMusicVideo(input: CreateMusicInput): Promise<number> {
  const preset = findPreset(input.presetId);
  if (!preset?.enabled) throw new AppError('errors.video.presetInvalid');
  const version = findActiveVersion(input.styleId);
  if (!version) throw new AppError('errors.video.styleInvalid');
  const niche = input.nicheId ? findNiche(input.nicheId) : null;
  if (input.nicheId && !niche) throw new AppError('errors.niche.notFound');
  if (niche?.illustration_only && input.photos.length) throw new AppError('errors.video.illustrationOnlyPhotos');
  const characterVersion = characterVersionId(input.characterId);
  const settings = getSettings();

  let songFile: string | null = null;
  let songDuration: number | null = null;
  let bpm: number | null = null;
  if (input.file) {
    songFile = await storeSong(input.file);
    try {
      const analysis = analyzeSong(path.join(config.dataDir, songFile));
      if (!analysis.duration) throw new AppError('errors.video.musicUnreadable');
      songDuration = analysis.duration;
      bpm = analysis.bpm;
    } catch (error) {
      fs.rmSync(path.join(config.dataDir, songFile), { force: true });
      throw error;
    }
  }
  const duration = input.duration ?? (songDuration ? Math.min(Math.round(songDuration * 10) / 10, settings.music_max_duration) : null);
  if (duration === null) throw new AppError('errors.video.musicDurationRequired');
  if (!Number.isFinite(duration) || duration < 3 || duration > 600) throw new AppError('errors.video.musicDuration');

  let photos: StoredPhoto[] = [];
  try {
    photos = await storePhotos(input.photos);
  } catch (error) {
    if (songFile) fs.rmSync(path.join(config.dataDir, songFile), { force: true });
    throw error;
  }
  const title = `${input.song} — ${input.artist}`.slice(0, 120);
  const videoId = insertVideo({
    kind: 'music',
    styleVersionId: version.id,
    characterVersionId: characterVersion,
    presetId: preset.id,
    title,
    brief: input.topic || title,
    nicheId: input.nicheId,
    topicId: null,
    settings: {
      language: settings.default_language,
      duration_s: duration,
      review_mode: input.reviewMode,
      watermark: input.watermark,
      photo_source: input.photoSource,
      voice: null,
      music: null,
      feedback: null,
      actual_duration: duration
    }
  });
  insertSong({
    video_id: videoId,
    title: input.song,
    artist: input.artist,
    file: songFile,
    duration_s: duration,
    song_duration_s: songDuration,
    bpm,
    sync_beats: input.syncBeats && songFile !== null ? 1 : 0,
    mood: input.mood,
    topic: input.topic,
    source_link: input.sourceLink
  });
  photos.forEach((photo, position) => insertPhoto({ video_id: videoId, position, ...photo }));
  enqueue('produce', { videoId }, videoId);
  return videoId;
}

async function storeSong(file: File): Promise<string> {
  const target = path.join(config.dataDir, 'uploads', 'songs', `${crypto.randomUUID()}${path.extname(file.name).toLowerCase() || '.mp3'}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return toDataRef(target);
}

async function storeMusic(file: File): Promise<string> {
  const target = path.join(config.dataDir, 'music', `${crypto.randomUUID()}${path.extname(file.name).toLowerCase()}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return toDataRef(target);
}

export function requireVideo(id: number): Video {
  const video = findVideo(id);
  if (!video) throw new AppError('errors.video.notFound');
  return video;
}

/** Approve the storyboard: the paused job continues with narration and render. */
export function approveStoryboard(id: number) {
  const job = findActiveJob(requireVideo(id).id);
  if (job?.status !== 'awaiting_review') throw new AppError('errors.video.noAwaiting');
  resumeAwaitingReview(job.id);
  setVideoStatus(id, 'queued');
}

export function approveVideo(id: number): Video {
  const video = requireVideo(id);
  if (video.status !== 'ready_for_review') throw new AppError('errors.video.notReady');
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
  if (!text) throw new AppError('errors.video.noteEmpty');
  const video = requireVideo(id);
  cancelVideoJobs(id);
  saveVideoSettings(id, { ...video.settings, feedback: text });
  saveReview(id, 'queued', text);
  enqueue('produce', { videoId: id, feedback: text }, id);
}

/** Retry with a fresh job; the pinned style version stays the same. */
export function retryVideo(id: number) {
  if (!['failed', 'cancelled', 'changes_requested'].includes(requireVideo(id).status)) throw new AppError('errors.video.cannotRetry');
  cancelVideoJobs(id);
  setVideoStatus(id, 'queued');
  enqueue('produce', { videoId: id }, id);
}

/** Requeue one failed job of this video; its finished stages are reused. */
export function retryVideoJob(id: number, jobId: number) {
  if (!requeueJob(jobId)) throw new AppError('errors.video.jobNotFailed');
  setVideoStatus(id, 'queued');
}

export function cancelVideo(id: number) {
  requireVideo(id);
  cancelVideoJobs(id);
  setVideoStatus(id, 'cancelled');
}

export function destroyVideo(id: number) {
  requireVideo(id);
  if (findActiveJob(id)) throw new AppError('errors.video.activeJob');
  const song = findSong(id);
  if (song?.file) fs.rmSync(path.join(config.dataDir, song.file), { force: true });
  for (const photo of listVideoPhotos(id)) fs.rmSync(path.join(config.dataDir, photo.path), { force: true });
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
    photos: listVideoPhotos(id),
    song: findSong(id) ?? null,
    sources: sources ? readJsonFile<Source[]>(path.join(config.dataDir, sources.path), []).slice(0, 30) : [],
    previews: workspace
      ? listPreviews(path.join(workspace, 'preview')).map((file) => ({ file, url: `/files/jobs/${latest.id}/preview/${file}` }))
      : [],
    timeline: workspace ? readJsonFile<Timeline | null>(path.join(workspace, 'out', 'timeline.json'), null) : null,
    active: findActiveJob(id) ?? null,
    polling: ['queued', 'running', 'awaiting_review'].includes(video.status)
  };
}

/** Storyboard stills (`t_<seconds>.jpg`) in film order. */
export function listPreviews(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const second = (file: string) => Number.parseFloat(file.slice(2));
  return fs
    .readdirSync(dir)
    .filter((file) => /^t_[\d.]+\.jpg$/.test(file))
    .sort((a, b) => second(a) - second(b));
}

function readJsonFile<T>(file: string, fallback: T): T {
  return fs.existsSync(file) ? parseJson(fs.readFileSync(file, 'utf8'), fallback) : fallback;
}
