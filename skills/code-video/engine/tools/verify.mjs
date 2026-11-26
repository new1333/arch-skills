// Verify a rendered MP4 against the film's own timeline and cue sheet: stream specs, frame count, duration,
// loudness, and whether picture and sound land on the frames they were authored on.
//   node tools/verify.mjs [out/<slug>.mp4]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { FILM, TOTAL_FRAMES } from '../film/src/edl.js';
import { FPS } from '../film/src/config.js';
import { ROOT } from './lib/server.mjs';

const require = createRequire(import.meta.url);
const ffmpeg = process.env.FFMPEG_PATH || require('ffmpeg-static');
const file = path.resolve(ROOT, process.argv[2] || `out/${FILM.slug}.mp4`);
if (!fs.existsSync(file)) {
  console.error('no such file: ' + file);
  process.exit(1);
}
// the timeline validates the edit when it loads; a bad edit is a one-line reason, not a stack trace
const { buildCues, buildTimeline } = await import('../film/src/timeline.js').catch((e) => {
  console.error(e.message);
  process.exit(1);
});
const run = (args) => spawnSync(ffmpeg, args, { maxBuffer: 1 << 30 });
const err = (args) => run(args).stderr.toString();
let fail = 0;
const check = (name, ok, detail) => {
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(32)} ${detail}`);
};
const skip = (name, why) => console.log(`${'--  '.padEnd(37)}${name.padEnd(32)} ${why}`);
const note = (s) => console.log(`${'    '.padEnd(38)}${s}`);

// ---- streams (only the input section describes the file; the null output logs its own decoded PCM stream) ----
const probe = err(['-hide_banner', '-i', file, '-f', 'null', '-']).split('Output')[0];
const v = /Video: (\w+).*?, (\w+)[(,].*?(\d{2,5})x(\d{3,5}).*?(\d+(?:\.\d+)?) fps/.exec(probe);
const dur = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(probe);
const a = /Audio: (\w+)[^,]*, (\d+) Hz, (\w+)/.exec(probe);
const seconds = +dur[1] * 3600 + +dur[2] * 60 + +dur[3];
check('video stream', !!v, v ? `${v[1]} ${v[3]}×${v[4]} @ ${v[5]} fps` : probe.slice(0, 200));
const silent = !a && !fs.existsSync(path.join(ROOT, 'audio', 'soundtrack.wav'));
if (silent) skip('audio stream', 'none — a silent film');
else check('audio stream', !!a && a[1] === 'aac', a ? `${a[1]} ${a[2]} Hz ${a[3]}` : 'none');
check('duration', Math.abs(seconds - TOTAL_FRAMES / FPS) < 0.25, `${seconds.toFixed(3)} s (expected ${(TOTAL_FRAMES / FPS).toFixed(3)})`);
// decode once and let showinfo number every frame (stream copy reports no frame counter)
const info = err(['-hide_banner', '-nostats', '-i', file, '-an', '-vf', 'showinfo', '-f', 'null', '-']);
const ns = [...info.matchAll(/Parsed_showinfo[^\]]*\]\s+n:\s*(\d+)/g)];
const framesDecoded = ns.length ? String(+ns.at(-1)[1] + 1) : undefined;
check('frame count', framesDecoded === String(TOTAL_FRAMES), `${framesDecoded} frames (expected ${TOTAL_FRAMES})`);
note(`${(fs.statSync(file).size / 1048576).toFixed(1)} MB  →  ${((fs.statSync(file).size * 8) / 1048576 / seconds).toFixed(1)} Mbit/s`);

if (a) {
  // ---- loudness (EBU R128): read the summary block, not the per-frame log ----
  const ln = err(['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = ln.slice(ln.lastIndexOf('Summary:'));
  const I = +/I:\s+(-?[\d.]+) LUFS/.exec(summary)[1];
  const TP = +/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)[1];
  const LRA = +/LRA:\s+(-?[\d.]+) LU/.exec(summary)[1];
  check('integrated loudness', Math.abs(I + 14) <= 1, `${I} LUFS (target -14)`);
  check('true peak', TP <= -1, `${TP} dBTP (ceiling -1.0)`);
  note(`loudness range ${LRA} LU`);

  // ---- audio ----
  const SR = 48000;
  const decode = (f) => {
    const pcm = run(['-v', 'quiet', '-i', f, '-vn', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
    return new Float32Array(pcm.stdout.buffer, pcm.stdout.byteOffset, pcm.stdout.byteLength >> 2);
  };
  const s = decode(file);
  check('audio length', Math.abs(s.length / SR - seconds) < 0.1, `${(s.length / SR).toFixed(3)} s`);

  // 1) muxing must not have shifted the soundtrack: cross-correlate 1 kHz envelopes of the MP4 and the source WAV
  const wav = path.join(ROOT, 'audio', 'soundtrack.wav');
  if (fs.existsSync(wav)) {
    const w = decode(wav);
    const hop = SR / 1000, n = Math.min(s.length, w.length);
    const env = (x) => {
      const e = new Float32Array(Math.floor(n / hop));
      for (let k = 0; k < e.length; k++) {
        let m = 0;
        for (let i = k * hop; i < k * hop + hop; i++) if (Math.abs(x[i]) > m) m = Math.abs(x[i]);
        e[k] = m;
      }
      return e;
    };
    const es = env(s), ew = env(w);
    let best = -1, lag0 = 0;
    for (let lag = -100; lag <= 100; lag++) {
      let c = 0;
      for (let k = 200; k < es.length - 200; k++) c += es[k] * ew[k - lag];
      if (c > best) (best = c), (lag0 = lag);
    }
    check('soundtrack offset vs. source', Math.abs(lag0) <= 2, `${lag0} ms (envelope cross-correlation, whole film)`);
  }

  // 2) sharp attacks scheduled on exact frames. e = 2 ms edge energy; an attack is the biggest *jump* of e,
  //    which sustained hi-hats do not produce.
  const win = Math.round(SR * 0.002);
  const e = new Float32Array(s.length);
  let acc = 0;
  for (let i = 1; i < s.length; i++) {
    acc += Math.abs(s[i] - s[i - 1]);
    if (i > win) acc -= Math.abs(s[i - win] - s[i - win - 1]);
    e[i] = acc;
  }
  const onset = (t0, t1) => {
    const i0 = Math.max(win, Math.round(t0 * SR)), i1 = Math.min(s.length - win - 1, Math.round(t1 * SR));
    let best = -1, at = -1;
    for (let i = i0; i < i1; i++) {
      const jump = e[i + win] - e[i];
      if (jump > best) (best = jump), (at = i);
    }
    return at / SR;
  };
  // only impacts qualify: they have a sub-millisecond broadband attack that stands out from the hi-hats
  const sharp = buildCues().filter((c) => c.type === 'impact');
  if (!sharp.length) skip('sound effects on their frames', 'no impact cue to measure');
  else {
    const offs = sharp.map((c) => {
      const t = c.frame / FPS;
      return { frame: c.frame, type: c.type, ms: (onset(t - 0.03, t + 0.06) - t) * 1000 };
    });
    const worst = Math.max(...offs.map((o) => Math.abs(o.ms)));
    check('sound effects on their frames', worst <= 1000 / FPS, `${offs.length} impacts, worst offset ${worst.toFixed(1)} ms (1 frame = ${(1000 / FPS).toFixed(1)} ms)`);
    note(offs.map((o) => `f${o.frame} ${o.type} ${o.ms >= 0 ? '+' : ''}${o.ms.toFixed(1)}ms`).join('  '));
  }
}

// 3) the same moment through the picture: every white flash is centred on its cut and does not linger.
//    select() renumbers the frames it passes, so output index k is read back through the sorted list of selected frames.
const flashes = buildTimeline().trans.filter((tr) => tr.type === 'flash' && !tr.color && (tr.gain ?? 2.4) >= 1);
if (!flashes.length) skip('picture flash on its frame', 'no white flash cut');
else {
  const windows = flashes.map((tr) => [Math.max(0, Math.ceil(tr.at - tr.dur / 2) - 2), Math.min(TOTAL_FRAMES - 1, Math.ceil(tr.at + tr.dur / 2) - 1 + 2)]);
  const sel = [...new Set(windows.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)))].sort((x, y) => x - y);
  const expr = windows.map(([a, b]) => `between(n,${a},${b})`).join('+');
  const meta = err(['-v', 'info', '-i', file, '-an', '-vf', `select='${expr}',signalstats,metadata=print:key=lavfi.signalstats.YAVG`, '-f', 'null', '-']);
  const yavg = new Map();
  let cur = -1;
  for (const line of meta.split('\n')) {
    const fn = /frame:\s*(\d+)/.exec(line);
    if (fn) cur = +fn[1];
    const y = /YAVG=([\d.]+)/.exec(line);
    if (y && cur >= 0 && sel[cur] !== undefined) yavg.set(sel[cur], +y[1]);
  }
  // "white" is relative to the window's brightest frame: the file is limited-range, where white is Y ≈ 235, not 255
  const maxY = Math.max(0, ...[...yavg.values()].filter((y) => Number.isFinite(y)));
  const rows = flashes.map((tr, i) => {
    const [a, b] = windows[i];
    const white = [...yavg].filter(([f, y]) => f >= a && f <= b && y >= maxY * 0.97).map(([f]) => f);
    return { tr, white, centre: yavg.get(tr.at) ?? 0, lastAllowed: b - 1 };
  });
  const ok = rows.every(({ tr, white, lastAllowed }) => white.includes(tr.at) && white.every((f) => f <= lastAllowed) && white.length <= tr.dur + 2);
  check('picture flash on its frame', ok, rows.map(({ tr, white, centre }) => `f${tr.at}: YAVG ${centre.toFixed(0)}, white ${white.join(',')}`).join('  ·  '));
}

console.log(fail ? `\n${fail} check(s) failed` : '\nall checks passed');
process.exitCode = fail ? 1 : 0;
