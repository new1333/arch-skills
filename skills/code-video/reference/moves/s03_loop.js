// S03 — how I work (10 s). The film finally breathes: a technical-drawing loop, one node lit per bar,
// each stop annotated. Then the dot closes the loop. Slow camera, thin lines, four bell notes.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, fillRR, fillCircle, strokeCircle, line } from '../core/canvas.js';
import { txt, width, ga, lineMask, charReveal } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { noise1 } from '../core/rng.js';

const CX = 960, CY = 548, R = 246;
const ARRIVE = [90, 210, 330, 450], CLOSE = 570;
export const STEPS = [
  { icon: 'eye', zh: '理解', en: 'UNDERSTAND', lines: ['先读代码，再提问。', '弄清你真正要的是什么。'], block: [1092, 236, 'left'] },
  { icon: 'doc', zh: '规划', en: 'PLAN', lines: ['拆成能验证的小步骤。', '先对齐，再动手。'], block: [1322, 606, 'left'] },
  { icon: 'terminal', zh: '执行', en: 'ACT', lines: ['写代码、跑命令，改到能跑。', '长任务并行推进。'], block: [828, 806, 'right'] },
  { icon: 'check', zh: '验证', en: 'VERIFY', lines: ['跑测试、看结果，不靠猜。', '不对，就回到第一步。'], block: [598, 494, 'right'] },
];
const ANG = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
const nodePos = (i) => [CX + Math.cos(ANG[i]) * R, CY + Math.sin(ANG[i]) * R];
// angle of the travelling dot
const dotAngle = (f) => {
  const t = clamp(f / 120);
  if (f < ARRIVE[0]) return ANG[0];
  const leg = Math.min(3, Math.floor((f - ARRIVE[0]) / 120));
  const k = E.softIo(clamp((f - ARRIVE[0] - leg * 120) / 120));
  return ANG[0] + (leg + k) * (Math.PI / 2);
};

