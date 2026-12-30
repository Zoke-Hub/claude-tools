// Writes whole scripts through Spine's own page with real Claude. Each question the page asks is put in a folder; whoever answers (a Claude agent) puts the answer beside it.
// Run: node tools/real_run.mjs <topics.json> <out folder> <bridge folder> <id> [<id> ...]     (one browser page per script, all at once)
//   bridge/<id>/NNN.ask.txt   the prompt, first line "tier: ...";   bridge/<id>/NNN.answer.txt   the answer;   bridge/<id>/DONE   when the script is finished
// Both folders are kept: the questions and answers exist nowhere else, so give a folder in the project, never one in temp.
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {PUPPETEER, PYTHON} from '../tests/machine.mjs';
import {launch, inTemp} from '../tests/temp.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [topics, out, bridge, ...ids] = process.argv.slice(2);
const jobs = JSON.parse(fs.readFileSync(topics, 'utf8')).jobs.filter(j => ids.includes(j.id));
if ([out, bridge].some(inTemp)) throw new Error('the out and bridge folders are kept: give folders in the project, not in the temp folder');
if (!jobs.length || jobs.length !== ids.length) throw new Error('unknown id');
const PORT = +process.env.PORT || 8790, puppeteer = createRequire(import.meta.url)(PUPPETEER), sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = spawn(PYTHON, [path.join(HERE, '..', 'tests', 'serve.py'), String(PORT)], {stdio: 'ignore', windowsHide: true});
process.on('exit', () => srv.kill());
await sleep(800);
const browser = await launch(puppeteer, {protocolTimeout: 0, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
fs.mkdirSync(out, {recursive: true});
async function one(job){
  const dir = path.join(bridge, job.id); fs.mkdirSync(dir, {recursive: true}); let n = 0;
  const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({width: 1440, height: 900});
  const errors = []; page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.exposeFunction('__bridge', async (text, tier) => {
    const k = String(++n).padStart(3, '0'), a = path.join(dir, k + '.answer.txt');
    fs.writeFileSync(path.join(dir, k + '.tmp'), `tier: ${tier}\n${text}`); fs.renameSync(path.join(dir, k + '.tmp'), path.join(dir, k + '.ask.txt'));
    while (!fs.existsSync(a)) await sleep(300);
    await sleep(150); return fs.readFileSync(a, 'utf8');
  });
  await page.exposeFunction('__note', x => console.log(job.id, x));
  await page.evaluateOnNewDocument(() => {
    const text = i => typeof i === 'string' ? i : i.map(m => `[${m.role}]\n${m.content}`).join('\n\n');
    const sample = Object.assign(async (i, o = {}) => ({text: await window.__bridge(text(i), o.modelTier || 'default'), modelApplied: 'agent'}), {
      json: async (i, o = {}) => { const t = await window.__bridge(text(i), o.modelTier || 'default'), v = window.SpineCore.parseJSON(t); if (v === undefined) throw Object.assign(new Error('bad json'), {code: 'bad_json'}); return v; }});
    window.claude = {use: async n => n === 'sample' ? sample : null};
  });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, {waitUntil: 'networkidle0'});
  await page.addScriptTag({content: fs.readFileSync(path.join(HERE, 'real_run_driver.js'), 'utf8')});
  const r = await page.evaluate(j => window.realRun(j, window.__note).catch(e => ({error: String(e && e.stack || e)})), job);
  fs.writeFileSync(path.join(out, job.id + '.json'), JSON.stringify({job, asks: n, pageErrors: errors, ...r}, null, 1));
  fs.writeFileSync(path.join(dir, 'DONE'), ''); console.log(job.id, r.error ? 'ERROR ' + r.error : 'done', n, 'asks');
}
await Promise.all(jobs.map(j => one(j).catch(e => console.log(j.id, 'ERROR', e))));
await browser.close(); srv.kill();
