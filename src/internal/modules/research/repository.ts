// Provider adapters: one function per protocol, each returning the studio's own shapes.
// They throw on failure; the service decides what to fall back to.
import { clean, htmlToText } from './html.ts';
import { requestJson, UA } from './http.ts';
import type { FetchedPage, ImageCandidate, SearchResult, WebProvider, WebUsage } from './model.ts';

const TEXT_LIMIT = 12_000;

export const webUsage: WebUsage = { calls: 0, usd: 0 };

type Row = Record<string, any>;
interface Target {
  base: string;
  provider: WebProvider;
  bearer: Record<string, string>;
}

function target(provider: WebProvider): Target {
  return {
    base: provider.base_url.replace(/\/+$/, '').replace(/\/search\.json$/, ''),
    provider,
    bearer: provider.secret ? { authorization: `Bearer ${provider.secret}` } : {}
  };
}

function bill(usd: unknown) {
  webUsage.calls += 1;
  webUsage.usd += Number(usd) || 0;
}

export function toPage(url: string, title: unknown, text: string): FetchedPage {
  return { url, title: clean(title, 200) || new URL(url).hostname, text: text.slice(0, TEXT_LIMIT), truncated: text.length > TEXT_LIMIT };
}

type SearchAdapter = (target: Target, query: string, limit: number, language: string) => Promise<SearchResult[]>;

const SEARCH: Record<string, SearchAdapter> = {
  async searxng({ base }, query, _limit, language) {
    const data = await requestJson<Row>(`${base}/search?${new URLSearchParams({ q: query, format: 'json', language })}`);
    return (data.results ?? []).map((row: Row) => ({ title: clean(row.title, 200), url: row.url, snippet: clean(row.content) }));
  },
  async serpapi({ base, provider }, query, limit, language) {
    const params = new URLSearchParams({
      engine: 'google',
      q: query,
      num: String(limit),
      hl: language.slice(0, 5),
      api_key: provider.secret
    });
    const data = await requestJson<Row>(`${base}/search.json?${params}`);
    bill(0);
    return (data.organic_results ?? []).map((row: Row) => ({ title: clean(row.title, 200), url: row.link, snippet: clean(row.snippet) }));
  },
  async tavily({ base, bearer }, query, limit) {
    const data = await requestJson<Row>(`${base}/search`, { headers: bearer, body: { query, max_results: limit, search_depth: 'basic' } });
    return (data.results ?? []).map((row: Row) => ({ title: clean(row.title, 200), url: row.url, snippet: clean(row.content) }));
  },
  async brave({ base, provider }, query, limit) {
    const data = await requestJson<Row>(`${base}/res/v1/web/search?${new URLSearchParams({ q: query, count: String(limit) })}`, {
      headers: { 'x-subscription-token': provider.secret }
    });
    return (data.web?.results ?? []).map((row: Row) => ({ title: clean(row.title, 200), url: row.url, snippet: clean(row.description) }));
  },
  async exa({ base, provider }, query, limit) {
    const data = await requestJson<Row>(`${base}/search`, {
      headers: { 'x-api-key': provider.secret },
      body: { query, numResults: limit, contents: { text: { maxCharacters: 400 } } }
    });
    return (data.results ?? []).map((row: Row) => ({ title: clean(row.title, 200), url: row.url, snippet: clean(row.text) }));
  },
  async gateway({ base, provider, bearer }, query, limit) {
    const root = base.endsWith('/v1') ? base : `${base}/v1`;
    const data = await requestJson<Row>(`${root}/search`, {
      headers: bearer,
      body: { model: provider.model || 'search', query, search_type: 'web', max_results: limit },
      timeout: 60_000
    });
    bill(data.usage?.search_cost_usd);
    return (data.results ?? []).map((row: Row) => {
      const credit = [row.metadata?.author, row.published_at?.slice(0, 10)].filter(Boolean).join(', ');
      return {
        title: clean(row.title, 200),
        url: row.url,
        snippet: clean([row.snippet || row.content, credit && `(${credit})`].filter(Boolean).join(' '))
      };
    });
  },
  /** Responses API with the hosted web_search tool: its citations are the results. */
  async openai({ base, provider, bearer }, query) {
    const root = base.endsWith('/v1') ? base : `${base}/v1`;
    const data = await requestJson<Row>(`${root}/responses`, {
      headers: bearer,
      body: {
        model: provider.model || 'gpt-5-search-api',
        tools: [{ type: 'web_search' }],
        input: `Search the web for: ${query}. Answer with the key facts and keep the source URLs.`,
        max_output_tokens: 700
      },
      timeout: 60_000
    });
    const parts: Row[] = (data.output ?? []).flatMap((item: Row) => item.content ?? []);
    const answer = clean(parts.map((part) => part.text ?? '').join(' '));
    const cited = new Map<string, Row>(
      parts
        .flatMap((part) => part.annotations ?? [])
        .filter((note: Row) => note.type === 'url_citation')
        .map((note: Row) => [note.url, note])
    );
    return [...cited.values()].map((note, index) => ({ title: clean(note.title, 200), url: note.url, snippet: index === 0 ? answer : '' }));
  }
};

