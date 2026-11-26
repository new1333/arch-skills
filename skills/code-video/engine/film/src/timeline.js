// The edit: which scenes play in what order, and how each one hands over to the next.
// Pure data + imports, so the soundtrack synthesiser can read the same timeline in Node — which is why a
// scene module must not touch the DOM or load data when it is imported: do it lazily inside draw().
import open from './scenes/open.js';
import title from './scenes/title.js';
import outro from './scenes/outro.js';
import { C } from './core/color.js';

import { EDL } from './edl.js';

// scene modules, in EDL order
const SCENES = [open, title, outro];
if (SCENES.length !== EDL.length) throw new Error(`EDL has ${EDL.length} entries but ${SCENES.length} scenes are wired up`);
export const ORDER = EDL.map((e, i) => [SCENES[i], e.dur]);

// Transitions, keyed by the index of the outgoing clip. Each lasts `dur` frames centred on the cut, so the
// outgoing scene keeps running for dur/2 frames past its end and the incoming one starts dur/2 frames early.
// Types: flash dip push wipe iris rect zoom glitch slice lines, or fn with your own run(ctx, a, b, q, fx, o).
//   dir [dx, dy] · ease 'io' | 'out' | … · from [x, y] (iris, rect) · rows / bands · rim · gain · color
export const CUTS = {
  0: { type: 'flash', dur: 6 }, // a flash brings its own impact sound
  1: { type: 'iris', dur: 20, rim: C.red },
};

export function buildTimeline() {
  let t = 0;
  const clips = ORDER.map(([scene, dur], i) => {
    const c = { id: scene.id, name: scene.name, en: scene.en, scene, index: i, start: t, end: t + dur, dur };
    t += dur;
    return c;
  });
  const trans = Object.keys(CUTS)
    .map(Number)
    .sort((a, b) => a - b)
    .map((i) => ({ ...CUTS[i], i, at: clips[i].end, dur: CUTS[i].dur || 0 }))
    .filter((tr) => tr.dur > 0);
  return { clips, trans, total: t };
}

// Sound cues for the whole film, in global frames. Scenes export their own `cues(add)` with local frames
// (local frame 0 = the cut into the scene), and every transition adds its own.
export function buildCues() {
  const cues = [];
  const tl = buildTimeline();
  for (const c of tl.clips) {
    if (c.scene.cues) c.scene.cues((frame, type, params = {}) => cues.push({ frame: c.start + frame, type, ...params }));
  }
  for (const tr of tl.trans) {
    const half = tr.dur / 2;
    cues.push({ frame: tr.at, type: 'cut', transition: tr.type, dur: tr.dur });
    if (tr.type === 'push' || tr.type === 'whip') cues.push({ frame: tr.at - half, type: 'whoosh', dur: tr.dur, dir: tr.dir });
    if (tr.type === 'flash' && !tr.silent) cues.push({ frame: tr.at, type: 'impact', power: (tr.gain ?? 2.4) > 2 ? 1 : 0.5 });
    if (tr.type === 'iris') cues.push({ frame: tr.at - half, type: 'swell', dur: tr.dur });
    if (tr.type === 'zoom') cues.push({ frame: tr.at - half, type: 'whoosh', dur: tr.dur, dir: [0, 0] });
    if (tr.type === 'lines' || tr.type === 'wipe') cues.push({ frame: tr.at - half, type: 'whoosh', dur: tr.dur, dir: [1, 0] });
  }
  return cues.sort((a, b) => a.frame - b.frame);
}
