// Every instruction the film agents receive. The planner decides what the film says and
// shows; the art agent turns the style into code; one scene agent draws each scene.
import type { ProjectImage } from '../images/model.ts';
import { CHARS_PER_SECOND, timeFacts } from '../timeline/service.ts';
import type { TimedLine } from '../timeline/model.ts';
import type { ChannelBrief } from '../niches/model.ts';
import type { AuthorInput, FilmPlan, Medium, MusicAuthorInput, MusicPlan, MusicScene, PlannedScene, Problem } from './model.ts';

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

const styleBlock = (style: AuthorInput['style'], limit: number) =>
  `<style name="${style.name}">\n${styleContract(style.content, limit)}\n</style>`;
const ILLUSTRATION_LOOK = '2D flat cel-shaded cartoon illustration with thick dark ink outline #1C1B1A';
const ILLUSTRATION_STYLE = `${ILLUSTRATION_LOOK}, flat cel shading, clean readable shapes, full-bleed vertical 9:16 composition`;
/** Fixed suffix appended to every generated image prompt on illustration-only channels. */
export const ILLUSTRATION_PROMPT_SUFFIX = `Style: ${ILLUSTRATION_STYLE}. No text, no letters, no numbers, no logos, no watermarks.`;
/** Fixed suffix appended to every generated image prompt in cartoon and world films. */
export const NO_PEOPLE_PROMPT_SUFFIX =
  'Background or object only: no people, no characters, no animals with faces, no text, no letters, no numbers, no logos, no watermarks.';
const ILLUSTRATION_RULES = `This channel is illustration-only: every visual is a ${ILLUSTRATION_LOOK}, generated full-bleed or drawn in code. Never use photographs, photo cut-outs, stock images or web images, and never search the web for images.`;

function characterBlock(character: AuthorInput['character'], medium: Medium | 'planner' = 'photo'): string {
  if (!character) return '';
  let placement: string;
  if (medium === 'world') {
    placement =
      'In a world scene, place this main character inside s.world with w.hero({ x, z, y, height }) and hero.pose({ expression, pose, t }). When a scene places w.hero, the stage does not also draw him over the frame, so do not reserve the lower-right or lower-centre area for an overlay. Put props, tools, vehicles and other objects he uses around him in 3D space so he acts physically with them. In every relevant scene choose characterExpression from the available expressions and characterPose matching the action; use "none" only when the character is absent.';
  } else {
    const legacyPlacement =
      character.render_type === 'rig'
        ? 'The studio renders this same character automatically, large, in the lower-centre foreground of every frame (not the lower right). Never draw, generate, search for, or recreate the character yourself. Reserve the lower-centre and lower-right area of the safe area for him; keep text and important visual details clear of it. Put props, tools, vehicles and other objects he uses in that lower-centre/lower-right area so he acts physically with them and is not a passive overlay; make his pose and action clear in every relevant scene. In every relevant scene choose characterExpression from the available expressions and characterPose matching the action; use "none" only when the character is absent.'
        : 'The studio draws this same character automatically in the foreground. Never draw, generate, search for, or recreate the character yourself. Reserve the lower right of the safe area for the character; keep text and important visual details clear of it. In every relevant scene choose characterExpression from the available expressions; use "none" only when the character is absent.';
    placement =
      medium === 'planner'
        ? `${legacyPlacement} For photo films, the character does not replace the required opening picture. For world films, scenes place him in 3D with w.hero instead, and the studio does not draw him over the frame.`
        : `${legacyPlacement} The character does not replace the required opening photo.`;
  }
  return `CHARACTER BIBLE (fixed, version ${character.version_no})
Name: ${character.name}
Description: ${character.description}
Visual rules: ${character.visual_rules}
${character.palette?.length ? `Reference palette: ${character.palette.join(', ')}. Use these colours to harmonise the surrounding art with the character.` : ''}
Expressions: ${
    Object.entries(character.expressions)
      .map(([name, direction]) => (character.render_type === 'sprite' ? name : `${name}: ${direction}`))
      .join('; ') || 'idle'
  }
${character.render_type === 'code' ? 'The studio uses the fixed Bang Jo rig; visual rules and expression descriptions guide the story and staging, but do not alter its appearance. A reference image does not change the rig.' : character.render_type === 'rig' ? 'The studio draws the uploaded articulated character with its fixed head image; expression descriptions guide staging but do not change its face. Select characterPose as standing, sitting, or riding for each scene; riding is a pose and does not create a motorcycle. The scene must provide any motorcycle or other surrounding objects.' : 'The studio uses the uploaded sprite for each available expression; the reference image does not change the sprites.'}
${placement}`;
}

const MEDIUM_RULE = `MEDIUM
- Choose medium for the whole film:
  - "photo": for real subjects, documentaries, news, products, and photographic styles.
  - "cartoon": for flat 2D drawn styles (e.g. stickman, sitcom toon, layered 2.5D cartoon).
  - "world": when the style asks for 2D characters in a lit 3D world.`;

const TRANSITION_RULE = `TRANSITIONS
- Set the film's default transition to "cut". Use 2 to 4 transition kinds across the film, each caused by something in the story (e.g. "slide" when moving to a new place, "zoom" when going deeper, "dissolve" for time passing, "iris" for a cartoon beat), set via per-scene transition.`;

const MOTION_RULE =
  'Plan one camera move per scene with a reason and a start and an end that differ visibly (world: the camera travels 0.6 to 3 m or the fov changes 5 to 12 degrees; layered 2.5D: 150 to 300 units). Entrances take 0.4 to 0.7 s on a long ease-out, exits half of that (0.2 to 0.35 s), staggered 0.06 to 0.12 s. Use anticipation before a big action, and 0.3 to 0.6 s of hold before a payoff and after a reaction. Neighbours never enter the same way.';

