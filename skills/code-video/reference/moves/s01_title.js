// S01 — title (8 s). Impact on the downbeat: shockwaves, an ember burst, the wordmark snapping open along
// its width axis. Then a long, slow hold (light sweep, orbit dial, beat pulses) before the mark dissolves
// into particles and the capabilities rush past the camera.
import { C, rgba } from '../core/color.js';
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, inExpo } from '../core/ease.js';
import { noise1, noise2, curl2 } from '../core/rng.js';
import { cam, make, line, fillCircle } from '../core/canvas.js';
import { txt, width, ga, charReveal, lineMask, wipeMask } from '../core/text.js';
import { F } from '../core/fonts.js';
import { logoLayout, drawLogo } from './_logo.js';

const RULE = 10, KICK = 26, TAG = 42, CRED = 62, SWEEP = 150, OUT = 300, DIS = 318, DISS = 48, RUSH = 400, RUSH_STEP = 13;
const CX = 960, BY = 548, SIZE = 380, LW = 1800, LH = 420, BYL = 300;
const WORDS = [
  ['写代码', 'WRITE'], ['调试', 'DEBUG'], ['设计', 'DESIGN'], ['数据', 'DATA'], ['自动化', 'AUTOMATE'], ['生成', 'GENERATE'],
];
const KICKER = '// SELF-INTRO · 全部由代码生成';
const TAGLINE = '会思考，也会动手的 AI 智能体';
const CELL = 4, NK = 28;

// ---- lazily built resources: wordmark layer, dissolve masks, particle table ----
let R = null;
function resources(ctx) {
  if (R) return R;
  const layer = make(LW, LH);
  const g = layer.getContext('2d', { willReadFrequently: true });
  const mask = make(LW, LH);
  const mg = mask.getContext('2d');
  const rest = logoLayout(ctx, SIZE, 125);
  drawLogo(g, rest, LW / 2, BYL);
  const img = g.getImageData(0, 0, LW, LH).data;
  const cw = LW / CELL, ch = LH / CELL;
  const nz = new Float32Array(cw * ch);
  const pts = [];
  const tmp = [0, 0];
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      const n = clamp((noise2(cx * 0.045 + 3.1, cy * 0.045 + 7.7) * 0.65 + noise2(cx * 0.11 + 1.3, cy * 0.11 + 9.2) * 0.35 - 0.22) / 0.56);
      nz[cy * cw + cx] = n;
      const px = cx * CELL + 2, py = cy * CELL + 2;
      if (img[(py * LW + px) * 4 + 3] > 120) {
        const red = img[(py * LW + px) * 4] > 200 && img[(py * LW + px) * 4 + 1] < 130;
        const s = hash(cx * 7919 + cy * 104729);
        pts.push(px - LW / 2 + (s - 0.5) * 3, py - BYL + (hash(cx * 31 + cy * 977) - 0.5) * 3, n, s, red ? 1 : 0);
      }
    }
  }
  const masks = [];
  for (let k = 0; k <= NK; k++) {
    const m = make(cw, ch);
    const x = m.getContext('2d');
    const id = x.createImageData(cw, ch);
    for (let i = 0; i < nz.length; i++) if (nz[i] < k / NK) id.data[i * 4 + 3] = 255;
    x.putImageData(id, 0, 0);
    masks.push(m);
  }
  R = { layer, g, mask, mg, pts: new Float32Array(pts), n: pts.length / 5, masks, cw, ch };
  return R;
}

function burst(ctx, f, cx, cy) {
  const t = f / 60;
  if (t > 1.1) return;
  const drag = (1 - Math.exp(-5.2 * t)) / 5.2;
  const drag0 = (1 - Math.exp(-5.2 * Math.max(0, t - 0.022))) / 5.2;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 620; i++) {
    const a = hash(i * 5 + 1) * TAU;
    const v = 420 + Math.pow(hash(i * 5 + 2), 1.6) * 5200;
    const life = 0.45 + hash(i * 5 + 3) * 0.7;
    const al = Math.pow(1 - clamp(t / life), 1.4);
    if (al <= 0.01) continue;
    const ca = Math.cos(a), sa = Math.sin(a);
    ctx.globalAlpha = al;
    ctx.strokeStyle = hash(i * 5 + 4) < 0.55 ? C.bone : C.ember;
    ctx.lineWidth = 1.6 + hash(i * 5 + 5) * 4.2 * al;
    line(ctx, cx + ca * v * drag0, cy + sa * v * drag0, cx + ca * v * drag, cy + sa * v * drag);
    ctx.stroke();
  }
  ctx.restore();
}

