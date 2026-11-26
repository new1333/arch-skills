// S02.0 — chapter card (2 s). "能做什么" slams in, then a weight wave rolls through the glyphs
// (variable-font axis animated per character), and the line lifts away.
import { p, e, clamp, lerp, TAU } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam } from '../core/canvas.js';
import { charReveal, txt, width, lineMask, ga } from '../core/text.js';
import { F } from '../core/fonts.js';

const WORD = '能做什么';
const SIZE = 330;
const FONT = F.zh(SIZE, 900);

export default {
  id: 's02_card',
  name: '章节卡',
  en: 'CAPABILITIES',

  fx(f, fx) {
    fx.ca = 0.006 * (1 - p(f, 0, 10));
    fx.bloom = 0.6;
  },
  mb: (f) => (f < 22 || f > 96 ? 5 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    cam(ctx, W, H, { zoom: 1 + 0.035 * p(f, 0, 120) });
    // faint accent bar on the left edge, breathing
    ctx.fillStyle = rgba(C.red, 0.9 * p(f, 0, 8));
    ctx.fillRect(0, 0, 14, H);

    const w = width(ctx, FONT, WORD);
    const x0 = 960 - w / 2 - 40 * (1 - e(f, 46, 20, E.out));
    // weight wave rolling left → right: each glyph thins out and swells back as the wave passes
    const wght = (i) => {
      const t = (f - 26 - i * 7) / 22;
      const bump = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
      return 900 - (1 - e(f, i * 3, 14, E.out)) * 800 - 640 * bump;
    };
    ctx.save();
    charReveal(ctx, WORD, x0, 640, {
      font: (i) => F.zh(SIZE, wght(i)), color: C.bone, f, start: 0, dur: 16, stagger: 3, ease: E.out, dy: 120,
      origin: 'center', scale: 1.5, spread: 40 * (1 - e(f, 0, 30, E.out)),
    });
    // the question mark drops in with a bounce and keeps a slow pulse
    const qk = e(f, 20, 18, (t) => outBack(t, 2.2));
    if (qk > 0) {
      const pulse = 1 + 0.05 * Math.sin(f * 0.21);
      ctx.save();
      ctx.translate(x0 + w + 26 + width(ctx, FONT, '？') / 2, 640);
      ctx.scale(qk * pulse, qk * pulse);
      txt(ctx, '？', 0, 10, { font: FONT, color: C.red, align: 'center' });
      ctx.restore();
    }
    // sub-line
    const sub = e(f, 52, 22, E.out); // the slice transition carries the card away, so nothing exits on its own
    txt(ctx, 'CAPABILITIES', 960, 790 - 20 * (1 - sub), { font: F.mono(24, 500), color: C.mist, align: 'center', alpha: sub, ls: 12 });
    ctx.fillStyle = C.red;
    ctx.globalAlpha = ga(sub);
    ctx.fillRect(960 - 560 * e(f, 56, 30, E.out), 818, 1120 * e(f, 56, 30, E.out), 2);
    ctx.globalAlpha = 1;
    txt(ctx, '01 — 06', 960 + 640, 790 - 20 * (1 - sub), { font: F.mono(24, 700), color: C.red, align: 'left', alpha: sub, ls: 4 });
    ctx.restore();
    ctx.restore();
  },

  cues(add) {
    [0, 3, 6, 9].forEach((d, i) => add(d, 'tick', { note: 50 + i * 5, hard: true }));
    add(20, 'pop', { note: 81 });
    add(26, 'wave', { dur: 48 });
    add(98, 'whoosh', { dur: 20, dir: [0, -1] });
  },
};
