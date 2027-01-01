// Editable styles the studio offers as a starting point. Each is created once as a custom
// style; from then on it belongs to the user, so changing the text here never touches it.

export interface StyleExample {
  /** Stored as styles.example_key; keeps an example from being created twice. */
  key: string;
  name: string;
  line: string;
  uses: string[];
  /** Null takes the category of the base style. */
  category: string | null;
  /** Slug of the bundled style whose metadata and version it is forked from, or null for the studio's own work. */
  base: string | null;
  content: string;
}

export const STYLE_EXAMPLES: StyleExample[] = [
  {
    key: 'everyday-toon',
    name: 'Everyday Sitcom Toon',
    line: 'Dialogue-driven cartoon comedy grounded in everyday life.',
    uses: ['Comedy', 'Everyday stories', 'Social shorts'],
    category: null,
    base: 'scifi-toon',
    content: `# Everyday Sitcom Toon — Style Prompt

## Essence
Hand-drawn adult sitcom animation about ordinary life, awkward conversations and small problems that grow into comic disasters. Use original characters and settings. Never reproduce an existing show's characters, names, costumes, catchphrases or distinctive compositions.

## Drawing and colour
- Use thick, near-black outlines with a subtle three-frame line boil at 12 fps, flat colour and hard-edged shadows. Keep line weight constant on screen.
- Design expressive faces with large white eyes, small pupils, elastic mouths and brows. Silhouettes should be recognizable in solid black.
- Set scenes in familiar places such as kitchens, offices and neighbourhood shops. Use ordinary objects, clothing and furniture. Choose a distinct but coherent palette for each location.
- Avoid gradients and keep text, faces and important action clear of the caption area.

## Performance and storytelling
- Build comedy from dialogue, contrasting reactions, interruptions, awkward pauses and reversals. Follow an absurd situation with a reaction close-up.
- Animate poses, mouths and blinks on twos at 12 fps; use anticipation, squash and stretch, and subtle breathing to keep held poses alive. Keep camera moves smooth.
- Choose shots for the story: medium two-shots, reaction close-ups, object inserts and occasional wide shots. Use hard cuts or simple wipes between locations.
- Use chunky readable titles and high-contrast subtitles. Keep dialogue clear over a light, playful score; silence can carry a punchline.

## Boundaries
Keep the world grounded in everyday reality. No futuristic technology, space travel, portals, aliens or supernatural devices. Invent a fresh cast and visual identity for each production.
`
  },
  {
    key: 'stickman-notebook',
    name: 'Stickman Notebook',
    line: 'Ink stick people act out an idea on a bright notebook page.',
    uses: ['Explainers', 'Everyday stories', 'Comedy'],
    category: 'Sketch & Board',
    base: null,
    content: `# Stickman Notebook — Style Prompt

## Essence
A vertical 9:16 short that looks drawn live in a notebook. Ink stick people act out one idea at a time, with a few props and one marker colour. The drawing is simple; the acting carries it. Invent the people and situations for each production.

## Drawing and colour
- Paper is warm off-white, about #FBF7EC, with faint blue-grey ruling and a few pale fibres. Prepare it once and hold it still. Keep it bright: a phone outdoors must still show every line.
- Ink is near-black, about #1C1B1A, with round caps and joins. Use one line weight for people and props, and a thinner one for background detail.
- Choose one marker accent for the whole film, such as tomato red or cobalt. Spend it on the thing that matters now: a prop, an arrow, an underline, a key figure. Never colour everything.
- Draw every person with \`s.figure\`, leaving shirt and pants unset so the limbs stay pure line. Tell people apart by hair, height, posture and prop.
- Keep one main figure large, about 700 to 1000 units high, or two figures at about 600. Leave clear paper around each silhouette.
- Suggest a place with two or three objects: a desk edge, a door, a lamp post. Empty paper is part of the picture.

## Acting and props
- Pick the action that tells the beat: \`walk\` to arrive, \`sit\` to wait, \`phone\` to receive news, \`think\` to doubt, \`point\` to explain, \`recoil\` for the shock, \`slump\` for defeat, \`celebrate\` for the win. Match the mood to it.
- Read the joints that \`s.figure\` returns and draw the prop at the hand, after the figure, so a cup, pen or letter travels with the arm. Use \`reach\` when a hand must touch something fixed, such as a door handle or a switch.
- Draw a chair or box under a sitting figure at hip height, and a short ground line under standing feet.
- Give two figures different \`phase\` values and turn them to face each other. They should never move in unison.

## Line life and self-drawing marks
- Pass \`s.twos(s.t)\` as the time of figures, props and any line wobble, so the drawing changes twelve times a second. Wobble by a unit or two at most, seeded by the drawing number.
- Draw arrows, underlines, circles and simple charts with \`s.trace\`, from the point where the thought begins to the point it reaches. Let each stroke land as its word is spoken, then rest.
- Finish one mark before starting the next. The eye follows the pen.

## Performance and storytelling
- Open on a figure already in trouble or in motion, not on an empty page or a title.
- Build each scene as setup, change, reaction. After the change, hold the reaction for half a second or more with only breath and a blink.
- Exaggerate the pose, not the detail: it must read in solid black at thumb size.
- Turn abstract ideas into things a person can carry, drop, push or queue for. Repeat a prop later in the film so it gathers meaning.
- Keep the page steady. Move closer only for a face or an object that changes the story.

## Boundaries
No gradients, drop shadows, photographic textures or dark pages. No crowds of tiny figures, no walls of handwriting and no more than one accent colour. Keep words short, inside the safe area and clear of faces. Use only original characters; do not imitate an existing comic, channel or mascot.
`
  },
  {
    key: 'layered-cartoon',
    name: 'Layered Cartoon 2.5D',
    line: 'Flat cartoon people in deep, layered sets with a slow camera.',
    uses: ['Storytelling', 'Explainers', 'Social shorts'],
    category: 'Cartoons',
    base: null,
    content: `# Layered Cartoon 2.5D — Style Prompt

## Essence
A vertical 9:16 cartoon staged like a paper theatre. Flat, boldly outlined people stand inside full-bleed sets built from separate planes, and a slow camera reveals the depth between them. The drawing stays 2D; distance comes from overlap, size, colour and parallax. Invent the cast and places for each production.

## Building the set
- Build each set from three to five planes with \`s.depth(camera, z, draw)\`, drawn from far to near. Use z of about 4 for sky or the far wall, 2 for the middle ground, 1 for the subject and 0.6 for the foreground. A fifth plane may sit near 3 or 1.4.
- Pass the same camera to every plane of a frame, and lay each plane out in normal frame coordinates.
- Extend skies, walls and floors beyond the frame by about 30% of its width and height on every side, so a pan never shows an edge. Move \`camera.x\` 150 to 250 units across the scene; a longer move needs wider planes.
- Give each plane one job and a clear silhouette: skyline, shop fronts, street with people, passing railing. Fill the tall frame from top to bottom.
- Let a foreground object frame the subject from a side or a lower corner: a door frame, a plant, a shelf edge, a parked bicycle. It must never cover a face, a hand at work or text.

## Drawing and colour
- Use thick, near-black outlines, about #1C1B1A, on people and main objects. Thin and lighten the outline on far planes.
- Shade flat: one base colour and one hard-edged shadow colour per surface.
- Choose one light direction for each set and keep it on every plane, person and prop.
- Make far planes paler, cooler and simpler; keep the strongest contrast and the warmest colour on the subject plane. Limit a set to five or six main colours.
- Prepare detailed scenery once with \`s.layer\` and \`s.cache\`, then move it as a plane.

## People
- Draw people with \`s.figure\` inside the subject plane, with shirt, pants and hair colours set. Give each person a fixed outfit and height, and keep them through the whole film.
- Before each figure, draw a flat contact shadow under the feet in the same plane, leaning away from the light. Without it people float.
- Stand people on the floor line of the set, and scale doors, chairs and tables to them.
- Draw held props at the hand joints that \`s.figure\` returns, inside the same plane, so they follow both the arm and the camera.
- Vary \`phase\`, \`facing\` and action between people. Let the listener react while the speaker gestures.

## Performance and storytelling
- Give every camera move a reason: a lateral drift to follow a walk or reveal who is waiting, a push-in from zoom 1 to about 1.15 when a decision lands. Otherwise hold still.
- Make one move per scene, slow and eased, and let it settle before the reaction. Never zoom out past 1, which uncovers the edges.
- Stage in depth: a cause in the background, the person in the middle, a consequence passing in front.
- Alternate wide sets with closer medium shots, and open on a person doing something.
- Keep small life in the set, such as a swaying sign or drifting cloud, quieter than the acting.

## Boundaries
No soft airbrushed gradients, blur, glossy 3D rendering or photographic cut-outs. No shaking or spinning camera. Keep text and faces inside the safe area. Use only original characters and places; do not imitate an existing show, film or game.
`
  },
  {
    key: 'cartoon-world',
    name: 'Cartoon World 3D',
    line: 'Thick-outlined 2D characters acting inside a toon-shaded 3D street or room.',
    uses: ['Storytelling', 'Comedy', 'Explainers'],
    category: 'Cartoons',
    base: null,
    content: `# Cartoon World 3D — Style Prompt

## Essence
A vertical 9:16 cartoon where flat, thick-outlined 2D people act inside a lit, toon-shaded 3D world. Spaces have real depth, long ground shadows and changing camera angles, while the cast stays crisp and readable on a phone. Invent original characters and locations for every production.

## Building the 3D set
- Stage every scene in \`set(w)\` and render it with \`s.world(camera, place)\`. Keep the ground at \`y = 0\` and scale props and buildings to a 1.7 m person.
- Choose a \`w.light\` preset (\`day\`, \`morning\`, \`sunset\`, \`night\`, \`indoor\`, \`rain\`) to set the mood and cast long shadows across the floor or street. Use \`w.lamp\` sparingly for warm pools in dark or indoor shots.
- Anchor the frame with foreground objects near the camera — a doorway edge, a pot plant, a parked motorbike, a table corner — so depth reads at once without blocking faces or hands.
- Build streets and rooms from \`w.prop\` entries, \`w.box\`, \`w.cylinder\` and \`w.sign\` with \`paint\` textures so surfaces never look bare.

## Camera and motion
- Use low and high camera angles to give weight to a moment: a low angle looking up at a speaker, a higher three-quarter view to show a room's layout.
- Move the camera once per scene with a clear story reason, travelling 0.6 to 3 m or shifting \`fov\` by 5 to 12 degrees from start to end.
- Stagger character entrances over 0.4 to 0.7 s with a long ease-out, hold 0.3 to 0.6 s before a payoff and after a reaction, and use anticipation before big actions.

## People and props
- Keep every named person consistent through \`s.art.cast\` and place them with \`w.actor\`, or \`w.hero\` when a main character exists.
- Connect hands to props: read \`actor.joint\` or pass \`reach\` in world coordinates so a hand touches a coffee glass, door handle or desk.

## Boundaries
No photorealistic textures, no soft airbrushed blur, no floating actors without ground contact and no static locked camera. Keep 2D labels inside the safe area and clear of faces. Use only original characters and places; do not imitate an existing show, film or game.
`
  }
];
