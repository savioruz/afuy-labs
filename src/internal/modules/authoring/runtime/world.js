// Browser 3D world runtime using Three.js. Pure per-frame rendering with no persistent frame state.
import { clamp, rnd } from './kit.js';

const THREE_PATH = '/node_modules/three/build/three.module.js';
const OUTLINE_INK = '#1c1b1a';
const SHADOW_SPAN = 24;
const SHADOW_MAP = 2048;
/** Fixed for the whole film: a WebGL texture keeps the size of its first upload, so resizing the canvas would freeze the person. */
const ACTOR_PX = 2048;

export const WORLD_LIGHTS = {
  day: {
    sun: { color: '#fff8e8', intensity: 1.85, dir: [12, 20, 10] },
    ambient: { sky: '#d9ecff', ground: '#9e8c72', intensity: 1.35 },
    fog: { color: '#c8e4fb', near: 28, far: 95 },
    sky: { top: '#4a90d9', mid: '#8dc2f0', bottom: '#d8eefc', sun: '#fff7c2', clouds: true },
    groundTint: 1
  },
  morning: {
    sun: { color: '#ffd394', intensity: 1.9, dir: [18, 7, 10] },
    ambient: { sky: '#c9d7f2', ground: '#8c6e68', intensity: 1.25 },
    fog: { color: '#f3d2b3', near: 22, far: 82 },
    sky: { top: '#5a78b5', mid: '#d8a59c', bottom: '#ffe2b8', sun: '#ffe49e', clouds: true },
    groundTint: 1
  },
  sunset: {
    sun: { color: '#ff7e47', intensity: 1.95, dir: [-18, 5, 11] },
    ambient: { sky: '#8e6ab8', ground: '#52344d', intensity: 1.15 },
    fog: { color: '#e88b6b', near: 20, far: 78 },
    sky: { top: '#2b2459', mid: '#a8476a', bottom: '#ff9654', sun: '#ffd06b', clouds: false },
    groundTint: 1
  },
  night: {
    sun: { color: '#9ec2ff', intensity: 1.15, dir: [-10, 16, -8] },
    ambient: { sky: '#4466aa', ground: '#253359', intensity: 1.15 },
    fog: { color: '#1a274a', near: 22, far: 80 },
    sky: { top: '#091128', mid: '#14244a', bottom: '#233b6e', moon: '#eef4ff', stars: true },
    groundTint: 1
  },
  indoor: {
    sun: { color: '#ffe5bd', intensity: 1.55, dir: [3, 18, 8] },
    ambient: { sky: '#f2e4d0', ground: '#8c7a6b', intensity: 1.45 },
    fog: { color: '#d8cbb8', near: 24, far: 75 },
    sky: { top: '#8c8075', mid: '#b5a899', bottom: '#d8cbb8', clouds: false },
    groundTint: 1
  },
  rain: {
    sun: { color: '#b4c8dc', intensity: 1.05, dir: [-4, 15, 6] },
    ambient: { sky: '#7f95ab', ground: '#404c59', intensity: 1.35 },
    fog: { color: '#788999', near: 14, far: 58 },
    sky: { top: '#3c4a59', mid: '#617182', bottom: '#8b9bab', clouds: true, storm: true },
    groundTint: 0.58
  }
};

function assertFinite(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`World ${label} must be a finite number, got ${value}.`);
}

function assertFinMap(map) {
  for (const [k, v] of Object.entries(map)) assertFinite(v, k);
}

function assertVec3(vec, label) {
  if (!Array.isArray(vec) || vec.length !== 3 || !vec.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error(`World ${label} must be [x, y, z] with finite numbers.`);
  }
}

export function validateCamera(camera) {
  if (!camera || typeof camera !== 'object') throw new Error('World camera must be an object with { from, at }.');
  assertVec3(camera.from, 'camera.from');
  assertVec3(camera.at, 'camera.at');
  const fov = camera.fov ?? 38;
  const roll = camera.roll ?? 0;
  assertFinMap({ fov, roll });
  if (fov <= 0 || fov >= 180) throw new Error(`World camera.fov must be between 0 and 180, got ${fov}.`);
  if (Math.hypot(camera.at[0] - camera.from[0], camera.at[1] - camera.from[1], camera.at[2] - camera.from[2]) < 1e-6) {
    throw new Error('World camera.from and camera.at must not be the same point.');
  }
  return { from: camera.from, at: camera.at, fov, roll };
}

