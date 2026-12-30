// Spine unit tests: the pure modules (core.parseJSON, measure, export, the two engines with a stand-in Claude, rules.json).
// Needs: node 18+. Gives: one "PASS n/total" line per group and a final "UNITS passed/total"; exit 1 on any failure.
// Run: node tests/units.mjs   (from script-studio/, or anywhere: paths are taken from this file's place)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const FILE = f => process.env.SPINE_OLD ? f.replace(/\.js$/, m => fs.existsSync(path.join(APP, f.replace(/\.js$/, process.env.SPINE_OLD + '.js'))) ? process.env.SPINE_OLD + '.js' : m) : f;   // SPINE_OLD=_b42: test the backups
const groups = [];
let cur = null;
const group = name => { cur = {name, pass: 0, fail: []}; groups.push(cur); };
const ok = (cond, label) => { if (cond) cur.pass++; else cur.fail.push(label); };

// one fresh page-like context per load, with a stand-in Claude whose answers come from `answer(input, o)`
function load(files, answer) {
  const win = {console, setTimeout, clearTimeout, Promise, navigator: {}};
  win.window = win;
  win.claude = {use: async n => n === 'sample' && answer ? Object.assign(
    async (input, o) => ({text: JSON.stringify(await answer(input, o, false)), modelApplied: 'stand-in'}),
    {json: async (input, o) => answer(input, o, true)}) : null};
  vm.createContext(win);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(APP, FILE(f)), 'utf8'), win, {filename: f});
  return win;
}

/* ---------- core ---------- */
group('core');
{
  const w = load(['core.js']);
  const C = w.SpineCore;
  ok(JSON.stringify(C.parseJSON('```json\n{"a":1}\n```')) === '{"a":1}', 'parseJSON fenced');
  ok(JSON.stringify(C.parseJSON('Here: [1,2] done')) === '[1,2]', 'parseJSON inline array');
  ok(C.parseJSON('no json') === undefined, 'parseJSON none');
  ok(C.parseJSON(null) === undefined, 'parseJSON non-string');
  C.setMaxTier('quick'); ok(C.maxTier === 'quick', 'setMaxTier'); C.setMaxTier('bogus'); ok(C.maxTier === 'quick', 'setMaxTier ignores bad tier');
  let err = null; try { await C.ask('x'); } catch (e) { err = e; }
  ok(err && err.code === 'unavailable', 'ask without Claude says unavailable');
  const st = await C.status(); ok(st.claude === false && st.saving === false, 'status signed out');
}

