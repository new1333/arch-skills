// Font loading. Variable fonts are registered as families so Canvas2D can animate weight and width per glyph.
import { clamp } from './math.js';

const BASE = new URL('../../fonts/', import.meta.url).href;

// Every font file the film loads. tools/build-fonts.mjs subsets the same list from fonts/dl/, so a new
// typeface is one row here plus its (open-licensed) source file there.
//   src: file in fonts/dl/ · out: subset written to film/fonts/ · family: the name the F helpers use
//   weight / style: what the variable font covers, as a CSS font descriptor.
export const FONT_FILES = [
  { src: 'NotoSansSC-VF.ttf', out: 'NotoSC-subset.woff2', family: 'NotoSC', weight: '100 900' },
  { src: 'Archivo-VF.ttf', out: 'Archivo-VF.woff2', family: 'Archivo', weight: '100 900' },
  { src: 'Archivo-Italic-VF.ttf', out: 'Archivo-Italic-VF.woff2', family: 'ArchivoIt', weight: '100 900', style: 'italic' },
  { src: 'JetBrainsMono-VF.ttf', out: 'JetBrainsMono-VF.woff2', family: 'JBM', weight: '100 800' },
  { src: 'JetBrainsMono-Italic-VF.ttf', out: 'JetBrainsMono-Italic-VF.woff2', family: 'JBMI', weight: '100 800', style: 'italic' },
  { src: 'InstrumentSerif-Italic.ttf', out: 'InstrumentSerif-Italic.woff2', family: 'InstrIt', style: 'italic' },
];

// Canvas2D's fontStretch does not reach a variable font's width axis, so the axis is baked into families
// instead: `<prefix><wdth>` for every whole percent in the range at weight `wght`. F.enX() picks them.
// Set to null when the film never animates a width axis.
export const WIDTH_INSTANCES = { src: 'Archivo-VF.ttf', out: 'Archivo-VF.woff2', prefix: 'AX', wdth: [62, 125], wght: 900 };
const [WD_LO, WD_HI] = WIDTH_INSTANCES ? WIDTH_INSTANCES.wdth : [100, 100];

async function face(family, data, desc) {
  const ff = new FontFace(family, data, desc);
  await ff.load();
  document.fonts.add(ff);
}

// Font shorthands for Canvas2D. Weights are sanitised on purpose: an out-of-range or non-numeric weight makes
// the whole shorthand invalid, and the browser then silently keeps the previous font (wrong metrics, wrong glyphs).
const px = (size) => (Number.isFinite(size) && size > 0 ? +Math.min(size, 4000).toFixed(2) : 16);
const wt = (w, lo = 100, hi = 900) => (Number.isFinite(w) ? Math.round(clamp(w, lo, hi)) : 400);

export const F = {
  zh: (size, w = 400) => `${wt(w)} ${px(size)}px NotoSC`,
  en: (size, w = 700) => `${wt(w)} ${px(size)}px Archivo`,
  enIt: (size, w = 700) => `italic ${wt(w)} ${px(size)}px ArchivoIt`,
  enX: (size, wdth, w = 900) => `${wt(w)} ${px(size)}px ${WIDTH_INSTANCES.prefix}${clamp(Math.round(wdth), WD_LO, WD_HI)}`,
  mono: (size, w = 400) => `${wt(w, 100, 800)} ${px(size)}px JBM`,
  monoIt: (size, w = 400) => `italic ${wt(w, 100, 800)} ${px(size)}px JBMI`,
  serifIt: (size) => `italic 400 ${px(size)}px InstrIt`,
  monoZh: (size, w = 400) => `${wt(w, 100, 800)} ${px(size)}px JBM, NotoSC`,
  enZh: (size, w = 700) => `${wt(w)} ${px(size)}px Archivo, NotoSC`,
};

export const FONT_INFO = { zh: 'Noto Sans SC VF', en: 'Archivo VF', mono: 'JetBrains Mono VF', serif: 'Instrument Serif Italic' };

export async function loadFonts() {
  const bins = new Map();
  const bin = (name) => {
    if (!bins.has(name)) {
      bins.set(
        name,
        fetch(BASE + name).then((r) => {
          if (!r.ok) throw new Error('font ' + name + ' ' + r.status);
          return r.arrayBuffer();
        }),
      );
    }
    return bins.get(name);
  };
  const descriptor = ({ weight, style }) => ({ ...(weight ? { weight } : {}), ...(style ? { style } : {}) });
  await Promise.all(FONT_FILES.map(async (f) => face(f.family, await bin(f.out), descriptor(f))));
  if (WIDTH_INSTANCES) {
    const { out, prefix, wdth: [lo, hi], wght } = WIDTH_INSTANCES;
    const data = await bin(out);
    for (let w = lo; w <= hi; w++) await face(prefix + w, data, { weight: String(wght), variationSettings: `'wdth' ${w}, 'wght' ${wght}` });
  }
  // Warm up glyph caches so the first captured frame is not slower.
  const c = document.createElement('canvas').getContext('2d');
  for (const k of [100, 300, 500, 700, 900]) {
    c.font = F.zh(40, k);
    c.fillText('预热 0123456789', 0, 40);
  }
  c.font = F.en(40, 900);
  c.fillText('FRAME 0123456789', 0, 40);
}
