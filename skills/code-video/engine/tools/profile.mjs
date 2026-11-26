// Time individual frames (first call = includes lazy init, second call = steady state).
//   node tools/profile.mjs 700 802 803 804 900
import { launch, ready, watch } from './lib/browser.mjs';
import { startServer } from './lib/server.mjs';
const frames = process.argv.slice(2).map(Number);
const server = await startServer();
const b = await launch({});
const page = await b.newPage();
const errors = [];
watch(page, errors);
await page.goto(server.url + '/film/index.html');
await ready(page, errors, 120000);
const out = await page.evaluate((frames) => frames.map((f) => {
  const t = (fr) => { const s = performance.now(); window.renderFrame(fr); return Math.round(performance.now() - s); };
  const first = t(f), second = t(f), third = t(f);
  const info = window.frameInfo(f);
  return `f${f} ${info.id} local ${info.local}  first ${first} ms  warm ${second}/${third} ms`;
}), frames);
console.log(out.join('\n'));
if (errors.length) console.log(errors);
await b.close();
await server.close();
