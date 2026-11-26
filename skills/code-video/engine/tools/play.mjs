// Launch the real-time preview player in your default browser.
//   node tools/play.mjs        →  http://127.0.0.1:4173/film/player.html
import { spawn } from 'node:child_process';
import { startServer } from './lib/server.mjs';

const port = +(process.env.PORT || 4173);
const server = await startServer({ port });
const url = `${server.url}/film/player.html`;
console.log(`\n  film — live preview\n  ${url}\n\n  space = play/pause · ←/→ = step a frame · shift+←/→ = step a beat · F = fullscreen\n  (Ctrl+C to stop)\n`);
if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
else if (process.platform === 'darwin') spawn('open', [url]);
else spawn('xdg-open', [url]);

process.on('SIGINT', () => process.exit(0));
setInterval(() => {}, 1 << 30);
