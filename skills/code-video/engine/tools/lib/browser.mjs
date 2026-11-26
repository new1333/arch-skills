// Headless Chrome launcher. GPU mode drives Canvas2D/WebGL on the real GPU (fast bloom + blur);
// --cpu (or FILM_CPU=1) forces software rendering, which is slower and loses the post effects.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { W, H } from '../../film/src/config.js';

const EXE = {
  win32: ['chrome-win64/chrome.exe', 'chrome-headless-shell-win64/chrome-headless-shell.exe'],
  darwin: ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'],
  linux: ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'],
};

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    process.env.LOCALAPPDATA && process.env.LOCALAPPDATA.replace(/\\/g, '/') + '/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  // a Chrome that puppeteer downloaded for some other project
  const cache = path.join(process.env.USERPROFILE || process.env.HOME || '', '.cache', 'puppeteer');
  if (fs.existsSync(cache)) {
    for (const d of ['chrome', 'chrome-headless-shell']) {
      const base = path.join(cache, d);
      if (!fs.existsSync(base)) continue;
      for (const v of fs.readdirSync(base)) {
        for (const rel of EXE[os.platform()] || []) {
          const exe = path.join(base, v, rel);
          if (fs.existsSync(exe)) return exe;
        }
      }
    }
  }
  throw new Error('Chrome or Edge not found. Set CHROME_PATH to the browser executable.');
}

export { W, H };

export async function launch({ cpu = process.env.FILM_CPU === '1', userDataDir } = {}) {
  const args = [
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--force-device-scale-factor=1',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-features=Translate,CalculateNativeWinOcclusion,MediaRouter',
    `--window-size=${W},${H}`,
    '--allow-file-access-from-files',
  ];
  if (!cpu) {
    // the GPU flags that make WebGL2 + float render targets work headless
    args.push('--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization');
    if (process.platform === 'win32') args.push('--use-angle=d3d11');
  } else args.push('--disable-gpu');
  return puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args,
    userDataDir,
    protocolTimeout: 0,
    defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
  });
}

// Collect page errors, console errors and failed/4xx requests from the moment the page exists.
export function watch(page, errors) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text() + (m.location()?.url ? '  @ ' + m.location().url + ':' + m.location().lineNumber : ''));
  });
  page.on('requestfailed', (r) => errors.push('request failed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url());
  });
}

// A page error in a few lines: the message, then only the frames inside the film's own code.
export const brief = (e) =>
  String((e && e.message) || e)
    .split('\n')
    .filter((l, i) => i === 0 || /\/film\//.test(l))
    .slice(0, 8)
    .join('\n');

// Wait for the film bootstrap. A boot error fails fast with its cause; a hang reports everything the page
// logged, instead of a bare timeout.
export async function ready(page, errors, timeout) {
  const bootError = () => page.evaluate(() => (window.__bootError ? String(window.__bootError.stack || window.__bootError) : '')).catch(() => '');
  try {
    await page.waitForFunction('window.__ready === true || !!window.__bootError', { timeout, polling: 100 });
  } catch (e) {
    throw new Error([...errors, `no ready signal within ${timeout / 1000} s`].join('\n'));
  }
  const boot = await bootError();
  if (boot) throw new Error([boot, ...errors].join('\n'));
}
