// A jointed cartoon person for scenes. Every joint is computed from time alone, so a frame can be drawn in any order.
import { clamp, lerp } from './kit.js';

/**
 * @typedef {{ action?: string, mood?: string, t?: number, facing?: number, speed?: number, phase?: number, ink?: string, skin?: string,
 *   shirt?: string | null, pants?: string | null, hair?: string | null, line?: number, blink?: boolean, talking?: boolean,
 *   look?: number[], reach?: number[] | null }} FigureOptions
 */

const TAU = Math.PI * 2;

// Proportions of a figure of height 1. Arms and legs have two equal bones, so every point within reach can be solved.
const HEAD = 0.108;
const NECK = 0.165;
const TORSO = 0.277;
const ARM = 0.17;
const LEG = 0.2275;

// Arms are [upper angle, elbow flex] with 0 hanging down, or [x, y, bend] for a hand held at an offset from the head.
// live is how far lean, nod, left arm and right arm move. Hips stay low enough for both legs to reach their feet.
const BREATH = [0.012, 0.03, 0.03, 0.04, 0.03, 0.04];
const CHEER = [0.05, 0.05, 0.12, 0.2, 0.12, 0.2];
const REST = { hip: [0, -0.447], left: [-0.32, 0.2], right: [0.2, 0.12], feet: [-0.05, 0.055], hz: 0.27, live: BREATH };
const ACTIONS = {
  stand: {},
  walk: { rate: 0.95, stance: 0.5, stride: 0.16, lift: 0.085, hip: 0.432, bob: 0.015, bobAt: 0.03, lean: 0.05, swing: 0.5, elbow: 0.32 },
  run: { rate: 1.45, stance: 0.35, stride: 0.15, lift: 0.2, hip: 0.41, bob: 0.018, bobAt: 0.175, lean: 0.2, swing: 0.85, elbow: 1.45 },
  sit: { hip: [0, -0.27], bob: 0, lean: 0.04, left: [0.17, 0.425, -1], right: [0.14, 0.432, -1], feet: [0.16, 0.22] },
  point: { hip: [0.015, -0.438], lean: 0.05, left: [-0.7, 1.5], right: [1.5, 0.1], feet: [-0.06, 0.09], hz: 0.5 },
  wave: { lean: -0.02, nod: 0.05, right: [2.1, 0.7], hz: 1.8, live: [0.01, 0.03, 0.02, 0.03, 0.06, 0.38] },
  think: { lean: 0.03, nod: 0.08, left: [0.12, 0.265, -1], right: [0.05, 0.115, -1] },
  phone: { lean: 0.02, nod: 0.04, left: [0.3, 1.3], right: [-0.04, 0.045, 1], hz: 0.45, live: [0.015, 0.05, 0.12, 0.25, 0.02, 0.02] },
  carry: { hip: [-0.01, -0.434], lean: -0.08, nod: 0.08, left: [0.5, 1.1], right: [0.35, 1.25], feet: [-0.075, 0.075], hz: 0.4 },
  celebrate: { hip: [0, -0.43], bob: 0.013, left: [-2.12, -0.5], right: [2.12, 0.5], feet: [-0.075, 0.08], hz: 1.6, live: CHEER },
  slump: { hip: [-0.03, -0.43], bob: 0.004, lean: 0.28, nod: 0.42, left: [-0.06, 0.14], right: [0.04, 0.12], hz: 0.2 },
  recoil: { hip: [-0.04, -0.42], lean: -0.28, left: [0.9, 1.35], right: [1.15, 1], feet: [-0.16, 0.05], hz: 2.5 }
};

// Units of the head radius. lid: 1 is wide open; tilt and slant: positive lowers the inner side; curve: positive smiles.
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
const HAIR = [
  [0.78, -0.58],
  [0.62, -1.26, -0.62, -1.34, -1, -0.42],
  [-1.14, -0.05, -1.06, 0.32, -0.8, 0.5],
  [-0.64, 0.14, -0.56, -0.16],
  [-0.2, -0.32, -0.02, -0.66],
  [0.4, -0.5, 0.78, -0.58]
];

export const FIGURE_ACTIONS = Object.keys(ACTIONS);
export const FIGURE_MOODS = Object.keys(MOODS);

const wave = (t, hz, offset = 0) => Math.sin((t * hz + offset) * TAU);
/** The point `length` away from another; angle 0 hangs straight down and grows towards the front. */
const along = (from, length, angle) => ({ x: from.x + length * Math.sin(angle), y: from.y + length * Math.cos(angle) });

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

