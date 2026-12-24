// Channels (stored as niches) group topics. A topic is the unit a video is made from;
// classifying a topic picks the channel it serves and drafts its title and brief.
import fs from 'node:fs';
import path from 'node:path';
import { config, paths, toDataRef } from '../../shared/config.ts';
import { tx } from '../../shared/db.ts';
import { AppError } from '../../shared/errors.ts';
import { findCharacter, setChannelCharacter } from '../characters/service.ts';
import { findPreset } from '../presets/repository.ts';
import { imageSize } from '../render/service.ts';
import { parseLogo, parseNiche, parseTopics, type Classification, type LogoChange } from './dto.ts';
import { TOPIC_STATUSES, type ChannelBrief } from './model.ts';
import {
  deleteNiche,
  findNiche,
  findNicheByName,
  findTopic,
  insertNiche,
  insertTopic,
  listPlatformNames,
  saveClassification,
  saveNiche,
  saveNicheLogo,
  saveNichePlatforms,
  saveTopicNiche,
  saveTopicStatus
} from './repository.ts';

/** Smaller logos turn to mush on a 1080 px wide end card. */
const LOGO_MIN_SIDE = 64;

const channelDir = (id: number) => path.join(paths.channels, String(id));

/** Store an uploaded logo; a file that does not decode as a picture is refused. */
async function storeLogo(id: number, { file, ext }: NonNullable<LogoChange['upload']>): Promise<string> {
  fs.mkdirSync(channelDir(id), { recursive: true });
  // A new name per upload, so a browser never shows the cached old logo.
  const target = path.join(channelDir(id), `logo-${Date.now()}.${ext}`);
  fs.writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  const size = imageSize(target);
  if (!size || Math.min(size.width, size.height) < LOGO_MIN_SIDE) {
    fs.rmSync(target, { force: true });
    throw new AppError('errors.niche.logoInvalid');
  }
  return toDataRef(target);
}

const dropLogo = (logoPath: string | null) => logoPath && fs.rmSync(path.join(config.dataDir, logoPath), { force: true });

function parseChannel(form: FormData, id: number | null) {
  const channel = parseNiche(form);
  const sameName = findNicheByName(channel.name);
  if (sameName && sameName.id !== id) throw new AppError('errors.niche.exists', { name: channel.name });
  if (!channel.presetIds.every((presetId) => findPreset(presetId)?.enabled)) throw new AppError('errors.niche.platforms');
  const selected = form.get('characterId');
  const characterId = selected === null ? undefined : String(selected) === '' ? null : Number(selected);
  if (
    characterId !== undefined &&
    characterId !== null &&
    (!Number.isSafeInteger(characterId) || characterId <= 0 || !findCharacter(characterId))
  )
    throw new AppError('errors.generic');
  return { ...channel, characterId };
}

export async function createChannel(form: FormData): Promise<string> {
  const channel = parseChannel(form, null);
  const { upload } = parseLogo(form);
  const id = tx(() => {
    const created = insertNiche(channel);
    saveNichePlatforms(created, channel.presetIds);
    if (channel.characterId !== undefined) setChannelCharacter(created, channel.characterId);
    return created;
  });
  if (upload) {
    try {
      saveNicheLogo(id, await storeLogo(id, upload));
    } catch (error) {
      removeChannel(id);
      throw error;
    }
  }
  return channel.name;
}

export async function updateChannel(id: number, form: FormData) {
  const current = findNiche(id);
  if (!current) throw new AppError('errors.niche.notFound');
  const channel = parseChannel(form, id);
  const { upload, remove } = parseLogo(form);
  const logo = upload ? await storeLogo(id, upload) : remove ? null : current.logo_path;
  tx(() => {
    saveNiche(id, channel);
    saveNichePlatforms(id, channel.presetIds);
    saveNicheLogo(id, logo);
    if (channel.characterId !== undefined) setChannelCharacter(id, channel.characterId);
  });
  if (logo !== current.logo_path) dropLogo(current.logo_path);
}

/** Topics and videos of the channel stay; they just no longer belong to it. */
export function removeChannel(id: number) {
  if (!findNiche(id)) throw new AppError('errors.niche.notFound');
  deleteNiche(id);
  fs.rmSync(channelDir(id), { recursive: true, force: true });
}

export function channelBrief(id: number): ChannelBrief | null {
  const niche = findNiche(id);
  if (!niche) return null;
  const logo = niche.logo_path ? path.join(config.dataDir, niche.logo_path) : null;
  return {
    name: niche.name,
    handle: niche.handle,
    logo: logo && fs.existsSync(logo) ? logo : null,
    about: niche.description,
    audience: niche.audience,
    platforms: listPlatformNames(id),
    illustrationOnly: Boolean(niche.illustration_only)
  };
}

/** Add one topic per line of `text`; returns how many were added. */
export function createTopics(text: unknown, nicheId: number | null): number {
  const topics = parseTopics(text);
  if (nicheId && !findNiche(nicheId)) throw new AppError('errors.niche.notFound');
  tx(() => topics.forEach((topic) => insertTopic(topic, nicheId, 'inbox')));
  return topics.length;
}

export function moveTopic(id: number, nicheId: number | null) {
  if (!findTopic(id)) throw new AppError('errors.topic.notFound');
  if (nicheId && !findNiche(nicheId)) throw new AppError('errors.niche.notFound');
  saveTopicNiche(id, nicheId);
}

export function setTopicStatus(id: number, status: string) {
  const known = TOPIC_STATUSES.find((value) => value === status);
  if (!known) throw new AppError('errors.topic.status');
  saveTopicStatus(id, known);
}

/** Store a classification. A topic no channel fits stays without one; channels are never created here. */
export function applyClassification(topicId: number, result: Classification) {
  saveClassification(topicId, result);
}
