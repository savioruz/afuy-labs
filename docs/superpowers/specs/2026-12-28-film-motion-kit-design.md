# Film motion kit

Status: implemented for review. The owner delegated the choice of scope; decisions below are open to change in the PR.

## Goal

Make cartoon, stickman and 2.5D shorts better without a new renderer. Today every scene agent invents
people, parallax and drawn lines from bare canvas calls, so figures differ between scenes and bodies
break at the joints. The studio should own those hard parts, as it already owns text, photos and the clock.

## What the research showed

| Source | Licence | Decision |
|---|---|---|
| doorlessai/stickman-video-director | MIT | Take the ideas: fixed bone lengths, a hand that really reaches its prop, named actions. Its puppet runtime is Python/Pillow/OpenCV and does not fit a browser canvas. |
| heygen-com/hyperframes | Apache-2.0 | Take the ideas: transitions that keep moving across the cut, drawing on twos, springs in closed form. Its renderer solves what Lemo-Opuscar already solves here. |
| fxrnands/kisalora-animation | Custom; no redistribution, no paid bundling | No code, assets or text used. 2.5D as a genre is implemented independently. |
| Remotion | Custom; companies may need a paid licence | Not used: a second renderer and React for no new picture. |
| Motion Canvas | MIT | Not used: generator-based scenes cannot be asked for one frame at time t as simply as `draw(s)`. |
| anime.js, GSAP | MIT / GSAP standard licence | Not used: scenes compute from `s.t`; a timeline library adds state. |
| Two.js, Konva, Fabric.js, PixiJS | MIT (Konva: see its repository) | Not used: scene graphs for interactive pages; the stage redraws a frame from nothing. |
| Lottie-web | MIT | Later candidate: importing finished animations needs an asset library and upload flow. |
| Zdog, Three.js | MIT | Later candidate: real 3D costs render time and bundle size; layered depth covers the common shots. |
| "Stickman Explainer Engine", "Anime Cartoon Generator", "Faceless Story Studio" | Unknown | The list gives no repository for them, so they were not assessed. |

No third-party code or assets are added, and no dependency.

## Design

All of it is studio-owned runtime, handed to scenes on `s`, deterministic, and a function of time.

- `runtime/figures.js`: `s.figure(x, y, height, options)` draws a jointed cartoon person standing on
  `(x, y)`. Named actions and moods, fixed bone lengths, optional `reach` target solved with two-bone
  IK. It returns the joints in the caller's units, so a prop can be drawn in the hand.
- `runtime/motion.js`: `s.depth(camera, z, draw)` draws one plane of a layered 2.5D set, `s.trace`
  draws a line progressively and returns its tip, `s.twos` steps time to 12 fps, `s.spring` settles.
- Transitions `slide`, `zoom` and `iris` join `cut`, `dissolve`, `push` and `wipe`.
- Two editable example styles, written for this kit: **Stickman Notebook** and **Layered Cartoon 2.5D**.
- Planner, art and scene prompts describe the kit, so agents use it when the style calls for people or depth.

The main character of a video is still drawn by the studio alone. `s.figure` is for everyone else.

## Errors

An unknown action or mood throws with the list of valid names. The scene checker already turns a throw
into a message for the agent, so it repairs the call. Non-finite coordinates throw as well.

## Tests

Pure tests cover bone lengths, reach, determinism, unknown names, depth and trace. A test in the real
renderer draws figures, depth and each transition through the film stage.

## Not included

Lottie import, real 3D, multiple uploaded characters per scene, a per-scene transition, and lip sync.
