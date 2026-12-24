const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name])
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function pageTitle(html: string): string {
  return clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1], 200);
}

/** One line of plain text, at most `max` characters. */
export function clean(value: unknown, max = 300): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const IMAGE_FILE = /\.(jpe?g|png|webp|avif)(\?|$)/i;
const DECORATION = /(logo|icon|sprite|avatar|badge|favicon|tracking|pixel|spacer|apple-touch|placeholder)/i;

/** Absolute URL of a photo, or null for data URIs, page furniture and unknown formats. */
export function photoUrl(value: string | undefined, pageUrl?: string): string | null {
  const raw = (value ?? '').trim().replace(/&amp;/g, '&');
  if (!URL.canParse(raw, pageUrl)) return null;
  const url = new URL(raw, pageUrl);
  url.hash = '';
  return /^https?:$/.test(url.protocol) && IMAGE_FILE.test(url.href) && !DECORATION.test(url.pathname) ? url.href : null;
}

/** Photos a page advertises, best first: og:image/twitter:image, JSON-LD, then large <img> tags. */
export function extractImages(html: string, pageUrl: string): string[] {
  const attribute = (tag: string, name: string) => new RegExp(`\\s${name}=["']([^"']+)["']`, 'i').exec(tag)?.[1];
  const found = [
    ...[...html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)[^"']*["'][^>]*>/gi)].map(([tag]) =>
      attribute(tag, 'content')
    ),
    ...[...html.matchAll(/"image"\s*:\s*\[?\s*"([^"]+)"/g)].map((match) => match[1]),
    ...[...html.matchAll(/<img\b[^>]*>/gi)]
      .filter(([tag]) => ['width', 'height'].every((side) => Number.parseInt(attribute(tag, side) ?? '9999', 10) >= 320))
      .map(([tag]) => attribute(tag, 'src') ?? attribute(tag, 'data-src'))
  ];
  return [...new Set(found.flatMap((value) => photoUrl(value, pageUrl) ?? []))].slice(0, 8);
}
