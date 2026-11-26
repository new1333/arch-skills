// Real source text for scenes that show the film's own code (a making-of). Text only — nothing is evaluated.
//   readDeclaration(src, name) → a top-level `function name` / `const name =` with its body
//   readSection(src, from, to) → the stretch of a file between two marker strings

// Tracks strings and bracket nesting so a `}` or `;` inside the declaration does not end it early.
export function readDeclaration(src, name) {
  const re = new RegExp(String.raw`(?:export\s+)?(?:async\s+)?(?:function\s+${name}\b|const\s+${name}\s*=)`);
  const m = re.exec(src);
  if (!m) throw new Error('cannot find ' + name);
  const start = m.index;
  let par = 0, bra = 0, str = null, i = start;
  for (; i < src.length; i++) {
    const c = src[i];
    if (str) {
      if (c.charCodeAt(0) === 92) i++;
      else if (c === str) str = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') str = c;
    else if (c === '(') par++;
    else if (c === ')') par--;
    else if (c === '{') bra++;
    else if (c === '}') {
      bra--;
      if (bra === 0 && par === 0) {
        i++;
        break;
      }
    } else if (c === ';' && par === 0 && bra === 0) {
      i++;
      break;
    }
  }
  if (i >= src.length) throw new Error('unterminated declaration ' + name);
  return src.slice(start, i).replace(/^export\s+/, '');
}

export function readSection(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('section not found: ' + from);
  return src.slice(a + from.length, b).trim();
}

// Drop the common leading indentation of every line after the first.
export function unindent(s) {
  const lines = s.split('\n');
  const body = lines.slice(1).filter((l) => l.trim());
  const ind = body.length ? Math.min(...body.map((l) => l.match(/^ */)[0].length)) : 0;
  return [lines[0], ...lines.slice(1).map((l) => l.slice(ind))].join('\n');
}
