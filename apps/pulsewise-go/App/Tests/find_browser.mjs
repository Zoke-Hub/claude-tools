// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// Which browser draws the pages in the tests. A build that has no window comes first (chrome-headless-shell, as HyperFrames, puppeteer
// and Playwright keep it, the newest one): it never shows in the Dock or the taskbar. An installed browser is only for where there is none.
// CHROME names another. Gives: findBrowser() -> its path.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const COPIES = ['.cache/hyperframes/chrome', '.cache/puppeteer', '.cache/ms-playwright', 'Library/Caches/ms-playwright', 'AppData/Local/ms-playwright'];
const INSTALLED = [['Google Chrome', 'Google/Chrome/Application/chrome.exe'], ['Microsoft Edge', 'Microsoft/Edge/Application/msedge.exe'],
  ['Brave Browser', 'BraveSoftware/Brave-Browser/Application/brave.exe'], ['Chromium', 'Chromium/Application/chrome.exe']];
const COMMANDS = ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable', 'brave-browser', 'chromium', 'chromium-browser'];

function shellIn(folder, depth = 4) {
  let found = [];
  try { found = readdirSync(folder, { withFileTypes: true }).sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true })); } catch { return null; }
  const shell = found.find(f => f.isFile() && /^(chrome-headless-shell|headless_shell)(\.exe)?$/.test(f.name));
  if (shell) return path.join(folder, shell.name);
  for (const f of depth ? found : []) { const inside = f.isDirectory() && shellIn(path.join(folder, f.name), depth - 1); if (inside) return inside; }
  return null;
}

export function findBrowser(env = process.env, home = homedir()) {
  if (env.CHROME) { if (existsSync(env.CHROME)) return env.CHROME; throw new Error(`CHROME names a file that isn't there: ${env.CHROME}`); }
  for (const copy of COPIES) { const shell = shellIn(path.join(home, copy)); if (shell) return shell; }
  const spots = [
    ...[env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(base => INSTALLED.map(([, exe]) => path.join(base, exe))),
    ...INSTALLED.flatMap(([app]) => ['/', home].map(root => path.join(root, 'Applications', `${app}.app`, 'Contents/MacOS', app))),
    ...(env.PATH ?? '').split(path.delimiter).filter(Boolean).flatMap(folder => COMMANDS.map(name => path.join(folder, name)))
  ];
  const one = spots.find(existsSync);
  if (!one) throw new Error('No browser found for the page tests. A private copy: npx --yes hyperframes browser ensure');
  return one;
}
