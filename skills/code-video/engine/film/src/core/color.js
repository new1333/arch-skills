// Palette + color helpers. Ink / Bone / Vermilion is the whole system; the rest is semantic.
export const C = {
  ink: '#0a0a0c',
  panel: '#111216',
  panel2: '#17181d',
  panel3: '#1f2026',
  line: '#2a2b33',
  bone: '#f2eee6',
  paper: '#f6f2ea',
  mist: '#9a9ca6', // secondary text on ink
  dim: '#5c5f6a', // tertiary text on ink
  smoke: '#d9d5cc', // secondary text on bone
  ash: '#8a877f', // tertiary text on bone
  red: '#ff4f1f', // vermilion — the accent
  ember: '#ff7a45',
  ember2: '#ffa07a',
  azure: '#5b9cff',
  sky: '#9cc4ff',
  gold: '#ffc857',
  mint: '#3ddc84',
  violet: '#b59cff',
  pink: '#ff6ad5',
};

const parseCache = new Map();
export const rgb = (hex) => {
  let v = parseCache.get(hex);
  if (!v) {
    const h = hex.replace('#', '');
    v = h.length === 3 ? [1, 3, 5].map((i) => parseInt(h[i] + h[i], 16)) : [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    parseCache.set(hex, v);
  }
  return v;
};
export const rgba = (hex, a) => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a < 0 ? 0 : a > 1 ? 1 : +a.toFixed(4)})`;
};
export const mix = (h1, h2, t) => {
  const a = rgb(h1), b = rgb(h2);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
};
// Shaded ramp for particle colors: precompute strings once.
export const ramp = (h1, h2, n = 32) => Array.from({ length: n }, (_, i) => mix(h1, h2, i / (n - 1)));
