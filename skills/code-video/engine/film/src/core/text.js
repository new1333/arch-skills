// Typography engine: cached metrics, per-glyph kinetic reveals, masked line rises, text → point clouds.
import { clamp, p, e } from './math.js';
import { C } from './color.js';
import { E } from './ease.js';
import { make } from './canvas.js';

// ---- ambient alpha stack: group fades multiply into every helper ----
const stack = [1];
export const pushAlpha = (a) => void stack.push(stack[stack.length - 1] * clamp(a));
export const popAlpha = () => void (stack.length > 1 && stack.pop());
export const resetAlpha = () => void (stack.length = 1);
export const ga = (a = 1) => a * stack[stack.length - 1];

const mcache = new Map();
export function width(ctx, font, str, ls = 0) {
  const key = font + '|' + ls + '|' + str;
  let w = mcache.get(key);
  if (w === undefined) {
    const pf = ctx.font, pl = ctx.letterSpacing;
    ctx.font = font;
    ctx.letterSpacing = ls ? ls + 'px' : '0px';
    w = ctx.measureText(str).width;
    ctx.font = pf;
    ctx.letterSpacing = pl;
    mcache.set(key, w);
  }
  return w;
}

// Ink bounds of a specific string (tight masks).
const icache = new Map();
export function ink(ctx, font, str, ls = 0) {
  const key = font + '|' + ls + '|' + str;
  let m = icache.get(key);
  if (!m) {
    const pf = ctx.font, pl = ctx.letterSpacing;
    ctx.font = font;
    ctx.letterSpacing = ls ? ls + 'px' : '0px';
    const r = ctx.measureText(str);
    ctx.font = pf;
    ctx.letterSpacing = pl;
    m = { asc: r.actualBoundingBoxAscent, desc: r.actualBoundingBoxDescent, left: r.actualBoundingBoxLeft, w: r.width };
    icache.set(key, m);
  }
  return m;
}

// Vertical metrics for a font: cap/x height and the CJK box.
const fcache = new Map();
export function metrics(ctx, font) {
  let m = fcache.get(font);
  if (!m) {
    ctx.save();
    ctx.font = font;
    const H = ctx.measureText('H'), x = ctx.measureText('x'), zh = ctx.measureText('国');
    ctx.restore();
    const em = parseFloat(/([\d.]+)px/.exec(font)?.[1] || '16');
    m = {
      em,
      cap: H.actualBoundingBoxAscent || em * 0.7,
      xh: x.actualBoundingBoxAscent || em * 0.5,
      zhAsc: zh.actualBoundingBoxAscent || em * 0.88,
      zhDesc: zh.actualBoundingBoxDescent || em * 0.12,
      asc: Math.max(H.actualBoundingBoxAscent || 0, zh.actualBoundingBoxAscent || 0) || em * 0.88,
      desc: Math.max(em * 0.22, zh.actualBoundingBoxDescent || 0),
    };
    fcache.set(font, m);
  }
  return m;
}

// Plain draw. Returns advance width.
export function txt(ctx, str, x, y, o = {}) {
  const { font = '400 32px NotoSC', color = C.bone, align = 'left', baseline = 'alphabetic', alpha = 1, ls = 0, stroke = null, shadow = null, maxW = 0 } = o;
  if (!str || alpha <= 0.002) return 0;
  const w = width(ctx, font, str, ls);
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.letterSpacing = ls ? ls + 'px' : '0px';
  ctx.globalAlpha = ga(alpha);
  ctx.save();
  if (maxW && w > maxW) {
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.translate(x0, y);
    ctx.scale(maxW / w, 1);
    ctx.textAlign = 'left';
    x = 0;
  }
  if (shadow) {
    ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = shadow.blur || 20;
    ctx.shadowOffsetY = shadow.y || 0;
    ctx.shadowOffsetX = shadow.x || 0;
  }
  if (stroke) {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.lw || 2;
    ctx.lineJoin = 'round';
    ctx.strokeText(str, x, y);
  } else {
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  ctx.restore();
  ctx.letterSpacing = '0px';
  ctx.globalAlpha = 1;
  return w;
}

// Glyph positions with real kerning (prefix widths).
const posCache = new Map();
export function layout(ctx, font, str, ls = 0) {
  const key = font + '|' + ls + '|' + str;
  let L = posCache.get(key);
  if (L) return L;
  const chars = Array.from(str);
  const xs = new Float64Array(chars.length);
  for (let i = 1; i < chars.length; i++) xs[i] = width(ctx, font, chars.slice(0, i).join(''), ls);
  L = { chars, xs, total: width(ctx, font, str, ls) };
  posCache.set(key, L);
  return L;
}

// Per-glyph kinetic reveal. `font` may be a function (i, k) => font string to animate variable axes.
//   f: frame, start, dur, stagger (frames/char), ease, dy, dx, scale, spread (extra tracking collapsing to 0),
//   alpha (multiplier), fadeIn (tie opacity to the reveal), clip (reveal through a line mask).
export function charReveal(ctx, str, x, y, o = {}) {
  const {
    font = '400 32px NotoSC', color = C.bone, align = 'left', baseline = 'alphabetic',
    f = 0, start = 0, dur = 20, stagger = 2, ease = E.out, ls = 0, spread = 0,
    dy = 0, dx = 0, scale = 1, alpha = 1, fadeIn = true, origin = 'baseline', stroke = null,
  } = o;
  const base = typeof font === 'function' ? font(0, 1) : font;
  const L = layout(ctx, base, str, ls);
  const n = L.chars.length;
  const x0 = align === 'center' ? x - L.total / 2 : align === 'right' ? x - L.total : x;
  if (alpha <= 0.002) return L.total;
  const m = metrics(ctx, base);
  const oy = origin === 'center' ? m.asc / 2 : 0;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = baseline;
  ctx.letterSpacing = '0px';
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const raw = p(f, start + i * stagger, dur);
    if (raw <= 0) continue;
    const k = raw >= 1 ? 1 : ease(raw);
    const ch = L.chars[i];
    const cw = (i < n - 1 ? L.xs[i + 1] : L.total) - L.xs[i];
    const cx = x0 + L.xs[i] + cw / 2 + spread * (i - (n - 1) / 2) * (1 - k);
    const s = scale === 1 ? 1 : scale + (1 - scale) * k;
    const a = alpha * (fadeIn ? Math.min(1, raw * 2.4) : 1);
    if (a <= 0.002) continue;
    ctx.save();
    ctx.translate(cx + dx * (1 - k), y + oy + dy * (1 - k));
    if (s !== 1) ctx.scale(s, s);
    ctx.globalAlpha = ga(a);
    ctx.font = typeof font === 'function' ? font(i, k) : font;
    if (stroke) {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.lw || 2;
      ctx.strokeText(ch, -cw / 2, -oy);
    } else {
      ctx.fillStyle = color;
      ctx.fillText(ch, -cw / 2, -oy);
    }
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  return L.total;
}

// Classic masked line: text rises from below inside its own ink box. k is already eased (0..1).
export function lineMask(ctx, str, x, y, k, o = {}) {
  const { font = '400 32px NotoSC', color = C.bone, align = 'left', alpha = 1, pad = 6, dy = 0, ls = 0, reveal = 1, stroke = null } = o;
  if (k <= 0 || alpha <= 0.002) return 0;
  const m = ink(ctx, font, str, ls);
  const x0 = align === 'center' ? x - m.w / 2 : align === 'right' ? x - m.w : x;
  const top = y - m.asc - pad, h = m.asc + m.desc + pad * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 - m.w * 0.08 - pad, top, m.w * 1.16 + pad * 2, h * reveal);
  ctx.clip();
  const rise = dy || h * 0.92;
  txt(ctx, str, x0, y + (1 - k) * rise, { font, color, alpha, ls, stroke });
  ctx.restore();
  return m.w;
}

