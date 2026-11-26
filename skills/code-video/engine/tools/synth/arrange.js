// The soundtrack's map of the film: what plays under each scene, and which chord is sounding.
// It is all derived from edl.js, so re-timing or re-ordering the edit re-arranges the music with it.
import { FPS } from '../../film/src/config.js';
import { EDL, FILM } from '../../film/src/edl.js';

export const BEAT = 60 / FILM.bpm; // seconds per beat (120 bpm → 0.5 s)
export const BAR = 4 * BEAT;
export const STEP = BEAT / 4; // one sixteenth

// What plays under a scene, as flags for the sequencer in score.js. edl.js names one level per scene (`mix`).
export const LEVELS = {
  intro: { pad: 0.95, bright: 650 }, // cold open: pad alone
  hit: { drums: 1, bass: 1, pad: 0.8, bright: 850, hat: 1 }, // the drop
  full: { drums: 1, bass: 1, arp: 0.8, pad: 0.75, bright: 1000, hat: 1 }, // the main theme
  light: { bass: 1.0, arp: 1.3, pad: 1.2, bright: 1500, shaker: 1, rim: 1, calmBass: 1 }, // no kick: a breather
  build: { drums: 0.8, bass: 0.8, arp: 0.9, pad: 0.8, bright: 1100, hat: 1, roll: 1 }, // clap roll into the next scene
  stomp: { drums: 1, bass: 0.9, pad: 0.8, bright: 900, hat: 1, recap: 1 }, // kick and hat only, under fast cuts
  calm: { bass: 0.95, pad: 1.3, bright: 1100, rim: 0.6, calmBass: 1 }, // the slow section
  outro: { bass: 0.95, arp: 0.75, pad: 1.35, bright: 1250, calmBass: 1, outro: 1 },
};

// The scenes as time ranges in seconds, each carrying its merged flags.
let t = 0;
export const SECTIONS = EDL.map((entry) => {
  const [name = 'full', over = {}] = Array.isArray(entry.mix) ? entry.mix : [entry.mix, {}];
  if (!LEVELS[name]) throw new Error(`edl.js: scene "${entry.id}" has mix "${name}". Levels: ${Object.keys(LEVELS).join(', ')}`);
  const s = { id: entry.id, name, start: t, end: t + entry.dur / FPS, flags: { ...LEVELS[name], ...over } };
  t = s.end;
  return s;
});
if (!SECTIONS.length) throw new Error('edl.js: EDL is empty');

// The section on screen at time t (seconds), clamped to the film.
export function levelAt(time) {
  let s = SECTIONS[0];
  for (const x of SECTIONS) if (time >= x.start - 1e-9) s = x;
  return s;
}

// Harmony: D minor throughout. The driving levels run the LOOP progression, the soft ones CALM, one chord a bar.
export const CH = {
  Dm: { root: 38, pad: [57, 60, 64, 65, 69], arp: [62, 65, 69, 72, 76], stab: [62, 65, 69] },
  Bb: { root: 34, pad: [58, 62, 65, 69], arp: [58, 62, 65, 69, 74], stab: [58, 62, 65] },
  Gm: { root: 31, pad: [55, 58, 62, 65, 69], arp: [58, 62, 65, 67, 70], stab: [58, 62, 67] },
  A: { root: 33, pad: [55, 57, 62, 64], arp: [57, 62, 64, 67, 69], stab: [57, 61, 64] },
  F: { root: 41, pad: [57, 60, 65, 69], arp: [60, 65, 69, 72, 77], stab: [60, 65, 69] },
};
export const LOOP = ['Dm', 'Bb', 'Gm', 'A'];
export const CALM = ['Dm', 'F', 'Bb', 'A'];
const SOFT = new Set(['intro', 'light', 'calm']);

export function chordAt(time) {
  const name = levelAt(time).name;
  if (name === 'outro') return CH.Dm; // land on the tonic and stay
  return CH[(SOFT.has(name) ? CALM : LOOP)[Math.floor(time / BAR) % 4]];
}