export function projectPoint(point, camera, W, H) {
  assertVec3(point, 'project point');
  const cam = validateCamera(camera);
  let [fx, fy, fz] = [cam.at[0] - cam.from[0], cam.at[1] - cam.from[1], cam.at[2] - cam.from[2]];
  const fl = Math.hypot(fx, fy, fz);
  fx /= fl;
  fy /= fl;
  fz /= fl;
  let [rx, ry, rz] = [-fz, 0, fx];
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-6) {
    rx = 1;
    rz = 0;
  } else {
    rx /= rl;
    rz /= rl;
  }
  let [ux, uy, uz] = [ry * fz - rz * fy, rz * fx - rx * fz, rx * fy - ry * fx];
  if (cam.roll !== 0) {
    const [c, s] = [Math.cos(cam.roll), Math.sin(cam.roll)];
    [rx, ry, rz, ux, uy, uz] = [rx * c + ux * s, ry * c + uy * s, rz * c + uz * s, ux * c - rx * s, uy * c - ry * s, uz * c - rz * s];
  }
  const [vx, vy, vz] = [point[0] - cam.from[0], point[1] - cam.from[1], point[2] - cam.from[2]];
  const depth = vx * fx + vy * fy + vz * fz;
  if (depth <= 0.1) return { x: 0, y: 0, visible: false };
  const tanHalf = Math.tan((cam.fov * Math.PI) / 360);
  const x = (((vx * rx + vy * ry + vz * rz) / (depth * tanHalf * (W / H))) * 0.5 + 0.5) * W;
  const y = (0.5 - ((vx * ux + vy * uy + vz * uz) / (depth * tanHalf)) * 0.5) * H;
  return { x, y, visible: depth < 250 && x >= 0 && x <= W && y >= 0 && y <= H };
}

export function mapReachToBillboard(reachWorld, actorPos, actorScale, yaw, figHeight, cx, feetY, figPxHeight) {
  assertVec3(reachWorld, 'reach');
  const [dx, dy, dz] = [0, 1, 2].map((i) => (reachWorld[i] - actorPos[i]) / actorScale);
  const localX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return [cx + (localX / figHeight) * figPxHeight, feetY - (dy / figHeight) * figPxHeight];
}

export function mapJointFromBillboard(joint2d, actorPos, actorScale, yaw, figHeight, cx, feetY, figPxHeight) {
  const localX = ((joint2d.x - cx) / figPxHeight) * figHeight * actorScale;
  const localY = ((feetY - joint2d.y) / figPxHeight) * figHeight * actorScale;
  return [actorPos[0] + localX * Math.cos(yaw), actorPos[1] + localY, actorPos[2] - localX * Math.sin(yaw)];
}

