// Parallel renderer: N headless Chrome workers draw frames on the GPU, each frame is fetched losslessly as PNG
// and piped to a per-chunk x264 encoder; the chunks are then concatenated and muxed with the soundtrack.
//   node tools/render.mjs [--workers 8] [--from 0 --to 720] [--out out/x.mp4] [--crf 17] [--preset fast]
//                         [--audio file | --no-audio] [--record] [--keep] [--cpu]
// The transport was measured, not assumed: drawing is ~2 ms, but raw pixels leave the browser at only ~10 MB/s
// (600 ms a frame), while a lossless PNG screenshot costs ~190 ms — so PNG out of the browser, x264 after it.
// `fast` is the preset because grain, not picture detail, is what makes `slow` crawl (2.7 → 9.9 fps at one CRF).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { launch, ready, watch, brief } from './lib/browser.mjs';
import { startServer, ROOT } from './lib/server.mjs';
import { parseArgs, parseFrames } from './lib/args.mjs';
import { W, H, FPS } from '../film/src/config.js';
import { FILM } from '../film/src/edl.js';

const require = createRequire(import.meta.url);
const ffmpeg = process.env.FFMPEG_PATH || require('ffmpeg-static');
const GOP = FPS * 2; // chunks start on keyframes so they concatenate cleanly

const args = parseArgs(process.argv.slice(2));
// Six workers is the ceiling by default: every worker shares one GPU, so past that the capture readbacks
// queue up. Measured on one 672-frame film (i9-13900H, Iris Xe): 4 / 6 / 8 / 10 workers → 8.2 / 10.0 / 9.0 / 7.9 fps.
// os.cpus().length is not a reliable guide on its own — it reported 10, 14 and 20 on the same machine in one hour.
const workers = Math.max(1, +(args.workers || Math.min(6, Math.max(2, os.cpus().length - 4))));
const crf = +(args.crf || 17);
const preset = args.preset || 'fast';
const threads = String(+(args.threads || 4));
// A full render cuts one chunk per keyframe interval. A short range is cut smaller, so it still spreads over
// the workers instead of running on two of them.
const chunkLen = +(args.chunk || GOP);
const tmpOpt = args.tmp || path.join(ROOT, 'out', 'chunks');
const out = path.resolve(ROOT, args.out || `out/${FILM.slug}.mp4`);
const audioFile = path.resolve(ROOT, typeof args.audio === 'string' ? args.audio : path.join('audio', 'soundtrack.wav'));
const cpu = args.cpu === true;
const keep = args.keep === true;
const VF = 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p';

if (!fs.existsSync(ffmpeg)) {
  console.error(`ffmpeg not found at ${ffmpeg}. Re-run npm install (ffmpeg-static downloads the binary), or set FFMPEG_PATH.`);
  process.exit(1);
}

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);

const bootErrors = [];
const server = await startServer();
const base = server.url;

