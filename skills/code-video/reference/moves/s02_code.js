// S02.1 — 01 write code (7 s). An editor window types real code from this very film, the run button is
// clicked, and the easing curve written a second ago draws itself and drives a live preview.
import { p, e, clamp, lerp, hash } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, fillRR, strokeRR, strokeCircle, fillCircle, line, polyPartial, rr } from '../core/canvas.js';
import { txt, width, ga } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { noise1 } from '../core/rng.js';
import { skillChrome } from './_chrome.js';
import { tokenize, typedCode, SYNTAX } from '../core/code.js';

const BASE_WIN = { x: 120, y: 168, h: 716, r: 20, wWide: 1680, wNarrow: 1030 };
const LH = 50, X0 = 196, Y0 = 306, CODE = F.monoZh(30, 450), NUM = F.mono(22, 500);
const LINES = [
  '// 每一帧，都是时间的函数',
  'export const outExpo = (t) =>',
  '  t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);',
  '',
  'export function renderFrame(frame) {',
  '  const t = frame / FPS;       // 时间是唯一的输入',
  '  scene.draw(ctx, t);          // 画面是唯一的输出',
  '  post.render(bloom, grain);   // 然后加一点魔法',
  '}',
];
const TOKENS = LINES.map(tokenize);
// typing schedule: per-line start frame and duration, with small human pauses at line ends
const SCHED = (() => {
  let t = 34;
  return LINES.map((l, i) => {
    const rate = 2.0 + hash(i * 3 + 1) * 0.9;
    const d = Math.max(1, Math.ceil(l.length / rate));
    const s = { start: t, dur: d, rate };
    t += d + (l.length ? 5 + Math.round(hash(i * 7 + 2) * 4) : 3);
    return s;
  });
})();
export const TYPE_END = SCHED.at(-1).start + SCHED.at(-1).dur;
const RUN = 212, PANEL = 220, CURVE = 226, DEMO = 266, DEMO_PERIOD = 62;
const PX = { x0: 1272, y0: 372, x1: 1760, y1: 798 };

const outExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const curvePts = Array.from({ length: 121 }, (_, i) => {
  const x = i / 120;
  return [PX.x0 + (PX.x1 - PX.x0) * x, PX.y1 - outExpo(x) * (PX.y1 - PX.y0)];
});

// grow/shrink about a centre, used for window entrances and button presses
function about(ctx, x, y, s, fn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.translate(-x, -y);
  fn();
  ctx.restore();
}