/** An in-place cycle: a planted foot slides back at ground speed, then swings forward without a jump in speed. */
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
  // The arms follow the opposite legs a moment later.
  const beat = wave(stance / 2 + 0.04 - p, 1);
  const arm = (way) => [swing * way, elbow * (1 + 0.4 * way)];
  const y = bob * Math.cos((p - bobAt) * 2 * TAU) - hip;
  const nod = 0.02 * wave(p, 2, 0.3) - lean / 2;
  return { hip: [0, y], lean: lean + 0.015 * wave(p, 2, 0.1), nod, left: arm(beat), right: arm(-beat), feet: [foot(p + 0.5), foot(p)] };
}

/** A held pose kept alive: each part follows the one before it a little later. */
function hold(action, t) {
  const { hip, bob = 0.003, lean = 0, nod = 0, left, right, feet, hz, live } = { ...REST, ...action };
  const sway = (part) => live[part] * wave(t, hz, -0.13 * part);
  const arm = ([a, b, bend], part, scale = bend ? 0.15 : 1) => [a + scale * sway(part), b + scale * sway(part + 1), bend];
  const at = [hip[0] + 0.004 * wave(t, 0.11), hip[1] - bob * wave(t, hz, 0.1)];
  return { hip: at, lean: lean + sway(0), nod: nod + sway(1), left: arm(left, 2), right: arm(right, 4), feet: feet.map((x) => [x, 0]) };
}

/**
 * Joints at t seconds of a figure of height 1 facing right on (0, 0), with y negative upwards. The right arm and leg are the near ones.
 * @param {{ speed?: number, phase?: number, reach?: number[] | null }} [options] reach is a point in the same units for the right hand
 */
export function poseFigure(action, t, { speed = 1, phase = 0, reach = null } = {}) {
  requireName('action', action, FIGURE_ACTIONS);
  requireNumbers({ t, speed, phase });
  if (reach && !(Array.isArray(reach) && reach.length === 2 && reach.every(Number.isFinite)))
    throw new Error('Figure reach must be [x, y] with finite numbers.');
  const pose = (ACTIONS[action].rate ? gait : hold)(ACTIONS[action], t * speed + phase);
  const hip = { x: pose.hip[0], y: pose.hip[1] };
  const neck = along(hip, TORSO, Math.PI - pose.lean);
  const head = { ...along(neck, NECK, Math.PI - pose.lean - pose.nod), r: HEAD };
  const arm = ([a, b, bend]) => {
    if (bend) return solve(neck, [head.x + a, head.y + b], ARM, bend);
    const elbow = along(neck, ARM, a);
    return [elbow, along(elbow, ARM, a + b)];
  };
  const [elbowLeft, handLeft] = arm(pose.left);
  const [elbowRight, handRight] = reach ? solve(neck, reach, ARM, -1) : arm(pose.right);
  const [kneeLeft, footLeft] = solve(hip, pose.feet[0], LEG, 1);
  const [kneeRight, footRight] = solve(hip, pose.feet[1], LEG, 1);
  return { head, neck, hip, elbowLeft, elbowRight, handLeft, handRight, kneeLeft, kneeRight, footLeft, footRight };
}

/**
 * Draw a person with the feet on (x, y). Returns the joints in the caller's coordinates; facing left swaps Left and Right,
 * so the leading hand is handRight when facing right and handLeft when facing left.
 * @param {FigureOptions} [options]
 * @returns {ReturnType<typeof poseFigure>}
 */
