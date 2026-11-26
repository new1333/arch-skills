// Easing curves, cubic-bezier solver and damped springs. Domain and range are 0..1 unless noted.
import { TAU, clamp } from './math.js';

export const linear = (t) => t;
export const inQuad = (t) => t * t;
export const outQuad = (t) => 1 - (1 - t) * (1 - t);
export const inOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const inCubic = (t) => t * t * t;
export const outCubic = (t) => 1 - Math.pow(1 - t, 3);
export const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const inQuart = (t) => t * t * t * t;
export const outQuart = (t) => 1 - Math.pow(1 - t, 4);
export const inOutQuart = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);
export const inQuint = (t) => t * t * t * t * t;
export const outQuint = (t) => 1 - Math.pow(1 - t, 5);
export const inOutQuint = (t) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2);
export const inExpo = (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10));
export const outExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const inOutExpo = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
export const inSine = (t) => 1 - Math.cos((t * Math.PI) / 2);
export const outSine = (t) => Math.sin((t * Math.PI) / 2);
export const inOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const inCirc = (t) => 1 - Math.sqrt(1 - Math.pow(t, 2));
export const outCirc = (t) => Math.sqrt(1 - Math.pow(t - 1, 2));
export const inOutCirc = (t) => (t < 0.5 ? (1 - Math.sqrt(1 - Math.pow(2 * t, 2))) / 2 : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2);
export const inBack = (t, s = 1.70158) => t * t * ((s + 1) * t - s);
export const outBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
export const inOutBack = (t, s = 1.70158) => {
  const c = s * 1.525;
  return t < 0.5 ? (Math.pow(2 * t, 2) * ((c + 1) * 2 * t - c)) / 2 : (Math.pow(2 * t - 2, 2) * ((c + 1) * (t * 2 - 2) + c) + 2) / 2;
};
export const outElastic = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
export const outBounce = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
export const inOutBounce = (t) => (t < 0.5 ? (1 - outBounce(1 - 2 * t)) / 2 : (1 + outBounce(2 * t - 1)) / 2);
export const smooth = (t) => t * t * (3 - 2 * t);
export const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// Hold `n` discrete steps across the tween (counters, digital readouts).
export const steps = (n) => (t) => Math.min(n - 1, Math.floor(clamp(t) * n)) / (n - 1);

// CSS-style cubic-bezier(x1, y1, x2, y2) with x in [0,1]. Newton iterations + bisection fallback.
export const bezier = (x1, y1, x2, y2) => {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const dx = sampleX(t) - x;
      if (Math.abs(dx) < 1e-6) return sampleY(t);
      const d = sampleDX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= dx / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 24; i++) {
      const sx = sampleX(t);
      if (Math.abs(sx - x) < 1e-6) break;
      if (sx < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
};

// Damped spring step response. tau in seconds, w0 = undamped natural frequency (rad/s), zeta = damping ratio.
export const springStep = (tau, w0, zeta) => {
  if (tau <= 0) return 0;
  const wd = w0 * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * w0 * tau) * (Math.cos(wd * tau) + ((zeta * w0) / wd) * Math.sin(wd * tau));
};
// Spring as an ease of time: hz = oscillations per second, zeta < 1 overshoots.
export const makeSpring = (hz = 1.6, zeta = 0.5) => {
  const w0 = hz * TAU;
  const wd = w0 * Math.sqrt(1 - zeta * zeta);
  return (t) => {
    if (t <= 0) return 0;
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  };
};
// Spring driven by a frame clock: settles in roughly `settle` frames.
export const springEase = (settle = 30, zeta = 0.55) => makeSpring(3.2 / (settle / 60), zeta);

// House eases — the few curves this film speaks in.
export const E = {
  out: outExpo, // default entrance: snaps in, long settle
  in: inExpo, // default exit: waits, then leaves
  io: inOutExpo, // camera moves, reveals
  outQuint,
  inQuint,
  ioQuint: inOutQuint,
  outBackS: (t) => outBack(t, 1.2),
  outBackM: (t) => outBack(t, 1.9),
  softOut: bezier(0.22, 1, 0.36, 1), // "ease-out-quint-ish" smooth, no hard start
  softIo: bezier(0.65, 0, 0.35, 1),
  snappy: bezier(0.2, 0.9, 0.2, 1), // UI: fast out with a tiny push
  silk: bezier(0.83, 0, 0.17, 1), // long cinematic in-out
};
