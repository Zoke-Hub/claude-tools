// Starts the tests' browsers so that nothing of theirs stays in the temp folder (test-only, never shipped).
// Holds: which browser the tests use (a windowless one where there is one: it can't show in the Dock or the taskbar) and a test browser's own temp folder (its profile and whatever it writes to temp), deleted when the browser ends and when the script ends or is stopped; a watcher does it when the script is killed, and the next run when the watcher was killed too. Needs: node 18+; the caller's puppeteer-core; a chrome-headless-shell, Chrome, Edge, Brave or Chromium. Gives: findBrowser(), launch(puppeteer, options), end(browser), serve(open_sample.py, port).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WIN = process.platform === 'win32', NAME = /^rollcall-test-(\d+)-/, TEMP = fs.realpathSync(os.tmpdir()), IDLE = 10 * 60000;
const mine = new Map();                                  // a browser's folder -> the browser
const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/* a link inside is removed, never followed; false when it is still there after so many tries, 0.2 s apart */
const remove = (dir, tries = 1) => { for (; tries--; tries && pause(200)) try { fs.rmSync(dir, { recursive: true, force: true }); if (!fs.existsSync(dir)) return true; } catch {} return false; };

/* what a killed run left: only folders with this name, whose script has ended, that nothing wrote to for 10 minutes and nothing holds open */
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const newest = dir => fs.readdirSync(dir, { withFileTypes: true }).reduce((t, e) => { const p = path.join(dir, e.name); return Math.max(t, e.isDirectory() ? newest(p) : fs.lstatSync(p).mtimeMs); }, fs.lstatSync(dir).mtimeMs);
for (const e of fs.readdirSync(TEMP, { withFileTypes: true })) {
  const pid = e.isDirectory() && e.name.match(NAME)?.[1], dir = path.join(TEMP, e.name); if (!pid || alive(+pid)) continue;
  try { if (Date.now() - newest(dir) < IDLE) continue; const free = dir + '-old'; fs.renameSync(dir, free); remove(free); } catch {}       // Windows refuses the rename while a program has a file in it open
}

