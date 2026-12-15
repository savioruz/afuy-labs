// Channels (stored as niches) group topics. A topic is the unit a video is made from;
// classifying a topic picks the channel it serves and drafts its title and brief.
import { tx } from '../../shared/db.ts';
import { AppError } from '../../shared/errors.ts';
import { findPreset } from '../presets/repository.ts';
import { parseNiche, parseTopics, type Classification } from './dto.ts';
import { TOPIC_STATUSES, type ChannelBrief } from './model.ts';
import {
  deleteNiche,
  findNiche,
  findNicheByName,
  findTopic,
  insertNiche,
  insertTopic,
  listPlatformNames,
  saveClassification,
  saveNiche,
  saveNichePlatforms,
  saveTopicNiche,
  saveTopicStatus
} from './repository.ts';

function parseChannel(form: FormData, id: number | null) {
  const channel = parseNiche(form);
  const sameName = findNicheByName(channel.name);
  if (sameName && sameName.id !== id) throw new AppError('errors.niche.exists', { name: channel.name });
  if (!channel.presetIds.every((presetId) => findPreset(presetId)?.enabled)) throw new AppError('errors.niche.platforms');
  return channel;
}

export function createChannel(form: FormData): string {
  const channel = parseChannel(form, null);
  tx(() => saveNichePlatforms(insertNiche(channel), channel.presetIds));
  return channel.name;
}

export function updateChannel(id: number, form: FormData) {
  if (!findNiche(id)) throw new AppError('errors.niche.notFound');
  const channel = parseChannel(form, id);
  tx(() => {
    saveNiche(id, channel);
    saveNichePlatforms(id, channel.presetIds);
  });
}

/** Topics and videos of the channel stay; they just no longer belong to it. */
export function removeChannel(id: number) {
  if (!findNiche(id)) throw new AppError('errors.niche.notFound');
  deleteNiche(id);
}

export function channelBrief(id: number): ChannelBrief | null {
  const niche = findNiche(id);
  return niche ? { name: niche.name, about: niche.description, audience: niche.audience, platforms: listPlatformNames(id) } : null;
}

/** Add one topic per line of `text`; returns how many were added. */
export function createTopics(text: unknown, nicheId: number | null): number {
  const topics = parseTopics(text);
  if (nicheId && !findNiche(nicheId)) throw new AppError('errors.niche.notFound');
  tx(() => topics.forEach((topic) => insertTopic(topic, nicheId, 'inbox')));
  return topics.length;
}

export function moveTopic(id: number, nicheId: number | null) {
  if (!findTopic(id)) throw new AppError('errors.topic.notFound');
  if (nicheId && !findNiche(nicheId)) throw new AppError('errors.niche.notFound');
  saveTopicNiche(id, nicheId);
}

export function setTopicStatus(id: number, status: string) {
  const known = TOPIC_STATUSES.find((value) => value === status);
  if (!known) throw new AppError('errors.topic.status');
  saveTopicStatus(id, known);
}

/** Store a classification. A topic no channel fits stays without one; channels are never created here. */
export function applyClassification(topicId: number, result: Classification) {
  saveClassification(topicId, result);
}
