// Web research for the planner: search, page fetch and photo search. A provider that fails
// is reported and falls through to the next source, so research never stops a film.
import { messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { extractImages, htmlToText, pageTitle, photoUrl } from './html.ts';
import { getPage } from './http.ts';
import type { FetchedPage, ImageCandidate, SearchResult, WebProvider } from './model.ts';
import { duckDuckGo, providerFetch, providerImages, providerSearch, toPage, wikipedia } from './repository.ts';

type Notice = (line: string) => void;

interface SearchInput {
  query: string;
  limit: number;
  language: string;
  provider: WebProvider | null;
  notice?: Notice;
}

/** The configured provider, then keyless DuckDuckGo Lite, then Wikipedia. */
export async function searchWeb({ query, limit, language, provider, notice = () => {} }: SearchInput): Promise<SearchResult[]> {
  const sources: [string, () => Promise<SearchResult[]>][] = [
    ['DuckDuckGo', () => duckDuckGo(query, limit)],
    ['Wikipedia', () => wikipedia(query, limit, language)]
  ];
  if (provider) sources.unshift([provider.label, () => providerSearch(provider, query, limit, language)]);
  for (const [name, search] of sources) {
    try {
      const rows = await search();
      if (rows.length) return rows;
    } catch (error) {
      notice(t('logs.research.webSearch', { name, reason: messageOf(error) }));
    }
  }
  return [];
}

/** One page as text, through the routed provider or the built-in fetcher. */
export async function fetchPage(url: string, provider: WebProvider | null, notice: Notice = () => {}): Promise<FetchedPage> {
  if (provider) {
    try {
      const page = await providerFetch(provider, url);
      if (page.text.trim()) return page;
    } catch (error) {
      notice(t('logs.research.webFetch', { name: provider.label, reason: messageOf(error) }));
    }
  }
  const { body, type, url: finalUrl } = await getPage(url);
  return toPage(finalUrl, pageTitle(body), type.includes('json') ? body : htmlToText(body));
}

/**
 * Candidate photos for a query: the provider's image search when it has one, topped up with
 * the photos that the best web results advertise.
 */
export async function searchImages({ query, limit, language, provider, notice = () => {} }: SearchInput): Promise<ImageCandidate[]> {
  const found = new Map<string, ImageCandidate>();
  const add = (candidate: ImageCandidate) => {
    const imageUrl = photoUrl(candidate.imageUrl, candidate.pageUrl || undefined);
    if (imageUrl && !found.has(imageUrl)) found.set(imageUrl, { ...candidate, imageUrl });
  };
  if (provider) {
    // Harvesting pages is a much weaker source, so a failed image search gets a second try.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        for (const candidate of await providerImages(provider, query, limit)) add(candidate);
        break;
      } catch (error) {
        notice(t('logs.research.imageSearch', { name: provider.label, attempt, reason: messageOf(error) }));
      }
    }
  }
  if (found.size < limit) {
    const pages = await searchWeb({ query, limit: 4, language, provider: provider?.protocol === 'serpapi' ? null : provider, notice });
    const harvested = await Promise.allSettled(
      pages.map(async (page) => {
        const { body, url } = await getPage(page.url);
        return extractImages(body, url)
          .slice(0, 2)
          .map((imageUrl) => ({ imageUrl, pageUrl: url, title: page.title, via: 'page' }));
      })
    );
    for (const result of harvested) if (result.status === 'fulfilled') result.value.forEach(add);
  }
  return [...found.values()].slice(0, limit);
}
