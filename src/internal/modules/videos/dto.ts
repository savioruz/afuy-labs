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
  nicheId: string;
  newNiche: string;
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
  nicheId: number | null;
  newNiche: string | null;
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
    nicheId: text('nicheId'),
    newNiche: text('newNiche'),
    topicId: text('topicId')
  };
}

export function parseCreateVideo(values: VideoFormValues, music: FormDataEntryValue | null): CreateVideoInput {
  if (values.title.length < 3 || values.title.length > 120) throw new Error('Judul 3–120 karakter.');
  if (values.brief.length < 10) throw new Error('Brief minimal 10 karakter.');
  const duration = Number(values.duration);
  if (!Number.isFinite(duration) || duration < 5 || duration > 600) throw new Error('Durasi harus 5–600 detik.');
  const file = music instanceof File && music.size > 0 ? music : null;
  if (file && !MUSIC_TYPES.test(file.name)) throw new Error('Musik harus mp3, wav, m4a, flac, atau ogg.');
  if (file && file.size > MUSIC_MAX) throw new Error('Berkas musik maksimal 25 MB.');
  return {
    title: values.title,
    brief: values.brief,
    styleId: Number(values.styleId),
    presetId: Number(values.presetId),
    duration,
    language: values.language,
    voice: values.voice || null,
    reviewMode: values.reviewMode,
    nicheId: Number(values.nicheId) || null,
    newNiche: values.newNiche || null,
    topicId: Number(values.topicId) || null,
    music: file
  };
}
