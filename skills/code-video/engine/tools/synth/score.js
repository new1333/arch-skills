// The arrangement and the mix. What plays is decided per scene by the level named in edl.js (`mix`, see
// arrange.js); every cue the scenes emit is given its sound in sfx.js. External stems (a voice-over, a
// licensed song) are summed with the score before the master chain, so the limiter sees the whole mix.
import { SR, midi, bus, place, placeStereo, reverb, pingpong, limit, onepole, lowpass1 } from './dsp.js';
import { makeKit } from './instruments.js';
import { BEAT, BAR, STEP, levelAt, chordAt } from './arrange.js';
import { renderSfx } from './sfx.js';

const ARP = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 2, 3, 1, 2, 0];
const HAT_VEL = [1, 0.36, 0.6, 0.36, 0.85, 0.36, 0.62, 0.46, 1, 0.36, 0.6, 0.36, 0.85, 0.36, 0.62, 0.55];
const SPARSE_ARP = new Set(['light', 'outro']); // one arp note per eighth instead of per sixteenth
const BASS_STEPS = [0, 7, 10, 14], BASS_DUR = [1.4, 0.3, 1.2, 0.3];

// rms of the samples that are actually sounding
function activeRms(x, floorDb = -58) {
  const w = Math.round(SR * 0.05), th = 10 ** (floorDb / 10), n = x.length;
  let sum = 0, cnt = 0;
  for (let i = 0; i + w <= n; i += w) {
    let e = 0;
    for (let j = 0; j < w; j++) e += x[i + j] * x[i + j];
    e /= w;
    if (e > th) {
      sum += e;
      cnt++;
    }
  }
  return cnt ? Math.sqrt(sum / cnt) : 1e-9;
}

