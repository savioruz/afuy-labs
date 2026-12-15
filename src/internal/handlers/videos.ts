import type { ServerLoad } from '@sveltejs/kit';
import { countByStatus, countVideos, listVideos } from '../modules/videos/repository.ts';

export const load = (({ url }) => {
  const status = url.searchParams.get('status') ?? 'all';
  const q = (url.searchParams.get('q') ?? '').trim();
  const counts: Record<string, number> = countByStatus();
  return { videos: listVideos({ status: status === 'all' ? null : status, q }), status, q, counts, total: countVideos() };
}) satisfies ServerLoad;
