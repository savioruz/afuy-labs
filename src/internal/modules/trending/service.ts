// Daily trending: TikTok Discover (general + per channel keyword) and YouTube Shorts songs.
// One LLM call sorts the general TikTok videos into channels; per-channel results already know theirs.
import { messageOf } from '../../shared/errors.ts';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { clientFor } from '../llm/service.ts';
import { listNiches } from '../niches/repository.ts';
import { insertDraftTopic } from '../niches/repository.ts';
import { requireProviderFor } from '../providers/service.ts';
import { serpapiCall } from '../research/serpapi.ts';
import { getSettings } from '../settings/repository.ts';
import type { NewTrend, FetchSummary, TrendPlatform } from './model.ts';
import { parseTikTokDiscover, parseYouTubeShorts } from './parse.ts';
import { batchClassifyRequest, batchClassifySystem, parseBatchClassification } from './prompt.ts';
import {
  findTrend,
  hasTrendFetchToday,
  lastTrendFetch,
  listTrendDates,
  listTrends,
  lockTrendRun,
  logTrendFetch,
  markTrendUsed,
  monthCredits,
  replaceTrends,
  unlockTrendRun,
  updateTrendChannel
} from './repository.ts';

export { listTrendDates, listTrends, lastTrendFetch, monthCredits };

const GENERAL_TIKTOK_QUERY = 'tiktok trends';
const YOUTUBE_SHORTS_QUERY = 'youtube shorts_songs';

