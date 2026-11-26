// S02.6 — 06 generate (4 s). Seven thousand points and no mesh: a scattered shell gathers into a sphere,
// rolls into a torus knot, folds into the letter Z and blows apart.
// Underneath: the real spectrum of the code-synthesised soundtrack.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, inQuint } from '../core/ease.js';
import { C, rgba, ramp } from '../core/color.js';
import { fillRR, line } from '../core/canvas.js';
import { txt, width, textPoints, wipeMask, ga } from '../core/text.js';
import { F } from '../core/fonts.js';
import { skillChrome } from './_chrome.js';
import ENV from '../generated/audio-env.json' with { type: 'json' };

const N = 7000, D = 1500, R = 300;
const M1 = 54, M2 = 128, BURST = 198;
const CX = 960, CY = 452;
const TINT = ramp('#5c1808', C.red, 22).concat(ramp(C.red, '#ffece3', 12));
const LINES = [
  [6, 'const pts = sphere(7000)'],
  [M1, 'pts.morph(torusKnot)'],
  [M2, "pts.morph(glyph('Z'))"],
  [BURST, 'pts.burst()'],
];

// ---- target point sets, index-addressed and stateless ----
const SPHERE = new Float32Array(N * 3), KNOT = new Float32Array(N * 3), SCATTER = new Float32Array(N * 3);
let ZSET = null;
for (let i = 0; i < N; i++) {
  const k = i + 0.5, phi = Math.acos(1 - (2 * k) / N), th = Math.PI * (1 + Math.sqrt(5)) * k;
  const r = R * (0.88 + 0.12 * hash(i * 3 + 1));
  SPHERE[i * 3] = r * Math.cos(th) * Math.sin(phi);
  SPHERE[i * 3 + 1] = r * Math.sin(th) * Math.sin(phi);
  SPHERE[i * 3 + 2] = r * Math.cos(phi);
  // a wide shell the cloud gathers from
  const a1 = hash(i * 9 + 2) * TAU, a2 = Math.acos(2 * hash(i * 9 + 4) - 1), rs = 900 + 900 * hash(i * 9 + 6);
  SCATTER[i * 3] = rs * Math.sin(a2) * Math.cos(a1);
  SCATTER[i * 3 + 1] = rs * Math.sin(a2) * Math.sin(a1);
  SCATTER[i * 3 + 2] = rs * Math.cos(a2);
  // torus knot (2,3): centre curve + a random offset inside the tube
  const t = (i / N) * TAU, s = 104, tube = 60 * Math.sqrt(hash(i * 7 + 5)), ang = hash(i * 7 + 3) * TAU;
  const cx = Math.sin(t) + 2 * Math.sin(2 * t), cy = Math.cos(t) - 2 * Math.cos(2 * t), cz = -Math.sin(3 * t);
  const tx = Math.cos(t) + 4 * Math.cos(2 * t), ty = -Math.sin(t) + 4 * Math.sin(2 * t), tz = -3 * Math.cos(3 * t);
  const tm = Math.hypot(tx, ty, tz) || 1, ux = tx / tm, uy = ty / tm, uz = tz / tm;
  // normal = unit tangent × up, binormal = unit tangent × normal (both unit, so the tube radius is exact)
  let nx = uy * 1 - uz * 0, ny = uz * 0 - ux * 1, nz = ux * 0 - uy * 0;
  let m = Math.hypot(nx, ny, nz);
  if (m < 1e-4) { nx = 1; ny = 0; nz = 0; m = 1; }
  nx /= m; ny /= m; nz /= m;
  const bx = uy * nz - uz * ny, by = uz * nx - ux * nz, bz = ux * ny - uy * nx;
  const ox = Math.cos(ang) * nx + Math.sin(ang) * bx, oy = Math.cos(ang) * ny + Math.sin(ang) * by, oz = Math.cos(ang) * nz + Math.sin(ang) * bz;
  KNOT[i * 3] = s * cx + tube * ox;
  KNOT[i * 3 + 1] = s * cy + tube * oy;
  KNOT[i * 3 + 2] = s * cz + tube * oz;
}
// the letter Z, sampled once from the typeface (needs a canvas, so it is built lazily)
const glyph = (ctx) => {
  if (!ZSET) {
    const tp = textPoints('Z', F.enX(940, 62, 900), { step: 7, jitter: 0.85 });
    ZSET = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const j = i % tp.n;
      ZSET[i * 3] = tp.pts[j * 2];
      ZSET[i * 3 + 1] = tp.pts[j * 2 + 1];
      ZSET[i * 3 + 2] = (hash(i * 11 + 7) - 0.5) * 64;
    }
  }
  return ZSET;
};