export function drawFigure(g, x, y, height, options = {}) {
  const { action = 'stand', mood = 'neutral', t = 0, facing = 1, speed = 1, phase = 0, reach = null } = options;
  const { ink = '#1c1b1a', skin = '#ffffff', shirt = null, pants = null, hair = null } = options;
  const dressed = Boolean(shirt || pants);
  const { line = height * (dressed ? 0.012 : 0.022), blink = true, talking = false, look = [0, 0] } = options;
  requireNumbers({ x, y, height, line });
  if (height <= 0 || line <= 0) throw new Error(`Figure height and line must be greater than 0, got ${height} and ${line}.`);
  requireName('mood', mood, FIGURE_MOODS);
  const side = facing < 0 ? -1 : 1;
  const target = Array.isArray(reach) ? reach.map((value, i) => (i ? value - y : (value - x) * side) / height) : reach;
  const pose = poseFigure(action, t, { speed, phase, reach: target });
  g.save();
  g.translate(x, y);
  g.scale(height * side, height);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.setLineDash([]);
  const pen = { g, ink, skin, line: line / height, bare: (line / height) * (dressed ? 2 : 1), detailed: dressed || Boolean(hair) };
  drawArm(pen, pose.neck, pose.elbowLeft, pose.handLeft, shirt, true);
  drawLeg(pen, pose.hip, pose.kneeLeft, pose.footLeft, pants, true);
  drawBody(pen, pose, shirt);
  drawLeg(pen, pose.hip, pose.kneeRight, pose.footRight, pants, false);
  drawHead(pen, pose, MOODS[mood], { hair, blink, talking, look: [look[0] * side, look[1]], time: t + phase });
  if (action === 'phone') strokeLine(g, [along(pose.handRight, 0.047, 3.44), along(pose.handRight, 0.041, 0.56)], 0.03, ink);
  drawArm(pen, pose.neck, pose.elbowRight, pose.handRight, shirt, false);
  g.restore();

  const joints = {};
  for (const [name, joint] of Object.entries(pose)) {
    const label = side > 0 ? name : name.replace(/Left|Right/, (word) => (word === 'Left' ? 'Right' : 'Left'));
    joints[label] = { x: x + joint.x * height * side, y: y + joint.y * height };
  }
  joints.head.r = HEAD * height;
  return joints;
}

/** Follow a path: [x, y] starts it or adds a line, four numbers add a quadratic curve and six a cubic one. */
function follow(g, ...steps) {
  g.beginPath();
  steps.forEach((step, i) => g[i ? { 2: 'lineTo', 4: 'quadraticCurveTo', 6: 'bezierCurveTo' }[step.length] : 'moveTo'](...step));
}

function strokeLine(g, points, width, colour) {
  follow(g, ...points.map((point) => [point.x, point.y]));
  g.lineWidth = width;
  g.strokeStyle = colour;
  g.stroke();
}

function fillEllipse(g, x, y, rx, ry, colour) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fillStyle = colour;
  g.fill();
}

/** A coloured limb with an ink outline, or one ink line without a colour. The far side is a little darker. */
function drawLimb({ g, ink, line, bare }, points, width, colour, far) {
  strokeLine(g, points, colour ? width + line * 2 : bare, ink);
  if (!colour) return;
  strokeLine(g, points, width, colour);
  if (!far) return;
  g.save();
  g.globalAlpha *= 0.16;
  strokeLine(g, points, width, ink);
  g.restore();
}

function drawArm(pen, neck, elbow, hand, shirt, far) {
  const radius = shirt ? 0.027 + pen.line : pen.bare * 0.85;
  fillEllipse(pen.g, hand.x, hand.y, radius, radius, pen.ink);
  if (shirt) fillEllipse(pen.g, hand.x, hand.y, 0.027, 0.027, pen.skin);
  const sleeve = shirt ? 0.28 : 0;
  const wrist = { x: lerp(hand.x, elbow.x, sleeve), y: lerp(hand.y, elbow.y, sleeve) };
  drawLimb(pen, [neck, elbow, wrist], 0.042, shirt, far);
}

function drawLeg(pen, hip, knee, foot, pants, far) {
  const sole = pants ? 0.054 : pen.bare;
  const length = pants ? 0.066 : 0.055;
  // A planted foot is flat; a lifted one follows the shin, and its toe never dips under the floor.
  const lifted = Math.atan2(knee.x - foot.x, foot.y - knee.y) * clamp(-foot.y / 0.03);
  const pitch = Math.min(lifted, Math.asin(clamp(-foot.y / length)));
  const ankle = { x: foot.x + (Math.sin(pitch) * sole) / 2, y: foot.y - (Math.cos(pitch) * sole) / 2 };
  strokeLine(pen.g, [ankle, along(ankle, length, Math.PI / 2 - pitch)], sole, pen.ink);
  const hem = pants ? (Math.max(0, 0.026 + pen.line - sole / 2) + 0.012) / LEG : 0;
  const cuff = { x: lerp(ankle.x, knee.x, hem), y: lerp(ankle.y, knee.y, hem) };
  drawLimb(pen, [hip, knee, cuff], 0.052, pants, far);
}

