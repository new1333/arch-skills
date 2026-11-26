// Minimal argv parser: --key value | --key=value | --flag | positional. A bare `--` ends the options.
export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      out._.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const k = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          out[k] = next;
          i++;
        } else out[k] = true;
      }
    } else out._.push(a);
  }
  return out;
}

// "480,500,520" and/or "960:15:1080" (start:step:end) and/or "0-100" (every frame). Negative numbers are allowed.
export function parseFrames(list) {
  const out = [];
  for (const raw of list) {
    for (const tok of String(raw).split(',')) {
      const t = tok.trim();
      if (!t) continue;
      const range = /^(-?\d+)-(-?\d+)$/.exec(t);
      const step = /^(-?\d+):(\d+):(-?\d+)$/.exec(t);
      if (step) for (let f = +step[1]; f <= +step[3]; f += +step[2] || 1) out.push(f);
      else if (range) for (let f = +range[1]; f <= +range[2]; f++) out.push(f);
      else out.push(+t);
    }
  }
  return out;
}
