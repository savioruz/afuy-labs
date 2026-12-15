import { AppError } from '../../shared/errors.ts';

export type PhotoSource = 'user' | 'web';
export type PhotoFormRow = { id: string; url: string; caption: string };

/** The create form, trimmed but not yet validated; echoed back when a field is wrong. */
export interface VideoFormValues {
  title: string;
  brief: string;
  styleId: string;
  presetId: string;
  duration: string;
  language: string;
  voice: string;
  reviewMode: boolean;
  watermark: boolean;
  nicheId: string;
  topicId: string;
  photoSource: string;
  photos: PhotoFormRow[];
}

export interface PhotoInput {
  file: File | null;
  url: string;
  caption: string;
}

export interface CreateVideoInput {
  title: string;
  brief: string;
  styleId: number;
  presetId: number;
  duration: number;
  language: string;
  voice: string | null;
  reviewMode: boolean;
  watermark: boolean;
  nicheId: number | null;
  topicId: number | null;
  photoSource: PhotoSource;
  photos: PhotoInput[];
  music: File | null;
}

const MUSIC_TYPES = /\.(mp3|wav|m4a|flac|ogg)$/i;
const MUSIC_MAX = 25 * 1024 * 1024;

export const PHOTO_MAX = 6;
const PHOTO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** Photo rows in the order the form rendered them; names carry the row id, e.g. photoUrl_3. */
function readPhotoRows(form: FormData): (PhotoFormRow & { file: File | null })[] {
  const ids = new Set<number>();
  for (const key of form.keys()) {
    const match = /^photo(?:File|Url|Caption)_(\d+)$/.exec(key);
    if (match) ids.add(Number(match[1]));
  }
  return [...ids].sort((a, b) => a - b).map((id) => {
    const file = form.get(`photoFile_${id}`);
    return {
      id: String(id),
      url: String(form.get(`photoUrl_${id}`) ?? '').trim(),
      caption: String(form.get(`photoCaption_${id}`) ?? '').trim().slice(0, 160),
      file: file instanceof File && file.size > 0 ? file : null
    };
  });
}

export function photoExtension(file: File): string | null {
  return PHOTO_TYPES[file.type] ?? null;
}

export function readVideoForm(form: FormData): VideoFormValues {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  return {
    title: text('title'),
    brief: text('brief'),
    styleId: text('styleId'),
    presetId: text('presetId'),
    duration: text('duration') || '30',
    language: text('language') || 'id',
    voice: text('voice'),
    reviewMode: form.get('reviewMode') === 'on',
    watermark: form.get('watermark') === 'on',
    nicheId: text('nicheId'),
    topicId: text('topicId'),
    photoSource: text('photoSource') === 'user' ? 'user' : 'web',
    photos: readPhotoRows(form).map(({ id, url, caption }) => ({ id, url, caption }))
  };
}

export function parseCreateVideo(values: VideoFormValues, form: FormData): CreateVideoInput {
  if (values.title.length < 3 || values.title.length > 120) throw new AppError('errors.video.titleLength');
  if (values.brief.length < 10) throw new AppError('errors.video.briefMin');
  const duration = Number(values.duration);
  if (!Number.isFinite(duration) || duration < 5 || duration > 600) throw new AppError('errors.video.duration');
  const music = form.get('music');
  const file = music instanceof File && music.size > 0 ? music : null;
  if (file && !MUSIC_TYPES.test(file.name)) throw new AppError('errors.video.musicType');
  if (file && file.size > MUSIC_MAX) throw new AppError('errors.video.musicMax');

  const photoSource: PhotoSource = values.photoSource === 'user' ? 'user' : 'web';
  const photos: PhotoInput[] = [];
  for (const row of readPhotoRows(form)) {
    if (row.file) {
      if (!photoExtension(row.file)) throw new AppError('errors.video.photoType');
      if (row.file.size > PHOTO_MAX_BYTES) throw new AppError('errors.video.photoSize', { mb: PHOTO_MAX_BYTES / 1024 / 1024 });
      photos.push({ file: row.file, url: '', caption: row.caption });
    } else if (row.url) {
      if (!URL.canParse(row.url) || !/^https?:\/\//.test(row.url)) throw new AppError('errors.video.photoUrl', { n: photos.length + 1 });
      photos.push({ file: null, url: row.url, caption: row.caption });
    }
  }
  if (photos.length > PHOTO_MAX) throw new AppError('errors.video.photosMax', { max: PHOTO_MAX });
  if (photoSource === 'user' && !photos.length) throw new AppError('errors.video.photosRequired');
  return {
    title: values.title,
    brief: values.brief,
    styleId: Number(values.styleId),
    presetId: Number(values.presetId),
    duration,
    language: values.language,
    voice: values.voice || null,
    reviewMode: values.reviewMode,
    watermark: values.watermark,
    nicheId: Number(values.nicheId) || null,
    topicId: Number(values.topicId) || null,
    photoSource,
    photos,
    music: file
  };
}
