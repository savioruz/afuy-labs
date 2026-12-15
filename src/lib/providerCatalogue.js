// Provider catalogue shared by the server (validation) and the settings UI (choices).
// Keep provider kinds, their protocols and defaults in one place.

/** @type {Record<string, string>} */
export const KIND_LABELS = {
  agent: 'LLM / agent',
  tts: 'Text to speech',
  image_gen: 'Image generator',
  web_search: 'Web search',
  web_fetch: 'Web fetch',
  image_search: 'Image search'
};

/** @type {Record<string, string>} */
export const PROTOCOL_LABELS = {
  openai: 'OpenAI-compatible',
  anthropic: 'Anthropic',
  elevenlabs: 'ElevenLabs',
  replicate: 'Replicate',
  searxng: 'SearXNG (self-hosted, tanpa key)',
  tavily: 'Tavily',
  brave: 'Brave Search',
  firecrawl: 'Firecrawl (scrape)',
  exa: 'Exa (search / contents)',
  jina: 'Jina Reader (tanpa key)',
  gateway: 'Gateway /v1/search + /v1/web/fetch',
  serpapi: 'SerpAPI (Google, tanpa perlu Google key)'
};

/** Protocols a kind can actually use. @type {Record<string, string[]>} */
export const KIND_PROTOCOLS = {
  agent: ['openai', 'anthropic'],
  tts: ['openai', 'elevenlabs'],
  image_gen: ['openai', 'replicate'],
  web_search: ['searxng', 'tavily', 'brave', 'exa', 'serpapi', 'openai', 'gateway'],
  web_fetch: ['firecrawl', 'exa', 'jina', 'gateway'],
  image_search: ['serpapi', 'searxng', 'tavily', 'brave']
};

/** @type {Record<string, {protocol: string, base_url: string, model: string}>} */
export const KIND_DEFAULTS = {
  agent: { protocol: 'anthropic', base_url: 'https://api.anthropic.com', model: 'claude-sonnet-4-5' },
  tts: { protocol: 'openai', base_url: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts' },
  image_gen: { protocol: 'openai', base_url: 'https://api.openai.com/v1', model: 'gpt-image-1' },
  web_search: { protocol: 'searxng', base_url: 'http://localhost:8080', model: '' },
  web_fetch: { protocol: 'firecrawl', base_url: 'https://api.firecrawl.dev/v2', model: '' },
  image_search: { protocol: 'serpapi', base_url: 'https://serpapi.com', model: 'google_images' }
};

export const KEYLESS_PROTOCOLS = ['searxng', 'jina'];

/** @param {string} kind @returns {string[]} */
export const protocolsFor = (kind) => KIND_PROTOCOLS[kind] ?? [];