// soundtrack spectrum: frames × bands, one byte each
const SPEC = Uint8Array.from(atob(ENV.data), (c) => c.charCodeAt(0));
const band = (frame, b) => {
  const o = Math.floor(Math.max(0, frame) / ENV.step) * ENV.bands + b;
  return o < SPEC.length ? SPEC[o] / 255 : 0;
};

export default {
  id: 's02_gen',
  name: '生成',
  en: 'GENERATE',

  fx(f, fx) {
    fx.bloom = 0.95;
    fx.threshold = 0.5;
    // no radial blur here: it would fan the spectrum row out into a stack of copies
    fx.ca = 0.005 * p(f, BURST, 20) * (1 - p(f, 226, 14));
  },
  mb: (f) => (f > BURST - 4 ? 5 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    const Z = glyph(ctx);
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, 760);
    g.addColorStop(0, rgba(C.red, 0.2));
    g.addColorStop(0.5, rgba(C.red, 0.05));
    g.addColorStop(1, rgba(C.red, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // ---- the point cloud ----
    // free spin while it is a knot, then it settles so the Z faces the camera, then a last kick on the burst
    const settle = e(f, M2 + 4, 40, E.io) * (1 - e(f, BURST, 30, E.io));
    const free = -0.7 + 0.011 * f;
    const rest = Math.round(((-0.7 + 0.011 * (M2 + 44)) ) / TAU) * TAU;
    const yaw = lerp(free, rest, settle) + 0.25 * e(f, BURST, 40, E.out);
    const pitch = lerp(-0.3 + 0.1 * Math.sin(f * 0.013), 0, settle);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const burst = e(f, BURST, 36, inQuint);
    // the debris keeps flying until the cut, so the frame is never empty before the next scene
    const fade = 1 - p(f, 236, 12);
    const gather = f < M1 + 60;
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      let x = SPHERE[o], y = SPHERE[o + 1], z = SPHERE[o + 2];
      if (gather) {
        const k = e(f, hash(i * 5 + 1) * 16, 28, E.out);
        if (k < 1) {
          x = lerp(SCATTER[o], x, k);
          y = lerp(SCATTER[o + 1], y, k);
          z = lerp(SCATTER[o + 2], z, k);
        }
      }
      if (f >= M1) {
        const k = e(f, M1 + hash(i * 5 + 9) * 24, 34, E.softIo);
        if (k > 0) {
          // bow outward mid-flight so the swarm swirls instead of sliding
          const bow = Math.sin(k * Math.PI) * 90, rn = 1 / (Math.hypot(x, y, z) || 1);
          x = lerp(SPHERE[o], KNOT[o], k) + SPHERE[o] * rn * bow;
          y = lerp(SPHERE[o + 1], KNOT[o + 1], k) + SPHERE[o + 1] * rn * bow;
          z = lerp(SPHERE[o + 2], KNOT[o + 2], k) + SPHERE[o + 2] * rn * bow;
        }
      }
      if (f >= M2) {
        const k = e(f, M2 + hash(i * 5 + 13) * 24, 38, E.softIo);
        if (k > 0) {
          // bow is in pixels: normalise the knot position to a unit direction first
          const bow = Math.sin(k * Math.PI) * 120, rn = 1 / (Math.hypot(KNOT[o], KNOT[o + 1], KNOT[o + 2]) || 1);
          x = lerp(KNOT[o], Z[o], k) + KNOT[o] * rn * bow;
          y = lerp(KNOT[o + 1], Z[o + 1], k) + KNOT[o + 1] * rn * bow;
          z = lerp(KNOT[o + 2], Z[o + 2], k) + KNOT[o + 2] * rn * bow;
        }
      }
      if (burst > 0) {
        const m = Math.hypot(x, y, z) || 1;
        const run = 1500 * burst * (0.55 + hash(i * 13 + 3) * 0.9);
        x += (x / m) * run;
        y += (y / m) * run - 120 * burst;
        z += (z / m) * run;
      }
      // rotate + project
      const X = x * cy + z * sy, Zr = -x * sy + z * cy;
      const Y = y * cp - Zr * sp, Zd = y * sp + Zr * cp;
      const s = D / (D - Zd);
      const sx = CX + X * s, sy2 = CY - Y * s;
      if (sx < -20 || sx > W + 20 || sy2 < -20 || sy2 > 905) continue;
      ctx.fillStyle = TINT[(clamp((Zd + R) / (2 * R)) * (TINT.length - 1)) | 0];
      ctx.globalAlpha = (0.5 + 0.5 * hash(i * 17 + 2)) * fade;
      const sz = Math.min(7, 3.6 * s);
      ctx.fillRect(sx - sz / 2, sy2 - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    // ---- spectrum of the soundtrack: a trail bar behind each live bar ----
    const nb = ENV.bands, x0 = 330, x1 = 1590, base = 924, bw = (x1 - x0) / nb;
    const sk = e(f, 14, 24, E.out) * (1 - e(f, BURST + 34, 10, E.in));
    if (sk > 0) {
      ctx.globalAlpha = ga(sk * 0.9);
      line(ctx, x0, base + 1, lerp(x0, x1, sk), base + 1);
      ctx.strokeStyle = rgba(C.bone, 0.16);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let b = 0; b < nb; b++) {
        const xa = x0 + b * bw;
        const live = (8 + 118 * band(env.gf, b)) * sk;
        const trail = (8 + 118 * band(env.gf - 22, b)) * sk;
        ctx.globalAlpha = ga(sk * 0.22);
        fillRR(ctx, xa, base - trail, bw - 7, trail, 3, C.bone);
        ctx.globalAlpha = ga(sk);
        fillRR(ctx, xa, base - live, bw - 7, live, 3, b < 7 ? C.red : rgba(C.bone, 0.8));
      }
      ctx.globalAlpha = 1;
      const lf = F.monoZh(17, 500);
      txt(ctx, 'AUDIO', x0, base + 34, { font: lf, color: C.mist, alpha: sk, ls: 3 });
      txt(ctx, '由代码合成的配乐 · 120 BPM', x1, base + 34, { font: lf, color: C.mist, alpha: sk, align: 'right' });
    }

    // ---- the code that drives the cloud, typed in the corner ----
    const cf = F.mono(23, 500);
    LINES.forEach(([at, s], i) => {
      const k = p(f, at, 16) * 1.04;
      if (k <= 0) return;
      const dim = i < LINES.length - 1 ? lerp(1, 0.4, p(f, LINES[i + 1][0], 10)) : 1;
      wipeMask(ctx, s, 1136, 214 + i * 40, k, { font: cf, color: i === 0 ? C.bone : C.red, alpha: dim, pad: 6 });
      if (k < 1) {
        ctx.fillStyle = C.red;
        ctx.globalAlpha = ga(dim);
        ctx.fillRect(1136 + width(ctx, cf, s) * k, 194 + i * 40, 10, 26);
        ctx.globalAlpha = 1;
      }
    });
    skillChrome(ctx, f, 240, { n: 5, caption: '图像、动画、声音，都可以用算法生成', captionAt: 150 });
  },

  cues(add) {
    for (let i = 0; i < 6; i++) add(8 + i * 5, 'tick', { note: 62 + i * 3 });
    add(M1, 'whoosh', { dur: 44, dir: [1, 0] });
    add(M2, 'whoosh', { dur: 48, dir: [-1, 0] });
    add(M2 + 44, 'blip', { note: 88 });
    add(BURST, 'impact', { power: 0.6 });
  },
};
