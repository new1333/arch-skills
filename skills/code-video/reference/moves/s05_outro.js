// S05 — end card (6 s). The wordmark gathers itself back out of particles, states the offer,
// and ends the way it began: a prompt and a blinking caret.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, inQuart } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, make, fillCircle, line } from '../core/canvas.js';
import { txt, width, ga, lineMask, charReveal, pushAlpha, popAlpha } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { logoLayout, drawLogo } from './_logo.js';

const SIZE = 380, LW = 1800, LH = 420, BYL = 300, CX = 960, BY = 520;
const GATHER = 40, OFFER = 52, CREDIT = 100, PROMPT = 206;
const PROMPT_TEXT = '下一段，做什么？';
const OUT = 330;
const KICKER = 'ZCODE · SELF-INTRODUCTION';

// the wordmark as a point cloud (sampled once from the typeface)
let PTS = null, N = 0;
function particles(ctx) {
  if (PTS) return;
  const L = logoLayout(ctx, SIZE, 125);
  const c = make(LW, LH);
  const g = c.getContext('2d', { willReadFrequently: true });
  drawLogo(g, L, LW / 2, BYL);
  const d = g.getImageData(0, 0, LW, LH).data;
  const pts = [];
  for (let y = 3; y < LH; y += 6) {
    for (let x = 3; x < LW; x += 6) {
      const o = (y * LW + x) * 4;
      if (d[o + 3] < 128) continue;
      const s = hash(x * 131 + y * 7919);
      pts.push(x - LW / 2 + (s - 0.5) * 5, y - BYL + (hash(x * 17 + y * 29) - 0.5) * 5, d[o] > 200 && d[o + 1] < 130 ? 1 : 0, s);
    }
  }
  PTS = new Float32Array(pts);
  N = pts.length / 4;
}

export default {
  id: 's05_outro',
  name: '片尾',
  en: 'END CARD',

  fx(f, fx) {
    fx.bloom = 0.72;
    fx.fade = 1 - e(f, OUT, 28, E.io);
    fx.ca = 0.008 * (1 - p(f, 30, 16));
    const hit = 1 - p(f, 36, 12);
    fx.zoom = 0.08 * hit;
    if (hit > 0.01) fx.n = 12;
  },
  mb: (f) => (f < GATHER + 6 ? 5 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    particles(ctx);
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    cam(ctx, W, H, { zoom: 1 + 0.04 * p(f, 0, 360) });
    const beat = Math.exp(-(((f % 30) + 30) % 30) / 6) * p(f, 60, 30);

    // warm halo
    const halo = p(f, 20, 40);
    const gr = ctx.createRadialGradient(CX, BY - 120, 0, CX, BY - 120, 880);
    gr.addColorStop(0, rgba(C.red, (0.13 + 0.03 * beat) * halo));
    gr.addColorStop(0.5, rgba(C.red, 0.045 * halo));
    gr.addColorStop(1, rgba(C.red, 0));
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);

    // ---- particles fly in and become the wordmark ----
    const pt = PTS;
    if (f < GATHER + 30) {
      const fade = 1 - p(f, GATHER + 4, 22);
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass ? C.bone : C.red;
        for (let i = 0; i < N; i++) {
          const o = i * 4;
          if (pt[o + 2] !== 1 - pass) continue;
          const s = pt[o + 3];
          const k = e(f, s * 22, 30, E.out);
          const ang = s * 97.3, dist = 700 + s * 1500;
          const x = CX + pt[o] + Math.cos(ang) * dist * (1 - k);
          const y = BY + pt[o + 1] + Math.sin(ang) * dist * (1 - k);
          if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
          ctx.globalAlpha = fade * clamp(k * 4);
          const sz = lerp(5.5, 4.2, k);
          ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
        }
      }
      ctx.globalAlpha = 1;
    }
    // the solid mark cross-fades in underneath the swarm
    const lk = e(f, GATHER, 16, E.out);
    if (lk > 0) {
      const L = logoLayout(ctx, SIZE, 125);
      pushAlpha(lk);
      drawLogo(ctx, L, CX, BY, {
        color: C.bone,
        ringColor: C.red,
        ringRot: -Math.PI / 2 + f * 0.006,
        ringScale: 1 + 0.07 * beat,
      });
      popAlpha();
    }

    // ---- copy ----
    const dim = lerp(1, 0.34, e(f, PROMPT - 16, 20, E.io));
    charReveal(ctx, KICKER, CX, 196, { font: F.mono(22, 600), color: C.red, align: 'center', f, start: GATHER + 4, dur: 16, stagger: 0.8, ls: 5, alpha: dim });
    lineMask(ctx, '把想法交给我，', CX, BY + 160, e(f, OFFER, 22, E.out), { font: F.zh(66, 700), color: C.bone, align: 'center', pad: 14, alpha: dim, reveal: 1 });
    lineMask(ctx, '剩下的交给代码。', CX, BY + 244, e(f, OFFER + 10, 22, E.out), { font: F.zh(66, 700), color: C.bone, align: 'center', pad: 14, alpha: dim });
    charReveal(ctx, '100% CODED · CANVAS 2D + WEBGL · NODE · FFMPEG', CX, BY + 318, {
      font: F.mono(20, 500), color: C.mist, align: 'center', f, start: CREDIT, dur: 16, stagger: 0.5, ls: 3, alpha: dim, dy: 10,
    });

    // ---- the closing prompt ----
    if (f >= PROMPT - 6) {
      const pf = F.monoZh(40, 500);
      const n = Math.floor(clamp((f - PROMPT) / 44) * PROMPT_TEXT.length);
      const shown = PROMPT_TEXT.slice(0, n);
      const w = width(ctx, pf, PROMPT_TEXT);
      const x0 = CX - w / 2 - 54, y = 968;
      icon(ctx, 'chevron', x0 - 6, y - 15, 26, C.red, { lw: 3, k: e(f, PROMPT - 6, 10, E.out) });
      txt(ctx, shown, x0 + 30, y, { font: pf, color: C.bone });
      const caretOn = f < PROMPT + 44 || f % 46 < 26;
      ctx.fillStyle = C.red;
      if (caretOn) ctx.fillRect(x0 + 34 + width(ctx, pf, shown), y - 36, 5, 44);
    }
    ctx.restore();
  },

  cues(add) {
    add(0, 'gather', { dur: GATHER });
    add(36, 'impact', { power: 0.5 });
    add(OFFER, 'note', { inst: 'bell', note: 74, vel: 0.7 });
    add(OFFER + 10, 'note', { inst: 'bell', note: 81, vel: 0.7 });
    add(CREDIT, 'shine', { dur: 24, soft: true });
    for (let i = 0; i < PROMPT_TEXT.length; i += 1) add(PROMPT + i * (44 / PROMPT_TEXT.length), 'key', { soft: true });
    add(PROMPT + 46, 'blip', { note: 88 });
  },
};
