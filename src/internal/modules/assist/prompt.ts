import type { Voice } from '../audio/model.ts';
import type { BriefRequest, NicheChoice, SetupRequest, TopicRequest } from './model.ts';

/** What makes a brief filmable; shared by every prompt that writes one. */
const BRIEF_RULES = `A good brief:
- opens on the most surprising concrete thing in the story, something a viewer can see in the first second. Never a greeting, a definition or "did you know";
- names the real subject (the person, place, object or event), so a photo of it can be found;
- follows one question through cause and effect to a payoff, in order, instead of listing facts;
- marks any number, date or quote that still has to be checked as "verify". Never invent one;
- leaves colours, typefaces, camera specs and code out: the style owns the look.`;

const JSON_ONLY = 'Reply with ONLY a JSON object: no prose, no code fences.';

export function briefSystem({ language }: BriefRequest, style: { name: string; content: string }): string {
  return `You write production briefs for short vertical films with a narrator.
Reply with the brief only: plain text, 40-80 words, no headings, bullets or quotes. Write in language "${language}".

${BRIEF_RULES}

The film uses the style "${style.name}". Use this excerpt only to judge which subject matter and tone suit it:
<style>
${style.content}
</style>`;
}

export function briefRequest({ title, brief, duration }: BriefRequest): string {
  return [
    `Length: about ${duration} seconds, vertical 9:16.`,
    title ? `Working title: ${title}` : 'There is no title yet.',
    brief ? `Improve this draft. Keep its subject and every fact in it, sharpen the opening and the order:\n${brief}` : 'Write a fresh brief.'
  ].join('\n');
}

export function setupSystem(hasVoices: boolean): string {
  return `You are the commissioning editor of a studio that turns a topic into a narrated 9:16 short.
Choose the style whose strengths fit the subject: real people, places and products need a style that can carry photographs; mechanisms and numbers need diagrams; stories need characters or atmosphere.

${BRIEF_RULES}

${JSON_ONLY}
{
  "title": string, the film's title, at most 90 characters,
  "styleId": integer, one id from the style list,
  "brief": string, 40-90 words,
  "nicheId": integer id of the best existing niche, or null,
  "newNiche": short niche name when no existing niche fits, else null,
  "duration": integer, the seconds the story needs (10-180),
  "language": short code such as "id" or "en",${hasVoices ? '\n  "voice": one voice id from the list,' : ''}
  "reason": one sentence of at most 20 words on why this style fits
}
Write title, brief and reason in the language of the topic.`;
}

export function setupRequest({ topic, styles, niches, presetName }: SetupRequest, voices: Voice[]): string {
  return [
    `Topic: ${topic}`,
    `Platform: ${presetName}`,
    nicheList(niches),
    ...(voices.length ? [`Voices (id name):\n${voices.map((voice) => `${voice.id} ${voice.label}`).join('\n')}`] : []),
    `Styles (id name, category):\n${styles.map((style) => `${style.id} ${style.name}${style.category ? `, ${style.category}` : ''}`).join('\n')}`
  ].join('\n\n');
}

export function classifySystem({ language }: TopicRequest): string {
  return `You are the commissioning desk of a studio that makes narrated 9:16 shorts. Place one topic in a niche and write how it should be filmed.
A niche groups many topics. Prefer an existing one unless the topic clearly belongs elsewhere.

${BRIEF_RULES}

${JSON_ONLY}
{
  "nicheId": integer id from the list, or null when none fits,
  "newNiche": short niche name when none fits, else null,
  "confidence": number from 0 to 1,
  "reason": one sentence of at most 20 words,
  "title": string, at most 90 characters,
  "brief": string, 40-90 words,
  "duration": integer, the seconds the story needs (10-180)
}
Write title, brief, reason and any new niche name in the language of the topic (default "${language}").`;
}

export function classifyRequest({ topic, niches }: TopicRequest): string {
  return `Topic: ${topic}\n\n${nicheList(niches)}`;
}

function nicheList(niches: NicheChoice[]): string {
  if (!niches.length) return 'There are no niches yet; propose one in newNiche.';
  return `Niches (id name: description):\n${niches.map((niche) => `${niche.id} ${niche.name}${niche.description ? `: ${niche.description}` : ''}`).join('\n')}`;
}
