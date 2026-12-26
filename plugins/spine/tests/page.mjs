// Spine page tests: the whole page headless in Chrome, with a stand-in for claude.ai's capabilities (saving in memory, no real Claude).
// Needs: Google Chrome, puppeteer-core (found by machine.mjs), the app served at SPINE_URL (run.sh does both).
// Gives: one "PASS n/total" line per group and "PAGE passed/total"; with --shots <dir>, screenshots of the main screens in dark and light.
import path from 'node:path';
import fs from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
import {CHROME, PUPPETEER} from './machine.mjs';
const puppeteer = require(PUPPETEER);
const URL = process.env.SPINE_URL || 'http://127.0.0.1:8775/index.html';
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;

// claude.ai's capabilities, faked: an in-memory database, a user id, downloads; Claude answers {} (no real writing)
const STANDIN = () => {
  const docs = new Map();
  const col = p => ({
    doc: id => ({
      get: async () => { const v = docs.get(p + '/' + id); return {id, exists: !!v, data: () => v}; },
      set: async v => { docs.set(p + '/' + id, JSON.parse(JSON.stringify(v))); },
      delete: async () => { docs.delete(p + '/' + id); },
    }),
    get: async () => ({docs: [...docs].filter(([k]) => k.slice(0, k.lastIndexOf('/')) === p).map(([k, v]) => ({id: k.split('/').pop(), exists: true, data: () => v}))}),
    where: (f, op, val) => ({get: async () => ({docs: [...docs].filter(([k, v]) => k.slice(0, k.lastIndexOf('/')) === p && v[f] === val).map(([k, v]) => ({id: k.split('/').pop(), exists: true, data: () => v}))})}),
  });
  window.__docs = docs;
  window.__asked = [];
  const sample = Object.assign(async i => { window.__asked.push(i); return {text: '{}', modelApplied: 'stand-in'}; }, {json: async i => { window.__asked.push(i); return {}; }});
  const caps = {sample, db: {collection: col}, user: {id: async () => 'tester'}, downloads: {save: async () => true}};
  window.claude = {use: async n => caps[n] || null};
};

const groups = [];
let cur = null;
const group = name => { cur = {name, pass: 0, fail: []}; groups.push(cur); };
const ok = (cond, label) => { if (cond) cur.pass++; else cur.fail.push(label); };

