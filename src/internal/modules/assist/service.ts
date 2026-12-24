// LLM help outside a production job: briefs, topic setup and niche classification.
import { AppError } from '../../shared/errors.ts';
import type { Voice } from '../audio/model.ts';
import { listVoices } from '../audio/repository.ts';
import { clientFor } from '../llm/service.ts';
import { providerFor, requireProviderFor } from '../providers/service.ts';
import { styleWithVersions } from '../styles/service.ts';
import { parseBrief, parseClassification, parseMusicIdea, parseSetup } from './dto.ts';
import type {
  Answered,
  BriefRequest,
  MusicIdea,
  MusicIdeaRequest,
  SetupRequest,
  SetupSuggestion,
  TopicClassification,
  TopicRequest
} from './model.ts';
import {
  briefRequest,
  briefSystem,
  classifyRequest,
  classifySystem,
  musicIdeaRequest,
  musicIdeaSystem,
  setupRequest,
  setupSystem
} from './prompt.ts';

const STYLE_CHARS = 2200;
/** Enough voices to choose from without filling the prompt. */
const VOICE_LIMIT = 14;
const VOICE_CACHE_MS = 10 * 60_000;

const voiceCache = new Map<number, { at: number; voices: Voice[] }>();

async function ask(system: string, text: string): Promise<{ text: string; answered: Answered }> {
  const provider = requireProviderFor('agent');
  const reply = await clientFor(provider).send(system, [{ role: 'user', text }]);
  return {
    text: reply.text,
    answered: { provider: provider.label, model: provider.model, tokensIn: reply.usage.in, tokensOut: reply.usage.out }
  };
}

/** Voices of the routed TTS provider. A suggestion works without them, so an outage yields none. */
async function routedVoices(): Promise<Voice[]> {
  const provider = providerFor('tts');
  if (!provider) return [];
  const cached = voiceCache.get(provider.id);
  if (cached && Date.now() - cached.at < VOICE_CACHE_MS) return cached.voices;
  try {
    const voices = (await listVoices(provider)).slice(0, VOICE_LIMIT);
    voiceCache.set(provider.id, { at: Date.now(), voices });
    return voices;
  } catch {
    return [];
  }
}

export async function suggestBrief(request: BriefRequest): Promise<Answered & { brief: string }> {
  const style = styleWithVersions(request.styleId);
  if (!style) throw new AppError('errors.model.styleFirst');
  const { text, answered } = await ask(
    briefSystem(request, { name: style.style.name, content: style.content.slice(0, STYLE_CHARS) }),
    briefRequest(request)
  );
  return { brief: parseBrief(text), ...answered };
}

/** Topic, style and mood for a music short, from its song, artist and (optional) draft. */
export async function suggestMusicIdea(request: MusicIdeaRequest): Promise<Answered & MusicIdea> {
  if (!request.styles.length) throw new AppError('errors.video.noStylesActive');
  const { text, answered } = await ask(musicIdeaSystem(request), musicIdeaRequest(request));
  return { ...parseMusicIdea(text, request), ...answered };
}

/** Topic-only setup, constrained to the styles, niches and voices the studio has. */
export async function suggestSetup(request: SetupRequest): Promise<Answered & SetupSuggestion> {
  const voices = await routedVoices();
  const { text, answered } = await ask(setupSystem(voices.length > 0), setupRequest(request, voices));
  return { ...parseSetup(text, request, voices), ...answered };
}

export async function classifyTopic(request: TopicRequest): Promise<TopicClassification & { classifier: string }> {
  const { text, answered } = await ask(classifySystem(request), classifyRequest(request));
  return { ...parseClassification(text, request), classifier: `${answered.provider} · ${answered.model}` };
}
