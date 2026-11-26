// S04.1 — code ↔ frame (8 s). Left: the real renderFrame() from film.js, typed out. Right: that very function's
// output — the title scene drawn live. Then the timeline is scrubbed to prove any frame can be computed directly.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { make, fillRR, strokeRR, strokeCircle, fillCircle, line, rr } from '../core/canvas.js';
import { txt, width, ga, lineMask, fmtInt } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { typedCode } from '../core/code.js';
import { SOURCE } from '../_data.js';
import { makingHeader } from './s04_title.js';
import title from './s01_title.js';

const CP = { x: 100, y: 200, w: 880, h: 760 }; // code
const OP = { x: 1030, y: 200, w: 790, h: 760 }; // output
const VX = OP.x + 26, VY = OP.y + 58, VW = 738, VH = 415;
const CODE = SOURCE.renderFrame.split('\n');
const CF = F.monoZh(24, 450), LH = 35, NUM = F.mono(18, 500);
const TOTAL = CODE.reduce((n, l) => n + l.length, 0);
const TYPE = [24, 178], PLAY = 50, SCRUB = [300, 424];
const TRACE = ['const F = Math.round', 'const f = clamp', 'locate(f)', 'fx = BASE_FX', 'const samples', 'for (let k', 'composite(sub', 'ctxAcc.globalAlpha', 'post.render']
  .map((s) => CODE.findIndex((l) => l.includes(s)))
  .filter((i) => i >= 0);

// the demo clock: play the title's opening, then jump around at random, then settle
const demoTime = (f) => {
  if (f < PLAY) return 0;
  if (f < SCRUB[0]) return (f - PLAY) * 0.8;
  if (f < SCRUB[1]) {
    const k = Math.floor((f - SCRUB[0]) / 8), u = ((f - SCRUB[0]) % 8) / 8;
    const at = (j) => Math.floor(hash(j * 7 + 1) * 470);
    return lerp(at(k), at(k + 1), E.io(u));
  }
  const last = Math.floor(hash((Math.floor((SCRUB[1] - SCRUB[0]) / 8)) * 7 + 1) * 470);
  return lerp(last, 200, e(f, SCRUB[1], 12, E.io));
};

let BUF = null, BCTX = null;

