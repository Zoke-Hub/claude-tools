// Spine tests for learn.js (its reading and analysis, without the UI) and the Write screen's checks (the whole page, with a stand-in Claude that answers checks).
// Needs: node 18+, python3, Google Chrome, puppeteer-core (as page.mjs). Gives: one "PASS n/total" line per group and "LEARN+WRITE passed/total"; exit 1 on any failure.
// Run: node tests/learn_write.mjs   (serves app/ itself on port 8776, so it can run beside run.sh)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const groups = [];
let cur = null;
const group = name => { cur = {name, pass: 0, fail: []}; groups.push(cur); };
const ok = (cond, label) => { if (cond) cur.pass++; else cur.fail.push(label); };

/* ---------- learn.js: the readers and the analysis ---------- */
group('learn reading');
{
  const noop = () => {};
  const win = {console, setTimeout, clearTimeout, Promise, navigator: {}, document: {addEventListener: noop, querySelector: () => null, querySelectorAll: () => []}};
  win.window = win;
  vm.createContext(win);
  for (const f of ['measure.js', 'learn-read.js', 'learn.js']) vm.runInContext(fs.readFileSync(path.join(APP, f), 'utf8'), win, {filename: f});
  const parseCSV = t => t.trim().split(/\r?\n/).map(l => l.split(','));
  win.SpineLearn.init({parseCSV, langOf: () => 'English', channel: () => null});
  const T = win.SpineLearn._t;

  const srt = '1\n00:00:01,000 --> 00:00:03,500\nHello <i>there</i>\n\n2\n00:00:04,000 --> 00:00:06,250\nSecond line\nwraps here\n';
  const a = T.readTranscript('My video [abcdefghijk].srt', srt);
  ok(a.timed && a.cues.length === 2 && a.cues[0].text === 'Hello there' && a.cues[1].text === 'Second line wraps here', 'a timed transcript reads its cues, tags stripped, lines joined');
  ok(Math.abs(a.dur - 6.25) < 1e-9 && a.cues[0].s === 1, 'cue times and the duration come from the timings');
  ok(T.readTranscript('how-to-cook.srt', srt).id === '' && T.readTranscript('dQw4w9WgXcQ.srt', srt).id === 'dQw4w9WgXcQ', 'a hyphenated name isn\'t taken for a video id');
  const b = T.readTranscript('plain.txt', 'One thing. Then another!\nAnd a third?');
  ok(!b.timed && b.cues.length === 3 && b.dur === 0, 'plain text becomes one untimed cue per sentence');

  const curve = 'Video position (%),Absolute audience retention (%)\n' + Array.from({length: 21}, (_, i) => `${i * 5},${100 - i * 2}`).join('\n');
  const c = T.readRetentionText('clip.csv', curve);
  ok(c.length === 1 && c[0].pos === 'pct' && c[0].curve.length === 21 && c[0].curve[20][0] === 100, 'a Studio curve CSV reads as one curve by percentage');
  const content = 'Content,Video title,Duration,Average view duration,Average percentage viewed (%)\nabc,First video,600,240,40\nTotal,,,,\n';
  const d = T.readRetentionText('table.csv', content);
  ok(d.length === 1 && d[0].id === 'abc' && d[0].dur === 600 && d[0].avg === 40, 'the Studio Content table gives each video its duration and average, without the Total row');
  const pasted = T.readRetentionText('answer.txt', 'SPINE-CURVE-RESULT v1 vid123\nAVG | 41\nDROP | 1:05 | 2.5\n');
  ok(pasted.length === 1 && pasted[0].avg === 41 && pasted[0].drops.length === 1 && pasted[0].drops[0].t === 65, 'a pasted curve answer keeps its average and its drops');

  group('learn analysis');
  // a smooth slope with one cliff at 50 % of a 200 s video
  const pts = Array.from({length: 101}, (_, i) => [i, 100 - i * 0.3 - (i >= 50 ? 15 : 0)]);
  const drops = T.findDrops(pts, 'pct', 200);
  ok(drops.length >= 1 && drops.some(x => Math.abs(x.t - 100) < 8), 'a drop steeper than the usual slope is found where it happens');
  ok(T.findDrops(Array.from({length: 101}, (_, i) => [i, 100 - i * 0.3]), 'pct', 200).length === 0, 'an even slope has no drops');
  const tr = [T.readTranscript('Why the river moved.srt', '1\n00:00:01,000 --> 00:00:05,000\nthe old bridge stood alone over the brown water every single morning\n')];
  const scrub = T.scrubber(tr, [{title: 'Why the river moved'}]);
  ok(scrub('Open on one person. It cost 40 crore.') === 'Open on one person.', 'the scrubber cuts a sentence with a figure');
  ok(scrub('Keep it short. The old bridge stood alone over the brown water.') === 'Keep it short.', 'the scrubber cuts a run of the transcripts\' own words');
  ok(scrub('Name why the river moved early.') === '', 'the scrubber cuts a video\'s title');
  const sp = T.splitX([{vpd: 1}, {vpd: 9}, {vpd: 5}, {vpd: 3}, {vpd: 7}]);
  ok(sp.top.map(v => v.vpd).join() === '9,7' && sp.bottom.map(v => v.vpd).join() === '3,1', 'popular against less popular by views per day, the middle one left out');
  const sg = T.splitX([{vpd: 1, group: 'bottom'}, {vpd: 0, group: 'top'}]);
  ok(sg.top.length === 1 && sg.top[0].group === 'top', 'the fetcher\'s own groups win over views per day');
}

