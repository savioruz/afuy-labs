// Motion helpers for scenes: stepped time, springs, layered depth and lines that draw themselves.
// Everything is a pure function of its arguments, so any frame can be rendered on its own.
import { clamp, lerp } from './kit.js';

/** @typedef {{ x?: number, y?: number, zoom?: number, roll?: number }} Camera */
/** @typedef {{ color?: string, width?: number, smooth?: boolean, closed?: boolean, dash?: number[] | null, arrow?: boolean }} Trace */

const CURVE_STEPS = 24;

/**
 * Time snapped down to the last drawing of a hand-animated film.
 * The small nudge keeps k / fps on drawing k when the product lands just below it.
 */
export const twos = (t, fps = 12) => Math.floor(t * fps + 1e-6) / fps;

/** A damped spring that leaves 0 at p = 0 and rests on 1 at p = 1; more bounce overshoots further. */
export function spring(p, bounce = 0.3) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const b = clamp(bounce, 0, 0.9);
  const decay = 8 - 5 * b;
  const omega = 16 * Math.sqrt(b);
  // Without bounce the spring is critically damped, where sin(omega * p) / omega becomes p.
  const swing = omega ? Math.cos(omega * p) + (decay / omega) * Math.sin(omega * p) : 1 + decay * p;
  // The last factor takes the remaining swing to zero, so there is no jump at p = 1.
  return 1 - Math.exp(-decay * p) * swing * (1 - p ** 3);
}

/**
 * Where a plane at distance z lands for a camera: 1 is the subject, above 1 is behind it, below 1 in front.
 * dx and dy are pixels; scale and roll (radians) apply about the frame centre, so the frame size does not change them.
 * @param {Camera} camera
 * @param {number} z
 */
export function planeTransform(camera, z) {
  const { x = 0, y = 0, zoom = 1, roll = 0 } = camera;
  if (!Number.isFinite(z) || z <= 0) throw new Error(`depth: z must be a finite number above 0, got ${z}`);
  for (const [name, value] of Object.entries({ x, y, zoom, roll })) {
    if (!Number.isFinite(value)) throw new Error(`depth: camera.${name} must be a finite number, got ${value}`);
  }
  if (zoom <= 0) throw new Error(`depth: camera.zoom must be above 0, got ${zoom}`);
  // Subtracting from 0 avoids a negative zero for a camera at rest.
  return { scale: Math.max(0.05, 1 + (zoom - 1) / z), dx: 0 - x / z, dy: 0 - y / z, roll };
}

/**
 * Run draw() with g moved to the plane at distance z; the set is laid out in normal frame coordinates.
 * @template T
 * @param {CanvasRenderingContext2D} g
 * @param {number} W
 * @param {number} H
 * @param {Camera} camera
 * @param {number} z
 * @param {() => T} draw
 * @returns {T}
 */
export function drawPlane(g, W, H, camera, z, draw) {
  const { scale, dx, dy, roll } = planeTransform(camera, z);
  g.save();
  try {
    g.translate(W / 2 + dx, H / 2 + dy);
    g.rotate(roll);
    g.scale(scale, scale);
    g.translate(-W / 2, -H / 2);
    return draw();
  } finally {
    g.restore();
  }
}

const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Centripetal Catmull-Rom: it passes through every point and does not loop when their spacing is uneven.
// Neighbouring points must differ.
function smoothPath(points, closed) {
  const count = points.length;
  const at = (i) => (closed ? points[(i + count) % count] : points[i]);
  const path = [points[0]];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const b = at(i);
    const c = at(i + 1);
    const a = at(i - 1) ?? [2 * b[0] - c[0], 2 * b[1] - c[1]];
    const d = at(i + 2) ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
    const ab = Math.sqrt(distance(a, b));
    const bc = Math.sqrt(distance(b, c));
    const cd = Math.sqrt(distance(c, d));
    const [curveX, curveY] = [0, 1].map((k) => {
      const span = c[k] - b[k];
      const leave = span + bc * ((b[k] - a[k]) / ab - (c[k] - a[k]) / (ab + bc));
      const arrive = span + bc * ((d[k] - c[k]) / cd - (d[k] - b[k]) / (bc + cd));
      return (u) => b[k] + u * (leave + u * (3 * span - 2 * leave - arrive + u * (leave + arrive - 2 * span)));
    });
    for (let step = 1; step < CURVE_STEPS; step++) path.push([curveX(step / CURVE_STEPS), curveY(step / CURVE_STEPS)]);
    path.push(c);
  }
  return path;
}

/**
 * Stroke a line up to progress 0..1 of its length and return the tip, so a pen or a spark can ride on it.
 * @param {CanvasRenderingContext2D} g
 * @param {number[][]} points
 * @param {number} progress
 * @param {Trace} [options]
 * @returns {{ x: number, y: number, angle: number } | null}
 */
export function tracePath(g, points, progress, options = {}) {
  const { color = '#1c1b1a', width = 8, smooth = true, closed = false, dash = null, arrow = false } = options;
  if (points.length < 2) return null;
  const p = clamp(progress);
  if (Number.isNaN(p)) throw new Error(`trace: progress must be a number, got ${progress}`);
  const bad = points.findIndex(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y));
  if (bad >= 0) throw new Error(`trace: points[${bad}] must be [x, y] with finite numbers, got [${points[bad]}]`);

  const corners = points.filter((point, i) => i === 0 || distance(points[i - 1], point) > 0);
  if (closed && corners.length > 1 && distance(corners[0], corners[corners.length - 1]) === 0) corners.pop();
  if (corners.length < 2) return { x: corners[0][0], y: corners[0][1], angle: 0 };

  let path = corners;
  if (smooth && corners.length > 2) path = smoothPath(corners, closed);
  else if (closed) path = [...corners, corners[0]];

  const lengths = path.slice(1).map((point, i) => distance(path[i], point));
  const last = lengths.length - 1;
  let left = p * lengths.reduce((sum, length) => sum + length, 0);
  let i = 0;
  if (p === 1) i = last;
  else while (i < last && left > lengths[i]) left -= lengths[i++];

  const [from, to] = [path[i], path[i + 1]];
  const q = Math.min(1, left / lengths[i]);
  const [x, y] = p === 1 ? to : [lerp(from[0], to[0], q), lerp(from[1], to[1], q)];
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  if (p === 0) return { x, y, angle };

  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.setLineDash(dash ?? []);
  g.beginPath();
  g.moveTo(path[0][0], path[0][1]);
  for (let k = 1; k <= i; k++) g.lineTo(path[k][0], path[k][1]);
  g.lineTo(x, y);
  g.stroke();
  if (arrow) {
    const size = width * 3.5;
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(x - size * Math.cos(angle - 0.55), y - size * Math.sin(angle - 0.55));
    g.lineTo(x, y);
    g.lineTo(x - size * Math.cos(angle + 0.55), y - size * Math.sin(angle + 0.55));
    g.stroke();
  }
  g.restore();
  return { x, y, angle };
}
