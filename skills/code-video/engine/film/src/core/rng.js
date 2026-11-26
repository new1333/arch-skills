// Seeded randomness and gradient-ish noise. No state: every call is reproducible.
import { lerp } from './math.js';
import { hash } from './math.js';

export { hash };

export const mulberry32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const hash2 = (x, y) => hash(Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + 0x632be5ab);
export const hash3 = (x, y, z) =>
  hash(Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) ^ 0x632be5ab);

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// Value noise in 0..1
export const noise1 = (x) => {
  const i = Math.floor(x), f = x - i;
  return lerp(hash(i), hash(i + 1), fade(f));
};
export const noise2 = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fade(fx), uy = fade(fy);
  const a = lerp(hash2(ix, iy), hash2(ix + 1, iy), ux);
  const b = lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux);
  return lerp(a, b, uy);
};
export const noise3 = (x, y, z) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fade(fx), uy = fade(fy), uz = fade(fz);
  const c000 = hash3(ix, iy, iz), c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz), c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1), c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1), c111 = hash3(ix + 1, iy + 1, iz + 1);
  const x00 = lerp(c000, c100, ux), x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux), x11 = lerp(c011, c111, ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
};
export const fbm2 = (x, y, oct = 3) => {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y);
    n += a;
    x = x * 2.03 + 17.1;
    y = y * 2.01 + 9.7;
    a *= 0.5;
  }
  return s / n;
};
export const fbm3 = (x, y, z, oct = 2) => {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x, y, z);
    n += a;
    x = x * 2.03 + 17.1;
    y = y * 2.01 + 9.7;
    z = z * 2.02 + 5.3;
    a *= 0.5;
  }
  return s / n;
};

// 2D curl of a time-animated noise volume → divergence-free drift, roughly -0.9..0.9
export const curl2 = (out, x, y, z, eps = 0.35) => {
  const a = noise3(x, y + eps, z) - noise3(x, y - eps, z);
  const b = noise3(x + eps, y, z) - noise3(x - eps, y, z);
  out[0] = a / (2 * eps) - 0.5;
  out[1] = -(b / (2 * eps) - 0.5);
  return out;
};

// Human-ish irregular timing: returns an array of `n` cumulative offsets starting at `start`, unit = frames.
export const rhythm = (n, seed, start = 0, mean = 9, jitter = 0.55) => {
  const r = mulberry32(seed);
  const out = [];
  let t = start;
  for (let i = 0; i < n; i++) {
    out.push(t);
    t += mean * (1 - jitter + 2 * jitter * r()) + (r() < 0.07 ? mean * 3.5 : 0);
  }
  return out;
};
