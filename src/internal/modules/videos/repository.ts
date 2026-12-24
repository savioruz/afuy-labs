// Videos: a brief pinned to one immutable style version, its settings, and a review state.
import { all, count, get, run } from '../../shared/db.ts';
import { parseJson } from '../../shared/json.ts';
import type { Video, VideoAsset, VideoKind, VideoPhoto, VideoRow, VideoSettings, VideoSong, VideoStatus } from './model.ts';

const VIDEO_SELECT = `
  SELECT v.id, v.style_version_id, v.preset_id, v.title, v.brief, v.settings, v.status, v.output_path, v.poster_path, v.review_note, v.error_safe, v.created_at, v.updated_at, v.niche_id, v.topic_id, v.kind, v.character_version_id, sv.version_no AS style_version_no, sv.content_ref, s.id AS style_id, s.slug AS style_slug,
         s.name AS style_name, s.category AS style_category, s.requires_image_gen,
         n.name AS niche_name, t.topic AS source_topic, p.name AS preset_name, p.width, p.height, p.fps,
         (SELECT j.cost_estimate FROM jobs j WHERE j.video_id = v.id ORDER BY j.id DESC LIMIT 1) AS cost_estimate
  FROM videos v
  JOIN style_versions sv ON sv.id = v.style_version_id
  JOIN styles s ON s.id = sv.style_id
  LEFT JOIN niches n ON n.id = v.niche_id
  LEFT JOIN niche_topics t ON t.id = v.topic_id
  LEFT JOIN platform_presets p ON p.id = v.preset_id`;

const SETTING_DEFAULTS: VideoSettings = {
  language: 'id',
  duration_s: 30,
  review_mode: true,
  watermark: true,
  photo_source: 'web',
  voice: null,
  music: null,
  feedback: null
};

function toVideo(row: VideoRow): Video {
  return { ...row, settings: { ...SETTING_DEFAULTS, ...parseJson<Partial<VideoSettings>>(row.settings, {}) } };
}

export interface NewVideo {
  kind?: VideoKind;
  styleVersionId: number;
  characterVersionId?: number | null;
  presetId: number;
  title: string;
  brief: string;
  settings: VideoSettings;
  nicheId: number | null;
  topicId: number | null;
}

export function insertVideo(video: NewVideo): number {
  return Number(
    run(
      `INSERT INTO videos (kind, style_version_id, preset_id, title, brief, settings, status, niche_id, topic_id, character_version_id)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)`,
      video.kind ?? 'narrated',
      video.styleVersionId,
      video.presetId,
      video.title,
      video.brief,
      JSON.stringify(video.settings),
      video.nicheId,
      video.topicId,
      video.characterVersionId ?? null
    ).lastInsertRowid
  );
}

export function listVideos({ status = null, q = '', limit = 100 }: { status?: string | null; q?: string; limit?: number } = {}): Video[] {
  const like = `%${q}%`;
  return all<VideoRow>(
    `${VIDEO_SELECT} WHERE (? IS NULL OR v.status = ?) AND (v.title LIKE ? OR v.brief LIKE ?) ORDER BY v.id DESC LIMIT ?`,
    status,
    status,
    like,
    like,
    limit
  ).map(toVideo);
}

export function findVideo(id: number): Video | null {
  const row = get<VideoRow>(`${VIDEO_SELECT} WHERE v.id = ?`, id);
  return row ? toVideo(row) : null;
}

export function countByStatus(): Partial<Record<VideoStatus, number>> {
  return Object.fromEntries(
    all<{ status: VideoStatus; n: number }>('SELECT status, COUNT(*) AS n FROM videos GROUP BY status').map((row) => [row.status, row.n])
  );
}

export const countVideos = () => count('SELECT COUNT(*) AS n FROM videos');

export function setVideoStatus(id: number, status: VideoStatus, errorSafe: string | null = null) {
  run(`UPDATE videos SET status = ?, error_safe = ?, updated_at = datetime('now') WHERE id = ?`, status, errorSafe, id);
}

export function saveReview(id: number, status: VideoStatus, note: string | null = null) {
  run(`UPDATE videos SET status = ?, review_note = ?, error_safe = NULL, updated_at = datetime('now') WHERE id = ?`, status, note, id);
}

export function saveVideoSettings(id: number, settings: VideoSettings) {
  run('UPDATE videos SET settings = ? WHERE id = ?', JSON.stringify(settings), id);
}

/** Publish a finished film: its files replace those of the previous render. */
export function saveOutput(id: number, assets: Pick<VideoAsset, 'kind' | 'path'>[]) {
  const pathOf = (kind: VideoAsset['kind']) => assets.find((asset) => asset.kind === kind)?.path ?? null;
  run(`DELETE FROM assets WHERE video_id = ? AND kind != 'music'`, id);
  for (const asset of assets) insertAsset(id, asset);
  run(
    `UPDATE videos SET status = 'ready_for_review', output_path = ?, poster_path = ?, error_safe = NULL, updated_at = datetime('now') WHERE id = ?`,
    pathOf('final'),
    pathOf('poster'),
    id
  );
}

export function insertAsset(videoId: number, { kind, path }: Pick<VideoAsset, 'kind' | 'path'>) {
  run('INSERT INTO assets (video_id, kind, path) VALUES (?, ?, ?)', videoId, kind, path);
}

export function listAssets(videoId: number) {
  return all<VideoAsset>('SELECT id, video_id, kind, path, hash, created_at FROM assets WHERE video_id = ? ORDER BY id', videoId);
}

export function insertPhoto(photo: Omit<VideoPhoto, 'id' | 'created_at'>) {
  run(
    'INSERT INTO video_photos (video_id, position, path, caption, source) VALUES (?, ?, ?, ?, ?)',
    photo.video_id,
    photo.position,
    photo.path,
    photo.caption,
    photo.source
  );
}

export function listVideoPhotos(videoId: number) {
  return all<Omit<VideoPhoto, 'created_at'>>(
    'SELECT id, video_id, position, path, caption, source FROM video_photos WHERE video_id = ? ORDER BY position, id',
    videoId
  );
}

export function insertSong(song: VideoSong) {
  run(
    'INSERT INTO video_songs (video_id, title, artist, file, duration_s, song_duration_s, bpm, sync_beats, mood, topic, source_link) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    song.video_id,
    song.title,
    song.artist,
    song.file,
    song.duration_s,
    song.song_duration_s,
    song.bpm,
    song.sync_beats,
    song.mood,
    song.topic,
    song.source_link
  );
}

export function findSong(videoId: number) {
  return get<VideoSong>(
    'SELECT video_id, title, artist, file, duration_s, song_duration_s, bpm, sync_beats, mood, topic, source_link, created_at FROM video_songs WHERE video_id = ?',
    videoId
  );
}

export function deleteVideo(id: number) {
  run('DELETE FROM videos WHERE id = ?', id);
}
