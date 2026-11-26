// S02.2 — 02 debug (5 s). A build fails, the stack trace floods in, a scan line locks onto the culprit,
// the camera dives into that line, the fix is typed in as a diff, and everything goes green.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, fillRR, strokeRR, fillCircle, line, rr } from '../core/canvas.js';
import { txt, width, ga } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { noise1 } from '../core/rng.js';
import { skillChrome } from './_chrome.js';

const P = { x: 120, y: 170, w: 1680, h: 730, r: 20 };
const X = 170, Y0 = 262, LH = 58, MONO = F.mono(31, 450), BOLD = F.mono(31, 700);
const SCAN = [66, 108], ZOOM = [110, 140], OPEN = [136, 160], FIX = [162, 196], OUTZ = [202, 230], STAMP = 228;
const HOT = 2;
const LOG = [
  { t: '$ npm run build', c: C.bone, f: BOLD, at: 4 },
  { t: '✗ TypeError: Cannot read properties of undefined (reading \'map\')', c: C.red, f: BOLD, at: 26 },
  { t: '    at renderChart (src/chart.js:42)', c: C.mist, f: MONO, at: 32 },
  { t: '    at Scene.draw (src/scene.js:17)', c: C.mist, f: MONO, at: 38 },
  { t: '    at renderFrame (film/src/film.js:293)', c: C.mist, f: MONO, at: 44 },
  { t: '    at async Promise.all (index 3)', c: C.mist, f: MONO, at: 50 },
  { t: '✗ build failed  ·  1 error', c: C.red, f: BOLD, at: 58 },
];
const OLD = "const v = data.map(d => d.value);";
const NEW = "const v = (data ?? []).map(d => d.value);";
const TESTS = '$ npm test   ✓ all tests passed';

