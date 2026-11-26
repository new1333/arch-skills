// Frames out of a rendered MP4 — the deliverable itself, after encoding — as a contact sheet or full-res PNGs.
//   node tools/mp4sheet.mjs out/demo.mp4 60 150 330 --cols 3 --tw 640   → preview/mp4.png
//   node tools/mp4sheet.mjs out/demo.mp4 330 --full                      → preview/mp4/f00330.png
//   node tools/mp4sheet.mjs out/demo.mp4                                 12 frames spread over the film
// Frame numbers are not drawn on the sheet; they are printed in reading order.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs } from './lib/args.mjs';
import { ROOT } from './lib/server.mjs';
import { FILM } from '../film/src/edl.js';

const require = createRequire(import.meta.url);
const ffmpeg = process.env.FFMPEG_PATH || require('ffmpeg-static');
const args = parseArgs(process.argv.slice(2));
const file = path.resolve(ROOT, args._.shift() || `out/${FILM.slug}.mp4`);
let frames = args._.map(Number).filter((n) => Number.isInteger(n) && n >= 0);
const usage = `usage: node tools/mp4sheet.mjs [out/${FILM.slug}.mp4] <frame> <frame> … [--cols N] [--tw px] [--out file] [--full]`;
if (!fs.existsSync(file)) {
  console.error('no such file: ' + file + '\n' + usage);
  process.exit(1);
}
const run = (extra) => {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, ...extra], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
};
if (!frames.length) {
  const probe = spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-f', 'null', '-'], { maxBuffer: 1 << 28 }).stderr.toString().split('Output')[0];
  const d = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(probe), f = /(\d+(?:\.\d+)?) fps/.exec(probe);
  const total = Math.floor((+d[1] * 3600 + +d[2] * 60 + +d[3]) * +f[1]);
  frames = Array.from({ length: 12 }, (_, i) => Math.floor((i * total) / 12));
}

if (args.full) {
  const dir = path.resolve(ROOT, args.out || 'preview/mp4');
  fs.mkdirSync(dir, { recursive: true });
  for (const n of frames) {
    const out = path.join(dir, `f${String(n).padStart(5, '0')}.png`);
    run(['-vf', `select=eq(n\\,${n})`, '-frames:v', '1', out]);
    console.log('wrote', path.relative(ROOT, out));
  }
} else {
  const cols = +(args.cols || Math.min(3, frames.length));
  const tw = +(args.tw || 640);
  const out = path.resolve(ROOT, args.out || 'preview/mp4.png');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const select = frames.map((n) => `eq(n,${n})`).join('+');
  run(['-vf', `select='${select}',scale=${tw}:-2,tile=${cols}x${Math.ceil(frames.length / cols)}`, '-frames:v', '1', out]);
  console.log(`sheet ${path.relative(ROOT, out)}  from ${path.relative(ROOT, file)}  frames (reading order): ${frames.join(', ')}`);
}
