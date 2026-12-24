// SerpAPI responses to trend rows. Kept pure so the shapes can be tested on fixtures.
import { clean } from '../research/html.ts';
import type { NewTrend } from './model.ts';

type Json = Record<string, any>;

/** TikTok Discover results: videos, plus the songs and hashtags they use, ranked by use. */
export function parseTikTokDiscover(data: Json): NewTrend[] {
  const videos: Json[] = Array.isArray(data.video_results) ? data.video_results : [];
  const songs = new Map<string, { title: string; author: string | null; link: string | null; durationS: number | null; uses: number }>();
  const hashtags = new Map<string, { name: string; link: string | null; uses: number }>();
  const rows: NewTrend[] = [];

  for (const video of videos) {
    const description = clean(video.description, 500);
    const author = clean(video.author?.username, 80) || null;
    rows.push({
      platform: 'tiktok',
      kind: 'video',
      title: description || `@${author ?? 'tiktok'}`,
      author,
      link: typeof video.link === 'string' ? video.link : null,
      durationS: Number.isFinite(video.duration) ? Math.round(video.duration) : null,
      plays: Number.isFinite(video.plays) ? Number(video.plays) : null,
      rank: Number.isFinite(video.position) ? Number(video.position) : null,
      raw: {
        id: video.id,
        description: video.description,
        plays: video.plays,
        likes: video.likes,
        music: video.music?.title,
        hashtags: Array.isArray(video.hashtags) ? video.hashtags.map((tag: Json) => tag?.name).filter(Boolean) : []
      }
    });
    const music = video.music;
    const title = clean(music?.title, 160);
    if (title) {
      const key = String(music.id ?? `${title}|${music.author ?? ''}`);
      const entry = songs.get(key) ?? {
        title,
        author: clean(music.author, 120) || null,
        link: music.link ?? null,
        durationS: Number.isFinite(music.duration) ? Math.round(music.duration) : null,
        uses: 0
      };
      entry.uses += 1;
      songs.set(key, entry);
    }
    for (const tag of Array.isArray(video.hashtags) ? video.hashtags : []) {
      const name = clean(tag?.name, 80).toLowerCase();
      if (!name) continue;
      const entry = hashtags.get(name) ?? { name, link: tag.link ?? `https://www.tiktok.com/tag/${encodeURIComponent(name)}`, uses: 0 };
      entry.uses += 1;
      hashtags.set(name, entry);
    }
  }

  const topSongs = [...songs.values()].sort((a, b) => b.uses - a.uses).slice(0, 20);
  topSongs.forEach((song, index) =>
    rows.push({
      platform: 'tiktok',
      kind: 'song',
      title: song.title,
      author: song.author,
      link: song.link,
      durationS: song.durationS,
      rank: index + 1,
      raw: { uses: song.uses }
    })
  );
  const topTags = [...hashtags.values()].sort((a, b) => b.uses - a.uses).slice(0, 20);
  topTags.forEach((tag, index) =>
    rows.push({ platform: 'tiktok', kind: 'hashtag', title: `#${tag.name}`, link: tag.link, rank: index + 1, raw: { uses: tag.uses } })
  );
  return [
    ...rows.filter((row) => row.kind === 'song'),
    ...rows.filter((row) => row.kind === 'hashtag'),
    ...rows.filter((row) => row.kind === 'video')
  ].slice(0, 80);
}

/** YouTube Charts `shorts_songs`: one song per chart position. */
export function parseYouTubeShorts(data: Json): NewTrend[] {
  const results: Json[] = Array.isArray(data.chart_results) ? data.chart_results : [];
  return results.flatMap((row): NewTrend[] => {
    const title = clean(row.title, 160);
    if (!title) return [];
    const artists = Array.isArray(row.artists) ? row.artists.map((artist: Json) => clean(artist?.name, 80)).filter(Boolean) : [];
    const link = typeof row.link === 'string' ? row.link : row.video_id ? `https://www.youtube.com/watch?v=${row.video_id}` : null;
    return [
      {
        platform: 'youtube',
        kind: 'song',
        title,
        author: artists.join(', ') || null,
        link,
        rank: Number.isFinite(row.position) ? Number(row.position) : null,
        plays: Number.isFinite(row.views) ? Number(row.views) : null,
        raw: { video_id: row.video_id, views: row.views, artists }
      }
    ];
  });
}