/* ---------- the Write screen's checks, in the page ---------- */
const require = createRequire(import.meta.url);
import {PUPPETEER, PYTHON} from './machine.mjs';
import {launch} from './temp.mjs';
const puppeteer = require(PUPPETEER);
const PORT = 8776;
const srv = spawn(PYTHON, [path.join(APP, '..', 'tests', 'serve.py'), String(PORT)], {stdio: 'ignore', windowsHide: true});
process.on('exit', () => srv.kill());
await new Promise(r => setTimeout(r, 800));
const browser = await launch(puppeteer);
try {
  const page = await browser.newPage();
  await page.setViewport({width: 1440, height: 900});
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  // claude.ai faked: no saving; Claude answers a part check with what window.__judge holds, anything else with []
  await page.evaluateOnNewDocument(() => {
    window.__asked = [];
    window.__judge = () => [];
    const answer = i => { const s = typeof i === 'string' ? i : JSON.stringify(i); window.__asked.push(s); return /Job: check one part of the script/.test(s) ? window.__judge(s) : []; };
    const sample = Object.assign(async i => ({text: JSON.stringify(answer(i)), modelApplied: 'stand-in'}), {json: async i => answer(i)});
    window.claude = {use: async n => n === 'sample' ? sample : null};
  });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, {waitUntil: 'networkidle0'});
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // open the long-form sample at Write (it opens on part 2, whose checks the panel shows)
  await page.addScriptTag({content: fs.readFileSync(path.join(APP, '..', 'samples', 'sample.js'), 'utf8')});   // the sample is kept outside the app
  await ev(() => openSample('long', 'write'));
  await wait(600);

  group('Write checks');
  const base = await ev(() => ({on: !!window.SpineWrite, parts: [...document.querySelectorAll('[data-ck]')].length}));
  ok(base.on, 'the Write module is mounted');
  // what Claude will say about part 2: one real problem, one under a rule that doesn't exist, one quoting words the part doesn't hold, and a claim to check
  const run = async (id, judge) => {
    await ev((id, j) => {
      window.__judge = s => { const rule = (s.match(/"rule":"([^"]+)"/) || [])[1]; const q = window.__quoteFor(s); return new Function('rule', 'q', 'return ' + j)(rule, q); };
      window.__quoteFor = s => { const m = s.match(/The part's text[^\n]*\n"*\n?\[\d+\]\s*\(\d+ words?\)\s*([^\n]+)/); return m ? m[1].trim() : ''; };
      window.__done = null; window.__started = SpineWrite.checkPart(id, {done: ok => { window.__done = ok === false ? 'no' : 'yes'; }});
    }, id, judge);
    for (let i = 0; i < 40; i++) { await wait(100); if (await ev(() => window.__done || !document.querySelector('[data-cstop], .working'))) break; }
    await wait(300);
    return ev(() => ({started: window.__started, asked: window.__asked.filter(s => /Job: check one part of the script/.test(s)).length,
      cards: [...document.querySelectorAll('#wRail [data-ck][data-flip]')].map(c => ({k: c.dataset.ck, text: c.innerText}))}));
  };
  const J1 = `[{rule, quote:q, why:'It buries the point.', kind:'wording', now:'STAND-IN REWRITE', how:'Shorter.'},
    {rule:'NO-SUCH-RULE-99', quote:q, why:'x', kind:'wording', now:'GHOST RULE', how:'x'},
    {rule, quote:'words this part never says at all', why:'x', kind:'wording', now:'GHOST QUOTE', how:'x'}]`;
  const first = await run(2, J1);
  if (process.env.LW_DEBUG) console.log(await ev(() => { const s = window.__asked.filter(x => /Job: check one part/.test(x)).pop() || '';
    return JSON.stringify({rule: (s.match(/"rule":"([^"]+)"/) || [])[1], q: window.__quoteFor(s), tail: s.slice(s.indexOf("The part's text")).slice(0, 400)}, null, 1); }), JSON.stringify(first.cards).slice(0, 600));
  ok(first.started === true, 'a part with words can be checked');
  ok(first.asked >= 1, 'the check asks Claude with the part\'s rules');
  const all1 = first.cards.map(c => c.text).join('\n');
  ok(/It buries the point\./.test(all1), 'Claude\'s problem shows as a check card with its reason');
  ok(!/GHOST RULE/.test(all1), 'an answer naming a rule that isn\'t there is dropped');
  ok(!/GHOST QUOTE/.test(all1), 'an answer quoting words the part doesn\'t hold is dropped');
  const n1 = first.cards.filter(c => /It buries the point\./.test(c.text)).length;
  const again = await run(2, J1);
  ok(again.cards.filter(c => /It buries the point\./.test(c.text)).length === n1, 'checking again doesn\'t stack the same open problem twice');
  const fact = await run(2, `[{rule, quote:q, why:'Stated as settled with no source.', kind:'fact', now:'SHOULD NOT SHOW', how:'x'}]`);
  ok(!/SHOULD NOT SHOW|Stated as settled with no source/.test(fact.cards.map(c => c.text).join('\n')), 'a claim without a source is no check: it goes to Facts');
  const empty = await ev(() => SpineWrite.checkPart(9999));
  ok(empty === false, 'a part that isn\'t there isn\'t checked');
  // Reject takes a card out of the open list
  const before = await ev(() => document.querySelectorAll('#wRail [data-ck]:not(.done) [data-cact="rej"], #wRail [data-ck] button[data-cact="rej"]').length);
  await ev(() => { const b = document.querySelector('#wRail [data-ck] button[data-cact="rej"]'); if (b) b.click(); });
  await wait(500);
  const after = await ev(() => document.querySelectorAll('#wRail [data-ck] button[data-cact="rej"]').length);
  ok(before > 0 && after < before, 'Reject closes the check');

  group('Write after b50');
  // seven full-run checks, six of them already accepted: accepting one more leaves the last open one in the panel
  const kept = await ev(async () => {
    window.__judge = () => []; const d = DRAFT[2], q = SM.sentences(textOf(d.t))[0]; wSel = 2;
    const c = (k, x) => ({k, c: 'g', t: 'Check ' + k, why: '', here: '', tag: '', ev: '', quote: '', now: '', how: '', opts: [], note: '', fact: 0, rule: '', run: 'R1', ...x});
    d.runs = [{id: 'R1', at: 1, kind: 'full'}, ...[2, 3, 4, 5, 6, 7].map(i => ({id: 'F' + i, at: i, kind: 'focus'}))];
    d.checks = [c('901', {}), c('902', {quote: q, opts: [{now: 'A new line.', how: ''}]})]; SpineWrite.draw();
    document.querySelector('[data-cact="acc"][data-ck="L:902"]').click(); await new Promise(r => setTimeout(r, 500));
    return {acc: !!done['902'], runs: d.runs.length, open: d.checks.some(x => x.k === '901'), shown: !!document.querySelector('.ck[data-ck="L:901"]')};
  });
  ok(kept.acc && kept.runs === 8 && kept.open && kept.shown, 'checks still open stay after many accepted changes: ' + JSON.stringify(kept));
  const note = await ev(() => { const d = DRAFT[2], q = SM.sentences(textOf(d.t))[1]; d.checks = [{k: '903', c: 'a', t: 'Runs', why: '', here: '', tag: '', ev: '', quote: q, now: '', how: '', opts: [], note: 'No fix found that passes; edit by hand.', fact: 0, measured: 1, rule: 'H-WD-01', run: 'R1'}];
    SpineWrite.draw(); const t = document.querySelector('.ck[data-ck="L:903"]').innerText; return /No fix found/.test(t) && /Suggest a fix/.test(t); });
  ok(note, 'a measured check says when no fix was found');
  const flip = await ev(() => { const d = DRAFT[2], q = SM.sentences(textOf(d.t))[1], f = {id: 'zf', part: 2, plat: '', quote: q, claim: q, note: '', source: '', status: 'true'}; FACTS.push(f);
    d.checks = [{k: '904', c: 'r', t: 'Fact', why: '', here: '', tag: '', ev: '', quote: q, now: '', how: '', opts: [], note: '', fact: 1, rule: '', run: 'R1'}]; SpineWrite.draw(); const a = !!done['904'];
    f.status = 'false'; SpineWrite.draw(); const b = !!done['904']; FACTS.splice(FACTS.indexOf(f), 1); d.checks = []; SpineWrite.draw(); return {a, b}; });
  ok(flip.a && !flip.b, 'a claim found true, then false, opens its check again');
  const disc = await ev(async () => { const pt = ptsOf(oOf(2))[0], from = window.__asked.length; DISC.wd.send('Make it warmer'); await new Promise(r => setTimeout(r, 300));
    const one = window.__asked.slice(from).join('\n'); SpineWrite._ui.scopeAll = true; DISC.wd.send('Does it hold together?'); await new Promise(r => setTimeout(r, 300));
    const all = window.__asked[window.__asked.length - 1]; SpineWrite._ui.scopeAll = false; return {pt: !!pt && one.includes(pt) && !/none agreed/.test(one), all: /talk the whole script through/.test(all)}; });
  ok(disc.pt && disc.all, 'Discuss gets the part\'s agreed outline, and the whole script as a whole: ' + JSON.stringify(disc));
  const hand = await ev(async () => { NEWCH.tm = {name: 'M', yt: '', form: 'long', kind: 'learned'};
    const give = async (attr, files) => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.setAttribute(attr, 'tm'); const dt = new DataTransfer(); files.forEach(([n, t]) => dt.items.add(new File([t], n))); i.files = dt.files; document.body.append(i); i.dispatchEvent(new Event('change', {bubbles: true})); await new Promise(r => setTimeout(r, 200)); i.remove(); };
    await give('data-lman', [['mine.txt', 'One line. Two lines.']]); await give('data-lzip', [['bad.zip', 'not a zip']]); await new Promise(r => setTimeout(r, 1200));
    const h = SpineLearn.cardHTML('tm'); delete NEWCH.tm; return h.includes('mine.txt'); });
  ok(hand, 'a zip that can\'t be read doesn\'t clear the transcripts added by hand');

  group('Write after b51');
  const past = await ev(async () => { const keep = START.input; START.input = 'Notes: 42% of graduates are employable.'; const from = window.__asked.length;
    SpineWrite.checkPart(2); await LONG().draftPart({brief: briefFor(), parts: partsFor(), partIndex: 1, outlines: [], channel: chan(), rules: []}).catch(() => {}); START.input = keep;
    return window.__asked.slice(from).some(s => /Job: write part 2/.test(s) && s.includes('42% of graduates are employable')); });
  const eight = await ev(async () => { const o = oOf(2), was = o.pts, real = LONG().outline; LONG().outline = async () => ({pts: Array.from({length: 8}, (_, i) => 'point ' + (i + 1)), notes: []});
    outlineCall(2, null); for (let i = 0; i < 30 && o.pts === was; i++) await new Promise(r => setTimeout(r, 100)); LONG().outline = real; const n = o.pts.length; o.pts = was; return n; });
  ok(eight === 8, 'a long part keeps all eight outline points on the page: ' + eight);
  ok(past, 'the page hands what was pasted on Start to the job that writes a part');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}

let pass = 0, total = 0;
for (const g of groups) {
  const n = g.pass + g.fail.length; pass += g.pass; total += n;
  console.log(`${g.fail.length ? 'FAIL' : 'PASS'} ${g.pass}/${n} ${g.name}`);
  g.fail.forEach(f => console.log('   x ' + f));
}
console.log(`LEARN+WRITE ${pass}/${total}`);
process.exit(pass === total ? 0 : 1);
