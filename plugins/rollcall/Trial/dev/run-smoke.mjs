// Runs dev/smoke-test.js in headless Chrome and prints its PASS / FAIL lines and a total (test-only, never shipped).
// Holds: the smoke test's runner: one Chrome per group of checks, as many at once as the free memory allows, and one total. Needs: node 18+, Python 3, Google Chrome, puppeteer-core (the copy npx keeps, or set PUPPETEER_CORE). Windows and Mac. Gives: PASS / FAIL lines, SMOKE passed/all; exit 1 on any failure.
// Run: node Trial/dev/run-smoke.mjs            every group side by side (it serves the app itself, with Samples/open_sample.py on a free port)
//      node Trial/dev/run-smoke.mjs sync set   only these groups
//      node Trial/dev/run-smoke.mjs --shoot    the rehearsal instead (dev/rehearsal.js): a 150-shot shoot on several devices; groups can be named after it
//      ONE=1 (environment)                     every group in one page, one after the other, as by hand
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), WIN = process.platform === 'win32', T0 = Date.now(), secs = () => ((Date.now() - T0) / 1000).toFixed(0) + ' s';
const npx = WIN ? path.join(process.env.LOCALAPPDATA, 'npm-cache', '_npx') : path.join(os.homedir(), '.npm', '_npx');
const found = () => (fs.existsSync(npx) ? fs.readdirSync(npx) : []).map(d => path.join(npx, d, 'node_modules', 'puppeteer-core')).find(p => fs.existsSync(path.join(p, 'package.json')));
const puppeteer = createRequire(import.meta.url)(process.env.PUPPETEER_CORE || found() || 'puppeteer-core');
const chrome = process.env.CHROME || (WIN ? path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe') : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');

// the groups are read from the test itself, so a new one can't be forgotten here
const SHOOT = process.argv.includes('--shoot'), TEST = SHOOT ? 'rehearsal.js' : 'smoke-test.js';
const all = [...fs.readFileSync(path.join(HERE, TEST), 'utf8').matchAll(/^ {2}await group\('(\w+)'/gm)].map(m => m[1]), asked = process.argv.slice(2).filter(a => a !== '--shoot');
const wrong = asked.filter(g => !all.includes(g)); if (wrong.length || !all.length) { console.error('no group ' + wrong.join(', ') + '; there are: ' + all.join(', ')); process.exit(2); }
const groups = process.env.ONE ? [''] : asked.length ? asked : all;

const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const srv = spawn(process.env.PYTHON || (WIN ? 'python' : 'python3'), [path.join(HERE, '..', '..', 'Samples', 'open_sample.py'), '--port', String(port)], { stdio: 'ignore' });
const end = b => Promise.race([b.close(), new Promise(r => setTimeout(r, 2000))]).catch(() => {}).then(() => b.process()?.kill());       // Chrome can take half a minute to close by itself
const browsers = [], checks = new Map();                 // name -> its line; a check every group makes (the sample opens, no page errors) counts once, and fails if it failed anywhere
function note(name, line, group) {
  const had = checks.get(name); if (had?.startsWith('FAIL')) return;
  if (!had || line.startsWith('FAIL')) { checks.set(name, line + (line.startsWith('FAIL') && group ? ` [${group}]` : '')); console.log(`${checks.size} ${checks.get(name)}`); }
}
async function run(group) {
  // Chrome's own graphics: drawn in software (SOFTWARE=1) the 3D is too slow for the four checks that time a moving camera
  const b = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 480000, args: ['--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...(process.env.SOFTWARE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])] }); browsers.push(b);
  const page = await b.newPage(); await page.setViewport({ width: 1440, height: 900 });
  let n = 0; page.on('console', m => { const x = m.text(); if (x.startsWith('CHECK ')) { n++; note(...JSON.parse(x.slice(6)), group); } else if (process.env.TIMES && x.startsWith('-- ')) console.log(x); });
  await page.goto(SHOOT ? `http://127.0.0.1:${port}/dev/mockdb.js?group=${group}${process.env.SEED ? "&seed=" + process.env.SEED : ""}` : `http://127.0.0.1:${port}/?mock&faketrack&nosample&dev=smoke${group}${Date.now()}${group && '&group=' + group}`, { waitUntil: 'load' });
  const lines = String(await page.evaluate(async f => await eval(await (await fetch(f, { cache: 'reload' })).text()), '/dev/' + TEST)).split('\n').filter(l => /^(PASS|FAIL) /.test(l));
  if (n < 2 || n !== lines.length) throw new Error(`${n} checks heard, ${lines.length} in its list`);
  console.log(`-- ${group || 'all'}: ${lines.length} checks, ${secs()}`); await end(b);
}
let bad = 1;
try {
  for (let i = 0; i < 50 && !(await fetch(`http://127.0.0.1:${port}/`).then(r => r.ok, () => false)); i++) await new Promise(r => setTimeout(r, 100));
  // about 0.7 GB for each browser, and 2 GB left for whatever else the computer is doing; JOBS=<number> sets it by hand
  const jobs = Number(process.env.JOBS) || Math.max(1, Math.min(groups.length, Math.floor((os.freemem() / 2 ** 30 - 2) / 0.7))), todo = [...groups];
  if (jobs < groups.length) console.log(`-- ${jobs} at a time: ${(os.freemem() / 2 ** 30).toFixed(1)} GB of memory free`);
  await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) { const g = todo.shift(); await run(g).catch(e => note('group ' + g, `FAIL group ${g || 'all'} stopped: ${e.message}`, g)); } }));
  const out = [...checks.values()], fails = out.filter(l => l.startsWith('FAIL'));
  if (fails.length) console.log('\n' + fails.join('\n'));
  console.log(`SMOKE ${out.length - fails.length}/${out.length} in ${secs()}`); bad = fails.length || !out.length ? 1 : 0;
} finally { await Promise.all(browsers.map(end)); srv.kill(); }
process.exit(bad);
