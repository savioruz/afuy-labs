// Provider catalogue shared by the server (validation) and the settings UI (choices).
// Keep provider kinds, their protocols and defaults in one place.

// Values are message keys looked up through the i18n catalogue (`provider.kind.*`, `provider.protocol.*`).
// Values are message keys looked up through the i18n catalogue (`provider.kind.*`, `provider.protocol.*`).
/** @type {Record<string, string>} */
export const KIND_LABELS = {
  agent: 'provider.kind.agent',
  tts: 'provider.kind.tts',
  image_gen: 'provider.kind.image_gen',
  web_search: 'provider.kind.web_search',
  web_fetch: 'provider.kind.web_fetch',
  image_search: 'provider.kind.image_search'
};

/** @type {Record<string, string>} */
export const PROTOCOL_LABELS = {
  openai: 'provider.protocol.openai',
  anthropic: 'provider.protocol.anthropic',
  elevenlabs: 'provider.protocol.elevenlabs',
  replicate: 'provider.protocol.replicate',
  searxng: 'provider.protocol.searxng',
  tavily: 'provider.protocol.tavily',
  brave: 'provider.protocol.brave',
  firecrawl: 'provider.protocol.firecrawl',
  exa: 'provider.protocol.exa',
  jina: 'provider.protocol.jina',
  gateway: 'provider.protocol.gateway',
  serpapi: 'provider.protocol.serpapi'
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