// stems: [{ L, R, gain, at }] — decoded stereo tracks, `at` = start sample
export function renderScore(cues, seconds, stems = []) {
  const n = Math.round(seconds * SR);
  const kit = makeKit();
  const drums = bus(n), music = bus(n), sfx = bus(n);
  const kicks = [];

  // ---- pads: one chord per bar, a long final chord ----
  for (let t = 0; t + 0.01 < seconds; t += BAR) {
    const s = levelAt(t + 0.01), fl = s.flags;
    if (!fl.pad) continue;
    const remain = seconds - t, last = remain <= BAR + 0.01;
    const notes = last ? [57, 62, 64, 65, 69, 74] : chordAt(t).pad;
    const [L, R] = kit.pad(notes, {
      dur: last ? Math.max(0.4, remain - 1.2) : BAR,
      attack: s.name === 'intro' || last ? 1.2 : 0.5,
      release: 1.25, cutoff: fl.bright, vel: fl.pad, phase: t,
    });
    placeStereo(music, L, R, t, 0.5, 0.5);
  }

  // ---- step-sequenced parts ----
  for (let q = 0; q * STEP < seconds; q++) {
    const t = q * STEP, step = q % 16, bar = Math.floor(q / 16), s = levelAt(t), fl = s.flags;
    if (fl.drums) {
      const d = fl.drums;
      const kickSteps = fl.roll ? [0, 10] : fl.recap ? [0, 8] : [0, 7, 10];
      if (kickSteps.includes(step)) {
        place(drums, kit.kick({ vel: step === 0 ? 1 : 0.82 }), t, d);
        kicks.push(t);
      }
      if (!fl.roll && step === 8) place(drums, kit.clap({ vel: 0.9 }), t, d, 0.05, 0.3);
      if (!fl.roll && !fl.recap && bar % 4 === 3 && step >= 12) {
        place(drums, kit.tom([186, 156, 131, 110][step - 12], { vel: 0.55 + 0.12 * (step - 12) }), t, d, (step - 13.5) * 0.25, 0.3);
        if (step === 15) place(drums, kit.clap({ vel: 0.35 }), t, d, -0.1, 0.45);
      }
    }
    if (fl.hat) {
      const open = step === 14 && bar % 2 === 1 && !fl.roll;
      place(drums, kit.hat({ open, vel: (open ? 0.7 : HAT_VEL[step]) * fl.hat }), t, 1, 0.22, 0.06);
    }
    if (fl.shaker) place(drums, kit.shaker({ vel: step % 4 === 0 ? 1 : 0.5 }), t, 1, -0.3, 0.1);
    if (fl.rim && (step === 4 || step === 12)) place(drums, kit.rim({ vel: fl.rim }), t, 1, -0.35, 0.3);
    if (fl.roll) {
      // the roll proper starts halfway through the build and rises to the cut
      const from = s.start + (s.end - s.start) / 2;
      if (t >= from) {
        for (let k = 0; k < 2; k++) {
          const u = t - from + (k * STEP) / 2;
          place(drums, kit.clap({ vel: 0.3 + 0.6 * Math.min(1, u / Math.max(STEP, s.end - from)) }), t + (k * STEP) / 2, 1, 0.05, 0.3);
        }
      }
    }
    if (fl.bass && fl.calmBass) {
      if (step === 0) place(music, kit.bass(midi(chordAt(t).root), { dur: BAR - 0.1, vel: 0.75, cutoff: 300 }), t, 0.55 * fl.bass);
    } else if (fl.bass) {
      const k = BASS_STEPS.indexOf(step);
      if (k >= 0) {
        const up = step === 14;
        place(music, kit.bass(midi(chordAt(t).root + (up ? 12 : 0)), { dur: BASS_DUR[k] * BEAT, vel: up ? 0.7 : 1, cutoff: fl.roll ? 600 : 420 }), t, 0.5 * fl.bass);
      }
    }
    if (fl.arp) {
      if (step % (SPARSE_ARP.has(s.name) ? 2 : 1) === 0 && t < seconds - 1.5) {
        const ch = chordAt(t);
        const lift = s.name === 'light' || bar % 2 === 1 ? 12 : 0;
        const note = ch.arp[ARP[step]] + lift;
        const fade = s.name === 'outro' ? Math.max(0, 1 - (t - s.start) / Math.max(1, s.end - s.start)) : 1;
        const vel = (step % 4 === 0 ? 0.95 : 0.6) * fl.arp * fade;
        if (vel > 0) {
          const src = kit.pluck(midi(note), { tau: SPARSE_ARP.has(s.name) ? 0.5 : 0.3, bright: 0.6, vel, dur: 0.8 });
          place(music, src, t, 1, step % 4 < 2 ? -0.35 : 0.35, 0.15, 0.4);
        }
      }
    }
  }

  // ---- sound design: one sound per on-screen event ----
  const used = renderSfx(sfx, cues, kit, seconds);

  // ---- bus balancing: scale each bus to a target level, keeping its internal dynamics ----
  const scale = (b, g) => {
    for (let i = 0; i < n; i++) {
      b.L[i] *= g;
      b.R[i] *= g;
      b.rev[i] *= g;
      b.dly[i] *= g;
    }
  };
  const dB = (d) => 10 ** (d / 20);
  const drumsGain = dB(-16) / Math.max(activeRms(drums.L), activeRms(drums.R));
  const musicGain = dB(-20.5) / Math.max(activeRms(music.L), activeRms(music.R));
  // the sfx bus is peak-normalised: its loudest cue sets the level of every other one, so re-read the mix
  // after removing or adding an impact
  let sfxPk = 1e-9;
  for (let i = 0; i < n; i++) sfxPk = Math.max(sfxPk, Math.abs(sfx.L[i]), Math.abs(sfx.R[i]));
  const sfxGain = dB(-9) / sfxPk;
  scale(drums, drumsGain);
  scale(music, musicGain);
  scale(sfx, sfxGain);

  const stemsL = new Float32Array(n), stemsR = new Float32Array(n);
  for (const st of stems) {
    for (let i = Math.max(0, st.at), j = i - st.at; i < n && j < st.L.length; i++, j++) {
      stemsL[i] += st.L[j] * st.gain;
      stemsR[i] += st.R[j] * st.gain;
    }
  }

  // ---- sidechain: every kick ducks the music ----
  const duck = new Float32Array(n).fill(1);
  const duckLen = Math.round(0.5 * SR);
  for (const tk of kicks) {
    const i0 = Math.round(tk * SR);
    for (let i = 0; i < duckLen && i0 + i < n; i++) {
      const g = 1 - 0.55 * Math.exp(-(i / SR) / 0.13);
      if (g < duck[i0 + i]) duck[i0 + i] = g;
    }
  }

  // ---- reverb + ping-pong delay, each calibrated against the dry mix ----
  const revIn = new Float32Array(n), dlyIn = new Float32Array(n), dry = new Float32Array(n);
  let drySq = 0;
  for (let i = 0; i < n; i++) {
    revIn[i] = drums.rev[i] + music.rev[i] * 1.2 + sfx.rev[i];
    dlyIn[i] = music.dly[i] + sfx.dly[i] * 0.3;
    dry[i] = drums.L[i] + music.L[i] * duck[i] + sfx.L[i];
    drySq += dry[i] * dry[i];
  }
  const dryRms = Math.sqrt(drySq / n);
  const [rvL, rvR] = reverb(revIn, { feedback: 0.84, damp: 0.3, wet: 1 });
  const [dlL, dlR] = pingpong(dlyIn, { time: BEAT * 0.75, feedback: 0.36, tone: 4200, wet: 1 });
  const rmsOf = (x) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += x[i] * x[i];
    return Math.sqrt(s / n) || 1e-9;
  };
  const gRev = (dryRms * 0.3) / rmsOf(rvL), gDly = (dryRms * 0.07) / rmsOf(dlL);

  // ---- master: sum → DC block → soft clip → limiter → normalise ----
  const L = new Float32Array(n), R = new Float32Array(n);
  const hpL = onepole(22), hpR = onepole(22);
  for (let i = 0; i < n; i++) {
    const l = drums.L[i] + music.L[i] * duck[i] + sfx.L[i] + rvL[i] * gRev + dlL[i] * gDly + stemsL[i];
    const r = drums.R[i] + music.R[i] * duck[i] + sfx.R[i] + rvR[i] * gRev + dlR[i] * gDly + stemsR[i];
    L[i] = l - lowpass1(hpL, l);
    R[i] = r - lowpass1(hpR, r);
  }
  let pre = 1e-9;
  for (let i = 0; i < n; i++) pre = Math.max(pre, Math.abs(L[i]), Math.abs(R[i]));
  const drive = 1.15 / Math.tanh(1.15) / Math.max(1, pre / 0.95);
  for (let i = 0; i < n; i++) {
    L[i] = Math.tanh(L[i] * drive);
    R[i] = Math.tanh(R[i] * drive);
  }
  const grDb = limit(L, R, { ceiling: 0.891, look: 0.005, release: 0.09 });
  let pk = 1e-9;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const norm = 0.891 / pk, fi = Math.round(0.03 * SR), fo = Math.round(0.7 * SR);
  for (let i = 0; i < n; i++) {
    let g = norm;
    if (i < fi) g *= i / fi;
    if (i > n - fo) g *= (n - i) / fo;
    L[i] *= g;
    R[i] *= g;
  }
  return { L, R, kicks, report: { drumsGain, musicGain, sfxGain, gRev, gDly, grDb, cues: Object.fromEntries(used) } };
}
