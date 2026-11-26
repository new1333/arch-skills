// S02.3 — 03 design (6 s, paper theme). A layout grid appears, interface blocks snap onto it on the beat,
// Figma-style redlines measure the spacing, then the whole page tilts back and splits into its layers.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, outBack } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { make, drawQuad, fillRR, strokeRR, fillCircle, line, poly } from '../core/canvas.js';
import { txt, width, ga } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { skillChrome } from './_chrome.js';

const M = 160, CW = 1600, GUT = 24, COLW = (CW - 11 * GUT) / 12;
const EXPLODE = 150, COLLAPSE = 298, D = 2800;
const INK = C.ink, PAPER = C.bone;
// back → front
const EL = [
  { id: 'NAV', zh: '导航', rect: [M, 196, CW, 60], at: 30, depth: 1.0 },
  { id: 'HEADLINE', zh: '标题', rect: [M, 300, 720, 380], at: 45, depth: 0.5 },
  { id: 'HERO', zh: '主视觉', rect: [936, 292, 824, 416], at: 60, depth: 0.72 },
  { id: 'CTA', zh: '按钮', rect: [M, 712, 440, 64], at: 75, depth: 0.22 },
  { id: 'CARDS', zh: '卡片', rect: [M, 800, CW, 140], at: 90, depth: -0.08 },
];

// ---- painters for the mock page (each element renders into its own canvas) ----
const bar = (g, x, y, w, h, a) => fillRR(g, x, y, w, h, h / 2, rgba(INK, a));
function paintNav(g, w) {
  fillCircle(g, 14, 30, 13, C.red);
  txt(g, 'nova', 42, 43, { font: F.en(38, 800), color: INK });
  [[640, 96], [772, 74], [874, 88]].forEach(([x, bw]) => bar(g, x, 25, bw, 10, 0.72));
  fillRR(g, w - 168, 8, 168, 44, 22, INK);
  bar(g, w - 138, 26, 78, 8, 0.95);
  icon(g, 'arrow', w - 40, 30, 22, PAPER, { lw: 2.4 });
}
function paintHeadline(g) {
  txt(g, 'MOTION / UI', 0, 22, { font: F.mono(20, 700), color: C.red, ls: 4 });
  txt(g, '让想法', 0, 150, { font: F.zh(126, 900), color: INK });
  const w2 = txt(g, '动起来', 0, 284, { font: F.zh(126, 900), color: INK });
  fillCircle(g, w2 + 40, 264, 17, C.red);
  [520, 468, 296].forEach((bw, i) => bar(g, 2, 316 + i * 22, bw, 10, 0.34));
}
function paintHero(g, w, h, f) {
  // generative artwork: three drifting colour fields over graphite, fused with a fine grid
  g.clearRect(0, 0, w, h);
  const base = g.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#15161a');
  base.addColorStop(1, '#0b0b0e');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const blobs = [[C.red, 0.26, 0.62, 0.42], [C.azure, 0.7, 0.36, 0.4], [C.violet, 0.52, 0.86, 0.3], [C.gold, 0.9, 0.9, 0.2]];
  g.globalCompositeOperation = 'lighter';
  blobs.forEach(([c, bx, by, br], i) => {
    const x = (bx + 0.08 * Math.sin(f * 0.012 + i * 2.1)) * w, y = (by + 0.07 * Math.cos(f * 0.015 + i * 1.3)) * h, r = br * w * (1 + 0.08 * Math.sin(f * 0.02 + i));
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rgba(c, 0.75));
    rg.addColorStop(0.5, rgba(c, 0.22));
    rg.addColorStop(1, rgba(c, 0));
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
  });
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.lineWidth = 1;
  for (let x = 40; x < w; x += 40) {
    line(g, x, 0, x, h);
    g.stroke();
  }
  for (let y = 40; y < h; y += 40) {
    line(g, 0, y, w, y);
    g.stroke();
  }
  // the Z ring, as the artwork's centrepiece
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 26;
  g.beginPath();
  g.arc(w / 2, h / 2, 96, -Math.PI / 2 + f * 0.01, -Math.PI / 2 + f * 0.01 + TAU * 0.82);
  g.stroke();
}
function paintCTA(g) {
  fillRR(g, 0, 0, 208, 64, 32, INK);
  bar(g, 34, 28, 96, 9, 0.95);
  icon(g, 'arrow', 170, 32, 26, PAPER, { lw: 2.4 });
  strokeRR(g, 232, 0, 176, 64, 32, rgba(INK, 0.28), 2);
  bar(g, 268, 28, 104, 9, 0.6);
}
function paintCards(g) {
  ['bolt', 'layers', 'spark'].forEach((ic, i) => {
    const x = i * 548;
    fillRR(g, x, 0, 504, 140, 22, '#fbf8f1');
    strokeRR(g, x, 0, 504, 140, 22, rgba(INK, 0.09), 1.5);
    fillRR(g, x + 28, 28, 64, 64, 18, rgba(C.red, 0.12));
    icon(g, ic, x + 60, 60, 34, C.red, { lw: 2 });
    bar(g, x + 112, 40, 190, 13, 0.86);
    bar(g, x + 112, 68, 320, 9, 0.34);
    bar(g, x + 112, 88, 250, 9, 0.34);
  });
}

