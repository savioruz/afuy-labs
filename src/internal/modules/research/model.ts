/** A routed web provider with its decrypted key. */
export interface WebProvider {
  protocol: string;
  base_url: string;
  model: string;
  secret: string;
  label: string;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface FetchedPage {
  url: string;
  title: string;
  text: string;
  truncated: boolean;
}

export interface ImageCandidate {
  imageUrl: string;
  pageUrl: string;
  title: string;
  via: string;
}

/** Cost reported by providers that bill per call (the gateway returns it in `usage`). */
export interface WebUsage {
  calls: number;
  usd: number;
}
