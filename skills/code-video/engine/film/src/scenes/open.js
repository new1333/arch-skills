// Open (4 s · mix "intro"). A prompt is typed and the answer sets itself: a headline whose glyphs put on
// weight as they land, a rule that draws out, one line of small print. The smallest complete scene —
// draw(ctx, f, env) is a pure function of f, and cues() gives every visible event its sound.
import { e, clamp } from '../core/math.js';
import { E } from '../core/ease.js';
import { C } from '../core/color.js';
import { txt, charReveal, lineMask, ga } from '../core/text.js';
import { F } from '../core/fonts.js';

const PROMPT = 'renderFrame(0)';
const HEAD = '每一帧，都是算出来的';
const SUB = '画面是帧号的纯函数 · 配乐按同一张帧号表合成';

const TYPE = 18; // first keystroke
const STEP = 7; // frames between keystrokes
const ENTER = TYPE + PROMPT.length * STEP + 6;
const HEAD_AT = ENTER + 12;
const RULE_AT = HEAD_AT + 20;
const SUB_AT = HEAD_AT + 46;

export default {
  id: 'open',
  name: '开场',
  en: 'OPEN',

  fx(f, fx) {
    fx.bloom = 0.45;
  },
  // motion-blur sub-samples: only while the headline is landing
  mb: (f) => (f >= HEAD_AT && f < HEAD_AT + 12 ? 4 : 1),

  draw(ctx, f, env) {
    const { W, H } = env;
    const U = Math.min(W, H); // the layout unit: the same scene works in any frame shape
    const mx = W * 0.1;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, W, H);

    txt(ctx, 'RENDERFRAME', W - mx, mx * 0.8, { font: F.mono(U * 0.015, 500), color: C.dim, align: 'right', ls: 4 });

    // the prompt line: typed, then dimmed once the answer starts arriving
    const typed = clamp(Math.floor((f - TYPE) / STEP) + 1, 0, PROMPT.length);
    const dim = 1 - 0.55 * e(f, ENTER, 16, E.io);
    const mono = F.mono(U * 0.026, 500);
    txt(ctx, '>', mx, H * 0.36, { font: mono, color: C.red, alpha: dim });
    const pw = txt(ctx, PROMPT.slice(0, typed), mx + U * 0.03, H * 0.36, { font: mono, color: C.bone, alpha: dim });
    // block caret: solid while typing, blinking afterwards
    const typing = f >= TYPE && f < ENTER;
    if (f >= TYPE && (typing || Math.floor(f / 16) % 2 === 0)) {
      ctx.globalAlpha = ga(dim);
      ctx.fillStyle = C.red;
      ctx.fillRect(mx + U * 0.03 + pw + 4, H * 0.36 - U * 0.022, U * 0.013, U * 0.029);
      ctx.globalAlpha = 1;
    }

    // headline: every glyph lands at full size and puts on weight as it settles (variable-font weight axis)
    charReveal(ctx, HEAD, mx, H * 0.5, {
      font: (i, k) => F.zh(U * 0.088, 100 + 800 * k),
      color: C.bone,
      f, start: HEAD_AT, dur: 26, stagger: 2.5, ease: E.out, dy: U * 0.03,
    });

    const rule = e(f, RULE_AT, 30, E.io);
    if (rule > 0) {
      ctx.globalAlpha = ga(1);
      ctx.fillStyle = C.red;
      ctx.fillRect(mx, H * 0.5 + U * 0.045, (W - 2 * mx) * rule, Math.max(2, U * 0.003));
      ctx.globalAlpha = 1;
    }
    lineMask(ctx, SUB, mx, H * 0.5 + U * 0.115, e(f, SUB_AT, 26, E.out), { font: F.zh(U * 0.026, 400), color: C.mist, pad: 8 });
  },

  cues(add) {
    for (let i = 0; i < PROMPT.length; i++) add(TYPE + i * STEP, 'key');
    add(ENTER, 'enter');
    Array.from(HEAD).forEach((_, i) => add(HEAD_AT + Math.round(i * 2.5), 'tick', { note: 50 + i * 2 }));
    add(RULE_AT, 'wave', { dur: 30 });
    add(SUB_AT, 'blip', { soft: true });
  },
};