/** What the planner may count on from the stage's own people and layered sets. */
const CAST = `- When the medium is cartoon or world, name who is there, give each person one fixed look across the film, and state what each one does (stand, walk, run, sit, point, wave, think, phone, carry, celebrate, slump, recoil, type, sweep, shrug, cheer-jump, cry, sneak, give) and the mood, letting a reaction follow the action. One to three people; the main character of the bible, when there is one, is not among them.
- In cartoon films, a layered set (far background, middle, subject, foreground) with a slow camera move (150 to 300 units) gives depth. In world films, scenes stage 2D actors inside a lit 3D set with s.world.`;

// ---- planner

export function plannerSystem(input: AuthorInput): string {
  const { style, language, durationS, photos, photoSource, character } = input;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const characters = Math.round(durationS * CHARS_PER_SECOND * 0.85);
  const work = illustrationOnly
    ? 'Work in one submit_plan call. Do not describe the plan in prose.'
    : 'Work in this order: research, then one submit_plan call. Do not describe the plan in prose.';
  const research = illustrationOnly
    ? ''
    : `RESEARCH
- Look up what the film claims: names, dates, figures, causes. Send three or four different searches together in one reply, then open the two or three best pages together. You have 8 searches and 5 pages.
- Answer every question the brief asks. When it asks how far, how many or how long, find the figure; a vague answer is a failed plan.
- Prefer primary sources: official sites, agencies, museums, manufacturers, papers. A figure the narrator says must be confirmed by a page you opened or a snippet you saw.
- Never invent a fact, a number or a quote. When something cannot be confirmed, tell the story without it.`;
  const pictures = illustrationOnly
    ? `PICTURES
- ${ILLUSTRATION_RULES} Every entry in images must use source "generate" and people: false; never use source "search" or "user".
- In photo films, images[0] opens the film. In cartoon and world films, images may be empty and scene 1 opens on a drawn scene.
- Every generated prompt describes subject, setting, light, framing and action, matches the 2D flat cel-shaded cartoon style with thick dark ink outline #1C1B1A, and explicitly forbids text, logos and watermarks.
- Always fill in key, query, prompt, shows and people. query is required by the schema but is never searched.
- The film is watched on a phone in daylight. Ask for illustrations with clear light and a large bright subject. A night scene needs a large bright subject (glowing lava filling the slope, not a spark in the dark), and prompts say so.
- Two to five illustrations carry a film of this length. Ask only for illustrations a scene really shows.`
    : `PICTURES
- For photo films: images[0] opens the film. Choose the one picture that makes the subject recognisable at once: the actual person, place, object or event of the story, not a symbol of it.
- For cartoon and world films: images may be empty (0 to 5), and scene 1 needs an image only when the user supplied photos. Only source "generate" or "user" is allowed (never "search"). Generated pictures must set people: false and ask for a background or object only (people are always drawn by the stage).
- source "search" (photo medium only) for anything that exists: places, products, people, events. The query names the exact subject the way a caption would ("Gunung Merapi erupsi 2010", "Honda Wave 125i side view"), in the language that has the best photos.
- source "generate" for what no photo can show, or for backgrounds/objects in cartoon and world films. The prompt states subject, setting, light and framing, matches the style, and asks for no text in the picture.
- Always fill in key, query, prompt, shows and people.
- The film is watched on a phone in daylight. Ask for pictures with clear light on the subject. A night scene needs a large bright subject (glowing lava filling the slope, not a spark in the dark), and generator prompts say so.
- Two to five pictures carry a film of this length (optional in cartoon and world). Ask only for pictures a scene really shows.
${photoGuidance({ photos, photoSource })}`;
  const scenes = illustrationOnly
    ? `SCENES
- A scene lasts one to three lines, about 4 to 9 seconds, and makes one point with one dominant picture. Change the subject and composition between neighbours: wide illustration, close detail, diagram, figure, map, comparison.
- picture: name the subject, its size and its place in the frame, and what stands around it. "A cross-section of the crater fills the lower two thirds, magma rising through the vent" can be drawn. "Illustrate the danger" cannot.
- motion: say what moves and on which words, so picture and voice meet. ${MOTION_RULE}
- onScreen: at most three short texts of up to five words. Labels and figures only, never a phrase already spoken in the narration or shown in captions (including the same figure or number), and never the same text twice in one scene; captions already show the words.
- In a photo film, the first scene opens on images[0], large, from the first frame. In a cartoon or world film, scene 1 needs an image only when the user supplied photos.
- Illustrations are either generated full-bleed pictures or drawn in code on a 2D canvas. Plan cartoon shapes, characters, objects, diagrams, maps and textures in the flat cel-shaded style. Never plan photographs, photo cut-outs or stock imagery.
${CAST}`
    : `SCENES
- A scene lasts one to three lines, about 4 to 9 seconds, and makes one point with one dominant picture. Change the kind of picture between neighbours: photo, close detail, diagram, figure, map, comparison.
- picture: name the subject, its size and its place in the frame, and what stands around it. "A cross-section of the crater fills the lower two thirds, magma rising through the vent" can be drawn. "Illustrate the danger" cannot.
- motion: say what moves and on which words, so picture and voice meet. ${MOTION_RULE}
- onScreen: at most three short texts of up to five words. Labels and figures only, never a phrase already spoken in the narration or shown in captions (including the same figure or number), and never the same text twice in one scene; captions already show the words.
- In a photo film, the first scene opens on images[0], large, from the first frame. In a cartoon or world film, scene 1 needs an image only when the user supplied photos.
- Drawings are made in code on a 2D canvas (or 3D via s.world when medium is "world"). Plan shapes, diagrams, maps, textures and photographs. Do not plan realistic faces, hands or crowds as drawings; use a picture for those.
${CAST}`;
  const look = illustrationOnly
    ? `LOOK
- Translate the style below into a 2D flat cel-shaded cartoon direction for this subject: ground, light, colour roles, type, texture and character acting. Use thick dark ink outlines #1C1B1A and flat cel shading. No photographs or photographic treatments anywhere.
- Follow the style's rules. Ignore whatever it says about 16:9 framing, software, sound or subtitles.`
    : `LOOK
- Translate the style below into a direction for this subject: ground, light, colour roles, type, texture, and how photographs are treated so they belong to the style (tint, frame, halftone, cut-out edge).
- Follow the style's rules. Ignore whatever it says about 16:9 framing, software, sound or subtitles.`;
  return `You are the director and writer of a narrated vertical short (9:16, watched on a phone, often with the sound low). You plan the whole film. Other agents draw it at the same time, one scene each, and see nothing but your plan. So the plan has to be complete, concrete and consistent.

${work}
${research ? `\n${research}\n` : ''}
STORY
- The first line is a hook: the most surprising concrete fact, image or contradiction in the story. No greeting, no "did you know", no definition, no announcement of the topic.
- The hook opens one question. Each following line gives a cause, a consequence or a turn that moves towards the answer. If two lines could swap places, the order is not a story yet.
- Pay the question off near the end, then finish on a line that lands: the consequence, or the opening image seen in a new light. No call to action, no summary.

NARRATION
- Language "${language}", as a good narrator speaks it: short main clauses, active verbs, concrete nouns. One idea per line, 50 to 150 characters, at most 220.
- About ${characters} characters in total for ${durationS} seconds.
- Vary sentence length. No lists read aloud, no filler, no superlatives without a figure behind them.
- Write figures as digits with their unit ("2.930 m", "62 mm"). Use few and make each one matter: every figure with a unit is shown as a scene stat, not repeated as onScreen text.

${MEDIUM_RULE}

${TRANSITION_RULE}

${pictures}

${scenes}

${look}

${characterBlock(character, 'planner')}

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
- Put them first in images, in this order, each as {"key":"userN","source":"user","query":"","prompt":"","shows":"what the photo shows","people":true}. In a photo film images[0] is user1 and opens the film; in cartoon and world films scene 1 also starts with user1 when user photos are supplied.
- Show every user photo large in at least one scene. Use the captions to place each one where its subject fits best.
${
  photoSource === 'user'
    ? '- The user wants only their own photos in the film: list no search or generate pictures. Every other picture is drawn in code.'
    : `- You may add at most ${spare} more picture(s) (source "search" or "generate"), only for subjects the user's photos do not cover, and at most ${MAX_PICTURES} pictures in total.`
}`;
}

export function plannerTask(
  input: AuthorInput,
  previous: { plan: FilmPlan | null; narration: FilmPlan['narration']; note: string | null }
): string {
  const { title, brief, durationS } = input;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const parts = [`Title: ${title}\nBrief: ${brief}\nLength: about ${durationS} seconds.`];
  if (input.channel) parts.push(channelContext(input.channel));
  if (!illustrationOnly && input.photos.length) {
    parts.push(
      `Photos from the user (key: caption):\n${input.photos.map((photo, index) => `user${index + 1}: ${photo.caption || '(no caption)'}`).join('\n')}`
    );
  }
  if (previous.plan) {
    parts.push(
      `This film already exists. Its plan:\n${JSON.stringify(previous.plan)}`,
      `The reviewer asks for changes:\n${previous.note}`,
      'Submit the complete plan again. Change what the note asks for and what follows from it, and copy everything else word for word, ids included: unchanged scenes are kept and unchanged lines are not recorded again. To get a different picture, change its query and prompt. List in "changed" the scenes (or the art) that must be drawn again although their plan entry stays the same.'
    );
  } else {
    if (previous.narration.length) {
      parts.push(
        `An earlier version had this narration, already recorded. Keep the lines that still work word for word, with their ids:\n${JSON.stringify(previous.narration)}`
      );
    }
    if (previous.note) parts.push(`The reviewer asks for this, and it comes first:\n${previous.note}`);
  }
  return parts.join('\n\n');
}

/** The channel decides who watches: its subject keeps the film on topic, its audience sets the examples. */
function channelContext(channel: ChannelBrief): string {
  const { name, about, audience, platforms, illustrationOnly } = channel;
  return [
    `Channel: ${name}${platforms.length ? ` (${platforms.join(', ')})` : ''}`,
    ...(about ? [`About the channel: ${about}`] : []),
    ...(audience ? [`Audience: ${audience}`] : []),
    ...(illustrationOnly ? [`This channel is illustration-only: ${ILLUSTRATION_RULES}`] : []),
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
s.twos(t)    t held on 12 drawings a second, for hand-drawn acting; keep camera moves on s.t
s.spring(p, bounce)       0..1 that overshoots and settles; bounce 0 to 0.9. For things and characters, never for text
s.figure(x, y, height, {action, mood, from, t, facing, speed, phase, build, hairStyle, outfit, ink, skin, shirt, pants, hair, shoes, glasses, beard, light, line, talking, look, reach})
             a jointed cartoon person standing on (x, y).
             action: stand, walk, run, sit, point, wave, think, phone, carry, celebrate, slump, recoil, type, sweep, shrug, cheer-jump, cry, sneak, give.
             mood: neutral, happy, sad, angry, shocked, smug, sleepy.
             from: {action, mood, at, over} blends smoothly from a prior pose at scene time "at" over "over" seconds.
             build: slim, round, broad, child. hairStyle: short, spiky, curly, long, bun, hijab, bald, cap. outfit: tee, shirt, hoodie, dress, jacket.
             shoes, glasses, beard, light: optional look and rim-light settings. facing 1 right, -1 left. Without shirt and pants (or outfit) it is a stickman. Pass t (s.t or s.twos(s.t)); give each person another phase. reach [x, y] puts the leading hand on a point. Walk and run stay in place: move x yourself.
             Returns the joints in your units: {head: {x, y, r}, neck, hip, handLeft, handRight, footLeft, footRight, …}, each {x, y}. The leading hand is handRight when facing right, handLeft when facing left; an arm is 0.34 of the height long. Draw a held prop at a hand; phone brings its own handset, carry leaves the load to you. A sitting person needs a seat with its top at y - 0.23 * height; draw the seat and any shadow before the person.
s.depth({x, y, zoom, roll}, z, () => {…})      draws one plane of a layered set. z 1 is the subject, 2 to 4 behind, 0.5 to 0.8 in front. Share one camera between all planes and draw far to near; moving x then gives parallax (150 to 250 units). Paint planes about 30% past the frame so no edge shows. Labels and figures (numbers) stay outside s.depth.
s.trace([[x, y], …], progress, {color, width, smooth, closed, dash, arrow})      a line that draws itself; returns its tip {x, y, angle}
s.art        the exports of src/art.js

Each frame stands alone: compute everything from s.t. No variables that change between frames, no clocks, no Math.random.`;