// ---- a tiny 3D projector: page space (px, right-handed Y-up, Z toward the viewer) → screen ----
let TH = 0, PH = 0, CX = 960, SC = 1;
function proj(x, y, z) {
  const X = x - CX, Y = 560 - y;
  const Y1 = Y * Math.cos(TH) + z * Math.sin(TH);
  const Z1 = -Y * Math.sin(TH) + z * Math.cos(TH);
  const X2 = X * Math.cos(PH) + Z1 * Math.sin(PH);
  const Z2 = -X * Math.sin(PH) + Z1 * Math.cos(PH);
  const s = D / (D - Z2);
  return [CX + X2 * SC * s, 596 - Y1 * SC * s];
}
const corners = ([x, y, w, h], z, sc = 1, dy = 0) => {
  const cx = x + w / 2, cy = y + h / 2 + dy, hw = (w * sc) / 2, hh = (h * sc) / 2;
  return [proj(cx - hw, cy - hh, z), proj(cx + hw, cy - hh, z), proj(cx + hw, cy + hh, z), proj(cx - hw, cy + hh, z)];
};
const fillQuad = (ctx, q, color) => {
  poly(ctx, q);
  ctx.fillStyle = color;
  ctx.fill();
};

let CACHE = null;
function assets() {
  if (CACHE) return CACHE;
  const mk = (w, h, paint) => {
    const c = make(Math.ceil(w), Math.ceil(h));
    paint(c.getContext('2d'), c.width, c.height);
    return c;
  };
  CACHE = {
    NAV: mk(CW, 60, (g, w) => paintNav(g, w)),
    HEADLINE: mk(720, 380, paintHeadline),
    HERO: mk(824, 416, (g) => paintHero(g, 824, 416, 0)),
    CTA: mk(440, 64, paintCTA),
    CARDS: mk(CW, 140, paintCards),
  };
  return CACHE;
}

