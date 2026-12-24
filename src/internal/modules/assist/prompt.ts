import type { Voice } from '../audio/model.ts';
import type { BriefRequest, MusicIdeaRequest, NicheChoice, SetupRequest, TopicRequest } from './model.ts';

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
    brief
      ? `Improve this draft. Keep its subject and every fact in it, sharpen the opening and the order:\n${brief}`
      : 'Write a fresh brief.'
  ].join('\n');
}

export function musicIdeaSystem({ language }: MusicIdeaRequest): string {
  return `You plan the visual idea of a vertical music short (9:16) for TikTok, YouTube Shorts and Instagram Reels. It has NO narration, NO voice-over and NO captions: only picture and animation cut to a song, which the viewer adds from the platform library. Write the idea in language "${language}".
Reply with ONLY a JSON object, no prose and no code fences:
{
  "topic": string, 40-90 words describing what the animation shows and how it feels, from opening image to last frame,
  "styleId": integer, one id from the style list,
  "mood": one of "sad", "energetic", "calm", "tense", "cheerful", "romantic", or null when the song's mood is too unclear to guess,
  "reason": one sentence of at most 20 words on why the style fits
}
Rules:
- The topic is the visual story or mood of the animation, not a lyric video; never quote lyrics.
- It must be drawable in code on a 2D canvas: shapes, textures, motion and short labels; no realistic faces, hands or crowds as drawings.
- Pick the style whose strengths fit the animated idea: motion graphics, bold typography or geometric styles for energetic songs; atmospheric or textured styles for calm and sad ones.
- One strong direction beats a list of effects.`;
}

export function musicIdeaRequest({ song, artist, topic, mood, nicheName, styles }: MusicIdeaRequest): string {
  const parts = [
    `Song: "${song}" by ${artist}`,
    mood ? `The user chose the mood: ${mood}.` : 'No mood chosen: suggest one when the song makes it clear, else null.',
    nicheName ? `Channel: ${nicheName}. Keep the idea within its subject.` : 'No channel: any subject is fine.',
    topic ? `Improve this draft topic. Keep its subject, sharpen the images and the order:\n${topic}` : 'Write a fresh topic.',
    `Styles (id name, category):\n${styles.map((style) => `${style.id} ${style.name}${style.category ? `, ${style.category}` : ''}`).join('\n')}`
  ];
  return parts.join('\n\n');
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
  "nicheId": integer id of the channel this film is for, or null when none fits,
  "newNiche": when no channel fits, a short name for a channel that would; it is only a suggestion. Else null,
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

export function classifySystem({ language, reference }: TopicRequest): string {
  return `You are the commissioning desk of a studio that makes narrated 9:16 shorts. Decide which channel one topic is for and write how it should be filmed.
Each channel is one account on YouTube, TikTok or Instagram with its own subject and audience. Pick the channel whose subject the topic belongs to and whose audience would want it. When none fits well, use null; never force a topic into a channel. Write the title and brief for that channel's audience.

${BRIEF_RULES}
${
  reference
    ? `
The topic comes from a reference video on ${reference.platform}. Take only its idea and what makes people watch it; write a fresh title, brief and angle in your own words, never copy the reference caption and never promise its claims as facts.`
    : ''
}

${JSON_ONLY}
{
  "nicheId": integer channel id from the list, or null when none fits,
  "newNiche": when none fits, a short name for a channel that would; it is only a suggestion. Else null,
  "confidence": number from 0 to 1,
  "reason": one sentence of at most 20 words,
  "title": string, at most 90 characters,
  "brief": string, 40-90 words,
  "duration": integer, the seconds the story needs (10-180)
}
Write title, brief, reason and any suggested channel name in the language of the topic (default "${language}").`;
}

export function classifyRequest({ topic, niches, reference }: TopicRequest): string {
  const ref = reference
    ? `Reference video (${reference.platform}, ${reference.url}):\n- author: ${reference.author ?? 'unknown'}\n- title: ${reference.title ?? '—'}\n- caption: ${reference.caption || '—'}\n- hashtags: ${reference.hashtags.join(' ') || '—'}\n- music: ${reference.music ? `${reference.music.title}${reference.music.author ? ` — ${reference.music.author}` : ''}` : '—'}\n`
    : '';
  return `Topic: ${topic}\n\n${ref}${nicheList(niches)}`;
}

function nicheList(niches: NicheChoice[]): string {
  if (!niches.length) return 'There are no channels yet: set nicheId to null and suggest one in newNiche.';
  const describe = (niche: NicheChoice) => [niche.description, niche.audience && `audience: ${niche.audience}`].filter(Boolean).join('; ');
  return `Channels (id name: about; audience):\n${niches.map((niche) => `${niche.id} ${niche.name}${describe(niche) ? `: ${describe(niche)}` : ''}`).join('\n')}`;
}
