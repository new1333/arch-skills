// S00 — cold open (8 s). A cursor, the request being typed, a plan ticking off, then everything
// gets pulled into a point of light. Slow → tense → hit.
import { C, rgba } from '../core/color.js';
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, inQuart } from '../core/ease.js';
import { rhythm } from '../core/rng.js';
import { cam, fillCircle, line, fillRR } from '../core/canvas.js';
import { txt, width, ga, pushAlpha, popAlpha, fmtInt } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';

export const TEXT = '做一个介绍你自己的视频';
export const KEYS = rhythm(TEXT.length, 7, 84, 13.5, 0.45).map(Math.round);
export const ENTER = 266, RISE = 276, THINK = 286, PLAN = 312, CHECKS = [332, 350, 366], PROG = [370, 432], SUCK = 444;
const M = 160, X = 224, Y0 = 500, Y1 = 404, XR = 1920 - M;
const ROWS = [
  ['设计分镜与节奏', '16 场 · 90 秒'],
  ['写渲染引擎', 'Canvas + WebGL'],
  ['合成配乐与音效', '120 BPM'],
  ['逐帧渲染', '5400 帧'],
];
const FONT = F.monoZh(50, 500);
const blink = (f) => ((f % 64) + 64) % 64 < 34;

const typedCount = (f) => KEYS.reduce((n, k) => n + (f >= k ? 1 : 0), 0);

function typedLine(ctx, f, y, alpha) {
  const n = typedCount(f);
  const solid = Math.max(0, n - 2);
  txt(ctx, TEXT.slice(0, solid), X, y, { font: FONT, color: C.bone, alpha });
  let x = X + (solid ? width(ctx, FONT, TEXT.slice(0, solid)) : 0);
  for (let i = solid; i < n; i++) {
    const k = e(f, KEYS[i], 10, E.out);
    const w = width(ctx, FONT, TEXT[i]);
    const s = 1 + (1 - k) * 0.3;
    ctx.save();
    ctx.translate(x + w / 2, y);
    ctx.scale(s, s);
    txt(ctx, TEXT[i], 0, 0, { font: FONT, color: C.bone, alpha: alpha * clamp((f - KEYS[i] + 0.5) / 3), align: 'center' });
    ctx.restore();
    x += w;
  }
  return x;
}

const spinner = (ctx, x, y, r, f, alpha) => {
  const a = f * 0.42;
  ctx.save();
  ctx.globalAlpha = ga(alpha);
  ctx.strokeStyle = C.red;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r, a, a + 0.9 + TAU * 0.2);
  ctx.stroke();
  ctx.restore();
};

// Pull an element into the convergence point as the plan completes.
function sucked(ctx, f, i, ax, ay, fn) {
  const k = e(f, SUCK + i * 3, 26, inQuart);
  ctx.save();
  if (k > 0) {
    ctx.translate(lerp(ax, 960, k), lerp(ay, 540, k));
    const s = 1 - 0.9 * k;
    ctx.scale(s, s);
    ctx.translate(-ax, -ay);
  }
  pushAlpha(1 - p(f, SUCK + 13, 10));
  fn();
  popAlpha();
  ctx.restore();
}

function dust(ctx, f, W, H) {
  for (let i = 0; i < 120; i++) {
    const hx = hash(i * 3 + 1), hy = hash(i * 3 + 2), hs = hash(i * 3 + 3);
    const ox = 60 + hx * (W - 120), oy = (((hy * H - f * (0.1 + hs * 0.22)) % H) + H) % H;
    const k = e(f, SUCK - 4 + hs * 10, 26, inQuart);
    const x = lerp(ox, 960, k), y = lerp(oy, 540, k);
    const a = (0.05 + hs * 0.17) * (1 - p(f, SUCK + 16, 10)) * p(f, 20 + hs * 60, 40);
    if (k > 0.03) {
      ctx.save();
      ctx.globalAlpha = ga(Math.min(1, a * 3));
      ctx.strokeStyle = rgba(C.ember2, 0.9);
      ctx.lineWidth = 1.4;
      line(ctx, lerp(ox, 960, k * 0.86), lerp(oy, 540, k * 0.86), x, y);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.globalAlpha = 1;
      fillCircle(ctx, x, y, 0.7 + hs * 1.5, rgba(C.bone, a));
    }
  }
}

