// S02.4 — 04 data (4 s, paper theme). The film's own edit decision list: a table of scene lengths whose
// rows lift off and stack into a bar chart of where the 5,400 frames go. Real numbers, no sample data.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, fillRR, line } from '../core/canvas.js';
import { txt, width, ga, lineMask, fmtInt } from '../core/text.js';
import { F } from '../core/fonts.js';
import { EDL, ACTS, TOTAL_FRAMES } from '../edl.js';
import { skillChrome } from './_chrome.js';

const ROWS = EDL.map((x, i) => ({ ...x, i }));
const ACT_COLOR = [C.ink, C.red, C.azure, C.ink, C.red];
const T = { x: 160, w: 600, y0: 344, rh: 38 };
const CH = { x0: 930, base: 856, bw: 128, gap: 38, k: 12.6 }; // k = px per second
const FLY = 74, FLY_DUR = 28, LABEL = 150, CALLOUT = 178;
const ZF = F.zh(25, 500), MF = F.mono(21, 500);

// where each row lands: (bar index, cell bottom in px above the baseline, cell height)
const TARGET = (() => {
  const out = [];
  const below = ACTS.map(() => 0);
  for (const r of ROWS) {
    const h = (r.dur / 60) * CH.k;
    out.push({ b: r.act, y: below[r.act], h });
    below[r.act] += h;
  }
  return out;
})();
export const ACT_SECONDS = ACTS.map((_, a) => EDL.filter((x) => x.act === a).reduce((s, x) => s + x.dur, 0) / 60);

