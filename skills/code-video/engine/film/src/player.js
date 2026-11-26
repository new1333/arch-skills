// Real-time preview player: the film is a pure function of the frame number, so scrubbing is just
// calling renderFrame() with whatever frame the timeline is pointing at.
import { loadFonts } from './core/fonts.js';
import { loadAssets } from './core/assets.js';
import * as film from './film.js';
import { FPS } from './config.js';
import { BEAT } from './edl.js';
import { C } from './core/color.js';

// the chrome follows the film's palette instead of hard-coding it
for (const [k, v] of Object.entries({ ink: C.ink, bone: C.bone, mist: C.mist, red: C.red })) document.documentElement.style.setProperty('--' + k, v);

await loadFonts();
await loadAssets();
film.init();
const tl = film.timeline();
const canvas = film.output();
document.getElementById('stage').appendChild(canvas);

const $ = (id) => document.getElementById(id);
const audio = new Audio(new URL('../../audio/soundtrack.wav', import.meta.url).href);
audio.preload = 'auto';
let hasAudio = true;
// if the timeline was scrubbed before the soundtrack loaded, bring the audio in line once it is ready
audio.addEventListener('loadedmetadata', () => {
  if (!playing) audio.currentTime = frame / FPS;
});
audio.addEventListener('error', () => (hasAudio = false));

let playing = false, frame = -1, wall0 = 0, wallStart = 0;

const paint = (f) => {
  frame = f;
  film.renderFrame(f);
  const info = film.info(f);
  $('ph').style.left = `${(f / tl.total) * 100}%`;
  const s = f / FPS;
  $('tc').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor((s % 1) * 100)).padStart(2, '0')}`;
  $('scene').textContent = `${info.id}  ·  ${info.name}`;
  [...$('segs').children].forEach((el, i) => el.classList.toggle('on', i === info.index));
};
const seek = (f) => {
  f = Math.max(0, Math.min(tl.total - 1, f));
  if (hasAudio && audio.readyState >= 1) audio.currentTime = f / FPS;
  wallStart = f / FPS;
  wall0 = performance.now();
  paint(f);
};

const play = () => {
  if (playing) return;
  playing = true;
  $('play').textContent = '❚❚';
  if (frame >= tl.total - 1) seek(0);
  if (hasAudio && audio.readyState >= 1) audio.currentTime = frame / FPS;
  if (hasAudio) audio.play().catch(() => (hasAudio = false));
  wallStart = frame / FPS;
  wall0 = performance.now();
};
const pause = () => {
  playing = false;
  $('play').textContent = '▶';
  audio.pause();
};

// segments on the timeline
tl.clips.forEach((c) => {
  const el = document.createElement('i');
  el.style.width = `${(c.dur / tl.total) * 100}%`;
  el.title = `${c.id} · ${c.name} (${c.start / FPS}s – ${c.end / FPS}s)`;
  $('segs').appendChild(el);
});

// playback loop: the soundtrack is the master clock; frames in between are simply skipped
let last = performance.now(), fpsAcc = 0, fpsN = 0;
function tick(now) {
  const t = playing ? (hasAudio && audio.readyState >= 2 ? audio.currentTime : wallStart + (now - wall0) / 1000) : frame / FPS;
  const f = Math.min(tl.total - 1, Math.floor(t * FPS));
  if (f !== frame) paint(f);
  if (playing && f >= tl.total - 1) pause();
  fpsAcc += now - last;
  last = now;
  if (++fpsN >= 20) {
    $('fps').textContent = `${Math.round(1000 / (fpsAcc / fpsN))} fps`;
    fpsAcc = 0;
    fpsN = 0;
  }
  requestAnimationFrame(tick);
}
seek(0);
requestAnimationFrame(tick);

$('play').addEventListener('click', () => (playing ? pause() : play()));
$('fs').addEventListener('click', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
const toFrame = (e) => seek(Math.round(((e.clientX - $('tl').getBoundingClientRect().left) / $('tl').clientWidth) * tl.total));
let scrubbing = false;
$('tl').addEventListener('pointerdown', (e) => {
  scrubbing = true;
  $('tl').setPointerCapture(e.pointerId);
  toFrame(e);
});
$('tl').addEventListener('pointermove', (e) => scrubbing && toFrame(e));
$('tl').addEventListener('pointerup', () => (scrubbing = false));
addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    playing ? pause() : play();
  } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    e.preventDefault();
    pause();
    seek(frame + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? Math.round(BEAT) : 1));
  } else if (e.code === 'Home') seek(0);
  else if (e.code === 'KeyF') $('fs').click();
});
window.__player = { seek, play, pause, get frame() { return frame; } };
window.__ready = true;
