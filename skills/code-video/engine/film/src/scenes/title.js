// Title (4 s · mix "hit"). The wordmark lands on the cut — the flash transition into this scene peaks at
// f = 0 — snapping open along its width axis, then holds: a slow orbit dial behind it, one light sweep
// across the glyphs, the tagline rising in. The outgoing iris takes the scene away, so nothing exits by itself.
import { p, e, lerp, TAU } from '../core/math.js';
import { E } from '../core/ease.js';
import { C } from '../core/color.js';
import { make, lin, line } from '../core/canvas.js';
import { width, charReveal, lineMask, ga } from '../core/text.js';
import { F, WIDTH_INSTANCES } from '../core/fonts.js';

const WORD = 'MOTION';
const TAG = '零素材 · 零剪辑软件 · 每一像素都是算出来的';
const SLAM = -8; // starts under the white-out so the mark emerges already snapping open
const SLAM_DUR = 26;
const RULE_AT = 34;
const SWEEP = 78;
const SWEEP_DUR = 36;
const TAG_AT = 44;

// The wordmark is drawn into its own layer so the light sweep can be masked to the glyphs (source-atop).
let layer, g;
// Its size comes from the frame, not a constant: the landed wordmark is fitted to 84 % of the frame width.
// Text width is linear in the font size, so one measurement at 100 px is enough.
let fit = { W: 0, size: 0 };
function markSize(ctx, W) {
  if (fit.W !== W) fit = { W, size: (100 * W * 0.84) / width(ctx, F.enX(100, WIDTH_INSTANCES.wdth[1]), WORD) };
  return fit.size;
}
function mark(f, W, H, size) {
  const [lo, hi] = WIDTH_INSTANCES.wdth;
  layer ??= make(W, H);
  g ??= layer.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, W, H);
  charReveal(g, WORD, W / 2, H / 2 + size * 0.36, {
    font: (i, k) => F.enX(size, lerp(lo, hi, k)), // width axis 62 % → 125 % as each letter lands
    color: C.bone, align: 'center', f, start: SLAM, dur: SLAM_DUR, stagger: 1.2, ease: E.out, dy: size * 0.14, scale: 1.25, spread: size * 0.055,
  });
  const sw = p(f, SWEEP, SWEEP_DUR);
  if (sw > 0 && sw < 1) {
    const x = lerp(-size, W + size, E.io(sw));
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = lin(g, x - size * 0.6, 0, x + size * 0.6, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  }
  return layer;
}

export default {
  id: 'title',
  name: '标题',
  en: 'TITLE',

  fx(f, fx) {
    fx.bloom = 0.62;
    fx.ca = 0.008 * (1 - p(f, 0, 12));
    const hit = 1 - p(f, 0, 10); // a small zoom punch with the impact
    fx.zoom = 0.05 * hit;
    if (hit > 0.01) fx.n = 12;
  },
  mb: (f) => (f < 10 ? 4 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    const U = Math.min(W, H);
    const cx = W / 2, cy = H / 2;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);

    // orbit dial: ticks on a wide ring, turning slowly
    const R = U * 0.46;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(f * 0.0025);
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * TAU;
      const long = i % 15 === 0;
      const r0 = R - (long ? U * 0.03 : U * 0.014);
      ctx.globalAlpha = ga(e(f, 10 + i * 0.25, 14, E.out) * (long ? 0.5 : 0.22));
      line(ctx, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * R, Math.sin(a) * R);
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = long ? 2 : 1;
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // one accent dot going round
    const oa = f * 0.021 - 1.2;
    ctx.globalAlpha = ga(e(f, 4, 24, E.out));
    ctx.fillStyle = C.red;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(oa) * R, cy + Math.sin(oa) * R, U * 0.009, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    const size = markSize(ctx, W);
    ctx.drawImage(mark(f, W, H, size), 0, 0);

    const rule = e(f, RULE_AT, 30, E.io);
    if (rule > 0) {
      ctx.globalAlpha = ga(1);
      ctx.fillStyle = C.red;
      ctx.fillRect(cx - (W * 0.42) * rule, H / 2 + size * 0.47, W * 0.84 * rule, Math.max(2, U * 0.003));
      ctx.globalAlpha = 1;
    }
    lineMask(ctx, TAG, cx, H / 2 + size * 0.47 + U * 0.062, e(f, TAG_AT, 26, E.out), { font: F.zh(U * 0.026, 500), color: C.mist, align: 'center', pad: 8 });
  },

  // the impact on f = 0 comes from the flash transition itself (timeline.js adds it)
  cues(add) {
    add(14, 'crash');
    add(RULE_AT, 'tick', { note: 74 });
    add(SWEEP, 'shine', { dur: SWEEP_DUR });
    add(TAG_AT, 'blip', { soft: true });
  },
};
