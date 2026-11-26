// Canvas plumbing: offscreen buffers, paths, gradients.
export const make = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

// Rounded-rect path. r = number or [tl, tr, br, bl].
export const rr = (ctx, x, y, w, h, r = 0) => {
  const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r;
  const m = Math.min(w, h) / 2;
  const tl = Math.min(a, m), tr = Math.min(b, m), br = Math.min(c, m), bl = Math.min(d, m);
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
};
export const fillRR = (ctx, x, y, w, h, r, color) => {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
};
export const strokeRR = (ctx, x, y, w, h, r, color, lw = 1) => {
  rr(ctx, x, y, w, h, r);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
};

// stops: [[pos, color], ...]
export const lin = (ctx, x0, y0, x1, y1, stops) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [pos, c] of stops) g.addColorStop(pos, c);
  return g;
};
export const rad = (ctx, x, y, r0, r1, stops, x1 = x, y1 = y) => {
  const g = ctx.createRadialGradient(x, y, r0, x1, y1, r1);
  for (const [pos, c] of stops) g.addColorStop(pos, c);
  return g;
};

export const circle = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};
export const fillCircle = (ctx, x, y, r, color) => {
  circle(ctx, x, y, r);
  ctx.fillStyle = color;
  ctx.fill();
};
export const strokeCircle = (ctx, x, y, r, color, lw = 1) => {
  circle(ctx, x, y, r);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
};
export const line = (ctx, x0, y0, x1, y1) => {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
};
export const poly = (ctx, pts, close = true) => {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
};
// Polyline through points with the drawing limited to the first `k` fraction of its length (draw-on effect).
export const polyPartial = (ctx, pts, k = 1) => {
  if (k <= 0) return 0;
  let total = 0;
  const seg = [];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(d);
    total += d;
  }
  const limit = total * Math.min(k, 1);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    if (acc + seg[i - 1] <= limit) {
      ctx.lineTo(pts[i][0], pts[i][1]);
      acc += seg[i - 1];
    } else {
      const t = seg[i - 1] > 0 ? (limit - acc) / seg[i - 1] : 0;
      ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t);
      break;
    }
  }
  return limit;
};
// Dash-draw a single stroke path (already begun and ended) of known length.
export const dashDraw = (ctx, len, k, offset = 0) => {
  ctx.setLineDash([Math.max(0.01, len * Math.min(Math.max(k, 0), 1)), len]);
  ctx.lineDashOffset = offset;
};

export const clear = (ctx, w, h) => ctx.clearRect(0, 0, w, h);

// Camera: everything drawn afterwards lives in a world centered on the frame, moved/zoomed around that center.
export const cam = (ctx, W, H, { x = 0, y = 0, zoom = 1, rot = 0, sx = 1, sy = 1 } = {}) => {
  ctx.translate(W / 2 + x, H / 2 + y);
  if (rot) ctx.rotate(rot);
  ctx.scale(zoom * sx, zoom * sy);
  ctx.translate(-W / 2, -H / 2);
};

// Draw a bitmap mapped onto a quad (bilinear corner interpolation). Horizontal strips keep it cheap;
// each strip overlaps its neighbours by a pixel on both sides so bilinear filtering cannot open seams.
export const drawQuad = (ctx, img, [x0, y0], [x1, y1], [x2, y2], [x3, y3], strips = 24) => {
  const w = img.width, h = img.height;
  const ov = 1 / h;
  for (let i = 0; i < strips; i++) {
    const v0 = i / strips - ov, v1 = (i + 1) / strips + ov;
    // left edge runs (x0,y0) → (x3,y3), right edge (x1,y1) → (x2,y2)
    const ax = x0 + (x3 - x0) * v0, ay = y0 + (y3 - y0) * v0;
    const bx = x1 + (x2 - x1) * v0, by = y1 + (y2 - y1) * v0;
    const cx = x0 + (x3 - x0) * v1, cy = y0 + (y3 - y0) * v1;
    const dx = x1 + (x2 - x1) * v1, dy = y1 + (y2 - y1) * v1;
    // affine from strip space (u ∈ 0..w, v ∈ 0..h) to the screen
    const sx = (bx - ax) / w, sy = (by - ay) / w;
    const tx = (cx - ax) / h, ty = (cy - ay) / h;
    ctx.save();
    ctx.transform(sx, sy, tx, ty, ax, ay);
    ctx.drawImage(img, 0, v0 * h, w, (v1 - v0) * h, 0, 0, w, h);
    ctx.restore();
  }
};
