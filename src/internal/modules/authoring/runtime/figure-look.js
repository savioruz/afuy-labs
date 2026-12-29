// Drawing routines for cartoon figures: builds, outfits, hair styles, hands, cel-shading, and talking mouths.
import { clamp, lerp } from './kit.js';

const TAU = Math.PI * 2;

const BUILDS = {
  slim: { shoulder: 0.034, hip: 0.027, limb: 1, head: 1 },
  round: { shoulder: 0.044, hip: 0.046, limb: 1.14, head: 1.03 },
  broad: { shoulder: 0.052, hip: 0.032, limb: 1.18, head: 1 },
  child: { shoulder: 0.028, hip: 0.024, limb: 0.88, head: 1.16 }
};

const SHORT_HAIR = [
  [0.78, -0.58],
  [0.62, -1.26, -0.62, -1.34, -1, -0.42],
  [-1.14, -0.05, -1.06, 0.32, -0.8, 0.5],
  [-0.64, 0.14, -0.56, -0.16],
  [-0.2, -0.32, -0.02, -0.66],
  [0.4, -0.5, 0.78, -0.58]
];

export const FIGURE_BUILDS = Object.keys(BUILDS);
export const FIGURE_HAIR_STYLES = ['short', 'spiky', 'curly', 'long', 'bun', 'hijab', 'bald', 'cap'];
export const FIGURE_OUTFITS = ['tee', 'shirt', 'hoodie', 'dress', 'jacket'];

/** Follow a path: [x, y] starts or adds a line, 4 numbers add a quadratic curve, 6 a cubic one. */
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

function fillEllipse(g, x, y, rx, ry, colour, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fillStyle = colour;
  g.fill();
}

/** A coloured limb with an ink outline, or one ink line without a colour. The far side is darker. */
function drawLimb({ g, ink, line, bare, shadeSide }, points, width, colour, far) {
  strokeLine(g, points, colour ? width + line * 2 : bare, ink);
  if (!colour) return;
  strokeLine(g, points, width, colour);
  if (far) {
    g.save();
    g.globalAlpha *= 0.16;
    strokeLine(g, points, width, ink);
    g.restore();
    return;
  }
  // Hard-edged shade strip on the side away from light.
  const offset = width * 0.28 * shadeSide;
  const shifted = points.map((p) => ({ x: p.x + offset, y: p.y }));
  g.save();
  g.globalAlpha *= 0.14;
  strokeLine(g, shifted, width * 0.42, ink);
  g.restore();
}

