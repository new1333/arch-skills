// Math + time primitives. Everything in the film is a pure function of the frame number.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const remap = (x, a, b, c = 0, d = 1) => c + (d - c) * clamp((x - a) / (b - a));
export const fract = (x) => x - Math.floor(x);
export const mod = (a, n) => ((a % n) + n) % n;

// Progress of a segment that starts at frame `start` and lasts `dur` frames (clamped 0..1).
export const p = (f, start, dur) => clamp((f - start) / dur);
// Eased progress. Exactly 0 before and exactly 1 after, whatever the curve returns at its ends
// (outBack(0) is 5e-17 in floating point, which would leak "invisible" elements into a frame).
export const e = (f, start, dur, ease) => {
  const u = (f - start) / dur;
  return u <= 0 ? 0 : u >= 1 ? 1 : ease(u);
};
// Eased tween between two values.
export const tw = (f, start, dur, ease, a, b) => a + (b - a) * e(f, start, dur, ease);
// 1 inside [a, b), fades over `fade` frames at both ends.
export const gate = (f, a, b, fade = 6) => Math.min(p(f, a, fade), 1 - p(f, b - fade, fade));

// Deterministic hash → [0, 1)
export const hash = (n) => {
  let x = Math.imul(n | 0, 0x27d4eb2d) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