export default {
  id: 's04_split',
  name: '代码与画面',
  en: 'CODE ↔ FRAME',

  fx(f, fx) {
    fx.bloom = 0.5;
  },
  mb: (f) => (f >= SCRUB[0] && f < SCRUB[1] ? 3 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    const t = demoTime(f);

    // ---- output of the code: the title scene, drawn live into a buffer ----
    if (!BUF) {
      BUF = make(1920, 1080);
      BCTX = BUF.getContext('2d');
    }
    const ok = e(f, PLAY - 10, 22, E.out);
    if (ok > 0) {
      BCTX.setTransform(1, 0, 0, 1, 0, 0);
      BCTX.globalAlpha = 1;
      title.draw(BCTX, t, { W: 1920, H: 1080, f: t, t: t / 60, gf: f, fx: {}, clip: null });
    }

    // ---- code panel ----
    const ck = e(f, 0, 24, E.out);
    ctx.save();
    ctx.translate((1 - ck) * -80, 0);
    panel(ctx, CP, 'film/src/film.js', 'renderFrame()', C.red, ck);
    ctx.save();
    rr(ctx, CP.x, CP.y, CP.w, CP.h, 20);
    ctx.clip();
    ctx.translate(CP.x, CP.y);
    const typed = TOTAL * p(f, TYPE[0], TYPE[1] - TYPE[0]);
    let left = typed, active = f >= TYPE[1] + 8 ? TRACE[Math.floor(f / 9) % TRACE.length] : -1;
    for (let i = 0; i < CODE.length; i++) {
      const y = 92 + i * LH;
      const n = clamp(left / CODE[i].length) * CODE[i].length;
      left -= CODE[i].length;
      if (n <= 0) break;
      if (i === active) {
        fillRR(ctx, 14, y - 27, CP.w - 28, 34, 6, rgba(C.red, 0.13));
        ctx.fillStyle = C.red;
        ctx.fillRect(14, y - 27, 4, 34);
      }
      txt(ctx, String(i + 1), 62, y, { font: NUM, color: i === active ? C.red : C.dim, align: 'right' });
      // the one long line in the real source is condensed to fit rather than clipped
      const avail = CP.w - 124;
      const fit = Math.min(1, avail / Math.max(1, width(ctx, CF, CODE[i])));
      let x;
      if (fit < 1) {
        ctx.save();
        ctx.translate(96, 0);
        ctx.scale(fit, 1);
        x = typedCode(ctx, CODE[i], Math.floor(n), 0, y, CF) * fit + 96;
        ctx.restore();
      } else x = typedCode(ctx, CODE[i], Math.floor(n), 96, y, CF);
      if (n < CODE[i].length || (i === CODE.length - 1 && f < TYPE[1] + 14)) {
        if (f % 16 < 10 || f < TYPE[1]) {
          ctx.fillStyle = C.red;
          ctx.fillRect(x + 2, y - 23, 3, 27);
        }
      }
    }
    ctx.restore();
    ctx.restore();

    // ---- output panel ----
    ctx.save();
    ctx.translate((1 - ok) * 80, 0);
    panel(ctx, OP, 'canvas 1920 × 1080', 'LIVE', C.mint, ok);
    if (ok > 0) {
      ctx.save();
      rr(ctx, VX, VY, VW, VH, 12);
      ctx.clip();
      ctx.drawImage(BUF, VX, VY, VW, VH);
      // a cheap bloom: a blurred copy added back on top
      ctx.globalCompositeOperation = 'lighter';
      ctx.filter = 'blur(16px)';
      ctx.globalAlpha = 0.32 * ok;
      ctx.drawImage(BUF, VX, VY, VW, VH);
      ctx.restore();
      ctx.save();
      rr(ctx, VX, VY, VW, VH, 12);
      ctx.strokeStyle = rgba(C.bone, 0.14);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // timeline strip under the picture
      const tx = VX, ty = VY + VH + 44, tw = VW;
      const scrubbing = f >= SCRUB[0] && f < SCRUB[1];
      const kf = F.monoZh(20, 600);
      txt(ctx, `t = ${(t / 60).toFixed(2)} s`, tx, ty - 16, { font: kf, color: C.bone, alpha: ok });
      txt(ctx, `frame ${Math.round(t)}`, tx + tw, ty - 16, { font: kf, color: scrubbing ? C.red : C.mist, align: 'right', alpha: ok });
      fillRR(ctx, tx, ty, tw, 6, 3, rgba(C.bone, 0.12));
      const u = clamp(t / 480);
      fillRR(ctx, tx, ty, tw * u, 6, 3, C.red);
      fillCircle(ctx, tx + tw * u, ty + 3, 9 * ok, scrubbing ? '#ffffff' : C.red);
      if (scrubbing) txt(ctx, '↔ 拖到任意一帧：不用从头播放，直接算出来', tx + tw / 2, ty + 44, { font: F.zh(24, 600), color: C.red, align: 'center', alpha: ok });
      else txt(ctx, '画面 = f(时间)', tx + tw / 2, ty + 44, { font: F.zh(24, 500), color: C.mist, align: 'center', alpha: ok * e(f, PLAY + 20, 16, E.out) });

      // variable watch: what the highlighted line is working with
      const wx = OP.x + 26, wy = OP.y + 590;
      const wk = e(f, TYPE[1] + 4, 18, E.out);
      txt(ctx, 'WATCH', wx, wy, { font: F.mono(17, 700), color: C.mist, ls: 4, alpha: wk });
      ctx.fillStyle = rgba(C.bone, 0.1);
      ctx.fillRect(wx, wy + 12, OP.w - 52, 1.5);
      const samples = title.mb ? Math.max(1, Math.round(title.mb(t))) : 1;
      const k = samples > 1 ? Math.floor(f) % samples : 0;
      const rows = [
        ['f', `${Math.round(t)}`, '帧号（唯一的输入）'],
        ['samples', `${samples}`, samples > 1 ? '运动模糊：子采样数' : '运动模糊：关闭'],
        ['k', `${k}`, '当前子采样'],
        ['alpha', `${(1 / (k + 1)).toFixed(3)}`, '叠加权重 = 1 / (k + 1)'],
      ];
      rows.forEach(([a, b, c], i) => {
        const y = wy + 46 + i * 32;
        txt(ctx, a, wx, y, { font: F.mono(21, 500), color: C.sky, alpha: wk });
        txt(ctx, b, wx + 170, y, { font: F.mono(21, 700), color: C.red, alpha: wk });
        txt(ctx, c, wx + 290, y, { font: F.zh(19, 400), color: C.mist, alpha: wk });
      });
    }
    ctx.restore();

    makingHeader(ctx, f, 480, '01', '代码与画面', 'CODE ↔ FRAME');
    const cap = e(f, 60, 22, E.out);
    lineMask(ctx, '右边这幅画面，就是左边这段代码算出来的。', 160, 1012, cap, { font: F.zh(28, 400), color: C.mist, pad: 8 });
  },

  cues(add) {
    for (let i = 0; i < 34; i++) add(Math.round(TYPE[0] + (i / 34) * (TYPE[1] - TYPE[0])), 'key', { code: true });
    add(PLAY - 10, 'pop', { note: 84 });
    add(SCRUB[0], 'scrub', { dur: SCRUB[1] - SCRUB[0] });
    add(SCRUB[1], 'blip', { note: 88 });
  },
};

// A window with a title bar: name on the left, a coloured tag on the right.
function panel(ctx, r, name, tag, tagColor, alpha) {
  const a = clamp(alpha * 1.4);
  ctx.globalAlpha = a;
  fillRR(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 22, rgba(C.bone, 0.075));
  fillRR(ctx, r.x, r.y, r.w, r.h, 20, C.panel);
  ctx.save();
  rr(ctx, r.x, r.y, r.w, r.h, 20);
  ctx.clip();
  ctx.fillStyle = C.panel2;
  ctx.fillRect(r.x, r.y, r.w, 48);
  ctx.fillStyle = rgba(C.bone, 0.07);
  ctx.fillRect(r.x, r.y + 48, r.w, 1.5);
  ctx.restore();
  ctx.globalAlpha = 1;
  txt(ctx, name, r.x + 26, r.y + 32, { font: F.mono(21, 600), color: C.bone, alpha: a });
  txt(ctx, tag, r.x + r.w - 26, r.y + 32, { font: F.mono(18, 700), color: tagColor, align: 'right', ls: 3, alpha: a });
}
