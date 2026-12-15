import { all, count, get, run } from '../../shared/db.ts';
import type { Classification, NicheInput, TopicInput } from './dto.ts';
import type { Niche, NicheWithCounts, Topic, TopicStatus } from './model.ts';

const TOPIC_SELECT = `SELECT t.*, n.name AS niche_name, (SELECT COUNT(*) FROM videos v WHERE v.topic_id = t.id) AS video_count
  FROM niche_topics t LEFT JOIN niches n ON n.id = t.niche_id`;

export function listNiches() {
  return all<NicheWithCounts>(
    `SELECT n.*,
       (SELECT COUNT(*) FROM niche_topics t WHERE t.niche_id = n.id) AS topic_count,
       (SELECT COUNT(*) FROM niche_topics t WHERE t.niche_id = n.id AND t.status = 'inbox') AS inbox_count
     FROM niches n ORDER BY n.name COLLATE NOCASE`
  );
}

export function findNiche(id: number) {
  return get<Niche>('SELECT * FROM niches WHERE id = ?', id);
}

export function findNicheByName(name: string) {
  return get<Niche>('SELECT * FROM niches WHERE lower(name) = lower(?)', name);
}

export function insertNiche({ name, description }: NicheInput): number {
  return Number(run('INSERT INTO niches (name, description) VALUES (?, ?)', name, description).lastInsertRowid);
}

export function saveNiche(id: number, { name, description }: NicheInput) {
  run(`UPDATE niches SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?`, name, description, id);
}

export function deleteNiche(id: number) {
  run('DELETE FROM niches WHERE id = ?', id);
}

export function listTopics({ nicheId = null, status = null }: { nicheId?: number | null; status?: string | null } = {}) {
  return all<Topic>(
    `${TOPIC_SELECT} WHERE (? IS NULL OR t.niche_id = ?) AND (? IS NULL OR t.status = ?) ORDER BY t.id DESC`,
    nicheId,
    nicheId,
    status,
    status
  );
}

export const countInbox = () => count(`SELECT COUNT(*) AS n FROM niche_topics WHERE status = 'inbox'`);
export const countUnassigned = () => count('SELECT COUNT(*) AS n FROM niche_topics WHERE niche_id IS NULL');

export function findTopic(id: number) {
  return get<Topic>(`${TOPIC_SELECT} WHERE t.id = ?`, id);
}

export function insertTopic({ topic, nicheId }: TopicInput, status: TopicStatus): number {
  return Number(run('INSERT INTO niche_topics (niche_id, topic, status) VALUES (?, ?, ?)', nicheId, topic, status).lastInsertRowid);
}

export function saveTopic(id: number, { topic, nicheId }: TopicInput) {
  run(`UPDATE niche_topics SET topic = ?, niche_id = ?, updated_at = datetime('now') WHERE id = ?`, topic, nicheId, id);
}

export function saveClassification(id: number, nicheId: number | null, { classifier, confidence, reason }: Classification) {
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
