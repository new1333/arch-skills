// End card (4 s · mix "outro", paper theme). A ring of dots finds its places in a word, one line sets
// underneath, and the film ends the way it began: a prompt and a blinking caret. Fades out over its last half second.
import { e, lerp, TAU, hash } from '../core/math.js';
import { E } from '../core/ease.js';
import { C } from '../core/color.js';
import { width, lineMask, textPoints, ga } from '../core/text.js';
import { F, WIDTH_INSTANCES } from '../core/fonts.js';

const WORD = 'FIN';
const SUB = '下一段，做什么？';
const GATHER = 8; // the iris into this scene opens at f = -10
const GATHER_DUR = 46;
const SUB_AT = 66;

// Built on first draw, never at import time: the soundtrack tools import this module in Node, where there is no DOM.
let cloud = null;

export default {
  id: 'outro',
  name: '片尾',
  en: 'END CARD',

  fx(f, fx) {
    // paper theme: almost nothing blooms, a softer vignette
    fx.threshold = 0.98;
    fx.bloom = 0.22;
    fx.vig = 0.2;
    fx.contrast = 1.03;
    fx.grain = 0.024;
    fx.fade = 1 - e(f, 210, 28, E.io);
  },
  mb: (f) => (f >= GATHER && f < GATHER + GATHER_DUR ? 4 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    const U = Math.min(W, H);
    const cx = W / 2, cy = H / 2;
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, W, H);

    // the word as a point cloud: every dot flies in from a seeded spot on a wide ring
    cloud ??= textPoints(WORD, F.enX(U * 0.3, WIDTH_INSTANCES.wdth[1]), { step: 5 });
    const { pts, n } = cloud;
    const d = U * 0.003;
    for (let i = 0; i < n; i++) {
      const k = e(f, GATHER + (i % 48) * 0.45, GATHER_DUR, E.out);
      const a = hash(i * 2 + 1) * TAU;
      const r = U * (0.62 + 0.3 * hash(i * 2 + 2));
      const x = lerp(cx + Math.cos(a) * r, cx + pts[i * 2], k);
      const y = lerp(cy + Math.sin(a) * r * 0.9, cy - U * 0.05 + pts[i * 2 + 1], k);
      ctx.globalAlpha = ga(Math.min(1, 0.35 + k));
      ctx.fillStyle = hash(i * 2 + 7) < 0.08 ? C.red : C.ink;
      ctx.fillRect(x - d, y - d, d * 2, d * 2);
    }
    ctx.globalAlpha = 1;

    const sub = e(f, SUB_AT, 24, E.out);
    const font = F.zh(U * 0.03, 500);
    lineMask(ctx, SUB, cx, cy + U * 0.22, sub, { font, color: C.ink, align: 'center', pad: 8 });
    if (sub >= 1 && Math.floor(f / 15) % 2 === 0) {
      ctx.globalAlpha = ga(1);
      ctx.fillStyle = C.red;
      const h = U * 0.03;
      ctx.fillRect(cx + width(ctx, font, SUB) / 2 + U * 0.012, cy + U * 0.22 - h * 0.78, U * 0.006, h);
      ctx.globalAlpha = 1;
    }
  },

  cues(add) {
    add(-10, 'gather', { dur: 72 });
    add(GATHER + GATHER_DUR - 16, 'chime');
    add(SUB_AT, 'blip', { soft: true });
  },
};
