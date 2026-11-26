// S04.3 — pipeline + numbers (6 s). How a frame becomes a file: the real pipeline, lit up in order,
// and the measured statistics of this very film.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { fillRR, strokeCircle, fillCircle, line, poly } from '../core/canvas.js';
import { txt, width, lineMask, fmtInt } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { STATS, RENDER } from '../_data.js';
import { makingHeader } from './s04_title.js';

const Y = 356, SIZE = 124, X0 = 186, PITCH = 310;
const STEPS = [
  ['code', 'scenes/*.js', `${STATS.scenes} 个场景`],
  ['play', 'renderFrame(f)', '帧号是唯一的输入'],
  ['monitor', '无头 Chrome · GPU', 'Canvas 2D + WebGL'],
  ['film', '无损 PNG 序列', `${fmtInt(STATS.frames)} 帧`],
  ['cpu', 'x264 · CRF 17', '60 fps · 1920×1080'],
  ['music', '配乐 · 代码合成', '120 BPM'],
];
const NUMS = [
  [STATS.frames, '帧', '每一帧都是算出来的'],
  [STATS.seconds, '秒', '90 秒 · 16 场 · 15 次转场'],
  [STATS.linesTotal, '行代码', `${STATS.files} 个文件`],
  [0, '个素材', '没有图片、视频、音频素材'],
];
const FONT_COUNT = 4;

export default {
  id: 's04_pipeline',
  name: '渲染管线',
  en: 'PIPELINE',

  fx(f, fx) {
    fx.bloom = 0.55;
    fx.fade = 1 - 0.35 * p(f, 330, 30);
  },
  mb: (f) => (f < 20 ? 3 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    lineMask(ctx, '从代码，到你能播放的文件', 160, 236, e(f, 2, 22, E.out), { font: F.zh(38, 700), color: C.bone, pad: 10 });

    // ---- the pipeline ----
    STEPS.forEach((st, i) => {
      const x = X0 + i * PITCH;
      const k = e(f, 16 + i * 17, 20, (t) => outBack(t, 1.8));
      const lit = f >= 30 + i * 17;
      if (i > 0) {
        const lx0 = x - PITCH + SIZE / 2 + 4, lx1 = x - SIZE / 2 - 4;
        const lk = e(f, 8 + i * 17, 14, E.out);
        line(ctx, lx0, Y, lerp(lx0, lx1, lk), Y);
        ctx.strokeStyle = rgba(C.bone, 0.2);
        ctx.lineWidth = 2;
        ctx.stroke();
        // a pulse running along the wire into the next stage
        const u = ((f - (12 + i * 17)) / 17);
        if (u > 0 && u < 1) {
          fillCircle(ctx, lerp(lx0, lx1, u), Y, 6, '#fff3ea');
          fillCircle(ctx, lerp(lx0, lx1, u), Y, 14, rgba(C.red, 0.35));
        }
      }
      if (k <= 0) return;
      ctx.save();
      ctx.translate(x, Y);
      ctx.scale(k, k);
      fillRR(ctx, -SIZE / 2 - 2, -SIZE / 2 - 2, SIZE + 4, SIZE + 4, 30, rgba(C.bone, 0.07));
      fillRR(ctx, -SIZE / 2, -SIZE / 2, SIZE, SIZE, 28, lit ? C.red : C.panel);
      icon(ctx, st[0], 0, 0, 58, lit ? '#1a0a04' : C.bone, { lw: 1.8, k: e(f, 16 + i * 17, 16, E.out) });
      ctx.restore();
      if (lit && f < 30 + i * 17 + 30) {
        const s = f - (30 + i * 17);
        ctx.globalAlpha = 1 - s / 30;
        strokeCircle(ctx, x, Y, SIZE / 2 + 60 * E.out(s / 30), C.red, 3);
        ctx.globalAlpha = 1;
      }
      txt(ctx, st[1], x, Y + 116, { font: F.zh(27, 700), color: lit ? C.bone : C.mist, align: 'center', alpha: clamp(k * 1.5) });
      txt(ctx, st[2], x, Y + 148, { font: F.monoZh(18, 500), color: lit ? C.red : C.dim, align: 'center', alpha: clamp(k * 1.5) });
    });
    // the result: picture + music → one file
    const fk = e(f, 124, 22, (t) => outBack(t, 1.6));
    if (fk > 0) {
      const cxp = X0 + 4.5 * PITCH, cy = 600;
      for (const i of [4, 5]) {
        const x = X0 + i * PITCH;
        line(ctx, x, Y + 176, lerp(x, cxp, e(f, 116 + (i - 4) * 6, 16, E.io)), lerp(Y + 176, cy - 26, e(f, 116 + (i - 4) * 6, 16, E.io)));
        ctx.strokeStyle = rgba(C.bone, 0.2);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(cxp, cy);
      ctx.scale(fk, fk);
      const label = 'zcode-intro.mp4';
      const lw = width(ctx, F.mono(24, 700), label) + 92;
      fillRR(ctx, -lw / 2, -26, lw, 52, 14, C.bone);
      poly(ctx, [[-lw / 2 + 26, -8], [-lw / 2 + 34, 8], [-lw / 2 + 18, 8]]);
      ctx.fillStyle = C.red;
      ctx.fill();
      txt(ctx, label, -lw / 2 + 48, 8, { font: F.mono(24, 700), color: C.ink });
      ctx.restore();
    }

    // ---- the numbers ----
    const nk = e(f, 170, 20, E.out);
    if (nk > 0) {
      ctx.fillStyle = rgba(C.bone, 0.1 * nk);
      ctx.fillRect(160, 650, 1600 * e(f, 170, 30, E.out), 1.5);
    }
    NUMS.forEach(([val, unit, note], i) => {
      const k = e(f, 178 + i * 9, 36, E.out);
      if (k <= 0) return;
      const x = 160 + i * 410;
      const vf = F.enX(88, 125, 900);
      txt(ctx, fmtInt(val * k), x, 800, { font: vf, color: i === 3 ? C.red : C.bone, alpha: clamp(k * 3) });
      txt(ctx, unit, x, 852, { font: F.zh(30, 600), color: i === 3 ? C.red : C.mist, alpha: clamp(k * 3) });
      txt(ctx, note, x, 888, { font: F.zh(19, 400), color: C.dim, alpha: clamp((k - 0.5) * 2) });
    });
    // how it was rendered
    const rk = e(f, 222, 20, E.out);
    const renderNote = RENDER.seconds
      ? `${RENDER.workers} 个无头 Chrome 并行，渲染约 ${(RENDER.seconds / 60).toFixed(1)} 分钟`
      : `${RENDER.workers ?? 8} 个无头 Chrome 并行渲染`;
    txt(ctx, `${STATS.fps} fps · 1920 × 1080 · ${FONT_COUNT} 款开源可变字体 · ${renderNote}`, 160, 962, {
      font: F.monoZh(21, 500), color: C.mist, alpha: rk,
    });
    ctx.restore();
    makingHeader(ctx, f, 360, '03', '渲染管线', 'PIPELINE');
  },

  cues(add) {
    STEPS.forEach((st, i) => {
      add(16 + i * 17, 'tick', { note: 57 + i * 3 });
      add(30 + i * 17, 'pop', { note: 69 + i * 3, vel: 0.6 });
    });
    add(124, 'stamp', { soft: true });
    NUMS.forEach((n, i) => add(178 + i * 9, 'counter', { dur: 36 }));
    add(222, 'blip', { note: 84, soft: true });
  },
};
