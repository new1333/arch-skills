// Compositor: clips on a timeline, transitions between them, motion-blur sub-sampling, then the post pass.
// renderFrame(f) is a pure function of the frame number — no accumulated state anywhere.
import { W, H, FPS } from './config.js';
import { TAU, p, clamp, lerp } from './core/math.js';
import { make } from './core/canvas.js';
import { C, rgba } from './core/color.js';
import { E } from './core/ease.js';
import { resetAlpha } from './core/text.js';
import { createPost, BASE_FX, mixFx } from './core/post.js';
import { buildTimeline } from './timeline.js';

export { W, H };

let post, A, B, T, ACC, ctxA, ctxB, ctxT, ctxAcc, TL, fx;

export function init() {
  // WebGL texture rows run bottom-up, so flip Y to get an upright canvas.
  post = createPost(W, H, { flip: true });
  A = make(W, H);
  B = make(W, H);
  T = make(W, H);
  ACC = make(W, H);
  ctxA = A.getContext('2d');
  ctxB = B.getContext('2d');
  ctxT = T.getContext('2d');
  ctxAcc = ACC.getContext('2d');
  TL = buildTimeline();
}

export const timeline = () => TL;
export const output = () => post.canvas;

const reset = (c) => {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.filter = 'none';
  c.shadowBlur = 0;
  c.shadowColor = 'rgba(0,0,0,0)';
  c.setLineDash([]);
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.letterSpacing = '0px';
  c.lineCap = 'butt';
  c.lineJoin = 'miter';
  c.miterLimit = 10;
};

// ---- transitions ----
function blit(c, img, x = 0, y = 0, s = 1, alpha = 1) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (s !== 1) {
    c.translate(W / 2, H / 2);
    c.scale(s, s);
    c.translate(-W / 2, -H / 2);
  }
  c.globalAlpha = alpha;
  c.drawImage(img, x, y, W, H);
  c.globalAlpha = 1;
}
const edgeLine = (c, x0, y0, x1, y1, w, k = 1) => {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.strokeStyle = rgba(C.red, 0.3 * k);
  c.lineWidth = w * 5;
  c.stroke();
  c.strokeStyle = rgba(C.red, 0.95 * k);
  c.lineWidth = w;
  c.stroke();
  c.strokeStyle = rgba('#fff4ec', 0.95 * k);
  c.lineWidth = Math.max(1, w * 0.22);
  c.stroke();
};