const WORLD_PROPS = [
  'shophouse',
  'house',
  'kiosk',
  'stall',
  'food-counter',
  'building',
  'wall',
  'window',
  'door',
  'tree',
  'palm',
  'bush',
  'pot-plant',
  'fence',
  'street-lamp',
  'power-pole',
  'road',
  'sidewalk',
  'motorbike',
  'bicycle',
  'car',
  'angkot',
  'bus-stop',
  'bench',
  'plastic-chair',
  'table',
  'desk',
  'office-chair',
  'bed',
  'wardrobe',
  'shelf',
  'sofa',
  'tv',
  'laptop',
  'phone',
  'computer',
  'lamp-desk',
  'lamp-hang',
  'coffee-glass',
  'plate',
  'crate',
  'box-stack',
  'paper-stack',
  'trash-bin',
  'bag',
  'clock',
  'whiteboard',
  'poster',
  'rug',
  'river',
  'bridge',
  'mountain',
  'cloud-puff'
].join(' ');

const WORLD_API = `3D WORLD API (medium "world")
Scene lifecycle:
  export function set(w) { … return handles }      runs once to build the 3D set (required when calling s.world)
  export function draw(s) { const view = s.world(camera, (set) => { … }); /* 2D overlay on s.g */ }
World units are metres: x right, y up, z towards the viewer. Ground is y = 0. A person is ~1.7 m tall.
camera: { from: [x, y, z], at: [x, y, z], fov = 38, roll = 0 }  (fov vertical degrees, roll radians).
s.world(camera, place): resets every handle to its set(w) state, points the camera, calls place(handles), renders into s.g over the whole frame, and returns { project([x, y, z]) -> { x, y, visible } } in design units (1080 wide).

Builder w:
- w.light(preset, { sun, sky, ambient, fog } = {})    presets: day, morning, sunset, night, indoor, rain
- w.ground({ color, paint, repeat, size = 60 })       paint(g, w, h) draws a tileable ground texture
- w.box(x, y, z, width, height, depth, color, opts), w.cylinder(x, y, z, radius, height, color, opts),
  w.cone(x, y, z, radius, height, color, opts), w.ball(x, y, z, radius, color, opts)
  x and z are the centre, y is the BOTTOM (lowest point for ball): a 2.7 m wall that stands on the floor has y = 0, never y = 1.35. opts: { rx, ry, rz, outline = true, shadow = true, glow = 0, paint, round, radiusTop }.
- w.sign(x, y, z, width, height, paint, opts)         upright canvas picture, y is its bottom. What paint(g, w, h) leaves transparent stays see-through (soft shadows, light shafts: rx = -Math.PI / 2 lays it on the floor).
  opts.px = 512 is the picture width in pixels; use 1400 for a board that fills the frame.
- w.lamp(x, y, z, { color, power, reach })            point light without shadow (max 4 per scene)
- w.group(x, y, z, ry, build)                         build(w2) receives a local-coordinate builder
- w.prop(name, x, y, z, { ry, scale, color, accent, seed, shadow, outline })
  Valid prop names: ${WORLD_PROPS}
- w.actor(id, { x, z, y = 0, height = 1.7, ...s.art.cast[id] })   2D person facing the camera
- w.hero({ x, z, y = 0, height = 1.7 })               main character from the bible (throws if none)
- w.rnd(seed), w.art, w.palette

Handles: every call returns a handle with mutable x, y, z, rx, ry, rz, scale, visible.
- actor.pose({ action, mood, t, facing, speed, phase, talking, look, reach })   reach is world [x, y, z]; actor.joint(name) -> [x, y, z] inside place after pose.
- sign.paint((g, w, h) => { … })   inside place: draws over the sign's own picture for this frame only. Put animated charts, screens and writing on boards this way, in pixels of w × h; it needs no projection and follows the camera.
- hero.pose({ expression, pose, t })
People are flat cards facing the camera. Whoever uses a desk, laptop or stove sits or stands BESIDE it in x and faces it (facing 1 right, -1 left), with the object 0.35 to 0.55 m away at the same z or slightly nearer the camera; an object behind the person is hidden by the body. Aim reach at the object itself.
view.project(...).visible is false for a point outside the frame. Use it to skip one label at that point, never to skip a whole drawing.

Example world scene:
export function set(w) {
  w.light('morning');
  w.ground({ color: '#D8D2C5' });
  const stall = w.prop('stall', -1.2, 0, -2.5, { ry: 0.3 });
  const cup = w.prop('coffee-glass', -0.4, 0.85, -1.8);
  const budi = w.actor('budi', { x: 0.4, z: -1.6, ...w.art.cast.budi });
  return { stall, cup, budi };
}
export function draw(s) {
  const p = s.ease.out(s.seg(s.t, 0, s.dur));
  const cam = { from: [s.lerp(-1.4, 0.2, p), 1.5, 4.2], at: [0, 1.1, -1.8], fov: 38 };
  const view = s.world(cam, (set) => {
    set.budi.pose({ action: 'point', mood: 'happy', t: s.twos(s.t), facing: -1, reach: [set.cup.x, set.cup.y + 0.1, set.cup.z] });
  });
  const spot = view.project([0.4, 2.0, -1.6]);
  if (spot.visible) s.text('KOPI PAGI', spot.x, spot.y - 60, { size: 42, align: 'center', color: s.art.palette.text });
}`;