// Left-to-right wipe inside the ink box (k already eased).
export function wipeMask(ctx, str, x, y, k, o = {}) {
  const { font = '400 32px NotoSC', color = C.bone, align = 'left', alpha = 1, pad = 6, ls = 0, from = 'left' } = o;
  if (k <= 0 || alpha <= 0.002) return 0;
  const m = ink(ctx, font, str, ls);
  const x0 = align === 'center' ? x - m.w / 2 : align === 'right' ? x - m.w : x;
  const top = y - m.asc - pad, h = m.asc + m.desc + pad * 2;
  const w = (m.w + pad * 2) * k;
  ctx.save();
  ctx.beginPath();
  ctx.rect(from === 'left' ? x0 - pad : from === 'right' ? x0 + m.w + pad - w : x0 + m.w / 2 - w / 2, top, w, h);
  ctx.clip();
  txt(ctx, str, x0, y, { font, color, alpha, ls });
  ctx.restore();
  return m.w;
}

// Character-level line wrap (CJK has no spaces, so wrap by glyph; keep Latin words whole).
export function wrap(ctx, str, font, maxW) {
  const out = [];
  for (const para of str.split('\n')) {
    let line = '';
    const tokens = para.match(/[A-Za-z0-9_@./:%+\-~#]+|\s+|./gu) || [];
    for (const tk of tokens) {
      if (line && width(ctx, font, line + tk) > maxW && tk.trim()) {
        out.push(line.trimEnd());
        line = tk.trimStart();
      } else line += tk;
    }
    out.push(line.trimEnd());
  }
  return out;
}

export const fmtInt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const fmtFixed = (n, d) => n.toFixed(d);

// Sample the ink of a string into a point cloud centered on (0,0). Used for text→particle effects.
export function textPoints(str, font, { step = 5, jitter = 0.3, pad = 24, alpha = 110 } = {}) {
  const c = make(64, 64);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = font;
  const m = g.measureText(str);
  const w = Math.ceil(m.width + pad * 2), h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2);
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.font = font;
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#fff';
  x.fillText(str, pad, pad + m.actualBoundingBoxAscent);
  const data = x.getImageData(0, 0, w, h).data;
  const pts = [];
  const cx = w / 2, cy = h / 2;
  let row = 0;
  for (let yy = 0; yy < h; yy += step, row++) {
    let col = 0;
    for (let xx = (row % 2) * step * 0.5; xx < w; xx += step, col++) {
      if (data[(yy * w + Math.floor(xx)) * 4 + 3] > alpha) {
        const s = Math.sin(row * 12.9898 + col * 78.233) * 43758.5453;
        const s2 = Math.sin(row * 39.346 + col * 11.135) * 24634.6345;
        pts.push(xx - cx + (s - Math.floor(s) - 0.5) * step * jitter, yy - cy + (s2 - Math.floor(s2) - 0.5) * step * jitter);
      }
    }
  }
  return { pts: new Float32Array(pts), w, h, n: pts.length / 2 };
}

// Block caret (terminal cursor).
export function caret(ctx, x, y, w, h, color, alpha = 1) {
  ctx.globalAlpha = ga(alpha);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
}
