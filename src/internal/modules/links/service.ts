// A video link becomes a drafted topic for the channel it suits. Only the idea is taken:
// the classifier writes an original title, brief and angle.
import { AppError, messageOf } from '../../shared/errors.ts';
import { classifyTopic } from '../assist/service.ts';
import type { TopicClassification } from '../assist/model.ts';
import { findNiche, insertDraftTopic, listNiches } from '../niches/repository.ts';
import { hashtagsOf, parseLink } from './dto.ts';
import type { LinkAnalysis, LinkDigest } from './model.ts';
import { readFromSerpapi, readTikTokFromPage, readYouTubeFromPage } from './repository.ts';

/** Read the link (page first, then SerpAPI) and classify the idea against the channels. */
export async function analyzeLink(raw: string, language: string): Promise<LinkAnalysis> {
  const link = parseLink(raw);
  const digest = await readDigest(link);
  const topic = digest.title || digest.caption.slice(0, 140) || `${digest.platform} video`;
  let draft: TopicClassification & { classifier: string };
  try {
    draft = await classifyTopic({
      topic,
      niches: listNiches(),
      language,
      reference: {
        platform: digest.platform,
        url: digest.url,
        author: digest.author,
        title: digest.title,
        caption: digest.caption,
        hashtags: digest.hashtags,
        music: digest.music
      }
    });
  } catch (error) {
    throw new AppError('errors.links.classifyFailed', { reason: messageOf(error) });
  }
  return {
    digest,
    nicheId: draft.nicheId,
    channelName: draft.nicheId ? (findNiche(draft.nicheId)?.name ?? null) : null,
    suggestedChannel: draft.newNiche,
    title: draft.title,
    brief: draft.brief,
    duration: draft.duration,
    confidence: draft.confidence,
    reason: draft.reason,
    classifier: draft.classifier
  };
}

async function readDigest(link: ReturnType<typeof parseLink>): Promise<LinkDigest> {
  let pageError: unknown = null;
  try {
    const digest = link.platform === 'youtube' ? await readYouTubeFromPage(link) : await readTikTokFromPage(link);
    if (digest) return digest;
  } catch (error) {
    pageError = error;
  }
  try {
    return await readFromSerpapi(link);
  } catch (error) {
    if (pageError && /errors\.serpapi|Tidak ada provider SerpAPI|No enabled SerpAPI/.test(messageOf(error))) {
      throw new AppError('errors.links.readFailed', { reason: messageOf(pageError) });
    }
    throw new AppError('errors.links.readFailed', { reason: messageOf(error) });
  }
}

export interface LinkTopicInput {
  url?: unknown;
  title?: unknown;
  brief?: unknown;
  duration?: unknown;
  nicheId?: unknown;
  classifier?: unknown;
  confidence?: unknown;
  reason?: unknown;
}

function text(value: unknown) {
  return String(value ?? '').trim();
}

/** Store the edited draft as a topic in the inbox; returns its id. */
export function createTopicFromLink(input: LinkTopicInput): {
  id: number;
  nicheId: number | null;
  title: string;
  brief: string;
  duration: number;
} {
  const link = parseLink(input.url);
  const title = text(input.title).slice(0, 120);
  const brief = text(input.brief).slice(0, 900);
  const duration = Math.min(600, Math.max(5, Math.round(Number(input.duration) || 30)));
  if (title.length < 3) throw new AppError('errors.video.titleLength');
  if (brief.length < 10) throw new AppError('errors.model.badStory');
  const nicheId = Number(input.nicheId) || null;
  if (nicheId && !findNiche(nicheId)) throw new AppError('errors.niche.notFound');
  const id = insertDraftTopic({
    nicheId,
    topic: title,
    brief,
    durationS: duration,
    sourceUrl: link.url,
    classifier: text(input.classifier).slice(0, 80) || null,
    confidence: Number.isFinite(Number(input.confidence)) ? Math.min(1, Math.max(0, Number(input.confidence))) : null,
    reason: text(input.reason).slice(0, 300) || null
  });
  return { id, nicheId, title, brief, duration };
}

export { hashtagsOf };