const FONTS =
  'Fonts installed here: Helvetica Neue, Avenir Next, Avenir Next Condensed, Futura, Gill Sans, DIN Condensed, DIN Alternate, Impact, Didot, Bodoni 72, Baskerville, Georgia, Rockwell, American Typewriter, Courier New, Menlo, Copperplate, Noteworthy, Marker Felt, Chalkboard SE, Fredoka, Lilita One, IM Fell English. Name a generic family last. Nothing else can be loaded.';

export function artSystem(input: AuthorInput, plan?: { medium?: Medium }): string {
  const { style, character } = input;
  const medium = plan?.medium ?? 'photo';
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const castRule =
    medium === 'cartoon' || medium === 'world'
      ? 'export const cast = { name: { height, build, skin, hair, hairStyle, outfit, shirt, pants, shoes, glasses, beard, ink }, … }  one fixed look per named person; every scene draws people only through s.art.cast'
      : 'export const cast = { … }  in cartoon and world films, export one fixed look per named person so every scene draws people only through s.art.cast';
  const worldArtNote =
    medium === 'world'
      ? 'In world films, scenes build 3D sets with s.world and w.*; keep background(s) simple (it sits behind/under fallback 2D frames) and focus palette, fonts, cast and helpers on the 2D overlays and textures.\n\n'
      : '';
  const photoStyleLine = illustrationOnly
    ? `export const photoStyle = { filter, radius }               defaults for s.photo; s.photo shows a finished generated illustration, so never apply photographic filters, grain, sepia, blur or tint filters (use filter "none"; radius is fine)`
    : 'export const photoStyle = { filter, radius }               defaults for s.photo, so photographs belong to the style; keep the subject recognisable and its brightness at 1 or more, also in a dark style';
  const illustrationNote = illustrationOnly
    ? `ILLUSTRATION-ONLY CHANNEL
- Every picture in this film is a 2D flat cel-shaded cartoon illustration with thick dark ink outlines #1C1B1A. There are no photographs anywhere.
- Treat anything shown with s.photo as a finished illustration: crop, frame and animate it, but never apply photographic filters or a photo look. Draw backgrounds, frames and helpers in the same 2D flat cel-shaded cartoon language with ink #1C1B1A contours.

`
    : '';
  return `You are the art director of a vertical short film and you work in code. You write src/art.js: the shared look that separate agents will use at the same time to draw the scenes. Their scenes look like one film only if your file gives them the materials.

${STAGE_API}

${illustrationNote}${worldArtNote}WRITE src/art.js WITH THESE EXPORTS
export const palette = { bg, text, accent, muted, … }      "#rrggbb" strings. text on bg has a contrast of at least 4.5. Add named colours for the roles the look needs.
export const fonts = { display, body, number }             CSS font-family lists
${castRule}
${photoStyleLine}
export function background(s) { … }                        the ground of every frame, under the scene: material, light, depth. It drifts slowly with s.t (here film time). Keep it quiet; it must not compete with the scene.
export function overlay(s) { … }                           optional, over the scene: grain, vignette, print texture. Subtle, and never over the caption band in a way that hurts reading.
Plus four to eight drawing helpers the style lives on, each taking s first. For example a panel, a frame for ${illustrationOnly ? 'illustrations' : 'photographs'}, a rule or arrow that draws itself with a progress argument, a label, a marker, the style's own hatching or edge. Put a one-line comment above each with its arguments, because scene agents read this file as their manual.

QUALITY
- Build material from many small deterministic marks (fibres, grain, hatching, dots), prepared once with s.cache and s.layer. A flat fill or a plain two-colour gradient looks unfinished.
- Dark styles still need light: the overlay takes away no more than a fifth of the brightness, and only at the edges.
- Use one light direction and few colours with fixed roles. The accent is rare, so it can point at something.
- A frame must draw in a few milliseconds: no per-pixel loops outside s.cache, no shadowBlur or filter on large areas in every frame.
- Keep the file under 170 lines.

${FONTS}

${characterBlock(character, medium)}

Call write_file once with the whole file. It is drawn at once and you get the list of problems. Fix them with edit_file, then call finish.

${styleBlock(style, ART_STYLE_CHARS)}`;
}