/* the one named in CHROME, then a windowless build (HyperFrames', puppeteer's or Playwright's copy, newest first), then an installed browser */
const SHELL = /^chrome-headless-shell(\.exe)?$/i, COPIES = ['.cache/hyperframes/chrome', '.cache/puppeteer', '.cache/ms-playwright', 'Library/Caches/ms-playwright', 'AppData/Local/ms-playwright'];
const INSTALLED = [['Google Chrome', 'Google/Chrome/Application/chrome.exe'], ['Microsoft Edge', 'Microsoft/Edge/Application/msedge.exe'], ['Brave Browser', 'BraveSoftware/Brave-Browser/Application/brave.exe'], ['Chromium', 'Chromium/Application/chrome.exe']];
const COMMANDS = ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable', 'brave-browser', 'chromium', 'chromium-browser'];
const shells = (dir, depth = 5) => { let all = []; try { all = fs.readdirSync(dir, { withFileTypes: true }); } catch {} return all.flatMap(e => e.isFile() ? (SHELL.test(e.name) ? [path.join(dir, e.name)] : []) : depth && e.isDirectory() ? shells(path.join(dir, e.name), depth - 1) : []); };
const version = f => (f.match(/\d+(\.\d+){2,3}/g)?.pop() || f.match(/shell-(\d+)/)?.[1] || '0').split('.').map(Number), newer = (a, b) => { const x = version(a), y = version(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; };
export function findBrowser(env = process.env, home = os.homedir()) {
  if (env.CHROME) { if (fs.existsSync(env.CHROME)) return env.CHROME; throw new Error(`CHROME names a file that isn't there: ${env.CHROME}`); }
  const shell = COPIES.flatMap(c => shells(path.join(home, c))).sort(newer)[0]; if (shell) return shell;
  const spots = [...[env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(r => INSTALLED.map(([, exe]) => path.join(r, exe))),
    ...(WIN ? [] : INSTALLED.flatMap(([app]) => ['/', home].map(r => path.join(r, 'Applications', `${app}.app`, 'Contents/MacOS', app)))), ...(WIN ? [] : (env.PATH || '').split(path.delimiter).flatMap(d => COMMANDS.map(c => path.join(d, c))))];
  const hit = spots.find(s => fs.existsSync(s)); if (hit) return hit;
  throw new Error('no browser for the tests: install Chrome, Edge, Brave or Chromium, or get a windowless copy with: npx --yes hyperframes browser ensure');
}
const EXE = findBrowser(), WINDOWLESS = SHELL.test(path.basename(EXE));

export async function launch(puppeteer, options) {
  const dir = fs.mkdtempSync(path.join(TEMP, `rollcall-test-${process.pid}-`)), tmp = path.join(dir, 'temp'); fs.mkdirSync(tmp); mine.set(dir, null); watch(dir);
  // the windowless build draws 3D in software unless told otherwise, too slow for the checks that time a moving camera
  // no component updates: Chrome hands those downloads to a Windows service, which holds the file after Chrome has closed
  const b = await puppeteer.launch({ executablePath: EXE, headless: WINDOWLESS ? 'shell' : true, pipe: true, ...options, args: ['--disable-component-update', ...(WINDOWLESS && !process.env.SOFTWARE ? ['--enable-gpu'] : []), ...(options.args || [])], userDataDir: path.join(dir, 'profile'), env: { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp } });
  mine.set(dir, b); return b;
}
const stop = b => { const p = b?.process(); if (!p || p.exitCode !== null || p.signalCode) return; if (WIN) spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore', windowsHide: true }); else p.kill('SIGKILL'); };
/* close what still runs on this very folder: a browser's helpers can outlive it and hold its files */
const helpers = dir => { const n = path.basename(dir); if (WIN) spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Get-CimInstance Win32_Process -Filter "Name='${path.basename(EXE)}'" | Where-Object { $_.CommandLine -like '*${n}*' } | ForEach-Object { taskkill /T /F /PID $_.ProcessId }`], { stdio: 'ignore', windowsHide: true }); else spawnSync('pkill', ['-9', '-f', n], { stdio: 'ignore' }); };
const clear = (dir, tries = 25) => { if (remove(dir, 5)) return true; helpers(dir); return remove(dir, tries); };
/* this same file, running beside the tests: it hears each folder's name, and when the script is gone it closes and deletes what is left of them */
let watcher = null;
function watch(dir) {
  if (!watcher) { watcher = spawn(process.execPath, [fileURLToPath(import.meta.url)], { stdio: ['pipe', 'ignore', 'ignore'], detached: true, windowsHide: true, env: { ...process.env, CHROME: EXE } }); watcher.on('error', () => {}); watcher.stdin.on('error', () => {}); watcher.unref(); }
  watcher.stdin.write(dir + '\n');
}
export async function end(b) {
  await Promise.race([b.close(), new Promise(r => setTimeout(r, 2000))]).catch(() => {}); stop(b);       // Chrome can take half a minute to close by itself
  for (const [dir, x] of mine) if (x === b) for (let i = 0; i < 10 && mine.has(dir); i++) { if (remove(dir)) mine.delete(dir); else await new Promise(r => setTimeout(r, 200)); }   // what is left goes when the script ends
}
/* the app with the sample beside it, on this computer only; it stops with this script, however that ends */
export function serve(script, port) {
  const srv = spawn(process.env.PYTHON || (WIN ? 'python' : 'python3'), [script, '--port', String(port), '--with-parent'], { stdio: ['pipe', 'ignore', 'ignore'] });
  srv.stdin.on('error', () => {}); process.on('exit', () => srv.kill()); return srv;
}
process.on('exit', () => { for (const [dir, b] of mine) { stop(b); if (!clear(dir)) console.error('could not delete ' + dir); } });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {      // the watcher
  let names = ''; for await (const part of process.stdin) names += part;                       // ends when the script does, however that happens
  for (const dir of names.split('\n')) if (NAME.test(path.basename(dir)) && path.dirname(dir) === TEMP && fs.existsSync(dir)) { helpers(dir); clear(dir, 300); }
  process.exit(0);
}
