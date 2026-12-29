// A jointed cartoon person for scenes. Every joint is computed from time alone, so a frame can be drawn in any order.
import { drawLook, FIGURE_BUILDS, FIGURE_HAIR_STYLES, FIGURE_OUTFITS } from './figure-look.js';
import { clamp, lerp } from './kit.js';

/**
 * @typedef {{ action?: string, mood?: string, at: number, over?: number }} FigureFrom
 * @typedef {{ speed?: number, phase?: number, reach?: number[] | null, from?: FigureFrom | null }} PoseOptions
 * @typedef {{ action?: string, mood?: string, t?: number, facing?: number, speed?: number, phase?: number, ink?: string, skin?: string,
 *   shirt?: string | null, pants?: string | null, hair?: string | null, shoes?: string | null, line?: number, blink?: boolean,
 *   talking?: boolean, look?: number[], reach?: number[] | null, build?: string, hairStyle?: string, outfit?: string,
 *   glasses?: boolean, beard?: boolean, light?: number, from?: FigureFrom | null }} FigureOptions
 */

const TAU = Math.PI * 2;
const HEAD = 0.108;
const NECK = 0.165;
const TORSO = 0.277;
const ARM = 0.17;
const LEG = 0.2275;

const BREATH = [0.012, 0.03, 0.03, 0.04, 0.03, 0.04];
const CHEER = [0.05, 0.05, 0.12, 0.2, 0.12, 0.2];
const REST = { hip: [0, -0.447], left: [-0.32, 0.2], right: [0.2, 0.12], feet: [-0.05, 0.055], hz: 0.27, live: BREATH };

const ACTIONS = {
  stand: {},
  walk: { rate: 0.95, stance: 0.54, stride: 0.165, lift: 0.085, hip: 0.425, bob: 0.022, bobAt: 0.05, lean: 0.08, swing: 0.55, elbow: 0.35 },
  run: { rate: 1.5, stance: 0.34, stride: 0.205, lift: 0.21, hip: 0.38, bob: 0.024, bobAt: 0.14, lean: 0.25, swing: 0.92, elbow: 1.48 },
  sit: { hip: [0, -0.27], bob: 0, lean: 0.04, left: [0.17, 0.425, -1], right: [0.14, 0.432, -1], feet: [0.16, 0.22] },
  point: { hip: [0.015, -0.438], lean: 0.05, left: [-0.7, 1.5], right: [1.5, 0.1], feet: [-0.06, 0.09], hz: 0.5 },
  wave: { lean: -0.02, nod: 0.05, right: [2.1, 0.7], hz: 1.8, live: [0.01, 0.03, 0.02, 0.03, 0.06, 0.38] },
  think: { lean: 0.03, nod: 0.08, left: [0.12, 0.265, -1], right: [0.05, 0.115, -1] },
  phone: { lean: 0.02, nod: 0.04, left: [0.3, 1.3], right: [-0.04, 0.045, 1], hz: 0.45, live: [0.015, 0.05, 0.12, 0.25, 0.02, 0.02] },
  carry: { hip: [-0.01, -0.434], lean: -0.08, nod: 0.08, left: [0.5, 1.1], right: [0.35, 1.25], feet: [-0.075, 0.075], hz: 0.4 },
  celebrate: { hip: [0, -0.43], bob: 0.013, left: [-2.12, -0.5], right: [2.12, 0.5], feet: [-0.075, 0.08], hz: 1.6, live: CHEER },
  slump: { hip: [-0.03, -0.43], bob: 0.004, lean: 0.28, nod: 0.42, left: [-0.06, 0.14], right: [0.04, 0.12], hz: 0.2 },
  recoil: { hip: [-0.04, -0.42], lean: -0.28, left: [0.9, 1.35], right: [1.15, 1], feet: [-0.16, 0.05], hz: 2.5 },
  type: {
    hip: [0, -0.27],
    bob: 0,
    lean: 0.1,
    nod: 0.12,
    left: [0.65, 1.35],
    right: [0.7, 1.3],
    feet: [0.16, 0.22],
    hz: 3.4,
    live: [0.008, 0.015, 0.05, 0.09, 0.05, 0.09]
  },
  sweep: {
    hip: [0, -0.432],
    lean: 0.18,
    nod: 0.15,
    left: [0.35, 0.9],
    right: [0.95, 0.45],
    feet: [-0.08, 0.09],
    hz: 1.1,
    live: [0.04, 0.04, 0.28, 0.18, 0.28, 0.18]
  },
  shrug: {
    hip: [0, -0.44],
    lean: -0.03,
    nod: -0.06,
    left: [-0.72, 1.75],
    right: [0.72, -1.75],
    feet: [-0.06, 0.065],
    hz: 0.5,
    live: [0.02, 0.04, 0.08, 0.12, 0.08, 0.12]
  },
  'cheer-jump': {
    hip: [0, -0.425],
    bob: 0.015,
    jump: 0.12,
    left: [-2.35, -0.35],
    right: [2.35, 0.35],
    feet: [-0.07, 0.075],
    hz: 1.35,
    live: CHEER
  },
  cry: {
    hip: [0, -0.43],
    bob: 0.005,
    lean: 0.26,
    nod: 0.34,
    left: [0.08, 0.07, -1],
    right: [0.09, 0.08, -1],
    feet: [-0.045, 0.05],
    hz: 3.2,
    live: [0.02, 0.035, 0.06, 0.08, 0.06, 0.08]
  },
  sneak: { rate: 0.65, stance: 0.56, stride: 0.135, lift: 0.1, hip: 0.355, bob: 0.012, bobAt: 0.05, lean: 0.34, swing: 0.28, elbow: 1.15 },
  give: {
    hip: [0.01, -0.44],
    lean: 0.1,
    nod: 0.05,
    left: [0.85, 0.4],
    right: [1.25, 0.22],
    feet: [-0.06, 0.08],
    hz: 0.45,
    live: [0.015, 0.025, 0.05, 0.06, 0.06, 0.06]
  }
};