export default {
  id: 's02_debug',
  name: '调试',
  en: 'DEBUG',

  fx(f, fx) {
    const err = 1 - p(f, 26, 18);
    fx.glitch = 0.85 * err;
    fx.ca = 0.012 * err;
    if (err > 0.01) fx.n = 6;
    const ok = e(f, STAMP, 6, E.out) * (1 - p(f, STAMP + 6, 16));
    fx.ca = Math.max(fx.ca, 0.006 * ok);
    fx.bloom = 0.6;
  },
  mb: (f) => (f < 62 || (f > ZOOM[0] && f < ZOOM[1]) || (f > OUTZ[0] && f < OUTZ[1]) ? 4 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    // camera: shake on the error, then dive into the culprit line and back out
    const zk = e(f, ZOOM[0], ZOOM[1] - ZOOM[0], E.io) * (1 - e(f, OUTZ[0], OUTZ[1] - OUTZ[0], E.io));
    const zoom = 1 + 0.78 * zk;
    const hotY = Y0 + LH * HOT;
    const sh = Math.exp(-Math.max(0, f - 26) / 6) * (f >= 26 ? 9 : 0);
    ctx.save();
    cam(ctx, W, H, { zoom, x: zoom * (W / 2 - 560) * zk + (noise1(f * 1.9) - 0.5) * 2 * sh, y: zoom * (H / 2 - hotY - 30) * zk + (noise1(f * 1.7 + 30) - 0.5) * 2 * sh });

    const wk = e(f, 0, 22, (t) => outBack(t, 1.1));
    ctx.save();
    ctx.translate(0, (1 - e(f, 0, 24, E.out)) * 60);
    ctx.translate(P.x + P.w / 2, P.y + P.h / 2);
    ctx.scale(lerp(0.92, 1, wk), lerp(0.92, 1, wk));
    ctx.translate(-(P.x + P.w / 2), -(P.y + P.h / 2));
    fillRR(ctx, P.x - 2, P.y - 2, P.w + 4, P.h + 4, P.r + 2, rgba(C.bone, 0.075));
    fillRR(ctx, P.x, P.y, P.w, P.h, P.r, C.panel);
    ctx.save();
    rr(ctx, P.x, P.y, P.w, P.h, P.r);
    ctx.clip();
    ctx.fillStyle = C.panel2;
    ctx.fillRect(P.x, P.y, P.w, 62);
    ctx.fillStyle = rgba(C.bone, 0.07);
    ctx.fillRect(P.x, P.y + 62, P.w, 1.5);
    ctx.restore();
    [['#ff5f57', 0], ['#febc2e', 1], ['#28c840', 2]].forEach(([c, i]) => fillCircle(ctx, P.x + 40 + i * 30, P.y + 31, 7.5, c));
    txt(ctx, 'zcode — zsh', P.x + 164, P.y + 39, { font: F.mono(22, 600), color: C.bone });
    txt(ctx, '~/film', P.x + 164 + width(ctx, F.mono(22, 600), 'zcode — zsh') + 18, P.y + 39, { font: F.mono(20, 400), color: C.dim });
    // everything below is clipped to the terminal: long lines get cut at the window edge, as they would in a real one
    ctx.save();
    rr(ctx, P.x, P.y, P.w, P.h, P.r);
    ctx.clip();

    // status pill: building → failed → fixed
    const failed = e(f, 26, 10, E.out), fixed = e(f, STAMP + 2, 10, E.out);
    const pillC = fixed > 0 ? rgba(C.mint, 0.16) : rgba(C.red, 0.16 * failed);
    if (failed > 0 || fixed > 0) {
      fillRR(ctx, P.x + P.w - 236, P.y + 15, 204, 33, 17, pillC);
      const pc = fixed > 0 ? C.mint : C.red;
      fillCircle(ctx, P.x + P.w - 212, P.y + 31.5, 6, pc);
      txt(ctx, fixed > 0 ? 'FIXED' : 'BUILD FAILED', P.x + P.w - 196, P.y + 38, { font: F.mono(19, 700), color: pc, ls: 2 });
    } else if (f >= 4) {
      txt(ctx, 'building', P.x + P.w - 32, P.y + 39, { font: F.mono(19, 500), color: C.dim, align: 'right' });
    }

    // scan line position decides when each line has been "read"
    const sp = p(f, SCAN[0], SCAN[1] - SCAN[0]);
    const scanY = lerp(Y0 - 40, Y0 + LH * 6 + 30, E.io(sp));
    const gap = lerp(174, 78, e(f, OUTZ[0], 30, E.io)) * e(f, OPEN[0], OPEN[1] - OPEN[0], E.io);
    for (let i = 0; i < LOG.length; i++) {
      const L = LOG[i];
      const k = e(f, L.at, 14, E.out);
      if (k <= 0) continue;
      const y = Y0 + LH * i + (i > HOT ? gap : 0);
      const passed = scanY > y - 20 && f >= SCAN[0];
      const dimmed = i !== HOT && i > 0 ? 1 - 0.74 * (passed ? 1 : 0) : 1;
      // the diff line pushes everything below it down; the culprit keeps its place
      ctx.save();
      ctx.translate(0, (1 - k) * -28);
      if (i === HOT) {
        const lk = e(f, 80, 12, E.out);
        if (lk > 0) {
          const fixedCol = fixed > 0.5;
          const bc = fixedCol ? C.mint : C.red;
          ctx.globalAlpha = ga(lk * 0.15);
          fillRR(ctx, X - 76, y - 42, 1320, 54, 8, bc);
          ctx.globalAlpha = 1;
          // lock-on brackets
          const bw = 46 * lk;
          ctx.strokeStyle = bc;
          ctx.lineWidth = 3;
          ctx.globalAlpha = ga(lk);
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const bx = X - 76 + (sx > 0 ? 1320 : 0), by = y - 42 + (sy > 0 ? 54 : 0);
            line(ctx, bx + sx * bw, by, bx, by);
            ctx.stroke();
            line(ctx, bx, by, bx, by + sy * bw);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        // once fixed, the old line is struck through and marked "−"
        const sk = e(f, 144, 14, E.io);
        if (sk > 0) {
          txt(ctx, '−', X - 44, y, { font: BOLD, color: C.red, alpha: sk });
          const tw = width(ctx, L.f, L.t);
          ctx.fillStyle = rgba(C.red, 0.85);
          ctx.fillRect(X, y - 11, tw * sk, 3);
        }
        txt(ctx, L.t, X, y, { font: L.f, color: sk > 0 ? C.dim : C.bone });
      } else {
        txt(ctx, L.t, X, y, { font: L.f, color: L.c, alpha: dimmed * (i === 0 ? 1 : 1 - 0.62 * zk) });
      }
      ctx.restore();
    }
    // prompt caret on the first line while it is "typed"
    if (f < 60) {
      const n = Math.floor(clamp((f - 4) / 16) * LOG[0].t.length);
      ctx.fillStyle = C.red;
      if (f % 30 < 18 || f < 20) ctx.fillRect(X + width(ctx, BOLD, LOG[0].t.slice(0, n)) + 4, Y0 - 28, 14, 32);
    }
    // scan line
    if (f >= SCAN[0] && f < SCAN[1] + 8) {
      const sa = 1 - p(f, SCAN[1], 8);
      ctx.globalAlpha = ga(0.1 * sa);
      ctx.fillStyle = C.red;
      ctx.fillRect(P.x, scanY - 3, P.w, 6);
      ctx.globalAlpha = ga(sa);
      ctx.fillStyle = C.red;
      ctx.fillRect(P.x, scanY - 1.5, P.w, 3);
      ctx.fillStyle = '#fff3ea';
      ctx.fillRect(P.x, scanY - 0.5, P.w, 1);
      ctx.globalAlpha = 1;
    }
    // the fix types itself in as a "+" diff line
    const fk = p(f, FIX[0], FIX[1] - FIX[0]);
    if (fk > 0) {
      const n = Math.floor(clamp(fk * 1.06) * NEW.length);
      const y = Y0 + LH * HOT + 62;
      fillRR(ctx, X - 76, y - 42, 1320, 54, 8, rgba(C.mint, 0.11));
      txt(ctx, '+', X - 44, y, { font: BOLD, color: C.mint });
      let x = X;
      // colour the inserted tokens
      const parts = [['const v = (data ', C.bone], ['?? []', C.gold], [').map(d => d.value);', C.bone]];
      let left = n;
      for (const [s, c] of parts) {
        if (left <= 0) break;
        x += txt(ctx, s.slice(0, left), x, y, { font: MONO, color: c });
        left -= s.length;
      }
      if (fk < 1 && f % 8 < 5) {
        ctx.fillStyle = C.mint;
        ctx.fillRect(x + 3, y - 28, 3.5, 36);
      }
    }
    // tests pass
    const tk = p(f, 238, 26);
    if (tk > 0) {
      const y = Y0 + LH * 6 + gap + 70;
      const n = Math.floor(clamp(tk * 1.08) * TESTS.length);
      const s = TESTS.slice(0, n);
      const okAt = s.indexOf('✓');
      txt(ctx, okAt < 0 ? s : s.slice(0, okAt), X, y, { font: BOLD, color: C.bone });
      if (okAt >= 0) txt(ctx, s.slice(okAt), X + width(ctx, BOLD, s.slice(0, okAt)), y, { font: BOLD, color: C.mint });
    }
    ctx.restore(); // terminal clip
    ctx.restore(); // panel transform

    // "fixed" stamp — the next scene irises out of it
    const sk = e(f, STAMP, 16, (t) => outBack(t, 2.6));
    if (sk > 0) {
      ctx.save();
      ctx.translate(1380, 700);
      ctx.rotate(-0.2);
      ctx.scale(sk, sk);
      fillCircle(ctx, 0, 0, 74, C.mint);
      fillCircle(ctx, 0, 0, 74, rgba(C.ink, 0));
      icon(ctx, 'check', 0, 2, 76, C.ink, { lw: 3.4 });
      ctx.restore();
    }
    ctx.restore();
    skillChrome(ctx, f, 300, { n: 1, caption: '定位问题，修复，再验证', captionAt: 214 });
  },

  cues(add) {
    add(26, 'error');
    for (let i = 2; i < 7; i++) add(LOG[i].at, 'tick', { hard: true });
    add(SCAN[0], 'scan', { dur: SCAN[1] - SCAN[0] });
    add(80, 'lock');
    add(ZOOM[0], 'whoosh', { dur: ZOOM[1] - ZOOM[0], dir: [1, 0] });
    add(FIX[0], 'typing', { dur: FIX[1] - FIX[0] });
    add(FIX[1], 'blip', { note: 81 });
    add(OUTZ[0], 'whoosh', { dur: OUTZ[1] - OUTZ[0], dir: [-1, 0] });
    add(STAMP, 'stamp');
    add(252, 'success', { small: true });
  },
};