let browser;
try {
  // probe the film for its length
  browser = await launch({ cpu });
  const probe = await browser.newPage();
  watch(probe, bootErrors);
  await probe.goto(base + '/film/index.html', { waitUntil: 'load' });
  await ready(probe, bootErrors, 180000);
  const meta = await probe.evaluate(() => ({ tl: window.timeline(), renderer: window.renderer }));
  await browser.close();
  browser = null;
  log(`renderer: ${meta.renderer}`);
  log(`timeline: ${meta.tl.total} frames (${(meta.tl.total / FPS).toFixed(1)} s at ${FPS} fps, ${W}×${H}), ${meta.tl.clips.length} scenes, ${meta.tl.trans.length} transitions`);

  let from = +(args.from || 0);
  let to = +(args.to || meta.tl.total);
  if (args._.length && args.bench) {
    const fr = parseFrames(args._);
    from = fr[0];
    to = fr.at(-1) + 1;
  }
  from = Math.max(0, from);
  to = Math.min(meta.tl.total, to);
  const full = from === 0 && to === meta.tl.total;
  const step = full ? chunkLen : Math.min(chunkLen, Math.max(24, Math.ceil((to - from) / (workers * 2))));

  // chunk plan: every chunk is encoded from its first frame, so it starts on a keyframe and they concatenate cleanly
  fs.mkdirSync(tmpOpt, { recursive: true });
  const jobs = [];
  let index = 0;
  for (let a = Math.floor(from / step) * step; a < to; a += step) {
    const f = Math.max(a, from), t = Math.min(a + step, to);
    jobs.push({ index, from: f, to: t, file: path.join(tmpOpt, `c${String(index).padStart(3, '0')}.mp4`) });
    index++;
  }
  const tr = Date.now();
  let next = 0;
  const take = () => (next < jobs.length ? jobs[next++] : null);
  let doneFrames = 0;
  let fail = null;

  // Draw one frame and fetch it losslessly (the WebGL canvas is composited right after the draw).
  const shoot = async (page, cdp, f) => {
    await page.evaluate((fr) => window.renderFrame(fr), f);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false, fromSurface: true });
    return Buffer.from(data, 'base64');
  };

  const encodeChunk = async (s, job) => {
    const n = job.to - job.from;
    const tc = Date.now();
    const ff = spawn(
      ffmpeg,
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'image2pipe', '-framerate', String(FPS), '-i', 'pipe:0',
        '-vf', VF,
        '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high',
        '-g', String(GOP), '-keyint_min', String(GOP), '-sc_threshold', '0', '-threads', threads,
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
        job.file,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    );
    s.ff = ff;
    s.frames = 0;
    s.error = '';
    ff.stderr.on('data', (d) => (s.error += d.toString()));
    ff.stdin.on('error', (e) => (s.error += 'stdin: ' + e.message + '\n'));
    const closed = new Promise((resolve, reject) => {
      ff.on('error', reject);
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg exited ' + code + '\n' + s.error))));
    });
    closed.catch(() => {});
    for (let f = job.from; f < job.to; f++) {
      let timer;
      const timeout = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`frame ${f} timed out`)), 180000)));
      try {
        const png = await Promise.race([shoot(s.page, s.cdp, f), timeout]);
        if (!ff.stdin.write(png)) await once(ff.stdin, 'drain');
        s.frames++;
      } finally {
        clearTimeout(timer);
      }
    }
    ff.stdin.end();
    await closed;
    s.ff = null;
    if (s.frames !== n) throw new Error(`chunk ${job.index}: received ${s.frames} frames, expected ${n}`);
    doneFrames += n;
    const el = (Date.now() - tc) / 1000;
    log(`w${s.id} chunk ${job.index} f${job.from}–${job.to - 1}  ${(n / el).toFixed(1)} fps  total ${doneFrames}/${to - from}  eta ${Math.round(((to - from - doneFrames) * (Date.now() - tr)) / Math.max(1, doneFrames) / 1000)} s`);
  };

  const runWorker = async (id) => {
    const b = await launch({ cpu });
    const page = await b.newPage();
    watch(page, bootErrors);
    page.on('pageerror', (e) => (fail ||= new Error('page error in w' + id + ': ' + e.message)));
    await page.goto(base + '/film/index.html', { waitUntil: 'load' });
    await ready(page, bootErrors, 180000);
    const s = { id, page, cdp: await page.createCDPSession(), ff: null, frames: 0, error: '' };
    try {
      for (;;) {
        if (fail) return;
        const job = take();
        if (!job) return;
        try {
          await encodeChunk(s, job);
        } catch (e) {
          fail ||= new Error(`w${id}: ${e.message}`);
          return;
        }
      }
    } finally {
      if (s.ff) try { s.ff.kill(); } catch {}
      await b.close();
    }
  };

  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, (_, i) => runWorker(i)));
  if (fail) throw fail;
  log(`rendered ${doneFrames} frames with ${Math.min(workers, jobs.length)} workers`);

  if (!args.bench) {
    const elapsed = (Date.now() - tr) / 1000;
    const used = Math.min(workers, jobs.length);
    if (full) {
      const record = { seconds: +elapsed.toFixed(1), workers: used, frames: doneFrames, fps: +(doneFrames / elapsed).toFixed(2) };
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(path.join(path.dirname(out), 'render-log.json'), JSON.stringify({ ...record, at: new Date().toISOString() }, null, 1));
      if (args.record) {
        // remember how long a full render takes, so a making-of can state it truthfully
        fs.writeFileSync(path.join(ROOT, 'film', 'src', 'generated', 'render.json'), JSON.stringify(record, null, 1) + '\n');
        log(`render time recorded: ${(elapsed / 60).toFixed(1)} min with ${used} workers`);
      }
    }
    // Sound rides along with a full render, or with a range only when --audio names a file — a range on its
    // own is a picture check — and then from the range's own start, not from the top of the soundtrack.
    const withAudio = !args['no-audio'] && args.audio !== false && (full || typeof args.audio === 'string') && fs.existsSync(audioFile);
    // two-pass EBU R128 normalisation (streaming loudness: -14 LUFS), measured on the actual file. The true-peak
    // target sits 0.6 dB under the -1 dBTP ceiling because AAC encoding lifts the peaks by a few tenths.
    const af = withAudio ? await loudNorm(audioFile, full ? 0 : from / FPS) : null;
    const list = path.join(tmpOpt, 'list.txt');
    fs.writeFileSync(list, jobs.map((j) => `file '${j.file.replace(/\\/g, '/')}'`).join('\n'));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const cmd = [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'concat', '-safe', '0', '-i', list,
      ...(withAudio ? [...(full ? [] : ['-ss', String(from / FPS)]), '-i', audioFile] : []),
      '-map', '0:v:0', ...(withAudio ? ['-map', '1:a:0'] : []),
      '-c:v', 'copy', ...(withAudio ? ['-af', af, '-c:a', 'aac', '-b:a', '320k', '-ar', '48000'] : []),
      '-movflags', '+faststart', ...(withAudio ? ['-shortest'] : []),
      '-metadata', `title=${FILM.title}`,
      out,
    ];
    log('muxing →', path.relative(ROOT, out), withAudio ? '(with soundtrack, loudness-normalised)' : '(no audio)');
    await new Promise((resolve, reject) => {
      const p = spawn(ffmpeg, cmd, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      p.on('close', (c) => (c === 0 ? resolve() : reject(new Error('mux failed: ' + err))));
    });
    log(`done: ${(fs.statSync(out).size / 1048576).toFixed(1)} MB  →  ${out}`);
    if (!keep) for (const j of jobs) try { fs.unlinkSync(j.file); } catch {}
  }
  if (bootErrors.length) console.log('page errors during render:\n' + bootErrors.slice(0, 20).join('\n'));
} catch (e) {
  console.error(brief(e));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await server.close();
}

