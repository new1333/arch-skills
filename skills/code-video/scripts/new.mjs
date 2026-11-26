// Start a new film from the engine: copy it to <target>, install, build, and render a smoke-test contact sheet.
//   node new.mjs <target-dir> [--skip-install]
// The smoke sheet is the green baseline — the demo film drawn by the real GPU pipeline on this machine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../engine/tools/lib/args.mjs';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine');
const args = parseArgs(process.argv.slice(2));
const target = path.resolve(args._[0] || '.');
const run = (cmd, opts) => {
  const r = spawnSync(cmd, { stdio: 'inherit', shell: true, ...opts });
  if (r.status !== 0) {
    console.error(`\nfailed: ${cmd}`);
    process.exit(r.status || 1);
  }
};

if (fs.existsSync(path.join(target, 'package.json'))) {
  console.error(`${target} already holds a project. Give an empty directory (or "." if the workspace is empty).`);
  process.exit(1);
}
fs.mkdirSync(target, { recursive: true });
fs.cpSync(ENGINE, target, { recursive: true });
console.log(`engine → ${target}`);
process.chdir(target);

// ---- dependencies ----
// ffmpeg-static fetches its ~80 MB binary from GitHub in a post-install script. That download is the slow,
// unreliable part of a scaffold, so the binary is kept in a local cache and later projects start from it.
const exe = 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '');
const cache = path.join(os.homedir(), '.cache', 'code-video', exe);
const installed = () => fs.existsSync(path.join('node_modules', 'ffmpeg-static', exe));
if (args['skip-install']) console.log('dependencies: kept as they are (--skip-install)');
else if (fs.existsSync(cache)) {
  run('npm install --no-audit --no-fund --ignore-scripts');
  fs.copyFileSync(cache, path.join('node_modules', 'ffmpeg-static', exe));
  console.log('dependencies: installed, ffmpeg from the local cache');
} else {
  run('npm install --no-audit --no-fund');
  if (installed()) {
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    fs.copyFileSync(path.join('node_modules', 'ffmpeg-static', exe), cache);
    console.log('dependencies: installed, ffmpeg cached for next time');
  }
}
if (!installed() && !process.env.FFMPEG_PATH) {
  console.error(
    `\nffmpeg is missing: the ffmpeg-static binary did not download (GitHub unreachable?).\n` +
      `Fix either way, then re-run with --skip-install:\n` +
      `  · set FFMPEG_PATH to an ffmpeg executable, or\n` +
      `  · put the binary at ${path.join('node_modules', 'ffmpeg-static', exe)}`,
  );
  process.exit(1);
}

// ---- fonts + generated data, then the baseline sheet ----
run('node tools/build.mjs');
run('node tools/still.mjs --n 12 --cols 4 --out preview/smoke.png');

console.log(
  `\nready. Baseline sheet: ${path.join(target, 'preview', 'smoke.png')} — look at it before changing anything.\n` +
    `  film/src/edl.js        title, slug, bpm, stems, and the scene list with lengths in frames\n` +
    `  film/src/timeline.js   wire the scene modules here; transitions in CUTS\n` +
    `  film/src/scenes/       one file per scene; the three demo scenes show the contract\n` +
    `  film/src/core/color.js the palette (keep the key names, change the values)\n` +
    `  film/src/core/fonts.js the font list\n\n` +
    `  node tools/still.mjs --cuts        every cut, frames on both sides\n` +
    `  node tools/still.mjs --scene open --lt 0,20,40\n` +
    `  npm run play | synth | scan | render | verify   ·   npm run film runs build → synth → scan → render → verify`,
);