const browser = await puppeteer.launch({executablePath: CHROME, headless: true, args: ['--no-first-run']});
const page = await browser.newPage();
await page.setViewport({width: 1440, height: 900});
const errors = [];
page.on('pageerror', e => errors.push(String(e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.evaluateOnNewDocument(STANDIN);
const missing = [];   // a page file (app-*.js, *.css) that didn't load: the console filter above hides a 404, so it is caught here
page.on('response', r => { if (r.status() >= 400 && /\.(js|css)(\?|$)/.test(r.url())) missing.push(r.url().split('/').pop()); });
// since b44 the page's own code is in area files (app-*.js) loaded in order as plain scripts, so its names share the page's global scope
// and page.evaluate reaches them as they are. A build before b44 (index_bNN.html) kept them in one block ({ ... }): its test copy drops the block.
await page.setRequestInterception(true);
page.on('request', async req => {
  if (!/\/index_b\d+\.html(\?|$)/.test(req.url())) return req.continue();
  const html = await (await fetch(req.url())).text();
  const open = '<script>\n{\nconst APP', close = '\n}\n</script>\n';
  if (!html.includes(open) || !html.includes(close)) return req.continue();
  req.respond({status: 200, contentType: 'text/html', body: html.replace(open, '<script>\nconst APP').replace(close, '\n</script>\n')});
});
await page.goto(URL, {waitUntil: 'networkidle0'});
const ev = (f, ...a) => page.evaluate(f, ...a);
const wait = ms => new Promise(r => setTimeout(r, ms));
const visible = scr => ev(s => { const el = document.querySelector(`[data-screen="${s}"]`); return !!el && !el.hidden && el.innerText.trim().length > 0; }, scr);

/* ---------- A: start-up ---------- */
group('A start-up');
await wait(400);
ok(await visible('home'), 'home shows');
ok(await ev(() => SAVING === true), 'saving found through the stand-in');
ok(await ev(async () => { const R = await loadRules(); return !R.failed && R.rules.length > 40; }), 'rule pack loads');
ok(await ev(() => !!(window.SpineCore && window.SpineMeasure && window.SpineExport && window.SpineLong && window.SpineShorts && window.SpineWrite && window.SpineFinal && window.SpineLearn)), 'every module loaded');
ok(missing.length === 0 && await ev(() => [...document.scripts].filter(s => /app-/.test(s.src)).length) === 12, 'every page file loads: ' + missing.join(', '));
ok(errors.length === 0, 'no script errors at start: ' + errors.join(' | '));

ok(await ev(() => SAMPLE === null && !DEMO && !/sample/i.test(document.querySelector('[data-screen="home"]').innerText)), 'the app offers no sample');
ok(await ev(() => !document.querySelector('[data-samples], [data-sample], #sampleX')), 'no sample controls on the page');
// the sample lives in ../samples/ (opened only when asked for): laid over the page here to walk every stage with real content
const SAMPLEJS = fs.readFileSync(new globalThis.URL('../samples/sample.js', import.meta.url), 'utf8');
await page.addScriptTag({content: SAMPLEJS + '\nwindow.__sample = SAMPLE;'});
const sample = on => ev(on => { SAMPLE = on ? window.__sample : null; }, on);

// the channel the tests write for: the built-in one (app/channel-own.js), or, in an edition without it, an added channel in its place
const own = await ev(() => { if (!OWN){ NEWCH.tc = {name: 'Test channel'}; CHANNELS.tc = 'Test channel'; } window.TCH = OWN ? OWNK : 'tc'; return !!OWN; });
const CH = await ev(() => TCH);
ok(await ev(() => S.channel === (OWN ? OWNK : 'standalone')), 'a new visit starts on the built-in channel, or standalone without one');

/* ---------- B: the long-form sample, every stage ---------- */
group('B long-form sample');
for (const s of ['start', 'brief', 'structure', 'outline', 'write', 'final']) {
  await ev(s => openSample('long', s), s); await wait(150);
  ok(await visible(s), 'long ' + s + ' shows');
  ok(await ev(() => (location.hash.slice(1) || '').split('--')[0]) === s, 'hash is ' + s);
}
ok(await ev(() => document.querySelectorAll('[data-screen="write"] [contenteditable], [data-screen="write"] .ptext, [data-screen="write"] p').length > 0), 'Write shows script text');
ok(await ev(() => DEMO === true && !canSave()), 'the sample is never saved');
await ev(() => openSample('long', 'final')); await wait(300);
ok(await ev(() => { const b = document.querySelector('#finBar').getBoundingClientRect(); return b.width >= innerWidth - 1; }), 'Final bar spans the window');

/* ---------- C: the Shorts sample ---------- */
group('C Shorts sample');
for (const s of ['start', 'brief', 's-script', 'final']) {
  await ev(s => openSample('short', s), s); await wait(150);
  ok(await visible(s), 'short ' + s + ' shows');
}
ok(await ev(() => S.form === 'short'), 'form is short');

await ev(() => closeDoc()); await sample(false);

/* ---------- D: Settings, each section ---------- */
group('D Settings');
await ev(() => { closeDoc(); go('home'); });
for (const sec of ['appearance', 'data', 'channels', 'rules', 'training', 'writing']) {
  await ev(s => { setSec = s; go('prefs'); drawSettings(); }, sec); await wait(250);
  ok(await visible('prefs'), sec + ' shows');
}
await ev(() => { setSec = 'rules'; drawSettings(); }); await wait(400);
const rulesText = await ev(() => document.querySelector('[data-screen="prefs"]').innerText);
ok(/Ground rules/i.test(rulesText), 'Rules page has Ground rules');
ok(rulesText.includes(await ev(() => CHANNELS[TCH])), 'Rules page has the channel\'s heading');
ok(!/^\s*Rules\s*$/m.test(rulesText.split('\n').slice(0, 3).join('\n')), 'no bare Rules headline (R49)');

/* ---------- E: which rules apply (ground, channel, shared) ---------- */
group('E rules per channel');
await ev(() => { S.channel = TCH; S.form = 'long'; });
const mine = await ev(async () => (await rulesFor(['write'])).map(r => r.id));
ok(mine.some(id => /^H-/.test(id)) && mine.some(id => /^AL-/.test(id)) === own, 'the built-in channel gets ground and its own rules');
await ev(() => { S.channel = 'standalone'; });
const alone = await ev(async () => (await rulesFor(['write'])).map(r => r.id));
ok(alone.length > 0 && !alone.some(id => /^A[LS]-/.test(id)), 'standalone gets ground rules only (R48)');
// a shared rule: from the channel to standalone only
const shared = await ev(async () => {
  const R = await loadRules(); const src = R.rules.find(r => r.set === (OWN ? OWNK + '-longform' : 'house') && r.stage === 'write');
  SET.shared = [{id: 'sh-test', set: 'shared', title: 'A lesson', why: 'Why', better: '', spot: 'Claude', label: src.label, kind: src.kind, stage: 'write', form: 'any', from: 'The channel', fromK: TCH, to: ['standalone'], origIds: [src.id], added: 1}];
  S.channel = 'standalone'; const a = (await rulesFor(['write'])).some(r => r.id === 'sh-test');
  S.channel = TCH; const b = (await rulesFor(['write'])).some(r => r.id === 'sh-test');
  SET.ground = [{id: 'g-test', set: 'ground-add', title: 'G', why: 'W', stage: 'write', form: 'any', label: src.label, origIds: [src.id]}];
  S.channel = 'standalone'; const c = (await rulesFor(['write'])).some(r => r.id === 'sh-test');
  SET.shared = []; SET.ground = []; S.channel = TCH;
  return {a, b, c};
});
ok(shared.a, 'shared rule reaches its target');
ok(!shared.b, 'shared rule never goes back to its source');
ok(!shared.c, 'shared copy unused while the rule is also a ground rule');

/* ---------- F: Undo ---------- */
group('F Undo'); await sample(true);
await ev(() => openSample('long', 'brief')); await wait(100);
const undo = await ev(() => {
  const before = snapAll(); BRIEF.title = 'Changed for the test'; pushUndo('Test change', before);
  const n = UNDO.length; document.querySelector('#undoBtn').click();
  return {n, title: BRIEF.title, left: UNDO.length};
});
ok(undo.n >= 1, 'change goes on the Undo list');
ok(undo.title !== 'Changed for the test', 'Undo puts it back');
ok(undo.left === undo.n - 1, 'Undo takes it off the list');
const capped = await ev(() => { const b = snapAll(); for (let i = 0; i < 40; i++){ BRIEF.title = 'x' + i; pushUndo('t' + i, snapAll().replace('x' + i, 'y')); } const n = UNDO.length; UNDO.length = 0; return n; });
ok(capped <= 30, 'Undo keeps at most 30');

await ev(() => closeDoc()); await sample(false);

/* ---------- G: theme ---------- */
group('G theme');
await ev(() => setTheme('light'));
ok(await ev(() => document.documentElement.dataset.theme === 'light'), 'light theme');
await ev(() => setTheme('dark'));
ok(await ev(() => document.documentElement.dataset.theme === 'dark'), 'dark theme');

/* ---------- H: a new script is saved ---------- */
group('H saving');
await ev(() => { closeDoc(); newScript(); START.input = 'A test idea about bridges'; S.form = 'long'; }); await wait(50);
await ev(() => { BRIEF.title = 'Bridges'; saveNow(); }); await wait(300);
const saved = await ev(() => [...window.__docs.keys()].filter(k => k.includes('/scripts/items/')).length);
ok(saved >= 1, 'the script is saved');
ok(await ev(() => LIST.some(d => d.title === 'Bridges')), 'it is in the list');
ok(await ev(() => [...window.__docs.keys()].some(k => k.includes('/versions/items/'))), 'a first version is kept');

/* ---------- R: rewording a rule (ground or shared): an answer for an earlier rewording never lands in a newer one ---------- */
group('R rewording');
const rw = await ev(async () => {
  closeDoc(); setSec = 'rules'; go('prefs');
  const R = await loadRules(), rs = R.rules.filter(r => r.set === (OWN ? OWNK + '-longform' : 'house')), [a, b] = rs;
  const real = SpineCore.ask, waits = []; SpineCore.ask = () => new Promise(res => waits.push(res));
  const flush = () => new Promise(r => setTimeout(r, 20));
  startGround([a], null, 'r:' + a.id); await flush(); endGround(); startGround([b], null, 'r:' + b.id); await flush();
  waits[0]({title: 'Lesson A', why: 'Why A', better: ''}); await flush();
  const mid = {src: GD.src, busy: GD.busy, d: GD.d};
  waits[1]({title: 'Lesson B', why: 'Why B', better: ''}); await flush();
  const end = {busy: GD.busy, title: GD.d && GD.d.title};
  SpineCore.ask = real; endGround();
  return {mid, end, bsrc: 'r:' + b.id};
});
ok(rw.mid.src === rw.bsrc && rw.mid.busy === true && rw.mid.d === null, 'a cancelled rewording\'s answer is dropped');
ok(rw.end.busy === false && rw.end.title === 'Lesson B', 'the rewording in hand gets its own answer');

/* ---------- K: removing an added channel, and its Undo ---------- */
group('K channel removal');
const rm = await ev(async () => {
  NEWCH.t1 = {name: 'Test channel'}; CHANNELS.t1 = 'Test channel';
  SET.shared = [{id: 'sh-k', set: 'shared', title: 'L', why: 'W', stage: 'write', form: 'any', fromK: TCH, from: 'The channel', to: ['t1'], origIds: ['x']}];
  UNDO.length = 0; await removeChannel('t1');
  const gone = !NEWCH.t1 && SET.shared.length === 0, n = UNDO.length;
  document.querySelector('#undoBtn').click(); await new Promise(r => setTimeout(r, 20));
  const back = !!NEWCH.t1 && SET.shared.length === 1 && SET.shared[0].to[0] === 't1';
  delete NEWCH.t1; delete CHANNELS.t1; SET.shared = []; UNDO.length = 0;
  return {gone, n, back};
});
ok(rm.gone, 'the channel and its shares go');
ok(rm.n === 1, 'one Undo entry');
ok(rm.back, 'Undo brings the channel and its shares back');
const kept = await ev(async () => {
  NEWCH.t2 = {name: 'Gone channel'}; CHANNELS.t2 = 'Gone channel';
  SET.shared = [{id: 'sh-g', set: 'shared', title: 'Kept lesson', why: 'W', stage: 'write', form: 'any', fromK: 't2', from: 'Gone channel', to: [TCH], origIds: ['y']}];
  await removeChannel('t2'); S.channel = TCH;
  const stays = sharedTo(TCH).length === 1;
  closeDoc(); setSec = 'rules'; go('prefs'); drawSettings(); await new Promise(r => setTimeout(r, 50));
  const txt = document.body.innerText;
  const marked = txt.includes('Shared from Gone channel') && txt.includes('Gone channel has since been removed');
  SET.shared = []; UNDO.length = 0; go('home');
  return {stays, marked};
});
ok(kept.stays, 'rules a removed channel shared stay with the channels they went to');
ok(kept.marked, 'they stay marked with the channel they came from, noted as removed');

group('W fact labels and requests');
const fl = await ev(() => { const f = (id, status, x) => ({id, status, quote: 'q', claim: 'q', note: '', source: '', ...x}), P = {part: 'zz', plat: ''}, Y = {part: 'body', plat: 'yt'};
  DRAFT.zz = {t: '', checks: []}; FACTS.push(f('z1', 'false', P), f('z2', 'partly', P), f('z3', 'false', Y), f('z4', 'partly', Y)); syncFactMarks();
  const r = {long: DRAFT.zz.checks.map(c => c.t).join(), short: CHECKS.yt.filter(c => c.factId).map(c => c.t).join()};
  delete DRAFT.zz; FACTS.splice(FACTS.length - 4, 4); syncFactMarks(); return {...r, left: CHECKS.yt.filter(c => c.factId).length}; });
const LAB = 'This fact is false,This fact is only partly true';
ok(fl.long === LAB && fl.short === LAB && !fl.left, 'a false fact is called false and a partly true one partly true, long-form and Shorts');
const rq = await ev(() => { const was = SpineCore.onWindows; NEWCH.tw = {name: 'W', yt: 'https://www.youtube.com/@w', form: 'both', kind: 'learned'};
  const on = w => { SpineCore.onWindows = () => w; setSec = 'training'; go('prefs'); openTrain(TCH + ':reels'); const p = document.querySelector('#trPath').placeholder; trainOpen = ''; return {req: SpineLearn.fetchRequest('tw'), p}; };
  const win = on(true), mac = on(false); SpineCore.onWindows = was; delete NEWCH.tw; go('home'); return {win, mac, here: was() === /Windows/.test(navigator.userAgent)}; });
ok((rq.win.req.match(/^py -3\.12 "tools\/fetch_channel\.py"/gm) || []).length === 2 && !/python3/.test(rq.win.req) && rq.win.p === 'C:\\Users\\you\\Documents\\scripts.pdf', 'on Windows, Get its videos and Training are written for Windows');
ok((rq.mac.req.match(/^python3\.12 "tools\/fetch_channel\.py"/gm) || []).length === 2 && !/py -3/.test(rq.mac.req) && rq.mac.p === '/Users/you/Documents/scripts.pdf' && rq.here, 'on a Mac, for a Mac');

group('S speaking pattern');
const sp = await ev(() => { S.channel = TCH; const c = chan(); setSec = 'channels'; go('prefs'); drawSettings();
  const r = {long: SpineMeasure.isPattern((c.speech || {}).long), short: SpineMeasure.isPattern((c.speech || {}).short), none: speechFor('standalone').long.ground === true && !c.speech.long.ground, rules: 0}; go('home'); return r; });
if (own) ok(sp.long && sp.short, 'the built-in channel carries its pattern for both forms');
if (own) ok(sp.none, 'a standalone script writes in the ground pattern, the built-in channel in its own');
else ok(await ev(() => speechFor(TCH).long.ground === true), 'without a built-in channel every script starts in the ground pattern');

group('T reels and training');
const reel = await ev(async () => {
  S.channel = TCH; S.form = 'short'; const ids = async o => (await rulesFor(SHORT_STAGES, o)), ig = await ids({plat: 'ig'}), yt = await ids({plat: 'yt'});
  const was = [...S.plat]; S.plat.clear(); S.plat.add('ig'); const only = await ids(); S.plat.clear(); was.forEach(x => S.plat.add(x));
  S.channel = 'standalone'; const alone = await ids({plat: 'ig'}); S.channel = TCH;
  const has = (L, id) => L.some(r => r.id === id);
  return {own: has(ig, 'AI-END-01') && has(ig, 'H-SH-01'), gone: !has(ig, 'AS-HOOK-12') && !has(ig, 'AS-END-03'), kept: (ig.find(r => r.id === 'AS-END-01') || {}).label, yt: !yt.some(r => /^AI-/.test(r.id)) && has(yt, 'AS-HOOK-12'), only: has(only, 'AI-HOOK-01'), alone: !alone.some(r => /^A[IS]-/.test(r.id))};
});
if (own){
ok(reel.own, 'a reel gets the ground rules and Instagram\'s own');
ok(reel.gone, 'the Shorts rules Instagram replaces are left out');
ok(reel.kept === 'From Shorts', 'a Shorts rule used on a reel says so');
ok(reel.yt, 'a YouTube Short keeps its own rules and gets none of Instagram\'s');
ok(reel.only, 'the script stage of an Instagram-only Short uses the reel rules');
}
ok(reel.alone, 'a standalone reel gets no channel\'s rules');
await ev(() => { closeDoc(); UNDO.length = 0; setSec = 'training'; go('prefs'); drawSettings(); }); await wait(100);
await page.click(`[data-tradd="${CH}:reels"]`); await page.type('#trPath', 'notes.pdf'); await page.click('[data-trsave]');
ok(await ev(() => SET.train.length === 0), 'a path that isn\'t full is turned down');
await ev(() => { document.querySelector('#trPath').value = "'/Users/me/My Files/reels.xlsx'"; }); await page.type('#trNote', 'openings'); await page.click('[data-trsave]');
const tr = await ev(async () => {
  const x = SET.train[0], req = await trainRequest([x]); window.__tid = x.id;
  return {path: x.path, req: req.includes('/Users/me/My Files/reels.xlsx') && req.includes('Look for: openings') && (!OWN || req.includes('AI-END-01')) && req.includes('SPINE-TRAIN-RESULT v1'), undo: UNDO.length};
});
ok(tr.path === '/Users/me/My Files/reels.xlsx' && tr.undo === 1, 'a full path is added, quotes taken off, with one Undo');
ok(tr.req, 'the request carries the path, the note, the rules it has and the answer form');
const ans = (id, rules) => 'Found this.\n```\nSPINE-TRAIN-RESULT v1 ' + id + '\n' + JSON.stringify({rules}) + '\nEND\n```';
await ev(t => { document.querySelector('#trPaste').value = t.replace('ID', window.__tid); document.querySelector('[data-trapply]').click(); },
  ans('ID', [{title: 'Show the result first', why: 'It gives a reason to stay.', better: 'Open on the finished thing.', spot: 'Claude: the result comes late.', stage: 'hook', kind: 'substance', label: 'Proven'}, {title: 'No stage', why: 'x'}]));
const wait1 = await ev(async () => ({n: SET.trainProps.length, label: SET.trainProps[0].rule.label, used: (await rulesFor(SHORT_STAGES, {plat: 'ig'})).some(r => r.title === 'Show the result first'), rev: reviewItems().some(r => r.train), msg: trainMsg}));
ok(wait1.n === 1 && /1 left out/.test(wait1.msg), 'a good rule waits, an incomplete one is left out and said so');
ok(wait1.label === 'Single source', 'a label Spine doesn\'t know becomes Single source');
ok(!wait1.used && wait1.rev, 'nothing trained is used before it is approved');
await ev(() => { setSec = 'rules'; drawSettings(); }); await wait(150); await page.click('[data-rv^="TP-"][data-rv$=":ok"]');
const okd = await ev(async () => { const has = async p => (await rulesFor(SHORT_STAGES, {plat: p})).some(r => r.title === 'Show the result first'), ig = await has('ig'), yt = await has('yt'); await new Promise(r => setTimeout(r, 100));
  openSet[TCH + ':reels'] = true; drawSettings(); await new Promise(r => setTimeout(r, 100)); return {ig, yt, shown: /Trained from reels\.xlsx/.test(document.querySelector('#setBody').innerText)}; });
ok(okd.ig && !okd.yt, 'an approved reels rule is used on reels only');
ok(okd.shown, 'it shows under the channel\'s reels rules with its file');
await ev(() => document.querySelector('#undoBtn').click());
ok(await ev(() => SET.trained.length === 0 && SET.trainProps.length === 1), 'Undo puts the approval back to review');
const gr = await ev(() => { SET.train.push({id: 'tg', key: 'ground:long', path: '/a/b.md', note: ''}, {id: 'ts', key: TCH + ':speech', path: '/a/c', note: ''});
  const a = storeTrain({id: 'tg', v: {rules: [{title: `Keep ${CHANNELS[TCH]} hooks at 3 seconds`, why: 'w', stage: 'write'}]}}), P = {mean: [8, 9, 10], spread: [4, 5, 6], short: [0, 0.1, 0.2], long: [0, 0.1, 0.2]}, b = storeTrain({id: 'ts', v: {speech: {long: P}}}), c = storeTrain({id: 'nope', v: {}});
  decideTrain(SET.trainProps.find(p => p.speech).id, 'ok'); const s = chan().speech.long.mean[1], bad = storeTrain({id: 'ts', v: {speech: {long: {mean: [9, 2, 1]}}}});
  SET.train = []; SET.trainProps = []; SET.trained = []; SET.speech = {}; UNDO.length = 0; openSet = {}; go('home'); return {a: a.n, b: b.ok, c: c.ok, s, bad: bad.ok}; });
ok(gr.a === 0, 'a ground rule with figures or a channel name is left out');
ok(gr.b && gr.s === 9 && !gr.bad, 'a trained speaking pattern is used once approved; a broken one is refused');
ok(!gr.c, 'an answer for an unknown file is refused');
const ids = await ev(async () => { const R = t => ({rules: [{title: t, why: 'w', stage: 'hook', label: 'Tested'}]});
  SET.train = [{id: 'ta', key: TCH + ':shorts', path: '/a/1', note: ''}, {id: 'tb', key: TCH + ':reels', path: '/a/2', note: ''}];
  [{id: 'ta', v: R('From the Shorts file')}, {id: 'tb', v: R('From the reels file')}].map(storeTrain); const n = new Set(SET.trainProps.flatMap(p => [p.id, p.rule.id])).size;
  decideTrain(SET.trainProps[1].id, 'ok'); const got = SET.trained.map(r => r.title).join(); decideTrain(SET.trainProps[0].id, 'ok');
  const lab = async p => ((await rulesFor(SHORT_STAGES, {plat: p})).find(r => r.title === 'From the Shorts file') || {}).label, ig = await lab('ig'), yt = await lab('yt');
  SET.speech = {[TCH]: {long: {mean: [8, 9, 10], spread: [4, 5, 6], short: [0, 0.1, 0.2], long: [0, 0.1, 0.2]}}}; setSec = 'training'; go('prefs'); drawSettings(); const b = document.querySelector(`[data-trspeech="${TCH}"]`); if (b) b.click(); const sp = !!b && !SET.speech[TCH];
  SET.train = []; SET.trainProps = []; SET.trained = []; SET.speech = {}; UNDO.length = 0; go('home'); return {n, got, ig, yt, sp}; });
ok(ids.n === 4 && ids.got === 'From the reels file', 'two files answered in one paste keep their rules apart: approving one never touches the other');
ok(ids.ig === 'From Shorts' && ids.yt === 'Tested', 'a trained Shorts rule says From Shorts on a reel');
ok(ids.sp, 'a trained speaking pattern can be taken out of use');

/* ---------- facts: safer and lasting wording ---------- */
group('Y facts');
await sample(true);
const fct = await ev(async () => {
  await openSample('long', 'write'); const out = {}, real = SpineLong.fix, asks = [], tick = () => new Promise(r => setTimeout(r, 60));
  SpineLong.fix = async o => { asks.push(o); return {options: [{now: 'the new words ' + asks.length, how: 'h'}]}; };
  const F = id => FACTS.find(f => f.id === id), row = id => { go(here() + '--facts'); return document.querySelector(`#factList [data-fact="${id}"]`); };
  const click = (id, a) => { const b = row(id).querySelector(`[data-sf="${a}"]`); if (b) b.click(); return !!b; };
  Object.assign(F('f1'), {status: 'unsure', note: 'nothing found', ages: false}); Object.assign(F('f4'), {status: 'true', ages: true, asOf: '2026-10-29', source: 'https://a.example'});
  out.open = row('f1').innerText; out.true = row('f4').innerText; out.leave = !!row('f4').querySelector('[data-sf="reject"]');
  const q1 = F('f1').quote; click('f1', 'suggest'); await tick(); out.note1 = asks[0].note; out.add1 = asks[0].add; click('f1', 'accept'); await tick();
  out.safer = [F('f1').quote, F('f1').fix.kind, SpineFinal.factState('f1').next, row('f1').innerText, textOf(DRAFT[2].t).includes('the new words 1')];
  click('f1', 'revert'); out.back = F('f1').quote === q1 && textOf(DRAFT[2].t).includes(q1);
  click('f4', 'suggest'); await tick(); out.note4 = asks[1].note; click('f4', 'reject'); out.kept = [F('f4').status, SpineFinal.factState('f4').next, F('f4').fix.opts.length];
  F('f2').ages = true; let copied = ''; const cp = SpineCore.copyText; SpineCore.copyText = async t => { copied = t; }; go(here() + '--facts'); document.querySelector('#factList [data-sf="copy"]').click(); await tick(); SpineCore.copyText = cp; out.ask = copied;
  const m = SpineFinal.mergeFacts([{id: 'a', quote: 'x y'}], [{quote: 'x y', ages: true}, {quote: 'z', ages: true}], {has: () => true, nextId: () => 'n'}); out.merge = m.map(f => f.ages).join() + m.length;
  SpineLong.fix = real; return out; });
ok(/Couldn't confirm/i.test(fct.open) && /Suggest safer wording/.test(fct.open) && /Keep as written/.test(fct.open), 'a fact that can\'t be confirmed is offered safer wording');
ok(/could not confirm/.test(fct.note1) && /the company says/.test(fct.note1) && fct.add1 === true, 'the request for it says to give the claim to whoever makes it, with room for that');
ok(fct.safer[0] === 'the new words 1' && fct.safer[1] === 'safer' && fct.safer[2] === 'fixed' && /Reworded/.test(fct.safer[3]) && fct.safer[4], 'accepting it puts it in the script and marks the fact Reworded');
ok(fct.back, 'Revert puts the first words back');
ok(/True for now/.test(fct.true) && /dated 29 Oct 2026/.test(fct.true) && /Can go out of date/.test(fct.true) && /Suggest lasting wording/.test(fct.true) && !fct.leave, 'a true fact that can go out of date says so, with its source\'s date');
ok(/as of 2026-10-29/.test(fct.note4) && fct.kept.join() === 'true,done,0', 'lasting wording is told the date, and turning it down leaves the fact true');
ok(/f2 \|.*can go out of date: use the newest source/.test(fct.ask) && !/f1 \|.*can go out/.test(fct.ask) && /the source's date/.test(fct.ask), 'the research request asks for dates, and the newest source where a claim ages');
ok(fct.merge === 'true,true2', 'a part checked again marks the facts it already had');

group('Z no script errors');
ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));

/* ---------- screenshots: main screens, dark and light ---------- */
if (SHOTS) {
  fs.mkdirSync(SHOTS, {recursive: true});
  await sample(true);
  const views = [['home', () => { closeDoc(); go('home'); }], ['long-structure', () => openSample('long', 'structure')], ['long-write', () => openSample('long', 'write')],
    ['short-script', () => openSample('short', 's-script')], ['final', () => openSample('long', 'final')], ['rules', () => { closeDoc(); setSec = 'rules'; go('prefs'); drawSettings(); }]];
  for (const theme of ['dark', 'light']) {
    await ev(t => setTheme(t), theme);
    for (const [name, f] of views) { await ev(f); await wait(500); await page.screenshot({path: path.join(SHOTS, `${theme}_${name}.png`)}); }
  }
}
await browser.close();
let p = 0, t = 0;
for (const g of groups) { p += g.pass; t += g.pass + g.fail.length; console.log(`PASS ${g.pass}/${g.pass + g.fail.length} ${g.name}` + (g.fail.length ? '  FAILED: ' + g.fail.join('; ') : '')); }
console.log(`PAGE ${p}/${t}`);
process.exit(p === t ? 0 : 1);
