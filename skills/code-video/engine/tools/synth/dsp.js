// Sample-accurate building blocks for the soundtrack. Pure JS, no dependencies, fully deterministic.
export const SR = 48000;
export const TAU = Math.PI * 2;
export const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const decay = (t, tau) => Math.exp(-t / tau);

// xorshift32 — every random decision in the score is reproducible
export function rng(seed = 88675123) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
export const noiseGen = (seed) => {
  const r = rng(seed);
  return () => r() * 2 - 1;
};

// Band-limited saw (PolyBLEP). phase in 0..1, dt = frequency / SR.
export function blep(ph, dt) {
  let v = 2 * ph - 1;
  if (ph < dt) {
    const t = ph / dt;
    v -= t + t - t * t - 1;
  } else if (ph > 1 - dt) {
    const t = (ph - 1) / dt;
    v -= t * t + t + t + 1;
  }
  return v;
}

// Topology-preserving state-variable filter: unconditionally stable, cheap to retune every sample.
export const svf = (fc, Q = 0.707) => svfSet({ g: 0, k: 0, a1: 0, a2: 0, a3: 0, ic1: 0, ic2: 0, lo: 0, bp: 0, hi: 0 }, fc, Q);
export function svfSet(s, fc, Q) {
  s.g = Math.tan((Math.PI * Math.min(Math.max(fc, 10), SR * 0.45)) / SR);
  if (Q !== undefined) s.k = 1 / Math.max(Q, 0.3);
  s.a1 = 1 / (1 + s.g * (s.g + s.k));
  s.a2 = s.g * s.a1;
  s.a3 = s.g * s.a2;
  return s;
}
export function svfRun(s, x) {
  const v3 = x - s.ic2;
  const v1 = s.a1 * s.ic1 + s.a2 * v3;
  const v2 = s.ic2 + s.a2 * s.ic1 + s.a3 * v3;
  s.ic1 = 2 * v1 - s.ic1;
  s.ic2 = 2 * v2 - s.ic2;
  s.lo = v2;
  s.bp = v1;
  s.hi = x - s.k * v1 - v2;
  return s;
}
export function onepole(fc) {
  return { a: 1 - Math.exp((-TAU * Math.min(fc, SR * 0.45)) / SR), y: 0 };
}
export const lowpass1 = (f, x) => (f.y += (x - f.y) * f.a);

// ---- mixing ----
export const bus = (n) => ({ L: new Float32Array(n), R: new Float32Array(n), rev: new Float32Array(n), dly: new Float32Array(n) });

// Add a mono source at time t with constant-power pan, plus reverb / delay sends.
export function place(b, src, t, gain = 1, pan = 0, rev = 0, dly = 0) {
  const i0 = Math.round(t * SR), n = src.length, N = b.L.length;
  if (i0 >= N || i0 + n <= 0) return;
  const a = (Math.max(-1, Math.min(1, pan)) + 1) * (Math.PI / 4);
  const gl = Math.cos(a) * gain, gr = Math.sin(a) * gain, gm = gain * Math.SQRT1_2;
  const a0 = Math.max(0, -i0), a1 = Math.min(n, N - i0);
  for (let i = a0; i < a1; i++) {
    const j = i0 + i, v = src[i];
    b.L[j] += v * gl;
    b.R[j] += v * gr;
    if (rev) b.rev[j] += v * gm * rev;
    if (dly) b.dly[j] += v * gm * dly;
  }
}
// Add a stereo source.
export function placeStereo(b, L, R, t, gain = 1, rev = 0) {
  const i0 = Math.round(t * SR), n = L.length, N = b.L.length;
  if (i0 >= N || i0 + n <= 0) return;
  const a0 = Math.max(0, -i0), a1 = Math.min(n, N - i0);
  for (let i = a0; i < a1; i++) {
    const j = i0 + i;
    b.L[j] += L[i] * gain;
    b.R[j] += R[i] * gain;
    if (rev) b.rev[j] += (L[i] + R[i]) * 0.5 * gain * rev;
  }
}

// ---- effects ----
const COMB = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const AP = [556, 441, 341, 225];

// Freeverb-style plate: 8 parallel damped combs + 4 allpasses per channel; stereo from the tuning offset.
export function reverb(input, { feedback = 0.84, damp = 0.3, pre = 0.018, wet = 1 } = {}) {
  const n = input.length;
  const outL = new Float32Array(n), outR = new Float32Array(n);
  const k = SR / 44100;
  const mk = (offset) => ({
    combs: COMB.map((x) => ({ b: new Float32Array(Math.round((x + offset) * k)), i: 0, s: 0 })),
    aps: AP.map((x) => ({ b: new Float32Array(Math.round((x + offset) * k)), i: 0 })),
  });
  const chL = mk(0), chR = mk(23);
  const preN = Math.round(pre * SR);
  const channel = (ch, x) => {
    let y = 0;
    for (let c = 0; c < 8; c++) {
      const cb = ch.combs[c];
      const o = cb.b[cb.i];
      cb.s = o * (1 - damp) + cb.s * damp;
      cb.b[cb.i] = x + cb.s * feedback;
      cb.i = (cb.i + 1) % cb.b.length;
      y += o;
    }
    for (let a = 0; a < 4; a++) {
      const ap = ch.aps[a];
      const o = ap.b[ap.i];
      ap.b[ap.i] = y + o * 0.5;
      ap.i = (ap.i + 1) % ap.b.length;
      y = o - y;
    }
    return y;
  };
  for (let i = 0; i < n; i++) {
    const x = (i >= preN ? input[i - preN] : 0) * 0.016 * wet;
    outL[i] = channel(chL, x);
    outR[i] = channel(chR, x);
  }
  return [outL, outR];
}

