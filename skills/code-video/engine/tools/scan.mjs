// Render every frame once (no encoding) and list the ones that throw — errors that only appear at specific
// frames are caught here, before a long render is attempted.
//   node tools/scan.mjs [--from 0 --to 720] [--batch 120]
// Frames are drawn in batches with a throwaway capture after each, the same readback the renderer performs on
// every frame. Without it the browser blocks once for 15–30 s somewhere in the film (measured: always the same
// frame, harmless to the picture), which made the scan look like a scene bug.
import { launch, ready, watch } from './lib/browser.mjs';
import { startServer } from './lib/server.mjs';
import { parseArgs } from './lib/args.mjs';

const args = parseArgs(process.argv.slice(2));
const batch = +(args.batch || 120);
const server = await startServer();
const browser = await launch({});
try {
  const page = await browser.newPage();
  const errors = [];
  watch(page, errors);
  await page.goto(server.url + '/film/index.html', { waitUntil: 'load' });
  await ready(page, errors, 180000);
  const cdp = await page.createCDPSession();
  const total = (await page.evaluate(() => window.timeline())).total;
  const from = Math.max(0, +(args.from || 0));
  const to = Math.min(total, +(args.to || total));
  const t0 = Date.now();
  const bad = [];
  let max = 0, maxF = -1;
  for (let a = from; a < to; a += batch) {
    const res = await page.evaluate(({ a, b }) => {
      const bad = [];
      let max = 0, maxF = -1;
      for (let f = a; f < b; f++) {
        const s = performance.now();
        try {
          window.renderFrame(f);
        } catch (e) {
          bad.push(`${f}: ${e.message}  @ ${(e.stack || '').split('\n').slice(1, 4).map((l) => l.trim().replace(/^at /, '').replace(/\?t=\d+/, '').replace(/http:\/\/127\.0\.0\.1:\d+/, '')).join('  <-  ')}`);
        }
        const d = performance.now() - s;
        if (d > max) (max = d), (maxF = f);
      }
      return { bad, max, maxF };
    }, { a, b: Math.min(to, a + batch) });
    bad.push(...res.bad);
    if (res.max > max) (max = res.max), (maxF = res.maxF);
    await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 20, optimizeForSpeed: true, captureBeyondViewport: false, fromSurface: true });
  }
  const ms = Date.now() - t0;
  console.log(`scanned ${to - from} of ${total} frames in ${(ms / 1000).toFixed(1)} s (${(ms / (to - from)).toFixed(0)} ms/frame); slowest frame f${maxF} at ${max.toFixed(0)} ms`);
  console.log(bad.length ? `FAILING FRAMES (${bad.length}):\n` + bad.slice(0, 40).join('\n') : 'all frames render without errors');
  if (bad.length > 40) console.log(`… and ${bad.length - 40} more`);
  if (errors.length) console.log('page errors:', errors.slice(0, 10).join('\n'));
  if (bad.length) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
