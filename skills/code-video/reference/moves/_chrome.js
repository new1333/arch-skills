// Shared chrome for the six capability scenes: index + name, a one-line caption, and the 6-step progress ticks.
import { p, e, lerp } from '../core/math.js';
import { E } from '../core/ease.js';
import { C } from '../core/color.js';
import { fillRR } from '../core/canvas.js';
import { txt, width, lineMask, ga } from '../core/text.js';
import { F } from '../core/fonts.js';

export const SKILLS = [
  ['01', '写代码', 'WRITE CODE'],
  ['02', '调试', 'DEBUG'],
  ['03', '设计', 'DESIGN'],
  ['04', '数据', 'DATA'],
  ['05', '工具', 'TOOLS'],
  ['06', '生成', 'GENERATE'],
];

// light = true flips ink/bone for the paper-coloured scenes.
export function skillChrome(ctx, f, dur, { n, caption, light = false, captionAt = dur * 0.55, margin = 160, label = 1 }) {
  const [num, zh, en] = SKILLS[n];
  const ink = light ? C.ink : C.bone;
  const soft = light ? C.ash : C.mist;
  const inn = e(f, 4, 16, E.out) * (1 - e(f, dur - 14, 12, E.in)) * label;
  if (inn > 0.002) {
    ctx.save();
    ctx.translate(0, (1 - inn) * 46);
    txt(ctx, num, margin, 104, { font: F.mono(26, 700), color: C.red, alpha: inn, ls: 1 });
    txt(ctx, zh, margin + width(ctx, F.mono(26, 700), num) + 22, 105, { font: F.zh(34, 700), color: ink, alpha: inn });
    txt(ctx, en, margin + width(ctx, F.mono(26, 700), num) + 22 + width(ctx, F.zh(34, 700), zh) + 22, 103, { font: F.mono(20, 500), color: soft, alpha: inn, ls: 3 });
    // underline that draws out of the index
    const uw = 132 * e(f, 8, 26, E.out);
    ctx.globalAlpha = ga(0.28 * inn);
    ctx.fillStyle = ink;
    ctx.fillRect(margin, 126, uw, 1.5);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  if (caption) {
    const k = e(f, captionAt, 22, E.out) * (1 - e(f, dur - 14, 12, E.in));
    lineMask(ctx, caption, margin, 1006, k, { font: F.zh(34, 500), color: ink, pad: 10 });
  }
  // progress ticks: six steps, the current one stretched and accent-coloured
  const tp = e(f, 6, 20, E.out) * (1 - e(f, dur - 12, 10, E.in));
  if (tp > 0.002) {
    const gap = 10;
    let x = 1920 - margin;
    for (let i = SKILLS.length - 1; i >= 0; i--) {
      const w = lerp(26, 58, e(f, 6, 18, E.out)) ;
      const cw = i === n ? w : 26;
      x -= cw;
      ctx.globalAlpha = ga(tp * (i === n ? 1 : i < n ? 0.55 : 0.2));
      fillRR(ctx, x, 990, cw, 5, 3, i === n ? C.red : ink);
      x -= gap;
    }
    ctx.globalAlpha = 1;
  }
}