const FACE = { eye: 1, pupil: 1, lid: 1, tilt: 0, brow: -0.44, slant: 0, raise: 0, width: 0.25, curve: 0.09, open: 0, skew: 0 };
const MOODS = {
  neutral: FACE,
  happy: { ...FACE, brow: -0.5, slant: -0.03, width: 0.33, curve: 0.24, open: 0.16 },
  sad: { ...FACE, lid: 0.7, tilt: -0.22, slant: -0.13, width: 0.21, curve: -0.17 },
  angry: { ...FACE, lid: 0.55, tilt: 0.28, brow: -0.34, slant: 0.13, width: 0.24, curve: -0.13 },
  shocked: { ...FACE, eye: 1.18, pupil: 0.65, brow: -0.62, width: 0.15, curve: 0, open: 0.36 },
  smug: { ...FACE, lid: 0.35, brow: -0.34, slant: 0.03, raise: 0.17, width: 0.27, curve: 0.13, skew: 0.12 },
  sleepy: { ...FACE, lid: 0.05, brow: -0.36, slant: -0.05, width: 0.11, curve: 0, open: 0.08 }
};

export const FIGURE_ACTIONS = Object.keys(ACTIONS);
export const FIGURE_MOODS = Object.keys(MOODS);
export { FIGURE_BUILDS, FIGURE_HAIR_STYLES, FIGURE_OUTFITS };

const wave = (t, hz, offset = 0) => Math.sin((t * hz + offset) * TAU);
const along = (from, length, angle) => ({ x: from.x + length * Math.sin(angle), y: from.y + length * Math.cos(angle) });
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, f) => a + wrapAngle(b - a) * f;
const smoothstep = (u) => u * u * u * (10 - 15 * u + 6 * u * u);
const blendEase = (u) => {
  const x = clamp(u);
  return lerp(x, x * x * (3 - 2 * x), 0.4);
};

function requireName(kind, value, names) {
  if (!names.includes(value)) throw new Error(`Unknown figure ${kind} "${value}". Use one of: ${names.join(', ')}.`);
}

function requireNumbers(values) {
  for (const [name, value] of Object.entries(values))
    if (!Number.isFinite(value)) throw new Error(`Figure ${name} must be a finite number, got ${value}.`);
}

