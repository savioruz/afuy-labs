// Niches group topics. A topic is the unit a video is made from; classifying a topic
// assigns it to a niche (or proposes a new one) and drafts its title/brief.
import { AppError } from '../../shared/errors.ts';
import { parseNiche, parseTopic, type Classification } from './dto.ts';
import { TOPIC_STATUSES, type TopicStatus } from './model.ts';
import { findNiche, findNicheByName, findTopic, insertNiche, insertTopic, saveClassification, saveNiche, saveTopic, saveTopicStatus } from './repository.ts';

export function createNiche(input: { name: unknown; description?: unknown }): number {
  const niche = parseNiche(input);
  if (findNicheByName(niche.name)) throw new AppError('errors.niche.exists', { name: niche.name });
  return insertNiche(niche);
}

export function updateNiche(id: number, input: { name: unknown; description?: unknown }) {
  if (!findNiche(id)) throw new AppError('errors.niche.notFound');
  saveNiche(id, parseNiche(input));
}

/** The id of the niche with this name, created when it does not exist yet. */
export function resolveNiche(name: string): number {
  return findNicheByName(name.trim())?.id ?? createNiche({ name });
}

export function createTopic(input: { topic: unknown; nicheId?: unknown }, status: TopicStatus = 'inbox'): number {
  const topic = parseTopic(input);
  if (topic.nicheId && !findNiche(topic.nicheId)) throw new AppError('errors.niche.notFound');
  return insertTopic(topic, status);
}

export function updateTopic(id: number, input: { topic: unknown; nicheId?: unknown }) {
  if (!findTopic(id)) throw new AppError('errors.topic.notFound');
  saveTopic(id, parseTopic(input));
}

export function setTopicStatus(id: number, status: string) {
  const known = TOPIC_STATUSES.find((value) => value === status);
  if (!known) throw new AppError('errors.topic.status');
  saveTopicStatus(id, known);
}

/** Store a classification and return the niche it landed in. */
export function applyClassification(topicId: number, result: Classification) {
  const nicheId = result.nicheId ?? (result.newNiche ? resolveNiche(result.newNiche) : null);
  saveClassification(topicId, nicheId, result);
  return { nicheId, created: !result.nicheId && Boolean(result.newNiche) };
}
