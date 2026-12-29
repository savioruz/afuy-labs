# Film 3D world

Status: in progress. The owner asked for 2D characters with thick outlines acting in a lit 3D world.

## Why

The first layered film (job 34) showed four faults: the lead was painted into a generated opening picture
and then changed look, people moved stiffly, depth was barely visible, and nobody looked at the result.
A plan always had to open on a picture, one transition served the whole film, and the agents were never
sent an image, although the routed model reads images (tested).

## Constraints

- All code, art and text is original. kisalora-animation's licence forbids redistribution: do not open,
  search for or copy that repository. The genre is the only thing shared.
- No new dependency. Three.js 0.170 ships in the Lemo-Opuscar bundle and is served to film pages at
  `/node_modules/three/build/three.module.js`.
- Every frame is a pure function of film time. Frames are requested in any order by several browsers.
- A spike measured 7 ms per 1080x1920 frame on an M1 Pro (Metal) and byte-identical frames in two browsers.
  Without a GPU Chrome falls back to software rendering, which is much slower.
- Films that never use the world must not load Three.js or create a WebGL context.

## Contract

### Scene files

```js
export function set(w) { … return handles }      // optional, runs once: builds the 3D set
export function draw(s) {
  const view = s.world(camera, (set) => { … });   // places things for this frame, then renders full-frame
  // 2D drawing on s.g goes over it
}
```

World units are metres, x right, y up, z towards the viewer. The ground is y = 0. A person is about 1.7 tall.

- `camera`: `{ from: [x,y,z], at: [x,y,z], fov = 38, roll = 0 }`; fov is vertical degrees, roll radians.
- `s.world(camera, place)`: resets every handle to the state it had when `set(w)` returned, points the camera,
  calls `place(handles)`, renders into `s.g` over the whole frame, and returns
  `{ project([x,y,z]) → { x, y, visible } }` in design units (1080 wide).
- `s.world` in a file without `set` throws a clear error.

### Builder `w`

- `w.light(preset, { sun, sky, ambient, fog } = {})`: presets `day morning sunset night indoor rain`.
- `w.ground({ color, paint, repeat, size = 60 })`; `paint(g, w, h)` draws a tileable texture.
- `w.box(x, y, z, width, height, depth, color, options)`, `w.cylinder(x, y, z, radius, height, color, options)`,
  `w.cone(…same as cylinder…)`, `w.ball(x, y, z, radius, color, options)`. (x, y, z) is the centre of the base;
  for a ball, its lowest point. Options: `{ rx, ry, rz, outline = true, shadow = true, glow = 0, paint, round, radiusTop }`.
- `w.sign(x, y, z, width, height, paint, options)`: an upright canvas picture, same base-centre anchor.
- `w.lamp(x, y, z, { color, power, reach })`: a point light without shadow, at most 4 per scene.
- `w.group(x, y, z, ry, build)`: `build(w2)` gets the same builder with local coordinates.
- `w.prop(name, x, y, z, options)`: an entry of the props library. Unknown names throw with the valid list.
- `w.actor(id, { x, z, y = 0, height = 1.7, …figure look })`: a drawn person who always faces the camera.
- `w.hero({ x, z, y = 0, height = 1.7 })`: the main character chosen for the video; throws when there is none.
- `w.rnd(seed)`, `w.art`, `w.palette`.

Every call returns a handle with mutable `x y z rx ry rz scale visible`. An actor also has
`pose({ action, mood, t, facing, speed, phase, talking, look, reach })`, `reach` being a world point, and
`joint(name) → [x, y, z]`, valid after `pose` inside `place`. A hero has `pose({ expression, pose, t })`.
When a scene places the hero, the stage does not also draw him over the frame.

### Plan

- `FilmPlan.medium` and `MusicPlan.medium`: `'photo' | 'cartoon' | 'world'`. Missing in an old plan means `photo`.
- `ImageRequest.people?: boolean`: whether the picture shows people.
- Cartoon and world films need no picture and may open on a drawn scene. Their pictures come from `generate`
  or `user` only, and generated ones never contain people: people are always drawn by the stage.
- `PlannedScene.transition?` and `MusicScene.transition?`: how this scene comes in; default is the film's.

### Review

After a scene passes the checks, a reviewer with eyes gets three stills of it plus one of the scene before,
and returns at most four concrete problems. One review and one repair per scene. A provider that cannot read images only
logs that the review was skipped; it never fails a film.
