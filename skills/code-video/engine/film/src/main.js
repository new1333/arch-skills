// Entry point: load fonts and assets, build the compositor, expose a deterministic frame function.
import { loadFonts } from './core/fonts.js';
import { loadAssets } from './core/assets.js';
import * as film from './film.js';

const q = new URLSearchParams(location.search);

try {
  await loadFonts();
  await loadAssets();
  film.init();
} catch (e) {
  window.__bootError = e;
  throw e;
}
document.body.appendChild(film.output());

window.renderFrame = (f) => film.renderFrame(f);
window.frameInfo = (f) => film.info(f);
window.snapshot = (type = 'image/png', quality) => film.snapshot(type, quality);
window.grab = () => film.grab();
window.timeline = () => {
  const tl = film.timeline();
  return { total: tl.total, clips: tl.clips.map(({ id, name, en, start, end }) => ({ id, name, en, start, end })), trans: tl.trans };
};
window.renderer = film.rendererName();
window.__ready = true;

const f0 = q.get('f');
if (f0 !== null) film.renderFrame(parseFloat(f0));
