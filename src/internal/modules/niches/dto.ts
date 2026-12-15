import { AppError } from '../../shared/errors.ts';

export interface NicheInput {
  name: string;
  description: string | null;
}

export interface TopicInput {
  topic: string;
  nicheId: number | null;
}

/** What a classifier decides about one topic. */
export interface Classification {
  nicheId: number | null;
  newNiche: string | null;
  confidence: number;
  reason: string | null;
  classifier: string;
}

export function parseNiche(input: { name: unknown; description?: unknown }): NicheInput {
  const name = String(input.name ?? '').trim();
  if (name.length < 2 || name.length > 60) throw new AppError('errors.niche.nameLength');
  return { name, description: String(input.description ?? '').trim().slice(0, 300) || null };
}

export function parseTopic(input: { topic: unknown; nicheId?: unknown }): TopicInput {
  const topic = String(input.topic ?? '').trim();
  if (topic.length < 3 || topic.length > 200) throw new AppError('errors.topic.length');
  return { topic, nicheId: Number(input.nicheId) || null };
}