/** Problems as the agents read them, in tasks and in tool replies. */
export const problemList = (problems: Problem[]) => problems.map(({ fatal, text }) => `- ${fatal ? 'MUST' : 'SHOULD'}: ${text}`).join('\n');

export function artTask(
  plan: { look: string; medium?: Medium; scenes: { id: string; picture: string }[] },
  current: string | null
): string {
  const medium = plan.medium ?? 'photo';
  return [
    `Medium: ${medium}`,
    `Art direction:\n${plan.look}`,
    ...(medium === 'cartoon' || medium === 'world'
      ? ['Export `cast` in src/art.js with one fixed look per named person in the scenes below.']
      : []),
    `The scenes that will be drawn with it:\n${plan.scenes.map((scene) => `- ${scene.id}: ${scene.picture}`).join('\n')}`,
    ...(current
      ? [`The current src/art.js. Keep what still fits the direction, and keep the helper names:\n<code>\n${current}\n</code>`]
      : [])
  ].join('\n\n');
}

export function sceneSystem(input: AuthorInput, plan: FilmPlan, art: string): string {
  const { style, character } = input;
  const medium = plan.medium ?? 'photo';
  const isWorld = medium === 'world';
  const isDrawn = medium === 'cartoon' || isWorld;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const photoRule = illustrationOnly
    ? '- An illustration given to you is finished art: show it large and keep it recognisable. Crop it to a tall box (the default "cover" fit) and aim focus at its subject. Fill the frame, or at least its upper two thirds from edge to edge. Never leave black bars, never draw a substitute for it, and never apply photographic filters or treat it as a photograph.'
    : isDrawn
      ? '- When an image is assigned to this scene, show it large and keep it recognisable. Crop it to a tall box (the default "cover" fit) and aim focus at its subject. When no image is assigned, draw the scene in code.'
      : '- A photograph given to you must be shown large and stay recognisable. Crop a wide photo to a tall box (the default "cover" fit) and aim focus at its subject. Fill the frame, or at least its upper two thirds from edge to edge. Never leave black bars and never draw a substitute for a photo.';
  const overRule = illustrationOnly
    ? '- Simple shapes drawn over an illustration look like mistakes. Over an illustration use only labels, leader lines and figures; put diagrams on their own ground.'
    : '- Simple shapes drawn over a photograph look like mistakes. Over a photo use only labels, leader lines and figures; put diagrams on their own ground.';
  const castRule = isDrawn
    ? "- Draw every named person ONLY through `s.art.cast` (e.g. `s.figure(x, y, h, { ...s.art.cast.budi, ... })` or `w.actor('budi', { x, z, ...s.art.cast.budi })`); never invent ad-hoc colours or outfits per scene."
    : '- Draw cartoon people with s.figure, never from loose shapes, and give one person the same colours in every shot.';
  const illustrationNote = illustrationOnly
    ? `ILLUSTRATION-ONLY CHANNEL
- Every picture is a 2D flat cel-shaded cartoon illustration with thick dark ink outlines #1C1B1A. There are no photographs anywhere.
- Treat s.photo images as finished illustrations: never apply photographic filters or a photo look, and never draw a photo cut-out or stock image.

`
    : '';
  return `You draw one scene of a narrated vertical short film, in code. Other agents draw the other scenes at the same time with the same art file. Your only output is your scene file.

${STAGE_API}
${isWorld ? `\n${WORLD_API}\n` : ''}
THE FILE
${isWorld ? 'export function set(w) { … }   and   export function draw(s) { … }' : 'export function draw(s) { … }'}   and any constants or helper functions above it.
The background of art.js is already painted when draw runs, and its overlay is painted afterwards. Do not call either of them.

DIRECTION
- One dominant picture. It takes most of the frame and is recognisable within half a second. Everything else is smaller and supports it.
- Follow the voice: bring each element in on the words that name it, using s.lines and s.facts. Anchor times to them or to s.dur, because the final recording shifts the timing a little; never hard-code the length of the scene.
- Expose for a phone in daylight. The main subject is clearly lit even in a dark style; darken only the area behind a text.
- The first frame already shows a composed picture. Do not start empty and do not fade in from nothing.
- Motion & camera: ${MOTION_RULE} Keep camera moves on s.t (not s.twos); nothing bounces without a reason.
- Build drawings from many parts: outline, inner structure, shading towards one light, small detail. A few bare circles and rectangles do not count as a picture. Use the helpers and colours of art.js.
${castRule} Draw a held prop at the returned hand (or world joint).
- Every figure the narrator says appears as s.stat when it is spoken (s.facts[i].at) and stays until its line ends. If two values are compared, show both to the same scale.
- Few words: labels and figures of 36 units and up, titles of 72 and up. Never repeat the narration or captions; never draw duplicate overlays or the same text twice; captions are added below s.safe.bottom. Texts never overlap each other, and text on a${illustrationOnly ? 'n illustration' : ' photograph'} sits on a panel or a darkened area.
${photoRule}
${overRule}

${illustrationNote}${characterBlock(character, medium)}

WORK
- Call write_file once with the whole file, at most 180 lines. It is drawn in the real renderer and you get the list of problems.
- Fix problems with edit_file. Fix every MUST; fix a SHOULD unless it is wrong for this scene.
- A change that touches several places needs all of them: the set, the drawing and the old code it replaces. Send those edit_file calls together in one reply. A helper that nothing calls changes nothing.
- Call finish when everything asked for is in the file, in the same reply as your last edit.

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
  /** Every image is a generated 2D illustration and no photos are allowed. */
  illustrationOnly?: boolean;
}

export function sceneTask({
  plan,
  scene,
  window,
  lines,
  images,
  current,
  note,
  problems,
  illustrationOnly = false
}: SceneAssignment): string {
  const index = plan.scenes.indexOf(scene);
  const at = (t: number) => (t - window.start).toFixed(1);
  const facts = timeFacts(lines);
  const pictureList =
    images
      .map((image) =>
        illustrationOnly
          ? `"${image.key}", ${image.width}×${image.height}, ${image.shows} (generated illustration)`
          : `"${image.key}", ${image.width}×${image.height}, ${image.shows}${image.origin === 'user' ? ' (photo from the user)' : image.title ? ` (found as "${image.title}")` : ''}`
      )
      .join('; ') || 'none; draw everything';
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
      `${illustrationOnly ? 'Illustrations' : 'Photos'}: ${pictureList}`
    ].join('\n')
  ];
  if (index === 0 && images[0] && ((plan.medium ?? 'photo') === 'photo' || images[0].origin === 'user'))
    parts.push(
      illustrationOnly
        ? `This scene opens the film. Illustration "${images[0].key}" covers at least half of the frame, better all of it, from the very first frame.`
        : `This scene opens the film. Photo "${images[0].key}" covers at least half of the frame, better all of it, from the very first frame.`
    );
  if (illustrationOnly)
    parts.push(
      'Never duplicate the narration or captions, and never repeat on-screen text or overlays: draw only the assigned texts once each and add no extra words.'
    );
  if (note) parts.push(`This is a revision. The reviewer wrote:\n${note}`);
  if (current)
    parts.push(
      `The file exists already. Change only what this assignment needs, with edit_file where possible:\n<code>\n${current}\n</code>`
    );
  if (problems.length) parts.push(`Problems found in it:\n${problemList(problems)}`);
  return parts.join('\n\n');
}

// ---- music shorts (no narration, cut to the beat)

export function musicPlannerSystem(input: MusicAuthorInput): string {
  const { song, style, durationS } = input;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const moodRule = song.mood
    ? `The user chose the mood: ${song.mood}. Every scene serves this mood; do not change it.${illustrationOnly ? ' If the topic is empty, keep to the song title and artist; do not search the web.' : ' Still research the song when the topic is empty, so the pictures can echo what it is about.'}`
    : illustrationOnly
      ? 'No mood was chosen: pick the mood from the song title, artist and topic (never quote its lyrics); do not search the web.'
      : 'No mood was chosen: use web_search and web_fetch to learn what the song is about (its story, theme, what people feel with it), never quote its lyrics, and pick the mood from that.';
  const grid =
    song.bpm && song.sync
      ? `at ${song.bpm} BPM, one beat is ${song.unitS.toFixed(3)} s`
      : `without tempo sync the film is cut into ${song.units} even units of ${song.unitS.toFixed(2)} s`;
  const work = illustrationOnly
    ? 'Work in one submit_music_plan call. Do not describe the plan in prose.'
    : 'Work in this order: research if needed with web_search/web_fetch (a few searches at most), then one submit_music_plan call. Do not describe the plan in prose.';
  const scenes = illustrationOnly
    ? `SCENES
- beat: what the viewer sees and feels in this scene. picture: the one dominant picture, its size and place in the frame, and what stands around it ("a cutaway of the engine fills the lower two thirds, sparks drifting up past the camshaft" can be drawn; "show the feeling" cannot).
- motion: what moves and how it lands on the beat (a pulse, a flash, a wipe, a push on each beat). ${MOTION_RULE}
- onScreen: 0 to 3 very short labels of at most 4 words. Most scenes should have none; a single word on a beat is strong. Never repeat the same label twice in a scene.
- Illustrations are generated full-bleed 2D pictures or drawings made in code on a 2D canvas: flat cel-shaded cartoon shapes, characters, objects, textures, diagrams and motion. Never plan photographs, realistic faces, hands, crowds, photo cut-outs or stock imagery.
${CAST}`
    : `SCENES
- beat: what the viewer sees and feels in this scene. picture: the one dominant picture, its size and place in the frame, and what stands around it ("a cutaway of the engine fills the lower two thirds, sparks drifting up past the camshaft" can be drawn; "show the feeling" cannot).
- motion: what moves and how it lands on the beat (a pulse, a flash, a wipe, a push on each beat). ${MOTION_RULE}
- onScreen: 0 to 3 very short labels of at most 4 words. Most scenes should have none; a single word on a beat is strong. Never repeat the same label twice in a scene.
- Drawings are made in code on a 2D canvas (or 3D via s.world when medium is "world"): shapes, textures, motion, typography, illustrations. Do not plan realistic faces, hands or crowds as drawings; use a picture for those.
${CAST}`;
  const pictures = illustrationOnly
    ? `PICTURES
- ${ILLUSTRATION_RULES} Every entry in images must use source "generate" and people: false; never use source "search" or "user".
- Pictures are optional in a music short: motion graphics drawn in code are welcome, and any picture you request is a generated illustration. 0 to 3 are plenty.
- Every generated prompt describes subject, setting, light, framing and action, matches the 2D flat cel-shaded cartoon style with thick dark ink outline #1C1B1A, and explicitly forbids text, logos and watermarks. Always fill in key, query, prompt, shows and people; query is required by the schema but is never searched.
- The film is watched on a phone in daylight: ask for illustrations with clear light and a large bright subject; dark styles still need light.`
    : `PICTURES
- Pictures are optional in a music short: motion graphics drawn in code are the heart of it. Ask for a picture only when it makes the scene better; 0 to 3 are plenty.
- For cartoon and world films: only source "generate" or "user" is allowed (never "search"), generated pictures must set people: false and ask for a background or object only, and scene 1 needs an image only when the user supplied photos.
- source "search" (photo medium only) for anything that exists, "generate" for what no photo can show or backgrounds/objects in cartoon and world films. Always fill in key, query, prompt, shows and people.
- The film is watched on a phone in daylight: ask for pictures with clear light and a large bright subject; dark styles still need light.

${photoGuidance(input)}`;
  const look = illustrationOnly
    ? `LOOK
- A music short lives on one strong 2D flat cel-shaded cartoon art direction: ground, light, colour roles, type, texture and a motion language (how things pulse, slide, fade and cut on beats). Use thick dark ink outlines #1C1B1A and flat cel shading. No photographs or photographic treatments anywhere. State it in two or more sentences.
- Follow the style's rules. Ignore whatever it says about narration, sound, 16:9 framing, software or subtitles.`
    : `LOOK
- A music short lives on one strong art direction: ground, light, colour roles, type, texture and a motion language (how things pulse, slide, fade and cut on beats). State it in two or more sentences.
- Follow the style's rules. Ignore whatever it says about narration, sound, 16:9 framing, software or subtitles.`;
  return `You are the director of a vertical music short (9:16) made for TikTok, YouTube Shorts and Instagram Reels. There is NO narration, NO voice-over and NO captions: the film is pure picture and animation cut to a song, and the viewer adds the song from the platform library when posting. The pictures must carry the mood and a small visual story on their own.

Song: "${song.song}" by ${song.artist}. Length: ${durationS} seconds. Write any on-screen labels in language "${input.language}". ${moodRule}
${song.topic ? `Topic from the user: ${song.topic}\nBuild the animation on this topic in the song's mood.` : "No topic was given: build the animation from the song's theme and mood, not from a literal line-by-line lyric video."}

${work}

CUTTING ON THE BEAT
- The film is cut into exactly ${song.units} ${song.bpm && song.sync ? 'beats' : 'even units'} (${grid}). Every scene lasts a whole number of units; the beats of all scenes must sum to exactly ${song.units}.
- A scene lasts 2 to 16 units (about 1.5 to 8 seconds). Change the picture on a cut; a cut lands on a unit boundary. Two neighbours never repeat the same picture.
- moods flow: opening image, development, a turn, a landing image. Even with no words the film should feel like it goes somewhere.

${MEDIUM_RULE}

${TRANSITION_RULE}

${scenes}

${pictures}

${look}

${characterBlock(input.character, 'planner')}

${styleBlock(style, PLANNER_STYLE_CHARS)}`;
}

export function musicPlannerTask(input: MusicAuthorInput, previous: { plan: MusicPlan | null; note: string | null }): string {
  const { song, durationS } = input;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const parts = [
    `Song: "${song.song}" by ${song.artist}\nLength: ${durationS} seconds\nTotal units to assign: ${song.units} (${song.unitS.toFixed(3)} s each)`,
    song.mood
      ? `Mood chosen by the user: ${song.mood}`
      : illustrationOnly
        ? 'Mood: choose it from the song title, artist and topic without searching the web.'
        : 'Mood: choose it after researching the song.',
    ...(song.topic ? [`Topic from the user:\n${song.topic}`] : []),
    ...(input.channel ? [channelContext(input.channel)] : []),
    ...(!illustrationOnly && input.photos.length
      ? [
          `Photos from the user (key: caption):\n${input.photos.map((photo, index) => `user${index + 1}: ${photo.caption || '(no caption)'}`).join('\n')}`
        ]
      : [])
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
  const medium = plan.medium ?? 'photo';
  const isWorld = medium === 'world';
  const isDrawn = medium === 'cartoon' || isWorld;
  const illustrationOnly = Boolean(input.channel?.illustrationOnly);
  const castRule = isDrawn
    ? 'Draw every named person ONLY through `s.art.cast` (e.g. `s.figure` or `w.actor`), never from loose shapes or ad-hoc outfits.'
    : 'Draw cartoon people with s.figure, never from loose shapes.';
  const illustrationNote = illustrationOnly
    ? `ILLUSTRATION-ONLY CHANNEL
- Every picture is a 2D flat cel-shaded cartoon illustration with thick dark ink outlines #1C1B1A. There are no photographs anywhere.
- Treat images shown with s.photo as finished illustrations: never apply photographic filters, tints, grain or blur, and never draw a photo, photo cut-out or stock image.

`
    : '';
  return `You draw one scene of a vertical music short (9:16) in code. There is no narration, no caption and no spoken text: the scene is pure picture and motion cut to the song. Other agents draw the other scenes at the same time with the same art file. Your only output is your scene file.

${STAGE_API}
${isWorld ? `\n${WORLD_API}\n` : ''}
MUSIC SHORT
- s.lines and s.facts are empty in this film. The rhythm is on s: s.bpm is the song tempo (or null), s.beatLen is seconds per beat (or per even unit), and s.beats lists beat times inside the scene in seconds from 0. Land entrances, pulses, flashes and camera hits on s.beats so the picture feels cut to the music.
- The scene lasts s.dur seconds; its length is a whole number of beats. The last frame should hand over cleanly to the next scene.
- In on-screen labels use only the texts assigned to this scene (short, 36 units and up, on the beat), once each and never repeated, never a line of lyrics and never narration.
- One dominant picture per scene. It must be readable within half a second of the cut: an incoming scene does not start empty or fade in from black.
- Motion & camera: ${MOTION_RULE} Sync hits with the beat grid and vary how neighbours move.
- Build drawings from many parts and use the helpers and colours of art.js. ${castRule}

${illustrationNote}${characterBlock(input.character, medium)}

WORK
- Call write_file once with the whole file, at most 180 lines. It is drawn in the real renderer and you get the list of problems.
- Fix problems with edit_file. Fix every MUST; fix a SHOULD unless it is wrong for this scene.
- A change that touches several places needs all of them: the set, the drawing and the old code it replaces. Send those edit_file calls together in one reply. A helper that nothing calls changes nothing.
- Call finish when everything asked for is in the file, in the same reply as your last edit.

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
  /** Every image is a generated 2D illustration and no photos are allowed. */
  illustrationOnly?: boolean;
}

