// Preview tool: render any frames to a labelled contact sheet (or full-res PNGs) without encoding a video.
//   node tools/still.mjs                             24 frames spread over the whole film → preview/sheet.png
//   node tools/still.mjs 480 500 520 960:15:1080     listed frames (a:b:c = start:step:end, a-b = every frame)
//   node tools/still.mjs --scene title --lt 0,20,40  one scene, counted from its own first frame (can be negative)
//   node tools/still.mjs --cuts                      every cut, with frames on both sides → preview/cuts-N.png
//   node tools/still.mjs 480 --full                  one full-res PNG per frame → preview/fNNNNN.png
//   node tools/still.mjs 480 --crop 0,0,960,540 --cols 1 --tw 1920   a crop, magnified
// Sheet options: --cols N · --tw tileWidth · --n frameCount · --out file · --per cutsPerSheet · --label false · --cpu
// Every tile is labelled with the global frame, the scene, and the scene's own frame count (lf = local frame).
import fs from 'node:fs';
import path from 'node:path';
import { launch, ready, watch, brief } from './lib/browser.mjs';
import { startServer, ROOT } from './lib/server.mjs';
import { parseArgs, parseFrames } from './lib/args.mjs';
import { W, H, FPS } from '../film/src/config.js';

const args = parseArgs(process.argv.slice(2));
const crop = args.crop ? args.crop.split(',').map(Number) : [0, 0, W, H];
const label = args.label !== false;
const gap = +(args.gap || 6);