// Each takes (ctx, imageA, imageB, q 0..1, fx, options) and paints frame T.
export const TRANS = {
  flash(c, a, b, q, fx, o) {
    blit(c, q < 0.5 ? a : b);
    const k = Math.sin(q * Math.PI) ** (o.pow ?? 1);
    const col = o.color || [1, 1, 1];
    const g = o.gain ?? 2.4;
    fx.flash = [col[0] * k * g, col[1] * k * g, col[2] * k * g];
  },
  dip(c, a, b, q, fx, o) {
    blit(c, q < 0.5 ? a : b);
    fx.exposure = 1 - Math.sin(q * Math.PI) ** 0.7;
  },
  push(c, a, b, q, fx, o) {
    const ease = easeOf(o);
    const [dx, dy] = o.dir || [1, 0];
    const k = ease(q);
    const ox = dx * W * k, oy = dy * H * k;
    blit(c, a, -ox, -oy);
    blit(c, b, dx * W - ox, dy * H - oy);
    const v = (ease(Math.min(1, q + 0.02)) - ease(Math.max(0, q - 0.02))) / 0.04;
    const sp = Math.min(1.5, v / 3.2) * (o.blur ?? 0.8);
    fx.dirX = -dx * sp * 0.06;
    fx.dirY = -dy * sp * 0.06;
    fx.n = 14;
    const w = Math.sin(q * Math.PI);
    fx.ca = 0.006 * w * (o.aberration ?? 1);
    fx.zoom = 0.035 * w * (o.pinch ?? 1);
  },
  wipe(c, a, b, q, fx, o) {
    const ang = o.angle ?? 0;
    const k = easeOf(o)(q);
    blit(c, a);
    const nx = Math.cos(ang), ny = Math.sin(ang), tx = -ny, ty = nx;
    const R = Math.hypot(W, H) * 0.62;
    // the boundary sweeps from just beyond the −n edge (nothing revealed) to beyond the +n edge (everything)
    const off = (1 - 2 * k) * R * (o.pad ?? 1);
    c.save();
    c.beginPath();
    c.moveTo(W / 2 + nx * off - tx * R, H / 2 + ny * off - ty * R);
    c.lineTo(W / 2 + nx * off + tx * R, H / 2 + ny * off + ty * R);
    c.lineTo(W / 2 + nx * (off + 2 * R) + tx * R, H / 2 + ny * (off + 2 * R) + ty * R);
    c.lineTo(W / 2 + nx * (off + 2 * R) - tx * R, H / 2 + ny * (off + 2 * R) - ty * R);
    c.closePath();
    c.clip();
    blit(c, b);
    c.restore();
    if (o.bar !== false) {
      const x0 = W / 2 + nx * off, y0 = H / 2 + ny * off;
      edgeLine(c, x0 - tx * R, y0 - ty * R, x0 + tx * R, y0 + ty * R, (o.barW ?? 10) * (1 - Math.abs(2 * q - 1) * 0.6));
    }
  },
  iris(c, a, b, q, fx, o) {
    const k = (o.ease || E.io)(q);
    const [x, y] = o.from || [W / 2, H / 2];
    const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 1.02 + 24;
    const r0 = o.r0 ?? 0;
    const r = r0 + (R - r0) * k;
    blit(c, a);
    if (r > 0.5) {
      c.save();
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.clip();
      blit(c, b);
      c.restore();
    }
    if (o.rim !== false && r > 0.5) {
      const lw = (o.rimW ?? 12) * (1 - k) + 1;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.strokeStyle = rgba(o.rim || C.red, 0.28 * (1 - k));
      c.lineWidth = lw * 6;
      c.stroke();
      c.strokeStyle = rgba(o.rim || C.red, 0.95 * (1 - k * 0.5));
      c.lineWidth = lw;
      c.stroke();
    }
  },
  rect(c, a, b, q, fx, o) {
    const k = (o.ease || E.io)(q);
    const f0 = o.from || [W / 2 - 10, H / 2 - 10, 20, 20];
    const x = lerp(f0[0], 0, k), y = lerp(f0[1], 0, k);
    const w = lerp(f0[2], W, k), h = lerp(f0[3], H, k);
    const rad = (o.r0 ?? 16) * (1 - k);
    blit(c, a);
    if (w > 1 && h > 1) {
      c.save();
      c.beginPath();
      c.roundRect(x, y, w, h, rad);
      c.clip();
      blit(c, b);
      c.restore();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.beginPath();
      c.roundRect(x, y, w, h, rad);
      c.strokeStyle = rgba(C.red, 0.9 * (1 - k));
      c.lineWidth = 6;
      c.stroke();
    }
  },
  zoom(c, a, b, q, fx, o) {
    const k = E.io(q);
    const aA = 1 - p(q, 0.05, 0.5);
    if (aA > 0) blit(c, a, 0, 0, 1 + (o.amount ?? 1.8) * k, aA);
    const aB = p(q, 0.42, 0.4);
    if (aB > 0) blit(c, b, 0, 0, 0.8 + 0.2 * E.out(p(q, 0.35, 0.65)), aB);
    const w = Math.sin(q * Math.PI);
    fx.zoom = (o.blur ?? 0.3) * w;
    fx.n = 18;
  },
  glitch(c, a, b, q, fx, o) {
    blit(c, q < 0.5 ? a : b);
    const w = Math.sin(q * Math.PI);
    fx.glitch = w * (o.amount ?? 1);
    fx.ca = 0.014 * w;
    fx.n = 6;
  },
  slice(c, a, b, q, fx, o) {
    const n = o.rows ?? 12;
    const ease = easeOf(o);
    blit(c, b);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < n; i++) {
      const y = Math.round((i * H) / n), h = Math.ceil(H / n) + 1;
      // rowDur is a fraction of the transition (0..1) — not tr.dur, which is the length in frames
      const k = ease(p(q, i * (o.stagger ?? 0.035), o.rowDur ?? 0.6));
      if (k >= 1) continue;
      const dir = o.alternate === false ? 1 : i % 2 ? 1 : -1;
      c.drawImage(a, 0, y, W, h, dir * W * k, y, W, h);
    }
  },
  lines(c, a, b, q, fx, o) {
    const n = o.bands ?? 7;
    blit(c, a);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < n; i++) {
      const y = Math.round((i * H) / n), h = Math.ceil(H / n) + 1;
      const k = E.io(p(q, i * 0.05, 0.7));
      const w = W * k;
      const x = i % 2 ? W - w : 0;
      c.drawImage(b, x, y, w, h, x, y, w, h);
      if (k > 0 && k < 1) {
        c.fillStyle = C.red;
        c.fillRect(i % 2 ? x - 6 : x + w, y, 6, h);
      }
    }
  },
  fn(c, a, b, q, fx, o) {
    o.run(c, a, b, q, fx, o);
  },
};