/** Two bones of equal length from a joint towards a target. side 1 bends like a knee, -1 like an elbow. */
function solve(from, [x, y], length, side) {
  const distance = Math.hypot(x - from.x, y - from.y);
  const ux = distance ? (x - from.x) / distance : 1;
  const uy = distance ? (y - from.y) / distance : 0;
  const half = Math.min(distance / 2, length);
  const bulge = Math.sqrt(length * length - half * half) * side;
  const middle = { x: from.x + ux * half + uy * bulge, y: from.y + uy * half - ux * bulge };
  return [middle, { x: from.x + ux * half * 2, y: from.y + uy * half * 2 }];
}

function gait({ rate, stance, stride, lift, hip, bob, bobAt, lean, swing, elbow }, t) {
  const p = t * rate;
  const foot = (cycle) => {
    const u = cycle - Math.floor(cycle);
    if (u < stance) return [lerp(stride, -stride, u / stance), 0];
    const w = (u - stance) / (1 - stance);
    const carry = (-2 * (1 - stance)) / stance;
    const x = 6 * w ** 2 - 4 * w ** 3 - 1 + carry * (2 * w ** 3 - 3 * w ** 2 + w);
    return [stride * x, -lift * Math.sin(Math.PI * w ** 0.8) ** 1.3];
  };
  const beat = wave(stance / 2 + 0.04 - p, 1);
  const arm = (way) => [swing * way, elbow * (1 + 0.4 * way)];
  const y = bob * Math.cos((p - bobAt) * 2 * TAU) - hip;
  const nod = 0.02 * wave(p, 2, 0.3) - lean / 2;
  return { hip: [0, y], lean: lean + 0.015 * wave(p, 2, 0.1), nod, left: arm(beat), right: arm(-beat), feet: [foot(p + 0.5), foot(p)] };
}

function hold(action, t) {
  const { hip, bob = 0.003, jump = 0, lean = 0, nod = 0, left, right, feet, hz, live } = { ...REST, ...action };
  const sway = (part) => live[part] * wave(t, hz, -0.13 * part);
  const arm = ([a, b, bend], part, scale = bend ? 0.15 : 1) => [a + scale * sway(part), b + scale * sway(part + 1), bend];
  const air = jump ? Math.max(0, wave(t, hz, 0)) ** 1.4 * jump : 0;
  const at = [hip[0] + 0.004 * wave(t, 0.11), hip[1] - bob * wave(t, hz, 0.1) - air];
  return { hip: at, lean: lean + sway(0), nod: nod + sway(1), left: arm(left, 2), right: arm(right, 4), feet: feet.map((x) => [x, -air]) };
}

function toArmAngles(spec, neck, head) {
  const [a, b, bend] = spec;
  if (!bend) return [a, b];
  const [elbow, hand] = solve(neck, [head.x + a, head.y + b], ARM, bend);
  const upper = Math.atan2(elbow.x - neck.x, elbow.y - neck.y);
  const fore = Math.atan2(hand.x - elbow.x, hand.y - elbow.y);
  return [upper, wrapAngle(fore - upper)];
}

function rawPose(action, time) {
  const p = (ACTIONS[action].rate ? gait : hold)(ACTIONS[action], time);
  const hip = { x: p.hip[0], y: p.hip[1] };
  const neck = along(hip, TORSO, Math.PI - p.lean);
  const head = along(neck, NECK, Math.PI - p.lean - p.nod);
  return { ...p, left: toArmAngles(p.left, neck, head), right: toArmAngles(p.right, neck, head) };
}

function blendRaw(a, b, u) {
  const fBody = blendEase(u / 0.9);
  const fHead = blendEase((u - 0.05) / 0.95);
  const fArms = blendEase(u);
  const uFeet = smoothstep(clamp(u / 0.82));
  const feet = [0, 1].map((i) => {
    const [fx, fy] = a.feet[i];
    const [tx, ty] = b.feet[i];
    const planted = Math.abs(fy) < 1e-6 && Math.abs(ty) < 1e-6;
    if (planted && Math.abs(tx - fx) < 0.005) return [fx, 0];
    const step = planted ? -0.024 * Math.sin(Math.PI * clamp(u / 0.82)) : 0;
    return [lerp(fx, tx, uFeet), Math.min(0, lerp(fy, ty, uFeet) + step)];
  });
  let hipY = lerp(a.hip[1], b.hip[1], fBody);
  if (feet.some(([, fy]) => fy === 0)) hipY = Math.max(hipY, -0.448);
  return {
    hip: [lerp(a.hip[0], b.hip[0], fBody), hipY],
    lean: lerpAngle(a.lean, b.lean, fBody),
    nod: lerpAngle(a.nod, b.nod, fHead),
    left: [lerpAngle(a.left[0], b.left[0], fArms), lerpAngle(a.left[1], b.left[1], fArms)],
    right: [lerpAngle(a.right[0], b.right[0], fArms), lerpAngle(a.right[1], b.right[1], fArms)],
    feet
  };
}

