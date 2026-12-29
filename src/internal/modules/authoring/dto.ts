// The plan is model output: normalise it and answer with every problem at once, so the
// planner can repair it in a single turn.
import type { ImageRequest } from '../images/model.ts';
import type { NarrationLine } from '../timeline/model.ts';
import { CHARS_PER_SECOND } from '../timeline/service.ts';
import type { Source } from '../videos/model.ts';
import {
  CHARACTER_POSES,
  MEDIUMS,
  TRANSITIONS,
  type FilmPlan,
  type Medium,
  type MusicPlan,
  type MusicScene,
  type PlannedScene,
  type Redraw,
  type Transition
} from './model.ts';

type Raw = Record<string, unknown>;

const MAX_IMAGES = 8;
/** One spoken line becomes one TTS clip; longer ones read as a lecture and cannot be paced. */
const MAX_LINE = 220;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const records = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((item): item is Raw => typeof item === 'object' && item !== null) : [];
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const slug = (value: unknown) =>
  text(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
const duplicates = (values: string[]) => [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];
/** Compare labels and narration regardless of case, punctuation, or digit grouping ("2.930 m" vs "2930 m"). */
const phrase = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(\p{N}) (?=\p{N})/gu, '$1');

export interface PlanRules {
  /** Keys of the photos the user gave (user1, user2, …); empty when there are none. */
  userKeys?: string[];
  /** False when the user wants only their own photos. */
  characterExpressions?: string[];
  allowWeb?: boolean;
  /** Every image must be a generated 2D illustration; no search or user photos. */
  illustrationOnly?: boolean;
}