function dial(ctx, f, alpha) {
  if (alpha <= 0.002) return;
  const cx = 960, cy = 492;
  ctx.save();
  ctx.globalAlpha = ga(alpha);
  ctx.strokeStyle = C.bone;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 704, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = ga(alpha * 0.75);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * TAU - Math.PI / 2;
    const l = i % 10 === 0 ? 18 : i % 5 === 0 ? 11 : 6;
    line(ctx, cx + Math.cos(a) * 704, cy + Math.sin(a) * 704, cx + Math.cos(a) * (704 - l), cy + Math.sin(a) * (704 - l));
    ctx.lineWidth = i % 10 === 0 ? 2 : 1.2;
    ctx.stroke();
  }
  // one accent hand sweeping a revolution per 8 s, its trail fading behind it
  const head = (f / 480) * TAU - Math.PI / 2;
  for (let k = 0; k < 16; k++) {
    const a0 = head - (k + 1) * 0.035, a1 = head - k * 0.035;
    ctx.globalAlpha = ga(alpha * (1 - k / 16) * 1.3);
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 704, a0, a1);
    ctx.stroke();
  }
  // slow counter-rotating dashed ring
  ctx.globalAlpha = ga(alpha * 0.55);
  ctx.strokeStyle = C.bone;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([2, 22]);
  ctx.lineDashOffset = f * 0.9;
  ctx.beginPath();
  ctx.arc(cx, cy, 628, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

export default {
  id: 's01_title',
  name: '片名',
  en: 'TITLE',

  fx(f, fx) {
    const hit = 1 - p(f, 0, 16);
    fx.ca = 0.03 * hit * hit;
    fx.zoom = 0.1 * hit;
    fx.bloom = 0.72 + 0.9 * hit;
    if (hit > 0.01) fx.n = 8;
    fx.ca = Math.max(fx.ca, 0.0035 * p(f, RUSH, 16));
    fx.grain = 0.028 + 0.012 * p(f, DIS, 30) * (1 - p(f, RUSH, 30));
  },
  mb: (f) => (f < 10 ? 6 : f >= DIS && f < 476 ? 5 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    const r = resources(ctx);
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    // camera: impact shake, slow push-in, final push
    const sh = Math.exp(-f / 6.5) * 30;
    const zoom = 1 + 0.035 * p(f, 30, 300) + 0.16 * p(f, RUSH, 90);
    ctx.save();
    cam(ctx, W, H, { x: (noise1(f * 1.7 + 3) - 0.5) * 2 * sh, y: (noise1(f * 1.9 + 40) - 0.5) * 2 * sh, zoom });

    // warm halo behind the mark, breathing with the beat
    const beat = Math.exp(-(((f % 30) + 30) % 30) / 6);
    const halo = p(f, 6, 40) * (1 - p(f, OUT, 60));
    const gr = ctx.createRadialGradient(CX, BY - 110, 0, CX, BY - 110, 940);
    gr.addColorStop(0, rgba(C.red, (0.13 + 0.035 * beat) * halo));
    gr.addColorStop(0.5, rgba(C.red, 0.045 * halo));
    gr.addColorStop(1, rgba(C.red, 0));
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    dial(ctx, f, p(f, 20, 50) * (1 - p(f, RUSH - 10, 30)));

    burst(ctx, f, CX, BY - 130);
    for (let i = 0; i < 70; i++) {
      const hx = hash(i * 7 + 11), hs = hash(i * 7 + 13);
      const x = 80 + hx * (W - 160) + noise1(f * 0.01 + i) * 60;
      const y = (((hash(i * 7 + 12) * H - f * (0.25 + hs * 0.6)) % H) + H) % H;
      fillCircle(ctx, x, y, 0.8 + hs * 1.7, rgba(C.bone, (0.05 + hs * 0.15) * p(f, 20, 60)));
    }

    // ---- wordmark ----
    const wdth = lerp(62, 125, e(f, 0, 22, E.out));
    const L = logoLayout(ctx, SIZE, wdth);
    const dis = p(f, DIS, DISS);
    const gone = f >= DIS + DISS;
    // reset the layer, then draw the mark (with a specular sweep on top)
    r.g.setTransform(1, 0, 0, 1, 0, 0);
    r.g.globalCompositeOperation = 'source-over';
    r.g.clearRect(0, 0, LW, LH);
    const sweep = p(f, SWEEP, 64);
    drawLogo(r.g, L, LW / 2, BYL, {
      letter: (i) => {
        const k = e(f, i * 1.2, 15, E.out);
        return { scale: 1 + 1.05 * (1 - k), alpha: clamp((f - i * 1.2 + 0.5) / 2.5), dy: (1 - k) * 46 };
      },
      ringK: e(f, 2.4, 15, E.out),
      ringRot: -Math.PI / 2 + (1 - e(f, 2.4, 15, E.out)) * 2.4 + f * 0.004,
      ringScale: 1 + 0.085 * beat * p(f, 60, 20),
    });
    if (sweep > 0 && sweep < 1 && f < DIS) {
      const sx = lerp(-1150, 1150, sweep);
      r.g.globalCompositeOperation = 'source-atop';
      const sg = r.g.createLinearGradient(sx - 230, BYL - 200, sx + 230, BYL + 200);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,244,236,0.5)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      r.g.fillStyle = sg;
      r.g.fillRect(0, 0, LW, LH);
      r.g.globalCompositeOperation = 'source-over';
    }
    if (!gone) {
      let src = r.layer;
      if (dis > 0) {
        r.mg.setTransform(1, 0, 0, 1, 0, 0);
        r.mg.globalCompositeOperation = 'source-over';
        r.mg.clearRect(0, 0, LW, LH);
        r.mg.imageSmoothingEnabled = true;
        r.mg.drawImage(r.layer, 0, 0);
        r.mg.globalCompositeOperation = 'destination-out';
        r.mg.imageSmoothingEnabled = false;
        r.mg.drawImage(r.masks[Math.min(NK, Math.floor(dis * NK))], 0, 0, r.cw, r.ch, 0, 0, LW, LH);
        src = r.mask;
      }
      ctx.drawImage(src, CX - LW / 2, BY - BYL);
    }

    // ---- disintegration particles ----
    if (f >= DIS) {
      const pt = r.pts, tmp = [0, 0];
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass ? C.bone : C.red; // pass 0 paints the ring cells (flag 1), pass 1 the letters
        for (let i = 0; i < r.n; i++) {
          const o = i * 5;
          if (pt[o + 4] !== 1 - pass) continue;
          const tau = f - (DIS + pt[o + 2] * DISS);
          if (tau < 0) continue;
          const life = 62 + pt[o + 3] * 30;
          const al = 1 - Math.pow(clamp(tau / life), 1.3);
          if (al <= 0.01) continue;
          const t = tau / 60;
          const ang = pt[o + 3] * 91.7;
          const v = 90 + hash(i * 13 + 5) * 620;
          const dr = (1 - Math.exp(-3.4 * t)) / 3.4;
          curl2(tmp, pt[o] * 0.0042, pt[o + 1] * 0.0042, t * 1.1 + pt[o + 3] * 3);
          const x = CX + pt[o] + Math.cos(ang) * v * dr + tmp[0] * 330 * t;
          const y = BY - 130 + (pt[o + 1] + 130) + Math.sin(ang) * v * dr - 70 * t + tmp[1] * 330 * t;
          const s = 4.4 * (1 - 0.75 * clamp(tau / life));
          ctx.globalAlpha = al;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
    }

    // ---- kicker, rule, taglines ----
    const out = 1 - p(f, OUT, 12);
    if (f < OUT + 14) {
      const kf = F.monoZh(26, 600);
      const kw = width(ctx, kf, KICKER);
      wipeMask(ctx, KICKER, CX, 240 + 14 * (1 - out), p(f, KICK, 18) * 1.02, { font: kf, color: C.red, ls: 2, alpha: out, from: 'center' });
      if (f > KICK + 18 && f < KICK + 30) ctx.fillStyle = C.red, ctx.fillRect(CX + kw / 2 + 8, 218 + 14 * (1 - out), 12, 26);
      const hw = 600 * e(f, RULE, 30, E.out);
      ctx.globalAlpha = ga(0.5 * out);
      ctx.fillStyle = C.bone;
      ctx.fillRect(CX - hw, BY + 46, hw * 2, 1.5);
      ctx.globalAlpha = 1;
      lineMask(ctx, TAGLINE, CX, BY + 140, e(f, TAG, 24, E.out), { font: F.zh(70, 700), color: C.bone, align: 'center', alpha: out, pad: 14 });
      charReveal(ctx, 'POWERED BY GLM', CX, BY + 200, { font: F.mono(25, 500), color: C.mist, align: 'center', f, start: CRED, dur: 16, stagger: 0.9, ls: 5, alpha: out, dy: 10 });
    }

    // ---- capabilities rush toward the camera ----
    for (let i = 0; i < WORDS.length; i++) {
      const u = (f - (RUSH + RUSH_STEP * i)) / 21;
      if (u < 0 || u > 1) continue;
      const s = 0.5 * Math.pow(7, u);
      // each word holds at full strength while it is still legible, then thins out as it rushes past
      const al = clamp(u / 0.08) * (1 - clamp((u - 0.72) / 0.28));
      const dir = i % 2 ? 1 : -1;
      ctx.save();
      ctx.translate(CX, 520 + dir * 26 * s);
      ctx.rotate(dir * 0.07 * (1 - u));
      ctx.scale(s, s);
      const accent = i % 2 === 1;
      const zf = F.zh(230, 900);
      txt(ctx, WORDS[i][0], 0, 66, { font: zf, color: accent ? C.red : C.bone, align: 'center', alpha: al });
      txt(ctx, WORDS[i][1], 0, 178, { font: F.enX(62, 125, 900), color: accent ? C.bone : C.red, align: 'center', alpha: al, ls: 12 });
      ctx.restore();
    }
    ctx.restore();
  },

  cues(add) {
    add(0, 'impact', { power: 1 });
    add(0, 'crash');
    add(10, 'tick', { note: 79 });
    add(26, 'blip', { note: 86 });
    add(42, 'note', { note: 69, inst: 'bell' });
    add(62, 'note', { note: 76, inst: 'bell' });
    add(150, 'shine', { dur: 64 });
    add(OUT, 'downlift', { dur: 30 });
    add(DIS, 'dissolve', { dur: DISS });
    WORDS.forEach((w, i) => add(RUSH + RUSH_STEP * i, 'stab', { i }));
  },
};
