// Original 3D props library for the film world builder.
// Every prop sits on y = 0 with origin at footprint centre and front facing +z.

const NO_OUTLINE = { outline: false };
const NO_SHADOW = { outline: false, shadow: false };

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function tint(hex, delta) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const r = clampByte(parseInt(hex.slice(1, 3), 16) + delta);
  const g = clampByte(parseInt(hex.slice(3, 5), 16) + delta);
  const b = clampByte(parseInt(hex.slice(5, 7), 16) + delta);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function rndVal(w, seed, idx) {
  return w.rnd(seed * 1009 + Math.round(idx * 17.31))();
}

function pick(w, seed, idx, items) {
  const v = rndVal(w, seed, idx);
  return items[Math.floor(v * items.length) % items.length];
}

function range(w, seed, idx, min, max) {
  return min + rndVal(w, seed, idx) * (max - min);
}

function makeTextPaint(text, bg, fg, accent) {
  return (g, width, height) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, width, height);
    g.strokeStyle = accent;
    g.lineWidth = Math.max(4, height * 0.08);
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, width - g.lineWidth, height - g.lineWidth);
    g.fillStyle = fg;
    g.font = `bold ${Math.round(height * 0.52)}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, width / 2, height / 2);
  };
}

function wheel(w, x, y, z, radius, width, tireColor, rimColor) {
  w.cylinder(x + width / 2, y, z, radius, width, tireColor, { rz: Math.PI / 2 });
  w.cylinder(x + width / 2 + 0.01, y, z, radius * 0.52, width + 0.02, rimColor, { rz: Math.PI / 2, outline: false });
}

function parseClockHours(time) {
  if (typeof time === 'number' && Number.isFinite(time)) return time;
  if (typeof time === 'string') {
    const parts = time.split(':').map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return parts[0] + parts[1] / 60;
    }
  }
  return 9.25;
}

export const PROPS = {
  shophouse: {
    size: [4.2, 6.2, 4.8],
    about: 'Two-storey Indonesian shophouse (ruko) with awning, rolling door, and sign. Options: color, seed, signText, awningColor, lit.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const body = options.color ?? pick(w, seed, 1, ['#f2e4cf', '#e8d7c3', '#dce5e2', '#f0dcd5']);
      const trim = tint(body, -28);
      const awning = options.awningColor ?? pick(w, seed, 2, ['#c84b31', '#2b6cb0', '#2f855a', '#b7791f']);
      const lit = Boolean(options.lit);
      const glow = lit ? 1.2 : 0;
      const signText = options.signText ?? 'TOKO';

      w.box(0, 0, -0.2, 4.0, 5.8, 4.2, body);
      w.box(0, 5.8, -0.2, 4.16, 0.28, 4.36, trim);
      w.box(-1.76, 0, 1.95, 0.42, 2.7, 0.34, trim);
      w.box(1.76, 0, 1.95, 0.42, 2.7, 0.34, trim);
      w.box(0, 0, 1.91, 2.95, 2.45, 0.12, '#9aa5b1');
      for (let i = 0; i < 4; i++) {
        w.box(0, 0.35 + i * 0.52, 1.98, 2.86, 0.06, 0.03, '#6e7b88', NO_OUTLINE);
      }
      w.box(0, 2.55, 2.02, 3.85, 0.12, 0.76, awning, { rx: 0.24 });
      for (const wx of [-1.05, 1.05]) {
        w.box(wx, 3.6, 1.92, 0.92, 1.25, 0.08, '#4a3f35', NO_OUTLINE);
        w.box(wx, 3.68, 1.95, 0.78, 1.08, 0.06, lit ? '#ffe6a3' : '#6c8ea4', { outline: false, glow });
      }
      w.sign(0, 2.92, 2.02, 2.6, 0.55, makeTextPaint(signText, awning, '#fffdf7', '#f6e05e'));
      if (lit) w.lamp(0, 2.35, 2.45, { color: '#ffd89b', power: 2.2, reach: 6 });
    }
  },

  house: {
    size: [5.0, 4.4, 4.6],
    about: 'Indonesian single-storey house with terracotta roof, porch, door, and windows. Options: color, seed, roofColor, lit.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const wall = options.color ?? pick(w, seed, 1, ['#f7efe2', '#e9ece6', '#f4e3d7', '#e5e9f0']);
      const roof = options.roofColor ?? pick(w, seed, 2, ['#b64e32', '#9c3d28', '#8d493a']);
      const lit = Boolean(options.lit);
      const glow = lit ? 1.1 : 0;

      w.box(0, 0, -0.1, 4.6, 0.22, 4.2, '#b8b0a4');
      w.box(0, 0.22, -0.1, 4.4, 2.55, 3.8, wall);
      w.box(-1.6, 0.22, 1.92, 0.2, 2.4, 0.2, '#d8cfc2');
      w.box(1.6, 0.22, 1.92, 0.2, 2.4, 0.2, '#d8cfc2');
      w.box(0, 2.75, -0.5, 4.9, 0.72, 2.3, roof, { rx: -0.32 });
      w.box(0, 2.75, 0.58, 4.9, 0.72, 2.4, roof, { rx: 0.32 });
      w.box(0, 3.38, 0, 4.94, 0.16, 0.28, tint(roof, -20), NO_OUTLINE);
      w.box(-0.75, 0.22, 1.82, 0.88, 1.95, 0.08, '#6f4e37');
      w.ball(-0.42, 1.12, 1.88, 0.04, '#e0b84c', NO_OUTLINE);
      w.box(0.95, 1.05, 1.82, 1.05, 0.95, 0.08, '#5a4232');
      w.box(0.95, 1.12, 1.85, 0.88, 0.8, 0.05, lit ? '#ffe49e' : '#7ea2b8', { outline: false, glow });
    }
  },

  kiosk: {
    size: [2.6, 2.5, 2.2],
    about: 'Roadside warung kiosk with counter, propped shutter flap, and snacks. Options: color, seed, signText, lit.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const body = options.color ?? pick(w, seed, 1, ['#3b82a6', '#3d9970', '#d97736', '#6b8e4e']);
      const lit = Boolean(options.lit);
      const signText = options.signText ?? 'WARUNG';

      w.box(0, 0, -0.1, 2.4, 0.96, 1.75, body);
      w.box(0, 0.96, -0.86, 2.4, 1.18, 0.18, tint(body, -15));
      for (const sx of [-1.1, 1.1]) {
        w.box(sx, 0.96, -0.1, 0.16, 1.18, 1.65, tint(body, -10));
      }
      w.box(0, 0.96, 0.86, 2.5, 0.08, 0.38, '#d9b991');
      w.box(0, 2.18, 0.02, 2.56, 0.1, 2.12, '#7d8a96', { rx: 0.14 });
      w.box(0, 1.88, 0.82, 2.1, 0.08, 0.55, tint(body, 20), { rx: -0.45 });
      w.cylinder(-0.65, 1.04, 0.86, 0.1, 0.24, '#e53e3e', NO_OUTLINE);
      w.cylinder(-0.35, 1.04, 0.86, 0.1, 0.22, '#ecc94b', NO_OUTLINE);
      w.cylinder(0.62, 1.04, 0.86, 0.11, 0.26, '#48bb78', NO_OUTLINE);
      w.sign(0, 1.98, 1.06, 1.65, 0.36, makeTextPaint(signText, '#fff7ed', '#1e293b', body));
      if (lit) w.lamp(0, 1.95, 0.55, { color: '#ffe0a3', power: 1.8, reach: 4.5 });
    }
  },

  stall: {
    size: [1.7, 2.05, 1.24],
    about: 'Street food pushcart (gerobak) with glass display case, wheels, and handle. Options: color, seed, signText.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const wood = options.color ?? pick(w, seed, 1, ['#c07a3e', '#2f855a', '#2b6cb0', '#b84a39']);
      const signText = options.signText ?? 'BAKSO';

      wheel(w, -0.44, 0.26, 0.36, 0.26, 0.08, '#2d3748', '#a0aec0');
      wheel(w, 0.38, 0.26, 0.36, 0.26, 0.08, '#2d3748', '#a0aec0');
      wheel(w, -0.44, 0.26, -0.36, 0.26, 0.08, '#2d3748', '#a0aec0');
      wheel(w, 0.38, 0.26, -0.36, 0.26, 0.08, '#2d3748', '#a0aec0');
      w.box(0, 0.28, 0, 1.38, 0.72, 0.72, wood);
      w.box(0, 1.0, 0, 1.44, 0.06, 0.78, tint(wood, -20));
      w.box(-0.22, 1.06, 0, 0.82, 0.54, 0.62, '#cfe8f3', { outline: false });
      w.box(-0.22, 1.08, 0, 0.72, 0.04, 0.52, '#e2b887', NO_OUTLINE);
      w.cylinder(0.45, 1.06, 0, 0.16, 0.24, '#cbd5e0');
      for (const px of [-0.64, 0.64]) {
        for (const pz of [-0.32, 0.32]) {
          w.box(px, 1.06, pz, 0.06, 0.78, 0.06, tint(wood, -25), NO_OUTLINE);
        }
      }
      w.box(0, 1.84, 0, 1.56, 0.08, 0.88, tint(wood, 15), { rx: 0.08 });
      w.box(-0.78, 0.96, 0, 0.16, 0.05, 0.56, '#718096', NO_OUTLINE);
      w.sign(0, 1.72, 0.41, 1.15, 0.28, makeTextPaint(signText, '#fefcbf', '#1a202c', wood));
    }
  },

  'food-counter': {
    size: [2.2, 1.55, 0.9],
    about: 'Glass-fronted Indonesian food display counter with dish trays. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const base = options.color ?? pick(w, seed, 1, ['#d69e2e', '#38a169', '#3182ce', '#c53030']);

      w.box(0, 0, 0, 2.1, 0.82, 0.8, base);
      w.box(0, 0.82, 0, 2.18, 0.06, 0.86, '#edf2f7');
      for (const px of [-0.98, 0.98]) {
        for (const pz of [-0.35, 0.35]) {
          w.box(px, 0.88, pz, 0.06, 0.58, 0.06, '#a0aec0', NO_OUTLINE);
        }
      }
      w.box(0, 1.46, 0, 2.12, 0.06, 0.78, '#cbd5e0');
      w.box(0, 0.9, 0.36, 1.98, 0.54, 0.03, '#bfe3f2', NO_OUTLINE);
      const foods = ['#dd6b20', '#48bb78', '#e53e3e', '#ecc94b'];
      for (let i = 0; i < 4; i++) {
        w.box(-0.68 + i * 0.45, 0.89, 0.02, 0.36, 0.08, 0.48, '#e2e8f0', NO_OUTLINE);
        w.box(-0.68 + i * 0.45, 0.95, 0.02, 0.3, 0.05, 0.4, foods[i], NO_OUTLINE);
      }
    }
  },

  building: {
    size: [5.6, 10.5, 6.0],
    about: 'Multi-storey city block with recessed window grid and rooftop tank. Options: color, seed, lit, floors.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const wall = options.color ?? pick(w, seed, 1, ['#cfd8dc', '#d7ccc8', '#b0bec5', '#e0d6cc']);
      const lit = Boolean(options.lit);
      const glow = lit ? 1.15 : 0;
      const floors = Math.max(2, Math.min(4, Math.round(options.floors ?? 3)));

      w.box(0, 0, 0, 5.4, 2.2, 5.0, tint(wall, -25));
      w.box(0, 2.05, 2.65, 2.8, 0.14, 0.7, tint(wall, -45));
      w.box(0, 0, 2.52, 1.6, 1.95, 0.08, lit ? '#ffe6a3' : '#546e7a', { outline: false, glow });
      const towerH = 2.2 + floors * 1.85;
      w.box(0, 2.2, -0.1, 5.0, towerH - 2.2, 4.6, wall);
      w.box(0, towerH, -0.1, 5.2, 0.25, 4.8, tint(wall, -30));
      for (let f = 0; f < floors; f++) {
        const wy = 2.75 + f * 1.82;
        for (const wx of [-1.55, 0, 1.55]) {
          const isOn = lit && rndVal(w, seed, f * 5 + wx + 10) > 0.25;
          w.box(wx, wy, 2.22, 1.05, 1.05, 0.06, isOn ? '#ffe49e' : '#5c768d', {
            outline: false,
            glow: isOn ? glow : 0
          });
        }
      }
      w.cylinder(1.2, towerH + 0.25, -0.6, 0.55, 0.95, '#78909c');
      w.box(-1.1, towerH + 0.25, 0.4, 1.2, 0.65, 0.9, '#90a4ae', NO_OUTLINE);
    }
  },

  wall: {
    size: [4.0, 2.8, 0.24],
    about: 'Interior wall segment with skirting and optional window opening. Options: color, seed, hasWindow.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const wall = options.color ?? pick(w, seed, 1, ['#f4efe6', '#e8ecef', '#efe6dd']);
      const skirt = tint(wall, -35);

      if (options.hasWindow) {
        w.box(-1.35, 0, 0, 1.3, 2.78, 0.2, wall);
        w.box(1.35, 0, 0, 1.3, 2.78, 0.2, wall);
        w.box(0, 0, 0, 1.4, 0.95, 0.2, wall);
        w.box(0, 2.15, 0, 1.4, 0.63, 0.2, wall);
        w.box(0, 0.95, 0, 1.42, 0.06, 0.26, '#8d6e63', NO_OUTLINE);
      } else {
        w.box(0, 0, 0, 4.0, 2.78, 0.2, wall);
      }
      w.box(0, 0, 0, 4.0, 0.12, 0.24, skirt, NO_OUTLINE);
    }
  },

  window: {
    size: [1.3, 1.4, 0.26],
    about: 'Framed casement window with sill and divided panes. Options: color, seed, lit.',
    build(w, options = {}) {
      const frame = options.color ?? '#6d4c41';
      const lit = Boolean(options.lit);

      w.box(0, 0, 0.02, 1.3, 0.08, 0.22, frame);
      w.box(0, 1.32, 0, 1.24, 0.08, 0.16, frame);
      w.box(-0.58, 0.08, 0, 0.08, 1.24, 0.16, frame);
      w.box(0.58, 0.08, 0, 0.08, 1.24, 0.16, frame);
      w.box(0, 0.08, 0, 1.08, 1.24, 0.04, lit ? '#ffe6a3' : '#9cc4dc', {
        outline: false,
        glow: lit ? 1.1 : 0
      });
      w.box(0, 0.08, 0.03, 0.05, 1.24, 0.06, frame, NO_OUTLINE);
      w.box(0, 0.68, 0.03, 1.08, 0.05, 0.06, frame, NO_OUTLINE);
    }
  },

  door: {
    size: [1.05, 2.15, 0.2],
    about: 'Framed wooden panel door with handle. Options: color, seed, open.',
    build(w, options = {}) {
      const frame = options.color ?? '#795548';
      const leaf = tint(frame, 18);
      const openRy = options.open ? -0.9 : 0;

      w.box(-0.48, 0, 0, 0.08, 2.14, 0.18, frame);
      w.box(0.48, 0, 0, 0.08, 2.14, 0.18, frame);
      w.box(0, 2.06, 0, 1.04, 0.09, 0.18, frame);
      w.group(-0.42, 0, 0, openRy, (d) => {
        d.box(0.42, 0, 0, 0.84, 2.05, 0.07, leaf);
        d.box(0.42, 0.2, 0.045, 0.6, 0.65, 0.02, tint(leaf, -16), NO_OUTLINE);
        d.box(0.42, 1.05, 0.045, 0.6, 0.78, 0.02, tint(leaf, -16), NO_OUTLINE);
        d.ball(0.74, 0.98, 0.06, 0.04, '#e0b84c', NO_OUTLINE);
      });
    }
  },

  tree: {
    size: [2.8, 4.2, 2.8],
    about: 'Stylised tropical shade tree with flared trunk and layered foliage. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const leaf = options.color ?? pick(w, seed, 1, ['#3b873e', '#4c9a45', '#2e7d32', '#558b2f']);
      const trunk = '#6d4c41';

      w.cone(0, 0, 0, 0.42, 0.7, trunk);
      w.cylinder(0, 0.4, 0, 0.24, 1.9, trunk);
      w.cylinder(-0.35, 1.85, 0.1, 0.12, 0.9, trunk, { rz: 0.45, outline: false });
      w.cylinder(0.32, 1.9, -0.1, 0.12, 0.85, trunk, { rz: -0.42, outline: false });
      w.ball(0, 2.15, 0, 0.92, leaf);
      w.ball(-0.55, 1.95, 0.3, 0.68, tint(leaf, 14));
      w.ball(0.58, 2.0, -0.25, 0.72, tint(leaf, -14));
      w.ball(0.1, 2.7, 0.15, 0.72, tint(leaf, 20));
    }
  },

  palm: {
    size: [3.0, 5.2, 3.0],
    about: 'Tropical coconut palm with segmented trunk, coconuts, and drooping fronds. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const frond = options.color ?? pick(w, seed, 1, ['#43a047', '#558b2f', '#388e3c']);
      const trunk = '#7d5a44';
      const lean = range(w, seed, 2, -0.12, 0.12);

      for (let i = 0; i < 5; i++) {
        w.cylinder(lean * i * 0.7, i * 0.82, 0, 0.22 - i * 0.02, 0.86, i % 2 ? tint(trunk, -12) : trunk, {
          rz: i ? lean * 0.3 : 0
        });
      }
      const topX = lean * 2.8;
      const topY = 4.05;
      for (let c = 0; c < 3; c++) {
        const a = (c * Math.PI * 2) / 3;
        w.ball(topX + Math.cos(a) * 0.22, topY - 0.15, Math.sin(a) * 0.22, 0.13, '#5d4037', NO_OUTLINE);
      }
      for (let f = 0; f < 6; f++) {
        const ry = (f * Math.PI) / 3 + rndVal(w, seed, 5) * 0.4;
        w.group(topX, topY, 0, ry, (g) => {
          g.box(0.55, 0.1, 0, 1.15, 0.06, 0.36, f % 2 ? frond : tint(frond, 16), { rz: -0.32 });
        });
      }
    }
  },

  bush: {
    size: [1.4, 0.95, 1.3],
    about: 'Rounded garden shrub from clustered foliage balls. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const leaf = options.color ?? pick(w, seed, 1, ['#3b873e', '#4caf50', '#2e7d32']);

      w.ball(0, 0, 0, 0.46, leaf);
      w.ball(-0.34, 0, 0.12, 0.34, tint(leaf, 14));
      w.ball(0.35, 0, -0.1, 0.36, tint(leaf, -12));
      w.ball(0.05, 0.15, -0.22, 0.32, tint(leaf, 20));
    }
  },

  'pot-plant': {
    size: [0.68, 1.05, 0.68],
    about: 'Terracotta pot with leafy indoor plant. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const pot = options.color ?? '#c05621';
      const leaf = pick(w, seed, 1, ['#2f855a', '#38a169', '#48bb78']);

      w.cylinder(0, 0, 0, 0.16, 0.34, pot, { radiusTop: 0.22 });
      w.cylinder(0, 0.3, 0, 0.24, 0.06, tint(pot, -15));
      w.cylinder(0, 0.32, 0, 0.19, 0.03, '#4a3525', NO_OUTLINE);
      for (let i = 0; i < 6; i++) {
        const ry = (i * Math.PI) / 3;
        w.group(0, 0.34, 0, ry, (g) => {
          g.box(0.1, 0, 0, 0.08, 0.52 + (i % 2) * 0.14, 0.14, i % 2 ? leaf : tint(leaf, 18), { rz: -0.28, outline: false });
        });
      }
    }
  },

  fence: {
    size: [2.4, 1.15, 0.18],
    about: 'Painted picket fence section with posts and rails. Options: color, seed.',
    build(w, options = {}) {
      const col = options.color ?? '#f7fafc';
      const post = tint(col, -18);

      for (const px of [-1.05, 1.05]) {
        w.box(px, 0, 0, 0.14, 1.05, 0.14, post);
        w.ball(px, 1.04, 0, 0.05, post, NO_OUTLINE);
      }
      w.box(0, 0.3, 0, 2.1, 0.08, 0.06, post, NO_OUTLINE);
      w.box(0, 0.78, 0, 2.1, 0.08, 0.06, post, NO_OUTLINE);
      for (let i = -2; i <= 2; i++) {
        w.box(i * 0.38, 0.04, 0.04, 0.14, 0.96, 0.04, col, NO_OUTLINE);
      }
    }
  },

  'street-lamp': {
    size: [1.3, 4.4, 0.5],
    about: 'Roadside street lamp post with curved arm and lantern. Options: color, seed, lit.',
    build(w, options = {}) {
      const pole = options.color ?? '#374151';
      const lit = Boolean(options.lit);

      w.cylinder(0, 0, 0, 0.16, 0.35, pole);
      w.cylinder(0, 0.35, 0, 0.08, 3.65, pole);
      w.box(0.24, 3.95, 0, 0.62, 0.08, 0.08, pole, { rz: 0.18 });
      w.box(0.46, 3.94, 0, 0.34, 0.12, 0.24, tint(pole, 18));
      w.box(0.46, 3.88, 0, 0.26, 0.06, 0.18, lit ? '#fff3b0' : '#cbd5e0', {
        outline: false,
        glow: lit ? 1.6 : 0
      });
      if (lit) w.lamp(0.46, 3.7, 0, { color: '#ffd98e', power: 2.8, reach: 8 });
    }
  },

  'power-pole': {
    size: [1.4, 5.8, 0.56],
    about: 'Concrete utility pole with cross-arm, insulators, and junction box. Options: color, seed.',
    build(w, options = {}) {
      const concrete = options.color ?? '#9ca3af';

      w.cylinder(0, 0, 0, 0.17, 5.7, concrete, { radiusTop: 0.11 });
      w.box(0, 5.15, 0, 1.32, 0.1, 0.1, '#4b5563');
      for (const ix of [-0.52, 0, 0.52]) {
        w.cylinder(ix, 5.25, 0, 0.05, 0.12, '#e2e8f0', NO_OUTLINE);
      }
      w.box(0, 3.3, 0.18, 0.36, 0.48, 0.22, '#64748b');
    }
  },

  road: {
    size: [5.4, 0.12, 8.0],
    about: 'Asphalt road strip with raised kerbs and dashed centre line. Options: color, seed.',
    build(w, options = {}) {
      const asphalt = options.color ?? '#3b424c';

      w.box(0, 0, 0, 4.8, 0.012, 8.0, asphalt, NO_SHADOW);
      w.box(-2.55, 0, 0, 0.3, 0.12, 8.0, '#94a3b8');
      w.box(2.55, 0, 0, 0.3, 0.12, 8.0, '#94a3b8');
      for (let i = -3; i <= 3; i += 2) {
        w.box(0, 0.014, i * 1.0, 0.14, 0.01, 1.1, '#f8fafc', NO_SHADOW);
      }
    }
  },

  sidewalk: {
    size: [2.4, 0.14, 8.0],
    about: 'Paved pedestrian sidewalk strip with kerb edge and paving joints. Options: color, seed.',
    build(w, options = {}) {
      const stone = options.color ?? '#cbd5e1';

      w.box(-0.08, 0, 0, 2.22, 0.02, 8.0, stone, NO_SHADOW);
      w.box(1.1, 0, 0, 0.18, 0.05, 8.0, tint(stone, -24));
      for (let i = -3; i <= 3; i++) {
        w.box(-0.08, 0.022, i * 1.1, 2.15, 0.01, 0.04, tint(stone, -30), NO_SHADOW);
      }
    }
  },

  motorbike: {
    size: [0.75, 1.12, 1.85],
    about: 'Indonesian commuter motorbike with front fairing, seat, and headlight. Options: color, seed, lit.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const body = options.color ?? pick(w, seed, 1, ['#dc2626', '#2563eb', '#1f2937', '#f8fafc']);
      const lit = Boolean(options.lit);

      wheel(w, 0, 0.24, 0.56, 0.24, 0.1, '#1f2937', '#cbd5e0');
      wheel(w, 0, 0.24, -0.58, 0.24, 0.11, '#1f2937', '#cbd5e0');
      w.box(0, 0.22, -0.05, 0.3, 0.22, 0.9, '#374151');
      w.box(0, 0.36, -0.35, 0.36, 0.34, 0.72, body);
      w.box(0, 0.68, -0.28, 0.32, 0.12, 0.68, '#1e293b');
      w.box(0, 0.32, 0.38, 0.38, 0.56, 0.24, body, { rx: -0.2 });
      w.box(0, 0.88, 0.36, 0.64, 0.06, 0.08, '#475569');
      w.box(0, 0.78, 0.5, 0.16, 0.14, 0.1, lit ? '#fef08a' : '#e2e8f0', {
        outline: false,
        glow: lit ? 1.4 : 0
      });
      w.box(-0.26, 0.94, 0.34, 0.1, 0.12, 0.04, '#1e293b', NO_OUTLINE);
      w.box(0.26, 0.94, 0.34, 0.1, 0.12, 0.04, '#1e293b', NO_OUTLINE);
      w.cylinder(0.2, 0.22, -0.42, 0.05, 0.55, '#94a3b8', { rx: Math.PI / 2, outline: false });
    }
  },

  bicycle: {
    size: [0.62, 1.05, 1.75],
    about: 'City bicycle with diamond frame, saddle, handlebars, and basket. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const frame = options.color ?? pick(w, seed, 1, ['#0d9488', '#e11d48', '#2563eb', '#d97706']);

      wheel(w, 0, 0.32, 0.52, 0.32, 0.06, '#1f2937', '#cbd5e0');
      wheel(w, 0, 0.32, -0.52, 0.32, 0.06, '#1f2937', '#cbd5e0');
      w.cylinder(0, 0.32, -0.1, 0.03, 0.52, frame);
      w.box(0, 0.68, -0.02, 0.05, 0.05, 0.58, frame);
      w.box(0, 0.48, 0.14, 0.05, 0.05, 0.56, frame, { rx: 0.48 });
      w.cylinder(0, 0.32, 0.5, 0.03, 0.58, frame, { rx: -0.2 });
      w.box(0, 0.84, -0.16, 0.16, 0.06, 0.24, '#27272a');
      w.box(0, 0.92, 0.36, 0.54, 0.04, 0.06, '#64748b');
      w.box(0, 0.68, 0.56, 0.28, 0.2, 0.22, '#92400e', NO_OUTLINE);
    }
  },

  car: {
    size: [1.85, 1.48, 3.85],
    about: 'Compact city hatchback with cabin glass, bumpers, and lights. Options: color, seed, lit.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const paint = options.color ?? pick(w, seed, 1, ['#e2e8f0', '#334155', '#dc2626', '#2563eb', '#475569']);
      const lit = Boolean(options.lit);

      wheel(w, -0.82, 0.28, 1.15, 0.28, 0.18, '#1e293b', '#cbd5e0');
      wheel(w, 0.66, 0.28, 1.15, 0.28, 0.18, '#1e293b', '#cbd5e0');
      wheel(w, -0.82, 0.28, -1.15, 0.28, 0.18, '#1e293b', '#cbd5e0');
      wheel(w, 0.66, 0.28, -1.15, 0.28, 0.18, '#1e293b', '#cbd5e0');
      w.box(0, 0.26, 0, 1.78, 0.62, 3.7, paint);
      w.box(0, 0.88, -0.25, 1.54, 0.54, 1.98, paint);
      w.box(0, 0.92, -0.25, 1.58, 0.4, 1.65, '#7dd3fc', NO_OUTLINE);
      w.box(0, 0.92, 0.76, 1.38, 0.38, 0.06, '#bae6fd', NO_OUTLINE);
      w.box(0, 0.22, 1.84, 1.74, 0.16, 0.1, '#1e293b', NO_OUTLINE);
      w.box(0, 0.22, -1.84, 1.74, 0.16, 0.1, '#1e293b', NO_OUTLINE);
      for (const hx of [-0.62, 0.62]) {
        w.box(hx, 0.52, 1.86, 0.28, 0.14, 0.05, lit ? '#fef08a' : '#f1f5f9', {
          outline: false,
          glow: lit ? 1.4 : 0
        });
        w.box(hx, 0.54, -1.86, 0.28, 0.14, 0.05, '#ef4444', { outline: false, glow: lit ? 0.7 : 0 });
      }
    }
  },

  angkot: {
    size: [1.75, 1.92, 3.95],
    about: 'Indonesian angkot minibus with boxy cabin, destination sign, and stripe. Options: color, seed, lit, signText.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const paint = options.color ?? pick(w, seed, 1, ['#0284c7', '#16a34a', '#d97706', '#dc2626']);
      const lit = Boolean(options.lit);
      const signText = options.signText ?? '05';

      wheel(w, -0.78, 0.28, 1.18, 0.28, 0.18, '#1e293b', '#cbd5e0');
      wheel(w, 0.62, 0.28, 1.18, 0.28, 0.18, '#1e293b', '#cbd5e0');
      wheel(w, -0.78, 0.28, -1.18, 0.28, 0.18, '#1e293b', '#cbd5e0');
      wheel(w, 0.62, 0.28, -1.18, 0.28, 0.18, '#1e293b', '#cbd5e0');
      w.box(0, 0.28, 0, 1.66, 1.48, 3.78, paint);
      w.box(0, 0.72, 0, 1.69, 0.16, 3.8, '#facc15', NO_OUTLINE);
      w.box(0, 1.05, 1.88, 1.48, 0.56, 0.06, '#bae6fd', NO_OUTLINE);
      w.box(0, 1.05, -0.15, 1.69, 0.52, 2.9, '#7dd3fc', NO_OUTLINE);
      w.box(0, 0.26, 1.88, 1.68, 0.16, 0.1, '#1e293b', NO_OUTLINE);
      w.sign(0, 1.64, 1.91, 0.7, 0.24, makeTextPaint(signText, '#1e293b', '#facc15', '#ffffff'));
      for (const hx of [-0.56, 0.56]) {
        w.box(hx, 0.48, 1.9, 0.24, 0.14, 0.04, lit ? '#fef08a' : '#f1f5f9', {
          outline: false,
          glow: lit ? 1.4 : 0
        });
      }
    }
  },

  'bus-stop': {
    size: [3.2, 2.55, 1.35],
    about: 'Covered bus shelter with bench, back panel, and route sign. Options: color, seed, signText, lit.',
    build(w, options = {}) {
      const frame = options.color ?? '#334155';
      const lit = Boolean(options.lit);
      const signText = options.signText ?? 'HALTE';

      w.box(0, 0, 0, 3.1, 0.08, 1.25, '#94a3b8');
      for (const px of [-1.38, 0, 1.38]) {
        w.box(px, 0.08, -0.5, 0.1, 2.28, 0.1, frame);
      }
      w.box(0, 0.25, -0.46, 2.66, 1.85, 0.04, '#cbd5e1', NO_OUTLINE);
      w.box(0, 2.36, 0.05, 3.18, 0.12, 1.32, tint(frame, 18));
      w.box(0, 0.08, -0.18, 2.1, 0.36, 0.42, '#64748b');
      w.box(0, 0.42, -0.18, 2.16, 0.04, 0.46, '#d97706', NO_OUTLINE);
      w.sign(0, 2.18, 0.68, 1.3, 0.3, makeTextPaint(signText, '#1d4ed8', '#ffffff', '#facc15'));
      if (lit) w.lamp(0, 2.25, 0.15, { color: '#ffe4a0', power: 2.0, reach: 5 });
    }
  },

  bench: {
    size: [1.6, 0.82, 0.58],
    about: 'Park or porch bench with slatted seat and backrest. Options: color, seed.',
    build(w, options = {}) {
      const wood = options.color ?? '#a16207';

      for (const lx of [-0.66, 0.66]) {
        w.box(lx, 0, 0, 0.08, 0.42, 0.5, '#334155');
        w.box(lx, 0.42, -0.22, 0.08, 0.4, 0.07, '#334155');
      }
      w.box(0, 0.42, 0.04, 1.58, 0.04, 0.46, wood);
      w.box(0, 0.58, -0.18, 1.58, 0.22, 0.05, tint(wood, 14));
    }
  },

  'plastic-chair': {
    size: [0.52, 0.82, 0.52],
    about: 'Stackable Indonesian plastic monobloc chair, seat 0.45 m high. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const col = options.color ?? pick(w, seed, 1, ['#dc2626', '#2563eb', '#16a34a', '#f8fafc']);

      for (const lx of [-0.19, 0.19]) {
        for (const lz of [-0.19, 0.19]) {
          w.box(lx, 0, lz, 0.05, 0.42, 0.05, col);
        }
      }
      w.box(0, 0.42, 0, 0.46, 0.04, 0.44, col);
      w.box(0, 0.46, -0.2, 0.44, 0.36, 0.05, col);
      w.box(-0.22, 0.46, -0.02, 0.05, 0.18, 0.36, col, NO_OUTLINE);
      w.box(0.22, 0.46, -0.02, 0.05, 0.18, 0.36, col, NO_OUTLINE);
    }
  },

  table: {
    size: [1.4, 0.76, 0.85],
    about: 'Dining or warung table with four legs and apron. Options: color, seed.',
    build(w, options = {}) {
      const wood = options.color ?? '#92400e';

      for (const lx of [-0.6, 0.6]) {
        for (const lz of [-0.34, 0.34]) {
          w.box(lx, 0, lz, 0.07, 0.71, 0.07, tint(wood, -15));
        }
      }
      w.box(0, 0.61, 0, 1.24, 0.1, 0.7, tint(wood, -10), NO_OUTLINE);
      w.box(0, 0.71, 0, 1.4, 0.05, 0.85, wood);
    }
  },

  desk: {
    size: [1.35, 0.74, 0.7],
    about: 'Work desk with drawer pedestal, 0.74 m high. Options: color, seed.',
    build(w, options = {}) {
      const wood = options.color ?? '#b45309';

      w.box(-0.58, 0, 0, 0.06, 0.7, 0.64, tint(wood, -15));
      w.box(0.42, 0, 0, 0.42, 0.7, 0.64, tint(wood, -10));
      w.box(0.42, 0.12, 0.33, 0.36, 0.22, 0.02, tint(wood, 12), NO_OUTLINE);
      w.box(0.42, 0.4, 0.33, 0.36, 0.22, 0.02, tint(wood, 12), NO_OUTLINE);
      w.box(-0.15, 0.32, -0.28, 0.82, 0.38, 0.04, tint(wood, -20), NO_OUTLINE);
      w.box(0, 0.7, 0, 1.35, 0.04, 0.7, wood);
    }
  },

  'office-chair': {
    size: [0.62, 1.02, 0.62],
    about: 'Swivel office chair with 5-star base and padded seat at 0.46 m. Options: color, seed.',
    build(w, options = {}) {
      const fabric = options.color ?? '#1e293b';

      w.cylinder(0, 0.06, 0, 0.04, 0.36, '#475569');
      for (let i = 0; i < 5; i++) {
        w.group(0, 0, 0, (i * Math.PI * 2) / 5, (g) => {
          g.box(0.14, 0.02, 0, 0.26, 0.05, 0.05, '#334155', NO_OUTLINE);
        });
      }
      w.box(0, 0.42, 0, 0.48, 0.06, 0.46, fabric);
      w.box(0, 0.48, -0.2, 0.1, 0.34, 0.06, '#475569', NO_OUTLINE);
      w.box(0, 0.6, -0.18, 0.44, 0.4, 0.07, fabric);
      w.box(-0.24, 0.48, 0, 0.05, 0.16, 0.3, '#334155', NO_OUTLINE);
      w.box(0.24, 0.48, 0, 0.05, 0.16, 0.3, '#334155', NO_OUTLINE);
    }
  },

  bed: {
    size: [1.45, 0.92, 2.05],
    about: 'Bed frame with headboard, mattress, blanket, and pillows. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const blanket = options.color ?? pick(w, seed, 1, ['#3b82f6', '#10b981', '#e11d48', '#8b5cf6']);

      w.box(0, 0, 0, 1.44, 0.24, 2.02, '#78350f');
      w.box(0, 0.24, -0.96, 1.44, 0.68, 0.08, '#92400e');
      w.box(0, 0.24, 0.04, 1.34, 0.2, 1.88, '#f8fafc');
      w.box(0, 0.445, 0.34, 1.36, 0.04, 1.26, blanket, NO_OUTLINE);
      w.box(-0.34, 0.445, -0.64, 0.52, 0.1, 0.34, '#f1f5f9', NO_OUTLINE);
      w.box(0.34, 0.445, -0.64, 0.52, 0.1, 0.34, '#f1f5f9', NO_OUTLINE);
    }
  },

  wardrobe: {
    size: [1.15, 1.95, 0.58],
    about: 'Tall two-door wooden wardrobe with plinth and handles. Options: color, seed.',
    build(w, options = {}) {
      const wood = options.color ?? '#78350f';

      w.box(0, 0, 0, 1.1, 0.08, 0.54, tint(wood, -20));
      w.box(0, 0.08, 0, 1.12, 1.8, 0.54, wood);
      w.box(0, 1.88, 0, 1.15, 0.07, 0.58, tint(wood, -12));
      w.box(-0.27, 0.14, 0.28, 0.5, 1.68, 0.02, tint(wood, 12), NO_OUTLINE);
      w.box(0.27, 0.14, 0.28, 0.5, 1.68, 0.02, tint(wood, 12), NO_OUTLINE);
      w.box(-0.07, 0.92, 0.3, 0.03, 0.14, 0.03, '#e2e8f0', NO_OUTLINE);
      w.box(0.07, 0.92, 0.3, 0.03, 0.14, 0.03, '#e2e8f0', NO_OUTLINE);
    }
  },

  shelf: {
    size: [1.05, 1.75, 0.38],
    about: 'Open shelving unit stocked with books or jars. Options: color, seed, contents (books | jars).',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const wood = options.color ?? '#854d0e';
      const contents = options.contents ?? 'books';

      w.box(-0.48, 0, 0, 0.05, 1.74, 0.36, wood);
      w.box(0.48, 0, 0, 0.05, 1.74, 0.36, wood);
      w.box(0, 0, -0.16, 0.96, 1.74, 0.03, tint(wood, -18), NO_OUTLINE);
      const colors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed'];
      for (let s = 0; s < 4; s++) {
        const sy = 0.06 + s * 0.52;
        w.box(0, sy, 0, 0.94, 0.04, 0.34, tint(wood, 10));
        if (s < 3) {
          for (let i = 0; i < 4; i++) {
            const c = colors[(s + i + Math.floor(rndVal(w, seed, i + s) * 5)) % colors.length];
            const x = -0.32 + i * 0.2;
            if (contents === 'jars') {
              w.cylinder(x, sy + 0.04, 0.02, 0.06, 0.2, c, NO_OUTLINE);
              w.cylinder(x, sy + 0.24, 0.02, 0.05, 0.03, '#e2e8f0', NO_OUTLINE);
            } else {
              w.box(x, sy + 0.04, 0.02, 0.09, 0.24 + (i % 2) * 0.05, 0.22, c, NO_OUTLINE);
            }
          }
        }
      }
    }
  },

  sofa: {
    size: [1.85, 0.84, 0.86],
    about: 'Two-seater upholstered sofa with cushions and wooden legs. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const fabric = options.color ?? pick(w, seed, 1, ['#475569', '#0f766e', '#9a3412', '#1d4ed8']);

      for (const lx of [-0.78, 0.78]) {
        for (const lz of [-0.34, 0.34]) {
          w.cylinder(lx, 0, lz, 0.04, 0.12, '#78350f', NO_OUTLINE);
        }
      }
      w.box(0, 0.12, 0, 1.82, 0.22, 0.82, tint(fabric, -16));
      w.box(-0.38, 0.34, 0.06, 0.72, 0.11, 0.64, tint(fabric, 12));
      w.box(0.38, 0.34, 0.06, 0.72, 0.11, 0.64, tint(fabric, 12));
      w.box(0, 0.34, -0.3, 1.56, 0.48, 0.22, fabric);
      w.box(-0.8, 0.34, 0, 0.2, 0.32, 0.82, fabric);
      w.box(0.8, 0.34, 0, 0.2, 0.32, 0.82, fabric);
    }
  },

  tv: {
    size: [1.18, 0.78, 0.24],
    about: 'Flat-screen television on central stand. Options: color, seed, lit, screenPaint.',
    build(w, options = {}) {
      const frame = options.color ?? '#1e293b';
      const lit = Boolean(options.lit);

      w.box(0, 0, 0, 0.44, 0.03, 0.22, frame);
      w.box(0, 0.03, -0.02, 0.12, 0.12, 0.06, frame);
      w.box(0, 0.12, 0, 1.16, 0.65, 0.06, frame);
      if (typeof options.screenPaint === 'function') {
        w.sign(0, 0.15, 0.04, 1.08, 0.57, options.screenPaint, NO_OUTLINE);
      } else {
        w.box(0, 0.15, 0.035, 1.08, 0.58, 0.02, lit ? '#93c5fd' : '#0f172a', {
          outline: false,
          glow: lit ? 1.1 : 0
        });
      }
    }
  },

  laptop: {
    size: [0.36, 0.25, 0.26],
    about: 'Open laptop with keyboard deck and angled screen. Options: color, seed, screenPaint.',
    build(w, options = {}) {
      const body = options.color ?? '#94a3b8';

      w.box(0, 0, 0.02, 0.35, 0.018, 0.23, body);
      w.box(0, 0.019, 0.01, 0.29, 0.006, 0.12, '#334155', NO_OUTLINE);
      w.group(0, 0.018, -0.09, -0.22, (g) => {
        g.box(0, 0, 0, 0.35, 0.22, 0.014, body);
        if (typeof options.screenPaint === 'function') {
          g.sign(0, 0.02, 0.012, 0.31, 0.18, options.screenPaint, NO_OUTLINE);
        } else {
          g.box(0, 0.02, 0.01, 0.31, 0.18, 0.006, '#60a5fa', { outline: false, glow: 0.9 });
        }
      });
    }
  },

  phone: {
    size: [0.09, 0.02, 0.17],
    about: 'Chunky smartphone lying flat with screen and camera bump. Options: color, seed, lit.',
    build(w, options = {}) {
      const body = options.color ?? '#1e293b';
      const lit = options.lit ?? true;

      w.box(0, 0, 0, 0.085, 0.012, 0.165, body);
      w.box(0, 0.013, 0, 0.075, 0.004, 0.15, lit ? '#7dd3fc' : '#0f172a', {
        outline: false,
        glow: lit ? 0.8 : 0
      });
    }
  },

  computer: {
    size: [0.82, 0.52, 0.48],
    about: 'Desktop computer with monitor, tower, keyboard, and mouse. Options: color, seed, lit.',
    build(w, options = {}) {
      const col = options.color ?? '#334155';
      const lit = options.lit ?? true;

      w.box(-0.14, 0, -0.08, 0.2, 0.03, 0.16, col);
      w.box(-0.14, 0.03, -0.1, 0.06, 0.1, 0.04, col);
      w.box(-0.14, 0.12, -0.08, 0.5, 0.38, 0.05, col);
      w.box(-0.14, 0.14, -0.05, 0.45, 0.33, 0.02, lit ? '#93c5fd' : '#0f172a', {
        outline: false,
        glow: lit ? 0.9 : 0
      });
      w.box(0.28, 0, -0.06, 0.2, 0.44, 0.36, tint(col, -12));
      w.box(-0.14, 0, 0.14, 0.38, 0.02, 0.14, tint(col, 25), NO_OUTLINE);
      w.box(0.12, 0, 0.14, 0.07, 0.025, 0.1, tint(col, 25), NO_OUTLINE);
    }
  },

  'lamp-desk': {
    size: [0.24, 0.44, 0.34],
    about: 'Articulated desk lamp with round base and cone shade. Options: color, seed, lit.',
    build(w, options = {}) {
      const col = options.color ?? '#dc2626';
      const lit = Boolean(options.lit);

      w.cylinder(0, 0, -0.04, 0.09, 0.03, col);
      w.box(0, 0.03, -0.04, 0.03, 0.24, 0.03, '#64748b', { rx: -0.25 });
      w.box(0, 0.24, 0.02, 0.03, 0.18, 0.03, '#64748b', { rx: 0.45 });
      w.cone(0, 0.3, 0.06, 0.08, 0.12, col, { rx: 0.35 });
      w.ball(0, 0.27, 0.06, 0.035, lit ? '#fef08a' : '#e2e8f0', { outline: false, glow: lit ? 1.5 : 0 });
      if (lit) w.lamp(0, 0.24, 0.06, { color: '#ffe599', power: 1.4, reach: 2.5 });
    }
  },

  'lamp-hang': {
    size: [0.38, 0.85, 0.38],
    about: 'Pendant hanging lamp with cord, dome shade, and bulb. Options: color, seed, lit.',
    build(w, options = {}) {
      const col = options.color ?? '#f59e0b';
      const lit = Boolean(options.lit);

      w.cylinder(0, 0.78, 0, 0.06, 0.04, '#334155', NO_OUTLINE);
      w.cylinder(0, 0.28, 0, 0.015, 0.52, '#1e293b', NO_OUTLINE);
      w.cone(0, 0.08, 0, 0.18, 0.2, col);
      w.ball(0, 0.02, 0, 0.05, lit ? '#fef08a' : '#f1f5f9', { outline: false, glow: lit ? 1.6 : 0 });
      if (lit) w.lamp(0, 0.02, 0, { color: '#ffe599', power: 2.2, reach: 5 });
    }
  },

  'coffee-glass': {
    size: [0.1, 0.14, 0.1],
    about: 'Glass mug of Indonesian black coffee with saucer. Options: color, seed.',
    build(w, options = {}) {
      const saucer = options.color ?? '#e2e8f0';

      w.cylinder(0, 0, 0, 0.048, 0.015, saucer);
      w.cylinder(0, 0.015, 0, 0.036, 0.11, '#dbeafe');
      w.cylinder(0, 0.025, 0, 0.031, 0.085, '#3e2723', NO_OUTLINE);
      w.box(0.04, 0.04, 0, 0.02, 0.06, 0.018, '#dbeafe', NO_OUTLINE);
    }
  },

  plate: {
    size: [0.28, 0.04, 0.28],
    about: 'Ceramic dinner plate with raised rim. Options: color, seed.',
    build(w, options = {}) {
      const col = options.color ?? '#f8fafc';

      w.cylinder(0, 0, 0, 0.13, 0.024, col);
      w.cylinder(0, 0.025, 0, 0.095, 0.008, tint(col, -12), NO_OUTLINE);
    }
  },

  crate: {
    size: [0.58, 0.44, 0.46],
    about: 'Slatted wooden or plastic market crate. Options: color, seed.',
    build(w, options = {}) {
      const wood = options.color ?? '#d97706';

      w.box(0, 0, 0, 0.56, 0.04, 0.44, tint(wood, -15));
      for (const cx of [-0.25, 0.25]) {
        for (const cz of [-0.19, 0.19]) {
          w.box(cx, 0.04, cz, 0.05, 0.38, 0.05, tint(wood, -20));
        }
      }
      for (const sy of [0.1, 0.24, 0.36]) {
        w.box(0, sy, 0.21, 0.56, 0.06, 0.02, wood, NO_OUTLINE);
        w.box(0, sy, -0.21, 0.56, 0.06, 0.02, wood, NO_OUTLINE);
      }
    }
  },

  'box-stack': {
    size: [0.78, 0.88, 0.68],
    about: 'Stack of three cardboard delivery boxes with tape strips. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const card = options.color ?? '#c89d6c';
      const skew = range(w, seed, 1, -0.18, 0.18);

      w.box(0, 0, 0, 0.66, 0.34, 0.56, card);
      w.box(0.03, 0.34, -0.02, 0.52, 0.28, 0.46, tint(card, 12), { ry: skew });
      w.box(-0.02, 0.62, 0.02, 0.38, 0.24, 0.34, tint(card, -10), { ry: -skew * 1.4 });
      w.box(-0.02, 0.865, 0.02, 0.38, 0.01, 0.07, '#e2e8f0', { ry: -skew * 1.4, outline: false });
    }
  },

  'paper-stack': {
    size: [0.26, 0.09, 0.34],
    about: 'Slightly skewed stack of office paper sheets. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const paper = options.color ?? '#f8fafc';
      const r = range(w, seed, 1, -0.14, 0.14);

      w.box(0, 0, 0, 0.22, 0.03, 0.3, tint(paper, -10));
      w.box(0, 0.03, 0, 0.22, 0.03, 0.3, paper, { ry: r });
      w.box(0, 0.06, 0, 0.22, 0.025, 0.3, tint(paper, 5), { ry: -r * 0.8, outline: false });
    }
  },

  'trash-bin': {
    size: [0.42, 0.68, 0.42],
    about: 'Lidded street or office trash bin. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const col = options.color ?? pick(w, seed, 1, ['#16a34a', '#2563eb', '#475569']);

      w.cylinder(0, 0, 0, 0.16, 0.56, col, { radiusTop: 0.19 });
      w.cylinder(0, 0.56, 0, 0.2, 0.07, tint(col, -18));
      w.box(0, 0.63, 0, 0.12, 0.04, 0.04, tint(col, -25), NO_OUTLINE);
    }
  },

  bag: {
    size: [0.38, 0.46, 0.24],
    about: 'Chunky backpack with front pocket and top handle. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const col = options.color ?? pick(w, seed, 1, ['#1e3a8a', '#991b1b', '#065f46', '#334155']);

      w.box(0, 0, -0.02, 0.34, 0.4, 0.18, col);
      w.box(0, 0.04, 0.08, 0.26, 0.22, 0.06, tint(col, 16), NO_OUTLINE);
      w.box(0, 0.4, -0.02, 0.12, 0.05, 0.04, tint(col, -20), NO_OUTLINE);
    }
  },

  clock: {
    size: [0.46, 0.46, 0.12],
    about: 'Round wall clock with hour and minute hands. Options: color, seed, time.',
    build(w, options = {}) {
      const rim = options.color ?? '#334155';
      const hrs = parseClockHours(options.time);
      const hourAngle = -((hrs % 12) / 12) * Math.PI * 2;
      const minAngle = -((hrs % 1) * Math.PI * 2);

      w.cylinder(0, 0.22, 0, 0.21, 0.05, rim, { rx: Math.PI / 2 });
      w.cylinder(0, 0.22, 0.026, 0.17, 0.02, '#f8fafc', { rx: Math.PI / 2, outline: false });
      w.group(0, 0.22, 0.04, 0, (g) => {
        g.box(0, 0, 0, 0.022, 0.1, 0.015, '#1e293b', { rz: hourAngle, outline: false });
        g.box(0, 0, 0.01, 0.016, 0.14, 0.015, '#ef4444', { rz: minAngle, outline: false });
      });
    }
  },

  whiteboard: {
    size: [1.5, 1.05, 0.18],
    about: 'Wall-mounted whiteboard with frame, marker tray, and markers. Options: color, seed, paint.',
    build(w, options = {}) {
      const frame = options.color ?? '#94a3b8';

      w.box(0, 0.04, 0, 1.48, 0.98, 0.04, frame);
      if (typeof options.paint === 'function') {
        w.sign(0, 0.08, 0.03, 1.38, 0.88, options.paint, NO_OUTLINE);
      } else {
        w.box(0, 0.08, 0.025, 1.38, 0.88, 0.02, '#f8fafc', NO_OUTLINE);
      }
      w.box(0, 0, 0.045, 1.48, 0.04, 0.07, tint(frame, -20));
      w.cylinder(-0.2, 0.04, 0.05, 0.012, 0.12, '#dc2626', { rz: Math.PI / 2, outline: false });
      w.cylinder(0.1, 0.04, 0.05, 0.012, 0.12, '#2563eb', { rz: Math.PI / 2, outline: false });
    }
  },

  poster: {
    size: [0.74, 1.02, 0.05],
    about: 'Framed wall poster with customisable painted art. Options: color, seed, paint.',
    build(w, options = {}) {
      const frame = options.color ?? '#334155';
      const paint = typeof options.paint === 'function' ? options.paint : makeTextPaint('FILM', '#fef3c7', '#b91c1c', '#d97706');

      w.box(0, 0, 0, 0.72, 1.0, 0.03, frame);
      w.sign(0, 0.04, 0.02, 0.64, 0.92, paint, NO_OUTLINE);
    }
  },

  rug: {
    size: [2.2, 0.025, 1.5],
    about: 'Woven floor rug with contrasting border. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const col = options.color ?? pick(w, seed, 1, ['#991b1b', '#1e40af', '#065f46', '#92400e']);

      w.box(0, 0, 0, 2.2, 0.014, 1.5, col, NO_SHADOW);
      w.box(0, 0.015, 0, 1.85, 0.008, 1.18, tint(col, 32), NO_SHADOW);
    }
  },

  river: {
    size: [4.8, 0.4, 10.0],
    about: 'Sunken river channel with sloped banks and water surface (extends below y = 0). Options: color, seed.',
    build(w, options = {}) {
      const water = options.color ?? '#2b7a9b';

      w.box(0, -0.34, 0, 3.8, 0.08, 10.0, '#6b5e4c', NO_SHADOW);
      w.box(0, -0.24, 0, 3.6, 0.14, 10.0, water, NO_SHADOW);
      w.box(-2.05, -0.24, 0, 0.7, 0.36, 10.0, '#5a7d4c', { rz: -0.3, shadow: false });
      w.box(2.05, -0.24, 0, 0.7, 0.36, 10.0, '#5a7d4c', { rz: 0.3, shadow: false });
    }
  },

  bridge: {
    size: [3.2, 1.25, 5.4],
    about: 'Small arched bridge with side railings and posts. Options: color, seed.',
    build(w, options = {}) {
      const stone = options.color ?? '#94a3b8';
      const rail = tint(stone, -25);

      w.box(0, 0.42, 0, 3.0, 0.18, 2.4, stone);
      w.box(0, 0.21, 1.85, 3.0, 0.18, 1.65, stone, { rx: 0.25 });
      w.box(0, 0.21, -1.85, 3.0, 0.18, 1.65, stone, { rx: -0.25 });
      w.box(-1.35, 0, -1.1, 0.24, 0.5, 0.24, rail);
      w.box(1.35, 0, -1.1, 0.24, 0.5, 0.24, rail);
      w.box(-1.35, 0, 1.1, 0.24, 0.5, 0.24, rail);
      w.box(1.35, 0, 1.1, 0.24, 0.5, 0.24, rail);
      w.box(-1.42, 0.6, 0, 0.1, 0.58, 2.4, rail);
      w.box(1.42, 0.6, 0, 0.1, 0.58, 2.4, rail);
    }
  },

  mountain: {
    size: [8.0, 5.5, 7.5],
    about: 'Stylised layered mountain peak with flanking ridges. Options: color, seed.',
    build(w, options = {}) {
      const seed = options.seed ?? 1;
      const rock = options.color ?? pick(w, seed, 1, ['#4f6d5a', '#52657a', '#5c6b57']);

      w.cone(0, 0, 0, 3.2, 5.3, rock);
      w.cone(0, 3.85, 0, 0.92, 1.5, '#e2e8f0', NO_OUTLINE);
      w.cone(-2.1, 0, 0.6, 1.9, 3.1, tint(rock, -14));
      w.cone(2.2, 0, -0.5, 1.7, 2.7, tint(rock, 14));
    }
  },

  'cloud-puff': {
    size: [3.2, 1.4, 1.8],
    about: 'Fluffy stylised cloud cluster built from soft spheres. Options: color, seed.',
    build(w, options = {}) {
      const cloud = options.color ?? '#f8fafc';

      w.ball(0, 0.1, 0, 0.65, cloud, NO_SHADOW);
      w.ball(-0.72, 0.04, 0.08, 0.48, cloud, NO_SHADOW);
      w.ball(0.75, 0.06, -0.05, 0.5, cloud, NO_SHADOW);
      w.ball(-0.28, 0.35, -0.1, 0.52, cloud, NO_SHADOW);
      w.ball(0.32, 0.32, 0.12, 0.46, cloud, NO_SHADOW);
    }
  }
};

export const PROP_NAMES = Object.keys(PROPS);

export function buildProp(w, name, options = {}) {
  const entry = PROPS[name];
  if (!entry) {
    throw new Error(`Unknown prop "${name}". Valid props: ${PROP_NAMES.join(', ')}`);
  }
  return entry.build(w, options);
}
