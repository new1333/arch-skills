// S02.5 — 05 tools (5 s). Six tool cards hang off one agent bus, each running a live micro-demo.
// The camera dollies into the terminal, the browser and the sub-agents, then pulls back to show all six at work.
import { p, e, clamp, lerp, TAU, hash } from '../core/math.js';
import { E, outBack, inOutCubic } from '../core/ease.js';
import { C, rgba } from '../core/color.js';
import { cam, fillRR, strokeRR, strokeCircle, fillCircle, line } from '../core/canvas.js';
import { txt, width, ga } from '../core/text.js';
import { F } from '../core/fonts.js';
import { icon } from '../core/icons.js';
import { skillChrome } from './_chrome.js';

const CARD_W = 292, CARD_H = 530, CARD_Y = 262, PITCH = 314, BUS_Y = 196;
const TOOLS = [
  { id: 'file', zh: '读写文件', en: 'FILES' },
  { id: 'terminal', zh: '运行命令', en: 'TERMINAL' },
  { id: 'globe', zh: '搜索网络', en: 'SEARCH' },
  { id: 'cursor', zh: '操控浏览器', en: 'BROWSER' },
  { id: 'branch', zh: '并行子代理', en: 'SUB-AGENTS' },
  { id: 'clock', zh: '定时任务', en: 'SCHEDULE' },
];
const cx = (i) => 960 + (i - 2.5) * PITCH;
// camera keyframes: [frame, zoom, x, y]
const CAM = [
  [0, 1.0, 960, 560], [36, 1.0, 960, 560], [62, 1.9, cx(1), 540], [104, 1.9, cx(1), 540],
  [128, 1.9, cx(3), 540], [168, 1.9, cx(3), 540], [192, 1.9, cx(4), 540], [234, 1.9, cx(4), 540],
  [264, 0.98, 960, 566], [300, 1.02, 960, 566],
];
export const CLICK = 156; // browser demo click (also a sound cue)

const mono = (s, w = 500) => F.mono(s, w);
const demoText = (g, s, x, y, color, a = 1, w = 500) => txt(g, s, x, y, { font: mono(16, w), color, alpha: a });

