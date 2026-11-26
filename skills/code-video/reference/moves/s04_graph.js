// S04.2 — timeline + graph editor (6 s). A nod to the tool this film deliberately does not use:
// the real edit laid out on a timeline with the playhead running up to "now", and an easing curve whose
// handles get dragged while a preview square does exactly what the curve says.
import { p, e, clamp, lerp } from '../core/math.js';
import { E, bezier } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { fillRR, strokeRR, fillCircle, line, poly, rr } from '../core/canvas.js';
import { txt, width, lineMask } from '../core/text.js';
import { F } from '../core/fonts.js';
import { EDL, ACTS, TOTAL_FRAMES } from '../edl.js';
import { makingHeader } from './s04_title.js';

const PRE = { x: 100, y: 200, w: 740, h: 434 };
const GR = { x: 880, y: 200, w: 940, h: 434 };
const TL = { x: 100, y: 648, w: 1620, h: 330 };
const ACT_COLOR = [C.bone, C.red, C.azure, C.gold, C.violet];
const SX = TL.x + 210, SW = TL.w - 250; // timeline scale: 0..90 s
const DRAG = [92, 132, 146, 186]; // handle drags: → ease-out, → overshoot
const HANDLE = {
  linear: [0.33, 0.33, 0.67, 0.67],
  easeOut: [0.1, 0.9, 0.3, 1.0],
  overshoot: [0.34, 1.56, 0.64, 1.0],
};
const lerp4 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
// control points over time
const handles = (f) => {
  const a = lerp4(HANDLE.linear, HANDLE.easeOut, E.io(p(f, DRAG[0], DRAG[1] - DRAG[0])));
  return lerp4(a, HANDLE.overshoot, E.io(p(f, DRAG[2], DRAG[3] - DRAG[2])));
};
// where the playhead is in film time
const playhead = (f, gf) => {
  const now = gf / 60;
  return lerp(0, now, e(f, 8, 62, E.io));
};
const diamond = (ctx, x, y, r, fill, stroke) => {
  poly(ctx, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
};
const tc = (s) => {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60), fr = Math.floor((s % 1) * 60);
  return `00:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}:${String(fr).padStart(2, '0')}`;
};

// clip starts, in seconds
let starts = null;
const clipList = () => {
  if (!starts) {
    let t = 0;
    starts = EDL.map((c) => {
      const s = { ...c, start: t };
      t += c.dur / 60;
      return s;
    });
  }
  return starts;
};

