// Build step before any preview or render. Everything it makes lands in film/src/generated/:
//   · font subsets (a glyph first used in this edit needs this step, or it will not render)
//   · stats.json — the film's own numbers, measured here rather than typed: lines, files, frames, scenes
//   · source.json — real source excerpts for a making-of, only when film/src/excerpts.json lists them:
//         [{ "name": "renderFrame", "file": "film/src/film.js" },
//          { "name": "orbit", "file": "film/src/scenes/title.js", "section": ["// orbit dial", "// one accent"], "lines": true }]
//   node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './lib/server.mjs';
import { FPS } from '../film/src/config.js';
import { EDL, TOTAL_FRAMES } from '../film/src/edl.js';
import { readDeclaration, readSection, unindent } from './lib/source.mjs';

const fonts = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'build-fonts.mjs')], { stdio: 'inherit' });
if (fonts.status !== 0) process.exit(fonts.status || 1);

const SRC = path.join(ROOT, 'film', 'src');
const OUT = path.join(SRC, 'generated');
fs.mkdirSync(OUT, { recursive: true });
const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]))
    : [];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const write = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 1) + '\n');

// ---- source excerpts (opt in) ----
const list = path.join(SRC, 'excerpts.json');
const source = {};
if (fs.existsSync(list)) {
  for (const x of JSON.parse(fs.readFileSync(list, 'utf8'))) {
    const src = read(x.file);
    let text = x.section ? readSection(src, x.section[0], x.section[1]) : readDeclaration(src, x.decl ?? x.name);
    if (!x.section) text = unindent(text);
    source[x.name] = x.lines ? text.trim().split('\n') : text;
  }
}
write('source.json', source);

// ---- statistics: measured, not typed ----
const filmFiles = walk(SRC).filter((f) => f.endsWith('.js') && !f.includes('generated'));
const toolFiles = walk(path.join(ROOT, 'tools')).filter((f) => /\.(mjs|js)$/.test(f));
const loc = (files) => files.reduce((n, f) => n + fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length, 0);
const stats = {
  linesFilm: loc(filmFiles),
  linesTools: loc(toolFiles),
  files: filmFiles.length + toolFiles.length,
  frames: TOTAL_FRAMES,
  seconds: +(TOTAL_FRAMES / FPS).toFixed(3),
  fps: FPS,
  scenes: EDL.length,
};
stats.linesTotal = stats.linesFilm + stats.linesTools;
write('stats.json', stats);
// the render time is recorded by tools/render.mjs --record; the file exists from the first build on
const renderFile = path.join(OUT, 'render.json');
if (!fs.existsSync(renderFile)) fs.writeFileSync(renderFile, '{}\n');

console.log(`build: ${stats.frames} frames (${stats.seconds} s at ${FPS} fps), ${stats.scenes} scenes, ${stats.linesTotal} lines in ${stats.files} files`);
console.log(`excerpts: ${Object.keys(source).length ? Object.entries(source).map(([k, v]) => `${k}(${Array.isArray(v) ? v.length : v.split('\n').length}L)`).join('  ') : 'none (no film/src/excerpts.json)'}`);