function paintSkyCanvas(sky, sunDir) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.42, sky.mid);
  grad.addColorStop(0.54, sky.bottom);
  grad.addColorStop(1, sky.bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  if (sky.stars) {
    const next = rnd(42);
    for (let i = 0; i < 110; i++) {
      g.fillStyle = `rgba(255,255,255,${0.4 + next() * 0.55})`;
      g.beginPath();
      g.arc(next() * 1024, next() * 225, 0.8 + next() * 1.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (sky.sun || sky.moon) {
    const len = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
    const discX = ((Math.atan2(sunDir[0], sunDir[2]) / (Math.PI * 2) + 0.5) % 1) * 1024;
    const discY = (0.5 - Math.asin(clamp(sunDir[1] / len, -1, 1)) / Math.PI) * 512;
    g.fillStyle = sky.sun || sky.moon;
    g.beginPath();
    g.arc(discX, discY, sky.sun ? 26 : 18, 0, Math.PI * 2);
    g.fill();
  }
  if (sky.clouds) {
    const next = rnd(sky.storm ? 91 : 17);
    g.fillStyle = sky.storm ? 'rgba(54,66,80,0.65)' : 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 14; i++) {
      const [cx, cy, w, h] = [next() * 1024, 155 + next() * 75, 55 + next() * 80, 16 + next() * 14];
      g.beginPath();
      g.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
      g.ellipse(cx - w * 0.35, cy - h * 0.35, w * 0.5, h * 0.75, 0, 0, Math.PI * 2);
      g.ellipse(cx + w * 0.3, cy - h * 0.25, w * 0.45, h * 0.7, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  return canvas;
}

// Average normals at shared positions so back-side outline shells stay watertight at box corners.
function smoothOutlineGeometry(geom) {
  const clone = geom.clone();
  const [pos, norm, buckets] = [clone.attributes.position, clone.attributes.normal, new Map()];
  const keyAt = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyAt(i);
    const acc = buckets.get(k) ?? [0, 0, 0];
    acc[0] += norm.getX(i);
    acc[1] += norm.getY(i);
    acc[2] += norm.getZ(i);
    buckets.set(k, acc);
  }
  for (let i = 0; i < pos.count; i++) {
    const acc = buckets.get(keyAt(i));
    const l = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    norm.setXYZ(i, acc[0] / l, acc[1] / l, acc[2] / l);
  }
  norm.needsUpdate = true;
  return clone;
}

/** True when a painted sheet leaves part of itself see-through; a few soft edge pixels do not count. */
function seeThrough(g, w, h) {
  const { data } = g.getImageData(0, 0, w, h);
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) clear += 1;
  return clear > w * h * 0.001;
}

export async function createWorlds({ W, H, scale, art, drawFigure, buildProp, hero }) {
  const THREE = await import(THREE_PATH);
  const pxW = Math.max(1, Math.round(W * scale));
  const pxH = Math.max(1, Math.round(H * scale));
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(pxW, pxH, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const gradientMap = new THREE.DataTexture(new Uint8Array([95, 155, 215, 255]), 4, 1, THREE.RedFormat);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;

  const [geomCache, outlineGeomCache, matCache, outlineMatCache, scenes] = [new Map(), new Map(), new Map(), new Map(), new Map()];
  const cam = new THREE.PerspectiveCamera(38, W / H, 0.1, 250);
  const signGeom = (w, h, clear) =>
    clear
      ? cachedGeom(`sheet:${w}:${h}`, () => new THREE.PlaneGeometry(w, h).translate(0, 0, 0.02))
      : cachedGeom(`sign:${w}:${h}`, () => new THREE.BoxGeometry(w, h, 0.04));
  const cachedGeom = (k, fn) => (geomCache.has(k) ? geomCache.get(k) : geomCache.set(k, fn()).get(k));
  const cachedOutline = (k, g) =>
    outlineGeomCache.has(k) ? outlineGeomCache.get(k) : outlineGeomCache.set(k, smoothOutlineGeometry(g)).get(k);

  function outlineMat(thickness) {
    const key = thickness.toFixed(4);
    if (outlineMatCache.has(key)) return outlineMatCache.get(key);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uT: { value: thickness }, uC: { value: new THREE.Color(OUTLINE_INK) } }
      ]),
      vertexShader:
        'uniform float uT;\n#include <fog_pars_vertex>\nvoid main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.0);mvPosition.xyz+=normalize(normalMatrix*normal)*uT;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: 'uniform vec3 uC;\n#include <fog_pars_fragment>\nvoid main(){gl_FragColor=vec4(uC,1.0);\n#include <fog_fragment>\n}'
    });
    return outlineMatCache.set(key, mat).get(key);
  }

  function toonMat(color, glow = 0, map = null) {
    if (!map && glow === 0) {
      const key = String(color);
      return matCache.has(key) ? matCache.get(key) : matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap })).get(key);
    }
    return new THREE.MeshToonMaterial({
      color,
      gradientMap,
      map,
      // A glowing picture glows in its own colours; without the map it would wash out to white.
      emissive: glow > 0 ? new THREE.Color(color) : new THREE.Color(0x000000),
      emissiveMap: glow > 0 ? map : null,
      emissiveIntensity: glow
    });
  }

  function makeHandle(obj, resetList) {
    const init = {
      x: obj.position.x,
      y: obj.position.y,
      z: obj.position.z,
      rx: obj.rotation.x,
      ry: obj.rotation.y,
      rz: obj.rotation.z,
      scale: obj.scale.x,
      visible: obj.visible
    };
    resetList.push({ obj, init });
    const h = {};
    for (const [prop, target, axis] of [
      ['x', 'position', 'x'],
      ['y', 'position', 'y'],
      ['z', 'position', 'z'],
      ['rx', 'rotation', 'x'],
      ['ry', 'rotation', 'y'],
      ['rz', 'rotation', 'z']
    ]) {
      Object.defineProperty(h, prop, {
        enumerable: true,
        get: () => obj[target][axis],
        set: (v) => {
          assertFinite(v, prop);
          obj[target][axis] = v;
        }
      });
    }
    Object.defineProperty(h, 'scale', {
      enumerable: true,
      get: () => obj.scale.x,
      set: (v) => {
        assertFinite(v, 'scale');
        obj.scale.setScalar(v);
      }
    });
    Object.defineProperty(h, 'visible', {
      enumerable: true,
      get: () => obj.visible,
      set: (v) => {
        obj.visible = Boolean(v);
      }
    });
    return h;
  }

  function add(id, set) {
    if (typeof set !== 'function') throw new Error(`Scene "${id}" must export set(w) to build a 3D world.`);
    const scene = new THREE.Scene();
    const [resetList, actors, signs, notes] = [[], [], [], []];
    const groundRef = { mat: null, baseColor: '#7a8f5c' };
    let [lampCount, heroUsed, inSet, inPlace] = [0, false, true, false];
    const sunLight = new THREE.DirectionalLight('#fff8e8', 1.85);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    Object.assign(sunLight.shadow.camera, {
      left: -SHADOW_SPAN / 2,
      right: SHADOW_SPAN / 2,
      top: SHADOW_SPAN / 2,
      bottom: -SHADOW_SPAN / 2,
      near: 1,
      far: 90
    });
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    const hemiLight = new THREE.HemisphereLight('#d9ecff', '#9e8c72', 1.35);
    scene.add(sunLight, sunLight.target, hemiLight);

    let activeLight = null;
    function applyLight(preset, opts = {}) {
      const base = WORLD_LIGHTS[preset];
      if (!base) throw new Error(`Unknown world light preset "${preset}". Use one of: ${Object.keys(WORLD_LIGHTS).join(', ')}.`);
      const sun = { ...base.sun, ...(typeof opts.sun === 'string' ? { color: opts.sun } : opts.sun) };
      const ambient = { ...base.ambient, ...(typeof opts.ambient === 'string' ? { sky: opts.ambient } : opts.ambient) };
      const fog = { ...base.fog, ...(typeof opts.fog === 'string' ? { color: opts.fog } : opts.fog) };
      const sky = { ...base.sky, ...(typeof opts.sky === 'string' ? { top: opts.sky, mid: opts.sky, bottom: opts.sky } : opts.sky) };
      assertVec3(sun.dir, 'light.sun.dir');
      sunLight.color.set(sun.color);
      sunLight.intensity = sun.intensity;
      hemiLight.color.set(ambient.sky);
      hemiLight.groundColor.set(ambient.ground);
      hemiLight.intensity = ambient.intensity;
      scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
      const skyTex = new THREE.CanvasTexture(paintSkyCanvas(sky, sun.dir));
      skyTex.colorSpace = THREE.SRGBColorSpace;
      skyTex.mapping = THREE.EquirectangularReflectionMapping;
      scene.background = skyTex;
      activeLight = { sun, ambient, fog, sky, groundTint: base.groundTint };
      if (groundRef.mat) groundRef.mat.color.set(groundRef.baseColor).multiplyScalar(base.groundTint);
    }
    applyLight('day');

    const guardSet = (name) => {
      if (!inSet) throw new Error(`w.${name}() can only be called inside set(w).`);
    };

    function addMesh(parent, x, y, z, geomKey, geom, yOffset, color, options = {}, minDim = 1, sheet = null) {
      const { rx = 0, ry = 0, rz = 0, glow = 0, paint } = options;
      const clear = Boolean(sheet?.clear);
      const [outline, shadow] = [!clear && (options.outline ?? true), !clear && (options.shadow ?? true)];
      assertFinMap({ x, y, z, rx, ry, rz, glow });
      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.rotation.set(rx, ry, rz);
      let map = sheet?.tex ?? null;
      if (!map && typeof paint === 'function') {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const g = c.getContext('2d');
        // Whatever the paint leaves open shows the colour of the body, not black.
        g.fillStyle = color;
        g.fillRect(0, 0, 256, 256);
        paint(g, 256, 256);
        map = new THREE.CanvasTexture(c);
        map.colorSpace = THREE.SRGBColorSpace;
      }
      const material = toonMat(map ? '#ffffff' : color, glow, map);
      if (clear) Object.assign(material, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.y = yOffset;
      mesh.castShadow = mesh.receiveShadow = Boolean(shadow);
      group.add(mesh);
      if (outline) {
        const shell = new THREE.Mesh(cachedOutline(geomKey, geom), outlineMat(clamp(minDim * 0.09, 0.008, 0.03)));
        shell.position.y = yOffset;
        group.add(shell);
      }
      parent.add(group);
      return makeHandle(group, resetList);
    }

    /** The picture of a sign: painted once in set(w), and drawn over again by handle.paint() for a frame. */
    function makeSheet(px, ph, paint) {
      const canvas = document.createElement('canvas');
      canvas.width = px;
      canvas.height = ph;
      const g = canvas.getContext('2d');
      const sheet = { texts: [], liveTexts: [], live: false, fresh: false };
      let target = sheet.texts;
      const fillText = g.fillText.bind(g);
      g.fillText = (value, ...rest) => {
        fillText(value, ...rest);
        if (g.globalAlpha > 0.35) target.push(String(value));
      };
      if (typeof paint === 'function') paint(g, px, ph);
      else {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, px, ph);
      }
      sheet.clear = seeThrough(g, px, ph);
      sheet.tex = new THREE.CanvasTexture(canvas);
      sheet.tex.colorSpace = THREE.SRGBColorSpace;
      let base = null;
      sheet.restore = () => {
        g.reset();
        g.drawImage(base, 0, 0);
        target = sheet.liveTexts = [];
        sheet.live = false;
        sheet.tex.needsUpdate = true;
      };
      sheet.draw = (picture) => {
        if (!base) {
          base = document.createElement('canvas');
          base.width = px;
          base.height = ph;
          base.getContext('2d').drawImage(canvas, 0, 0);
        }
        sheet.restore();
        picture(g, px, ph);
        sheet.live = sheet.fresh = true;
      };
      return sheet;
    }

    function makeBillboard(parent, x, y, z, planeSize, yOffset, key) {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = ACTOR_PX;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(
        cachedGeom(key, () => new THREE.PlaneGeometry(planeSize, planeSize)),
        new THREE.MeshLambertMaterial({
          map: tex,
          alphaTest: 0.45,
          side: THREE.DoubleSide,
          emissive: 0xffffff,
          emissiveMap: tex,
          emissiveIntensity: 0.62
        })
      );
      plane.position.y = yOffset;
      plane.castShadow = true;
      plane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.45 });
      group.add(plane);
      parent.add(group);
      return { group, canvas, tex, handle: makeHandle(group, resetList) };
    }

    function makeBuilder(parent) {
      return {
        art,
        palette: art?.palette ?? {},
        rnd,
        light(preset, opts) {
          guardSet('light');
          applyLight(preset, opts);
        },
        ground({ color = '#7a8f5c', paint, repeat, size = 60 } = {}) {
          guardSet('ground');
          assertFinite(size, 'ground.size');
          let map = null;
          if (typeof paint === 'function') {
            const c = document.createElement('canvas');
            c.width = c.height = 512;
            paint(c.getContext('2d'), 512, 512);
            map = new THREE.CanvasTexture(c);
            map.colorSpace = THREE.SRGBColorSpace;
            map.wrapS = map.wrapT = THREE.RepeatWrapping;
            map.repeat.set(repeat ?? size / 4, repeat ?? size / 4);
          }
          groundRef.baseColor = paint ? '#ffffff' : color;
          const mat = new THREE.MeshToonMaterial({ color: groundRef.baseColor, gradientMap, map });
          mat.color.multiplyScalar(activeLight.groundTint);
          groundRef.mat = mat;
          const mesh = new THREE.Mesh(
            cachedGeom(`plane:${size}`, () => new THREE.PlaneGeometry(size, size)),
            mat
          );
          mesh.rotation.x = -Math.PI / 2;
          mesh.receiveShadow = true;
          scene.add(mesh);
          return makeHandle(mesh, resetList);
        },
        box(x, y, z, w, h, d, color, opts) {
          guardSet('box');
          assertFinMap({ width: w, height: h, depth: d });
          // y equal to half the height is the mark of a wall placed by its centre.
          if (parent === scene && h >= 1 && Math.max(w, d) >= 1 && y > 0.4 && Math.abs(y - h / 2) < 0.02 && !opts?.rx && !opts?.rz)
            notes.push(
              `w.box(${x}, ${y}, ${z}, ${w}, ${h}, ${d}, …) floats ${y} m above the ground: y is the BOTTOM of a box, not its centre. Use y = 0 for a wall or a body that stands on the floor`
            );
          const k = `box:${w}:${h}:${d}`;
          return addMesh(
            parent,
            x,
            y,
            z,
            k,
            cachedGeom(k, () => new THREE.BoxGeometry(w, h, d)),
            h / 2,
            color,
            opts,
            Math.min(w, h, d)
          );
        },
        cylinder(x, y, z, r, h, color, opts = {}) {
          guardSet('cylinder');
          assertFinMap({ radius: r, height: h });
          const [rt, s] = [opts.radiusTop ?? r, opts.round ?? 16];
          const k = `cyl:${rt}:${r}:${h}:${s}`;
          return addMesh(
            parent,
            x,
            y,
            z,
            k,
            cachedGeom(k, () => new THREE.CylinderGeometry(rt, r, h, s)),
            h / 2,
            color,
            opts,
            Math.min(r * 2, h)
          );
        },
        cone(x, y, z, r, h, color, opts = {}) {
          guardSet('cone');
          assertFinMap({ radius: r, height: h });
          const s = opts.round ?? 16;
          const k = `cone:${r}:${h}:${s}`;
          return addMesh(
            parent,
            x,
            y,
            z,
            k,
            cachedGeom(k, () => new THREE.ConeGeometry(r, h, s)),
            h / 2,
            color,
            opts,
            Math.min(r * 2, h)
          );
        },
        ball(x, y, z, r, color, opts = {}) {
          guardSet('ball');
          assertFinite(r, 'radius');
          const s = opts.round ?? 16;
          const k = `ball:${r}:${s}`;
          return addMesh(
            parent,
            x,
            y,
            z,
            k,
            cachedGeom(k, () => new THREE.SphereGeometry(r, s, Math.max(10, Math.round(s * 0.75)))),
            r,
            color,
            opts,
            r * 2
          );
        },
        sign(x, y, z, w, h, paint, opts = {}) {
          guardSet('sign');
          assertFinMap({ 'sign.width': w, 'sign.height': h });
          const { px = 512 } = opts;
          assertFinite(px, 'sign.px');
          const cw = Math.round(clamp(px, 128, 2048));
          const ch = Math.round(clamp((cw * h) / Math.max(0.01, w), 128, Math.max(1024, cw)));
          const sheet = makeSheet(cw, ch, paint);
          signs.push(sheet);
          const handle = addMesh(parent, x, y, z, `sign:${w}:${h}`, signGeom(w, h, sheet.clear), h / 2, '#ffffff', opts, 0.22, sheet);
          sheet.handle = handle;
          handle.paint = (picture) => {
            if (!inPlace) throw new Error('sign.paint() can only be called inside place().');
            if (typeof picture !== 'function') throw new Error('sign.paint(draw) needs a function (g, w, h) => { … }.');
            sheet.draw(picture);
          };
          return handle;
        },
        lamp(x, y, z, { color = '#ffd99e', power = 1, reach = 8 } = {}) {
          guardSet('lamp');
          assertFinMap({ 'lamp.x': x, 'lamp.y': y, 'lamp.z': z });
          if (++lampCount > 4) throw new Error('World allows at most 4 lamps per scene.');
          const light = new THREE.PointLight(color, power * 4, reach, 1.5);
          light.position.set(x, y, z);
          parent.add(light);
          return makeHandle(light, resetList);
        },
        group(x, y, z, ry, build) {
          guardSet('group');
          assertFinMap({ 'group.x': x, 'group.y': y, 'group.z': z, 'group.ry': ry });
          const group = new THREE.Group();
          group.position.set(x, y, z);
          group.rotation.y = ry;
          parent.add(group);
          build(makeBuilder(group));
          return makeHandle(group, resetList);
        },
        prop(name, x, y, z, options = {}) {
          guardSet('prop');
          assertFinMap({ 'prop.x': x, 'prop.y': y, 'prop.z': z });
          const group = new THREE.Group();
          group.position.set(x, y, z);
          if (options.ry !== undefined) {
            assertFinite(options.ry, 'prop.ry');
            group.rotation.y = options.ry;
          }
          if (options.scale !== undefined) {
            assertFinite(options.scale, 'prop.scale');
            group.scale.setScalar(options.scale);
          }
          parent.add(group);
          buildProp(makeBuilder(group), name, options);
          return makeHandle(group, resetList);
        },
        actor(actorId, { x = 0, z = 0, y = 0, height = 1.7, ...look } = {}) {
          guardSet('actor');
          assertFinMap({ 'actor.x': x, 'actor.y': y, 'actor.z': z, 'actor.height': height });
          const planeSize = height * 1.5;
          const { group, canvas, tex, handle } = makeBillboard(
            parent,
            x,
            y,
            z,
            planeSize,
            planeSize * 0.5 - height * 0.1,
            `actor:${planeSize}`
          );
          const worldPos = new THREE.Vector3();
          const state = {
            poseOpts: {},
            joints: null,
            yaw: 0,
            size: ACTOR_PX,
            figPx: ACTOR_PX / 1.5,
            cx: ACTOR_PX / 2,
            feetY: (ACTOR_PX * 1.4) / 1.5
          };
          const paint = () => {
            const g = canvas.getContext('2d');
            g.clearRect(0, 0, state.size, state.size);
            const opts = { ...look, ...state.poseOpts };
            if (Array.isArray(opts.reach)) {
              group.getWorldPosition(worldPos);
              opts.reach = mapReachToBillboard(
                opts.reach,
                [worldPos.x, worldPos.y, worldPos.z],
                handle.scale,
                state.yaw,
                height,
                state.cx,
                state.feetY,
                state.figPx
              );
            }
            state.joints = drawFigure(g, state.cx, state.feetY, state.figPx, opts);
            tex.needsUpdate = true;
          };
          handle.pose = (opts = {}) => {
            if (!inPlace) throw new Error(`actor("${actorId}").pose() can only be called inside place().`);
            state.poseOpts = opts;
            paint();
          };
          handle.joint = (name) => {
            if (!inPlace) throw new Error(`actor("${actorId}").joint() can only be called inside place().`);
            if (!state.joints) throw new Error(`actor("${actorId}").joint("${name}") called before pose().`);
            const j = state.joints[name];
            if (!j) throw new Error(`Unknown actor joint "${name}".`);
            group.getWorldPosition(worldPos);
            return mapJointFromBillboard(
              j,
              [worldPos.x, worldPos.y, worldPos.z],
              handle.scale,
              state.yaw,
              height,
              state.cx,
              state.feetY,
              state.figPx
            );
          };
          actors.push({ group, height, state, paint, isHero: false });
          return handle;
        },
        hero({ x = 0, z = 0, y = 0, height = 1.7 } = {}) {
          guardSet('hero');
          if (!hero) throw new Error('w.hero() called, but this video has no main character.');
          assertFinMap({ 'hero.x': x, 'hero.y': y, 'hero.z': z, 'hero.height': height });
          heroUsed = true;
          const { group, canvas, tex, handle } = makeBillboard(parent, x, y, z, height, height / 2, `hero:${height}`);
          const state = { poseOpts: { expression: 'neutral', pose: 'standing', t: 0 }, size: ACTOR_PX };
          const paint = () => {
            const g = canvas.getContext('2d');
            g.clearRect(0, 0, state.size, state.size);
            hero.draw(g, state.size, state.poseOpts);
            tex.needsUpdate = true;
          };
          handle.pose = ({ expression = 'neutral', pose = 'standing', t = 0 } = {}) => {
            if (!inPlace) throw new Error('hero.pose() can only be called inside place().');
            assertFinite(t, 'hero.t');
            state.poseOpts = { expression, pose, t };
            paint();
          };
          actors.push({ group, height, state, paint, isHero: true });
          return handle;
        }
      };
    }

    const handles = set(makeBuilder(scene));
    inSet = false;
    renderer.compile(scene, cam);
    scenes.set(id, {
      scene,
      handles,
      resetList,
      actors,
      signs,
      notes,
      heroUsed,
      sunLight,
      getLight: () => activeLight,
      setInPlace: (v) => (inPlace = v)
    });
  }

  const UP_Y = new THREE.Vector3(0, 1, 0);
  const [tmpPos, tmpDir, tmpRight, tmpUp] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  function render(id, g, camera, place) {
    const entry = scenes.get(id);
    if (!entry) throw new Error(`Scene "${id}" has no 3D set. Export set(w) to use s.world().`);
    const camSpec = validateCamera(camera);
    for (const { obj, init } of entry.resetList) {
      obj.position.set(init.x, init.y, init.z);
      obj.rotation.set(init.rx, init.ry, init.rz);
      obj.scale.setScalar(init.scale);
      obj.visible = init.visible;
    }
    cam.fov = camSpec.fov;
    cam.position.set(...camSpec.from);
    cam.up.set(0, 1, 0);
    cam.lookAt(...camSpec.at);
    if (camSpec.roll !== 0) cam.rotateZ(camSpec.roll);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const syncActor = (actor, resetPose) => {
      actor.group.updateMatrixWorld(true);
      actor.group.getWorldPosition(tmpPos);
      const yaw = Math.atan2(camSpec.from[0] - tmpPos.x, camSpec.from[2] - tmpPos.z);
      actor.group.rotation.y = actor.state.yaw = yaw;
      if (resetPose) {
        actor.state.poseOpts = actor.isHero ? { expression: 'neutral', pose: 'standing', t: 0 } : {};
        actor.state.joints = null;
      } else actor.paint();
    };
    for (const actor of entry.actors) syncActor(actor, true);
    for (const sheet of entry.signs) sheet.fresh = false;
    entry.setInPlace(true);
    try {
      if (typeof place === 'function') place(entry.handles);
    } finally {
      entry.setInPlace(false);
    }
    // A frame that does not paint a sign shows its set(w) picture, whichever frame came before.
    for (const sheet of entry.signs) if (sheet.live && !sheet.fresh) sheet.restore();
    for (const actor of entry.actors) syncActor(actor, false);
    // Snap directional shadow target to texel steps around camera.at to stop shadow swimming.
    const { sun } = entry.getLight();
    tmpDir.set(...sun.dir).normalize();
    tmpRight.crossVectors(UP_Y, tmpDir);
    if (tmpRight.lengthSq() < 1e-6) tmpRight.set(1, 0, 0);
    tmpRight.normalize();
    tmpUp.crossVectors(tmpDir, tmpRight).normalize();
    const step = SHADOW_SPAN / SHADOW_MAP;
    tmpPos.set(...camSpec.at);
    entry.sunLight.target.position
      .copy(tmpRight)
      .multiplyScalar(Math.round(tmpPos.dot(tmpRight) / step) * step)
      .addScaledVector(tmpUp, Math.round(tmpPos.dot(tmpUp) / step) * step)
      .addScaledVector(tmpDir, tmpPos.dot(tmpDir));
    entry.sunLight.position.copy(entry.sunLight.target.position).addScaledVector(tmpDir, 35);
    entry.sunLight.target.updateMatrixWorld();
    entry.sunLight.updateMatrixWorld();
    renderer.render(entry.scene, cam);
    g.drawImage(renderer.domElement, 0, 0, W, H);
    return { project: (point) => projectPoint(point, camSpec, W, H) };
  }
  return {
    add,
    render,
    usesHero: (id) => Boolean(scenes.get(id)?.heroUsed),
    /** Texts on the visible signs of the frame drawn last. */
    texts: (id) =>
      (scenes.get(id)?.signs ?? []).filter((sheet) => sheet.handle.visible).flatMap((sheet) => [...sheet.texts, ...sheet.liveTexts]),
    /** Mistakes seen while the set was built. */
    notes: (id) => scenes.get(id)?.notes ?? []
  };
}
