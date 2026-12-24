import { AppError } from '../../shared/errors.ts';

export interface NicheInput {
  name: string;
  handle: string | null;
  description: string;
  audience: string | null;
  presetIds: number[];
  illustration_only: boolean;
}

/** What a classifier decides about one topic. */
export interface Classification {
  nicheId: number | null;
  confidence: number;
  reason: string | null;
  classifier: string;
}

const LOGO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export interface LogoChange {
  upload: { file: File; ext: string } | null;
  remove: boolean;
}

const HANDLE = /^[A-Za-z0-9._]{2,30}$/;
const ABOUT_MIN = 20;
const ABOUT_MAX = 600;
const MAX_TOPICS = 50;
/** List markers people paste along with their topics. */
const BULLET = /^(?:[-*•]\s+|\d+[.)]\s+)/;

export function parseNiche(form: FormData): NicheInput {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  const name = text('name');
  if (name.length < 2 || name.length > 60) throw new AppError('errors.niche.nameLength');
  const handle = text('handle').replace(/^@+/, '');
  if (handle && !HANDLE.test(handle)) throw new AppError('errors.niche.handle');
  const description = text('description');
  if (description.length < ABOUT_MIN || description.length > ABOUT_MAX) throw new AppError('errors.niche.aboutLength');
  const presetIds = [...new Set(form.getAll('platforms').map(Number))].filter((id) => Number.isInteger(id) && id > 0);
  if (!presetIds.length) throw new AppError('errors.niche.platforms');
  return {
    name,
    handle: handle ? `@${handle}` : null,
    description,
    audience: text('audience').slice(0, 200) || null,
    presetIds,
    illustration_only: form.get('illustrationOnly') === 'on'
  };
}

/** A new logo replaces the old one; SVG is refused because it can carry script. */
export function parseLogo(form: FormData): LogoChange {
  const value = form.get('logo');
  const file = value instanceof File && value.size > 0 ? value : null;
  if (!file) return { upload: null, remove: form.get('removeLogo') === 'on' };
  const ext = LOGO_TYPES[file.type];
  if (!ext) throw new AppError('errors.niche.logoType');
  if (file.size > LOGO_MAX_BYTES) throw new AppError('errors.niche.logoSize');
  return { upload: { file, ext }, remove: false };
}

/** One topic per line; blank lines, list markers and repeats are dropped. */
export function parseTopics(value: unknown): string[] {
  const topics = [
    ...new Set(
      String(value ?? '')
        .split('\n')
        .map((line) => line.trim().replace(BULLET, '').trim())
    )
  ].filter(Boolean);
  if (!topics.length) throw new AppError('errors.topic.empty');
  if (topics.length > MAX_TOPICS) throw new AppError('errors.topic.tooMany', { max: MAX_TOPICS });
  const wrong = topics.find((topic) => topic.length < 3 || topic.length > 200);
  if (wrong) throw new AppError('errors.topic.length', { topic: wrong.slice(0, 60) });
  return topics;
}
