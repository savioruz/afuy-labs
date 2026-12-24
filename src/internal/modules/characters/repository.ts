import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { config, envWithFfmpeg, toDataRef } from '../../shared/config.ts';
import { all, get, run, tx } from '../../shared/db.ts';
import { AppError } from '../../shared/errors.ts';
import { imageSize } from '../render/service.ts';
import type { Character, CharacterExpressions, CharacterVersion, Rig } from './model.ts';

type VersionRow = Omit<CharacterVersion, 'expressions' | 'palette' | 'rig'> & { expressions: string; palette: string; rig: string | null };
type CharacterRow = Omit<Character, 'expressions' | 'palette' | 'rig'> & { expressions: string; palette: string; rig: string | null };
export type VersionContent = Pick<
  CharacterVersion,
  'name' | 'description' | 'visual_rules' | 'expressions' | 'reference_image' | 'palette' | 'component_key' | 'render_type' | 'rig'
>;

const characterSelect = `SELECT c.id, c.created_at, c.updated_at, v.id AS version_id, v.version_no,
  v.name, v.description, v.visual_rules, v.expressions, v.reference_image, v.palette, v.component_key, v.render_type, v.rig
  FROM characters c JOIN character_versions v ON v.id = c.current_version_id WHERE c.deleted_at IS NULL`;
const character = (row: CharacterRow): Character => ({
  ...row,
  expressions: JSON.parse(row.expressions) as CharacterExpressions,
  palette: JSON.parse(row.palette) as string[],
  rig: row.rig === null ? null : (JSON.parse(row.rig) as Rig)
});
const version = (row: VersionRow): CharacterVersion => ({
  ...row,
  expressions: JSON.parse(row.expressions) as CharacterExpressions,
  palette: JSON.parse(row.palette) as string[],
  rig: row.rig === null ? null : (JSON.parse(row.rig) as Rig)
});

export function listCharacters(): Character[] {
  return all<CharacterRow>(`${characterSelect} ORDER BY v.name COLLATE NOCASE, c.id`).map(character);
}
export function findCharacter(id: number): Character | undefined {
  const row = get<CharacterRow>(`${characterSelect} AND c.id = ?`, id);
  return row && character(row);
}
export function listCharacterVersions(id: number): CharacterVersion[] {
  return all<VersionRow>(
    'SELECT id, character_id, version_no, name, description, visual_rules, expressions, reference_image, palette, component_key, render_type, rig, created_at FROM character_versions WHERE character_id = ? ORDER BY version_no DESC',
    id
  ).map(version);
}
export function findCharacterVersion(id: number): CharacterVersion | undefined {
  const row = get<VersionRow>(
    'SELECT id, character_id, version_no, name, description, visual_rules, expressions, reference_image, palette, component_key, render_type, rig, created_at FROM character_versions WHERE id = ?',
    id
  );
  return row && version(row);
}

