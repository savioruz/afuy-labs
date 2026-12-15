// Pure motion and layout helpers handed to every scene. Everything here is deterministic.

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, p) => a + (b - a) * p;
/** Progress 0..1 of t between a and b. */
export const seg = (t, a, b) => clamp((t - a) / (b - a || 1e-6));

export const ease = {
  in: (p) => clamp(p) ** 3,
  out: (p) => 1 - (1 - clamp(p)) ** 3,
  inOut: (p) => {
    const x = clamp(p);
    return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
  },
  back: (p) => {
    const x = clamp(p) - 1;
    return 1 + x * x * (2.8 * x + 1.8);
  }
};

/** A seeded generator: rnd(7) returns a function that yields the same 0..1 sequence every time. */
export function rnd(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 1D noise, 0..1. */
export function noise(x) {
  const cell = Math.floor(x);
  const f = x - cell;
  return lerp(rnd(cell)(), rnd(cell + 1)(), f * f * (3 - 2 * f));
}

/** Break text into rows no wider than maxWidth; explicit newlines are kept. */
export function wrapText(text, maxWidth, measure) {
  return String(text)
    .split('\n')
    .flatMap((paragraph) => {
      const rows = [];
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const joined = rows.length ? `${rows.at(-1)} ${word}` : word;
        if (rows.length && measure(joined) <= maxWidth) rows[rows.length - 1] = joined;
        else rows.push(word);
      }
      return rows;
    });
}
