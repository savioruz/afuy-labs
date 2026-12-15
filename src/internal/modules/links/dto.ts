import { AppError } from '../../shared/errors.ts';
import type { LinkPlatform } from './model.ts';

export interface ParsedLink {
  platform: LinkPlatform;
  url: string;
  /** YouTube video id, null for TikTok. */
  videoId: string | null;
  /** TikTok author from the URL path, when the link is not a short redirect. */
  author: string | null;
}

const HOSTS: Record<LinkPlatform, RegExp> = {
  tiktok: /(^|\.)tiktok\.com$/i,
  youtube: /(^|\.)(youtube\.com|youtu\.be)$/i
};

/** Accepts full links and links pasted without https://; only TikTok and YouTube videos. */
export function parseLink(raw: unknown): ParsedLink {
  let text = String(raw ?? '').trim();
  if (!text) throw new AppError('errors.links.empty');
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  if (!URL.canParse(text)) throw new AppError('errors.links.invalid');
  const url = new URL(text);
  if (!/^https?:$/.test(url.protocol)) throw new AppError('errors.links.invalid');
  if (HOSTS.youtube.test(url.hostname)) {
    const videoId = youtubeId(url);
    if (!videoId) throw new AppError('errors.links.youtubeVideoOnly');
    return { platform: 'youtube', url: `https://www.youtube.com/watch?v=${videoId}`, videoId, author: null };
  }
  if (HOSTS.tiktok.test(url.hostname)) {
    url.protocol = 'https:';
    url.search = '';
    url.hash = '';
    const author = /\/@([^/]+)\/video\/\d+/.exec(url.pathname)?.[1] ?? null;
    return { platform: 'tiktok', url: url.href, videoId: null, author: author ? decodeURIComponent(author) : null };
  }
  throw new AppError('errors.links.unsupported', { host: url.hostname });
}

function youtubeId(url: URL): string | null {
  const id = (value: string | null) => (value && /^[\w-]{11}$/.test(value) ? value : null);
  if (url.hostname.endsWith('youtu.be')) return id(url.pathname.split('/').filter(Boolean)[0] ?? null);
  if (url.pathname === '/watch') return id(url.searchParams.get('v'));
  const shorts = /^\/(?:shorts|embed|live)\/([\w-]{11})(?:\/|$)/.exec(url.pathname);
  return shorts ? id(shorts[1]) : null;
}

/** #tags from a caption, without the # and without repeats. */
export function hashtagsOf(text: string): string[] {
  return [...new Set([...text.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((match) => match[1]))].slice(0, 15);
}
