// Synthesise the whole soundtrack from the film's own cue sheet, mixed with any external stems.
//   node tools/synth.mjs   →  audio/soundtrack.wav  +  film/src/generated/audio-env.json (spectrum for the picture)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ROOT } from './lib/server.mjs';
import { FPS } from '../film/src/config.js';
import { SR, stats, fftMag } from './synth/dsp.js';

try {
  await main();
} catch (e) {
  console.error(String(e.message));
  process.exit(1);
}

async function main() {
  // loaded here, inside the guard: the film modules validate the edit when they load, and a bad edit should
  // print its one-line reason, not a stack trace
  const [{ buildCues }, { TOTAL_FRAMES, EDL, FILM }, { renderScore }] = await Promise.all([
    import('../film/src/timeline.js'),
    import('../film/src/edl.js'),
    import('./synth/score.js'),
  ]);
  const require = createRequire(import.meta.url);
  const ffmpeg = process.env.FFMPEG_PATH || require('ffmpeg-static');
  const t0 = Date.now();
  const seconds = TOTAL_FRAMES / FPS;
  const cues = buildCues();
  const stems = loadStems(FILM.stems || []);
  const { L, R, report } = renderScore(cues, seconds, stems);
  console.log(`synth: ${cues.length} cues, ${seconds.toFixed(1)} s rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s${stems.length ? ` (+ ${stems.map((s) => s.file).join(', ')})` : ''}`);
  console.log('mix:', Object.entries(report).filter(([k]) => k !== 'cues').map(([k, v]) => `${k}=${(+v).toFixed(2)}`).join('  '));
  console.log('cues:', Object.entries(report.cues).map(([k, v]) => `${k}×${v}`).join(' '));

  // ---- 24-bit PCM WAV ----
  const n = L.length, bytes = 44 + n * 6, buf = Buffer.alloc(bytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 6, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 6, 28);
  buf.writeUInt16LE(6, 32);
  buf.writeUInt16LE(24, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 6, 40);
  const q = (x) => Math.max(-8388608, Math.min(8388607, Math.round(x * 8388607)));
  for (let i = 0, o = 44; i < n; i++, o += 6) {
    buf.writeIntLE(q(L[i]), o, 3);
    buf.writeIntLE(q(R[i]), o + 3, 3);
  }
  const wav = path.join(ROOT, 'audio', 'soundtrack.wav');
  fs.mkdirSync(path.dirname(wav), { recursive: true });
  fs.writeFileSync(wav, buf);

  // ---- loudness report per scene: the only way to "listen" without ears ----
  const sections = [];
  let acc = 0;
  for (const e of EDL) {
    sections.push([e.id, acc / FPS, (acc + e.dur) / FPS, Array.isArray(e.mix) ? e.mix[0] : e.mix]);
    acc += e.dur;
  }
  console.log('scene          mix     peak    rms   corr');
  for (const s of sections) {
    const st = stats(L, R, s[1], s[2]);
    console.log(`${s[0].padEnd(13)} ${String(s[3]).padEnd(7)} ${String(st.peakDb).padStart(5)} ${String(st.rmsDb).padStart(6)}   ${st.corr}`);
  }
  const all = stats(L, R, 0, seconds);
  console.log(`ALL                    ${all.peakDb}  ${all.rmsDb}   ${all.corr}   →  ${path.relative(ROOT, wav)} (${(bytes / 1048576).toFixed(1)} MB)`);

  // ---- spectrum for the picture: 24 log-spaced bands every 2 frames ----
  const BANDS = 24, STEP = 2, FFT = 2048, frames = Math.ceil(TOTAL_FRAMES / STEP);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) mono[i] = (L[i] + R[i]) * 0.5;
  const win = new Float32Array(FFT);
  for (let i = 0; i < FFT; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT);
  const edge = (k) => 45 * (16000 / 45) ** (k / BANDS);
  const binOf = (f) => Math.min(FFT / 2 - 1, Math.round((f / SR) * FFT));
  const re = new Float32Array(FFT), im = new Float32Array(FFT);
  const env = new Uint8Array(frames * BANDS);
  const peakDb = new Float32Array(BANDS).fill(-200);
  const dB = new Float32Array(frames * BANDS);
  for (let fr = 0; fr < frames; fr++) {
    const start = fr * STEP * (SR / FPS);
    for (let i = 0; i < FFT; i++) {
      const j = start + i;
      re[i] = j < n ? mono[j] * win[i] : 0;
      im[i] = 0;
    }
    const m = fftMag(re, im);
    for (let b = 0; b < BANDS; b++) {
      let mx = 0;
      for (let k = binOf(edge(b)); k <= binOf(edge(b + 1)); k++) if (m[k] > mx) mx = m[k];
      const d = 20 * Math.log10(mx + 1e-6);
      dB[fr * BANDS + b] = d;
      if (d > peakDb[b]) peakDb[b] = d;
    }
  }
  // 36 dB of range below each band's loudest moment
  for (let i = 0; i < dB.length; i++) {
    const b = i % BANDS;
    env[i] = Math.max(0, Math.min(255, Math.round(((dB[i] - (peakDb[b] - 36)) / 36) * 255)));
  }
  const envFile = path.join(ROOT, 'film', 'src', 'generated', 'audio-env.json');
  fs.writeFileSync(envFile, JSON.stringify({ fps: FPS, step: STEP, bands: BANDS, data: Buffer.from(env).toString('base64') }));
  console.log(`spectrum → ${path.relative(ROOT, envFile)}`);

  // External tracks named in edl.js (FILM.stems): a voice-over, a licensed song. Each is 'file' or
  // { file, gainDb: 0, start: 0 }, decoded to stereo float at the project's sample rate.
  function loadStems(list) {
    return list.map((entry) => {
      const { file, gainDb = 0, start = 0 } = typeof entry === 'string' ? { file: entry } : entry;
      const src = path.resolve(ROOT, file);
      if (!fs.existsSync(src)) throw new Error(`stem not found: ${file} (FILM.stems in film/src/edl.js)`);
      const pcm = spawnSync(ffmpeg, ['-v', 'quiet', '-i', src, '-vn', '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
      if (pcm.status !== 0) throw new Error('cannot decode stem ' + file);
      const all = new Float32Array(pcm.stdout.buffer, pcm.stdout.byteOffset, pcm.stdout.byteLength >> 2);
      const count = all.length >> 1, L = new Float32Array(count), R = new Float32Array(count);
      for (let i = 0; i < count; i++) (L[i] = all[i * 2]), (R[i] = all[i * 2 + 1]);
      return { file, L, R, gain: 10 ** (gainDb / 20), at: Math.round(start * SR) };
    });
  }
}