/* ---------- measure ---------- */
group('measure');
{
  const M = load(['measure.js']).SpineMeasure;
  ok(M.sentences('One two. Three four? Five!').length === 3, 'sentences split');
  ok(M.sentences('It cost $2.9 million in the U.S. last year. See example.com for more.').length === 2, 'a decimal, initials and an address don\'t end a sentence');
  ok(M.sentences('இது ஒரு சோதனை. இரண்டாவது வரி.').length === 2 && M.sentences('यह एक है। यह दो है।').length === 2, 'sentences are found in any script');
  ok(M.rebuild('It cost 2.9 million. It grew.', {2: 'It shrank.'}).text === 'It cost 2.9 million. It shrank.', 'a repaired paragraph keeps its decimals whole');
  ok(M.words('one two  three') === 3, 'words count');
  const sent = n => Array.from({length: n}, (_, i) => 'word' + i).join(' ') + '.', long = sent(45);
  ok('H-WD-02' in M.measureText(long), 'a sentence over 40 words is flagged');
  ok(!('H-WD-02' in M.measureText(sent(6) + ' ' + sent(32) + ' ' + sent(4))), 'one long sentence on its own is fine');
  ok('H-WD-02' in M.measureText(sent(32) + ' ' + sent(27)), 'two long sentences in a row are flagged');
  ok(M.flagged(sent(32) + ' ' + sent(27), 'H-WD-02') === sent(27), 'the second of the two is the one to fix');
  ok(M.lostFacts('In 1947 the city of Kochi had 1,200 boats.', 'The city had 1200 boats.').join() === '1947,Kochi', 'a lost year and name are found, a comma in a figure is not');
  ok(!M.lostFacts('It took 3 years.', 'Three years, it took.').length, 'a small figure written as a word is kept');
  const room = n => M.checkFix({text: 'The old farm road floods every single year now. It rains.', quote: 'The old farm road floods every single year now.', now: 'Rain covers the farm road each year, and ' + 'nobody can ever really get past it at all'.split(' ').slice(0, n).join(' ') + '.'});
  ok(room(3).ok && !room(6).ok, 'a fix may run a word or two over, not more: ' + room(3).reason);
  ok(!M.checkFix({text: sent(20).replace('word3', '1947') + ' ' + sent(8), quote: sent(20).replace('word3', '1947'), now: 'A short line. And another one that is longer.', facts: true}).ok, 'a fix that loses a year is turned down');
  ok(!('H-WD-02' in M.measureText(long, {eng: false})), 'long sentence not flagged outside English');
  ok('AL-WR-04' in M.measureText('Why now? Why here? Because.'), 'two questions in a row');
  ok(!('AL-WR-04' in M.measureText('Why now? Because. Why here?')), 'questions apart are fine');
  const run = 'The cat sat on the mat all day. The dog lay by the door all day. The bird sang in the tree up high. The fish swam in the bowl round and round.';
  ok('H-WD-01' in M.measureText(run), 'run of same-length sentences');
  const crowd = 'They cut 12,200 courses. They added 10,000 more. Close to 30% have changed.';
  ok(M.flagged('Nobody saw it coming. ' + crowd + ' Jobs are the reason.', 'H-WR-04') === crowd, 'stacked figures: the check quotes the crowded sentences, so a fix can be asked for');
  ok(M.flagged('They cut 12,200 courses. Jobs are the reason.', 'H-WR-04') === '', 'one figure quotes nothing');
  ok(!('H-WD-01' in M.measureText(M.sentences(run).slice(0, 3).join(' '))), 'three sentences alike are how people talk: only four in a row are raised');
  ok('H-WR-04' in M.measureText('Some words to pad this out a little before we start. ' .repeat(4) + 'In 2019 it was 40 percent, then 55 percent in 2020, and 70 percent by 2021 with 3 million users.'), 'stacked figures');
  ok('H-WR-04' in M.measureText('It was 1947, then 1952, then 1960.'), 'stacked figures in a text shorter than the window');
  ok(JSON.stringify(M.measureText(run)) === JSON.stringify(M.measureText(run)), 'measureText is deterministic');
  ok(typeof M.byClaude === 'function' && typeof M.byClaude('H-WD-01') === 'boolean', 'byClaude answers');
  ok(M.same('Hello,  World', 'hello world') || M.same('Hello World', 'Hello World'), 'same folds text');
}