export default {
  id: 's04_graph',
  name: '曲线编辑器',
  en: 'GRAPH EDITOR',

  fx(f, fx) {
    fx.bloom = 0.5;
  },
  mb: (f) => ((f > DRAG[0] && f < DRAG[3]) || f < 30 ? 3 : 1),

  draw(ctx, f, env) {
    const { W, H, gf } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    const inn = e(f, 0, 26, E.out);
    const h = handles(f);
    const ease = bezier(h[0], h[1], h[2], h[3]);
    // the preview loops a 0 → 1 move under the current curve
    const u = f < 36 ? 0 : ((f - 36) % 56) / 56;
    const v = ease(clamp(u));

    ctx.save();
    ctx.translate(0, (1 - inn) * 40);

    // ---- preview ----
    windowPanel(ctx, PRE, '合成 · 预览', `${W} × ${H} · 60 fps`);
    const st = { x: PRE.x + 20, y: PRE.y + 62, w: PRE.w - 40, h: PRE.h - 92 };
    fillRR(ctx, st.x, st.y, st.w, st.h, 12, C.ink);
    strokeRR(ctx, st.x, st.y, st.w, st.h, 12, rgba(C.bone, 0.08), 1);
    const ty = st.y + st.h / 2, x0 = st.x + 60, x1 = st.x + st.w - 60;
    ctx.setLineDash([3, 9]);
    line(ctx, x0, ty, x1, ty);
    ctx.strokeStyle = rgba(C.bone, 0.25);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    // end stops, in case the curve overshoots
    for (const [xx, label] of [[x0, '0'], [x1, '1']]) {
      line(ctx, xx, ty - 84, xx, ty + 84);
      ctx.strokeStyle = rgba(C.bone, 0.12);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, label, xx, ty + 108, { font: F.mono(16, 500), color: C.dim, align: 'center' });
    }
    const px = lerp(x0, x1, u);
    // trail
    for (let k = 6; k >= 1; k--) {
      const uu = clamp(u - k * 0.022);
      fillRR(ctx, lerp(x0, x1, uu) - 21, ty - 21, 42, 42, 9, rgba(C.red, 0.22 * (1 - k / 7)));
    }
    fillRR(ctx, px - 23, ty - 23, 46, 46, 10, C.red);
    diamond(ctx, x0, ty, 9, C.bone);
    diamond(ctx, x1, ty, 9, C.bone);
    const pk = e(f, 44, 18, E.out);
    if (pk > 0) {
      line(ctx, x1, ty - 86, x1, ty - 108);
      ctx.strokeStyle = rgba(C.red, pk);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, '关键帧', x1, ty - 118, { font: F.zh(20, 600), color: C.red, align: 'center', alpha: pk });
    }
    txt(ctx, `位置 = ${v.toFixed(2)}`, st.x + st.w - 16, st.y + st.h - 16, { font: F.mono(18, 600), color: C.bone, align: 'right' });

    // ---- graph editor ----
    windowPanel(ctx, GR, '图表编辑器 · 位置', 'VALUE ↔ TIME');
    // the plot ends well above the panel bottom, leaving the axis labels and the readout their own rows
    const gx0 = GR.x + 92, gx1 = GR.x + GR.w - 70, gy0 = GR.y + 78, gy1 = GR.y + GR.h - 84;
    const ky = (gy1 - gy0) / 1.7;
    const X = (t) => lerp(gx0, gx1, t);
    const Y = (val) => gy1 - (val + 0.05) * ky;
    const gf_ = F.mono(16, 500);
    for (const val of [0, 0.5, 1, 1.5]) {
      line(ctx, gx0, Y(val), gx1, Y(val));
      ctx.strokeStyle = rgba(C.bone, val === 1 ? 0.2 : 0.07);
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(ctx, val.toFixed(1), gx0 - 12, Y(val) + 5, { font: gf_, color: C.dim, align: 'right' });
    }
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      line(ctx, X(t), gy0, X(t), gy1);
      ctx.strokeStyle = rgba(C.bone, 0.07);
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(ctx, t.toFixed(2), X(t), gy1 + 24, { font: gf_, color: C.dim, align: 'center' });
    }
    line(ctx, gx0, gy0, gx0, gy1);
    ctx.strokeStyle = rgba(C.bone, 0.3);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    line(ctx, gx0, gy1, gx1, gy1);
    ctx.stroke();
    txt(ctx, 'time', gx1 + 44, gy1 + 6, { font: gf_, color: C.mist, align: 'right', ls: 3 });
    ctx.save();
    ctx.translate(gx0 - 60, (gy0 + gy1) / 2);
    ctx.rotate(-Math.PI / 2);
    txt(ctx, 'value', 0, 0, { font: gf_, color: C.mist, align: 'center', ls: 3 });
    ctx.restore();
    // the curve
    const ck = e(f, 10, 34, E.out);
    const pts = Array.from({ length: 81 }, (_, i) => [X(i / 80), Y(ease(i / 80))]);
    const n = Math.max(2, Math.round(81 * ck));
    poly(ctx, pts.slice(0, n), false);
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    // handles: lines from the keyframes to the control points
    const H1 = [X(h[0]), Y(h[1])], H2 = [X(h[2]), Y(h[3])];
    for (const [a, b] of [[[gx0, gy1], H1], [[gx1, Y(1)], H2]]) {
      line(ctx, a[0], a[1], lerp(a[0], b[0], ck), lerp(a[1], b[1], ck));
      ctx.strokeStyle = rgba(C.bone, 0.4);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    diamond(ctx, gx0, gy1, 8, C.bone);
    diamond(ctx, gx1, Y(1), 8, C.bone);
    const dragging = f >= DRAG[0] && f < DRAG[3];
    for (const [pt, i] of [[H1, 0], [H2, 1]]) {
      const active = dragging && ((f < DRAG[1]) === (i === 0));
      fillCircle(ctx, pt[0], pt[1], 12, rgba(C.bone, active ? 0.25 : 0.12));
      fillCircle(ctx, pt[0], pt[1], 8, active ? C.red : C.bone);
      if (active) {
        ctx.save();
        ctx.translate(pt[0] + 16, pt[1] + 10);
        ctx.scale(1.5, 1.5);
        ctx.fillStyle = C.bone;
        ctx.strokeStyle = C.ink;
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
    }
    // the dot riding the curve
    const du = ease(clamp(u));
    fillCircle(ctx, X(u), Y(du), 14, rgba(C.red, 0.3));
    fillCircle(ctx, X(u), Y(du), 8, C.red);
    fillCircle(ctx, X(u), Y(du), 3.2, '#ffffff');
    const lk = e(f, 40, 18, E.out);
    if (lk > 0) {
      const mx = X(0.5), my = Y(ease(0.5));
      line(ctx, mx + 20, my - 20, mx + 70, my - 64);
      ctx.strokeStyle = rgba(C.red, lk);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, '缓动曲线', mx + 80, my - 58, { font: F.zh(20, 600), color: C.red, alpha: lk });
    }
    txt(ctx, `cubic-bezier(${h[0].toFixed(2)}, ${h[1].toFixed(2)}, ${h[2].toFixed(2)}, ${h[3].toFixed(2)})`, gx0, GR.y + GR.h - 14, {
      font: F.mono(19, 600), color: dragging ? C.red : C.mist,
    });

    // ---- timeline ----
    windowPanel(ctx, TL, '时间轴 · zcode-intro', tc(playhead(f, gf)));
    // ruler
    line(ctx, SX, TL.y + 62, SX + SW, TL.y + 62);
    ctx.strokeStyle = rgba(C.bone, 0.14);
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let s = 0; s <= TOTAL_FRAMES / 60; s += 5) {
      const x = SX + (s / (TOTAL_FRAMES / 60)) * SW;
      line(ctx, x, TL.y + 54, x, TL.y + 62);
      ctx.strokeStyle = rgba(C.bone, 0.3);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, `${s}s`, x, TL.y + 46, { font: F.mono(15, 500), color: C.dim, align: s === 0 ? 'left' : 'center' });
    }
    // one track per act, clips laid end to end
    clipList().forEach((c) => {
      const y = TL.y + 84 + c.act * 42;
      const x = SX + (c.start / (TOTAL_FRAMES / 60)) * SW;
      const w = (c.dur / 60 / (TOTAL_FRAMES / 60)) * SW;
      const k = e(f, 14 + c.start * 0.5, 16, E.out);
      if (k <= 0) return;
      const col = ACT_COLOR[c.act];
      const light = c.act === 0 || c.act === 3;
      fillRR(ctx, x + 1, y, Math.max(1, (w - 2) * k), 30, 6, light ? rgba(col, 0.8) : col);
      // a clip only gets its name when the name fits inside it
      if (w > width(ctx, F.zh(17, 600), c.name) + 12 && k > 0.5) txt(ctx, c.name, x + w / 2, y + 21, { font: F.zh(17, 600), color: light ? C.ink : '#1a0a04', align: 'center', alpha: (k - 0.5) * 2 });
      if (k >= 1) {
        diamond(ctx, x + 1, y + 15, 5.5, '#ffffff');
        diamond(ctx, x + w - 1, y + 15, 5.5, '#ffffff');
      }
    });
    ACTS.forEach((a, i) => {
      const k = e(f, 12 + i * 3, 14, E.out);
      if (k <= 0) return;
      const y = TL.y + 84 + i * 42;
      fillCircle(ctx, TL.x + 34, y + 15, 6, ACT_COLOR[i]);
      txt(ctx, a, TL.x + 50, y + 21, { font: F.zh(18, 500), color: C.bone, alpha: k });
      txt(ctx, `${EDL.filter((c) => c.act === i).length} 场`, TL.x + 176, y + 21, { font: F.monoZh(15, 500), color: C.dim, align: 'right', alpha: k });
    });
    // playhead
    const ph = SX + (playhead(f, gf) / (TOTAL_FRAMES / 60)) * SW;
    line(ctx, ph, TL.y + 34, ph, TL.y + 84 + 5 * 42 + 6);
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 2;
    ctx.stroke();
    poly(ctx, [[ph - 8, TL.y + 34], [ph + 8, TL.y + 34], [ph, TL.y + 46]]);
    ctx.fillStyle = C.red;
    ctx.fill();
    const hk = e(f, 70, 16, E.out);
    if (hk > 0) {
      const left = ph > 1500;
      txt(ctx, '你在这里', ph + (left ? -16 : 16), TL.y + 86 + 5 * 42 + 30, { font: F.zh(20, 700), color: C.red, align: left ? 'right' : 'left', alpha: hk });
      line(ctx, ph + (left ? -12 : 12), TL.y + 84 + 5 * 42 + 22, ph, TL.y + 84 + 5 * 42 + 8);
      ctx.strokeStyle = rgba(C.red, hk);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();

    makingHeader(ctx, f, 360, '02', '时间轴与曲线', 'TIMELINE + GRAPH');
    lineMask(ctx, '每一场、每一次转场、每一条曲线，都是时间轴上的一段代码。', 160, 1012, e(f, 60, 22, E.out), { font: F.zh(28, 400), color: C.mist, pad: 8 });
  },

  cues(add) {
    add(8, 'whoosh', { dur: 62, dir: [1, 0], soft: true });
    for (let i = 0; i < 16; i++) add(14 + i * 3, 'tick', { soft: true, note: 60 + i });
    add(70, 'blip', { note: 84 });
    add(DRAG[0], 'drag', { dur: DRAG[3] - DRAG[0] });
    add(DRAG[1], 'blip', { note: 79 });
    add(DRAG[3], 'blip', { note: 86 });
  },
};

function windowPanel(ctx, r, name, tag) {
  fillRR(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 22, rgba(C.bone, 0.07));
  fillRR(ctx, r.x, r.y, r.w, r.h, 18, C.panel);
  ctx.save();
  rr(ctx, r.x, r.y, r.w, r.h, 18);
  ctx.clip();
  ctx.fillStyle = C.panel2;
  ctx.fillRect(r.x, r.y, r.w, 46);
  ctx.fillStyle = rgba(C.bone, 0.07);
  ctx.fillRect(r.x, r.y + 46, r.w, 1.5);
  ctx.restore();
  txt(ctx, name, r.x + 24, r.y + 30, { font: F.monoZh(20, 600), color: C.bone });
  txt(ctx, tag, r.x + r.w - 24, r.y + 30, { font: F.mono(18, 600), color: C.red, align: 'right', ls: 2 });
}