function resolveRaw(action, t, speed, phase, from) {
  const time = t * speed + phase;
  if (!from) return rawPose(action, time);
  const fromAction = from.action ?? action;
  const over = from.over ?? 0.45;
  const u = clamp((t - from.at) / over);
  if (u <= 0) return rawPose(fromAction, time);
  if (u >= 1) return rawPose(action, time);
  return blendRaw(rawPose(fromAction, time), rawPose(action, time), u);
}

function validateFrom(from, fallbackAction, fallbackMood) {
  if (!from) return;
  if (from.action !== undefined) requireName('action', from.action, FIGURE_ACTIONS);
  if (from.mood !== undefined) requireName('mood', from.mood, FIGURE_MOODS);
  const over = from.over ?? 0.45;
  requireNumbers({ at: from.at, over });
  if (over <= 0) throw new Error(`Figure transition over must be greater than 0, got ${over}.`);
  void fallbackAction;
  void fallbackMood;
}

/**
 * Joints at t seconds of a figure of height 1 facing right on (0, 0), with y negative upwards. The right arm and leg are the near ones.
 * @param {PoseOptions} [options]
 */
export function poseFigure(action, t, options = {}) {
  const { speed = 1, phase = 0, reach = null, from = null } = options;
  requireName('action', action, FIGURE_ACTIONS);
  requireNumbers({ t, speed, phase });
  validateFrom(from, action);
  if (reach && !(Array.isArray(reach) && reach.length === 2 && reach.every(Number.isFinite)))
    throw new Error('Figure reach must be [x, y] with finite numbers.');
  const pose = resolveRaw(action, t, speed, phase, from);
  const hip = { x: pose.hip[0], y: pose.hip[1] };
  const neck = along(hip, TORSO, Math.PI - pose.lean);
  const head = { ...along(neck, NECK, Math.PI - pose.lean - pose.nod), r: HEAD };
  const arm = ([a, b]) => {
    const elbow = along(neck, ARM, a);
    return [elbow, along(elbow, ARM, a + b)];
  };
  const [elbowLeft, handLeft] = arm(pose.left);
  const [elbowRight, handRight] = reach ? solve(neck, reach, ARM, -1) : arm(pose.right);
  const [kneeLeft, footLeft] = solve(hip, pose.feet[0], LEG, 1);
  const [kneeRight, footRight] = solve(hip, pose.feet[1], LEG, 1);
  return { head, neck, hip, elbowLeft, elbowRight, handLeft, handRight, kneeLeft, kneeRight, footLeft, footRight };
}

function footPitch(action, t, speed, phase, offset) {
  const cfg = ACTIONS[action];
  if (!cfg.rate) return 0;
  const cycle = (t * speed + phase) * cfg.rate + offset;
  const u = cycle - Math.floor(cycle);
  if (u < 0.1) return -0.26 * (1 - u / 0.1);
  if (u > cfg.stance - 0.14 && u < cfg.stance + 0.06) return 0.34 * Math.sin(((u - (cfg.stance - 0.14)) / 0.2) * Math.PI);
  return 0;
}

function computeSquash(action, t, speed, phase, from, mood) {
  let sy = 1;
  let takeBlink = 0;
  let activeMood = mood;
  let runWeight = 1;
  if (from) {
    const fromMood = from.mood ?? mood;
    const over = from.over ?? 0.45;
    const u = clamp((t - from.at) / over);
    runWeight = u;
    if (fromMood !== mood && u > 0 && u < 1) {
      sy *= 1 - 0.11 * Math.sin(Math.PI * u) * Math.cos(Math.PI * u);
      takeBlink = clamp(1 - Math.abs(u - 0.45) / 0.16);
      activeMood = u < 0.45 ? fromMood : mood;
    } else if (fromMood !== mood && u <= 0) {
      activeMood = fromMood;
    }
  }
  if (action === 'run') {
    const q = ((t * speed + phase) * ACTIONS.run.rate * 2) % 1;
    const phasePos = q < 0 ? q + 1 : q;
    if (phasePos < 0.28) sy *= 1 - 0.075 * runWeight * Math.sin((phasePos / 0.28) * Math.PI);
  }
  return { squash: { x: 1 / sy, y: sy }, takeBlink, face: MOODS[activeMood] };
}