export default {
  id: 's03_loop',
  name: '工作方式',
  en: 'HOW I WORK',

  fx(f, fx) {
    fx.bloom = 0.55;
    fx.ca = 0.004 * (1 - p(f, 0, 12));
  },
  mb: () => 1,

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    cam(ctx, W, H, { zoom: 1.02 + 0.06 * p(f, 0, 600) });

    // dot lattice with a whisper of parallax
    const gk = p(f, 0, 40);
    ctx.fillStyle = rgba(C.bone, 0.09 * gk);
    const ox = noise1(f * 0.01) * 10, oy = noise1(f * 0.01 + 9) * 10;
    for (let y = 60; y < H; y += 48) for (let x = 60 + ((((y / 48) | 0) % 2) * 24); x < W; x += 48) ctx.fillRect(x + ox, y + oy, 2, 2);

    // heading
    lineMask(ctx, '我怎么工作', 160, 150, e(f, 6, 22, E.out), { font: F.zh(58, 900), color: C.bone, pad: 10 });
    txt(ctx, 'HOW I WORK', 160, 196, { font: F.mono(20, 500), color: C.red, ls: 5, alpha: e(f, 16, 16, E.out) });
    txt(ctx, '一遍遍转，直到做对', W - 160, 150, { font: F.zh(26, 400), color: C.mist, align: 'right', alpha: e(f, 30, 20, E.out) });

    // the ring, drawn on from the top
    const rk = e(f, 0, 46, E.io);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(C.bone, 0.26);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(CX, CY, R, ANG[0], ANG[0] + TAU * rk);
    ctx.stroke();
    // tick marks every 15°, majors every 90°
    if (rk > 0) {
      for (let i = 0; i < 24 * rk; i++) {
        const a = ANG[0] + (i / 24) * TAU, major = i % 6 === 0, l = major ? 16 : 7;
        line(ctx, CX + Math.cos(a) * (R + 14), CY + Math.sin(a) * (R + 14), CX + Math.cos(a) * (R + 14 + l), CY + Math.sin(a) * (R + 14 + l));
        ctx.strokeStyle = rgba(C.bone, major ? 0.4 : 0.18);
        ctx.lineWidth = major ? 2 : 1.2;
        ctx.stroke();
      }
      // a second, dashed ring slowly counter-rotating
      ctx.setLineDash([2, 14]);
      ctx.lineDashOffset = -f * 0.5;
      ctx.strokeStyle = rgba(C.bone, 0.14 * rk);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(CX, CY, R + 64, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // centre: step counter, then the closing line
    const done = ARRIVE.filter((a) => f >= a).length;
    const ck = e(f, 478, 24, E.out);
    if (ck > 0) {
      lineMask(ctx, '循环，直到做对', CX, CY + 18, ck, { font: F.zh(62, 900), color: C.bone, align: 'center', pad: 12 });
      txt(ctx, 'LOOP UNTIL IT IS RIGHT', CX, CY + 66, { font: F.mono(18, 500), color: C.mist, align: 'center', ls: 5, alpha: e(f, 496, 18, E.out) });
    } else if (f >= ARRIVE[0]) {
      txt(ctx, `${done}`, CX, CY + 34, { font: F.enX(150, 125, 900), color: rgba(C.bone, 0.92), align: 'center' });
      txt(ctx, '/ 4 步', CX + 96, CY + 30, { font: F.monoZh(24, 500), color: C.mist, align: 'left' });
      txt(ctx, STEPS[Math.min(3, done - 1)].zh, CX, CY + 86, { font: F.zh(30, 500), color: C.red, align: 'center' });
    }

    // nodes
    STEPS.forEach((st, i) => {
      const nk = e(f, 40 + i * 9, 20, (t) => outBack(t, 1.8));
      if (nk <= 0) return;
      const [x, y] = nodePos(i);
      const arrive = ARRIVE[i];
      const live = f >= arrive;
      const since = f - arrive;
      const pulse = live ? Math.exp(-since / 9) : 0;
      const r = 56;
      // arrival shockwave
      if (live && since < 46) {
        ctx.globalAlpha = ga((1 - p(since, 0, 46)) * 0.7);
        strokeCircle(ctx, x, y, r + 70 * E.out(p(since, 0, 46)), C.red, 3);
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(nk * (1 + 0.08 * pulse), nk * (1 + 0.08 * pulse));
      fillCircle(ctx, 0, 0, r + 16 + 10 * pulse, rgba(C.red, live ? 0.1 + 0.12 * pulse : 0));
      fillCircle(ctx, 0, 0, r, live ? C.red : C.panel);
      strokeCircle(ctx, 0, 0, r, live ? C.red : rgba(C.bone, 0.4), 2);
      icon(ctx, st.icon, 0, 0, 46, live ? '#1a0a04' : C.bone, { lw: 2, k: e(f, 48 + i * 9, 16, E.out) });
      ctx.restore();
      // node captions sit on a small ink plate, so the ring and the shockwaves pass behind them
      const pw = Math.max(width(ctx, F.zh(34, 700), st.zh), width(ctx, F.mono(16, 500), st.en) + 26);
      ctx.globalAlpha = ga(nk);
      fillRR(ctx, x - pw / 2 - 14, y + r + 20, pw + 28, 64, 10, C.ink);
      ctx.globalAlpha = 1;
      txt(ctx, st.zh, x, y + r + 48, { font: F.zh(34, 700), color: live ? C.bone : C.mist, align: 'center', alpha: nk });
      txt(ctx, st.en, x, y + r + 76, { font: F.mono(16, 500), color: live ? C.red : C.dim, align: 'center', ls: 3, alpha: nk });
      // annotation block, dims once its step has passed
      const bk = e(f, arrive + 6, 20, E.out);
      if (bk > 0) {
        const dim = i < 3 ? lerp(1, 0.42, e(f, ARRIVE[i + 1], 16, E.io)) : 1;
        const [bx, by, align] = st.block;
        const ax = align === 'right' ? bx : bx;
        // leader from the node to the block
        const lx = align === 'right' ? x - r - 18 : x + r + 18, ly = y - 8;
        const tx = align === 'right' ? ax + 8 : ax - 8;
        ctx.strokeStyle = rgba(C.red, 0.7 * dim * bk);
        ctx.lineWidth = 1.5;
        line(ctx, lx, ly, lerp(lx, tx, bk), lerp(ly, by - 46, bk));
        ctx.stroke();
        fillCircle(ctx, lx, ly, 4, rgba(C.red, dim));
        txt(ctx, `0${i + 1}`, bx + (align === 'right' ? 2 : -2), by - 46, { font: F.mono(19, 700), color: C.red, align, ls: 2, alpha: dim * bk });
        charReveal(ctx, st.lines[0], bx, by, { font: F.zh(42, 700), color: C.bone, align, f, start: arrive + 6, dur: 16, stagger: 1.5, dy: 30, alpha: dim });
        lineMask(ctx, st.lines[1], bx, by + 46, e(f, arrive + 16, 20, E.out), { font: F.zh(26, 400), color: C.mist, align, pad: 8, alpha: dim });
      }
    });

    // the travelling dot and its trail
    if (f >= ARRIVE[0] - 20) {
      const a = dotAngle(f);
      for (let k = 14; k >= 0; k--) {
        const aa = dotAngle(f - k * 1.6) ;
        fillCircle(ctx, CX + Math.cos(aa) * R, CY + Math.sin(aa) * R, 7 - k * 0.4, rgba(C.ember2, (1 - k / 15) * 0.5));
      }
      const dx = CX + Math.cos(a) * R, dy = CY + Math.sin(a) * R;
      fillCircle(ctx, dx, dy, 20, rgba(C.red, 0.28));
      fillCircle(ctx, dx, dy, 10, C.red);
      fillCircle(ctx, dx, dy, 4, '#ffffff');
    }
    // the loop closing: every node pulses once more, in order
    if (f >= CLOSE) {
      STEPS.forEach((st, i) => {
        const s = f - CLOSE - i * 5;
        if (s < 0 || s > 40) return;
        const [x, y] = nodePos(i);
        ctx.globalAlpha = ga((1 - p(s, 0, 40)) * 0.8);
        strokeCircle(ctx, x, y, 72 + 110 * E.out(p(s, 0, 40)), C.red, 3);
        ctx.globalAlpha = 1;
      });
    }
    ctx.restore();
  },

  cues(add) {
    add(0, 'shine', { dur: 46, soft: true });
    STEPS.forEach((st, i) => add(40 + i * 9, 'tick', { note: 57 + i * 2, soft: true }));
    ARRIVE.forEach((a, i) => add(a, 'note', { inst: 'bell', note: [74, 77, 81, 84][i], vel: 0.9 }));
    ARRIVE.forEach((a) => add(a + 6, 'tick', { soft: true }));
    add(478, 'note', { inst: 'bell', note: 86, vel: 0.8 });
    add(CLOSE, 'chime');
  },
};