const SAMPLES = { flash: 1, dip: 1, push: 6, wipe: 4, iris: 4, rect: 4, zoom: 6, glitch: 2, slice: 6, lines: 5, fn: 1 };
// Timeline cuts name eases as strings ('io', 'out', ...).
const easeOf = (o, fallback = E.io) => (typeof o.ease === 'function' ? o.ease : typeof o.ease === 'string' ? E[o.ease] || fallback : fallback);

function locate(f) {
  const { clips, trans } = TL;
  for (const tr of trans) {
    const half = tr.dur / 2;
    if (f >= tr.at - half && f < tr.at + half) return { i: tr.i, tr };
  }
  let i = 0;
  while (i < clips.length - 1 && f >= clips[i].end) i++;
  return { i, tr: null };
}

// Where are we in the film? (player HUD, contact-sheet labels, making-of scenes).
// Inside a transition window `transition` is set and `next` is the incoming scene with its local frame.
export function info(f) {
  const { clips, trans } = TL;
  const { i, tr } = locate(clamp(f, 0, TL.total - 0.001));
  const c = clips[i];
  const trInfo = tr
    ? { type: tr.type, q: (f - (tr.at - tr.dur / 2)) / tr.dur, next: { id: clips[tr.i + 1].id, local: f - clips[tr.i + 1].start } }
    : null;
  return { id: c.id, name: c.name, index: i, local: f - c.start, dur: c.dur, start: c.start, t: f / FPS, frame: f, transition: trInfo };
}

function composite(f, i, tr) {
  const { clips } = TL;
  reset(ctxT);
  const env = (c, lf) => ({ W, H, f: lf, t: lf / FPS, gf: f, fx, clip: c });
  if (!tr) {
    const c = clips[i];
    reset(ctxT);
    resetAlpha();
    c.scene.draw(ctxT, f - c.start, env(c, f - c.start));
    resetAlpha();
    return;
  }
  const a = clips[tr.i], b = clips[tr.i + 1];
  const half = tr.dur / 2;
  const q = clamp((f - (tr.at - half)) / tr.dur);
  reset(ctxA);
  reset(ctxB);
  resetAlpha();
  // Both scenes run on their own clock — local frame = global frame − clip start — right across the window:
  // the outgoing one keeps going for dur/2 frames past its end, and the incoming one is drawn from dur/2
  // frames before its start, so its intro is already moving while it is being revealed. Nothing jumps
  // when the window opens or closes.
  a.scene.draw(ctxA, f - a.start, env(a, f - a.start));
  resetAlpha();
  resetAlpha();
  b.scene.draw(ctxB, f - b.start, env(b, f - b.start));
  resetAlpha();
  reset(ctxT);
  ctxT.fillStyle = tr.bg || C.ink;
  ctxT.fillRect(0, 0, W, H);
  TRANS[tr.type](ctxT, A, B, q, fx, tr);
  reset(ctxT);
}

export function renderFrame(frame) {
  const F = Math.round(frame);
  const f = clamp(F, 0, TL.total - 0.0001);
  const { i, tr } = locate(f);
  // A scene's fx() sets the look of its own frames. Across a transition window the two looks are blended,
  // so a cut from a dark scene into a pale one does not grade the pale one with the dark one's bloom.
  const look = (c) => {
    const o = BASE_FX();
    if (c.scene.fx) c.scene.fx(f - c.start, o);
    return o;
  };
  fx = tr ? mixFx(look(TL.clips[tr.i]), look(TL.clips[tr.i + 1]), clamp((f - (tr.at - tr.dur / 2)) / tr.dur)) : look(TL.clips[i]);
  if (tr && tr.fx) tr.fx(fx, f);
  const samples = tr ? tr.samples ?? SAMPLES[tr.type] ?? 4 : TL.clips[i].scene.mb ? Math.max(1, Math.round(TL.clips[i].scene.mb(f - TL.clips[i].start))) : 1;
  const shutter = 0.5;
  for (let k = 0; k < samples; k++) {
    const sub = samples > 1 ? f + ((k + 0.5) / samples - 0.5) * shutter : f;
    composite(sub, i, tr);
    ctxAcc.setTransform(1, 0, 0, 1, 0, 0);
    ctxAcc.globalAlpha = 1 / (k + 1);
    ctxAcc.drawImage(T, 0, 0);
    ctxAcc.globalAlpha = 1;
  }
  post.render(ACC, fx, F);
}

// Snapshot of the graded output as a PNG data URL (same task → valid without preserveDrawingBuffer).
export function snapshot(type = 'image/png', quality) {
  const c = make(W, H);
  c.getContext('2d').drawImage(post.canvas, 0, 0);
  return c.toDataURL(type, quality);
}

// Raw RGBA pixels of the last rendered frame (top-down when running in capture/flip mode).
export function grab() {
  return post.grab();
}

export function rendererName() {
  return post.renderer;
}
