// Tiny syntax highlighter for the code shown on screen.
import { C } from './color.js';
import { txt } from './text.js';

export const SYNTAX = { com: C.dim, kw: C.red, fn: C.sky, num: C.gold, id: C.bone, pun: C.mist };
const RULES = [
  [/^\/\/.*$/, 'com'],
  [/^(export|const|let|function|return|import|from|if|else|new|await|async|for|of)\b/, 'kw'],
  [/^\d+(\.\d+)?/, 'num'],
  [/^[A-Za-z_$][\w$]*(?=\s*\()/, 'fn'],
  [/^[A-Za-z_$][\w$]*/, 'id'],
  [/^[^\sA-Za-z_$\d]+/, 'pun'],
  [/^\s+/, 'id'],
];
const CACHE = new Map();
export function tokenize(line) {
  let out = CACHE.get(line);
  if (out) return out;
  out = [];
  let s = line;
  while (s.length) {
    const [m, c] = RULES.map(([re, type]) => [re.exec(s), type]).find(([m]) => m);
    out.push({ s: m[0], c });
    s = s.slice(m[0].length);
  }
  CACHE.set(line, out);
  return out;
}

// Draw the first `n` characters of a line at (x, baseline); returns the x after the last glyph.
export function typedCode(ctx, line, n, x, y, font) {
  let left = n;
  for (const tk of tokenize(line)) {
    if (left <= 0) break;
    const s = tk.s.slice(0, left);
    x += txt(ctx, s, x, y, { font, color: SYNTAX[tk.c] });
    left -= s.length;
  }
  return x;
}