export default {
  id: 's02_design',
  name: '设计',
  en: 'DESIGN',

  fx(f, fx) {
    // paper theme: almost nothing blooms, softer vignette
    fx.threshold = 0.98;
    fx.bloom = 0.22;
    fx.vig = 0.2;
    fx.contrast = 1.03;
    fx.grain = 0.024;
    const zi = e(f, 338, 22, E.in);
    fx.zoom = 0.16 * zi;
    if (zi > 0.01) fx.n = 14;
  },
  mb: (f) => (f >= EXPLODE - 4 && f < EXPLODE + 44 ? 4 : f > 336 ? 5 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    const A = assets();
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    const ex = e(f, EXPLODE, 44, E.io) * (1 - e(f, COLLAPSE, 30, E.io));
    TH = 1.08 * ex;
    CX = 960 + 250 * ex;
    SC = 1 - 0.17 * ex;
    PH = 0.26 * Math.sin((f - EXPLODE) / 62) * ex;
    const zi = e(f, 338, 22, E.in);
    ctx.save();
    // final push into the artwork
    ctx.translate(1348, 500);
    ctx.scale(1 + 0.75 * zi, 1 + 0.75 * zi);
    ctx.translate(-1348, -500);

    // ---- layout grid (red columns, like a design tool) ----
    const gk = p(f, 4, 26) * (1 - p(f, EXPLODE - 6, 22));
    if (gk > 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (let c = 0; c < 12; c++) {
        const x = M + c * (COLW + GUT);
        ctx.fillStyle = rgba(C.red, 0.045 * gk);
        ctx.fillRect(x, 150, COLW, 830);
        ctx.fillStyle = rgba(C.red, 0.3 * gk);
        ctx.fillRect(x, 150, 1, 830);
        ctx.fillRect(x + COLW - 1, 150, 1, 830);
      }
      ctx.fillStyle = rgba(C.red, 0.35 * gk);
      ctx.fillRect(M - 1, 150, 1, 830);
      ctx.fillRect(M + CW - 1, 150, 1, 830);
      ctx.fillRect(M, 150, CW, 1);
      ctx.fillRect(M, 980, CW, 1);
      ctx.restore();
    }

    // ---- page layers ----
    const shadow = ex;
    EL.forEach((el) => {
      const k = e(f, el.at, 22, (t) => outBack(t, 1.5));
      if (k <= 0) return;
      const z = el.depth * 270 * ex;
      if (shadow > 0.01) {
        const q = corners(el.rect, 0, 1, 16);
        fillQuad(ctx, q, rgba(INK, 0.07 * shadow * (0.4 + el.depth)));
      }
    });
    EL.forEach((el, i) => {
      const k = e(f, el.at, 22, (t) => outBack(t, 1.5));
      if (k <= 0) return;
      const z = el.depth * 270 * ex;
      const sc = lerp(0.86, 1, k), dy = (1 - e(f, el.at, 26, E.out)) * -70;
      const q = corners(el.rect, z, sc, dy);
      ctx.globalAlpha = clamp(k * 3);
      if (el.id === 'HERO') paintHero(A.HERO.getContext('2d'), A.HERO.width, A.HERO.height, f);
      drawQuad(ctx, A[el.id], q[0], q[1], q[2], q[3], 64);
      ctx.globalAlpha = 1;
      // landing brackets
      const lk = (1 - p(f, el.at + 10, 16)) * (f >= el.at + 10 ? 1 : 0) * (1 - ex);
      if (lk > 0) {
        const [x, y, w, h] = el.rect;
        ctx.strokeStyle = rgba(C.red, lk);
        ctx.lineWidth = 3;
        const b = 22;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const bx = x + (sx > 0 ? w : 0), by = y + (sy > 0 ? h : 0);
          line(ctx, bx + sx * b, by, bx, by);
          ctx.stroke();
          line(ctx, bx, by, bx, by + sy * b);
          ctx.stroke();
        }
      }
    });

    // ---- redlines: margin, column, gutter ----
    const rk = e(f, 96, 22, E.out) * (1 - p(f, EXPLODE - 20, 16));
    if (rk > 0) {
      const lf = F.mono(18, 700);
      const dim = (x0, y0, x1, y1, label, lx, ly, align = 'center') => {
        ctx.strokeStyle = rgba(C.red, rk);
        ctx.fillStyle = rgba(C.red, rk);
        ctx.lineWidth = 1.5;
        line(ctx, x0, y0, lerp(x0, x1, rk), lerp(y0, y1, rk));
        ctx.stroke();
        const tx = lerp(x0, x1, rk), ty = lerp(y0, y1, rk);
        ctx.beginPath();
        ctx.arc(tx, ty, 3.5, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x0, y0, 3.5, 0, TAU);
        ctx.fill();
        if (rk > 0.6) txt(ctx, label, lx, ly, { font: lf, color: C.red, align, alpha: (rk - 0.6) / 0.4 });
      };
      dim(0, 1034, M, 1034, '160', M / 2, 1026);
      dim(M, 1034, M + COLW, 1034, '111', M + COLW / 2, 1026);
      dim(M + COLW, 1034, M + COLW + GUT, 1034, '24', M + COLW + GUT / 2, 1060);
      dim(86, 300, 86, 680, '380', 80, 490, 'right');
    }

    // ---- layer labels in the exploded view ----
    if (ex > 0.2) {
      ctx.globalAlpha = ga((ex - 0.2) / 0.8);
      const lf = F.mono(19, 700), zs = F.zh(18, 500);
      const anchors = EL.map((el) => ({ el, pt: proj(el.rect[0], el.rect[1] + el.rect[3] / 2, el.depth * 270 * ex) }))
        .sort((a, b) => a.pt[1] - b.pt[1]);
      anchors.forEach(({ el, pt }, row) => {
        const k = e(f, 190 + row * 7, 16, E.out) * (1 - e(f, COLLAPSE - 6, 14, E.in));
        if (k <= 0) return;
        const ly = 250 + row * 108, lx = 70;
        line(ctx, lx + 168, ly, lerp(lx + 168, pt[0] - 14, k), lerp(ly, pt[1], k));
        ctx.strokeStyle = rgba(INK, 0.4);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pt[0] - 14, pt[1], 4, 0, TAU);
        ctx.fillStyle = C.red;
        ctx.fill();
        txt(ctx, `L${EL.length - row}`, lx, ly + 6, { font: lf, color: C.red });
        txt(ctx, el.id, lx + 44, ly + 6, { font: lf, color: INK });
        txt(ctx, el.zh, lx + 44 + width(ctx, lf, el.id) + 12, ly + 6, { font: zs, color: C.ash });
      });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    skillChrome(ctx, f, 360, { n: 2, light: true, caption: '布局、字体、色彩、动效，一并落地', captionAt: 232 });
  },

  cues(add) {
    EL.forEach((el, i) => add(el.at + 10, 'snap', { note: 62 + i * 4 }));
    add(96, 'shine', { dur: 22 });
    add(EXPLODE, 'whoosh', { dur: 40, dir: [0, -1] });
    for (let row = 0; row < 5; row++) add(190 + row * 7, 'tick', { note: 74 + row * 2 });
    add(COLLAPSE, 'whoosh', { dur: 30, dir: [0, 1] });
    add(338, 'riser', { dur: 24, power: 0.5 });
  },
};
