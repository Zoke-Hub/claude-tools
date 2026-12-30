// Starts the tests' browsers so that nothing of theirs stays in the temp folder (test-only, never shipped).
// Holds: a test browser's own temp folder (its profile and whatever it writes to temp), deleted when the browser ends, when the script ends or is stopped, and, after a run that was killed, by the next one. Needs: node 18+; the caller's puppeteer-core. Gives: launch(puppeteer, options), end(browser), serve(open_sample.py, port).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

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

export async function launch(puppeteer, options) {
  const dir = fs.mkdtempSync(path.join(TEMP, `rollcall-test-${process.pid}-`)), tmp = path.join(dir, 'temp'); fs.mkdirSync(tmp); mine.set(dir, null);
  // pipe: a browser whose script was killed closes by itself
  // no component updates: Chrome hands those downloads to a Windows service, which holds the file after Chrome has closed
  const b = await puppeteer.launch({ headless: true, pipe: true, ...options, args: ['--disable-component-update', ...(options.args || [])], userDataDir: path.join(dir, 'profile'), env: { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp } });
  mine.set(dir, b); return b;
}
const stop = b => { const p = b?.process(); if (!p || p.exitCode !== null || p.signalCode) return; if (WIN) spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore', windowsHide: true }); else p.kill('SIGKILL'); };
/* Chrome's helpers can outlive it and hold its files: close those that name this very folder */
const helpers = dir => { if (WIN) spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(dir)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore', windowsHide: true }); };
export async function end(b) {
  await Promise.race([b.close(), new Promise(r => setTimeout(r, 2000))]).catch(() => {}); stop(b);       // Chrome can take half a minute to close by itself
  for (const [dir, x] of mine) if (x === b) for (let i = 0; i < 10 && mine.has(dir); i++) { if (remove(dir)) mine.delete(dir); else await new Promise(r => setTimeout(r, 200)); }   // what is left goes when the script ends
}
/* the app with the sample beside it, on this computer only; it stops with this script, however that ends */
export function serve(script, port) {
  const srv = spawn(process.env.PYTHON || (WIN ? 'python' : 'python3'), [script, '--port', String(port), '--with-parent'], { stdio: ['pipe', 'ignore', 'ignore'] });
  srv.stdin.on('error', () => {}); process.on('exit', () => srv.kill()); return srv;
}
process.on('exit', () => { for (const [dir, b] of mine) { stop(b); if (!remove(dir, 5)) { helpers(dir); if (!remove(dir, 25)) console.error('could not delete ' + dir); } } });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));
