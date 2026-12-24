import { AppError } from '../../shared/errors.ts';
import type { Style } from './model.ts';

/** Where the studio's copy of the library comes from; style pages link their files there. */
const LIB_SOURCE = 'https://github.com/savioruz/lemo-opuscar';

/** The library's style.json, as far as the studio reads it. */
export interface LibraryStyleMeta {
  en?: string;
  cn?: string;
  category_en?: string;
  film?: string;
  line?: string;
  uses?: string[];
  needs?: string[];
}

export type StyleMetadata = Pick<
  Style,
  | 'slug'
  | 'name'
  | 'name_cn'
  | 'category'
  | 'film'
  | 'line'
  | 'uses'
  | 'needs'
  | 'requires_image_gen'
  | 'source_url'
  | 'license'
  | 'attribution'
>;

export function toStyleMetadata(slug: string, meta: LibraryStyleMeta, commit: string | null): StyleMetadata {
  return {
    slug,
    name: meta.en ?? slug,
    name_cn: meta.cn ?? null,
    category: meta.category_en ?? null,
    film: meta.film ?? null,
    line: meta.line ?? null,
    uses: JSON.stringify(meta.uses ?? []),
    needs: JSON.stringify(meta.needs ?? []),
    requires_image_gen: meta.needs?.includes('image-generation') ? 1 : 0,
    source_url: `${LIB_SOURCE}/tree/${commit ?? 'main'}/styles/${slug}`,
    license: 'CC BY-NC 4.0',
    attribution: 'Lemo-Opuscar by Lemomo (LemoLab)'
  };
}

export function parseVersionForm(form: FormData): { content: string; note: string } {
  const content = String(form.get('content') ?? '');
  const note = String(form.get('note') ?? '').trim();
  if (content.trim().length < 10) throw new AppError('errors.style.contentShort');
  if (!note) throw new AppError('errors.style.noteEmpty');
  return { content, note };
}

export function parseStyleForm(form: FormData, slug: string): StyleMetadata {
  const text = (name: string) => String(form.get(name) ?? '').trim();
  const name = text('name');
  if (!name) throw new AppError('styles.custom.nameRequired');
  const needs = text('needs')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return {
    slug,
    name,
    name_cn: text('name_cn') || null,
    category: text('category') || null,
    film: text('film') || null,
    line: text('line') || null,
    uses: JSON.stringify(
      text('uses')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
    ),
    needs: JSON.stringify(needs),
    requires_image_gen: needs.includes('image-generation') ? 1 : 0,
    source_url: text('source_url') || null,
    license: text('license') || null,
    attribution: text('attribution') || null
  };
}