// ---- micro-demos: each draws into (0..w, 0..h) from its own local clock t (frames) ----
const DEMOS = {
  file(g, w, h, t) {
    const cols = [C.red, C.sky, C.bone, C.gold, C.bone, C.mist, C.red, C.sky, C.bone];
    const cycle = 150;
    for (let i = 0; i < 9; i++) {
      const start = i * 5, len = 80 + hash(i * 7) * 130;
      const k = clamp((t % cycle - start) / 30);
      if (k <= 0) continue;
      g.fillStyle = rgba(cols[i], 0.85);
      g.fillRect(8 + (i % 3) * 12, 10 + i * 33, len * k, 8);
      if (k < 1) {
        g.fillStyle = C.red;
        g.fillRect(8 + (i % 3) * 12 + len * k + 3, 2 + i * 33, 3, 24);
      }
    }
    g.fillStyle = rgba(C.bone, 0.12);
    g.fillRect(0, 0, 2, h);
  },
  terminal(g, w, h, t) {
    const T = t % 120;
    const cmd = '$ npm test';
    const n = Math.floor(clamp(T / 14) * cmd.length);
    demoText(g, cmd.slice(0, n), 4, 26, C.bone, 1, 700);
    if (T < 14 || T % 24 < 14) {
      g.fillStyle = C.red;
      g.fillRect(4 + width(g, mono(16, 700), cmd.slice(0, n)), 12, 8, 18);
    }
    const rows = [['parser', 18], ['easing', 24], ['compositor', 30], ['post', 36]];
    rows.forEach(([s, at], i) => {
      if (T < at) return;
      const k = clamp((T - at) / 5);
      demoText(g, '✓', 4, 60 + i * 28, C.mint, k, 700);
      demoText(g, s, 26, 60 + i * 28, C.mist, k);
    });
    if (T >= 46) demoText(g, '✓ all passed', 4, 60 + 4 * 28 + 8, C.mint, clamp((T - 46) / 5), 700);
  },
  globe(g, w, h, t) {
    const T = t % 130;
    const q = 'motion easing css';
    const n = Math.floor(clamp(T / 22) * q.length);
    fillRR(g, 0, 0, w, 36, 18, C.panel3);
    icon(g, 'search', 20, 18, 18, C.mist, { lw: 2.2 });
    demoText(g, q.slice(0, n), 38, 23, C.bone);
    if (T < 22 && T % 16 < 9) {
      g.fillStyle = C.red;
      g.fillRect(38 + width(g, mono(16), q.slice(0, n)), 9, 2, 18);
    }
    ['ease-out, explained', 'cubic-bezier builder', 'spring physics 101'].forEach((s, i) => {
      const at = 34 + i * 7;
      if (T < at) return;
      const k = clamp((T - at) / 10);
      const y = 58 + i * 58 + (1 - k) * 16;
      const hot = T > 66 + i * 12 && T < 78 + i * 12;
      if (hot) fillRR(g, -8, y - 20, w + 16, 48, 8, rgba(C.red, 0.14));
      fillCircle(g, 4, y - 4, 5, [C.azure, C.gold, C.mint][i]);
      demoText(g, s, 20, y, hot ? C.bone : C.mist, k, hot ? 700 : 500);
      demoText(g, ['developer.mozilla.org', 'easings.net', 'web.dev'][i], 20, y + 20, C.dim, k);
    });
  },
  cursor(g, w, h, t) {
    const T = t % 120;
    // mini browser
    fillRR(g, 0, 0, w, h, 10, C.panel3);
    g.fillStyle = rgba(C.bone, 0.06);
    g.fillRect(0, 0, w, 28);
    [['#ff5f57', 0], ['#febc2e', 1], ['#28c840', 2]].forEach(([c, i]) => fillCircle(g, 14 + i * 13, 14, 4, c));
    fillRR(g, 58, 7, w - 70, 14, 7, rgba(C.bone, 0.08));
    const swapped = T >= 60;
    // page content: two layouts, swapped by the click
    if (!swapped) {
      fillRR(g, 16, 48, 150, 14, 7, rgba(C.bone, 0.9));
      fillRR(g, 16, 72, 110, 9, 4, rgba(C.bone, 0.35));
      fillRR(g, 16, 88, 130, 9, 4, rgba(C.bone, 0.35));
      const bx = 16, by = 116, bw = 104, bh = 36;
      const press = 1 - 0.1 * Math.sin(clamp((T - 44) / 8) * Math.PI);
      g.save();
      g.translate(bx + bw / 2, by + bh / 2);
      g.scale(press, press);
      fillRR(g, bx - bw / 2, by - bh / 2, bw, bh, 18, C.red);
      g.restore();
      fillRR(g, bx + 32, by + 14, 40, 8, 4, '#1a0a04');
      if (T >= 44 && T < 64) {
        g.globalAlpha = 1 - (T - 44) / 20;
        strokeCircle(g, bx + bw / 2, by + bh / 2, 18 + (T - 44) * 3.2, C.red, 3);
        g.globalAlpha = 1;
      }
    } else {
      const k = clamp((T - 60) / 12);
      fillRR(g, 16, 48, w - 32, 70, 8, rgba(C.red, 0.28 * k + 0.001));
      [[16, 130], [16, 150], [16, 170]].forEach(([x, y], i) => fillRR(g, x, y, (120 + i * 30) * k, 9, 4, rgba(C.bone, 0.5)));
    }
    // the cursor: arcs in from the corner, clicks, drifts away
    const inn = e(T, 8, 30, E.outQuint), out = e(T, 66, 40, inOutCubic);
    const x = lerp(lerp(w + 20, 68, inn), w + 30, out), y = lerp(lerp(h + 20, 134, inn), h + 10, out);
    g.save();
    g.translate(x, y);
    g.scale(1.25, 1.25);
    g.fillStyle = C.bone;
    g.strokeStyle = C.ink;
    g.lineWidth = 1.6;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-8, -9.5);
    g.lineTo(7.5, -1);
    g.lineTo(0.6, 0.4);
    g.lineTo(-3.4, 7);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  },
  branch(g, w, h, t) {
    const T = t % 130;
    ['调研', '实现', '审查'].forEach((s, i) => {
      const y = 14 + i * 62;
      const k = e(T, 4 + i * 5, 40 - i * 6, E.softOut);
      const done = k >= 1;
      icon(g, done ? 'check' : 'branch', 14, y, 20, done ? C.mint : C.mist, { lw: 2.4, k: done ? clamp((T - (44 - i * 6)) / 8) : 1 });
      demoText(g, s, 34, y + 6, done ? C.bone : C.mist, 1, done ? 700 : 500);
      fillRR(g, 90, y - 3, w - 98, 8, 4, rgba(C.bone, 0.09));
      if (k > 0) fillRR(g, 90, y - 3, (w - 98) * k, 8, 4, done ? C.mint : C.red);
    });
    const mk = clamp((T - 56) / 10);
    if (mk > 0) {
      line(g, w / 2, 200, w / 2, 214);
      g.strokeStyle = rgba(C.bone, 0.3);
      g.lineWidth = 2;
      g.stroke();
      fillRR(g, w / 2 - 62, 216, 124 * mk, 34, 17, rgba(C.mint, 0.16 * mk));
      demoText(g, '✓ 已合并', w / 2, 238, C.mint, mk, 700);
    }
  },
  clock(g, w, h, t) {
    const cxp = 52, cyp = 62, r = 40;
    strokeCircle(g, cxp, cyp, r, rgba(C.bone, 0.3), 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      line(g, cxp + Math.cos(a) * (r - 6), cyp + Math.sin(a) * (r - 6), cxp + Math.cos(a) * (r - 2), cyp + Math.sin(a) * (r - 2));
      g.strokeStyle = rgba(C.bone, 0.5);
      g.lineWidth = 2;
      g.stroke();
    }
    const a = (t * 0.11) % TAU - Math.PI / 2;
    line(g, cxp, cyp, cxp + Math.cos(a) * (r - 10), cyp + Math.sin(a) * (r - 10));
    g.strokeStyle = C.red;
    g.lineWidth = 3.5;
    g.lineCap = 'round';
    g.stroke();
    fillCircle(g, cxp, cyp, 4, C.red);
    demoText(g, ['09:00', '09:05', '09:10', '09:15'][Math.floor(t / 24) % 4], 104, 58, C.bone, 1, 700);
    ['每天', '工作日', '每周一'].forEach((s, i) => {
      const on = Math.floor(t / 30) % 3 === i;
      fillRR(g, 104, 72 + i * 30, 72, 24, 12, rgba(C.red, on ? 0.85 : 0.12));
      demoText(g, s, 140, 89 + i * 30, on ? '#1a0a04' : C.mist, 1, on ? 700 : 500);
    });
  },
};
const DEMO_START = [0, 52, 0, 112, 186, 0];

