// Style library: metadata synced from the pinned Lemo-Opuscar bundle, content kept
// as immutable, numbered snapshots. Jobs pin a version id, never a mutable file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, paths, toDataRef } from '../../shared/config.ts';
import { tx } from '../../shared/db.ts';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { parseStyleForm, toStyleMetadata, type LibraryStyleMeta } from './dto.ts';
import type { DiffLine, LibraryInfo, StyleVersion } from './model.ts';
import {
  findActiveVersion,
  findExampleStyle,
  findLatestVersion,
  findStyle,
  findStyleBySlug,
  findVersion,
  insertStyle,
  insertVersion,
  listVersions,
  markCustomStyle,
  moveCustomSlug,
  saveStyleMetadata,
  setActiveVersion
} from './repository.ts';

export function libraryInfo(): LibraryInfo {
  const dir = config.lemoDir;
  let commit: string | null = null;
  try {
    commit = fs.readFileSync(path.join(dir, '.git', 'HEAD'), 'utf8').trim();
    if (commit.startsWith('ref:')) commit = fs.readFileSync(path.join(dir, '.git', commit.slice(5).trim()), 'utf8').trim();
  } catch {}
  return { path: dir, exists: fs.existsSync(path.join(dir, 'styles')), commit: commit ? commit.slice(0, 12) : null };
}

/** Read every styles/<slug>/style.json into the styles table. Content changes become a new version. */
export function syncStyles() {
  const { exists, commit } = libraryInfo();
  if (!exists) throw new AppError('errors.style.libraryMissing', { dir: config.lemoDir });
  const dir = path.join(config.lemoDir, 'styles');
  let created = 0;
  let updated = 0;
  for (const slug of fs.readdirSync(dir)) {
    const metaPath = path.join(dir, slug, 'style.json');
    const contentPath = path.join(dir, slug, 'STYLE.md');
    if (!fs.existsSync(metaPath) || !fs.existsSync(contentPath)) continue;
    const meta = toStyleMetadata(slug, JSON.parse(fs.readFileSync(metaPath, 'utf8')) as LibraryStyleMeta, commit);
    const content = fs.readFileSync(contentPath, 'utf8');
    let existing = findStyleBySlug(slug);
    if (existing?.origin === 'custom') {
      moveCustomSlug(existing.id, customSlug());
      existing = undefined;
    }
    if (!existing) {
      createVersion(insertStyle(meta), content, t('styles.changeNote.import', { commit: commit ?? '' }).trim());
      created += 1;
      continue;
    }
    saveStyleMetadata(existing.id, meta);
    if (findLatestVersion(existing.id)?.content_hash !== sha256(content)) {
      createVersion(existing.id, content, t('styles.changeNote.sync', { commit: commit ?? '' }).trim());
      updated += 1;
    }
  }
  return { created, updated, commit };
}

/** The library's poster of a style, or null when it ships none. */
export function posterFile(slug: string): string | null {
  const file = path.join(config.lemoDir, 'styles', slug, 'poster.jpg');
  return fs.existsSync(file) ? file : null;
}

function customSlug(): string {
  let slug: string;
  do {
    slug = `custom-${crypto.randomUUID()}`;
  } while (findStyleBySlug(slug) || fs.existsSync(path.join(config.lemoDir, 'styles', slug)));
  return slug;
}

export function createCustomStyle(form: FormData, sourceStyleId: number | null = null): number {
  const source = sourceStyleId === null ? null : findStyle(sourceStyleId);
  const version = source ? findActiveVersion(source.id) : null;
  if (sourceStyleId !== null && (!source || !version)) throw new AppError('styles.custom.sourceMissing');
  const slug = customSlug();
  const meta = source ? { ...source, slug } : parseStyleForm(form, slug);
  const content = version ? versionContent(version) : t('styles.custom.template');
  const note =
    source && version ? t('styles.custom.forkNote', { name: source.name, version: version.version_no }) : t('styles.custom.initial');
  return tx(() => {
    const id = insertStyle(meta);
    markCustomStyle(id, source?.id ?? null);
    appendVersion(id, content, note, version?.id ?? null);
    return id;
  });
}

export function updateCustomStyle(styleId: number, form: FormData) {
  const style = findStyle(styleId);
  if (!style || style.origin !== 'custom') throw new AppError('styles.custom.notEditable');
  saveStyleMetadata(styleId, parseStyleForm(form, style.slug));
}