export default {
  id: 's00_open',
  name: '冷开场',
  en: 'THE PROMPT',

  fx(f, fx) {
    const k = e(f, SUCK + 14, 18, E.in);
    fx.zoom = 0.22 * k;
    fx.ca = 0.006 * k;
    if (k > 0.01) fx.n = 24;
  },
  mb: (f) => (f >= SUCK - 6 ? 6 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    const zoom = 1 + 0.05 * p(f, 270, 190) + 0.2 * e(f, SUCK + 8, 30, E.in);
    ctx.save();
    cam(ctx, W, H, { zoom });
    dust(ctx, f, W, H);

    // ---- HUD ----
    const hud = p(f, 44, 30) * (1 - p(f, SUCK, 12));
    txt(ctx, 'ZCODE · SESSION 01', M, 84, { font: F.mono(20, 500), color: C.dim, alpha: hud, ls: 3 });
    const s = Math.floor(Math.max(0, f) / 60), ff = Math.floor(Math.max(0, f) % 60);
    txt(ctx, `TC 00:00:${String(s).padStart(2, '0')}:${String(ff).padStart(2, '0')}   F ${String(Math.max(0, Math.floor(f))).padStart(4, '0')}`, W - M, H - 64, {
      font: F.mono(20, 500), color: C.dim, alpha: hud, align: 'right', ls: 2,
    });

    // ---- line 1: the prompt ----
    const rise = e(f, RISE, 24, E.out);
    const y1 = lerp(Y0, Y1, rise);
    const a1 = lerp(1, 0.5, rise);
    sucked(ctx, f, 0, X, y1, () => {
      icon(ctx, 'chevron', 172, y1 - 17, 30, C.red, { lw: 3, k: e(f, 58, 12, E.out), alpha: a1 });
      const cx = typedLine(ctx, f, y1, a1);
      // caret: blinking when idle, solid while typing
      const typing = f >= KEYS[0] - 4 && f < ENTER;
      const on = typing || blink(f);
      if (f >= 36 && f < RISE + 6) {
        ctx.globalAlpha = ga(a1 * (on ? 1 : 0) * p(f, 36, 2));
        ctx.fillStyle = C.red;
        ctx.fillRect(cx + 6, y1 - 46, 7, 58);
        ctx.globalAlpha = 1;
      }
      // enter keycap
      const ke = e(f, ENTER - 12, 10, E.outBackM) * (1 - p(f, ENTER + 6, 16));
      if (ke > 0.01 && f >= ENTER - 12) {
        const press = 1 - 0.14 * Math.sin(clamp(p(f, ENTER - 2, 10)) * Math.PI);
        ctx.save();
        ctx.translate(cx + 58, y1 - 18 - 14 * p(f, ENTER + 6, 16));
        ctx.scale(ke * press, ke * press);
        ctx.globalAlpha = ga(a1);
        fillRR(ctx, -30, -30, 60, 60, 14, C.panel2);
        ctx.strokeStyle = C.line;
        ctx.lineWidth = 2;
        ctx.stroke();
        icon(ctx, 'enter', 0, 0, 30, C.bone, { lw: 2.2 });
        ctx.restore();
      }
    });

    // ---- line 2: thinking → plan ----
    const think = e(f, THINK, 14, E.out);
    if (think > 0) {
      sucked(ctx, f, 1, X, Y0, () => {
        spinner(ctx, 241, Y0 - 17, 13, f, think * (1 - p(f, SUCK - 2, 10)));
        const sw = p(f, PLAN, 8);
        if (sw < 1) {
          const dots = '.'.repeat(1 + (Math.floor(f / 14) % 3));
          txt(ctx, '思考中' + dots, 280, Y0, { font: F.zh(38, 600), color: C.bone, alpha: think * (1 - sw) });
        }
        txt(ctx, '执行计划', 280, Y0, { font: F.zh(38, 600), color: C.bone, alpha: think * sw });
      });
    }

    // ---- the plan ----
    for (let i = 0; i < 4; i++) {
      const k = e(f, PLAN + 15 * i, 16, E.out);
      if (k <= 0) continue;
      const y = 590 + 66 * i;
      sucked(ctx, f, 2 + i, X, y, () => {
        const dx = (1 - k) * -50;
        const ck = i < 3 ? e(f, CHECKS[i], 12, E.out) : e(f, PROG[1], 12, E.out);
        if (ck < 1) icon(ctx, 'diamond', 241 + dx, y - 14, 22 - 7 * ck, C.mist, { lw: 2, alpha: 1 - ck });
        if (ck > 0) icon(ctx, 'check', 241 + dx, y - 14, 28, C.mint, { lw: 2.8, k: ck });
        const lw_ = lerp(600, 400, ck);
        txt(ctx, ROWS[i][0], 286 + dx, y, { font: F.zh(38, lw_), color: ck ? C.mist : C.bone });
        // dotted leader
        const x0 = 286 + dx + width(ctx, F.zh(38, lw_), ROWS[i][0]) + 30, x1 = XR - 330;
        if (x1 > x0) {
          ctx.save();
          ctx.globalAlpha = ga(0.5);
          ctx.strokeStyle = C.dim;
          ctx.lineWidth = 3;
          ctx.setLineDash([0.5, 12]);
          ctx.lineCap = 'round';
          line(ctx, x0, y - 13, lerp(x0, x1, k), y - 13);
          ctx.stroke();
          ctx.restore();
        }
        if (i < 3) {
          txt(ctx, ROWS[i][1], XR, y, { font: F.monoZh(27, 500), color: ck ? C.bone : C.mist, align: 'right' });
        } else {
          const prog = e(f, PROG[0], PROG[1] - PROG[0], E.softIo);
          const cnt = Math.round(5400 * prog);
          txt(ctx, `${fmtInt(cnt)} / 5400 帧`, XR, y, { font: F.monoZh(27, 500), color: C.bone, align: 'right' });
          // progress rail
          const bx = 286 + dx, bw = XR - 286 - dx;
          ctx.save();
          ctx.globalAlpha = ga(0.14);
          ctx.fillStyle = C.bone;
          ctx.fillRect(bx, y + 22, bw, 4);
          ctx.globalAlpha = ga(1);
          if (prog > 0) {
            ctx.fillStyle = C.red;
            ctx.fillRect(bx, y + 22, bw * prog, 4);
            ctx.beginPath();
            ctx.arc(bx + bw * prog, y + 24, 7, 0, TAU);
            ctx.fillStyle = '#fff3ea';
            ctx.fill();
          }
          ctx.restore();
        }
      });
    }

    // ---- the point everything collapses into ----
    const ok = e(f, SUCK - 10, 30, E.in);
    if (ok > 0) {
      const r = 3 + 30 * ok;
      const g = ctx.createRadialGradient(960, 540, 0, 960, 540, r * 5);
      g.addColorStop(0, rgba('#ffffff', 0.95 * ok));
      g.addColorStop(0.12, rgba(C.ember2, 0.8 * ok));
      g.addColorStop(0.4, rgba(C.red, 0.3 * ok));
      g.addColorStop(1, rgba(C.red, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(960, 540, r * 5, 0, TAU);
      ctx.fill();
      fillCircle(ctx, 960, 540, r * 0.5, '#ffffff');
    }
    ctx.restore();
  },

  cues(add) {
    for (const k of KEYS) add(k, 'key');
    add(ENTER - 12, 'tick', { soft: true });
    add(ENTER, 'enter');
    add(THINK, 'blip', { note: 74 });
    for (let i = 0; i < 4; i++) add(PLAN + 15 * i, 'tick', { note: 62 + i * 3 });
    for (const c of CHECKS) add(c, 'success', { small: true });
    add(PROG[0], 'riser', { dur: PROG[1] - PROG[0] + 24, power: 0.7 });
    add(PROG[1], 'success');
    add(SUCK, 'suck', { dur: 22 });
  },
};