// Pass 1 measures the file, pass 2 applies a linear gain to hit the target without pumping. `from` (seconds)
// measures the same stretch that will be muxed when only a range is rendered.
async function loudNorm(file, from = 0) {
  const seek = from > 0 ? ['-ss', String(from)] : [];
  const run = (extra) =>
    new Promise((resolve, reject) => {
      const p = spawn(ffmpeg, ['-hide_banner', '-nostats', ...seek, '-i', file, ...extra, '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      p.on('close', (c) => (c === 0 ? resolve(err) : reject(new Error('loudnorm failed: ' + err))));
    });
  const target = 'loudnorm=I=-14:TP=-1.6:LRA=9';
  const txt = await run(['-af', target + ':print_format=json']);
  const m = JSON.parse(txt.slice(txt.lastIndexOf('{'), txt.lastIndexOf('}') + 1));
  log(`soundtrack loudness: ${m.input_i} LUFS, true peak ${m.input_tp} dBTP, LRA ${m.input_lra} LU → normalising to -14 LUFS`);
  const keep = (x) => String(x).replace(/,/g, '');
  return `${target}:measured_I=${keep(m.input_i)}:measured_TP=${keep(m.input_tp)}:measured_LRA=${keep(m.input_lra)}:measured_thresh=${keep(m.input_thresh)}:offset=${keep(m.target_offset)}:linear=true:print_format=summary`;
}