function insertVersion(id: number, versionNo: number, content: VersionContent): number {
  return Number(
    run(
      `INSERT INTO character_versions (character_id, version_no, name, description, visual_rules, expressions, reference_image, palette, component_key, render_type, rig)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      versionNo,
      content.name,
      content.description,
      content.visual_rules,
      JSON.stringify(content.expressions),
      content.reference_image,
      JSON.stringify(content.palette),
      content.component_key,
      content.render_type,
      content.rig === null ? null : JSON.stringify(content.rig)
    ).lastInsertRowid
  );
}

export function createCharacter(content: VersionContent): Character {
  return tx(() => {
    const id = Number(run('INSERT INTO characters DEFAULT VALUES').lastInsertRowid);
    const versionId = insertVersion(id, 1, content);
    run('UPDATE characters SET current_version_id = ? WHERE id = ?', versionId, id);
    return findCharacter(id)!;
  });
}
export function updateCharacter(id: number, content: VersionContent): Character {
  return tx(() => {
    const current = findCharacter(id);
    if (!current) throw new AppError('errors.character.notFound');
    const versionId = insertVersion(id, current.version_no + 1, content);
    run("UPDATE characters SET current_version_id = ?, updated_at = datetime('now') WHERE id = ?", versionId, id);
    return findCharacter(id)!;
  });
}
export function deleteCharacter(id: number): void {
  tx(() => {
    if (!findCharacter(id)) throw new AppError('errors.character.notFound');
    run('UPDATE niches SET default_character_id = NULL WHERE default_character_id = ?', id);
    run("UPDATE characters SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?", id);
  });
}
export function setChannelCharacter(nicheId: number, characterId: number | null): void {
  const result = run(
    `UPDATE niches SET default_character_id = ?, updated_at = datetime('now')
    WHERE id = ? AND (? IS NULL OR EXISTS (SELECT 1 FROM characters WHERE id = ? AND deleted_at IS NULL))`,
    characterId,
    nicheId,
    characterId,
    characterId
  );
  if (!result.changes) throw new AppError('errors.character.channel');
}

/** Identify the actual file format, rather than trusting a filename or MIME type. */
export function imageExtension(bytes: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Persist a validated image under an unguessable immutable name. */
export function storeCharacterAsset(bytes: Buffer, sprite: boolean): string {
  const ext = imageExtension(bytes);
  if (!ext || (sprite && ext === 'jpg')) throw new AppError('errors.character.imageFormat');
  if (bytes.length > 10 * 1024 * 1024) throw new AppError('errors.character.imageSize');
  const dir = path.join(config.dataDir, 'characters', 'assets');
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${randomUUID()}.${ext}`);
  try {
    fs.writeFileSync(target, bytes, { flag: 'wx' });
    const size = imageSize(target);
    if (!size || size.width < 1 || size.height < 1) throw new AppError('errors.character.imageInvalid');
    if (size.width * size.height > 16_777_216) throw new AppError('errors.character.imageSize');
    const decoded = spawnSync('ffmpeg', ['-v', 'error', '-i', target, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], {
      env: envWithFfmpeg(),
      maxBuffer: 16_777_216 * 4 + 1024,
      timeout: 30_000
    });
    if (decoded.status !== 0 || decoded.stdout.length !== size.width * size.height * 4) throw new AppError('errors.character.imageInvalid');
    if (sprite) {
      let transparent = false;
      let visible = false;
      for (let i = 3; i < decoded.stdout.length; i += 4) {
        if (decoded.stdout[i] < 255) transparent = true;
        if (decoded.stdout[i] > 0) visible = true;
        if (transparent && visible) break;
      }
      if (!transparent || !visible) throw new AppError('errors.character.transparent');
    }
    return toDataRef(target);
  } catch (error) {
    fs.rmSync(target, { force: true });
    throw error;
  }
}

/** Sample at most 4096 pixels and group similar colors into dominant palette entries. */
export function extractCharacterPalette(ref: string): string[] {
  const result = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      path.join(config.dataDir, ref),
      '-frames:v',
      '1',
      '-vf',
      'scale=64:64:force_original_aspect_ratio=decrease',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1'
    ],
    {
      env: envWithFfmpeg(),
      maxBuffer: 64 * 64 * 4 + 1024,
      timeout: 30_000
    }
  );
  if (result.status !== 0 || !result.stdout.length || result.stdout.length % 4 !== 0) throw new AppError('errors.character.imageInvalid');
  const colors = new Map<number, { count: number; red: number; green: number; blue: number }>();
  for (let i = 0; i < result.stdout.length; i += 4) {
    if (result.stdout[i + 3] < 128) continue;
    const red = result.stdout[i],
      green = result.stdout[i + 1],
      blue = result.stdout[i + 2];
    const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
    const color = colors.get(key) ?? { count: 0, red: 0, green: 0, blue: 0 };
    color.count++;
    color.red += red;
    color.green += green;
    color.blue += blue;
    colors.set(key, color);
  }
  return [...colors.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(
      ({ count, red, green, blue }) =>
        `#${[red, green, blue]
          .map((channel) =>
            Math.round(channel / count)
              .toString(16)
              .padStart(2, '0')
          )
          .join('')}`
    );
}

/** Only call for files created by the current failed save. */
export function discardCharacterAsset(ref: string): void {
  fs.rmSync(path.join(config.dataDir, ref), { force: true });
}