export default {
  id: 's02_data',
  name: '数据',
  en: 'DATA',

  fx(f, fx) {
    fx.threshold = 0.98;
    fx.bloom = 0.22;
    fx.vig = 0.2;
    fx.contrast = 1.03;
    fx.grain = 0.024;
  },
  mb: (f) => (f >= FLY - 4 && f < FLY + 60 + FLY_DUR ? 4 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.bone;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    cam(ctx, W, H, { zoom: 1 + 0.025 * p(f, 0, 240) });

    // headline
    lineMask(ctx, '5,400 帧，', 160, 236, e(f, 4, 22, E.out), { font: F.zh(62, 900), color: C.ink, pad: 12 });
    const w1 = width(ctx, F.zh(62, 900), '5,400 帧，');
    lineMask(ctx, '花在哪儿了？', 160 + w1, 236, e(f, 10, 22, E.out), { font: F.zh(62, 900), color: C.red, pad: 12 });

    // the chart's geometry: it starts on the right, then glides to the centre and widens once the table is gone
    const glide = e(f, 160, 40, E.io);
    const ch = { x0: lerp(CH.x0, 356, glide), bw: lerp(CH.bw, 200, glide), gap: lerp(CH.gap, 52, glide) };
    const chartRight = () => ch.x0 + 5 * (ch.bw + ch.gap) - ch.gap;

    // table header (leaves with the rows)
    const hk = e(f, 6, 14, E.out) * (1 - e(f, FLY + 10, 20, E.io));
    ctx.globalAlpha = ga(0.6 * hk);
    ctx.fillStyle = C.ink;
    ctx.fillRect(T.x, T.y0 - 52, T.w, 1.5);
    ctx.globalAlpha = 1;
    txt(ctx, '场景', T.x, T.y0 - 20, { font: F.monoZh(20, 500), color: C.ash, alpha: hk, ls: 2 });
    txt(ctx, '帧', T.x + 410, T.y0 - 20, { font: F.monoZh(20, 500), color: C.ash, alpha: hk });
    txt(ctx, '时长', T.x + T.w, T.y0 - 20, { font: F.monoZh(20, 500), color: C.ash, alpha: hk, align: 'right', ls: 2 });

    // axis
    const ax = e(f, LABEL - 10, 20, E.out);
    ctx.fillStyle = C.ink;
    ctx.fillRect(ch.x0 - 24, CH.base, (chartRight() - ch.x0 + 48) * ax, 2);

    // ---- rows → bars ----
    ROWS.forEach((r, i) => {
      const inK = e(f, 8 + i * 2.4, 14, E.out);
      if (inK <= 0) return;
      const k = e(f, FLY + i * 3.6, FLY_DUR, E.io);
      const col = ACT_COLOR[r.act];
      const tg = TARGET[i];
      // source row / destination cell
      const sx = T.x, sy = T.y0 + i * T.rh - 25, sw = T.w, sh = 32;
      const dx = ch.x0 + tg.b * (ch.bw + ch.gap), dw = ch.bw, dh = tg.h - 3;
      const dy = CH.base - tg.y - tg.h;
      const arc = Math.sin(k * Math.PI) * (90 + 50 * hash(i * 3 + 1));
      const x = lerp(sx, dx, k), y = lerp(sy, dy, k) - arc;
      const w = lerp(sw, dw, k), h = lerp(sh, dh, k);
      // picked flash right before take-off
      const pick = (1 - p(f, FLY + i * 3.6 - 8, 8)) * (f >= FLY + i * 3.6 - 8 ? 1 : 0);
      if (k < 1) {
        fillRR(ctx, sx, sy, sw, sh, 6, rgba(C.ink, 0.07 * pick));
        // micro bar inside the row
        fillRR(ctx, T.x + 440, sy + 11, (r.dur / 600) * 150 * inK, 10, 5, rgba(col, 0.35));
        txt(ctx, r.name, T.x + 4, sy + 23, { font: ZF, color: C.ink, alpha: inK * (1 - k) });
        txt(ctx, fmtInt(r.dur), T.x + 410, sy + 23, { font: MF, color: C.ash, alpha: inK * (1 - k) });
        txt(ctx, (r.dur / 60).toFixed(0) + 's', T.x + T.w - 4, sy + 23, { font: MF, color: C.ash, alpha: inK * (1 - k), align: 'right' });
      }
      if (k > 0) {
        const settle = e(f, FLY + i * 3.6 + FLY_DUR - 2, 10, E.out);
        ctx.save();
        ctx.translate(x + w / 2, y + h);
        ctx.scale(1 + 0.1 * (1 - settle) * k, 1);
        ctx.translate(-(x + w / 2), -(y + h));
        fillRR(ctx, x, y, w, h, lerp(6, 0, k), k < 1 ? rgba(col, 0.25 + 0.75 * k) : col);
        ctx.restore();
      }
    });

    // ---- labels on the landed bars ----
    ACTS.forEach((name, a) => {
      const k = e(f, LABEL + a * 5, 20, E.out);
      if (k <= 0) return;
      const bx = ch.x0 + a * (ch.bw + ch.gap) + ch.bw / 2;
      const secs = ACT_SECONDS[a];
      const v = Math.round(secs * E.out(p(f, LABEL + a * 5, 26)));
      const pct = Math.round((secs / (TOTAL_FRAMES / 60)) * 100);
      const hot = a === 1 && f >= CALLOUT;
      txt(ctx, `${v}s`, bx, CH.base - secs * CH.k - 22, { font: F.en(54, 900), color: hot ? C.red : C.ink, align: 'center', alpha: k });
      txt(ctx, name, bx, CH.base + 44, { font: F.zh(26, a === 1 ? 700 : 500), color: hot ? C.red : C.ink, align: 'center', alpha: k });
      txt(ctx, `${pct}%`, bx, CH.base + 74, { font: F.mono(19, 500), color: C.ash, align: 'center', alpha: k });
    });

    // callout bracket over the longest act, above its value label
    const ck = e(f, CALLOUT, 20, E.out);
    if (ck > 0) {
      const bx = ch.x0 + (ch.bw + ch.gap), top = CH.base - ACT_SECONDS[1] * CH.k - 124, span = ch.bw;
      ctx.strokeStyle = rgba(C.red, ck);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      line(ctx, bx + 14, top + 26, bx + 14, top);
      ctx.stroke();
      line(ctx, bx + 14, top, lerp(bx + 14, bx + span - 14, ck), top);
      ctx.stroke();
      line(ctx, bx + span - 14, top, bx + span - 14, top + 26);
      ctx.stroke();
      // caption sits between the bracket and the value label, clear of both
      txt(ctx, '超过三分之一的篇幅，用来展示“能做什么”', bx + span / 2, top + 50, { font: F.zh(24, 600), color: C.red, align: 'center', alpha: e(f, CALLOUT + 8, 14, E.out) });
    }
    // grand total under the chart
    txt(ctx, `合计 ${fmtInt(TOTAL_FRAMES)} 帧 · ${(TOTAL_FRAMES / 60).toFixed(0)} 秒 · ${EDL.length} 场`, chartRight(), 962, {
      font: F.monoZh(22, 500), color: C.ash, align: 'right', alpha: e(f, LABEL + 20, 18, E.out),
    });
    ctx.restore();
    skillChrome(ctx, f, 240, { n: 3, light: true, caption: '把杂乱的数据，变成一眼能懂的图', captionAt: 176 });
  },

  cues(add) {
    for (let i = 0; i < ROWS.length; i += 2) add(Math.round(8 + i * 2.4), 'tick', { soft: true });
    for (let i = 0; i < ROWS.length; i++) add(Math.round(FLY + i * 3.6), 'note', { inst: 'pluck', note: 50 + i * 1.6, vel: 0.5 });
    for (let a = 0; a < ACTS.length; a++) add(LABEL + a * 5, 'pop', { note: 74 + a * 3 });
    add(CALLOUT, 'blip', { note: 88 });
  },
};
