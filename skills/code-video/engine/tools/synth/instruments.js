// Every sound in the film, synthesised from noise, sines and saws. makeKit(seed) binds them to
// deterministic noise sources so the soundtrack renders identically every time.
import { SR, TAU, midi, decay, blep, svf, svfSet, svfRun, onepole, lowpass1, rng, noiseGen } from './dsp.js';

const N = (dur) => Math.max(8, Math.round(dur * SR));
// remove DC, scale to a target peak and fade the edges so nothing clicks
function tidy(o, level = 1, fade = 0.004) {
  let mean = 0, pk = 1e-9;
  for (let i = 0; i < o.length; i++) mean += o[i];
  mean /= o.length;
  for (let i = 0; i < o.length; i++) {
    o[i] -= mean;
    const a = Math.abs(o[i]);
    if (a > pk) pk = a;
  }
  const g = level / pk, n = Math.min(o.length >> 1, Math.round(fade * SR));
  for (let i = 0; i < n; i++) {
    const k = i / n;
    o[i] *= k;
    o[o.length - 1 - i] *= k;
  }
  for (let i = 0; i < o.length; i++) o[i] *= g;
  return o;
}

export function makeKit(seed = 20261124) {
  const nz = noiseGen(seed), nzL = noiseGen(seed + 7), nzR = noiseGen(seed + 13), r = rng(seed + 99);

  // ---------- drums ----------
  function kick({ vel = 1, click = 0.5, drive = 1.7, dur = 0.5 } = {}) {
    const o = new Float32Array(N(dur));
    let ph = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      ph += (TAU * (47 + 150 * decay(t, 0.028))) / SR;
      let v = Math.sin(ph) * decay(t, 0.17);
      v += click * (nz() * decay(t, 0.0025) * 0.6 + Math.sin(TAU * 1600 * t) * decay(t, 0.004) * 0.5);
      v *= Math.min(1, t / 0.0008) * vel;
      o[i] = Math.tanh(v * drive) / Math.tanh(drive);
    }
    return tidy(o, 0.95 * vel);
  }
  function tom(f = 150, { vel = 1 } = {}) {
    const o = new Float32Array(N(0.45));
    let ph = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      ph += (TAU * (f + f * 0.9 * decay(t, 0.05))) / SR;
      o[i] = Math.sin(ph) * decay(t, 0.2) * vel + nz() * decay(t, 0.003) * 0.25;
    }
    return tidy(o, 0.6 * vel);
  }
  function clap({ vel = 1 } = {}) {
    const o = new Float32Array(N(0.42));
    const hp = svf(900, 0.707), bp = svf(1500, 0.7);
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      let env = 0;
      for (let b = 0; b < 4; b++) if (t >= b * 0.011) env = Math.max(env, decay(t - b * 0.011, b === 3 ? 0.13 : 0.009));
      const s = svfRun(hp, nz()).hi;
      o[i] = (svfRun(bp, s).bp * env * 1.5 + Math.sin(TAU * 190 * t) * decay(t, 0.05) * 0.22) * vel;
    }
    return tidy(o, 0.6 * vel);
  }
  function hat({ open = false, vel = 1 } = {}) {
    const o = new Float32Array(N(open ? 0.5 : 0.09));
    const h1 = svf(6800, 0.7), h2 = svf(8600, 0.7), p = svf(10500, 1.4);
    const tau = open ? 0.17 : 0.017;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR, x = nz();
      const a = svfRun(h2, svfRun(h1, x).hi).hi;
      o[i] = (a * 0.7 + svfRun(p, a).bp * 0.5) * decay(t, tau) * Math.min(1, t / 0.0005) * vel;
    }
    return tidy(o, 0.26 * vel, 0.0005);
  }
  function shaker({ vel = 1 } = {}) {
    const o = new Float32Array(N(0.07));
    const bp = svf(5200, 1.2);
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      o[i] = svfRun(bp, nz()).bp * decay(t, 0.02) * Math.min(1, t / 0.004) * vel;
    }
    return tidy(o, 0.2 * vel, 0.0005);
  }
  function rim({ vel = 1 } = {}) {
    const o = new Float32Array(N(0.06));
    const bp = svf(2300, 3);
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      o[i] = (svfRun(bp, nz()).bp * decay(t, 0.006) * 0.8 + Math.sin(TAU * 1750 * t) * decay(t, 0.014) * 0.5) * vel;
    }
    return tidy(o, 0.4 * vel, 0.0003);
  }
  // stereo: two decorrelated noise sources
  function crash({ vel = 1, dur = 3 } = {}) {
    const n = N(dur), L = new Float32Array(n), R = new Float32Array(n);
    const hL = svf(3800, 0.6), hR = svf(3800, 0.6), pL = svf(7600, 0.9), pR = svf(7600, 0.9);
    let pk = 1e-9;
    for (let i = 0; i < n; i++) {
      const t = i / SR, e = decay(t, 0.8) * Math.min(1, t / 0.002) * vel;
      const a = svfRun(hL, nzL()).hi, c = svfRun(hR, nzR()).hi;
      L[i] = (a * 0.6 + svfRun(pL, a).bp * 0.5) * e;
      R[i] = (c * 0.6 + svfRun(pR, c).bp * 0.5) * e;
      pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
    }
    const g = 0.32 * vel / pk, f = Math.round(0.002 * SR);
    for (let i = 0; i < f; i++) {
      const k = i / f;
      L[i] *= k * g;
      R[i] *= k * g;
      L[n - 1 - i] *= k;
      R[n - 1 - i] *= k;
    }
    for (let i = f; i < n - f; i++) {
      L[i] *= g;
      R[i] *= g;
    }
    return [L, R];
  }

  // ---------- tonal ----------
  function bass(freq, { dur = 0.4, vel = 1, cutoff = 420 } = {}) {
    const o = new Float32Array(N(dur + 0.09));
    const lp = svf(200, 1.1);
    let p1 = 0, p2 = 0;
    const d1 = freq / SR, d2 = freq / 2 / SR;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      const env = t < dur ? Math.min(1, t / 0.004) : Math.max(0, 1 - (t - dur) / 0.07);
      svfSet(lp, cutoff * (0.35 + 1.9 * decay(t, 0.1)));
      const v = blep(p1, d1) * 0.6 + Math.sin(TAU * p2) * 0.55;
      p1 = (p1 + d1) % 1;
      p2 = (p2 + d2) % 1;
      o[i] = Math.tanh(svfRun(lp, v).lo * 1.4) * env * vel;
    }
    return o;
  }
  // string synthesis (Karplus–Strong): a noise burst circulating in a short, softly low-passed delay line
  function pluck(freq, { tau = 0.45, bright = 0.55, vel = 1, dur = 1 } = {}) {
    const o = new Float32Array(N(dur));
    const len = Math.max(2, Math.round(SR / freq)), buf = new Float32Array(len);
    let y = 0, mean = 0;
    const k = 0.12 + 0.78 * bright;
    for (let i = 0; i < len; i++) {
      y += (nz() - y) * k;
      buf[i] = y;
      mean += y;
    }
    mean /= len;
    const g = Math.exp(-len / (SR * tau));
    let idx = 0;
    for (let i = 0; i < o.length; i++) {
      const cur = buf[idx] - mean, nxt = buf[(idx + 1) % len] - mean;
      buf[idx] = (cur + nxt) * 0.5 * g;
      o[i] = cur;
      idx = (idx + 1) % len;
    }
    return tidy(o, 0.5 * vel, 0.002);
  }
  // 2-operator FM bell
  function bell(freq, { dur = 1.8, ratio = 2, index = 2.4, tau = 0.55, vel = 1 } = {}) {
    const o = new Float32Array(N(dur));
    const dc = freq / SR, dm = (freq * ratio) / SR, d3 = (freq * 5.4) / SR;
    let pc = 0, pm = 0, p3 = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      const env = decay(t, tau) * Math.min(1, t / 0.002);
      const mod = Math.sin(TAU * pm) * index * decay(t, 0.2);
      o[i] = (Math.sin(TAU * pc + mod) + Math.sin(TAU * p3) * 0.18 * decay(t, 0.05)) * env;
      pc = (pc + dc) % 1;
      pm = (pm + dm) % 1;
      p3 = (p3 + d3) % 1;
    }
    return tidy(o, 0.5 * vel, 0.001);
  }
  // detuned saw chord with a falling filter — for the rush words and the flash cards
  function stab(notes, { dur = 0.28, vel = 1, cutoff = 2600, release = 0.3 } = {}) {
    const n = N(dur + release), o = new Float32Array(n);
    const lp = svf(cutoff, 1.1);
    const oscs = notes.flatMap((m) => [-10, 0, 10].map((c) => ({ d: (midi(m) * 2 ** (c / 1200)) / SR, p: r() })));
    const g = 1.7 / oscs.length, tail = decay(dur, dur * 0.6);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.003) * (t < dur ? decay(t, dur * 0.6) : decay(t - dur, release / 4) * tail);
      svfSet(lp, 380 + cutoff * decay(t, 0.11));
      let v = 0;
      for (const s of oscs) {
        v += blep(s.p, s.d);
        s.p = (s.p + s.d) % 1;
      }
      o[i] = svfRun(lp, v * g).lo * Math.tanh(env * 1.5) * vel;
    }
    return tidy(o, 0.55 * vel);
  }
  // wide stereo pad: each note is two slightly detuned saws, one panned left and one right
  function pad(notes, { dur = 2, attack = 0.7, release = 1.3, cutoff = 900, vel = 1, lfo = 0.11, phase = 0 } = {}) {
    const n = N(dur + release), L = new Float32Array(n), R = new Float32Array(n);
    const lpL = svf(cutoff, 0.5), lpR = svf(cutoff, 0.5);
    const oscs = [];
    notes.forEach((m, vi) => {
      for (const c of [-8, 8]) oscs.push({ d: (midi(m) * 2 ** (c / 1200)) / SR, p: r(), left: c < 0, w: 0.6 + 0.4 * (vi % 2) });
    });
    const g = 0.9 / Math.sqrt(oscs.length);
    let pk = 1e-9;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = (t < dur ? 1 - decay(t, attack / 3) : decay(t - dur, release / 4)) * vel;
      const mod = 1 + 0.28 * Math.sin(TAU * lfo * t + phase);
      svfSet(lpL, cutoff * mod);
      svfSet(lpR, cutoff * (1 + 0.28 * Math.sin(TAU * lfo * t + phase + 1.3)));
      let l = 0, rr = 0;
      for (const s of oscs) {
        const v = blep(s.p, s.d) * s.w;
        s.p = (s.p + s.d) % 1;
        if (s.left) {
          l += v;
          rr += v * 0.45;
        } else {
          rr += v;
          l += v * 0.45;
        }
      }
      L[i] = svfRun(lpL, l * g).lo * env;
      R[i] = svfRun(lpR, rr * g).lo * env;
      pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
    }
    const k = 0.3 / pk;
    for (let i = 0; i < n; i++) {
      L[i] *= k;
      R[i] *= k;
    }
    return [L, R];
  }

  // ---------- sound design ----------
  function keyClick(pitch = 1, vel = 1) {
    const o = new Float32Array(N(0.06));
    const bp = svf(3200 * pitch, 1.4);
    let ph = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      ph += (TAU * (95 + 70 * decay(t, 0.006)) * pitch) / SR;
      o[i] = (svfRun(bp, nz()).bp * decay(t, 0.0028) * 0.9 + Math.sin(ph) * decay(t, 0.016) * 0.55) * Math.min(1, t / 0.0004);
    }
    return tidy(o, 0.3 * vel, 0.0003);
  }
  function tone(freq, { dur = 0.08, tau = 0.05, vel = 1, slide = 1 } = {}) {
    const o = new Float32Array(N(dur));
    let ph = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      ph += (TAU * freq * (slide + (1 - slide) * decay(t, 0.03))) / SR;
      o[i] = (Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * decay(t, tau) * Math.min(1, t / 0.0015);
    }
    return tidy(o, 0.27 * vel, 0.001);
  }
  function whoosh(dur, { soft = false } = {}) {
    const n = N(dur + 0.05), o = new Float32Array(n);
    const bp = svf(500, 1.1), lp = svf(12000, 0.7);
    for (let i = 0; i < n; i++) {
      const u = Math.min(1, i / SR / dur);
      svfSet(bp, 320 + 3600 * u * u);
      o[i] = svfRun(lp, svfRun(bp, nz()).bp).lo * Math.sin(Math.PI * u) ** 1.6;
    }
    return tidy(o, soft ? 0.2 : 0.4, 0.006);
  }
  function riser(dur, { power = 1 } = {}) {
    const n = N(dur), o = new Float32Array(n);
    const bp = svf(260, 0.9);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      svfSet(bp, 260 * 34 ** u);
      ph += (TAU * 110 * 4.6 ** u) / SR;
      const env = u ** 2.2 * Math.min(1, (1 - u) * 18);
      o[i] = (svfRun(bp, nz()).bp * 0.55 + Math.sin(ph) * 0.1 + Math.sin(2 * ph) * 0.04) * env * power;
    }
    return tidy(o, 0.5 * power, 0.002);
  }
  function impact({ power = 1 } = {}) {
    const o = new Float32Array(N(2.6));
    const lp = svf(520, 0.7), tail = svf(1300, 0.6), hp = svf(2400, 0.7);
    let ph = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      ph += (TAU * (34 + 50 * decay(t, 0.12))) / SR;
      const x = nz();
      const v = Math.sin(ph) * decay(t, 0.5) * 1.1 + svfRun(lp, x).lo * decay(t, 0.07) * 1.6 + svfRun(hp, x).hi * decay(t, 0.012) * 0.6 + svfRun(tail, x).bp * decay(t, 0.5) * 0.25;
      o[i] = Math.tanh(v * 1.4) * Math.min(1, t / 0.0008);
    }
    return tidy(o, 0.95 * power);
  }
  function suck(dur) {
    const n = N(dur), o = new Float32Array(n);
    const bp = svf(2800, 1.2);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      svfSet(bp, 2800 * 0.11 ** u);
      ph += (TAU * 880 * 0.125 ** u) / SR;
      o[i] = (svfRun(bp, nz()).bp * 0.6 + Math.sin(ph) * 0.22) * u ** 1.8 * Math.min(1, (1 - u) * 14);
    }
    return tidy(o, 0.45, 0.002);
  }
  function shine(dur, { soft = false } = {}) {
    const n = N(dur), o = new Float32Array(n);
    const hp = svf(8000, 0.7);
    for (let i = 0; i < n; i++) {
      const u = i / n, t = i / SR, e = Math.sin(Math.PI * u) ** 2;
      o[i] = (svfRun(hp, nz()).hi * 0.6 + Math.sin(TAU * 5274 * t) * 0.2 + Math.sin(TAU * 7902 * t) * 0.1) * e;
    }
    return tidy(o, soft ? 0.07 : 0.12, 0.01);
  }
  function dissolve(dur) {
    const n = N(dur), o = new Float32Array(n);
    const hp = svf(2600, 0.7), lpMod = onepole(38);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const grain = Math.max(0, lowpass1(lpMod, nz()) * 2.4);
      o[i] = svfRun(hp, nz()).hi * grain * (0.3 + 0.7 * u) * Math.sin(Math.PI * u) ** 0.5;
    }
    return tidy(o, 0.36, 0.004);
  }
  function errorBuzz() {
    const o = new Float32Array(N(0.36));
    const lp = svf(1100, 0.9);
    let p1 = 0, p2 = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR, drop = 1 - 0.15 * (t / 0.36);
      const d1 = (98 * drop) / SR, d2 = (103.2 * drop) / SR;
      const env = Math.min(1, t / 0.003) * (t < 0.24 ? 1 : Math.max(0, 1 - (t - 0.24) / 0.1));
      let v = (blep(p1, d1) + blep(p2, d2)) * 0.5;
      p1 = (p1 + d1) % 1;
      p2 = (p2 + d2) % 1;
      // digital garbage in the first 120 ms
      if (t < 0.12 && r() < 0.02) v += nz() * 0.9;
      o[i] = svfRun(lp, v).lo * env;
    }
    return tidy(o, 0.42);
  }
  function scan(dur) {
    const n = N(dur), o = new Float32Array(n);
    const bp = svf(600, 1.6);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      svfSet(bp, 600 * 4.4 ** u);
      o[i] = svfRun(bp, nz()).bp * Math.sin(Math.PI * u) ** 0.5;
    }
    return tidy(o, 0.22, 0.01);
  }
  function lock() {
    const o = new Float32Array(N(0.3));
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      const metal = (Math.sin(TAU * 1897 * t) + 0.7 * Math.sin(TAU * 2731 * t) + 0.5 * Math.sin(TAU * 3911 * t)) * decay(t, 0.09) * 0.25;
      const a = Math.sin(TAU * 2600 * t) * decay(Math.max(0, t), 0.01) * 0.5;
      const b = t > 0.06 ? Math.sin(TAU * 3300 * t) * decay(t - 0.06, 0.012) * 0.4 : 0;
      o[i] = metal + a + b;
    }
    return tidy(o, 0.45, 0.0005);
  }
  function stamp() {
    const o = new Float32Array(N(0.4));
    const lp = svf(1300, 0.7);
    let ph = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      ph += (TAU * (58 + 72 * decay(t, 0.03))) / SR;
      o[i] = svfRun(lp, nz()).lo * decay(t, 0.045) * 1.6 + Math.sin(ph) * decay(t, 0.13) * 0.9;
    }
    return tidy(o, 0.7);
  }
  function scrub(dur) {
    const n = N(dur), o = new Float32Array(n);
    const bp = svf(1800, 1.3), lpMod = onepole(60);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const jitter = 0.35 + Math.max(0, lowpass1(lpMod, nz()) * 2.2);
      o[i] = svfRun(bp, nz()).bp * jitter * Math.sin(Math.PI * u) ** 0.6;
    }
    return tidy(o, 0.16, 0.004);
  }
  function drag(dur) {
    const n = N(dur), o = new Float32Array(n);
    const lp = svf(500, 0.7);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      o[i] = svfRun(lp, nz()).lo * Math.sin(Math.PI * u) ** 1.5;
    }
    return tidy(o, 0.09, 0.01);
  }
  function gather(dur) {
    const n = N(dur), o = new Float32Array(n);
    let ph = 0;
    const bp = svf(400, 0.9);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      ph += (TAU * 42 * 2.2 ** u) / SR;
      svfSet(bp, 300 * 9 ** u);
      o[i] = (Math.sin(ph) * 0.7 + svfRun(bp, nz()).bp * 0.3) * u ** 2;
    }
    return tidy(o, 0.55, 0.003);
  }
  function waveSwell(dur = 0.5) {
    const n = N(dur), o = new Float32Array(n);
    const bp = svf(300, 1.2);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      svfSet(bp, 300 * 3 ** u);
      o[i] = svfRun(bp, nz()).bp * Math.sin(Math.PI * u) ** 1.4;
    }
    return tidy(o, 0.16, 0.008);
  }
  // reversed cymbal: swells into the cut
  function swell(dur, { low = false } = {}) {
    const n = N(dur), o = new Float32Array(n);
    const h = svf(low ? 1600 : 4200, 0.6);
    for (let i = 0; i < n; i++) o[i] = svfRun(h, nzL()).hi * (i / n) ** 2.5;
    return tidy(o, low ? 0.16 : 0.26, 0.004);
  }
  function downlift(dur) {
    const n = N(dur), o = new Float32Array(n);
    const bp = svf(6000, 0.9);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      svfSet(bp, 6000 * 0.05 ** u);
      o[i] = svfRun(bp, nz()).bp * Math.sin(Math.PI * u) ** 0.8;
    }
    return tidy(o, 0.22, 0.006);
  }

  return { kick, tom, clap, hat, shaker, rim, crash, bass, pluck, bell, stab, pad, keyClick, tone, whoosh, riser, impact, suck, shine, dissolve, errorBuzz, scan, lock, stamp, scrub, drag, gather, waveSwell, swell, downlift, r };
}
