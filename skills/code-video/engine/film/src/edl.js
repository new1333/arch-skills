// The edit decision list: the film's identity and every scene with its length in frames.
// The browser, the renderer and the soundtrack all read this file, so a change here re-times picture and sound together.
import { FPS } from './config.js';

export const FILM = {
  title: 'Demo film', // written into the MP4 metadata
  slug: 'demo', // the deliverable is out/<slug>.mp4
  bpm: 120, // music tempo. Frames per beat = FPS × 60 ÷ bpm (60 fps at 120 bpm: 30 frames a beat, 120 a bar)
  // External tracks mixed under the cue-synthesised score: a voice-over, a licensed song.
  // Each is a file path or { file, gainDb: 0, start: 0 seconds into the film }.
  stems: [],
};

export const BEAT = (FPS * 60) / FILM.bpm; // frames per beat
// A length in beats → whole frames. Keep scene lengths on beats so every cut lands on the music.
export const beats = (n) => Math.round(n * BEAT);

// mix: what the soundtrack plays under the scene — a level named in tools/synth/arrange.js (`LEVELS`),
// optionally with flag overrides: ['full', { arp: 0.5 }].
export const EDL = [
  { id: 'open', name: '开场', en: 'OPEN', dur: beats(8), mix: 'intro' },
  { id: 'title', name: '标题', en: 'TITLE', dur: beats(8), mix: 'hit' },
  { id: 'outro', name: '片尾', en: 'END CARD', dur: beats(8), mix: 'outro' },
];

export const TOTAL_FRAMES = EDL.reduce((s, e) => s + e.dur, 0);
