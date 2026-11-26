// Project assets — still images and imported footage — loaded once at boot so draw() can use them synchronously.
// assets/manifest.json lists them, with paths relative to assets/:
//   { "images": { "logo": "logo.svg", "photo": "photo.png" }, "sequences": { "demo": "demo/" } }
// A sequence folder is written by tools/import.mjs (index.json + numbered frames), so footage plays as frames
// instead of through a <video> element, which cannot be seeked deterministically in a headless capture.
const BASE = new URL('../../../assets/', import.meta.url).href;
const images = new Map();
const sequences = new Map();

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'sync'; // drawImage() of a not-yet-decoded frame must not come back empty
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('cannot load asset ' + url));
    im.src = url;
  });
const json = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('cannot load ' + url + ' (' + r.status + ')');
  return r.json();
};
const slash = (dir) => (dir.endsWith('/') ? dir : dir + '/');

export async function loadAssets() {
  const manifest = await json(BASE + 'manifest.json');
  await Promise.all([
    ...Object.entries(manifest.images || {}).map(async ([name, file]) => images.set(name, await loadImage(BASE + file))),
    ...Object.entries(manifest.sequences || {}).map(async ([name, dir]) => {
      const info = await json(BASE + slash(dir) + 'index.json');
      const frames = await Promise.all(info.files.map((file) => loadImage(BASE + slash(dir) + file)));
      sequences.set(name, { frames, fps: info.fps, width: info.width, height: info.height });
    }),
  ]);
}

// A loaded still image.
export const image = (name) => {
  const im = images.get(name);
  if (!im) throw new Error('unknown image asset "' + name + '" — list it under "images" in assets/manifest.json');
  return im;
};

// Imported footage: { frames, fps, width, height, at(seconds) → the frame to show }. `at` clamps and loops by default.
export const sequence = (name) => {
  const s = sequences.get(name);
  if (!s) throw new Error('unknown sequence "' + name + '" — import it with tools/import.mjs');
  return {
    ...s,
    at: (t, loop = true) => {
      const i = Math.floor(t * s.fps);
      return s.frames[loop ? ((i % s.frames.length) + s.frames.length) % s.frames.length : Math.max(0, Math.min(s.frames.length - 1, i))];
    },
  };
};
