// S02.7 — speed round (3 s). Six full-frame flash cards cut on eighths and quarters, then they all
// snap into one row: the six skills, and a pointer to what else is behind them.
import { p, e, clamp, lerp } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, fillRR } from '../core/canvas.js';
import { txt, ga, lineMask } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { SKILLS } from './_chrome.js';

export const CARD_AT = [0, 15, 30, 45, 75, 105], GRID = 135;
const CARDS = [
  { icon: 'code', bg: C.ink, fg: C.bone, ac: C.red },
  { icon: 'bug', bg: C.red, fg: C.ink, ac: C.bone },
  { icon: 'pen', bg: C.bone, fg: C.ink, ac: C.red },
  { icon: 'chart', bg: C.ink, fg: C.bone, ac: C.azure },
  { icon: 'cursor', bg: C.red, fg: C.ink, ac: C.bone },
  { icon: 'spark', bg: C.ink, fg: C.bone, ac: C.red },
];
const MORE = ['重构', '测试', '文档', '部署', '调研', '脚本'];
const current = (f) => {
  let i = -1;
  for (let k = 0; k < CARD_AT.length; k++) if (f >= CARD_AT[k]) i = k;
  return i;
};

export default {
  id: 's02_recap',
  name: '快闪',
  en: 'RECAP',

  fx(f, fx) {
    fx.bloom = 0.6;
    const i = current(f);
    if (i >= 0 && f < GRID) {
      const u = f - CARD_AT[i];
      fx.ca = 0.009 * (1 - p(u, 0, 6));
      const light = CARDS[i].bg !== C.ink;
      fx.threshold = light ? 0.98 : 0.72;
      fx.bloom = light ? 0.2 : 0.6;
      fx.vig = light ? 0.16 : 0.38;
      fx.glitch = 0.35 * (1 - p(u, 0, 4));
    }
  },
  mb: (f) => {
    const i = current(f);
    return i >= 0 && f < GRID && f - CARD_AT[i] < 12 ? 6 : f >= GRID - 4 && f < GRID + 24 ? 4 : 1;
  },

  draw(ctx, f, env) {
    const { W, H } = env;
    // ---- flash cards ----
    const i = f < GRID ? current(f) : -1;
    if (i >= 0) {
      const c = CARDS[i], u = f - CARD_AT[i], dir = i % 2 ? 1 : -1;
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, W, H);
      const push = 1 + 0.06 * p(u, 0, 40);
      ctx.save();
      cam(ctx, W, H, { zoom: push, x: -dir * 30 * (1 - e(u, 0, 12, E.out)) });
      // oversized index, creeping
      ctx.save();
      ctx.translate(1560, 930);
      ctx.scale(1.18 - 0.08 * p(u, 0, 30), 1.18 - 0.08 * p(u, 0, 30));
      txt(ctx, SKILLS[i][0], 0, 0, { font: F.enX(620, 125, 900), color: rgba(c.fg, 0.08), align: 'center' });
      ctx.restore();
      // icon lands with a bounce
      const ik = e(u, 0, 12, (t) => outBack(t, 2.2));
      icon(ctx, c.icon, 1560, 330, 190 * ik, c.ac, { lw: 1.7, k: e(u, 0, 9, E.out) });
      // the word whips in from the side
      const wk = e(u, 0, 11, E.out);
      const beat = i >= 4 ? 1 - 0.12 * Math.sin(clamp((u - 0) / 14) * Math.PI) : 1;
      txt(ctx, SKILLS[i][1], 200 + dir * 900 * (1 - wk), 690, { font: F.zh(270, 900 * beat), color: c.fg });
      const ek = e(u, 1, 11, E.out);
      txt(ctx, SKILLS[i][2], 212 - dir * 600 * (1 - ek), 330, { font: F.enX(62, 125, 900), color: c.ac, ls: 12 });
      ctx.fillStyle = c.ac;
      ctx.globalAlpha = ga(e(u, 2, 10, E.out));
      ctx.fillRect(212, 372, 520 * e(u, 2, 16, E.out), 5);
      ctx.globalAlpha = 1;
      // frame ticks
      for (let k = 0; k < 6; k++) {
        ctx.globalAlpha = k <= i ? 1 : 0.25;
        ctx.fillStyle = rgba(c.fg, 0.6);
        ctx.fillRect(160 + k * 44, 960, k === i ? 30 + 8 * Math.sin(clamp(u / 12) * Math.PI) : 30, 5);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    // ---- the row ----
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    cam(ctx, W, H, { zoom: 1 + 0.02 * p(f, GRID, 45) });
    lineMask(ctx, '这些，只是开始', 960, 318, e(f, GRID + 2, 18, E.out), { font: F.zh(66, 900), color: C.bone, align: 'center', pad: 12 });
    const tw = 272, gap = 22, x0 = (W - (6 * tw + 5 * gap)) / 2, ty = 400;
    CARDS.forEach((c, k) => {
      const kk = e(f, GRID + 4 + k * 3, 18, (t) => outBack(t, 1.8));
      if (kk <= 0) return;
      const x = x0 + k * (tw + gap), y = ty + (1 - kk) * 60;
      ctx.save();
      ctx.translate(x + tw / 2, y + 150);
      ctx.scale(lerp(0.6, 1, kk), lerp(0.6, 1, kk));
      ctx.translate(-(x + tw / 2), -(y + 150));
      ctx.globalAlpha = clamp(kk * 2);
      fillRR(ctx, x, y, tw, 300, 22, c.bg === C.ink ? C.panel : c.bg);
      icon(ctx, c.icon, x + tw / 2, y + 108, 84, c.ac, { lw: 2 });
      txt(ctx, SKILLS[k][1], x + tw / 2, y + 208, { font: F.zh(40, 900), color: c.fg, align: 'center' });
      txt(ctx, SKILLS[k][2], x + tw / 2, y + 244, { font: F.mono(16, 500), color: c.bg === C.ink ? C.mist : rgba(c.fg, 0.6), align: 'center', ls: 3 });
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    // …and what else
    const mk = e(f, GRID + 26, 20, E.out);
    txt(ctx, '还有', 710 - 40 * (1 - mk), 800, { font: F.zh(30, 500), color: C.mist, align: 'right', alpha: mk });
    MORE.forEach((s, k) => {
      const a = mk * p(f, GRID + 28 + k * 3, 10);
      if (a <= 0) return;
      const x = 960 - 250 + k * 100;
      fillRR(ctx, x - 44, 772, 88, 40, 20, rgba(C.bone, 0.08));
      txt(ctx, s, x, 800, { font: F.zh(22, 500), color: C.bone, align: 'center', alpha: a });
    });
    ctx.restore();
  },

  cues(add) {
    CARD_AT.forEach((fr, i) => add(fr, 'stab', { i }));
    CARDS.forEach((c, k) => add(GRID + 4 + k * 3, 'pop', { note: 62 + k * 4 }));
    add(GRID + 28, 'shine', { dur: 20 });
  },
};
