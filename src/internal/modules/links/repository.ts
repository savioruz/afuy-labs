// Read one video's public data. The page itself is free; SerpAPI is the fallback.
import { clean } from '../research/html.ts';
import { getPage, requestJson } from '../research/http.ts';
import { serpapiCall } from '../research/serpapi.ts';
import { hashtagsOf, type ParsedLink } from './dto.ts';
import type { LinkDigest } from './model.ts';

type Json = Record<string, any>;

export async function readTikTokFromPage(link: ParsedLink): Promise<LinkDigest | null> {
  const page = await getPage(link.url);
  const finalUrl = page.url;
  link.url = normalizeTikTokUrl(finalUrl);
  link.author = /\/@([^/]+)\/video\/\d+/.exec(new URL(finalUrl).pathname)?.[1] ?? link.author;
  const item = findTikTokItem(page.body);
  const meta = (property: string) =>
    new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']*)["']`, 'i').exec(page.body)?.[1] ??
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${property}["']`, 'i').exec(page.body)?.[1];
  const caption = clean(item?.desc ?? meta('og:description') ?? meta('description'), 2000);
  const title = clean(item?.author?.nickname ?? meta('og:title'), 200);
  if (!caption && !item) return null;
  const author = clean(item?.author?.uniqueId ?? link.author, 80).replace(/^@/, '') || null;
  const music = item?.music?.title ? { title: clean(item.music.title, 160), author: clean(item.music.authorName, 120) || null } : null;
  return {
    platform: 'tiktok',
    url: link.url,
    author,
    title: title || null,
    caption,
    hashtags: hashtagsOf(caption),
    music,
    durationS: Number.isFinite(item?.video?.duration) ? Math.round(item?.video?.duration ?? 0) : null,
    via: 'page'
  };
}

function normalizeTikTokUrl(url: string): string {
  const parsed = new URL(url);
  parsed.search = '';
  return parsed.href;
}

/** Find the video object in TikTok's embedded page state, whatever its nesting. */
function findTikTokItem(html: string): Json | null {
  const raw = /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!raw) return null;
  let root: unknown;
  try {
    root = JSON.parse(raw);
  } catch {
    return null;
  }
  const seen = new Set<object>();
  const walk = (node: unknown, depth: number): Json | null => {
    if (!node || typeof node !== 'object' || depth > 14 || seen.has(node)) return null;
    seen.add(node);
    if (!Array.isArray(node)) {
      const item = node as Json;
      if (typeof item.desc === 'string' && item.author && (item.video || item.music || item.id)) return item;
    }
    for (const value of Object.values(node)) {
      const found = walk(value, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return walk(root, 0);
}

export async function readYouTubeFromPage(link: ParsedLink): Promise<LinkDigest | null> {
  const id = link.videoId;
  if (!id) return null;
  let oembed: { title?: string; author_name?: string } | null = null;
  try {
    oembed = await requestJson<{ title?: string; author_name?: string }>(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`,
      { timeout: 12_000 }
    );
  } catch {
    oembed = null;
  }
  let caption = '';
  let durationS: number | null = null;
  try {
    const page = await getPage(`https://www.youtube.com/watch?v=${id}`);
    const description = /"shortDescription":"((?:\\.|[^"\\])*)"/.exec(page.body)?.[1];
    if (description) caption = clean(JSON.parse(`"${description}"`), 2000);
    if (!caption) caption = clean(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(page.body)?.[1], 2000);
    const length = /"lengthSeconds":"(\d+)"/.exec(page.body)?.[1];
    if (length) durationS = Number(length);
  } catch {
    // The page may refuse scraping; oEmbed alone still gives title and author.
  }
  const title = clean(oembed?.title, 200) || null;
  const author = clean(oembed?.author_name, 120).replace(/^@/, '') || null;
  if (!title && !caption) return null;
  return {
    platform: 'youtube',
    url: `https://www.youtube.com/watch?v=${id}`,
    author,
    title,
    caption,
    hashtags: hashtagsOf(caption),
    music: null,
    durationS,
    via: 'page'
  };
}

export async function readFromSerpapi(link: ParsedLink): Promise<LinkDigest> {
  if (link.platform === 'youtube' && link.videoId) {
    const data = await serpapiCall<Json>({ engine: 'youtube_video', v: link.videoId, hl: 'id' }, 'link', link.url);
    const caption = clean(data.description?.content, 2000);
    return {
      platform: 'youtube',
      url: link.url,
      author: clean(data.channel?.name, 120) || null,
      title: clean(data.title, 200) || null,
      caption,
      hashtags: [
        ...new Set([
          ...hashtagsOf(caption),
          ...(Array.isArray(data.keywords) ? data.keywords.slice(0, 8).map((k: unknown) => clean(k, 40)) : [])
        ])
      ],
      music: null,
      durationS: Number.isFinite(data.length_seconds) ? Number(data.length_seconds) : null,
      via: 'serpapi'
    };
  }
  const data = await serpapiCall<Json>({ engine: 'google', q: link.url, hl: 'id' }, 'link', link.url);
  const first = data.organic_results?.[0];
  const caption = clean(first?.snippet, 2000);
  const title = clean(first?.title, 200) || null;
  if (!caption && !title) throw new Error('SerpAPI returned no data for this link');
  return {
    platform: 'tiktok',
    url: link.url,
    author: link.author,
    title,
    caption,
    hashtags: hashtagsOf(caption),
    music: null,
    durationS: null,
    via: 'serpapi'
  };
}