export default {
  id: 's02_code',
  name: '写代码',
  en: 'WRITE CODE',

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    cam(ctx, W, H, { x: noise1(f * 0.011 + 4) * 12, y: noise1(f * 0.013 + 40) * 9, zoom: 1.012 + 0.028 * p(f, 0, 420) });

    // ---- editor window ----
    // the window starts wide and steps aside when the output panel opens
    const WIN = { ...BASE_WIN, w: lerp(BASE_WIN.wWide, BASE_WIN.wNarrow, e(f, RUN + 4, 26, E.io)) };
    const wk = e(f, 0, 24, E.out);
    ctx.save();
    ctx.translate(0, (1 - e(f, 0, 26, E.out)) * 70);
    about(ctx, WIN.x + WIN.w / 2, WIN.y + WIN.h / 2, lerp(0.88, 1, wk), () => {
      fillRR(ctx, WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, WIN.r + 2, rgba(C.bone, 0.075));
      fillRR(ctx, WIN.x, WIN.y, WIN.w, WIN.h, WIN.r, C.panel);
      ctx.save();
      rr(ctx, WIN.x, WIN.y, WIN.w, WIN.h, WIN.r);
      ctx.clip();
      ctx.fillStyle = C.panel2;
      ctx.fillRect(WIN.x, WIN.y, WIN.w, 64);
      ctx.fillStyle = rgba(C.bone, 0.07);
      ctx.fillRect(WIN.x, WIN.y + 64, WIN.w, 1.5);
      ctx.restore();
      [['#ff5f57', 0], ['#febc2e', 1], ['#28c840', 2]].forEach(([c, i]) => fillCircle(ctx, WIN.x + 40 + i * 30, WIN.y + 32, 7.5, c));
      const tf = F.mono(23, 600);
      txt(ctx, 'ease.js', WIN.x + 164, WIN.y + 40, { font: tf, color: C.bone });
      txt(ctx, 'film / src / core', WIN.x + 164 + width(ctx, tf, 'ease.js') + 18, WIN.y + 40, { font: F.mono(20, 400), color: C.dim });

      // run button + click
      const bx = WIN.x + WIN.w - 52, by = WIN.y + 32;
      const press = 1 - 0.16 * Math.sin(clamp(p(f, RUN - 3, 9)) * Math.PI);
      about(ctx, bx, by, press, () => {
        fillCircle(ctx, bx, by, 19, f >= RUN ? C.red : C.panel3);
        icon(ctx, 'play', bx + 1, by, 20, f >= RUN ? '#1a0a04' : C.bone, { lw: 2.2 });
      });
      if (f >= RUN && f < RUN + 22) {
        const rp = p(f, RUN, 20);
        ctx.globalAlpha = ga(1 - rp);
        strokeCircle(ctx, bx, by, 20 + 60 * E.out(rp), C.red, 3);
        ctx.globalAlpha = 1;
      }

      // code, typed
      const typed = LINES.map((l, i) => Math.min(l.length, Math.floor(clamp((f - SCHED[i].start) / SCHED[i].dur) * 1.04 * l.length)));
      let cur = 0;
      for (let i = 0; i < LINES.length; i++) if (f >= SCHED[i].start) cur = i;
      fillRR(ctx, WIN.x + 14, Y0 - 36 + LH * cur, WIN.w - 28, 46, 8, rgba(C.bone, 0.05));
      ctx.fillStyle = C.red;
      ctx.fillRect(WIN.x + 14, Y0 - 36 + LH * cur, 4, 46);
      let caretX = X0;
      for (let i = 0; i < LINES.length; i++) {
        const y = Y0 + i * LH;
        txt(ctx, String(i + 1), WIN.x + 78, y, { font: NUM, color: i === cur ? C.mist : C.dim, align: 'right' });
        const x = typedCode(ctx, LINES[i], typed[i], X0, y, CODE);
        if (i === cur) {
          caretX = x;
          const idle = f >= TYPE_END;
          if ((!idle || f % 32 < 19) && f >= SCHED[0].start) {
            ctx.fillStyle = C.red;
            ctx.fillRect(x + 3, y - 31, 3.5, 38);
          }
        }
      }
      // minimap: one sliver per line, tinted by its first token
      const mmx = WIN.x + WIN.w - 84;
      strokeRR(ctx, mmx - 8, Y0 - 30, 74, LINES.length * 18 + 12, 6, rgba(C.bone, 0.1), 1);
      for (let i = 0; i < LINES.length; i++) {
        const tk = TOKENS[i][0];
        if (!tk || !LINES[i].trim()) continue;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = SYNTAX[tk.c];
        ctx.fillRect(mmx, Y0 - 22 + i * 18, Math.min(56, LINES[i].length * 1.25), 4);
      }
      ctx.globalAlpha = 1;
      // status bar tracks the caret
      const sy = WIN.y + WIN.h - 46;
      ctx.fillStyle = C.panel2;
      ctx.fillRect(WIN.x, sy, WIN.w, 46);
      ctx.fillStyle = rgba(C.bone, 0.07);
      ctx.fillRect(WIN.x, sy, WIN.w, 1.5);
      icon(ctx, 'branch', WIN.x + 44, sy + 23, 20, C.mist, { lw: 2.2 });
      txt(ctx, 'main', WIN.x + 62, sy + 30, { font: F.mono(18, 500), color: C.mist });
      txt(ctx, `Ln ${cur + 1}, Col ${typed[cur] + 1}`, WIN.x + WIN.w / 2, sy + 30, { font: F.mono(18, 500), color: C.mist, align: 'center' });
      txt(ctx, 'UTF-8     LF     JavaScript', WIN.x + WIN.w - 32, sy + 30, { font: F.mono(18, 500), color: C.dim, align: 'right' });
      // the cursor that comes in to press run
      if (f >= RUN - 24 && f < RUN + 46) {
        const k = e(f, RUN - 24, 20, E.outQuint);
        const leave = e(f, RUN + 8, 36, E.io);
        const x = lerp(lerp(caretX - 40, Y0 + LH * cur, 1), bx + 7, k) * (1 - leave) + (WIN.x + WIN.w + 120) * leave;
        const y = lerp(lerp(caretX, Y0 + LH * cur - 30, 1), by + 7, k) * (1 - leave) + (WIN.y + WIN.h + 80) * leave;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1.8, 1.8);
        ctx.fillStyle = C.ink;
        ctx.strokeStyle = C.bone;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-8, -9.5);
        ctx.lineTo(7.5, -1);
        ctx.lineTo(0.6, 0.4);
        ctx.lineTo(-3.4, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });
    ctx.restore();

    // ---- output panel ----
    const pk = e(f, PANEL, 26, (t) => outBack(t, 1.3));
    if (pk > 0) {
      const px = 1210, py = 300, pw = 590, ph = 590;
      about(ctx, px + pw / 2, py + ph / 2, lerp(0.86, 1, pk), () => {
        fillRR(ctx, px - 2, py - 2, pw + 4, ph + 4, 22, rgba(C.bone, 0.075));
        fillRR(ctx, px, py, pw, ph, 20, C.panel);
        txt(ctx, 'outExpo(t)', px + 34, py + 50, { font: F.mono(23, 600), color: C.bone });
        txt(ctx, 'PREVIEW', px + pw - 34, py + 49, { font: F.mono(18, 500), color: C.red, align: 'right', ls: 3 });
        ctx.fillStyle = rgba(C.bone, 0.07);
        ctx.fillRect(px + 34, py + 70, pw - 68, 1.5);
        // grid
        ctx.strokeStyle = rgba(C.bone, 0.07);
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
          const gx = PX.x0 + ((PX.x1 - PX.x0) * i) / 4, gy = PX.y1 - ((PX.y1 - PX.y0) * i) / 4;
          line(ctx, gx, PX.y0 - 6, gx, PX.y1);
          ctx.stroke();
          line(ctx, PX.x0, gy, PX.x1 + 6, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(C.bone, 0.28);
        ctx.lineWidth = 1.5;
        line(ctx, PX.x0, PX.y0 - 6, PX.x0, PX.y1);
        ctx.stroke();
        line(ctx, PX.x0, PX.y1, PX.x1 + 6, PX.y1);
        ctx.stroke();
        const lf = F.mono(18, 500);
        txt(ctx, '1', PX.x0 - 14, PX.y0 + 7, { font: lf, color: C.dim, align: 'right' });
        txt(ctx, '0', PX.x0 - 14, PX.y1 + 7, { font: lf, color: C.dim, align: 'right' });
        txt(ctx, '0', PX.x0, PX.y1 + 30, { font: lf, color: C.dim, align: 'center' });
        txt(ctx, '1', PX.x1, PX.y1 + 30, { font: lf, color: C.dim, align: 'center' });
        // the curve, drawn on: wide soft halo, accent body, hot core
        const ck = e(f, CURVE, 36, E.out);
        if (ck > 0) {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          for (const [color, lw] of [[rgba(C.red, 0.28), 20], [C.red, 6], ['#fff3ea', 1.8]]) {
            polyPartial(ctx, curvePts, ck);
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.stroke();
          }
        }
        // live demo: a square driven by the curve, a dot tracing it
        const dk = e(f, DEMO - 6, 16, E.out);
        if (dk > 0) {
          const u = f < DEMO ? 0 : ((f - DEMO) % DEMO_PERIOD) / (DEMO_PERIOD - 10);
          const t = Math.min(1, u), y = outExpo(t);
          const cxp = PX.x0 + (PX.x1 - PX.x0) * t, cyp = PX.y1 - y * (PX.y1 - PX.y0);
          fillRR(ctx, PX.x0, PX.y1 + 52, PX.x1 - PX.x0, 30, 8, rgba(C.bone, 0.06));
          fillRR(ctx, PX.x0, PX.y1 + 52, (PX.x1 - PX.x0 - 30) * t, 30, 8, rgba(C.red, 0.22));
          fillRR(ctx, PX.x0 + (PX.x1 - PX.x0 - 30) * t, PX.y1 + 52, 30, 30, 8, C.bone);
          ctx.setLineDash([4, 9]);
          ctx.strokeStyle = rgba(C.bone, 0.35);
          ctx.lineWidth = 1.5;
          line(ctx, PX.x0, cyp, cxp, cyp);
          ctx.stroke();
          line(ctx, cxp, cyp, cxp, PX.y1);
          ctx.stroke();
          ctx.setLineDash([]);
          fillCircle(ctx, cxp, cyp, 13, rgba(C.red, 0.35));
          fillCircle(ctx, cxp, cyp, 8, C.red);
          fillCircle(ctx, cxp, cyp, 3.2, '#ffffff');
        }
        // formula with a real superscript
        const ff = F.mono(24, 500);
        let fx = px + 34;
        fx += txt(ctx, 'y = 1 − 2', fx, PX.y1 + 122, { font: ff, color: C.bone });
        fx += txt(ctx, '−10x', fx, PX.y1 + 110, { font: F.mono(16, 500), color: C.bone });
        txt(ctx, '快进 · 慢出', px + pw - 34, PX.y1 + 120, { font: F.zh(24, 500), color: C.mist, align: 'right' });
      });
    }
    ctx.restore();
    skillChrome(ctx, f, 420, { n: 0, caption: '读懂你的代码库，写出能跑的代码', captionAt: 240 });
  },

  cues(add) {
    for (let i = 0; i < LINES.length; i++) {
      const n = LINES[i].length;
      for (let c = 0; c < n; c++) {
        if (hash(i * 101 + c) < 0.34) add(Math.round(SCHED[i].start + (c / n) * SCHED[i].dur), 'key', { code: true });
      }
    }
    add(RUN, 'click');
    add(PANEL, 'pop', { note: 84 });
    add(CURVE + 34, 'shine', { dur: 22 });
  },
};
