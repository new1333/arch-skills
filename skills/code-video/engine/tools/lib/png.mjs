// Minimal PNG decoder (8-bit RGB/RGBA, non-interlaced) + pixel statistics, for verifying graded frames.
import fs from 'node:fs';
import zlib from 'node:zlib';

export function readPng(file) {
  const d = fs.readFileSync(file);
  let p = 8, w, h, ct, idat = [];
  while (p < d.length) {
    const n = d.readUInt32BE(p), t = d.toString('latin1', p + 4, p + 8), c = d.subarray(p + 8, p + 8 + n);
    p += 12 + n;
    if (t === 'IHDR') {
      w = c.readUInt32BE(0);
      h = c.readUInt32BE(4);
      ct = c[9];
    } else if (t === 'IDAT') idat.push(c);
    else if (t === 'IEND') break;
  }
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride), q = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[q++];
    const line = out.subarray(y * stride, (y + 1) * stride);
    raw.copy(line, 0, q, q + stride);
    q += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = v & 255;
    }
    prev = line;
  }
  return { width: w, height: h, channels: bpp, data: out };
}

// per-channel stats of a rectangle
export function patch(img, x0, y0, x1, y1) {
  const { width: w, channels: c, data } = img;
  const res = [];
  for (let ch = 0; ch < 3; ch++) {
    let sum = 0, sum2 = 0, mn = 255, mx = 0, n = 0;
    const hist = new Map();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const v = data[(y * w + x) * c + ch];
      sum += v;
      sum2 += v * v;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
      hist.set(v, (hist.get(v) || 0) + 1);
      n++;
    }
    const mean = sum / n;
    res.push({ ch, mean: +mean.toFixed(2), sd: +Math.sqrt(sum2 / n - mean * mean).toFixed(2), min: mn, max: mx, distinct: hist.size });
  }
  return res;
}

if (process.argv[1] && process.argv[1].endsWith('png.mjs')) {
  const img = readPng(process.argv[2]);
  console.log('size', img.width, img.height);
  const rects = process.argv.slice(3);
  for (let i = 0; i + 3 < rects.length; i += 4) {
    const [x0, y0, x1, y1] = rects.slice(i, i + 4).map(Number);
    console.log(`rect ${x0},${y0}-${x1},${y1}`, JSON.stringify(patch(img, x0, y0, x1, y1)));
  }
}