// Ping-pong delay: one line, taps at `time` (right) and `2·time` (left), low-passed feedback.
export function pingpong(input, { time = 0.375, feedback = 0.38, tone = 4200, wet = 1 } = {}) {
  const n = input.length, L = new Float32Array(n), R = new Float32Array(n);
  const len = Math.round(2 * time * SR), d = new Float32Array(len), t1 = Math.round(time * SR);
  const lp = onepole(tone);
  let w = 0;
  for (let i = 0; i < n; i++) {
    const r = d[(w - t1 + len) % len], l = d[w];
    R[i] = r * wet;
    L[i] = l * wet;
    d[w] = input[i] + lowpass1(lp, l) * feedback;
    w = (w + 1) % len;
  }
  return [L, R];
}

// Look-ahead peak limiter (5 ms attack, smooth release), in place. Returns the most gain reduction used (dB).
export function limit(L, R, { ceiling = 0.891, look = 0.005, release = 0.09 } = {}) {
  const n = L.length, w = Math.max(1, Math.round(look * SR));
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    need[i] = p > ceiling ? ceiling / p : 1;
  }
  // target[j] = minimum gain needed over need[j .. j + w - 1] (sliding-window minimum via a monotone deque)
  const target = new Float32Array(n);
  const dq = new Int32Array(n);
  let h = 0, tl = 0;
  for (let i = 0; i < n; i++) {
    while (tl > h && need[dq[tl - 1]] >= need[i]) tl--;
    dq[tl++] = i;
    const j = i - w + 1;
    while (dq[h] < j) h++;
    if (j >= 0) target[j] = need[dq[h]];
  }
  for (let j = Math.max(0, n - w + 1); j < n; j++) {
    let m = 1;
    for (let i = j; i < n; i++) if (need[i] < m) m = need[i];
    target[j] = m;
  }
  const dl = new Float32Array(w), dr = new Float32Array(w);
  const rel = Math.exp(-1 / (release * SR));
  const slope = 1 / w;
  let g = 1, minG = 1;
  for (let i = 0; i < n; i++) {
    const tg = target[i];
    if (tg < g) g = Math.max(tg, g - slope);
    else g += (1 - g) * (1 - rel);
    if (g < minG) minG = g;
    const o = i - w;
    let xL = 0, xR = 0;
    if (o >= 0) {
      xL = dl[o % w];
      xR = dr[o % w];
    }
    dl[i % w] = L[i];
    dr[i % w] = R[i];
    L[i] = xL * g;
    R[i] = xR * g;
  }
  return 20 * Math.log10(minG);
}

// Peak / RMS / stereo correlation of a time range, for verifying the mix by numbers.
export function stats(L, R, t0 = 0, t1 = L.length / SR) {
  const a = Math.max(0, Math.round(t0 * SR)), b = Math.min(L.length, Math.round(t1 * SR));
  let pk = 0, sum = 0, corr = 0, eL = 0, eR = 0;
  for (let i = a; i < b; i++) {
    const l = L[i], r = R[i];
    if (Math.abs(l) > pk) pk = Math.abs(l);
    if (Math.abs(r) > pk) pk = Math.abs(r);
    const m = (l + r) * 0.5;
    sum += m * m;
    corr += l * r;
    eL += l * l;
    eR += r * r;
  }
  const n = Math.max(1, b - a);
  return {
    peakDb: +(20 * Math.log10(pk + 1e-9)).toFixed(1),
    rmsDb: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1),
    corr: +(corr / Math.sqrt(eL * eR + 1e-12)).toFixed(2),
  };
}

// Radix-2 FFT (in place); returns the magnitude spectrum of the first half.
export function fftMag(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i], ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TAU / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < half; j++) {
        const ur = re[i + j], ui = im[i + j];
        const xr = re[i + j + half], xi = im[i + j + half];
        const vr = xr * cr - xi * ci, vi = xr * ci + xi * cr;
        re[i + j] = ur + vr;
        im[i + j] = ui + vi;
        re[i + j + half] = ur - vr;
        im[i + j + half] = ui - vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
  const m = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) m[i] = Math.hypot(re[i], im[i]);
  return m;
}
