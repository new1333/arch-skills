// Bring outside footage into the film as a frame sequence the renderer draws like any image:
// assets/<name>/index.json + numbered frames, registered in assets/manifest.json.
// Frames rather than a <video> element: the renderer computes any frame on demand, and a <video> can be
// neither seeked frame-exactly nor captured deterministically in a headless browser.
//   node tools/import.mjs recording.mp4 [--name demo] [--height 1080] [--png] [--audio] [--from 2] [--to 6]
//     --height    cap the height in pixels (default: the film's frame height); the width follows the aspect ratio
//     --png       lossless frames instead of JPEG
//     --audio     also extract the sound to audio/stem-<name>.wav (then list it in FILM.stems, edl.js)
//     --from/--to keep only this range, in seconds
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs } from './lib/args.mjs';
import { ROOT } from './lib/server.mjs';
import { W, H, FPS } from '../film/src/config.js';

const require = createRequire(import.meta.url);
const ffmpeg = process.env.FFMPEG_PATH || require('ffmpeg-static');
const args = parseArgs(process.argv.slice(2));
const src = args._[0] && path.resolve(ROOT, args._[0]);
if (!src || !fs.existsSync(src)) {
  console.error('usage: node tools/import.mjs <video> [--name x] [--height 1080] [--png] [--audio] [--from s] [--to s]');
  process.exit(1);
}
const name = String(args.name || path.basename(src).replace(/\.[^.]+$/, ''))
  .replace(/[^\w-]+/g, '-')
  .replace(/^-+|-+$/g, '');
const dir = path.join(ROOT, 'assets', name);
const cap = +(args.height || H);
const ext = args.png ? 'png' : 'jpg';
const video = (file) => /Video: .*?(\d{2,5})x(\d{3,5}).*?(\d+(?:\.\d+)?) fps/.exec(spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-f', 'null', '-'], { maxBuffer: 1 << 28 }).stderr.toString().split('Output')[0]);
const v = video(src);
if (!v) {
  console.error('no video stream in ' + src);
  process.exit(1);
}
const fps = args.fps ? +args.fps : +v[3] || FPS; // the sequence keeps the clip's own rate; at(t) does the lookup
const trim = [...(args.from !== undefined ? ['-ss', String(args.from)] : []), ...(args.to !== undefined ? ['-t', String(+args.to - +(args.from || 0))] : [])];

fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const t0 = Date.now();
// fit inside the film's frame, never upscale
const vf = `scale=w=min(iw\\,${W}):h=min(ih\\,${cap}):force_original_aspect_ratio=decrease`;
const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...trim, '-i', src, '-an', '-vf', vf, ...(ext === 'png' ? ['-compression_level', '6'] : ['-q:v', '2']), '-start_number', '0', path.join(dir, '%05d.' + ext)], { stdio: ['ignore', 'inherit', 'inherit'] });
if (r.status !== 0) process.exit(r.status || 1);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.' + ext)).sort();
if (!files.length) {
  console.error('no frames were written');
  process.exit(1);
}
const size = video(path.join(dir, files[0]));
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ frames: files.length, fps, width: +size[1], height: +size[2], source: path.relative(ROOT, src).replace(/\\/g, '/'), files }, null, 1) + '\n');

const manifestFile = path.join(ROOT, 'assets', 'manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
manifest.sequences = { ...(manifest.sequences || {}), [name]: name + '/' };
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
const mb = files.reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) / 1048576;
console.log(`imported ${path.relative(ROOT, src)} → assets/${name}/  ${files.length} frames at ${fps} fps (${(files.length / fps).toFixed(2)} s), ${size[1]}×${size[2]}, ${mb.toFixed(1)} MB ${ext}, ${Date.now() - t0} ms`);

if (args.audio) {
  const wav = path.join(ROOT, 'audio', `stem-${name}.wav`);
  fs.mkdirSync(path.dirname(wav), { recursive: true });
  const a = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...trim, '-i', src, '-vn', '-ac', '2', '-ar', '48000', wav], { stdio: 'inherit' });
  if (a.status !== 0) process.exit(a.status || 1);
  console.log(`audio → ${path.relative(ROOT, wav)}   add to FILM.stems in film/src/edl.js: { file: 'audio/stem-${name}.wav', start: <seconds into the film> }`);
}
console.log(`use it: sequence('${name}').at(localSeconds) in a scene (film/src/core/assets.js)`);
