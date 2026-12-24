import type { SQLInputValue } from 'node:sqlite';
import { all, count, get, run } from '../../shared/db.ts';
import type { Classification, NicheInput } from './dto.ts';
import type { Niche, NicheWithCounts, Topic, TopicScope, TopicStatus } from './model.ts';

const TOPIC_SELECT = `SELECT t.id, t.niche_id, t.topic, t.status, t.source, t.classifier, t.confidence, t.reason, t.created_at, t.updated_at, t.source_url, t.brief, t.duration_s, n.name AS niche_name, (SELECT COUNT(*) FROM videos v WHERE v.topic_id = t.id) AS video_count
  FROM niche_topics t LEFT JOIN niches n ON n.id = t.niche_id`;

interface NicheRow extends Omit<NicheWithCounts, 'platform_ids'> {
  platform_ids: string | null;
}

export function listNiches(): NicheWithCounts[] {
  return all<NicheRow>(
    `SELECT n.id, n.name, n.description, n.created_at, n.updated_at, n.handle, n.audience, n.logo_path, n.trend_keyword, n.default_character_id, n.illustration_only,
       (SELECT GROUP_CONCAT(p.preset_id) FROM niche_platforms p WHERE p.niche_id = n.id) AS platform_ids,
       (SELECT COUNT(*) FROM niche_topics t WHERE t.niche_id = n.id) AS topic_count,
       (SELECT COUNT(*) FROM niche_topics t WHERE t.niche_id = n.id AND t.status = 'inbox') AS inbox_count,
       (SELECT COUNT(*) FROM videos v WHERE v.niche_id = n.id) AS video_count
     FROM niches n ORDER BY n.name COLLATE NOCASE`
  ).map((row) => ({
    ...row,
    illustration_only: Boolean(row.illustration_only),
    platform_ids: row.platform_ids
      ? row.platform_ids
          .split(',')
          .map(Number)
          .sort((a, b) => a - b)
      : []
  }));
}

export function findNiche(id: number) {
  const row = get<Omit<Niche, 'illustration_only'> & { illustration_only: number }>(
    'SELECT id, name, description, created_at, updated_at, handle, audience, logo_path, trend_keyword, default_character_id, illustration_only FROM niches WHERE id = ?',
    id
  );
  return row && { ...row, illustration_only: Boolean(row.illustration_only) };
}

export function findNicheByName(name: string) {
  const row = get<Omit<Niche, 'illustration_only'> & { illustration_only: number }>(
    'SELECT id, name, description, created_at, updated_at, handle, audience, logo_path, trend_keyword, default_character_id, illustration_only FROM niches WHERE lower(name) = lower(?)',
    name
  );
  return row && { ...row, illustration_only: Boolean(row.illustration_only) };
}

export function listPlatformNames(nicheId: number): string[] {
  return all<{ name: string }>(
    'SELECT p.name FROM niche_platforms np JOIN platform_presets p ON p.id = np.preset_id WHERE np.niche_id = ? ORDER BY p.id',
    nicheId
  ).map((row) => row.name);
}

export function insertNiche({ name, handle, description, audience, illustration_only }: NicheInput): number {
  return Number(
    run(
      'INSERT INTO niches (name, handle, description, audience, illustration_only) VALUES (?, ?, ?, ?, ?)',
      name,
      handle,
      description,
      audience,
      illustration_only ? 1 : 0
    ).lastInsertRowid
  );
}

export function saveNiche(id: number, { name, handle, description, audience, illustration_only }: NicheInput) {
  run(
    `UPDATE niches SET name = ?, handle = ?, description = ?, audience = ?, illustration_only = ?, updated_at = datetime('now') WHERE id = ?`,
    name,
    handle,
    description,
    audience,
    illustration_only ? 1 : 0,
    id
  );
}

export function saveTrendKeyword(id: number, keyword: string | null) {
  run('UPDATE niches SET trend_keyword = ? WHERE id = ?', keyword, id);
}

