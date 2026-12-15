import { AppError } from '../../shared/errors.ts';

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
  music: File | null;
}

const MUSIC_TYPES = /\.(mp3|wav|m4a|flac|ogg)$/i;
const MUSIC_MAX = 25 * 1024 * 1024;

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
    topicId: text('topicId')
  };
}

export function parseCreateVideo(values: VideoFormValues, music: FormDataEntryValue | null): CreateVideoInput {
  if (values.title.length < 3 || values.title.length > 120) throw new AppError('errors.video.titleLength');
  if (values.brief.length < 10) throw new AppError('errors.video.briefMin');
  const duration = Number(values.duration);
  if (!Number.isFinite(duration) || duration < 5 || duration > 600) throw new AppError('errors.video.duration');
  const file = music instanceof File && music.size > 0 ? music : null;
  if (file && !MUSIC_TYPES.test(file.name)) throw new AppError('errors.video.musicType');
  if (file && file.size > MUSIC_MAX) throw new AppError('errors.video.musicMax');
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
    music: file
  };
}
