// Sound design: one sound per cue type. This switch is the whole vocabulary — a scene names a type from its
// cues(add) (see reference/scene-api.md), and a type missing here fails the synth instead of staying silent.
import { midi, place, placeStereo } from './dsp.js';
import { FPS } from '../../film/src/config.js';
import { CH } from './arrange.js';

const STABS = [CH.Dm, CH.Bb, CH.Gm, CH.A, CH.F, CH.Bb];

// Place every cue on the sfx bus; returns how many of each type sounded.
export function renderSfx(b, cues, K, seconds) {
  const used = new Map();
  const unknown = new Set();
  let c;
  // place a mono source relative to the cue's own time: (source, delay, gain, pan, reverb send, delay send)
  const on = (src, dt = 0, gain = 1, pan = 0, rev = 0.2, dly = 0) => place(b, src, c.t + dt, gain, pan, rev, dly);
  for (const cue of cues) {
    c = { ...cue, t: cue.frame / FPS };
    if (c.t < 0 || c.t >= seconds) continue;
    used.set(c.type, (used.get(c.type) || 0) + 1);
    switch (c.type) {
      case 'key':
        on(K.keyClick(0.8 + K.r() * 0.4, c.soft ? 0.55 : 1), 0, 0.7, (K.r() - 0.5) * 0.3, 0.08);
        break;
      case 'enter':
        on(K.keyClick(0.6, 1), 0, 1.1, 0, 0.1);
        on(K.tone(midi(45), { dur: 0.09, tau: 0.04, slide: 0.7 }), 0, 0.5, 0, 0.15);
        break;
      case 'tick':
        if (c.hard) on(K.keyClick(1.6, 1), 0, 1, 0, 0.12);
        else on(K.tone(c.note ? midi(c.note) * 4 : 1500, { dur: 0.07, tau: 0.02, slide: 0.85 }), 0, c.soft ? 0.3 : 0.5, 0, 0.2);
        break;
      case 'blip':
        on(K.tone(midi(c.note ?? 84), { dur: 0.1, tau: 0.05 }), 0, c.soft ? 0.4 : 0.7, 0.1, 0.3);
        break;
      case 'pop':
        on(K.tone(midi(c.note ?? 79), { dur: 0.11, tau: 0.045, slide: 0.55 }), 0, (c.vel ?? 1) * 0.8, -0.1, 0.25);
        break;
      case 'note': {
        const inst = c.inst ?? 'bell';
        const vel = c.vel ?? 0.8;
        const src = inst === 'pluck' ? K.pluck(midi(c.note), { tau: 0.35, vel }) : K.bell(midi(c.note), { vel });
        on(src, 0, 1, (K.r() - 0.5) * 0.4, inst === 'bell' ? 0.55 : 0.3, inst === 'pluck' ? 0.4 : 0);
        break;
      }
      case 'success':
        if (c.small) {
          on(K.bell(midi(86), { vel: 0.5, tau: 0.25 }), 0, 1, 0, 0.4);
          on(K.bell(midi(90), { vel: 0.5, tau: 0.35 }), 0.07, 1, 0, 0.4);
        } else {
          [81, 86, 90].forEach((nt, k) => on(K.bell(midi(nt), { vel: 0.6, tau: 0.5 }), k * 0.08, 1, (k - 1) * 0.3, 0.55));
          on(K.shine(0.5), 0, 1, 0, 0.6);
        }
        break;
      case 'impact':
        on(K.impact({ power: c.power ?? 1 }), 0, 1, 0, 0.35);
        break;
      case 'crash': {
        const [L, R] = K.crash({ vel: 0.8 });
        placeStereo(b, L, R, c.t, 1, 0.3);
        break;
      }
      case 'riser':
        on(K.riser(c.dur / FPS, { power: c.power ?? 1 }), 0, 1, 0, 0.3);
        break;
      case 'whoosh':
        on(K.whoosh(c.dur / FPS, { soft: c.soft }), 0, 1, (c.dir?.[0] ?? 1) * 0.35, 0.25);
        break;
      case 'swell':
        on(K.swell(c.dur / FPS), 0, 1, 0, 0.4);
        break;
      case 'suck':
        on(K.suck(c.dur / FPS), 0, 1, 0, 0.3);
        break;
      case 'gather':
        on(K.gather(c.dur / FPS), 0, 1, 0, 0.4);
        break;
      case 'shine':
        on(K.shine(c.dur / FPS, { soft: c.soft }), 0, 1, 0.2, 0.6);
        break;
      case 'downlift':
        on(K.downlift(c.dur / FPS), 0, 1, 0, 0.3);
        break;
      case 'dissolve':
        on(K.dissolve(c.dur / FPS), 0, 1, 0, 0.4);
        break;
      case 'stab':
        on(K.stab(STABS[(c.i ?? 0) % STABS.length].stab, { vel: c.soft ? 0.6 : 1 }), 0, 1, 0, 0.4);
        break;
      case 'wave':
        on(K.waveSwell(0.5), 0, 1, 0, 0.3);
        break;
      case 'error':
        on(K.errorBuzz(), 0, 1, 0, 0.2);
        break;
      case 'scan':
        on(K.scan(c.dur / FPS), 0, 1, 0, 0.4);
        for (let k = 0; k * 0.22 < c.dur / FPS; k++) on(K.tone(2200, { dur: 0.05, tau: 0.012 }), k * 0.22, 0.18, 0.3 * Math.sin(k), 0.5);
        break;
      case 'lock':
        on(K.lock(), 0, 1, 0, 0.35);
        break;
      case 'typing':
        for (let u = 0; u < c.dur / FPS; u += 0.03 + K.r() * 0.03) on(K.keyClick(0.9 + K.r() * 0.3, 0.5), u, 0.8, (K.r() - 0.5) * 0.4, 0.08);
        break;
      case 'stamp':
        on(K.stamp(), 0, c.soft ? 0.7 : 1, 0, 0.5);
        break;
      case 'snap':
        on(K.keyClick(1.1, 0.8), 0, 1, 0, 0.2);
        on(K.tone(midi(c.note ?? 72), { dur: 0.12, tau: 0.05, slide: 0.6 }), 0, 0.5, 0.1, 0.3);
        break;
      case 'click':
        on(K.keyClick(1.25, 0.7), 0, 1, 0.1, 0.1);
        on(K.keyClick(1.5, 0.45), 0.05, 1, 0.1, 0.1);
        break;
      case 'counter':
        for (let u = 0; u < c.dur / FPS; u += 0.026) on(K.tone(2300 - 500 * (u / (c.dur / FPS)), { dur: 0.025, tau: 0.006 }), u, 0.16, 0, 0.1);
        break;
      case 'scrub':
        on(K.scrub(c.dur / FPS), 0, 1, 0, 0.2);
        for (let k = 0; k < 10; k++) on(K.tone(midi(70 + Math.floor(K.r() * 20)), { dur: 0.05, tau: 0.015 }), K.r() * (c.dur / FPS), 0.2, K.r() - 0.5, 0.2);
        break;
      case 'drag':
        on(K.drag(c.dur / FPS), 0, 1, 0.3, 0.2);
        break;
      case 'chime':
        [86, 89, 93, 98].forEach((nt, k) => on(K.bell(midi(nt), { vel: 0.6 }), k * 0.07, 1, (k - 1.5) * 0.3, 0.6));
        break;
      case 'cut':
        break; // the cut itself is silent; transitions add their own whoosh / impact / swell cues
      default:
        unknown.add(c.type);
    }
  }
  if (unknown.size) throw new Error(`no sound for cue type: ${[...unknown].join(', ')} — fix the type name in the scene's cues()`);
  return used;
}