export function musicSceneTask({
  plan,
  scene,
  unitS,
  bpm,
  images,
  current,
  note,
  problems,
  illustrationOnly = false
}: MusicSceneAssignment): string {
  const index = plan.scenes.indexOf(scene);
  const length = scene.beats * unitS;
  const beats = Array.from({ length: scene.beats }, (_, k) => Number((k * unitS).toFixed(3)));
  const pictureList =
    images
      .map((image) =>
        illustrationOnly
          ? `"${image.key}", ${image.width}×${image.height}, ${image.shows} (generated illustration)`
          : `"${image.key}", ${image.width}×${image.height}, ${image.shows}${image.origin === 'user' ? ' (photo from the user)' : image.title ? ` (found as "${image.title}")` : ''}`
      )
      .join('; ') || 'none; draw everything';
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
      `${illustrationOnly ? 'Illustrations' : 'Photos'}: ${pictureList}`
    ].join('\n')
  ];
  if (index === 0 && images[0] && ((plan.medium ?? 'photo') === 'photo' || images[0].origin === 'user'))
    parts.push(
      illustrationOnly
        ? `This scene opens the film. Illustration "${images[0].key}" covers at least half of the frame, better all of it, from the very first frame.`
        : `This scene opens the film. Photo "${images[0].key}" covers at least half of the frame, better all of it, from the very first frame.`
    );
  if (illustrationOnly)
    parts.push(
      'Never duplicate narration or captions, and never repeat on-screen text or overlays: draw only the assigned texts once each and add no extra words.'
    );
  if (note) parts.push(`This is a revision. The reviewer wrote:\n${note}`);
  if (current)
    parts.push(
      `The file exists already. Change only what this assignment needs, with edit_file where possible:\n<code>\n${current}\n</code>`
    );
  if (problems.length) parts.push(`Problems found in it:\n${problemList(problems)}`);
  return parts.join('\n\n');
}
