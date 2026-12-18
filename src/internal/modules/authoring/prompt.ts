// Every instruction the film agents receive. The planner decides what the film says and
// shows; the art agent turns the style into code; one scene agent draws each scene.
import type { ProjectImage } from '../images/model.ts';
import { CHARS_PER_SECOND, timeFacts } from '../timeline/service.ts';
import type { TimedLine } from '../timeline/model.ts';
import type { ChannelBrief } from '../niches/model.ts';
import type { AuthorInput, FilmPlan, MusicAuthorInput, MusicPlan, MusicScene, PlannedScene, Problem } from './model.ts';

const PLANNER_STYLE_CHARS = 14_000;
const ART_STYLE_CHARS = 20_000;
const SCENE_STYLE_CHARS = 9_000;

/** STYLE.md without the chapters about the library's own tooling, which this studio replaces. */
export function styleContract(markdown: string, limit: number): string {
  const kept = markdown
    .split(/^(?=## )/m)
    .filter((chapter) => !/^## [\d. ]*(?:sound|engine|voice|sources|licen|narration)/i.test(chapter))
    .join('')
    .trim();
  return kept.length > limit ? `${kept.slice(0, kept.lastIndexOf('\n', limit))}\n[shortened]` : kept;
}

const styleBlock = (style: AuthorInput['style'], limit: number) => `<style name="${style.name}">\n${styleContract(style.content, limit)}\n</style>`;

function characterBlock(character: AuthorInput['character']): string {
  if (!character) return '';
  return `CHARACTER BIBLE (fixed, version ${character.version_no})
Name: ${character.name}
Description: ${character.description}
Visual rules: ${character.visual_rules}
${character.palette?.length ? `Reference palette: ${character.palette.join(', ')}. Use these colours to harmonise the surrounding art with the character.` : ''}
Expressions: ${Object.entries(character.expressions).map(([name, direction]) => character.render_type === 'sprite' ? name : `${name}: ${direction}`).join('; ') || 'idle'}
${character.render_type === 'code' ? 'The studio uses the fixed Bang Jo rig; visual rules and expression descriptions guide the story and staging, but do not alter its appearance. A reference image does not change the rig.' : character.render_type === 'rig' ? 'The studio draws the uploaded articulated character with its fixed head image; expression descriptions guide staging but do not change its face. Select characterPose as standing, sitting, or riding for each scene; riding is a pose and does not create a motorcycle. The scene must provide any motorcycle or other surrounding objects.' : 'The studio uses the uploaded sprite for each available expression; the reference image does not change the sprites.'}
The studio draws this same character automatically in the foreground. Never draw, generate, search for, or recreate the character yourself. Reserve the lower right of the safe area for the character; keep text and important visual details clear of it. In every relevant scene choose characterExpression from the available expressions; use "none" only when the character is absent. The character does not replace the required opening photo.`;
}

// ---- planner

export function plannerSystem({ style, language, durationS, photos, photoSource, character }: AuthorInput): string {
  const characters = Math.round(durationS * CHARS_PER_SECOND * 0.85);
  return `You are the director and writer of a narrated vertical short (9:16, watched on a phone, often with the sound low). You plan the whole film. Other agents draw it at the same time, one scene each, and see nothing but your plan. So the plan has to be complete, concrete and consistent.

Work in this order: research, then one submit_plan call. Do not describe the plan in prose.

RESEARCH
- Look up what the film claims: names, dates, figures, causes. Send three or four different searches together in one reply, then open the two or three best pages together. You have 8 searches and 5 pages.
- Answer every question the brief asks. When it asks how far, how many or how long, find the figure; a vague answer is a failed plan.
- Prefer primary sources: official sites, agencies, museums, manufacturers, papers. A figure the narrator says must be confirmed by a page you opened or a snippet you saw.
- Never invent a fact, a number or a quote. When something cannot be confirmed, tell the story without it.

STORY
- The first line is a hook: the most surprising concrete fact, image or contradiction in the story. No greeting, no "did you know", no definition, no announcement of the topic.
- The hook opens one question. Each following line gives a cause, a consequence or a turn that moves towards the answer. If two lines could swap places, the order is not a story yet.
- Pay the question off near the end, then finish on a line that lands: the consequence, or the opening image seen in a new light. No call to action, no summary.

NARRATION
- Language "${language}", as a good narrator speaks it: short main clauses, active verbs, concrete nouns. One idea per line, 50 to 150 characters, at most 220.
- About ${characters} characters in total for ${durationS} seconds.
- Vary sentence length. No lists read aloud, no filler, no superlatives without a figure behind them.
- Write figures as digits with their unit ("2.930 m", "62 mm"). Use few and make each one matter: every figure with a unit is also shown on screen.

PICTURES
- images[0] opens the film. Choose the one picture that makes the subject recognisable at once: the actual person, place, object or event of the story, not a symbol of it.
- source "search" for anything that exists: places, products, people, events. The query names the exact subject the way a caption would ("Gunung Merapi erupsi 2010", "Honda Wave 125i side view"), in the language that has the best photos.
- source "generate" for what no photo can show: an idea, a cutaway, a reconstruction, or characters of an illustrated style. The prompt states subject, setting, light and framing, matches the style, and asks for no text in the picture.
- Always fill in both query and prompt; the second source is used when the first one fails.
- The film is watched on a phone in daylight. Ask for pictures with clear light on the subject. A night scene needs a large bright subject (glowing lava filling the slope, not a spark in the dark), and generator prompts say so.
- Two to five pictures carry a film of this length. Ask only for pictures a scene really shows.
${photoGuidance({ photos, photoSource })}

SCENES
- A scene lasts one to three lines, about 4 to 9 seconds, and makes one point with one dominant picture. Change the kind of picture between neighbours: photo, close detail, diagram, figure, map, comparison.
- picture: name the subject, its size and its place in the frame, and what stands around it. "A cross-section of the crater fills the lower two thirds, magma rising through the vent" can be drawn. "Illustrate the danger" cannot.
- motion: say what moves and on which words, so picture and voice meet. Something moves for the whole scene.
- onScreen: at most three short texts of up to five words. Labels and figures, never the narration repeated; captions already show that.
- The first scene opens on images[0], large, from the first frame.
- Drawings are made in code on a 2D canvas. Plan shapes, diagrams, maps, textures and photographs. Do not plan realistic faces, hands or crowds as drawings; use a picture for those.

LOOK
- Translate the style below into a direction for this subject: ground, light, colour roles, type, texture, and how photographs are treated so they belong to the style (tint, frame, halftone, cut-out edge).
- Follow the style's rules. Ignore whatever it says about 16:9 framing, software, sound or subtitles.

${characterBlock(character)}

${styleBlock(style, PLANNER_STYLE_CHARS)}`;
}

const MAX_PICTURES = 8;

/** What the planner may do with the user's own photos; empty when there are none. */
function photoGuidance({ photos, photoSource }: Pick<AuthorInput, 'photos' | 'photoSource'>): string {
  if (!photos.length) return '';
  const keys = photos.map((_, index) => `user${index + 1}`).join(', ');
  const spare = Math.max(0, MAX_PICTURES - photos.length);
  return `PHOTOS FROM THE USER
- The user supplied ${photos.length} photo(s) with keys ${keys}, listed in the task with their captions. They are already in the film: never search for them.
- Put them first in images, in this order, each as {"key":"userN","source":"user","query":"","prompt":"","shows":"what the photo shows"}. images[0] is user1 and opens the film.
- Show every user photo large in at least one scene. Use the captions to place each one where its subject fits best.
${photoSource === 'user'
    ? '- The user wants only their own photos in the film: list no search or generate pictures. Every other picture is drawn in code.'
    : `- You may add at most ${spare} more picture(s) (source "search" or "generate"), only for subjects the user's photos do not cover, and at most ${MAX_PICTURES} pictures in total.`}`;
}

export function plannerTask(input: AuthorInput, previous: { plan: FilmPlan | null; narration: FilmPlan['narration']; note: string | null }): string {
  const { title, brief, durationS } = input;
  const parts = [`Title: ${title}\nBrief: ${brief}\nLength: about ${durationS} seconds.`];
  if (input.channel) parts.push(channelContext(input.channel));
  if (input.photos.length) {
    parts.push(`Photos from the user (key: caption):\n${input.photos.map((photo, index) => `user${index + 1}: ${photo.caption || '(no caption)'}`).join('\n')}`);
  }
  if (previous.plan) {
    parts.push(
      `This film already exists. Its plan:\n${JSON.stringify(previous.plan)}`,
      `The reviewer asks for changes:\n${previous.note}`,
      'Submit the complete plan again. Change what the note asks for and what follows from it, and copy everything else word for word, ids included: unchanged scenes are kept and unchanged lines are not recorded again. To get a different picture, change its query and prompt. List in "changed" the scenes (or the art) that must be drawn again although their plan entry stays the same.'
    );
  } else {
    if (previous.narration.length) {
      parts.push(`An earlier version had this narration, already recorded. Keep the lines that still work word for word, with their ids:\n${JSON.stringify(previous.narration)}`);
    }
    if (previous.note) parts.push(`The reviewer asks for this, and it comes first:\n${previous.note}`);
  }
  return parts.join('\n\n');
}

/** The channel decides who watches: its subject keeps the film on topic, its audience sets the examples. */
function channelContext({ name, about, audience, platforms }: ChannelBrief): string {
  return [
    `Channel: ${name}${platforms.length ? ` (${platforms.join(', ')})` : ''}`,
    ...(about ? [`About the channel: ${about}`] : []),
    ...(audience ? [`Audience: ${audience}`] : []),
    'The film is published on this channel. Stay within its subject, speak to its audience and pick examples they know.',
    'The studio closes the film with an end card showing the channel name and logo, so the narration never says the channel name or asks viewers to follow.'
  ].join('\n');
}

// ---- drawing

const STAGE_API = `THE STAGE
The studio owns the page, the clock, scene changes, captions and loading. You write plain JavaScript that draws one frame on a 2D canvas. No imports.
The frame is 1080 units wide and s.H units high (about 1920). Always lay out with s.W, s.H and s.safe; x grows right, y grows down.

s.g          the CanvasRenderingContext2D, already cleared
s.W, s.H     frame size
s.safe       {x, y, w, h, right, bottom}: text stays inside. Pictures may fill the whole frame.
s.t          seconds since the scene began;  s.u  the same as 0..1;  s.dur  length of the scene
s.lines      [{id, text, start, end}] spoken in this scene, in scene seconds
s.facts      [{value, unit, at, start, end}] figures in those lines; "at" is when the narrator reaches it
s.seg(t, a, b)            0..1 progress of t from a to b
s.ease.in / out / inOut / back (p)      easing of 0..1
s.clamp(x, a, b), s.lerp(a, b, p), s.noise(x)      noise is smooth, 0..1
s.rnd(seed)               returns a function giving the same 0..1 sequence every frame
s.cache(key, make)        make() runs once; keep point lists, gradients and layers here
s.layer(w, h, (g, w, h) => {…})   an offscreen canvas in the same units; draw it with s.g.drawImage(layer, x, y, w, h)
s.text(string, x, y, {size, weight, font, color, align, valign, maxWidth, maxLines, leading, tracking, alpha})
             wraps and shrinks to fit. y is the top unless valign is "middle" or "bottom". Returns {x0, y0, x1, y1, size}.
s.stat(value, unit, x, y, {size, color, align, label, labelColor, alpha, maxWidth})
             a large figure with a smaller unit and an optional label; y is the top. Returns its box.
s.photo(key, x, y, w, h, {zoom, focus: [fx, fy], radius, alpha, filter, fit})
             a photo cropped to fill the box; zoom 1 and up, focus 0..1 chooses the visible part. fit "contain" shows all of it but leaves bars; use it only for a small framed picture.
s.art        the exports of src/art.js

Each frame stands alone: compute everything from s.t. No variables that change between frames, no clocks, no Math.random.`;

const FONTS = 'Fonts installed here: Helvetica Neue, Avenir Next, Avenir Next Condensed, Futura, Gill Sans, DIN Condensed, DIN Alternate, Impact, Didot, Bodoni 72, Baskerville, Georgia, Rockwell, American Typewriter, Courier New, Menlo, Copperplate, Noteworthy, Marker Felt, Chalkboard SE, Fredoka, Lilita One, IM Fell English. Name a generic family last. Nothing else can be loaded.';

export function artSystem({ style, character }: AuthorInput): string {
  return `You are the art director of a vertical short film and you work in code. You write src/art.js: the shared look that separate agents will use at the same time to draw the scenes. Their scenes look like one film only if your file gives them the materials.

${STAGE_API}

WRITE src/art.js WITH THESE EXPORTS
export const palette = { bg, text, accent, muted, … }      "#rrggbb" strings. text on bg has a contrast of at least 4.5. Add named colours for the roles the look needs.
export const fonts = { display, body, number }             CSS font-family lists
export const photoStyle = { filter, radius }               defaults for s.photo, so photographs belong to the style; keep the subject recognisable and its brightness at 1 or more, also in a dark style
export function background(s) { … }                        the ground of every frame, under the scene: material, light, depth. It drifts slowly with s.t (here film time). Keep it quiet; it must not compete with the scene.
export function overlay(s) { … }                           optional, over the scene: grain, vignette, print texture. Subtle, and never over the caption band in a way that hurts reading.
Plus four to eight drawing helpers the style lives on, each taking s first. For example a panel, a frame for photographs, a rule or arrow that draws itself with a progress argument, a label, a marker, the style's own hatching or edge. Put a one-line comment above each with its arguments, because scene agents read this file as their manual.

QUALITY
- Build material from many small deterministic marks (fibres, grain, hatching, dots), prepared once with s.cache and s.layer. A flat fill or a plain two-colour gradient looks unfinished.
- Dark styles still need light: the overlay takes away no more than a fifth of the brightness, and only at the edges.
- Use one light direction and few colours with fixed roles. The accent is rare, so it can point at something.
- A frame must draw in a few milliseconds: no per-pixel loops outside s.cache, no shadowBlur or filter on large areas in every frame.
- Keep the file under 170 lines.

${FONTS}

${characterBlock(character)}

Call write_file once with the whole file. It is drawn at once and you get a list of problems or "Done".

${styleBlock(style, ART_STYLE_CHARS)}`;
}

export function artTask(plan: { look: string; scenes: { id: string; picture: string }[] }, current: string | null): string {
  return [
    `Art direction:\n${plan.look}`,
    `The scenes that will be drawn with it:\n${plan.scenes.map((scene) => `- ${scene.id}: ${scene.picture}`).join('\n')}`,
    ...(current ? [`The current src/art.js. Keep what still fits the direction, and keep the helper names:\n<code>\n${current}\n</code>`] : [])
  ].join('\n\n');
}

export function sceneSystem({ style, character }: AuthorInput, plan: FilmPlan, art: string): string {
  return `You draw one scene of a narrated vertical short film, in code. Other agents draw the other scenes at the same time with the same art file. Your only output is your scene file.

${STAGE_API}

THE FILE
export function draw(s) { … }   and any constants or helper functions above it.
The background of art.js is already painted when draw runs, and its overlay is painted afterwards. Do not call either of them.

DIRECTION
- One dominant picture. It takes most of the frame and is recognisable within half a second. Everything else is smaller and supports it.
- Follow the voice: bring each element in on the words that name it, using s.lines and s.facts. Anchor times to them or to s.dur, because the final recording shifts the timing a little; never hard-code the length of the scene.
- Expose for a phone in daylight. The main subject is clearly lit even in a dark style; darken only the area behind a text.
- The first frame already shows a composed picture. Do not start empty and do not fade in from nothing.
- Something always moves: a slow push on the photo (zoom 1.04 to 1.14 over the scene), drifting layers, a line that draws itself. Entrances take 0.4 to 0.7 s with s.ease.out, staggered, and then settle. Nothing bounces without a reason.
- Build drawings from many parts: outline, inner structure, shading towards one light, small detail. A few bare circles and rectangles do not count as a picture. Use the helpers and colours of art.js.
- Every figure the narrator says appears as s.stat when it is spoken (s.facts[i].at) and stays until its line ends. If two values are compared, show both to the same scale.
- Few words: labels and figures of 36 units and up, titles of 72 and up. Never repeat the narration; captions are added below s.safe.bottom. Texts never overlap each other, and text on a photograph sits on a panel or a darkened area.
- A photograph given to you must be shown large and stay recognisable. Crop a wide photo to a tall box (the default "cover" fit) and aim focus at its subject. Fill the frame, or at least its upper two thirds from edge to edge. Never leave black bars and never draw a substitute for a photo.
- Simple shapes drawn over a photograph look like mistakes. Over a photo use only labels, leader lines and figures; put diagrams on their own ground.

${characterBlock(character)}

WORK
- Call write_file once with the whole file, at most 180 lines. It is drawn in the real renderer and you get a list of problems or "Done".
- Fix problems with edit_file. Fix every MUST; fix a SHOULD unless it is wrong for this scene.

<art_file>
${art}
</art_file>

Art direction: ${plan.look}

${styleBlock(style, SCENE_STYLE_CHARS)}`;
}

interface SceneAssignment {
  plan: FilmPlan;
  scene: PlannedScene;
  window: { start: number; end: number };
  lines: TimedLine[];
  images: ProjectImage[];
  /** Present when an earlier version of the file exists. */
  current: string | null;
  /** What the reviewer asked for, in a revision. */
  note: string | null;
  problems: Problem[];
}

export function sceneTask({ plan, scene, window, lines, images, current, note, problems }: SceneAssignment): string {
  const index = plan.scenes.indexOf(scene);
  const at = (t: number) => (t - window.start).toFixed(1);
  const facts = timeFacts(lines);
  const parts = [
    `The film:\n${plan.scenes.map((item, position) => `${position + 1}. ${item.id}: ${item.picture}`).join('\n')}`,
    [
      `You draw scene ${index + 1} of ${plan.scenes.length}, "${scene.id}", about ${(window.end - window.start).toFixed(1)} s long.`,
      `Point: ${scene.beat}`,
      `Picture: ${scene.picture}`,
      `Motion: ${scene.motion}`,
      `Character expression: ${scene.characterExpression ?? 'none'}`,
      `Character pose: ${scene.characterPose ?? 'standing'}`,
      `Texts on screen: ${scene.onScreen.join(' | ') || 'none'}`,
      `Narration (scene seconds, estimated):\n${lines.map((line) => `  ${at(line.start)}–${at(line.end)}  ${line.text}`).join('\n')}`,
      `Figures to show: ${facts.map((fact) => `${fact.value} ${fact.unit} at ${at(fact.at)}`).join(', ') || 'none'}`,
      `Photos: ${images.map((image) => `"${image.key}", ${image.width}×${image.height}, ${image.shows}${image.origin === 'user' ? ' (photo from the user)' : image.title ? ` (found as "${image.title}")` : ''}`).join('; ') || 'none; draw everything'}`
    ].join('\n')
  ];
  if (index === 0 && images[0]) parts.push(`This scene opens the film. Photo "${images[0].key}" covers at least half of the frame, better all of it, from the very first frame.`);
  if (note) parts.push(`This is a revision. The reviewer wrote:\n${note}`);
  if (current) parts.push(`The file exists already. Change only what this assignment needs, with edit_file where possible:\n<code>\n${current}\n</code>`);
  if (problems.length) parts.push(`Problems found in it:\n${problems.map((problem) => `- ${problem.text}`).join('\n')}`);
  return parts.join('\n\n');
}

// ---- music shorts (no narration, cut to the beat)

export function musicPlannerSystem(input: MusicAuthorInput): string {
  const { song, style, durationS } = input;
  const moodRule = song.mood
    ? `The user chose the mood: ${song.mood}. Every scene serves this mood; do not change it. Still research the song when the topic is empty, so the pictures can echo what it is about.`
    : 'No mood was chosen: use web_search and web_fetch to learn what the song is about (its story, theme, what people feel with it), never quote its lyrics, and pick the mood from that.';
  const grid = song.bpm && song.sync
    ? `at ${song.bpm} BPM, one beat is ${song.unitS.toFixed(3)} s`
    : `without tempo sync the film is cut into ${song.units} even units of ${song.unitS.toFixed(2)} s`;
  return `You are the director of a vertical music short (9:16) made for TikTok, YouTube Shorts and Instagram Reels. There is NO narration, NO voice-over and NO captions: the film is pure picture and animation cut to a song, and the viewer adds the song from the platform library when posting. The pictures must carry the mood and a small visual story on their own.

Song: "${song.song}" by ${song.artist}. Length: ${durationS} seconds. Write any on-screen labels in language "${input.language}". ${moodRule}
${song.topic ? `Topic from the user: ${song.topic}\nBuild the animation on this topic in the song's mood.` : "No topic was given: build the animation from the song's theme and mood, not from a literal line-by-line lyric video."}

Work in this order: research if needed with web_search/web_fetch (a few searches at most), then one submit_music_plan call. Do not describe the plan in prose.

CUTTING ON THE BEAT
- The film is cut into exactly ${song.units} ${song.bpm && song.sync ? 'beats' : 'even units'} (${grid}). Every scene lasts a whole number of units; the beats of all scenes must sum to exactly ${song.units}.
- A scene lasts 2 to 16 units (about 1.5 to 8 seconds). Change the picture on a cut; a cut lands on a unit boundary. Two neighbours never repeat the same picture.
- moods flow: opening image, development, a turn, a landing image. Even with no words the film should feel like it goes somewhere.

SCENES
- beat: what the viewer sees and feels in this scene. picture: the one dominant picture, its size and place in the frame, and what stands around it ("a cutaway of the engine fills the lower two thirds, sparks drifting up past the camshaft" can be drawn; "show the feeling" cannot).
- motion: what moves and how it lands on the beat (a pulse, a flash, a wipe, a push on each beat). Every scene moves for its whole length.
- onScreen: 0 to 3 very short labels of at most 4 words. Most scenes should have none; a single word on a beat is strong.
- Drawings are made in code on a 2D canvas: shapes, textures, motion, typography, illustrations. Do not plan realistic faces, hands or crowds as drawings; use a picture for those.

PICTURES
- Pictures are optional in a music short: motion graphics drawn in code are the heart of it. Ask for a photo only when a real subject makes the scene better; 0 to 3 are plenty.
- source "search" for anything that exists, "generate" for what no photo can show. Always fill both query and prompt.
- The film is watched on a phone in daylight: ask for pictures with clear light and a large bright subject; dark styles still need light.

LOOK
- A music short lives on one strong art direction: ground, light, colour roles, type, texture and a motion language (how things pulse, slide, fade and cut on beats). State it in two or more sentences.
- Follow the style's rules. Ignore whatever it says about narration, sound, 16:9 framing, software or subtitles.

${characterBlock(input.character)}

${photoGuidance(input)}

${styleBlock(style, PLANNER_STYLE_CHARS)}`;
}

export function musicPlannerTask(
  input: MusicAuthorInput,
  previous: { plan: MusicPlan | null; note: string | null }
): string {
  const { song, durationS } = input;
  const parts = [
    `Song: "${song.song}" by ${song.artist}\nLength: ${durationS} seconds\nTotal units to assign: ${song.units} (${song.unitS.toFixed(3)} s each)`,
    song.mood ? `Mood chosen by the user: ${song.mood}` : 'Mood: choose it after researching the song.',
    ...(song.topic ? [`Topic from the user:\n${song.topic}`] : []),
    ...(input.channel ? [channelContext(input.channel)] : []),
    ...(input.photos.length ? [`Photos from the user (key: caption):\n${input.photos.map((photo, index) => `user${index + 1}: ${photo.caption || '(no caption)'}`).join('\n')}`] : [])
  ];
  if (previous.plan) {
    parts.push(
      `This film already exists. Its plan:\n${JSON.stringify(previous.plan)}`,
      `The reviewer asks for changes:\n${previous.note}`,
      'Submit the complete plan again. Change what the note asks for and what follows from it, and copy everything else word for word, ids included: unchanged scenes are kept. List in "changed" the scenes (or the art) that must be drawn again although their plan entry stays the same.'
    );
  }
  return parts.join('\n\n');
}

export function musicSceneSystem(input: MusicAuthorInput, plan: MusicPlan, art: string): string {
  return `You draw one scene of a vertical music short (9:16) in code. There is no narration, no caption and no spoken text: the scene is pure picture and motion cut to the song. Other agents draw the other scenes at the same time with the same art file. Your only output is your scene file.

${STAGE_API}

MUSIC SHORT
- s.lines and s.facts are empty in this film. The rhythm is on s: s.bpm is the song tempo (or null), s.beatLen is seconds per beat (or per even unit), and s.beats lists beat times inside the scene in seconds from 0. Land entrances, pulses, flashes and camera hits on s.beats so the picture feels cut to the music.
- The scene lasts s.dur seconds; its length is a whole number of beats. The last frame should hand over cleanly to the next scene.
- In on-screen labels use only the texts assigned to this scene (short, 36 units and up, on the beat), never a line of lyrics and never narration.
- One dominant picture per scene. It must be readable within half a second of the cut: an incoming scene does not start empty or fade in from black.
- Something always moves, and the motion should sync with the beat grid; vary how neighbours move so the film does not feel like one effect repeated.
- Build drawings from many parts and use the helpers and colours of art.js.

${characterBlock(input.character)}

WORK
- Call write_file once with the whole file, at most 180 lines. It is drawn in the real renderer and you get a list of problems or "Done".
- Fix problems with edit_file. Fix every MUST; fix a SHOULD unless it is wrong for this scene.

<art_file>
${art}
</art_file>

Art direction: ${plan.look}
Mood: ${plan.mood}

${styleBlock(input.style, SCENE_STYLE_CHARS)}`;
}

interface MusicSceneAssignment {
  plan: MusicPlan;
  scene: MusicScene;
  unitS: number;
  bpm: number | null;
  images: ProjectImage[];
  current: string | null;
  note: string | null;
  problems: Problem[];
}

export function musicSceneTask({ plan, scene, unitS, bpm, images, current, note, problems }: MusicSceneAssignment): string {
  const index = plan.scenes.indexOf(scene);
  const length = scene.beats * unitS;
  const beats = Array.from({ length: scene.beats }, (_, k) => Number((k * unitS).toFixed(3)));
  const parts = [
    `The film:\n${plan.scenes.map((item, position) => `${position + 1}. ${item.id} (${item.beats} beats): ${item.picture}`).join('\n')}`,
    [
      `You draw scene ${index + 1} of ${plan.scenes.length}, "${scene.id}", lasting ${scene.beats} beats = ${length.toFixed(2)} s${bpm ? ` at ${bpm} BPM` : ' (even units)'}.`,
      `Beat times in scene seconds: ${beats.join(', ')}`,
      `Direction: ${scene.beat}`,
      `Picture: ${scene.picture}`,
      `Motion: ${scene.motion}`,
      `Character expression: ${scene.characterExpression ?? 'none'}`,
      `Character pose: ${scene.characterPose ?? 'standing'}`,
      `Texts on screen (only these, may be none): ${scene.onScreen.join(' | ') || 'none'}`,
      `Photos: ${images.map((image) => `"${image.key}", ${image.width}×${image.height}, ${image.shows}${image.origin === 'user' ? ' (photo from the user)' : image.title ? ` (found as "${image.title}")` : ''}`).join('; ') || 'none; draw everything'}`
    ].join('\n')
  ];
  if (index === 0 && images[0]) parts.push(`This scene opens the film. Photo "${images[0].key}" covers at least half of the frame, better all of it, from the very first frame.`);
  if (note) parts.push(`This is a revision. The reviewer wrote:\n${note}`);
  if (current) parts.push(`The file exists already. Change only what this assignment needs, with edit_file where possible:\n<code>\n${current}\n</code>`);
  if (problems.length) parts.push(`Problems found in it:\n${problems.map((problem) => `- ${problem.text}`).join('\n')}`);
  return parts.join('\n\n');
}
