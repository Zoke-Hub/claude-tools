// The temp folder of one test run: its browser profile lives there, and all of it is deleted when the run ends (passed, failed or stopped).
// A run that was killed can't do that, so each run first sweeps what an earlier one left: only folders named spine-test-*, only in this
// computer's temp folder, never through a link, and only when their run is over and nothing in them changed for 10 minutes.
// Gives: launch(puppeteer, options), a browser with its profile in there; DIR, the folder itself;
// inTemp(path), true for a path inside the temp folder.
// Used by page.mjs, learn_write.mjs and ../tools/real_run.mjs. run.sh makes one folder for the whole run (SPINE_TMP) and deletes it itself.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {CHROME, windowless} from './machine.mjs';

const TEMP = fs.realpathSync(os.tmpdir()), NAME = 'spine-test-', IDLE = 10 * 60000, browsers = [];
const gone = dir => { try { fs.rmSync(dir, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch {} };
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export const inTemp = p => { const r = path.relative(TEMP, path.resolve(p)); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };

// the newest change anywhere in a folder, and whether a run that owns it (its number is in a file named owner) is still going
function look(dir){
  let at = fs.lstatSync(dir).mtimeMs, busy = false;
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) { const x = look(p); at = Math.max(at, x.at); busy = busy || x.busy; }
      else { at = Math.max(at, fs.lstatSync(p).mtimeMs); if (e.name === 'owner' && alive(+fs.readFileSync(p, 'utf8'))) busy = true; }
    } catch {}
  }
  return {at, busy};
}
for (const e of fs.readdirSync(TEMP, {withFileTypes: true})) {
  if (!e.name.startsWith(NAME) || !e.isDirectory() || e.isSymbolicLink()) continue;
  const dir = path.join(TEMP, e.name);
  try { const x = look(dir); if (!x.busy && Date.now() - x.at > IDLE) gone(dir); } catch {}
}

const base = process.env.SPINE_TMP && inTemp(process.env.SPINE_TMP) ? process.env.SPINE_TMP : TEMP;
export const DIR = fs.mkdtempSync(path.join(base, NAME));
fs.writeFileSync(path.join(DIR, 'owner'), String(process.pid));
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(130));
process.on('exit', () => {
  for (const b of browsers) {   // still open only when the run stopped early; its files can't be deleted until it is closed
    const p = b.process(); if (!p || p.exitCode != null) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], {stdio: 'ignore', windowsHide: true}); else p.kill('SIGKILL');
  }
  gone(DIR);
});

// pipe: the browser closes by itself when this run is killed, so nothing holds its files when the next run sweeps
// always headless and always its own new profile, so the person's own browser is never opened, used or closed
export async function launch(puppeteer, o = {}){
  if (!CHROME) throw new Error('No browser found for the tests. Get a windowless one with: npx --yes hyperframes browser ensure   (or name one in CHROME)');
  const b = await puppeteer.launch({executablePath: CHROME, headless: windowless(CHROME) ? 'shell' : true, pipe: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, ...o,
    userDataDir: fs.mkdtempSync(path.join(DIR, 'profile-')), args: ['--no-first-run', ...(o.args || [])]});
  browsers.push(b); fs.appendFileSync(path.join(DIR, 'browsers'), b.process().pid + '\n');   // run.sh closes these when it is stopped
  return b;
}
