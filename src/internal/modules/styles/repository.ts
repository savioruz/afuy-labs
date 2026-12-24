import { all, count, get, run } from '../../shared/db.ts';
import type { StyleMetadata } from './dto.ts';
import type { Style, StyleListItem, StyleOption, StyleVersion } from './model.ts';

const META_COLUMNS = [
  'name',
  'name_cn',
  'category',
  'film',
  'line',
  'uses',
  'needs',
  'requires_image_gen',
  'source_url',
  'license',
  'attribution'
] as const;

export const countStyles = () => count('SELECT COUNT(*) AS n FROM styles');

export const countBundledStyles = () => count("SELECT COUNT(*) AS n FROM styles WHERE origin = 'bundled'");
export function moveCustomSlug(id: number, slug: string) {
  run("UPDATE styles SET slug = ? WHERE id = ? AND origin = 'custom'", slug, id);
}
export function markCustomStyle(id: number, sourceStyleId: number | null, exampleKey: string | null = null) {
  run("UPDATE styles SET origin = 'custom', source_style_id = ?, example_key = ? WHERE id = ?", sourceStyleId, exampleKey, id);
}
export function findExampleStyle(key: string) {
  return get<Style>(
    'SELECT id, slug, name, name_cn, category, film, line, uses, needs, requires_image_gen, source_url, license, attribution, synced_at, origin, source_style_id, example_key FROM styles WHERE example_key = ?',
    key
  );
}

export function findStyle(id: number) {
  return get<Style>(
    'SELECT id, slug, name, name_cn, category, film, line, uses, needs, requires_image_gen, source_url, license, attribution, synced_at, origin, source_style_id, example_key FROM styles WHERE id = ?',
    id
  );
}

export function findStyleBySlug(slug: string) {
  return get<Style>(
    'SELECT id, slug, name, name_cn, category, film, line, uses, needs, requires_image_gen, source_url, license, attribution, synced_at, origin, source_style_id, example_key FROM styles WHERE slug = ?',
    slug
  );
}

export function listStyles({ q = '', category = '' }: { q?: string; category?: string }) {
  const like = `%${q}%`;
  return all<StyleListItem>(
    `SELECT s.id, s.slug, s.name, s.name_cn, s.category, s.film, s.line, s.uses, s.needs, s.requires_image_gen, s.source_url, s.license, s.attribution, s.synced_at, s.origin, s.source_style_id, s.example_key,
       (SELECT version_no FROM style_versions v WHERE v.style_id = s.id AND v.is_active = 1 LIMIT 1) AS active_version_no,
       (SELECT COUNT(*) FROM style_versions v WHERE v.style_id = s.id) AS version_count
     FROM styles s
     WHERE (s.name LIKE ? OR s.name_cn LIKE ? OR s.slug LIKE ?) AND (? = '' OR s.category = ?)
     ORDER BY s.category, s.name`,
    like,
    like,
    like,
    category,
    category
  );
}

export function listCategories() {
  return all<{ category: string }>(
    `SELECT DISTINCT category FROM styles WHERE category IS NOT NULL AND category != '' ORDER BY category`
  ).map((row) => row.category);
}

/** Styles with an active version, in the order the pickers show them. */
export function listStyleOptions() {
  return all<StyleOption>(
    `SELECT s.id, s.slug, s.name, s.name_cn, s.category, s.requires_image_gen, v.version_no
     FROM styles s JOIN style_versions v ON v.style_id = s.id AND v.is_active = 1
     ORDER BY s.category, s.name`
  );
}

export function insertStyle(meta: StyleMetadata): number {
  return Number(
    run(
      `INSERT INTO styles (slug, ${META_COLUMNS.join(', ')}) VALUES (?, ${META_COLUMNS.map(() => '?').join(', ')})`,
      meta.slug,
      ...META_COLUMNS.map((column) => meta[column])
    ).lastInsertRowid
  );
}

export function saveStyleMetadata(id: number, meta: StyleMetadata) {
  run(
    `UPDATE styles SET ${META_COLUMNS.map((column) => `${column} = ?`).join(', ')}, synced_at = datetime('now') WHERE id = ?`,
    ...META_COLUMNS.map((column) => meta[column]),
    id
  );
}

const VERSION_SELECT = `SELECT v.id, v.style_id, v.version_no, v.content_ref, v.content_hash, v.change_note, v.source_version_id, v.is_active, v.created_at, s.version_no AS source_version_no FROM style_versions v
  LEFT JOIN style_versions s ON s.id = v.source_version_id`;

export function listVersions(styleId: number) {
  return all<StyleVersion>(`${VERSION_SELECT} WHERE v.style_id = ? ORDER BY v.version_no DESC`, styleId);
}

export function findVersion(styleId: number, versionId: number) {
  return get<StyleVersion>(`${VERSION_SELECT} WHERE v.id = ? AND v.style_id = ?`, versionId, styleId);
}

export function findVersionById(versionId: number) {
  return get<StyleVersion>(`${VERSION_SELECT} WHERE v.id = ?`, versionId);
}

export function findLatestVersion(styleId: number) {
  return get<StyleVersion>(`${VERSION_SELECT} WHERE v.style_id = ? ORDER BY v.version_no DESC LIMIT 1`, styleId);
}

/** The version new videos pin: the active one, else the newest. */
export function findActiveVersion(styleId: number) {
  return get<StyleVersion>(`${VERSION_SELECT} WHERE v.style_id = ? ORDER BY v.is_active DESC, v.version_no DESC LIMIT 1`, styleId);
}

export function insertVersion(
  version: Pick<StyleVersion, 'style_id' | 'version_no' | 'content_ref' | 'content_hash' | 'change_note' | 'source_version_id'>
): number {
  return Number(
    run(
      `INSERT INTO style_versions (style_id, version_no, content_ref, content_hash, change_note, source_version_id) VALUES (?, ?, ?, ?, ?, ?)`,
      version.style_id,
      version.version_no,
      version.content_ref,
      version.content_hash,
      version.change_note,
      version.source_version_id
    ).lastInsertRowid
  );
}

export function setActiveVersion(styleId: number, versionId: number) {
  run('UPDATE style_versions SET is_active = (id = ?) WHERE style_id = ?', versionId, styleId);
}