/**
 * Draw a person with the feet on (x, y). Returns the joints in the caller's coordinates; facing left swaps Left and Right,
 * so the leading hand is handRight when facing right and handLeft when facing left.
 * @param {FigureOptions} [options]
 * @returns {ReturnType<typeof poseFigure>}
 */
export function drawFigure(g, x, y, height, options = {}) {
  const { action = 'stand', mood = 'neutral', t = 0, facing = 1, speed = 1, phase = 0, reach = null, from = null } = options;
  const { ink = '#1c1b1a', skin = '#ffffff', shirt = null, pants = null, hair = null, shoes = null } = options;
  const { build = 'slim', hairStyle = 'short', outfit = 'tee', glasses = false, beard = false, light = -1 } = options;
  const dressed = Boolean(shirt || pants);
  const { line = height * (dressed ? 0.012 : 0.022), blink = true, talking = false, look = [0, 0] } = options;
  requireNumbers({ x, y, height, line, light });
  if (height <= 0 || line <= 0) throw new Error(`Figure height and line must be greater than 0, got ${height} and ${line}.`);
  requireName('mood', mood, FIGURE_MOODS);
  requireName('build', build, FIGURE_BUILDS);
  requireName('hairStyle', hairStyle, FIGURE_HAIR_STYLES);
  requireName('outfit', outfit, FIGURE_OUTFITS);
  const side = facing < 0 ? -1 : 1;
  const target = Array.isArray(reach) ? reach.map((value, i) => (i ? value - y : (value - x) * side) / height) : reach;
  const pose = poseFigure(action, t, { speed, phase, reach: target, from });
  const prev = poseFigure(action, t - 0.045, { speed, phase, reach: target, from });
  const lag = { x: clamp((prev.head.x - pose.head.x) * 0.65, -0.05, 0.05), y: clamp((prev.head.y - pose.head.y) * 0.45, -0.04, 0.04) };
  const { squash, takeBlink, face } = computeSquash(action, t, speed, phase, from, mood);

  g.save();
  g.translate(x, y);
  g.scale(height * side, height);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.setLineDash([]);
  const pen = {
    g,
    ink,
    skin,
    line: line / height,
    bare: (line / height) * (dressed ? 2 : 1),
    detailed: dressed || Boolean(hair) || hairStyle === 'hijab' || hairStyle === 'cap' || glasses || beard,
    shadeSide: -(light < 0 ? -1 : 1) * side
  };
  drawLook(
    pen,
    pose,
    face,
    {
      action,
      shirt,
      pants,
      shoes,
      hair,
      build,
      hairStyle,
      outfit,
      glasses,
      beard,
      blink,
      takeBlink,
      talking,
      look: [look[0] * side, look[1]],
      time: t + phase,
      squash,
      lag,
      pitchLeft: from
        ? lerp(
            footPitch(from.action ?? action, t, speed, phase, 0.5),
            footPitch(action, t, speed, phase, 0.5),
            clamp((t - from.at) / (from.over ?? 0.45))
          )
        : footPitch(action, t, speed, phase, 0.5),
      pitchRight: from
        ? lerp(
            footPitch(from.action ?? action, t, speed, phase, 0),
            footPitch(action, t, speed, phase, 0),
            clamp((t - from.at) / (from.over ?? 0.45))
          )
        : footPitch(action, t, speed, phase, 0)
    },
    { head: HEAD, torso: TORSO, leg: LEG }
  );
  g.restore();

  const joints = {};
  for (const [name, joint] of Object.entries(pose)) {
    const label = side > 0 ? name : name.replace(/Left|Right/, (word) => (word === 'Left' ? 'Right' : 'Left'));
    joints[label] = { x: x + joint.x * height * side, y: y + joint.y * height };
  }
  joints.head.r = HEAD * height;
  return joints;
}