/** Create the example once, after the original library style is available. */
export function ensureEverydayToonExample() {
  if (findExampleStyle('everyday-toon')) return;
  const source = findStyleBySlug('scifi-toon');
  const version = source?.origin === 'bundled' ? findActiveVersion(source.id) : null;
  if (!source || !version) return;
  const content = `# Everyday Sitcom Toon — Style Prompt

## Essence
Hand-drawn adult sitcom animation about ordinary life, awkward conversations and small problems that grow into comic disasters. Use original characters and settings. Never reproduce an existing show's characters, names, costumes, catchphrases or distinctive compositions.

## Drawing and colour
- Use thick, near-black outlines with a subtle three-frame line boil at 12 fps, flat colour and hard-edged shadows. Keep line weight constant on screen.
- Design expressive faces with large white eyes, small pupils, elastic mouths and brows. Silhouettes should be recognizable in solid black.
- Set scenes in familiar places such as kitchens, offices and neighbourhood shops. Use ordinary objects, clothing and furniture. Choose a distinct but coherent palette for each location.
- Avoid gradients and keep text, faces and important action clear of the caption area.

## Performance and storytelling
- Build comedy from dialogue, contrasting reactions, interruptions, awkward pauses and reversals. Follow an absurd situation with a reaction close-up.
- Animate poses, mouths and blinks on twos at 12 fps; use anticipation, squash and stretch, and subtle breathing to keep held poses alive. Keep camera moves smooth.
- Choose shots for the story: medium two-shots, reaction close-ups, object inserts and occasional wide shots. Use hard cuts or simple wipes between locations.
- Use chunky readable titles and high-contrast subtitles. Keep dialogue clear over a light, playful score; silence can carry a punchline.

## Boundaries
Keep the world grounded in everyday reality. No futuristic technology, space travel, portals, aliens or supernatural devices. Invent a fresh cast and visual identity for each production.
`;
  tx(() => {
    if (findExampleStyle('everyday-toon')) return;
    const id = insertStyle({
      ...source,
      slug: customSlug(),
      name: 'Everyday Sitcom Toon',
      name_cn: null,
      film: null,
      line: 'Dialogue-driven cartoon comedy grounded in everyday life.',
      uses: JSON.stringify(['Comedy', 'Everyday stories', 'Social shorts'])
    });
    markCustomStyle(id, source.id, 'everyday-toon');
    appendVersion(id, content, t('styles.custom.forkNote', { name: source.name, version: version.version_no }), version.id);
  });
}

/** STYLE.md of one version; throws when the snapshot is missing from disk. */
export function versionContent(version: Pick<StyleVersion, 'content_ref'>): string {
  return fs.readFileSync(path.join(config.dataDir, version.content_ref), 'utf8');
}

/** Append an immutable version and make it the active one. Never rewrites history. */
export function createVersion(styleId: number, content: string, note: string, sourceVersionId: number | null = null): number {
  return tx(() => appendVersion(styleId, content, note, sourceVersionId));
}

function appendVersion(styleId: number, content: string, note: string, sourceVersionId: number | null): number {
  const versionNo = (findLatestVersion(styleId)?.version_no ?? 0) + 1;
  const file = path.join(paths.styles, String(styleId), `v${versionNo}`, 'STYLE.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  const versionId = insertVersion({
    style_id: styleId,
    version_no: versionNo,
    content_ref: toDataRef(file),
    content_hash: sha256(content),
    change_note: note,
    source_version_id: sourceVersionId
  });
  setActiveVersion(styleId, versionId);
  return versionId;
}

/** Rollback appends a copy of an older version, keeping the whole history. */
export function rollbackVersion(styleId: number, versionId: number): number {
  const source = requireVersion(styleId, versionId);
  return createVersion(styleId, versionContent(source), t('styles.changeNote.rollback', { version: source.version_no }), source.id);
}

export function activateVersion(styleId: number, versionId: number) {
  setActiveVersion(styleId, requireVersion(styleId, versionId).id);
}

export function styleWithVersions(styleId: number) {
  const style = findStyle(styleId);
  const active = findActiveVersion(styleId);
  if (!style || !active) return null;
  return { style, versions: listVersions(styleId), active, content: versionContent(active) };
}

function requireVersion(styleId: number, versionId: number): StyleVersion {
  const version = findVersion(styleId, versionId);
  if (!version) throw new AppError('errors.style.versionMissing');
  return version;
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/** Line diff (LCS) used by the version history screen. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const max = 1600;
  if (a.length > max || b.length > max) {
    return [
      { type: 'same', text: t('styles.diffTooLong', { a: a.length, b: b.length }) },
      { type: 'del', text: '…' },
      { type: 'add', text: '…' }
    ];
  }
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i] });
      i += 1;
    } else {
      out.push({ type: 'add', text: b[j] });
      j += 1;
    }
  }
  while (i < a.length) {
    out.push({ type: 'del', text: a[i] });
    i += 1;
  }
  while (j < b.length) {
    out.push({ type: 'add', text: b[j] });
    j += 1;
  }
  return out;
}
