// Subset the open-source fonts to exactly the glyphs the film uses, as woff2. Runs before every preview and
// render: a glyph that appears nowhere in film/ (and not in FILM_EXTRA_CHARS) will not render.
import fs from 'node:fs';
import path from 'node:path';
import subsetFont from 'subset-font';
import { FONT_FILES, WIDTH_INSTANCES } from '../film/src/core/fonts.js';
import { ROOT } from './lib/server.mjs';

const SRC = path.join(ROOT, 'film');
const DL = path.join(ROOT, 'fonts', 'dl');
const OUT = path.join(SRC, 'fonts');
fs.mkdirSync(OUT, { recursive: true });

const BASE =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' +
  " !\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~" +
  '·—–…“”‘’「」『』《》〈〉、，。：；！？（）【】〔〕→←↑↓↔↵⏎▸►▶◇◆○●□■△▽✓✔✗✘×÷±≈≠≥≤°′″‰•‣※★☆♥' +
  'éèêëáàäåçñóòöúüßøæ€£¥§¶©®™';
const EXTRA = process.env.FILM_EXTRA_CHARS || '';

// every non-ASCII character written anywhere in the film's source is a glyph the film may draw
const chars = new Set([...(BASE + EXTRA)]);
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
for (const file of walk(SRC)) {
  if (/\.(js|html|json)$/.test(file) && !file.startsWith(OUT)) {
    for (const ch of fs.readFileSync(file, 'utf8')) if (ch.codePointAt(0) > 0x7f) chars.add(ch);
  }
}
const text = [...chars].join('');
const cjk = [...chars].filter((c) => /[\u3000-\u9fff\uf900-\ufaff]/.test(c)).length;

const t0 = Date.now();
// the width-axis instances read their glyphs from the subset of their source font
const jobs = FONT_FILES.slice();
if (WIDTH_INSTANCES && !jobs.some((j) => j.src === WIDTH_INSTANCES.src)) jobs.push(WIDTH_INSTANCES);
await Promise.all(
  jobs.map(async ({ src, out }) => {
    const sub = await subsetFont(fs.readFileSync(path.join(DL, src)), text, { targetFormat: 'woff2' });
    fs.writeFileSync(path.join(OUT, out), sub);
  }),
);
const size = fs.readdirSync(OUT).reduce((s, f) => s + fs.statSync(path.join(OUT, f)).size, 0);
console.log(`fonts: ${chars.size} chars (${cjk} CJK) → ${(size / 1024).toFixed(0)} KB woff2 in ${Date.now() - t0} ms`);
