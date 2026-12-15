export type LinkPlatform = 'tiktok' | 'youtube';

export interface LinkMusic {
  title: string;
  author: string | null;
}

/** What a public video page tells us; the film is written fresh from its idea. */
export interface LinkDigest {
  platform: LinkPlatform;
  url: string;
  author: string | null;
  title: string | null;
  caption: string;
  hashtags: string[];
  music: LinkMusic | null;
  durationS: number | null;
  /** How the data was read: the page itself (free) or SerpAPI (one credit). */
  via: 'page' | 'serpapi';
}

export interface LinkAnalysis {
  digest: LinkDigest;
  nicheId: number | null;
  channelName: string | null;
  suggestedChannel: string | null;
  title: string;
  brief: string;
  duration: number;
  confidence: number;
  reason: string | null;
  classifier: string;
}
