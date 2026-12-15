import type { LlmEndpoint } from '../llm/model.ts';
import type { WebProvider } from '../research/model.ts';

/** One picture the planner asked for. */
export interface ImageRequest {
  key: string;
  /** Where to look first. The other source is the fallback when it is routed. */
  source: 'search' | 'generate';
  /** Search words that name the real subject. */
  query: string;
  /** Prompt for the image generator. */
  prompt: string;
  /** What the viewer should recognise in it. */
  shows: string;
}

/** A picture stored in the project. */
export interface ProjectImage {
  key: string;
  /** Path relative to the project, e.g. assets/hero.jpg */
  file: string;
  width: number;
  height: number;
  shows: string;
  origin: 'search' | 'generate';
  /** Page to credit, for photos found on the web. */
  page: string | null;
  title: string;
}

export interface ImageRoutes {
  search: WebProvider | null;
  generator: LlmEndpoint | null;
}
