// The ZCODE wordmark: Archivo Black with the O replaced by a vermilion ring.
import { TAU } from '../core/math.js';
import { C } from '../core/color.js';
import { width, metrics, ga } from '../core/text.js';
import { F } from '../core/fonts.js';

export const LETTERS = ['Z', 'C', 'O', 'D', 'E'];

// Geometry for a given size / width-axis value. xs are letter origins relative to the centre, on the baseline.
export function logoLayout(ctx, size, wdth, tracking = 0) {
  const font = F.enX(size, wdth);
  const ws = LETTERS.map((ch) => width(ctx, font, ch));
  const total = ws.reduce((a, b) => a + b, 0) + tracking * 4;
  const xs = [];
  let x = -total / 2;
  for (let i = 0; i < 5; i++) {
    xs.push(x);
    x += ws[i] + tracking;
  }
  return { font, ws, xs, total, cap: metrics(ctx, font).cap, size, wdth, ringR: (Math.min(metrics(ctx, font).cap, ws[2]) * 0.5) * 0.9 };
}

// Paint the wordmark into context g with its baseline centre at (ox, oy).
// letter(i) → { scale, alpha, dx, dy } per glyph; ring* control the O.
export function drawLogo(g, L, ox, oy, o = {}) {
  const { color = C.bone, ringColor = C.red, ringK = 1, ringRot = 0, ringGap = 0, ringScale = 1, ringLw = 0.5, letter = null } = o;
  const place = (i, cx, cy, fn) => {
    const t = letter ? letter(i) || {} : {};
    const a = t.alpha ?? 1;
    if (a <= 0.002) return;
    g.save();
    g.globalAlpha = ga(a);
    const s = t.scale ?? 1;
    g.translate(cx + (t.dx || 0), cy + (t.dy || 0));
    if (s !== 1) g.scale(s, s);
    g.translate(-cx, -cy);
    fn(t);
    g.restore();
  };
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  for (let i = 0; i < 5; i++) {
    if (i === 2) continue;
    const cx = ox + L.xs[i] + L.ws[i] / 2;
    place(i, cx, oy - L.cap / 2, () => {
      g.fillStyle = typeof color === 'function' ? color(i) : color;
      g.font = L.font;
      g.fillText(LETTERS[i], ox + L.xs[i], oy);
    });
  }
  const rcx = ox + L.xs[2] + L.ws[2] / 2, rcy = oy - L.cap / 2;
  const R = L.ringR * ringScale;
  if (ringK > 0.002 && R > 0.5) {
    place(2, rcx, rcy, (t) => {
      g.strokeStyle = ringColor;
      g.lineWidth = R * ringLw * (t.lw ?? 1);
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(rcx, rcy, R, ringRot, ringRot + TAU * Math.min(ringK, 1) * (1 - ringGap));
      g.stroke();
    });
  }
}
