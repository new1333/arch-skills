// S04.0 — making-of title (2 s). The film turns around and shows its own frame counter.
import { p, e, clamp, lerp, TAU } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { fillRR, line } from '../core/canvas.js';
import { txt, width, lineMask, charReveal, fmtInt } from '../core/text.js';
import { F } from '../core/fonts.js';
import { STATS } from '../_data.js';

const PILLS = ['0 个素材', '0 个 AE 工程', `100% 代码`];

// shared header for the making-of scenes
export function makingHeader(ctx, f, dur, n, zh, en) {
  const k = e(f, 2, 16, E.out) * (1 - e(f, dur - 10, 10, E.in));
  if (k <= 0) return;
  ctx.save();
  ctx.translate(0, (1 - k) * 30);
  txt(ctx, 'MAKING OF', 160, 92, { font: F.mono(20, 700), color: C.red, ls: 5, alpha: k });
  txt(ctx, `幕后 · ${n}`, 160 + width(ctx, F.mono(20, 700), 'MAKING OF') + 150, 92, { font: F.zh(24, 500), color: C.mist, alpha: k });
  line(ctx, 160, 112, 160 + 300 * e(f, 6, 24, E.out), 112);
  ctx.strokeStyle = rgba(C.bone, 0.25 * k);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  txt(ctx, zh, 160, 166, { font: F.zh(40, 700), color: C.bone, alpha: k });
  txt(ctx, en, 160 + width(ctx, F.zh(40, 700), zh) + 22, 164, { font: F.mono(20, 500), color: C.dim, ls: 3, alpha: k });
  ctx.restore();
}

export default {
  id: 's04_title',
  name: '幕后标题',
  en: 'MAKING OF',

  fx(f, fx) {
    fx.bloom = 0.55;
  },

  draw(ctx, f, env) {
    const { W, H, gf } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    // slow pull-back: the previous chapter was inside a frame, now we see the machinery
    ctx.save();
    ctx.translate(960, 540);
    ctx.scale(lerp(1.1, 1, e(f, 0, 40, E.out)), lerp(1.1, 1, e(f, 0, 40, E.out)));
    ctx.translate(-960, -540);

    charReveal(ctx, 'HOW IT WAS MADE', 160, 300, { font: F.enX(76, 125, 900), color: C.red, f, start: 4, dur: 16, stagger: 0.8, dy: 50, ls: 4 });
    lineMask(ctx, '幕后', 150, 660, e(f, 8, 24, E.out), { font: F.zh(320, 900), color: C.bone, pad: 18 });
    lineMask(ctx, '这支视频，是怎么做的？', 164, 776, e(f, 22, 22, E.out), { font: F.zh(46, 500), color: C.mist, pad: 12 });
    PILLS.forEach((s, i) => {
      const k = e(f, 44 + i * 8, 18, (t) => outBack(t, 1.8));
      if (k <= 0) return;
      const w = width(ctx, F.zh(28, 600), s) + 48;
      ctx.save();
      ctx.translate(164 + [0, 232, 444][i] + w / 2, 872);
      ctx.scale(k, k);
      fillRR(ctx, -w / 2, -32, w, 60, 30, i === 2 ? C.red : rgba(C.bone, 0.06));
      ctx.strokeStyle = i === 2 ? C.red : rgba(C.bone, 0.22);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, s, 0, 10, { font: F.zh(28, 600), color: i === 2 ? C.ink : C.bone, align: 'center' });
      ctx.restore();
    });

    // the film's own frame counter: the honest answer to "how was this made"
    const fk = e(f, 16, 24, E.out);
    const fr = Math.round(gf);
    const num = String(fr).padStart(4, '0');
    ctx.save();
    ctx.translate(0, (1 - fk) * 40);
    txt(ctx, '你正在看的，是这一帧', W - 160, 520, { font: F.zh(26, 400), color: C.mist, align: 'right', alpha: fk });
    const nf = F.enX(230, 125, 900);
    const nw = width(ctx, nf, num);
    charReveal(ctx, num, W - 160 - 70, 740, { font: nf, color: C.bone, f, start: 16, dur: 18, stagger: 2.5, dy: 90, align: 'right', alpha: fk });
    txt(ctx, '帧', W - 160, 740, { font: F.zh(64, 700), color: C.red, alpha: fk });
    txt(ctx, `renderFrame(${fmtInt(fr)})`, W - 160, 812, { font: F.mono(28, 600), color: C.red, align: 'right', alpha: e(f, 34, 16, E.out) });
    txt(ctx, `${STATS.scenes} 个场景 · ${fmtInt(STATS.frames)} 帧 · ${STATS.seconds} 秒`, W - 160, 872, { font: F.monoZh(22, 500), color: C.dim, align: 'right', alpha: e(f, 42, 16, E.out) });
    ctx.restore();
    ctx.restore();
  },

  cues(add) {
    add(4, 'tick', { note: 62 });
    add(8, 'stab', { i: 6, soft: true });
    [44, 52, 60].forEach((fr, i) => add(fr, 'pop', { note: 72 + i * 4 }));
    add(16, 'counter', { dur: 30 });
  },
};