export function saveNicheLogo(id: number, logoPath: string | null) {
  run(`UPDATE niches SET logo_path = ?, updated_at = datetime('now') WHERE id = ?`, logoPath, id);
}

export function saveNichePlatforms(id: number, presetIds: number[]) {
  run('DELETE FROM niche_platforms WHERE niche_id = ?', id);
  for (const presetId of presetIds) run('INSERT INTO niche_platforms (niche_id, preset_id) VALUES (?, ?)', id, presetId);
}

export function deleteNiche(id: number) {
  run('DELETE FROM niches WHERE id = ?', id);
}

function scopeFilter(scope: TopicScope): [string, SQLInputValue[]] {
  if (scope === null) return ['1 = 1', []];
  if (scope === 'none') return ['t.niche_id IS NULL', []];
  return ['t.niche_id = ?', [scope]];
}

export function listTopics({ scope = null, status = null }: { scope?: TopicScope; status?: string | null } = {}) {
  const [where, params] = scopeFilter(scope);
  return all<Topic>(`${TOPIC_SELECT} WHERE ${where} AND (? IS NULL OR t.status = ?) ORDER BY t.id DESC`, ...params, status, status);
}

export function countTopicsByStatus(scope: TopicScope): Partial<Record<TopicStatus, number>> {
  const [where, params] = scopeFilter(scope);
  const rows = all<{ status: TopicStatus; n: number }>(
    `SELECT t.status, COUNT(*) AS n FROM niche_topics t WHERE ${where} GROUP BY t.status`,
    ...params
  );
  return Object.fromEntries(rows.map((row) => [row.status, row.n]));
}

export const countUnassigned = () => count('SELECT COUNT(*) AS n FROM niche_topics WHERE niche_id IS NULL');

export function findTopic(id: number) {
  return get<Topic>(`${TOPIC_SELECT} WHERE t.id = ?`, id);
}

export function insertTopic(topic: string, nicheId: number | null, status: TopicStatus): number {
  return Number(run('INSERT INTO niche_topics (niche_id, topic, status) VALUES (?, ?, ?)', nicheId, topic, status).lastInsertRowid);
}

export interface DraftTopic {
  nicheId: number | null;
  topic: string;
  brief: string | null;
  durationS: number | null;
  sourceUrl: string | null;
  classifier: string | null;
  confidence: number | null;
  reason: string | null;
}

/** A topic drafted by the classifier from a link or a trend, already placed in its channel. */
export function insertDraftTopic(draft: DraftTopic): number {
  return Number(
    run(
      `INSERT INTO niche_topics (niche_id, topic, status, source, classifier, confidence, reason, source_url, brief, duration_s)
       VALUES (?, ?, 'inbox', 'ai', ?, ?, ?, ?, ?, ?)`,
      draft.nicheId,
      draft.topic,
      draft.classifier,
      draft.confidence,
      draft.reason,
      draft.sourceUrl,
      draft.brief,
      draft.durationS
    ).lastInsertRowid
  );
}

export function saveTopicNiche(id: number, nicheId: number | null) {
  run(`UPDATE niche_topics SET niche_id = ?, updated_at = datetime('now') WHERE id = ?`, nicheId, id);
}

export function saveClassification(id: number, { nicheId, classifier, confidence, reason }: Classification) {
  run(
    `UPDATE niche_topics SET niche_id = ?, classifier = ?, confidence = ?, reason = ?, updated_at = datetime('now') WHERE id = ?`,
    nicheId,
    classifier,
    confidence,
    reason,
    id
  );
}

export function saveTopicStatus(id: number, status: TopicStatus) {
  run(`UPDATE niche_topics SET status = ?, updated_at = datetime('now') WHERE id = ?`, status, id);
}

export function deleteTopic(id: number) {
  run('DELETE FROM niche_topics WHERE id = ?', id);
}