export function localDate(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Called by the worker: fetch once a day at or after the configured hour. */
export async function runDueTrending(): Promise<FetchSummary | null> {
  const settings = getSettings();
  if (!settings.trending_auto) return null;
  if (new Date().getHours() < settings.trending_hour) return null;
  if (hasTrendFetchToday(localDate())) return null;
  return fetchTrending({ force: true });
}

/**
 * Fetch all trend queries for today. Manual (force) runs ignore the schedule and "already
 * done today" only when the user asks again: it replaces today's rows for each query.
 */
export async function fetchTrending({ force = false } = {}): Promise<FetchSummary> {
  const settings = getSettings();
  const runDate = localDate();
  const summary: FetchSummary = { runDate, queries: 0, credits: 0, items: 0, classified: 0, notes: [] };
  if (!force && hasTrendFetchToday(runDate)) return { ...summary, skipped: 'today' };
  if (!lockTrendRun()) return { ...summary, skipped: 'running' };
  try {
    let budget = settings.serpapi_budget - monthCredits();
    if (budget <= 0) {
      summary.skipped = 'budget';
      return summary;
    }
    const region = settings.trending_region;
    const channels = listNiches().filter((channel) => (channel.trend_keyword ?? '').trim());

    // 1. TikTok general (classified afterwards in one call)
    if (budget > 0) {
      budget -= 1;
      try {
        const data = await serpapiCall<Record<string, any>>(
          { engine: 'tiktok_discover', q: GENERAL_TIKTOK_QUERY, gl: region },
          'trending',
          GENERAL_TIKTOK_QUERY
        );
        const rows = parseTikTokDiscover(data);
        const ids = replaceTrends(runDate, GENERAL_TIKTOK_QUERY, null, region, rows);
        summary.queries += 1;
        summary.credits += 1;
        summary.items += rows.length;
        logTrendFetch({ purpose: 'tiktok:general', query: GENERAL_TIKTOK_QUERY, credits: 1, items: rows.length, ok: true });
        const videos = rows.map((row, index) => ({ row, id: ids[index] })).filter((item) => item.row.kind === 'video');
        try {
          const mapped = await classifyTrends(
            videos.map(({ row, id }) => ({ id, text: row.title })),
            settings.default_language
          );
          for (const [id, channelId] of mapped) if (channelId !== null) updateTrendChannel(id, channelId);
          summary.classified = [...mapped.values()].filter((value) => value !== null).length;
        } catch (error) {
          summary.notes.push(t('logs.trending.classifyFailed', { reason: messageOf(error) }));
        }
      } catch (error) {
        logTrendFetch({
          purpose: 'tiktok:general',
          query: GENERAL_TIKTOK_QUERY,
          credits: 0,
          items: 0,
          ok: false,
          note: messageOf(error).slice(0, 300)
        });
        summary.notes.push(`TikTok umum: ${messageOf(error)}`);
      }
    }

    // 2. YouTube Shorts songs
    if (budget > 0) {
      budget -= 1;
      try {
        const data = await serpapiCall<Record<string, any>>(
          { engine: 'youtube_charts', chart: 'shorts_songs', gl: region, period: 'daily' },
          'trending',
          YOUTUBE_SHORTS_QUERY
        );
        const rows = parseYouTubeShorts(data);
        replaceTrends(runDate, YOUTUBE_SHORTS_QUERY, null, region, rows);
        summary.queries += 1;
        summary.credits += 1;
        summary.items += rows.length;
        logTrendFetch({ purpose: 'youtube:shorts_songs', query: YOUTUBE_SHORTS_QUERY, credits: 1, items: rows.length, ok: true });
      } catch (error) {
        logTrendFetch({
          purpose: 'youtube:shorts_songs',
          query: YOUTUBE_SHORTS_QUERY,
          credits: 0,
          items: 0,
          ok: false,
          note: messageOf(error).slice(0, 300)
        });
        summary.notes.push(`YouTube: ${messageOf(error)}`);
      }
    }

    // 3. One TikTok query per channel keyword
    for (const channel of channels) {
      const query = (channel.trend_keyword ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
      if (!query) continue;
      if (budget <= 0) {
        summary.notes.push(t('logs.trending.budgetStop'));
        break;
      }
      budget -= 1;
      try {
        const data = await serpapiCall<Record<string, any>>({ engine: 'tiktok_discover', q: query, gl: region }, 'trending', query);
        const rows = parseTikTokDiscover(data);
        replaceTrends(runDate, query, channel.id, region, rows);
        summary.queries += 1;
        summary.credits += 1;
        summary.items += rows.length;
        logTrendFetch({ purpose: 'tiktok:channel', query, credits: 1, items: rows.length, ok: true, note: channel.name });
      } catch (error) {
        logTrendFetch({
          purpose: 'tiktok:channel',
          query,
          credits: 0,
          items: 0,
          ok: false,
          note: `${channel.name}: ${messageOf(error).slice(0, 220)}`
        });
        summary.notes.push(`${channel.name}: ${messageOf(error)}`);
      }
    }

    if (budget <= 0) summary.notes.push(t('logs.trending.budgetReached'));
    return summary;
  } finally {
    unlockTrendRun();
  }
}

/** One LLM call for every trending video of the general list. Quota errors bubble to the caller. */
async function classifyTrends(items: { id: number; text: string }[], language: string): Promise<Map<number, number | null>> {
  if (!items.length) return new Map();
  const niches = listNiches();
  const provider = requireProviderFor('agent');
  const reply = await clientFor(provider).send(batchClassifySystem(niches, language), [
    { role: 'user', text: batchClassifyRequest(items) }
  ]);
  return parseBatchClassification(reply.text, new Set(niches.map((niche) => niche.id)));
}

export interface SavedTrendTopic {
  topicId: number;
  title: string;
  nicheId: number | null;
  duration: number | null;
}

/** Turn a trend into an inbox topic (with its channel already chosen when it has one). */
export function saveTrendAsTopic(trendId: number): SavedTrendTopic {
  const trend = findTrend(trendId);
  if (!trend) throw new AppError('errors.trend.notFound');
  const title = trend.title.replace(/\s+/g, ' ').trim().slice(0, 120);
  const topicId = insertDraftTopic({
    nicheId: trend.channel_id,
    topic: title,
    brief: null,
    durationS: null,
    sourceUrl: trend.link,
    classifier: 'trending',
    confidence: null,
    reason: trend.author ? `@${trend.author}` : null
  });
  markTrendUsed(trendId);
  return { topicId, title, nicheId: trend.channel_id, duration: null };
}

export { findTrend };

export type { TrendPlatform };
