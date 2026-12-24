import type { NicheChoice } from '../assist/model.ts';

/** One call sorts every trending video into its channel (or none). */
export function batchClassifySystem(niches: NicheChoice[], language: string): string {
  const channels = niches.length
    ? niches
        .map(
          (niche) =>
            `${niche.id} ${niche.name}${niche.description ? `: ${niche.description}` : ''}${niche.audience ? `; audience: ${niche.audience}` : ''}`
        )
        .join('\n')
    : '(no channels exist; every nicheId is null)';
  return `You sort trending short videos into the channels of a video studio. Each channel is one account with its own subject and audience.
Channels (id name: about; audience):
${channels}

Pick for each item the channel whose subject it clearly belongs to and whose audience would watch it. When no channel fits, use null; never force an item into a channel.
The texts are in ${language}. Reply with ONLY a JSON object, no prose and no code fences:
{"items":[{"id":<item id>,"nicheId":<channel id or null>}]}
Include every item exactly once.`;
}

export function batchClassifyRequest(items: { id: number; text: string }[]): string {
  return JSON.stringify(items);
}

/** Parse the model reply into trend id → channel id (null = no channel). Unknown ids are dropped. */
export function parseBatchClassification(text: string, nicheIds: Set<number>): Map<number, number | null> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Model did not return JSON');
  const parsed = JSON.parse(text.slice(start, end + 1)) as { items?: { id?: unknown; nicheId?: unknown }[] };
  const result = new Map<number, number | null>();
  for (const item of parsed.items ?? []) {
    const id = Number(item?.id);
    if (!Number.isInteger(id)) continue;
    const channel = Number(item?.nicheId);
    result.set(id, Number.isInteger(channel) && nicheIds.has(channel) ? channel : null);
  }
  return result;
}
