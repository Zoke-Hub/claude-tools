// Where this computer keeps what the page tests need: a browser, puppeteer-core and Python (Windows and Mac).
// Set CHROME, PUPPETEER_CORE or PYTHON to use others.
// The browser: the one named in CHROME, then a windowless build (chrome-headless-shell, from HyperFrames', puppeteer's or Playwright's folder,
// newest first), then an installed Chrome, Edge, Brave or Chromium. The windowless build can't show a window, a Dock icon or a taskbar button.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WIN = process.platform === 'win32';
const npx = WIN ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'npm-cache', '_npx') : path.join(os.homedir(), '.npm', '_npx');
const inNpx = () => (fs.existsSync(npx) ? fs.readdirSync(npx) : []).map(d => path.join(npx, d, 'node_modules', 'puppeteer-core')).find(p => fs.existsSync(path.join(p, 'package.json')));

const MAC = process.platform === 'darwin', HOME = os.homedir(), LOCAL = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
const SHELL = /^(chrome-headless-shell|headless_shell)(\.exe)?$/i;
const list = d => { try { return fs.readdirSync(d); } catch { return []; } };
// version folders, newest first: "win64-158.0.8127.107" by its numbers
const newest = names => { const n = s => (s.match(/\d+(?:\.\d+)*$/) || ['0'])[0].split('.').map(Number); return [...names].sort((a, b) => { const x = n(a), y = n(b), i = x.findIndex((v, k) => v !== (y[k] || 0)); return i < 0 ? 0 : (y[i] || 0) - x[i]; }); };
// the program itself, two folders under a cache's root at most: <root>/<version>/<build>/chrome-headless-shell
const inside = root => newest(list(root)).flatMap(v => [path.join(root, v), ...list(path.join(root, v)).map(b => path.join(root, v, b))]).flatMap(d => list(d).filter(f => SHELL.test(f)).map(f => path.join(d, f)));
export function browsers(home = HOME, env = process.env){
  const cache = path.join(home, '.cache'), pw = env.PLAYWRIGHT_BROWSERS_PATH || (WIN ? path.join(env.LOCALAPPDATA || LOCAL, 'ms-playwright') : MAC ? path.join(home, 'Library', 'Caches', 'ms-playwright') : path.join(cache, 'ms-playwright'));
  const own = [path.join(cache, 'hyperframes', 'chrome'), env.PUPPETEER_CACHE_DIR || path.join(cache, 'puppeteer')].flatMap(d => inside(path.join(d, 'chrome-headless-shell')));
  const ver = f => path.basename(path.dirname(path.dirname(f)));   // both folders together, so the newest wins wherever it is
  const shells = [...newest([...new Set(own.map(ver))]).flatMap(v => own.filter(f => ver(f) === v)),
    ...newest(list(pw).filter(d => /headless_shell/i.test(d))).flatMap(d => inside(pw).filter(f => f.startsWith(path.join(pw, d) + path.sep)))];
  const APPS = [['Google', 'Chrome', 'Google Chrome', 'chrome.exe'], ['Microsoft', 'Edge', 'Microsoft Edge', 'msedge.exe'], ['BraveSoftware', 'Brave-Browser', 'Brave Browser', 'brave.exe'], ['', 'Chromium', 'Chromium', 'chrome.exe']];
  const installed = WIN ? APPS.flatMap(([maker, app, , exe]) => [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, maker, app, 'Application', exe)))
    : MAC ? APPS.flatMap(([, , name]) => ['/Applications', path.join(home, 'Applications')].map(d => path.join(d, name + '.app', 'Contents', 'MacOS', name)))
    : ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'brave-browser', 'chromium', 'chromium-browser'].map(n => '/usr/bin/' + n);
  return [env.CHROME, ...shells, ...installed.filter(f => fs.existsSync(f))].filter(Boolean);
}
export const CHROME = browsers()[0] || '';
export const windowless = f => SHELL.test(path.basename(f));
export const PUPPETEER = process.env.PUPPETEER_CORE || inNpx() || 'puppeteer-core';
export const PYTHON = process.env.PYTHON || (WIN ? 'python' : 'python3');
