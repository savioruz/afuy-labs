import { redirect, type Actions, type ServerLoad } from '@sveltejs/kit';
import { listNiches } from '../modules/niches/repository.ts';
import { localDate, saveTrendAsTopic } from '../modules/trending/service.ts';
import { lastTrendFetch, listTrendDates, listTrends } from '../modules/trending/repository.ts';
import type { TrendPlatform } from '../modules/trending/model.ts';
import { t } from '../shared/i18n.ts';
import { respond } from './respond.ts';

export const load = (({ url }) => {
  const dates = listTrendDates();
  const date = url.searchParams.get('date') || dates[0] || localDate();
  const platformParam = url.searchParams.get('platform');
  const platform: TrendPlatform | null = platformParam === 'tiktok' || platformParam === 'youtube' ? platformParam : null;
  const channelId = Number(url.searchParams.get('channel')) || null;
  const trends = listTrends({ date, platform, channelId });
  return {
    date,
    dates: dates.includes(date) ? dates : [date, ...dates],
    platform,
    channelId,
    songs: trends.filter((trend) => trend.kind === 'song'),
    topics: trends.filter((trend) => trend.kind !== 'song'),
    channels: listNiches(),
    lastFetch: lastTrendFetch() ?? null
  };
}) satisfies ServerLoad;

const queryFrom = (saved: { title: string; nicheId: number | null; topicId: number }) =>
  new URLSearchParams({
    topic: saved.title,
    topicId: String(saved.topicId),
    ...(saved.nicheId ? { nicheId: String(saved.nicheId) } : {})
  });

export const actions = {
  saveTopic: ({ request }) =>
    respond(async () => {
      const form = await request.formData();
      return { ok: t('trending.ok.saved'), saved: saveTrendAsTopic(Number(form.get('id'))) };
    }),

  createVideo: async ({ request }) => {
    const form = await request.formData();
    const saved = saveTrendAsTopic(Number(form.get('id')));
    redirect(303, `/create/topic?${queryFrom(saved)}`);
  }
} satisfies Actions;