/* ---------- the speaking pattern and the three takes ---------- */
group('speech');
{
  const talk = "It's late. So I went down to the market because I'd heard the boats were coming in and I wanted to see what they carried back with them. Nobody was there. But the lights were on. And I don't think anyone had told them why. We waited. ", stiff = 'The municipal corporation maintains the drainage network. The development authority approves the construction projects. The public works department oversees the arterial roads. ';
  const M = load(['measure.js']).SpineMeasure, P = M.patternOf([talk.repeat(12), talk.repeat(12)]);
  ok(P && P.long[1] > 0 && P.link[1] > 0.3, 'a pattern is measured from transcripts');
  ok(M.patternOf(['one two three '.repeat(900)]) === null, 'raw captions without full stops give no pattern');
  ok(!('link' in M.patternOf([talk.repeat(24)], {eng: false})), 'word counts are left out in other languages');
  ok(M.away(talk.repeat(3), P) < M.away(stiff.repeat(6), P), 'spoken text sits closer than stiff text');
  ok(M.describe(P).length >= 4 && M.describe(null).length === 0, 'the pattern reads as lines');
  let asked = [];
  const E = load(['measure.js', 'core.js', 'engine-long-base.js', 'engine-long.js', 'engine-shorts.js'], input => { const s = String(typeof input === 'string' ? input : JSON.stringify(input)); asked.push(s);
    if (/Job: fix the rhythm/.test(s)) return {};
    const t = /loose and spoken, the way/.test(s) ? talk.repeat(3) : stiff.repeat(6);
    return /base script/.test(s) ? {opening: t, body: t, turn: t, close: t} : {html: '<p>' + t + '</p>', notes: []}; });
  const o = {parts: [{name: 'One'}], outlines: [['a']], partIndex: 0, rules: [], channel: {name: 'Test channel', houseOnly: false, language: 'English', speech: {long: P, short: P}}};
  const d = await E.SpineLong.draftPart(o), writes = () => asked.filter(s => /Job: write (part|the base)/.test(s));
  ok(writes().length === 3 && /market/.test(d.html), 'three takes are written and the closest is kept');
  ok(d.notes.some(n => /Picked from 3 takes/.test(n)), 'the writer is told');
  ok(writes().every(s => /How this channel really talks/.test(s)), 'the pattern is in the prompt');
  asked = []; await E.SpineLong.draftPart({...o, channel: {name: 'Standalone', houseOnly: true, language: 'English'}});
  ok(writes().length === 1, 'with no pattern at all, one take');
  asked = []; const g = await E.SpineLong.draftPart({...o, channel: {name: 'Standalone', houseOnly: true, language: 'English', speech: M.speechOr(null)}});
  ok(writes().length === 3 && writes().every(x => /How people talk \(a ground rule/.test(x)) && g.notes.some(n => /how people talk/.test(n)), 'with the ground pattern, a standalone script gets three takes too');
  ok(!('link' in M.speechOr(null, false).long) && M.speechOr({long: P}).long === P && M.speechOr({long: P}).short.ground, 'a channel\'s own pattern wins, the ground one fills in');
  asked = []; const s = await E.SpineShorts.script({brief: {title: 'T'}, targetSec: 60, rules: [], channel: o.channel});
  ok(writes().length === 3 && /market/.test(s.body), 'a Short gets three takes too');
  let n = 0; const one = await M.bestTake({pattern: P, textOf: x => x, write: async () => { if (n++ < 2) throw new Error('busy'); return talk; }});
  ok(one.of === 1 && one.take === talk, 'a take that fails is left out');
  ok(await M.bestTake({pattern: P, textOf: x => x, write: async () => { throw Object.assign(new Error('stop'), {code: 'aborted'}); }}).then(() => false, e => e.code === 'aborted'), 'Stop stops all three');
}

/* ---------- export ---------- */
group('export');
{
  const X = load(['export.js']).SpineExport;
  const long = {form: 'long', title: 'Doc', parts: [{id: 'p1', name: 'Cold open', text: 'First line. It was 1947.\n\nSecond para.'}, {id: 'p2', name: 'Sponsor', sp: true, text: 'Buy it.'}],
    facts: [{id: 'f1', part: 'p1', quote: 'It was 1947.', claim: 'Year', status: 'true', source: 'https://example.org/a'}]};
  const bl = X.blocks({script: long, opts: {}});
  ok(bl[0].k === 'title' && bl[0].t === 'Doc', 'title block first');
  ok(bl.some(b => b.k === 'h' && b.t === 'Cold open'), 'part heading');
  ok(bl.some(b => b.k === 'h' && b.t === 'Sources') && bl.some(b => b.k === 'li'), 'sources list');
  ok(!X.blocks({script: long, opts: {sponsor: 0}}).some(b => /Buy it/.test(b.t)), 'sponsor left out on request');
  ok(X.toMarkdown(bl).startsWith('# Doc'), 'markdown title');
  ok(X.toText(bl).startsWith('DOC'), 'text title');
  ok(X.numberFacts(long.facts, long).f1 === 1, 'facts numbered');
  ok(/\[1\]/.test(X.markText('It was 1947.', long.facts, X.numberFacts(long.facts, long))), 'markText adds [1]');
  const short = {form: 'shorts', title: 'S', yt: {hooks: [{hook: 'H', lock: 'L', text: 'T'}], opening: 'O', body: 'B', turn: 'Tu', close: 'C'},
    ig: {hooks: [{hook: 'H2', lock: 'L2', text: 'T2'}], opening: 'O', body: 'B', turn: 'Tu', close: 'C'}};
  ok(X.sameBody(short.yt, short.ig), 'sameBody');
  ok(X.documents({script: short, opts: {combine: 1}}).length === 1, 'one document when bodies match');
  ok(X.documents({script: short, opts: {combine: 0}}).length === 2, 'two documents apart');
  ok(X.documents({script: short, opts: {combine: 0, prompter: true}}).length === 4, 'prompter copies');
  { const m = X.migrateFacts([{id: 'f1', st: 'v', src: 'https://a.example'}, {id: 'f2', st: 'm'}, {id: 'f3', status: 'unsure', source: ''}]);
    ok(m[0].status === 'true' && m[0].source === 'https://a.example' && !('st' in m[0]) && !('src' in m[0]), 'old fact fields move to status and source');
    ok(m[1].status === 'partly' && m[2].status === 'unsure', 'old and new facts both come through'); }
  // the source's date in its own column; an answer without one, or a year inside the verdict, reads as before
  { const F = [{id: 'f1', quote: 'a'}, {id: 'f2', quote: 'b'}, {id: 'f3', quote: 'c'}];
    const r = X.applyVerdicts(F, 'SPINE-FACTS v1\nf1 | true | It was 1947. | https://a.example/x | 2026-10-29\nf2 | true | 1947 | https://b.example\nf3 | unsure | no source found\nEND');
    ok(r.facts[0].asOf === '2026-10-29' && r.facts[0].note === 'It was 1947.' && r.facts[0].source === 'https://a.example/x', 'a verdict keeps its source\'s date, apart from the note');
    ok(r.facts[1].note === '1947' && r.facts[1].asOf === '' && r.facts[2].asOf === '', 'a verdict with no date reads as before'); }
  { const say = x => X.blocks({script: {...long, facts: [{id: 'f1', part: long.parts[0].id, quote: 'It was 1947', ...x}]}, opts: {sources: 1}}).map(b => b.t).join('\n');
    const s = say({status: 'reworded', was: 'It is 1947', note: 'n', source: 'https://a.example', asOf: '2026-10', fix: {kind: 'lasting'}});
    ok(/reworded \(so it stays true; the first draft said "It is 1947"/.test(s) && /\(dated 2026-10\)/.test(s) && /because it couldn't be confirmed/.test(say({status: 'reworded', was: 'w', fix: {kind: 'safer'}})), 'the source list says a line was reworded, and why'); }
}

/* ---------- engines, with a stand-in Claude ---------- */
group('engines');
{
  const FILES = ['core.js', 'measure.js', 'engine-long-base.js', 'engine-long.js', 'engine-shorts.js'];
  const seen = [];
  const w = load(FILES, async (input, o) => { seen.push(typeof input === 'string' ? input : JSON.stringify(input)); return {}; });
  ok(typeof w.SpineLong.judge === 'function' && typeof w.SpineShorts.judge === 'function', 'both engines load');
  const ps = w.SpineShorts._prompts;
  ok(Object.values(ps).every(f => typeof f === 'function'), 'shorts prompt builders are functions');
  ok(typeof w.SpineLong._prompts.fix === 'function' && typeof w.SpineLong._prompts.repair === 'function', 'long prompt builders');
  ok(w.SpineShorts.PACE === w.SpineMeasure.PACE, 'one pace across engines and measure');
  // an empty answer must come back as Spine's own error or an empty result, never a crash
  let threw = null; try { await w.SpineLong.angles({channel: 'standalone', form: 'long', rules: [], language: 'en'}); } catch (e) { threw = e; }
  ok(!threw || threw.code === 'bad_json' || threw instanceof w.SpineCore.SpineError, 'empty answer handled (long angles)');
  threw = null; try { await w.SpineShorts.hooks({text: 'A. B.', rules: [], channel: 'standalone', language: 'en'}); } catch (e) { threw = e; }
  ok(!threw || threw instanceof w.SpineCore.SpineError, 'empty answer handled (shorts hooks)');
  ok(seen.length >= 1, 'stand-in Claude was asked');
  // answers for named jobs, by a word in the prompt
  let reply = {}; const asked = [], L = load(FILES, async input => { asked.push(input); return reply; }), last = () => asked[asked.length - 1];
  const parts = [{id: 1, name: 'Cold open', sum: 'a', est: 1, edge: 1}, {id: 2, name: 'The lake', sum: 'b', est: 4}, {id: 3, name: 'Close', sum: 'c', est: 1, edge: 1}];
  reply = {items: [{n: 1, answer: 'First.', confidence: 'high'}, {n: 3, answer: 'Third.', confidence: 'high'}]};
  const rs = await L.SpineLong.research({toResearch: ['One', 'Two', 'Three']});
  ok(rs.items.map(x => x.answer).join() === 'First.,Not sure.,Third.', 'a skipped research item never takes its neighbour\'s answer');
  reply = {reply: 'Split it.', parts: [parts[0], {...parts[1], name: 'The lake'}, {...parts[1], name: 'The drain'}, parts[2]]};
  const ds = await L.SpineLong.discussStructure({parts, message: 'Split part 2'});
  ok(ds.parts.map(p => p.id).join() === '1,2,,3', 'a part split in two keeps its id once');
  reply = {reply: 'Done.', html: ['One two three four.', 'Five six seven eight.']};
  const dp = await L.SpineLong.discussPart({parts, partIndex: 1, outlines: [[], ['The lake is drained'], []], text: '<p>Aa bb cc dd.</p><p>Ee ff gg hh.</p>', message: 'Address the viewer'});
  ok(dp.html === '<p>One two three four.</p><p>Five six seven eight.</p>', 'a rewrite sent as a list of paragraphs is kept');
  ok(/Keep the part's length/.test(asked.find(x => /Address the viewer/.test(x))) && !/none agreed/.test(last()), '"address" isn\'t a request for more words, and the agreed outline is in the prompt');
  await L.SpineLong.discussPart({parts, whole: [{name: 'Cold open', text: '<p>One.</p>'}, {name: 'The lake', text: '<p>Two.</p>'}], message: 'Does it hold?'});
  ok(/talk the whole script through/.test(last()) && /"The lake", sentence by sentence/.test(last()) && !/talk part 1/.test(last()), 'the whole script is talked through as a whole, not as part 1');
  const pat = {mean: [8, 9, 10], spread: [4, 5, 6], short: [0.1, 0.2, 0.3], long: [0, 0, 0]}, ch = {name: 'X', speech: {long: {...pat, mean: [20, 21, 22]}, short: pat}};
  reply = [{q: 'a', qq: 'b', stake: 'c', now: 'd', t: ['e']}]; await L.SpineLong.angles({input: 'x', form: 'short', channel: ch});
  ok(/If the writer asks for a list .*the first angle keeps it as a list/.test(last()), 'a topic that asks for a list keeps one angle as the list');
  ok(/average about 9 words/.test(last()), 'a Short\'s angles get the channel\'s Shorts speech, not its long-form one');
  reply = [{quote: 'is worth two billion', claim: 'c', need: 'n', ages: true}, {quote: 'opened in 1947', claim: 'c', need: 'n'}];
  const fa = await L.SpineLong.facts({text: '<p>The firm is worth two billion. It opened in 1947.</p>'});
  ok(fa.length === 2 && fa[0].ages === true && fa[1].ages === false && /can be right today and wrong in a year/.test(last()), 'a claim that can go out of date is marked, a finished one is not');
  { const o = {text: 'The firm is worth two billion. It opened in 1947.', quote: 'is worth two billion', note: 'n', rules: [], channel: {}}; reply = {options: [{now: 'was worth two billion when it sold its shares last May', how: 'h'}]};
    const tight = [await L.SpineLong.fix(o), await L.SpineShorts.fix(o)], roomy = [await L.SpineLong.fix({...o, add: true}), await L.SpineShorts.fix({...o, add: true})];
    ok(tight.every(r => !r.options.length) && roomy.every(r => r.options.length === 1), 'a safer or lasting wording may run a little longer; any other fix still may not');
    const t = {text: 'It is a big market. About 5,500 crores a year. Filters came in the 1990s.', quote: 'About 5,500 crores a year', now: 'About 5,500 crores in the year to March 2025', add: true}, ck = L.SpineMeasure.checkFix;
    ok(!ck(t).ok && ck({...t, dated: true}).ok && !ck({...t, now: 'About 5,500 crores in 2025, up from 4,000 in 2020', dated: true}).ok, 'lasting wording may bring in its one date, never more figures'); }
  const sh = L.SpineShorts;
  ok(sh._shape.hooks({hooks: [{l: 'Text-heavy apps fail.'}, {l: 'Hook 2: Why now?'}]}, 3).map(h => h.l).join('|') === 'Text-heavy apps fail.|Why now?', 'only a label is cut from a line, never "Text-"');
  ok(/about 150 spoken words/.test(sh._prompts.script({targetSec: 60, pace: 2.5})) && /about 174 spoken words/.test(sh._prompts.script({targetSec: 60})), 'a Short is written at the pace set in Settings');
  reply = {checks: [{rule: 'H-SH-03', part: 'body', find: 'The second line is long and winds on.', kind: 'wording', now: 'The second line winds.', how: 'x'}]};
  const jr = await sh.judge({script: {body: 'A first line.  The second  line is long and winds on.'}, rules: [{id: 'H-SH-03', set: 'house', title: 'T', spot: 'Claude: x', kind: 'wording', form: 'shorts', label: 'Tested'}], channel: {houseOnly: true}});
  ok(jr.length === 1 && jr[0].now === 'The second line winds.', 'a fix isn\'t lost over double spaces in the text');
  // what the writer pasted on Start reaches every job that writes, whole; lists are never cut inside an item
  const mine = 'Notes: 42% of graduates are employable. 12,200 programmes cut.', br = {title: 'T', oneThing: 'o', pasted: mine, toResearch: Array.from({length: 12}, (_, i) => `Item ${i + 1}: ` + 'a long thing to look up before writing '.repeat(3) + 'end' + (i + 1))};
  const sp = sh._prompts.script({brief: br, targetSec: 160, pace: 2.9});
  ok(sp.includes('42% of graduates') && sh._prompts.hooks({brief: br, script: {body: 'x'}}).includes('42% of graduates'), 'a Short\'s script and hooks are given what the writer pasted');
  ok(Array.from({length: 12}, (_, i) => 'end' + (i + 1)).every(x => sp.includes(x + (x === 'end12' ? '' : ';'))), 'the research list reaches the script whole');
  reply = {html: '<p>One two three four five.</p>'}; await L.SpineLong.draftPart({brief: br, parts, partIndex: 1, outlines: [[], ['a'], []]}); const dpAsk = asked.filter(x => /Job: write part 2/.test(x)).pop() || '';
  reply = [parts[0], parts[1], parts[2]]; await L.SpineLong.structure({brief: br, targetMin: 6});
  ok(dpAsk.includes('42% of graduates') && last().includes('42% of graduates'), 'the long form\'s structure and drafts are given it too');
  ok(!sh._prompts.script({brief: {title: 'T'}, targetSec: 60}).includes('What the writer pasted'), 'nothing pasted, nothing said about it');
  ok(+(sp.match(/- opening \(about (\d+) words, 0 to about 10 s/) || [])[1] === 29, 'a long Short\'s opening is asked for at 10 seconds, not a fifth of the script');
  reply = {html: '<p>One two three four five.</p>'}; await L.SpineLong.draftPart({brief: br, parts, partIndex: 1, outlines: [[], ['a', 'b', 'c', 'd'], []], targetWords: 800}); const dl = asked.filter(x => /Job: write part 2/.test(x)).pop() || '';
  ok(/about 800 words \(within 10%\), so about 200 for each of its 4 points/.test(dl), 'a part is asked for with its length shared over its points');
  ok(/not about how you found it/.test(L.SpineMeasure.TAKES[2]) && !/something you found out/.test(L.SpineMeasure.TAKES.join(' ')), 'no take asks for the presenter\'s made-up research');
  reply = {pts: Array.from({length: 10}, (_, i) => 'point ' + (i + 1)), notes: []}; const ol = await L.SpineLong.outline({brief: br, parts, partIndex: 1});
  ok(ol.pts.length === 8 && ol.pts[7] === 'point 10', 'a long outline keeps the point that hands on to the next part');
  ok([sp, dl].every(x => /a person, not a narrator/.test(x) && /Say once whose claim it is/.test(x)) && !/I looked into it, I found/.test(dl), 'both forms ask for a presenter who reacts, and never for made-up research');
  reply = [parts[0], parts[1], parts[2]]; await L.SpineLong.structure({brief: br, targetMin: 20}); ok(/they come in by the second part/.test(last()), 'a real person in the brief comes in early');
  const few = L.SpineMeasure.few([{kind: 'wording', n: 1}, {kind: 'wording', n: 2}, {kind: 'substance', n: 3}, {kind: 'wording', n: 4}]).map(x => x.n).join();
  ok(few === '3,1,2' && /At most 2 of the problems may be about wording/.test(sh._prompts.judge({script: {body: 'x'}, rules: [], channel: {}})), 'story checks come first, and at most two are about wording');
  ok(/at most one study or expert in a Short/.test(sp), 'a Short leans on people the viewer knows, not on studies');
  ok(/make each a different idea/.test(sp), 'the items of a list differ');
  const jp = s => sh._prompts.judge({script: s, rules: [], channel: {}}), twice = /told twice/;
  ok(!twice.test(jp({opening: 'a', body: 'b'})) && /never cut a line of the body because the opening/.test(jp({opening: 'a', body: 'b'})) && twice.test(jp({hooks: [{key: '0', l: 'a', lock: 'c'}], body: 'b'})), 'a fact told twice is raised only once a hook is chosen');
  const li = sh._prompts.lockIn({brief: br, script: {body: 'x'}, hook: 'h'});
  ok(li.includes('42% of graduates') && /stays their claim/.test(li), 'a lock-in is given the brief, and a claim stays a claim');
  ok(/3 to 6 seconds: .*about 9 to 17 words/.test(sh._prompts.hooks({script: {body: 'x'}, pace: 2.9})), 'a hook is asked for at the length people really open with');
  ok(/never add a second study/.test(sp) && !/names every person, place and thing again/.test(sp), 'a Short is filled by going deeper, not by a second story or by saying the opening again');
  ok([sp, dpAsk].every(x => /Never invent a person/.test(x) && !/plainly made up|made-up character\)/.test(x)), 'no job asks for an invented person');
  const talk = {name: 'X', speech: {short: {...pat, chat: [0, 0.01, 0.02]}}}; reply = {opening: 'a', body: 'b c d.', turn: 'e', close: 'f'};
  ok(/Small spoken words .* once in every 100 words/.test(sh._prompts.script({targetSec: 60, channel: talk})), 'a channel\'s small spoken words are part of how it talks');
  // a draft that comes back with blanks to fill in is asked for again, sentence by sentence
  let fixedBlank = 0; const L2 = load(FILES, async input => { if (/Job: fix the flagged sentences/.test(input)){ fixedBlank++; return {1: 'I pay for an app I never open.'}; } return {html: '<p>I pay ₹[amount] for [App name] each month. It runs every month and nobody ever asks me about it.</p>'}; });
  const bl = await L2.SpineLong.draftPart({parts, partIndex: 1, outlines: [[], ['a'], []]});
  ok(fixedBlank === 1 && !/\[/.test(bl.html) && /never open/.test(bl.html), 'a blank left in a draft is written out: ' + bl.html);
  ok(/no \[brackets\]/.test(dpAsk) && /Never invent what the presenter did/.test(dpAsk) && /Never invent what the presenter did/.test(sp), 'no job may leave a blank or invent what the presenter did');
  reply = {html: '<p>One two three four five.</p>'}; await L.SpineLong.draftPart({parts, partIndex: 2, outlines: [['x'], ['a', 'it ends here'], ['b']]});
  ok(/still being written\) ends on this point[\s\S]*it ends here/.test(last()), 'a part written beside the one before it is told where that one ends');
  reply = {checks: []}; await sh.judge({script: {body: 'A line. Another.'}, rules: [{id: 'H-SH-03', set: 'house', title: 'T', spot: 'Claude: x', kind: 'wording', form: 'shorts', label: 'Ground'}], channel: {houseOnly: true}}); const js = last();
  reply = []; await L.SpineLong.judge({text: '<p>A line here. Another one.</p>', part: parts[1], parts, partIndex: 1, rules: [{id: 'H-WR-03', set: 'house', title: 'T', spot: 'Claude: x', form: 'any', label: 'Ground'}]});
  ok([js, last()].every(x => /never raise one here as unsourced/.test(x) && !/"fact"/.test(x)), 'the checks leave sources to Facts, so no claim is filed under a rule it doesn\'t break');
  // prompts hold learnings, not data: no study numbers such as percentages of viewers
  const src = FILES.slice(2).map(f => fs.readFileSync(path.join(APP, f), 'utf8')).join('\n');
  ok(!/\b\d{2,3}(\.\d+)?\s?% of (viewers|videos|views)/i.test(src), 'no study figures in engine prompts');
}

/* ---------- rules.json ---------- */
group('rules');
{
  const R = JSON.parse(fs.readFileSync(path.join(APP, 'rules.json'), 'utf8'));
  const rules = R.rules || [];
  ok(rules.length > 40, 'rule pack has its rules');
  { const w = load(['core.js', 'measure.js', 'engine-long-base.js', 'engine-long.js', 'engine-shorts.js']), R = rules.filter(r => r.set === 'house');
    ok(w.SpineLong._test.rulesForJudging(R, {houseOnly: true}).some(r => r.id === 'H-WR-12') && w.SpineShorts._prompts.judge({script: {body: 'x'}, rules: R, channel: {houseOnly: true}}).includes('H-WR-12'), 'the "well, actually" check runs on long videos and on Shorts'); }
  const ids = rules.map(r => r.id);
  ok(new Set(ids).size === ids.length, 'rule ids unique');
  ok(rules.every(r => r.id && r.title && r.set && r.form && r.stage), 'every rule has id, title, set, form, stage');
  ok(rules.every(r => ['any', 'longform', 'shorts', 'reels'].includes(r.form)), 'forms are known');
  // the built-in channel: named only in its own files, and the Shorts engine gives its voice and craft to it alone
  const ownFile = path.join(APP, 'channel-own.js'), O = fs.existsSync(ownFile) ? load(['channel-own.js']).SpineOwn : {k: 'none-built-in', name: 'None built in'};
  const naming = fs.readdirSync(APP).filter(f => /\.(js|css|html)$/.test(f) && !/_b\d/.test(f) && f !== 'channel-own.js').filter(f => { const t = fs.readFileSync(path.join(APP, f), 'utf8').toLowerCase(); return t.includes(O.name.toLowerCase()) || t.includes("'" + O.k + "'") || t.includes(O.k + '-'); });
  ok(!naming.length, 'only channel-own.js names the built-in channel: ' + naming.join(', '));
  ok(rules.every(r => r.set === 'house' || r.set.startsWith(O.k + '-')), 'every rule set is the ground one or the built-in channel\'s');
  const wo = load(['measure.js', 'engine-long-base.js', 'engine-long.js', 'engine-shorts.js']), ask1 = name => wo.SpineShorts._prompts.script({brief: {title: 'T'}, rules: [], channel: {name, houseOnly: false}, target: 60});
  wo.SpineOwn = {k: 'z', name: 'Zed', shortsVoice: 'zebra voice.', shortsCraft: 'Zebra lesson.'};
  ok(/zebra voice/.test(ask1('Zed')) && /Zebra lesson/.test(ask1('Zed')) && !/zebra/i.test(ask1('Another')), 'its voice and craft go to that channel only');
  const built = fs.readFileSync(path.join(APP, '..', 'rules', 'rules.json'), 'utf8');
  ok(built === fs.readFileSync(path.join(APP, 'rules.json'), 'utf8'), 'app/rules.json matches the builder output');
}

/* ---------- the browser the page tests use ---------- */
group('browser');
{
  const {browsers, windowless} = await import('./machine.mjs'), {DIR} = await import('./temp.mjs');
  const home = path.join(DIR, 'home'), exe = process.platform === 'win32' ? '.exe' : '', env = {PLAYWRIGHT_BROWSERS_PATH: path.join(home, 'pw'), ProgramFiles: path.join(home, 'Program Files')};
  const put = (...p) => { const f = path.join(home, ...p); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, ''); return f; };
  const app = process.platform === 'win32' ? put('Program Files', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') : null, before = browsers(home, env);
  ok(!before.some(windowless) && (!app || before[0] === app), 'with no windowless build, an installed browser is used');
  const old = put('.cache', 'hyperframes', 'chrome', 'chrome-headless-shell', 'x-99.0.1.5', 'chrome-headless-shell-x', 'chrome-headless-shell' + exe);
  const neu = put('.cache', 'puppeteer', 'chrome-headless-shell', 'x-131.0.2.1', 'chrome-headless-shell-x', 'chrome-headless-shell' + exe);
  const pw = put('pw', 'chromium_headless_shell-1200', 'chrome-x', 'headless_shell' + exe), got = browsers(home, env);
  ok(got.slice(0, 3).join() === [neu, old, pw].join() && got.length === before.length + 3, 'a windowless build comes before any installed browser, the newest first');
  ok(browsers(home, {...env, CHROME: '/x/mine'})[0] === '/x/mine', 'the browser named in CHROME comes first');
}

let p = 0, t = 0;
for (const g of groups) { p += g.pass; t += g.pass + g.fail.length; console.log(`PASS ${g.pass}/${g.pass + g.fail.length} ${g.name}` + (g.fail.length ? '  FAILED: ' + g.fail.join('; ') : '')); }
console.log(`UNITS ${p}/${t}`);
process.exit(p === t ? 0 : 1);