function drawBody(pen, { head, neck, hip }, shirt) {
  drawLimb(pen, [neck, head], 0.03, shirt && pen.skin, false);
  if (!shirt) return drawLimb(pen, [neck, hip], 0, null, false);
  const nx = (hip.y - neck.y) / TORSO;
  const ny = (neck.x - hip.x) / TORSO;
  const edge = (point, half) => ({ x: point.x + nx * half, y: point.y + ny * half });
  const outline = [edge(neck, -0.034), edge(neck, 0.034), edge(hip, 0.027), edge(hip, -0.027), edge(neck, -0.034)];
  strokeLine(pen.g, outline, 0.066 + pen.line * 2, pen.ink);
  strokeLine(pen.g, outline, 0.066, shirt);
  pen.g.fillStyle = shirt;
  pen.g.fill();
}

// The head is drawn in units of its radius, turned slightly to the front.
function drawHead({ g, ink, skin, line, detailed }, { head, neck }, face, { hair, blink, talking, look, time }) {
  const outline = Math.min(line / HEAD, 0.4);
  g.save();
  g.translate(head.x, head.y);
  g.rotate(Math.atan2(head.x - neck.x, neck.y - head.y));
  g.scale(HEAD, HEAD);
  fillEllipse(g, 0, 0, 1, 1, ink);
  fillEllipse(g, 0, 0, 1 - outline, 1 - outline, skin);
  g.strokeStyle = ink;
  g.lineWidth = Math.min(outline * 0.85, 0.1);
  if (hair) {
    follow(g, ...HAIR);
    g.closePath();
    g.fillStyle = hair;
    g.fill();
    g.stroke();
  }
  if (detailed) {
    fillEllipse(g, -0.5, 0.1, 0.15, 0.19, skin);
    g.stroke();
    follow(g, [0.42, 0.08], [0.56, 0.2, 0.4, 0.22]);
    g.stroke();
  }
  drawEyes(g, ink, face, look, blink ? clamp(1.4 - Math.abs(time - Math.floor(time / 3.3) * 3.3 - 1.9) / 0.07) : 0);
  const voice = (0.5 + 0.5 * Math.sin(time * 19)) * (0.6 + 0.4 * Math.sin(time * 7.3));
  drawMouth(g, ink, face, talking ? voice * 0.3 : face.open, detailed);
  g.restore();
}

function drawEyes(g, ink, face, look, closed) {
  const cut = lerp(face.lid, -0.9, closed);
  // inner is the direction from an eye to the bridge of the nose; the near eye comes first.
  for (const inner of [1, -1]) {
    const x = inner > 0 ? 0.14 : 0.6;
    const rx = (inner > 0 ? 0.17 : 0.14) * face.eye;
    if (cut < -0.6) {
      follow(g, [x - rx, 0.01], [x, 0.16, x + rx, 0.01]);
    } else {
      const lid = Math.asin(-cut);
      const shape = () => {
        g.beginPath();
        g.ellipse(x, -0.04, rx, 0.23 * face.eye, inner * face.tilt, lid, Math.PI - lid);
        g.closePath();
      };
      const px = x + 0.03 + clamp(look[0], -1, 1) * 0.07;
      const py = -0.04 + clamp(look[1], -1, 1) * 0.1 + (1 - face.lid) * 0.07;
      g.save();
      shape();
      g.clip();
      fillEllipse(g, x, -0.04, 0.4, 0.4, '#ffffff');
      fillEllipse(g, px, py, 0.1 * face.pupil, 0.115 * face.pupil, ink);
      fillEllipse(g, px + 0.03, py - 0.04, 0.03, 0.03, '#ffffff');
      g.restore();
      shape();
    }
    g.stroke();
    const brow = face.brow - (inner > 0 ? face.raise : 0);
    follow(g, [x - inner * 0.17, brow - face.slant * 0.6], [x, brow - 0.07, x + inner * 0.14, brow + face.slant]);
    g.stroke();
  }
}

function drawMouth(g, ink, { width, curve, skew }, open, detailed) {
  const left = 0.38 - width;
  const right = 0.38 + width * 0.9;
  const y = 0.42 - curve * 0.3;
  const inset = width * lerp(0.5, 0.12, clamp(open * 8));
  const low = y + curve * 1.1 + open * 1.3;
  const high = y + curve * 0.7 - open * 0.5;
  const lower = [left + inset, low, right - inset, low - skew, right, y - skew];
  follow(g, [left, y], lower, [right - inset, high - skew, left + inset, high, left, y]);
  g.closePath();
  g.fillStyle = ink;
  g.fill();
  g.stroke();
  if (!detailed || open < 0.12) return;
  g.save();
  g.clip();
  fillEllipse(g, 0.38, lerp(y, low, 0.75), width * 0.55, 0.1, '#e0727a');
  g.restore();
}