function camera(f) {
  let i = 0;
  while (i < CAM.length - 2 && f >= CAM[i + 1][0]) i++;
  const a = CAM[i], b = CAM[i + 1];
  const k = E.io(clamp((f - a[0]) / (b[0] - a[0])));
  return { zoom: lerp(a[1], b[1], k), x: lerp(a[2], b[2], k), y: lerp(a[3], b[3], k) };
}

export default {
  id: 's02_tools',
  name: '工具',
  en: 'TOOLS',

  fx(f, fx) {
    fx.bloom = 0.6;
  },
  mb: (f) => ((f > 36 && f < 66) || (f > 104 && f < 132) || (f > 168 && f < 196) || (f > 234 && f < 268) ? 6 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);
    const c = camera(f);
    ctx.save();
    cam(ctx, W, H, { zoom: c.zoom, x: c.zoom * (W / 2 - c.x), y: c.zoom * (H / 2 - c.y) });

    // agent bus: one core feeding six tools
    const bus = e(f, 4, 30, E.out);
    ctx.strokeStyle = rgba(C.bone, 0.16);
    ctx.lineWidth = 1.5;
    line(ctx, 960 - (cx(5) - 960) * bus, BUS_Y, 960 + (cx(5) - 960) * bus, BUS_Y);
    ctx.stroke();
    const ringR = 22 * e(f, 0, 18, E.out);
    if (ringR > 0) {
      const beat = Math.exp(-(((f % 30) + 30) % 30) / 7);
      fillCircle(ctx, 960, BUS_Y, ringR + 14 + 6 * beat, rgba(C.red, 0.14 + 0.1 * beat));
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(960, BUS_Y, ringR * (1 + 0.06 * beat), -Math.PI / 2, -Math.PI / 2 + TAU * 0.82);
      ctx.stroke();
    }
    TOOLS.forEach((tool, i) => {
      const x = cx(i) - CARD_W / 2, y = CARD_Y;
      const k = e(f, 2 + i * 3, 24, (t) => outBack(t, 1.4));
      if (k <= 0) return;
      // drop from the bus
      const dk = e(f, 10 + i * 3, 14, E.out);
      ctx.strokeStyle = rgba(C.bone, 0.16);
      ctx.lineWidth = 1.5;
      line(ctx, cx(i), BUS_Y, cx(i), lerp(BUS_Y, y, dk));
      ctx.stroke();
      if (dk >= 1) {
        // pulses travelling down the wire
        for (let q = 0; q < 2; q++) {
          const u = ((f * 0.012 + q * 0.5 + i * 0.17) % 1);
          if (u < 0.35) continue;
          const v = (u - 0.35) / 0.65;
          fillCircle(ctx, cx(i), lerp(BUS_Y, y, v), 3.2, rgba(C.ember2, 1 - v * 0.6));
        }
      }
      ctx.save();
      ctx.translate(x + CARD_W / 2, y + CARD_H / 2);
      ctx.scale(lerp(0.8, 1, k), lerp(0.8, 1, k));
      ctx.globalAlpha = clamp(k * 2);
      ctx.translate(-(x + CARD_W / 2), -(y + CARD_H / 2));
      fillRR(ctx, x - 2, y - 2, CARD_W + 4, CARD_H + 4, 22, rgba(C.bone, 0.075));
      fillRR(ctx, x, y, CARD_W, CARD_H, 20, C.panel);
      fillRR(ctx, x + 24, y + 26, 58, 58, 16, rgba(C.red, 0.14));
      icon(ctx, tool.id, x + 53, y + 55, 32, C.red, { lw: 2, k: e(f, 10 + i * 3, 18, E.out) });
      txt(ctx, tool.zh, x + 24, y + 124, { font: F.zh(30, 700), color: C.bone });
      txt(ctx, tool.en, x + 24, y + 152, { font: F.mono(16, 500), color: C.mist, ls: 3 });
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 24, y + 170, CARD_W - 48, 290);
      ctx.clip();
      ctx.translate(x + 24, y + 176);
      DEMOS[tool.id](ctx, CARD_W - 48, 290, Math.max(0, f - DEMO_START[i]));
      ctx.restore();
      ctx.restore();
    });
    ctx.restore();
    // the index label steps aside while the camera is inside a card
    skillChrome(ctx, f, 300, { n: 4, caption: '不只是会写，还会亲自动手', captionAt: 258, label: clamp((1.5 - c.zoom) / 0.35) });
  },

  cues(add) {
    [36, 104, 168, 234].forEach((fr, i) => add(fr, 'whoosh', { dur: i === 3 ? 30 : 26, dir: i === 3 ? [-1, 0] : [1, 0] }));
    for (let i = 0; i < 6; i++) add(16 + i * 4, 'tick', { note: 60 + i * 4 });
    [70, 76, 82, 88].forEach((fr) => add(fr, 'success', { small: true }));
    add(98, 'success');
    add(CLICK, 'click');
    [212, 220, 230, 242].forEach((fr) => add(fr, 'success', { small: true }));
  },
};