const FETCH: Record<string, (target: Target, url: string) => Promise<FetchedPage>> = {
  async firecrawl({ base, bearer }, url) {
    const { data } = await requestJson<Row>(`${base}/scrape`, {
      headers: bearer,
      body: { url, formats: ['markdown'], onlyMainContent: true }
    });
    return toPage(data?.metadata?.sourceURL || url, data?.metadata?.title, data?.markdown ?? '');
  },
  async exa({ base, provider }, url) {
    const data = await requestJson<Row>(`${base}/contents`, {
      headers: { 'x-api-key': provider.secret },
      body: { urls: [url], text: { maxCharacters: TEXT_LIMIT } }
    });
    return toPage(data.results?.[0]?.url || url, data.results?.[0]?.title, data.results?.[0]?.text ?? '');
  },
  async gateway({ base, provider, bearer }, url) {
    const root = base.endsWith('/v1') ? base : `${base}/v1`;
    const data = await requestJson<Row>(`${root}/web/fetch`, {
      headers: bearer,
      body: { model: provider.model || 'fetch', url, format: 'markdown' },
      timeout: 60_000
    });
    bill(data.usage?.fetch_cost_usd);
    return toPage(data.url || url, data.title, data.content?.text ?? '');
  },
  async jina({ base, bearer }, url) {
    const res = await fetch(`${base}/${url}`, { headers: { accept: 'text/plain', ...bearer }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(String(res.status));
    const text = await res.text();
    return toPage(url, /^Title:\s*(.+)$/m.exec(text)?.[1], text);
  }
};

const IMAGES: Record<string, (target: Target, query: string, limit: number) => Promise<ImageCandidate[]>> = {
  async serpapi({ base, provider }, query) {
    const data = await requestJson<Row>(
      `${base}/search.json?${new URLSearchParams({ engine: 'google_images', q: query, api_key: provider.secret })}`
    );
    bill(0);
    return (data.images_results ?? []).map((row: Row) => ({
      imageUrl: row.original,
      pageUrl: row.link,
      title: clean(row.title, 160),
      via: 'serpapi'
    }));
  },
  async searxng({ base }, query) {
    const data = await requestJson<Row>(
      `${base}/search?${new URLSearchParams({ q: query, format: 'json', categories: 'images', safesearch: '1' })}`
    );
    return (data.results ?? []).map((row: Row) => ({
      imageUrl: row.img_src,
      pageUrl: row.url,
      title: clean(row.title, 160),
      via: 'searxng'
    }));
  },
  async tavily({ base, bearer }, query, limit) {
    const data = await requestJson<Row>(`${base}/search`, { headers: bearer, body: { query, include_images: true, max_results: limit } });
    return (data.images ?? []).map((image: string | Row) => {
      const url = typeof image === 'string' ? image : image.url;
      return { imageUrl: url, pageUrl: url, title: clean(query, 160), via: 'tavily' };
    });
  },
  async brave({ base, provider }, query, limit) {
    const params = new URLSearchParams({ q: query, count: String(limit), safesearch: 'strict' });
    const data = await requestJson<Row>(`${base}/res/v1/images/search?${params}`, { headers: { 'x-subscription-token': provider.secret } });
    return (data.results ?? []).map((row: Row) => ({
      imageUrl: row.properties?.url,
      pageUrl: row.url,
      title: clean(row.title, 160),
      via: 'brave'
    }));
  }
};

export async function providerSearch(provider: WebProvider, query: string, limit: number, language: string): Promise<SearchResult[]> {
  const rows = await SEARCH[provider.protocol](target(provider), query, limit, language);
  return rows.filter((row) => /^https?:/.test(row.url)).slice(0, limit);
}

export function providerFetch(provider: WebProvider, url: string): Promise<FetchedPage> {
  return FETCH[provider.protocol](target(provider), url);
}

/** Empty when the provider has no image endpoint. */
export async function providerImages(provider: WebProvider, query: string, limit: number): Promise<ImageCandidate[]> {
  return (await IMAGES[provider.protocol]?.(target(provider), query, limit)) ?? [];
}

/** Keyless searches used when no provider answers. */
export async function duckDuckGo(query: string, limit: number): Promise<SearchResult[]> {
  const res = await fetch('https://lite.duckduckgo.com/lite/', {
    method: 'POST',
    headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ q: query }),
    signal: AbortSignal.timeout(12_000)
  });
  const html = await res.text();
  const snippets = [...html.matchAll(/class="result-snippet"[^>]*>([\s\S]{0,400}?)<\//gi)].map((match) => clean(htmlToText(match[1])));
  return [...html.matchAll(/href="\/\/duckduckgo\.com\/l\/\?uddg=([^"&]+)[^"]*"[^>]*>([\s\S]{0,300}?)<\/a>/gi)]
    .map((match, index) => ({ title: htmlToText(match[2]), url: decodeURIComponent(match[1]), snippet: snippets[index] ?? '' }))
    .filter((row) => row.title && /^https?:/.test(row.url) && !row.url.includes('duckduckgo.com'))
    .slice(0, limit);
}

export async function wikipedia(query: string, limit: number, language: string): Promise<SearchResult[]> {
  const host = `https://${language === 'en' ? 'en' : 'id'}.wikipedia.org`;
  const data = await requestJson<Row>(
    `${host}/w/api.php?${new URLSearchParams({ action: 'query', list: 'search', srsearch: query, srlimit: String(limit), format: 'json' })}`
  );
  return (data.query?.search ?? []).map((row: Row) => ({
    title: row.title,
    url: `${host}/wiki/${encodeURIComponent(row.title.replace(/ /g, '_'))}`,
    snippet: clean(htmlToText(row.snippet))
  }));
}