export function parsePlan(
  raw: Raw,
  durationS: number,
  { userKeys = [], allowWeb = true, illustrationOnly = false, characterExpressions }: PlanRules = {}
): { plan: FilmPlan; redraw: Redraw; problems: string[] } {
  const narration = records(raw.narration).map((line): NarrationLine => ({
    id: slug(line.id),
    text: text(line.text).replace(/\s+/g, ' ')
  }));
  const images = records(raw.images).map((image): ImageRequest => ({
    key: slug(image.key),
    source: image.source === 'generate' ? 'generate' : image.source === 'user' ? 'user' : 'search',
    query: text(image.query),
    prompt: text(image.prompt),
    shows: text(image.shows),
    ...(typeof image.people === 'boolean' ? { people: image.people } : {})
  }));
  const scenes = records(raw.scenes).map((scene): PlannedScene => ({
    id: slug(scene.id),
    lines: strings(scene.lines).map(slug),
    beat: text(scene.beat),
    picture: text(scene.picture),
    motion: text(scene.motion),
    onScreen: strings(scene.onScreen),
    images: strings(scene.images).map(slug),
    ...(scene.transition !== undefined ? { transition: text(scene.transition) as Transition } : {}),
    ...(scene.characterExpression !== undefined
      ? { characterExpression: text(scene.characterExpression) as PlannedScene['characterExpression'] }
      : {}),
    ...(scene.characterPose !== undefined ? { characterPose: text(scene.characterPose) as PlannedScene['characterPose'] } : {})
  }));
  const sources = records(raw.sources)
    .map((source): Source => ({ url: text(source.url), title: text(source.title), claim: text(source.claim) }))
    .filter((source) => /^https?:\/\//.test(source.url));
  const mediumInvalid = raw.medium !== undefined && !MEDIUMS.includes(raw.medium as Medium);
  const transitionInvalid = raw.transition !== undefined && !TRANSITIONS.includes(raw.transition as Transition);
  const plan: FilmPlan = {
    look: text(raw.look),
    medium: MEDIUMS.includes(raw.medium as Medium) ? (raw.medium as Medium) : 'photo',
    transition: TRANSITIONS.includes(raw.transition as Transition) ? (raw.transition as Transition) : 'dissolve',
    narration,
    images,
    scenes,
    sources
  };
  const changed = (raw.changed ?? {}) as Raw;
  return {
    plan,
    redraw: { art: changed.art === true, scenes: strings(changed.scenes).map(slug) },
    problems: [
      ...enumProblems(mediumInvalid, transitionInvalid, scenes),
      ...problemsOf(plan, durationS, userKeys, allowWeb, illustrationOnly),
      ...characterProblems(scenes, characterExpressions)
    ]
  };
}

function problemsOf(
  { look, medium = 'photo', narration, images, scenes }: FilmPlan,
  durationS: number,
  userKeys: string[],
  allowWeb: boolean,
  illustrationOnly: boolean
): string[] {
  const problems: string[] = [];
  const drawn = medium === 'cartoon' || medium === 'world';
  if (look.length < 40) problems.push('look: describe the art direction in two or more sentences.');

  if (!narration.length) problems.push('narration: at least one line is needed.');
  for (const line of narration) {
    if (!line.id || !line.text) problems.push('narration: every line needs an id and a text.');
    if (line.text.length > MAX_LINE)
      problems.push(`narration "${line.id}": ${line.text.length} characters; split it into lines of at most ${MAX_LINE}.`);
    if (/[[\]*#]|https?:/.test(line.text))
      problems.push(`narration "${line.id}": only words to be spoken, no markup, stage directions or URLs.`);
  }
  const seconds = narration.reduce((sum, line) => sum + line.text.length, 0) / CHARS_PER_SECOND;
  if (seconds < durationS * 0.5 || seconds > durationS * 1.6) {
    problems.push(
      `narration: about ${Math.round(seconds)} s of speech for a ${durationS} s film; aim for ${Math.round(durationS * CHARS_PER_SECOND * 0.85)} characters in total.`
    );
  }

  if (!drawn && !images.length) problems.push('images: the film opens on a picture, so images[0] is required.');
  if (images.length > MAX_IMAGES) problems.push(`images: at most ${MAX_IMAGES}.`);
  for (const image of images) {
    if (illustrationOnly && image.source !== 'generate') {
      problems.push(
        `images "${image.key}": this channel is illustration-only, so every image must use source "generate"; no search, web or user photos are allowed.`
      );
      continue;
    }
    if (drawn && image.source === 'search') {
      problems.push(`images "${image.key}": ${medium} films only allow source "generate" or "user", not "search".`);
      continue;
    }
    if (drawn && image.source === 'generate' && image.people !== false) {
      problems.push(`images "${image.key}": generated pictures in ${medium} films must set people: false; people are drawn by the stage.`);
    }
    if (image.source === 'user') {
      if (!image.key || !image.shows) problems.push(`images "${image.key}": a photo from the user needs its key and shows.`);
      else if (!userKeys.includes(image.key))
        problems.push(
          `images "${image.key}": source "user" is only for the user's own photos (${userKeys.join(', ') || 'there are none'}).`
        );
    } else if (!image.key || !image.query || !image.prompt || !image.shows)
      problems.push(`images "${image.key}": key, query, prompt and shows are all required; the other source is the fallback.`);
  }
  if (userKeys.length) {
    const opening = images.slice(0, userKeys.length);
    if (opening.length < userKeys.length || opening.some((image, index) => image.key !== userKeys[index] || image.source !== 'user')) {
      problems.push(`images: the user's photos must come first, in this order, with source "user": ${userKeys.join(', ')}.`);
    }
    if (!allowWeb && images.some((image) => image.source !== 'user')) {
      problems.push(
        'images: the user chose their own photos only, so list no search or generate pictures; the other pictures are drawn in code.'
      );
    }
  }

  if (!scenes.length) problems.push('scenes: at least one scene is needed.');
  for (const scene of scenes) {
    if (!scene.id || !scene.beat || !scene.picture || !scene.motion)
      problems.push(`scenes "${scene.id}": id, beat, picture and motion are required.`);
    if (!scene.lines.length) problems.push(`scenes "${scene.id}": assign at least one narration line.`);
    for (const key of scene.images)
      if (!images.some((image) => image.key === key)) problems.push(`scenes "${scene.id}": image "${key}" is not in images.`);
    const spoken = phrase(scene.lines.map((id) => narration.find((line) => line.id === id)?.text ?? '').join(' '));
    const labels = new Set<string>();
    for (const label of scene.onScreen) {
      const needle = phrase(label);
      if (!needle) continue;
      if (` ${spoken} `.includes(` ${needle} `))
        problems.push(`scenes "${scene.id}": onScreen "${label}" repeats the narration; captions already show it.`);
      if (labels.has(needle)) problems.push(`scenes "${scene.id}": onScreen "${label}" is repeated; list each text once.`);
      labels.add(needle);
    }
  }
  for (const [name, ids] of [
    ['narration', narration.map((line) => line.id)],
    ['images', images.map((image) => image.key)],
    ['scenes', scenes.map((scene) => scene.id)]
  ] as const) {
    for (const id of duplicates(ids)) problems.push(`${name}: "${id}" is used twice.`);
  }
  if (scenes.flatMap((scene) => scene.lines).join('|') !== narration.map((line) => line.id).join('|')) {
    problems.push('scenes: read in order, their lines must be exactly the narration ids in order, each used once.');
  }
  const needOpeningImage = !drawn || userKeys.length > 0;
  if (needOpeningImage && images[0] && scenes[0] && scenes[0].images[0] !== images[0].key)
    problems.push(`scenes "${scenes[0].id}": the first scene opens on images[0], so its images must start with "${images[0].key}".`);
  for (const image of images) {
    if (!scenes.some((scene) => scene.images.includes(image.key)))
      problems.push(`images "${image.key}": no scene uses it; assign it or remove it.`);
  }
  return [...new Set(problems)];
}

export interface MusicPlanRules {
  /** Beats (or even units) all scenes must sum to. */
  units: number;
  userKeys?: string[];
  allowWeb?: boolean;
  illustrationOnly?: boolean;
  characterExpressions?: string[];
}

/** Normalise a music-short plan (no narration) and list every problem at once. */
export function parseMusicPlan(
  raw: Raw,
  { units, userKeys = [], allowWeb = true, illustrationOnly = false, characterExpressions }: MusicPlanRules
): { plan: MusicPlan; redraw: Redraw; problems: string[] } {
  const images = records(raw.images).map((image): ImageRequest => ({
    key: slug(image.key),
    source: image.source === 'generate' ? 'generate' : image.source === 'user' ? 'user' : 'search',
    query: text(image.query),
    prompt: text(image.prompt),
    shows: text(image.shows),
    ...(typeof image.people === 'boolean' ? { people: image.people } : {})
  }));
  const scenes = records(raw.scenes).map((scene): MusicScene => ({
    id: slug(scene.id),
    beats: Math.round(Number(scene.beats)),
    beat: text(scene.beat),
    picture: text(scene.picture),
    motion: text(scene.motion),
    onScreen: strings(scene.onScreen).slice(0, 3),
    images: strings(scene.images).map(slug),
    ...(scene.transition !== undefined ? { transition: text(scene.transition) as Transition } : {}),
    ...(scene.characterExpression !== undefined
      ? { characterExpression: text(scene.characterExpression) as MusicScene['characterExpression'] }
      : {}),
    ...(scene.characterPose !== undefined ? { characterPose: text(scene.characterPose) as MusicScene['characterPose'] } : {})
  }));
  const sources = records(raw.sources)
    .map((source): Source => ({ url: text(source.url), title: text(source.title), claim: text(source.claim) }))
    .filter((source) => /^https?:\/\//.test(source.url));
  const mediumInvalid = raw.medium !== undefined && !MEDIUMS.includes(raw.medium as Medium);
  const transitionInvalid = raw.transition !== undefined && !TRANSITIONS.includes(raw.transition as Transition);
  const plan: MusicPlan = {
    look: text(raw.look),
    medium: MEDIUMS.includes(raw.medium as Medium) ? (raw.medium as Medium) : 'photo',
    transition: TRANSITIONS.includes(raw.transition as Transition) ? (raw.transition as Transition) : 'dissolve',
    mood: text(raw.mood),
    images,
    scenes,
    sources
  };
  const changed = (raw.changed ?? {}) as Raw;
  return {
    plan,
    redraw: { art: changed.art === true, scenes: strings(changed.scenes).map(slug) },
    problems: [
      ...enumProblems(mediumInvalid, transitionInvalid, scenes),
      ...musicProblems(plan, units, userKeys, allowWeb, illustrationOnly),
      ...characterProblems(scenes, characterExpressions)
    ]
  };
}

function musicProblems(
  { look, medium = 'photo', mood, images, scenes }: MusicPlan,
  units: number,
  userKeys: string[],
  allowWeb: boolean,
  illustrationOnly: boolean
): string[] {
  const problems: string[] = [];
  const drawn = medium === 'cartoon' || medium === 'world';
  if (look.length < 40) problems.push('look: describe the art direction in two or more sentences.');
  if (!mood) problems.push('mood: name the emotional direction of the film in one or two sentences.');

  if (!scenes.length) problems.push('scenes: at least one scene is needed.');
  for (const scene of scenes) {
    if (!scene.id || !scene.beat || !scene.picture || !scene.motion)
      problems.push(`scenes "${scene.id}": id, beat, picture and motion are required.`);
    if (!Number.isInteger(scene.beats) || scene.beats < 1)
      problems.push(`scenes "${scene.id}": beats must be a whole number of at least 1.`);
    for (const key of scene.images)
      if (!images.some((image) => image.key === key)) problems.push(`scenes "${scene.id}": image "${key}" is not in images.`);
  }
  const total = scenes.reduce((sum, scene) => sum + (Number.isInteger(scene.beats) ? scene.beats : 0), 0);
  if (total !== units) problems.push(`scenes: the beats of all scenes must sum to exactly ${units} (now ${total}).`);
  for (const id of duplicates(scenes.map((scene) => scene.id))) problems.push(`scenes: "${id}" is used twice.`);

  if (images.length > MAX_IMAGES) problems.push(`images: at most ${MAX_IMAGES}.`);
  for (const image of images) {
    if (illustrationOnly && image.source !== 'generate') {
      problems.push(
        `images "${image.key}": this channel is illustration-only, so every image must use source "generate"; no search, web or user photos are allowed.`
      );
      continue;
    }
    if (drawn && image.source === 'search') {
      problems.push(`images "${image.key}": ${medium} films only allow source "generate" or "user", not "search".`);
      continue;
    }
    if (drawn && image.source === 'generate' && image.people !== false) {
      problems.push(`images "${image.key}": generated pictures in ${medium} films must set people: false; people are drawn by the stage.`);
    }
    if (image.source === 'user') {
      if (!image.key || !image.shows) problems.push(`images "${image.key}": a photo from the user needs its key and shows.`);
      else if (!userKeys.includes(image.key))
        problems.push(
          `images "${image.key}": source "user" is only for the user's own photos (${userKeys.join(', ') || 'there are none'}).`
        );
    } else if (!image.key || !image.query || !image.prompt || !image.shows) {
      problems.push(`images "${image.key}": key, query, prompt and shows are all required; the other source is the fallback.`);
    }
  }
  for (const id of duplicates(images.map((image) => image.key))) problems.push(`images: "${id}" is used twice.`);
  if (userKeys.length) {
    const opening = images.slice(0, userKeys.length);
    if (opening.length < userKeys.length || opening.some((image, index) => image.key !== userKeys[index] || image.source !== 'user')) {
      problems.push(`images: the user's photos must come first, in this order, with source "user": ${userKeys.join(', ')}.`);
    }
    if (!allowWeb && images.some((image) => image.source !== 'user'))
      problems.push(
        'images: the user chose their own photos only, so list no search or generate pictures; everything else is drawn in code.'
      );
  }
  for (const image of images) {
    if (!scenes.some((scene) => scene.images.includes(image.key)))
      problems.push(`images "${image.key}": no scene uses it; assign it or remove it.`);
  }
  return [...new Set(problems)];
}

function enumProblems(mediumInvalid: boolean, transitionInvalid: boolean, scenes: { id: string; transition?: string }[]): string[] {
  const problems: string[] = [];
  if (mediumInvalid) problems.push(`medium: must be one of ${MEDIUMS.join(', ')}.`);
  if (transitionInvalid) problems.push(`transition: must be one of ${TRANSITIONS.join(', ')}.`);
  for (const scene of scenes) {
    if (scene.transition !== undefined && !TRANSITIONS.some((item) => item === scene.transition)) {
      problems.push(`scenes "${scene.id}": transition must be one of ${TRANSITIONS.join(', ')}.`);
    }
  }
  return problems;
}

function characterProblems(
  scenes: { id: string; characterExpression?: string; characterPose?: string }[],
  expressions?: string[]
): string[] {
  return scenes.flatMap((scene) => {
    const problems: string[] = [];
    if (expressions && !expressions.includes(scene.characterExpression ?? '') && scene.characterExpression !== 'none') {
      problems.push(
        `scenes "${scene.id}": characterExpression must be one of ${expressions.join(', ')}, or none when the character is absent.`
      );
    }
    if (scene.characterPose !== undefined && !CHARACTER_POSES.some((pose) => pose === scene.characterPose)) {
      problems.push(`scenes "${scene.id}": characterPose must be one of ${CHARACTER_POSES.join(', ')}.`);
    }
    return problems;
  });
}
