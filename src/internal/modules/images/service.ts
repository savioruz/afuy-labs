// Turns the planner's picture requests into files in the project, so no film depends on an
// agent remembering to search, download and cite.
import fs from 'node:fs';
import path from 'node:path';
import { messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import { imageSize, litShare } from '../render/service.ts';
import { getImage } from '../research/http.ts';
import { searchImages } from '../research/service.ts';
import type { ImageRequest, ImageRoutes, ProjectImage } from './model.ts';
import { generateImage } from './repository.ts';

/** Below this the photo would be visibly upsampled on a 1080 px wide film. */
const MIN_SIDE = 480;
const CANDIDATES = 10;
/** A photo with less light than this reads as a black screen on a phone. */
const MIN_LIT = 0.25;

interface AcquireInput {
  projectDir: string;
  language: string;
  routes: ImageRoutes;
  log: (line: string) => void;
  /** False when this film may only use generated 2D illustrations; never search the web. */
  allowSearch?: boolean;
}

/** Fetch every requested picture in parallel. Requests no source could satisfy are left out. */
export async function acquireImages(requests: ImageRequest[], input: AcquireInput): Promise<ProjectImage[]> {
  fs.mkdirSync(path.join(input.projectDir, 'assets'), { recursive: true });
  const used = new Set<string>();
  const images = await Promise.all(requests.map((request) => acquire(request, input, used)));
  return images.filter((image) => image !== null);
}

async function acquire(request: ImageRequest, input: AcquireInput, used: Set<string>): Promise<ProjectImage | null> {
  const allowSearch = input.allowSearch !== false;
  const sources = !allowSearch
    ? ([fromGenerator] as const)
    : request.source === 'generate'
      ? ([fromGenerator, fromSearch] as const)
      : ([fromSearch, fromGenerator] as const);
  for (const source of sources) {
    const image = await source(request, input, used);
    if (image) {
      input.log(
        t('logs.images.found', {
          key: image.key,
          file: image.file,
          width: image.width,
          height: image.height,
          source: image.origin === 'search' ? (image.page ?? '') : t('logs.images.generatorSource')
        })
      );
      return image;
    }
  }
  input.log(t('logs.images.missing', { key: request.key, query: request.query }));
  return null;
}

async function fromSearch(
  request: ImageRequest,
  { projectDir, language, routes, log }: AcquireInput,
  used: Set<string>
): Promise<ProjectImage | null> {
  const candidates = await searchImages({ query: request.query, limit: CANDIDATES, language, provider: routes.search, notice: log });
  // Search engines rank by relevance; only move a candidate down when its title shares no word with the query.
  // A picture harvested from a page has no such rank, so there the shared word is required.
  const words = request.query
    .toLowerCase()
    .split(/[^\p{L}\d]+/u)
    .filter((word) => word.length > 2);
  const related = (text: string) => words.some((word) => text.toLowerCase().includes(word));
  candidates.sort((a, b) => Number(related(`${b.title} ${b.imageUrl}`)) - Number(related(`${a.title} ${a.imageUrl}`)));
  let dark: (() => ProjectImage | null) | null = null;
  for (const candidate of candidates) {
    if (used.has(candidate.imageUrl) || (candidate.via === 'page' && !related(`${candidate.title} ${candidate.imageUrl}`))) continue;
    used.add(candidate.imageUrl);
    try {
      const { bytes, ext } = await getImage(candidate.imageUrl);
      const keep = (): ProjectImage | null => {
        const image = store(projectDir, request, bytes, ext);
        return image && { ...image, origin: 'search', page: candidate.pageUrl || candidate.imageUrl, title: candidate.title };
      };
      const image = keep();
      if (!image) continue;
      if (litShare(path.join(projectDir, image.file)) >= MIN_LIT) return image;
      dark ??= keep;
    } catch {
      // Hotlink protection and dead links are common; the next candidate is the answer.
    }
  }
  return dark?.() ?? null;
}

async function fromGenerator(request: ImageRequest, { projectDir, routes, log }: AcquireInput): Promise<ProjectImage | null> {
  if (!routes.generator) return null;
  try {
    const image = store(projectDir, request, await generateImage(routes.generator, request.prompt), 'png');
    return image && { ...image, origin: 'generate', page: null, title: request.shows };
  } catch (error) {
    log(t('logs.images.generatorError', { key: request.key, reason: messageOf(error) }));
    return null;
  }
}

/** Write the picture and measure it; pictures too small for the film are removed again. */
function store(
  projectDir: string,
  request: ImageRequest,
  bytes: Buffer,
  ext: string
): Pick<ProjectImage, 'key' | 'file' | 'width' | 'height' | 'shows'> | null {
  const file = path.posix.join('assets', `${request.key}.${ext}`);
  const target = path.join(projectDir, file);
  fs.writeFileSync(target, bytes);
  const size = imageSize(target);
  if (!size || Math.min(size.width, size.height) < MIN_SIDE) {
    fs.rmSync(target);
    return null;
  }
  return { key: request.key, file, ...size, shows: request.shows };
}