const server = await startServer();
const browser = await launch({ cpu: args.cpu === true });
const errors = [];
try {
  const page = await browser.newPage();
  watch(page, errors);
  await page.goto(server.url + '/film/index.html', { waitUntil: 'load' });
  await ready(page, errors, 180000);
  const tl = await page.evaluate(() => window.timeline());
  const renderer = await page.evaluate(() => window.renderer);
  console.log(`film: ${tl.total} frames (${(tl.total / FPS).toFixed(2)} s at ${FPS} fps), ${tl.clips.length} scenes, ${tl.trans.length} cuts · renderer: ${renderer}`);
  const inFilm = (f) => Math.max(0, Math.min(tl.total - 1, f));

  // One contact sheet. `list` holds global frame numbers; null leaves a tile empty.
  const sheet = async (list, cols, tw, twoLine, file) => {
    const t0 = Date.now();
    const th = Math.round((tw * crop[3]) / crop[2]);
    const res = await page.evaluate(
      async ({ list, cols, tw, th, crop, label, gap, twoLine }) => {
        const out = document.querySelector('canvas');
        const lh = label ? (twoLine ? 34 : 20) : 0;
        const rows = Math.ceil(list.length / cols);
        const c = document.createElement('canvas');
        c.width = cols * tw + (cols + 1) * gap;
        c.height = rows * (th + lh) + (rows + 1) * gap;
        const g = c.getContext('2d');
        g.fillStyle = '#26262a';
        g.fillRect(0, 0, c.width, c.height);
        g.textBaseline = 'middle';
        const times = [];
        const t0 = performance.now();
        list.forEach((f, i) => {
          if (f === null) return;
          const s = performance.now();
          window.renderFrame(f);
          const x = gap + (i % cols) * (tw + gap), y = gap + Math.floor(i / cols) * (th + lh + gap);
          g.drawImage(out, crop[0], crop[1], crop[2], crop[3], x, y, tw, th);
          times.push(performance.now() - s);
          if (label) {
            const info = window.frameInfo(f);
            g.fillStyle = '#f2eee6';
            g.font = '400 13px JBM';
            g.fillText(`f${f}  ${info.t.toFixed(2)}s  ${info.id}  lf${info.local}`, x + 2, y + th + 10);
            if (twoLine) {
              const tr = info.transition;
              g.fillStyle = '#ffa07a';
              if (tr) g.fillText(`${tr.type} ${(tr.q * 100).toFixed(0)}% → ${tr.next.id} lf${tr.next.local}`, x + 2, y + th + 27);
            }
          }
        });
        return { url: c.toDataURL('image/png'), total: performance.now() - t0, perFrame: times };
      },
      { list, cols, tw, th, crop, label, gap, twoLine },
    );
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(res.url.split(',')[1], 'base64'));
    const sorted = res.perFrame.slice().sort((a, b) => a - b);
    console.log(
      `sheet ${path.relative(ROOT, file)}  frames=${res.perFrame.length}  render ${(res.total / res.perFrame.length).toFixed(1)} ms/frame (median ${sorted[sorted.length >> 1].toFixed(1)}, max ${sorted.at(-1).toFixed(1)})  wall ${Date.now() - t0} ms`,
    );
  };

  if (args.cuts) {
    // every cut: before it opens · the open · early · just before the cut · the cut · the last frame · the first frame after · settled.
    // Wide frames take two rows of four per cut; tall frames eight across, so a sheet stays close to a square.
    const portrait = crop[3] > crop[2];
    const cols = portrait ? 8 : 4, per = +(args.per || (portrait ? 2 : 3)), tw = +(args.tw || (portrait ? 190 : 320));
    const cuts = tl.trans.map((tr) => {
      const half = tr.dur / 2;
      const first = Math.ceil(tr.at - half), last = Math.ceil(tr.at + half) - 1;
      const rel = [first - 2, first, Math.floor(first + tr.dur * 0.25), tr.at - 1, tr.at, last, last + 1, last + 4];
      return [...new Set(rel.map(inFilm))];
    });
    if (!cuts.length) console.log('no cuts on the timeline');
    const prefix = args.out || 'preview/cuts';
    for (let i = 0; i < cuts.length; i += per) {
      const list = cuts.slice(i, i + per).flatMap((fr) => [...fr, ...Array(8 - fr.length).fill(null)]);
      const nth = i / per + 1;
      await sheet(list, cols, tw, true, path.resolve(ROOT, `${prefix}-${nth}.png`));
      console.log(`  cuts ${nth}: ${cuts.slice(i, i + per).map((_, k) => `f${tl.trans[i + k].at} ${tl.trans[i + k].type} (${tl.clips[tl.trans[i + k].i].id} → ${tl.clips[tl.trans[i + k].i + 1].id})`).join('  ·  ')}`);
    }
  } else {
    let frames = parseFrames(args._).map(inFilm);
    if (args.scene) {
      const c = tl.clips.find((x) => x.id.startsWith(args.scene));
      if (!c) throw new Error('no scene id starts with "' + args.scene + '"; scenes: ' + tl.clips.map((x) => x.id).join(', '));
      const n = +(args.n || 12);
      const local = args.lt ? parseFrames(args.lt.split(/\s*,\s*/)) : Array.from({ length: n }, (_, i) => Math.round(((c.end - c.start - 1) * i) / (n - 1)));
      frames = local.map((f) => inFilm(c.start + f));
    }
    if (!frames.length) {
      const n = +(args.n || 24);
      frames = Array.from({ length: n }, (_, i) => Math.floor((i * tl.total) / n));
    }
    if (args.full) {
      const dir = path.resolve(ROOT, args.out || 'preview/full');
      fs.mkdirSync(dir, { recursive: true });
      for (const f of frames) {
        const url = await page.evaluate((f) => {
          window.renderFrame(f);
          return window.snapshot('image/png');
        }, f);
        const file = path.join(dir, `f${String(f).padStart(5, '0')}.png`);
        fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
        console.log('wrote', path.relative(ROOT, file));
      }
    } else {
      const portrait = crop[3] > crop[2];
      const tw = +(args.tw || (portrait ? 270 : 480));
      await sheet(frames, +(args.cols || (portrait ? 6 : 4)), tw, tw < 420, path.resolve(ROOT, args.out || 'preview/sheet.png'));
    }
  }
} catch (e) {
  console.error(brief(e));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
if (errors.length) {
  console.log('PAGE ERRORS:\n' + errors.slice(0, 20).join('\n'));
  process.exitCode = 1;
}