function drawHand(pen, elbow, hand, dressed) {
  const { g, ink, skin, line, bare } = pen;
  if (!dressed) {
    fillEllipse(g, hand.x, hand.y, bare * 0.85, bare * 0.85, ink);
    return;
  }
  const angle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
  g.save();
  g.translate(hand.x, hand.y);
  g.rotate(angle);
  // Curled fingers palm + protruding thumb.
  g.fillStyle = skin;
  g.strokeStyle = ink;
  g.lineWidth = line;
  g.beginPath();
  g.ellipse(0.005, 0, 0.028, 0.021, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.beginPath();
  g.ellipse(-0.003, -0.02, 0.013, 0.009, -0.45, 0, TAU);
  g.fill();
  g.stroke();
  follow(g, [0.008, -0.006], [0.024, -0.007]);
  g.stroke();
  follow(g, [0.008, 0.006], [0.023, 0.007]);
  g.stroke();
  g.restore();
}

function drawArm(pen, neck, elbow, hand, shirt, far, build) {
  const dressed = Boolean(shirt);
  const sleeve = dressed ? 0.28 : 0;
  const wrist = { x: lerp(hand.x, elbow.x, sleeve), y: lerp(hand.y, elbow.y, sleeve) };
  drawLimb(pen, [neck, elbow, wrist], 0.042 * build.limb, shirt, far);
  if (dressed) drawLimb(pen, [wrist, hand], 0.03 * build.limb, pen.skin, far);
  drawHand(pen, elbow, hand, dressed);
}

function drawLeg(pen, hip, knee, foot, pants, shoes, far, build, legLen, gaitPitch) {
  const sole = pants ? 0.054 : pen.bare;
  const length = pants ? 0.066 : 0.055;
  const lifted = Math.atan2(knee.x - foot.x, foot.y - knee.y) * clamp(-foot.y / 0.03);
  const pitch = clamp(lifted + gaitPitch, -0.45, Math.asin(clamp(-foot.y / length + 0.35)));
  const toeLift = Math.max(0, Math.sin(pitch) * length);
  const ankle = {
    x: foot.x + (Math.sin(pitch) * sole) / 2,
    y: Math.min(foot.y - (Math.cos(pitch) * sole) / 2, -sole / 2 - toeLift)
  };
  const toe = { x: ankle.x + length * Math.cos(pitch), y: ankle.y + length * Math.sin(pitch) };
  if (shoes) {
    strokeLine(pen.g, [ankle, toe], sole + pen.line * 1.4, pen.ink);
    strokeLine(pen.g, [ankle, toe], sole - pen.line * 0.4, shoes);
  } else {
    strokeLine(pen.g, [ankle, toe], sole, pen.ink);
  }
  const hem = pants ? (Math.max(0, 0.026 + pen.line - sole / 2) + 0.012) / legLen : 0;
  const cuff = { x: lerp(ankle.x, knee.x, hem), y: lerp(ankle.y, knee.y, hem) };
  drawLimb(pen, [hip, knee, cuff], 0.052 * build.limb, pants, far);
}

function drawBody(pen, { head, neck, hip }, shirt, outfit, build, torsoLen, lag) {
  const { g, ink, skin, line, shadeSide } = pen;
  drawLimb(pen, [neck, head], 0.032 * build.limb, shirt && skin, false);
  if (!shirt) return drawLimb(pen, [neck, hip], 0, null, false);
  const nx = (hip.y - neck.y) / torsoLen;
  const ny = (neck.x - hip.x) / torsoLen;
  const edge = (pt, half) => ({ x: pt.x + nx * half, y: pt.y + ny * half });
  // Slight three-quarter turn: front edge is slightly wider than the back edge.
  const sFront = build.shoulder * 1.12;
  const sBack = build.shoulder * 0.88;
  const hFront = build.hip * 1.1;
  const hBack = build.hip * 0.9;
  const outline = [edge(neck, -sBack), edge(neck, sFront), edge(hip, hFront), edge(hip, -hBack), edge(neck, -sBack)];
  strokeLine(g, outline, 0.066 + line * 2, ink);
  strokeLine(g, outline, 0.066, shirt);
  g.fillStyle = shirt;
  g.fill();

  // Hard-edged cel-shade along the side away from light.
  g.save();
  follow(g, ...outline.map((p) => [p.x, p.y]));
  g.clip();
  const sOff = shadeSide * (build.shoulder + 0.033);
  const hOff = shadeSide * (build.hip + 0.033);
  g.fillStyle = ink;
  g.globalAlpha *= 0.15;
  follow(
    g,
    [neck.x + nx * sOff * 0.35, neck.y - 0.04],
    [neck.x + nx * sOff * 1.4, neck.y - 0.04],
    [hip.x + nx * hOff * 1.4, hip.y + 0.05],
    [hip.x + nx * hOff * 0.35, hip.y + 0.05]
  );
  g.closePath();
  g.fill();
  g.restore();

  drawOutfitDetails(pen, neck, hip, nx, ny, shirt, outfit, build, lag);
}

function drawOutfitDetails({ g, ink, skin, line }, neck, hip, nx, ny, shirt, outfit, build, lag) {
  const mid = (t) => ({ x: lerp(neck.x, hip.x, t), y: lerp(neck.y, hip.y, t) });
  g.strokeStyle = ink;
  g.lineWidth = line * 0.85;
  if (outfit === 'shirt') {
    const top = mid(0.05);
    const bot = mid(0.95);
    follow(g, [top.x + nx * 0.012, top.y], [bot.x + nx * 0.012, bot.y]);
    g.stroke();
    follow(g, [neck.x - nx * 0.02, neck.y], [neck.x + nx * 0.01, neck.y + 0.03], [neck.x + nx * 0.03, neck.y]);
    g.stroke();
    for (const t of [0.28, 0.52, 0.76]) {
      const b = mid(t);
      fillEllipse(g, b.x + nx * 0.012, b.y, line * 0.75, line * 0.75, ink);
    }
  } else if (outfit === 'hoodie') {
    const c = mid(0.06);
    follow(g, [c.x - nx * 0.036, c.y], [c.x, c.y + 0.035], [c.x + nx * 0.036, c.y]);
    g.stroke();
    for (const side of [-0.01, 0.018]) {
      follow(g, [c.x + nx * side, c.y + 0.02], [c.x + nx * side + lag.x * 0.35, c.y + 0.09 + lag.y * 0.2]);
      g.stroke();
    }
    const p = mid(0.75);
    follow(g, [p.x - nx * 0.02, p.y], [p.x + nx * 0.028, p.y], [p.x + nx * 0.034, hip.y + 0.01], [p.x - nx * 0.024, hip.y + 0.01]);
    g.closePath();
    g.stroke();
  } else if (outfit === 'dress') {
    const hemL = { x: hip.x - nx * (build.hip + 0.06) + lag.x * 0.5, y: hip.y + 0.14 };
    const hemR = { x: hip.x + nx * (build.hip + 0.065) + lag.x * 0.5, y: hip.y + 0.14 };
    const skirt = [
      [hip.x - nx * build.hip, hip.y],
      [hip.x + nx * build.hip, hip.y],
      [hemR.x, hemR.y],
      [hemL.x, hemL.y]
    ];
    follow(g, ...skirt);
    g.closePath();
    g.fillStyle = shirt;
    g.fill();
    g.lineWidth = line;
    g.stroke();
  } else if (outfit === 'jacket') {
    const top = mid(0.02);
    const bot = mid(0.98);
    follow(g, [top.x - nx * 0.008, top.y], [top.x + nx * 0.022, top.y], [bot.x + nx * 0.022, bot.y], [bot.x - nx * 0.008, bot.y]);
    g.closePath();
    g.fillStyle = skin === '#ffffff' ? '#e6e1da' : '#f4f1ec';
    g.fill();
    g.stroke();
  }
}

function drawHead(pen, { head, neck }, face, opt, headRadius) {
  const { g, ink, skin, line, detailed, shadeSide } = pen;
  const { hair, hairStyle, glasses, beard, blink, talking, look, time, squash, lag } = opt;
  const r = headRadius;
  const outline = Math.min(line / r, 0.4);
  g.save();
  g.translate(head.x, head.y);
  g.rotate(Math.atan2(head.x - neck.x, neck.y - head.y));
  g.scale(r * squash.x, r * squash.y);

  fillEllipse(g, 0, 0, 1, 1, ink);
  fillEllipse(g, 0, 0, 1 - outline, 1 - outline, skin);

  // Hard-edged face shade on the side away from light.
  if (detailed) {
    g.save();
    g.beginPath();
    g.ellipse(0, 0, 1 - outline, 1 - outline, 0, 0, TAU);
    g.clip();
    g.fillStyle = ink;
    g.globalAlpha *= 0.13;
    g.beginPath();
    g.arc(shadeSide * 0.45, 0.08, 1.02, 0, TAU);
    g.fill();
    g.restore();
  }

  g.strokeStyle = ink;
  g.lineWidth = Math.min(outline * 0.85, 0.1);
  if (hairStyle === 'hijab' || hairStyle === 'cap' || (hair && hairStyle !== 'bald')) {
    drawHair(g, ink, hair || '#3b4252', hairStyle, lag.x / r);
  }
  if (detailed) {
    fillEllipse(g, -0.5, 0.1, 0.15, 0.19, skin);
    g.stroke();
    follow(g, [0.42, 0.08], [0.56, 0.2, 0.4, 0.22]);
    g.stroke();
  }
  if (beard) drawBeard(g, ink, hair || '#3a2d24');
  drawEyes(g, ink, face, look, blink ? clamp(1.4 - Math.abs(time - Math.floor(time / 3.3) * 3.3 - 1.9) / 0.07) : 0, opt.takeBlink);
  if (glasses) drawGlasses(g, ink);
  drawMouth(g, ink, face, talking, time, detailed);
  g.restore();
}

function drawHair(g, ink, colour, style, lagOffset) {
  const lx = clamp(lagOffset * 1.4, -0.35, 0.35);
  g.fillStyle = colour;
  g.strokeStyle = ink;
  if (style === 'short') {
    follow(g, ...SHORT_HAIR);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (style === 'spiky') {
    follow(
      g,
      [0.72, -0.64],
      [0.95 + lx * 0.4, -1.08],
      [0.45, -1.02],
      [0.35 + lx * 0.6, -1.48],
      [-0.08, -1.12],
      [-0.45 + lx * 0.7, -1.42],
      [-0.65, -0.96],
      [-1.18 + lx * 0.5, -0.85],
      [-0.95, -0.35],
      [-1.25 + lx * 0.4, 0.12],
      [-0.82, 0.46],
      [-0.58, -0.18],
      [0.05, -0.42],
      [0.72, -0.64]
    );
    g.closePath();
    g.fill();
    g.stroke();
  } else if (style === 'curly') {
    for (const [cx, cy, cr] of [
      [-0.85 + lx * 0.4, 0.15, 0.42],
      [-0.92 + lx * 0.5, -0.38, 0.46],
      [-0.52 + lx * 0.4, -0.86, 0.48],
      [0.05 + lx * 0.3, -1.0, 0.48],
      [0.56 + lx * 0.2, -0.78, 0.38]
    ]) {
      g.beginPath();
      g.arc(cx, cy, cr, 0, TAU);
      g.fill();
      g.stroke();
    }
  } else if (style === 'long') {
    follow(
      g,
      [0.76, -0.58],
      [0.55, -1.3, -0.65, -1.32, -1.06, -0.38],
      [-1.22 + lx * 0.5, 0.55, -1.15 + lx, 1.4, -0.82 + lx, 1.85],
      [-0.42 + lx * 0.6, 1.65],
      [-0.58, 0.5, -0.54, -0.16],
      [0.12, -0.46, 0.76, -0.58]
    );
    g.closePath();
    g.fill();
    g.stroke();
  } else if (style === 'bun') {
    g.beginPath();
    g.arc(-0.92 + lx * 0.6, -0.86, 0.42, 0, TAU);
    g.fill();
    g.stroke();
    follow(g, ...SHORT_HAIR);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (style === 'hijab') {
    follow(
      g,
      [0.68, -0.68],
      [0.2, -1.25, -0.75, -1.22, -1.08, -0.3],
      [-1.24 + lx * 0.4, 0.55, -1.1 + lx * 0.8, 1.15, -0.55 + lx * 0.5, 1.32],
      [0.35 + lx * 0.3, 1.25],
      [0.58, 0.88, 0.28, 0.75],
      [-0.35, 0.65, -0.48, 0.15, -0.38, -0.38],
      [0.08, -0.68, 0.68, -0.68]
    );
    g.closePath();
    g.fill();
    g.stroke();
  } else if (style === 'cap') {
    follow(g, [0.85, -0.45], [0.7, -1.25, -0.65, -1.25, -0.95, -0.42], [0.1, -0.55, 0.85, -0.45]);
    g.closePath();
    g.fill();
    g.stroke();
    follow(g, [0.6, -0.52], [1.45, -0.35], [1.38, -0.22], [0.55, -0.38]);
    g.closePath();
    g.fill();
    g.stroke();
  }
}

function drawGlasses(g, ink) {
  g.save();
  g.strokeStyle = ink;
  g.lineWidth = 0.075;
  for (const [cx, rx] of [
    [0.14, 0.23],
    [0.62, 0.19]
  ]) {
    g.beginPath();
    g.ellipse(cx, -0.02, rx, 0.22, 0, 0, TAU);
    g.stroke();
  }
  follow(g, [0.37, -0.04], [0.43, -0.04]);
  g.stroke();
  follow(g, [-0.09, -0.04], [-0.45, 0.04]);
  g.stroke();
  g.restore();
}

function drawBeard(g, ink, colour) {
  g.save();
  g.fillStyle = colour;
  g.strokeStyle = ink;
  follow(g, [-0.32, 0.28], [-0.15, 0.96, 0.45, 1.02, 0.82, 0.56], [0.72, 0.34, 0.1, 0.38, -0.32, 0.28]);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

function drawEyes(g, ink, face, look, blink, takeBlink) {
  const cut = lerp(face.lid, -0.9, Math.max(blink, takeBlink));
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

function drawMouth(g, ink, face, talking, time, detailed) {
  let { width, curve, skew, open } = face;
  if (talking) {
    // Cycle smoothly through open, wide, round, and closed mouth shapes.
    const syll = 0.5 + 0.5 * Math.sin(time * 16.5);
    const shape = Math.sin(time * 7.1);
    open = syll * 0.34;
    if (syll < 0.18) {
      open = 0;
    } else if (shape > 0.35) {
      width *= 1.32;
      open *= 0.72;
    } else if (shape < -0.35) {
      width *= 0.64;
      open = Math.max(open, 0.28);
    }
  }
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

export function drawLook(pen, pose, face, opt, dims) {
  const build = BUILDS[opt.build];
  const { shirt, pants, shoes, outfit, action } = opt;
  const { g, ink } = pen;
  drawArm(pen, pose.neck, pose.elbowLeft, pose.handLeft, shirt, true, build);
  drawLeg(pen, pose.hip, pose.kneeLeft, pose.footLeft, pants, shoes, true, build, dims.leg, opt.pitchLeft);
  g.save();
  const midY = (pose.neck.y + pose.hip.y) / 2;
  g.translate(pose.hip.x, midY);
  g.scale(opt.squash.x, opt.squash.y);
  g.translate(-pose.hip.x, -midY);
  drawBody(pen, pose, shirt, outfit, build, dims.torso, opt.lag);
  g.restore();
  drawLeg(pen, pose.hip, pose.kneeRight, pose.footRight, pants, shoes, false, build, dims.leg, opt.pitchRight);
  drawHead(pen, pose, face, opt, dims.head * build.head);
  if (action === 'phone') {
    const a = { x: pose.handRight.x + 0.047 * Math.sin(3.44), y: pose.handRight.y + 0.047 * Math.cos(3.44) };
    const b = { x: pose.handRight.x + 0.041 * Math.sin(0.56), y: pose.handRight.y + 0.041 * Math.cos(0.56) };
    strokeLine(g, [a, b], 0.03, ink);
  }
  drawArm(pen, pose.neck, pose.elbowRight, pose.handRight, shirt, false, build);
}
