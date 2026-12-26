/* Spine: learn a channel's wording rules from its own data. window.SpineLearn.
   Decision 58 (DECISIONS_2026-12-02.md): when someone feeds a channel's transcripts and retention into Spine, Claude reads them and proposes
   that channel's wording rules, in its own language, under Rules, To review. Only the learned rules are kept, never the data.

   What happens, in order:
   1. In the channel's settings card, the person adds transcripts (.txt, .srt, .vtt) and retention (per-video curve CSVs as Studio exports them,
      or their .zip; the Studio Content CSV; or a SPINE-CURVE-RESULT answer from the chat). Spine matches each transcript to a video by id or name;
      the person can change any match. The files stay in this page's memory only.
   2. In the page: where a curve and a timed transcript meet, the lines around each drop steeper than that video's own usual slope; then the words and
      patterns that recur there across videos, counted. With averages only, the openings and closings of the best- and worst-held videos are compared.
   3. Claude (complex tier) gets only those short excerpts and counts, never a whole transcript, and returns rules in the rule pack's shape.
      Every rule is scrubbed here: a sentence with a number, a quoted line longer than eight words, a run of the transcripts' own words or a video's
      title is cut. The evidence is kept only as "Seen in N of M videos".
   4. Proposals go to Rules, To review (Approve / Keep as it is). Approved ones join that channel's rules and reach the engines through rulesFor.
   The files are dropped when a run finishes. Nothing from them is saved: the channel keeps only its proposals, its approved rules and a run summary.
   Learn from a channel (decision 59): a learned channel (kind 'learned') gets its own card (xinner): the fetcher's zip or transcripts by hand,
   popular against less popular by views per day, Claude proposes its voice and "Pattern" rules; see the section further down.

   HOST (app-boot.js calls SpineLearn.init(host) once)
     ui            the page's UIKIT: chainRun (with free:true, as the run belongs to no script), chainModel, progressCard, errBox
     esc, ico, srow, notice, parseCSV
     channel(k)    the saved channel object (NEWCH[k]) or null; learn keeps its state on it as .learn, saved with the channel
     save()        save the settings (saveSettings)
     changed()     after proposals arrive, a decision or a removal: redraw Settings and the attention dots
     loadLib(n)    optional: SpineFinal.loadLib, to open Studio's .zip exports
     langOf(text)  optional: the page's detectLang, to name each transcript's language in the match list
     undo(label, fn) optional: run fn as one Undo entry (removing a learned rule)
*/
(function(){
  'use strict';
  let H = null;
  const PEND = {};   // k -> {tr:[transcript], vids:[video], match:{trIndex: videoKey | ''}, auto:{trIndex: videoKey}, hand:{trIndex: true when set by the person}, msg} — memory only, never saved
  const ERR = {};    // k -> {msg, input}: a problem with the files, found before anything is sent
  const DONE = {};   // k -> {n, m, lang}: the last run's summary, until new files come in
  const MIN_VIDS = 3;

  const {words, toks, cap, median, num, chanName, baseName, readTranscript, readRetentionText, readRetentionFile, mergeVideos, autoMatch} = window.SpineLearnRead;

  /* ---------- the analysis, in the page ---------- */
  // drops steeper than the video's own usual slope: [{t, w, steep}] (steep: times the usual loss over the same span)
  function findDrops(curve, pos, dur){
    if (!curve || curve.length < 5 || (pos === 'pct' && !dur)) return [];
    const pts = curve.map(([x, y]) => [pos === 'pct' ? x / 100 * dur : x, y]), end = dur || pts[pts.length - 1][0];
    const at = t => { let i = 1; while (i < pts.length - 1 && pts[i][0] < t) i++; const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return x1 === x0 ? y1 : y0 + (y1 - y0) * Math.min(1, Math.max(0, (t - x0) / (x1 - x0))); };
    const w = Math.min(12, Math.max(2, end * 0.015)), step = Math.max(0.5, end / 400), from = Math.max(3, end * 0.03), to = end * 0.95 - w;
    const loss = []; for (let t = from; t <= to; t += step) loss.push([t, at(t) - at(t + w)]);
    if (loss.length < 8) return [];
    const base = median(loss.map(l => l[1])), mad = median(loss.map(l => Math.abs(l[1] - base))) * 1.4826;
    const thr = base + Math.max(3 * mad, Math.abs(base), 0.4);
    const picked = [];
    [...loss].sort((a, b) => b[1] - a[1]).forEach(([t, l]) => { if (l >= thr && picked.length < 6 && picked.every(p => Math.abs(p.t - t) > 2 * w)) picked.push({t, w, steep:l / Math.max(Math.abs(base), 0.1)}); });
    return picked.sort((a, b) => a.t - b.t);
  }
  // the spoken lines around a drop: the line it starts in or just after, and what follows within its span
  function linesAround(tr, d){
    const before = tr.cues.filter(c => c.e > d.t - 5 && c.s <= d.t + 0.5), during = tr.cues.filter(c => c.s > d.t + 0.5 && c.s < d.t + d.w);
    const gap = tr.cues.some((c, i) => i && c.s >= d.t - 5 && c.s <= d.t + 1 && c.s - tr.cues[i - 1].e >= 1.2);
    return {before:before.map(c => c.text).join(' '), during:during.map(c => c.text).join(' '), lines:[...before, ...during].map(c => c.text), gap};
  }
  const FEATS = {
    question:{name:'a question to the viewer', test:t => /\?\s*$/.test(t.trim())},
    long:{name:'a long sentence (25 words or more)', test:t => (t.split(/[.!?।]/).some(s => words(s).length >= 25))},
    repeat:{name:'a word said twice in a row', test:t => /\b(\p{L}+)\s+\1\b/iu.test(t)},
    pause:{name:'a pause before the line', test:null},
  };
  // recurring words and short phrases in the drop lines, against how often each turns up in the same videos overall
  function phrasePatterns(items, nVids){
    const drop = new Map(), all = new Map(); let dropN = 0, allN = 0;
    const grams = tk => { const g = new Set(); for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= tk.length; i++) g.add(tk.slice(i, i + n).join(' ')); return g; };
    const countAll = tk => { for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= tk.length; i++){ const k = tk.slice(i, i + n).join(' '); all.set(k, (all.get(k) || 0) + 1); } };
    items.forEach(it => { it.tr.cues.forEach(c => { const tk = toks(c.text); allN += tk.length; countAll(tk); });
      it.excerpts.forEach(ex => { const g = new Set(); ex.forEach(line => { const t = toks(line); dropN += t.length; grams(t).forEach(x => g.add(x)); });
        g.forEach(x => { const e = drop.get(x) || {vids:new Set(), n:0}; e.vids.add(it.v); e.n++; drop.set(x, e); }); }); });
    const need = Math.max(2, Math.ceil(nVids * 0.3)), out = [];
    drop.forEach((e, g) => {
      if (e.vids.size < need) return;
      const n = g.split(' ').length, lift = (e.n / Math.max(1, dropN)) / Math.max(1e-9, (all.get(g) || e.n) / Math.max(1, allN));
      if (lift < (n === 1 ? 2.5 : 1.8) || (n === 1 && g.length < 3)) return;
      out.push({text:g, vids:e.vids, n, lift});
    });
    // a phrase inside a longer one seen in as many videos says nothing more
    const keep = out.filter(p => !out.some(q => q !== p && q.n > p.n && q.vids.size >= p.vids.size && (' ' + q.text + ' ').includes(' ' + p.text + ' ')));
    // overlapping four-word pieces of one longer phrase, seen in the same videos, are joined back into it
    const same = (a, b) => a.vids.size === b.vids.size && [...a.vids].every(v => b.vids.has(v));
    for (let joined = true; joined;){ joined = false;
      for (const p of keep){ const tail = p.text.split(' ').slice(-3).join(' '), q = keep.find(x => x !== p && x.n >= 4 && p.n >= 4 && same(p, x) && x.text.split(' ').slice(0, 3).join(' ') === tail);
        if (q){ p.text += ' ' + q.text.split(' ').slice(3).join(' '); p.n = p.text.split(' ').length; p.lift = Math.min(p.lift, q.lift); keep.splice(keep.indexOf(q), 1); joined = true; break; } } }
    return keep.sort((a, b) => b.vids.size - a.vids.size || b.n - a.n || b.lift - a.lift).slice(0, 10);
  }
  function featurePatterns(items){
    const out = [];
    Object.entries(FEATS).forEach(([k, f]) => {
      const vids = new Set(); let hit = 0, n = 0, base = 0, bn = 0;
      items.forEach(it => {
        it.drops.forEach(d => { n++; const yes = k === 'pause' ? d.gap : f.test(d.before); if (yes){ hit++; vids.add(it.v); } });
        if (k === 'pause') it.tr.cues.forEach((c, i) => { if (i && isFinite(c.s)){ bn++; if (c.s - it.tr.cues[i - 1].e >= 1.2) base++; } });
        else it.tr.cues.forEach(c => { bn++; if (f.test(c.text)) base++; });
      });
      if (vids.size >= 2 && n && hit / n >= 1.8 * (base / Math.max(1, bn)) && hit / n >= 0.25) out.push({text:f.name, vids, n:0, feature:true});
    });
    return out;
  }
  // without curves: the openings and closings of the best-held videos against the worst-held ones
  function compareEnds(items){
    const ranked = items.filter(it => isFinite(it.avg)).sort((a, b) => b.avg - a.avg);
    if (ranked.length < 4) return null;
    const third = Math.max(2, Math.floor(ranked.length / 3)), best = ranked.slice(0, third), worst = ranked.slice(-third);
    const ends = it => { const c = it.tr.cues, t = it.tr.timed;
      const open = t ? c.filter(x => x.s < 15).map(x => x.text).join(' ') : c.map(x => x.text).join(' ');
      const close = t ? c.filter(x => x.e > it.tr.dur - 15).map(x => x.text).join(' ') : c.map(x => x.text).join(' ');
      return {open:t ? cap(open, 40) : words(open).slice(0, 40).join(' '), close:t ? cap(close, 40) : words(close).slice(-40).join(' ')}; };
    const pats = [];
    ['open', 'close'].forEach(side => {
      const seen = (group) => { const m = new Map(); group.forEach(it => { const tk = toks(ends(it)[side]), g = new Set(); for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= tk.length; i++) g.add(tk.slice(i, i + n).join(' ')); g.forEach(x => { if (!m.has(x)) m.set(x, new Set()); m.get(x).add(it.v); }); }); return m; };
      const W = seen(worst), B = seen(best);
      const found = [];
      W.forEach((vids, g) => { const n = g.split(' ').length; if (vids.size >= 2 && !(B.get(g) || new Set()).size && (n > 1 || g.length > 3)) found.push({text:g, vids, n, side}); });
      found.filter(p => !found.some(q => q !== p && q.side === p.side && q.n > p.n && q.vids.size >= p.vids.size && (' ' + q.text + ' ').includes(' ' + p.text + ' ')))
        .sort((a, b) => b.vids.size - a.vids.size || b.n - a.n).slice(0, 5).forEach(p => pats.push(p));
    });
    return {best:best.map(it => ({v:it.v, ...ends(it)})), worst:worst.map(it => ({v:it.v, ...ends(it)})), pats};
  }

  /* ---------- asking Claude ---------- */
  function prompt(k, A){
    const L = [
      'Job: propose wording rules for one channel, from where its viewers leave.',
      `Channel: ${chanName(k)}.`,
      'You get short excerpts of the channel\'s own videos, read in the page: the spoken lines around moments where viewers left faster than usual for that video, and the words and patterns that recur there, with how many videos share them. You never see a whole transcript.',
      'Turn what repeats into wording rules for this channel\'s future scripts: phrases, fillers, habits and sentence patterns that lose its viewers, in its own language. Name that language (for example "Hinglish (Hindi and English mixed, in Roman letters)", "Hindi", "English", "Tamil").',
      'Rules are lessons, never data:',
      '- No numbers, percentages, counts, times or dates anywhere in a rule.',
      '- No video titles, and never quote a line from the excerpts. A pattern may be named in at most six words of the channel\'s own language (a filler such as "toh basically" is fine).',
      '- title: an instruction, under twelve words. why: one or two sentences on why it loses viewers. better: what to say or do instead, as a lesson, with a short made-up example if it helps.',
      '- spot: how Claude should spot it in a new script; start with "Claude:".',
      '- patterns: the ids (P1, P2, ...) of the patterns below that the rule rests on.',
      '- Only patterns seen in two videos or more. At most five rules. Don\'t make a rule from words that are only the topic of the videos. If nothing repeats clearly, return no rules.',
      'Answer with JSON only: {"language": "...", "rules": [{"title": "...", "why": "...", "better": "...", "spot": "Claude: ...", "patterns": ["P1"]}]}',
      '',
      `Videos read: ${A.m}${A.curves ? `, ${A.curves} with retention curves` : ''}.`,
    ];
    if (A.pats.length){
      L.push('', 'Patterns:');
      A.pats.forEach(p => L.push(`${p.id} ${p.feature ? p.text : `"${p.text}"`}: ${p.side ? `in the ${p.side === 'open' ? 'opening' : 'closing'} of ${p.vids.size} of the worst-held videos, in none of the best-held` : `around a drop in ${p.vids.size} of ${A.curves} videos${p.lift ? `, ${p.lift >= 4 ? 'much ' : ''}more often there than elsewhere in them` : ''}`}.`));
    }
    if (A.ex.length){
      L.push('', 'Lines around the drops (V = video, where = early, middle or late in it):');
      A.ex.forEach(e => L.push(`- ${e.v}, ${e.where}${e.gap ? ', after a pause' : ''}: before "${e.before}"${e.during ? ` · then "${e.during}"` : ''}`));
    }
    if (A.ends){
      ['best', 'worst'].forEach(g => { L.push('', `Openings and closings of the ${g}-held videos:`); A.ends[g].forEach(e => L.push(`- ${e.v} opens "${e.open}" · closes "${e.close}"`)); });
    }
    return L.join('\n');
  }

  /* ---------- keeping only the learning ---------- */
  const SH = 9;   // a run of this many of the transcripts' own words in a rule is a quote
  const shingles = (tk, n) => { const s = new Set(); for (let i = 0; i + n <= tk.length; i++) s.add(tk.slice(i, i + n).join(' ')); return s; };
  function scrubber(trs, vids){
    const lines = new Set(); trs.forEach(t => shingles(toks(t.cues.map(c => c.text).join(' ')), SH).forEach(x => lines.add(x)));
    // video titles, and the file names that stand for them (a title of three words or fewer is too short to tell apart from plain speech)
    const titles = new Set(); [...vids.map(v => v.title || v.name), ...trs.map(t => baseName(t.name))].forEach(n => shingles(toks(n), 4).forEach(x => titles.add(x)));
    const bad = s => /[\p{Nd}%]/u.test(s) || [...s.matchAll(/["“”«»]([^"“”«»]+)["“”«»]/g)].some(m => words(m[1]).length > 8)
      || [...shingles(toks(s), SH)].some(x => lines.has(x)) || [...shingles(toks(s), 4)].some(x => titles.has(x));
    return s => (String(s || '').match(/[^.!?]+[.!?]*["”]?\s*/g) || []).filter(x => !bad(x)).join('').trim();
  }
  function toRules(k, ans, A, scrub){
    const c = H.channel(k), L = c.learn, lang = scrub(String((ans && ans.language) || '').replace(/\(.*?\)/g, '').trim()).replace(/[.]$/, '') || 'the channel\'s language';
    const durs = A.items.map(it => it.dur).filter(Boolean), form = durs.length === A.items.length && durs.length ? (durs.every(d => d <= 180) ? 'shorts' : durs.every(d => d > 180) ? 'longform' : 'any') : 'any';
    const byId = Object.fromEntries(A.pats.map(p => [p.id, p]));
    return (Array.isArray(ans && ans.rules) ? ans.rules : []).slice(0, 5).map(r => {
      const used = [].concat(r.patterns || []).map(x => byId[String(x).trim()]).filter(Boolean), vids = new Set(); used.forEach(p => p.vids.forEach(v => vids.add(v)));
      const n = vids.size, title = scrub(r.title).replace(/[.]$/, ''), why = scrub(r.why), better = scrub(r.better);
      let spot = scrub(r.spot); if (!/^Claude\b/.test(spot)) spot = 'Claude: ' + (spot || 'flags this pattern in the script\'s own language.');
      if (!title || !why || n < 2) return null;
      L.seq = (L.seq || 0) + 1;
      return {id:`L-${k}-${String(L.seq).padStart(2, '0')}`, set:'learn-' + k, layer:'channel', form, stage:'write', kind:'wording', title, why, better, spot, when_needed:'',
        label:'Lead', weight:'normal', evidence:`Seen in ${n} of ${A.m} videos`, language:lang, learned:new Date().toISOString().slice(0, 10)};
    }).filter(Boolean);
  }

  /* ---------- one run: the page reads, finds and groups here; Claude's step runs on the page's chainRun ---------- */
  const KEY = k => 'learn-' + k;                       // the run's chain, with the page's one progress card, Stop and Try again
  const running = k => { const m = H.ui.chainModel(KEY(k)); return !!(m && m.stop); };
  const inputErr = msg => Object.assign(new Error(msg), {code:'input'});
  // read, find and group: local and quick, so a problem with the files shows before anything is sent
  function analyse(P){
    const vid = key => P.vids.find(v => v.key === key);
    const items = P.tr.map((tr, i) => ({tr, v:vid(P.match[i])})).filter(x => x.v).map((x, j) => {
      const dur = x.v.dur || x.tr.dur || 0, curve = x.v.curve, avg = isFinite(x.v.avg) ? x.v.avg : curve ? curve.reduce((a, p) => a + p[1], 0) / curve.length : NaN;
      return {v:'V' + (j + 1), tr:x.tr, vid:x.v, dur, curve, avg, all:x.tr.cues.map(c => c.text).join(' ')};
    });
    if (items.length < MIN_VIDS) throw inputErr(`Match at least ${MIN_VIDS} transcripts to their retention first.`);
    // drops, where a curve (or the chat's answer) and timings meet
    const withDrops = items.filter(it => it.tr.timed && (it.vid.drops || it.curve));
    items.forEach(it => { it.drops = []; it.excerpts = []; });
    withDrops.forEach(it => {
      const ds = it.vid.drops ? it.vid.drops.map(d => ({...d})) : findDrops(it.curve, it.vid.pos, it.dur);
      it.drops = ds.map(d => ({...d, ...linesAround(it.tr, d)})).filter(d => d.before || d.during);
      it.excerpts = it.drops.map(d => d.lines);
    });
    const curved = withDrops.filter(it => it.drops.length);
    const ends = curved.length >= 2 ? null : compareEnds(items);   // without curves: openings and closings instead
    if (curved.length < 2 && !ends) throw inputErr('There isn\'t enough to compare: add curves for timed transcripts, or a Content export covering at least four of these videos.');
    const pats = (curved.length >= 2 ? [...phrasePatterns(curved, curved.length), ...featurePatterns(curved)] : []).concat(ends ? ends.pats : []).map((p, i) => ({...p, id:'P' + (i + 1)}));
    // the excerpts Claude sees: the drops that carry a pattern first, then the steepest; each kept short
    const ex = [];
    curved.forEach(it => it.drops.forEach(d => { const tx = toks(d.before + ' ' + d.during).join(' ');
      ex.push({v:it.v, where:d.t < it.dur / 3 ? 'early' : d.t < it.dur * 2 / 3 ? 'middle' : 'late', gap:d.gap, before:cap(d.before, 30), during:cap(d.during, 20), steep:d.steep, hit:pats.some(p => !p.feature && !p.side && (' ' + tx + ' ').includes(' ' + p.text + ' '))}); }));
    ex.sort((a, b) => b.hit - a.hit || b.steep - a.steep);
    if (!pats.length) throw inputErr('Nothing repeated across these videos clearly enough to make a rule. Add more videos, then try again.');
    const drops = curved.length >= 2;
    return {m:items.length, curves:withDrops.length, pats, ex:ex.slice(0, 24), ends, items,
      steps:[['Read the files', `${items.length} videos`], [drops ? 'Find where viewers leave' : 'Compare the best- and worst-held videos', drops ? `${curved.reduce((a, it) => a + it.drops.length, 0)} drops in ${curved.length} videos` : 'Openings and closings'],
        ['Group what repeats', `${pats.length} pattern${pats.length === 1 ? '' : 's'}`]]};
  }
  function learn(k){
    const P = PEND[k], c = H.channel(k); if (!P || !c || running(k)) return;
    c.learn = c.learn || {props:[], rules:[]};
    delete ERR[k]; delete DONE[k];
    let A; try { A = analyse(P); } catch (e){ ERR[k] = {msg:(e && e.message) || 'Something went wrong. Try again.', input:!!e && e.code === 'input'}; paint(k); return; }
    const scrub = scrubber(P.tr, P.vids); let rules = [];
    const local = ([name, label]) => [{name, st:'done', label:() => label, call:async () => null, apply(){}}];
    H.ui.chainRun(KEY(k), 'Learning wording rules', [...A.steps.map(local), [{name:'Claude writes the rules',
      async call({signal}){ if (!window.SpineCore) throw Object.assign(new Error('Spine\'s core didn\'t load. Reload the page, then try again.'), {code:'core'});
        return SpineCore.ask(prompt(k, A), {tier:'complex', json:true, signal}); },
      apply(ans){ rules = toRules(k, ans, A, scrub); }}]],
      {par:1, free:true, redraw:() => paint(k), done(){
        c.learn.props = (c.learn.props || []).concat(rules);
        keepSpeech(c, P.tr);
        c.learn.last = DONE[k] = {at:Date.now(), m:A.m, n:rules.length, lang:rules[0] ? rules[0].language : ''};
        if (PEND[k] === P) delete PEND[k];   // the files are dropped: only the proposals stay (a set uploaded during the run stays)
        H.save(); H.changed(); paint(k);
      }});
  }

  // how the channel talks, measured on the transcripts just read; only the ranges stay. Kept as it was when these can't be measured (raw captions without full stops)
  function keepSpeech(c, trs){
    const M = window.SpineMeasure; if (!M) return;
    const langs = trs.map(t => t.lang || 'English'), eng = langs.filter(l => /^english$/i.test(l)).length > langs.length / 2, f = c.form || 'long';
    const p = M.patternOf(trs.map(t => (t.cues || []).map(x => x.text).join(' ')), {eng}); if (!p) return;
    c.learn.speech = {...(c.learn.speech || {}), ...(f !== 'shorts' ? {long:p} : {}), ...(f !== 'long' ? {short:p} : {})};
  }
  const speechHTML = L => { const M = window.SpineMeasure, S = L.speech || {}, d = M ? M.describe(S.long || S.short) : [];
    return d.length ? `<details class="howto ln-rules"><summary>${H.ico('down')}How it talks</summary><ul class="lx-voice">${d.map(x => `<li>${H.esc(x)}</li>`).join('')}</ul></details>` : ''; };

  /* ---------- the card in the channel's settings ---------- */
  function inner(k){
    const {esc, ico, srow} = H, ui = H.ui, c = H.channel(k) || {}, L = c.learn || {}, P = PEND[k], E = ERR[k], d = DONE[k], prog = ui.chainModel(KEY(k));
    const trN = P ? P.tr.length : 0, timed = P ? P.tr.filter(t => t.timed).length : 0, vids = P ? P.vids : [];
    const curves = vids.filter(v => v.curve || v.drops).length, rows = vids.filter(v => v.src === 'content').length;
    const matched = P ? P.tr.filter((_, i) => P.match[i]).length : 0, busy = running(k);
    const pick = (what, accept, label) => `<label class="btn sm ${busy ? 'ln-off' : ''}">${label}<input type="file" accept="${accept}" multiple hidden data-lfile="${what}:${k}" ${busy ? 'disabled' : ''}></label>`;
    let h = srow(`${ico('spark')}Learn wording rules`, `From ${esc(c.name || 'this channel')}'s own transcripts and retention`, L.rules && L.rules.length ? `<span class="tag" tabindex="0" data-tip="Approved, and used for this channel's scripts">${L.rules.length} in use</span>` : '');
    h += `<p class="ln-say">Spine reads the files here in the page and finds the lines said just before viewers leave faster than usual. Claude gets only those short lines, with how many videos share them, and proposes wording rules in the channel's own language. They wait under Rules, To review. Only the rules are kept: the files are dropped when it finishes.</p>`;
    h += `<div class="srowx ln-tr"><div class="lbl"><b>Transcripts</b><span>${trN ? `Uses the ${trN} transcript${trN === 1 ? '' : 's'} added above · ${timed ? (timed === trN ? 'all' : timed) + ' with timings' : 'no timings'}` : 'Uses the transcripts added above, under Transcripts. .srt or .vtt keep their timings; .txt has none.'}</span></div></div>`;
    h += srow('Retention', vids.length ? [curves ? `${curves} curve${curves === 1 ? '' : 's'}` : '', rows ? `${rows} video${rows === 1 ? '' : 's'} from a Content export` : ''].filter(Boolean).join(' · ') : 'A curve per video, or the Content export', pick('ret', '.csv,.zip,.txt', vids.length ? 'Add more' : 'Add retention'));
    h += `<details class="howto"><summary>${ico('down')}What retention to add</summary><ol>
      <li><b>Curves, best:</b> in Studio, open a video, then Analytics, then Advanced mode, Audience retention, and export it. Add the CSV, or the whole .zip. One per video.</li>
      <li><b>Or the Content export</b> (the one in Settings, Data), with Average view duration and Average percentage viewed. Without curves, Spine compares how the best- and worst-held videos open and close.</li>
      <li>A curve answer pasted from your Claude chat (SPINE-CURVE-RESULT), saved as a .txt, works too.</li>
      <li>Name the transcripts like their videos, or put the video id in the name, and Spine matches them. Check the matches below.</li></ol></details>`;
    if (P && P.msg) h += `<div class="note ln-msg" role="status">${esc(P.msg)}</div>`;
    if (trN && vids.length){
      h += `<div class="ln-match"><div class="label">Which video each transcript is</div>` + P.tr.map((t, i) => {
        const sel = P.match[i] || '', auto = P.auto && P.auto[i] === sel && sel;
        return `<div class="ln-row"><div class="ln-f"><span class="ln-n" title="${esc(t.name)}">${esc(t.name)}</span><span class="muted">${t.timed ? 'Timed' : 'No timings'}${t.lang ? ' · ' + esc(t.lang) : ''}${auto ? ' · matched by name' : ''}</span></div>
          <select data-lmatch="${k}:${i}" aria-label="Video for ${esc(t.name)}" ${busy ? 'disabled' : ''}><option value="">Not used</option>${vids.map(v => `<option value="${v.key}" ${v.key === sel ? 'selected' : ''}>${esc(v.title || v.name)}${v.curve || v.drops ? ' · curve' : ''}</option>`).join('')}</select></div>`;
      }).join('') + '</div>';
    }
    if (prog) h += ui.progressCard(prog);
    if (E) h += `<div class="ln-pad">${ui.errBox(E.msg, E.input ? '' : `data-lretry="${k}"`, `data-lerrx="${k}"`)}</div>`;
    if (d){
      h += `<div class="srowx ln-done"><div class="lbl"><b>${d.n ? `Claude proposed ${d.n} wording rule${d.n === 1 ? '' : 's'}` : 'No rule came out of this'}</b><span>${d.n ? `From ${d.m} videos${d.lang ? ', in ' + esc(d.lang) : ''}. They're under Rules, To review. The files were dropped.` : 'Nothing repeated clearly enough across the videos. The files were dropped; add more videos to try again.'}</span></div>${d.n ? `<button class="btn sm" data-set-go="rules">See them</button>` : ''}</div>`;
    } else if (!busy && !(prog && prog.rows.some(r => r.st === 'fail'))){   // a failed run offers its own Try again
      const ready = matched >= MIN_VIDS, why = !trN ? 'Add transcripts above and their retention here.' : !vids.length ? 'Add their retention.' : ready ? `${matched} of ${trN} transcripts matched.` : `Match at least ${MIN_VIDS} transcripts to a video.`;
      h += `<div class="srowx ln-go"><div class="lbl"><span>${esc(why)}</span></div>${P ? `<button class="btn sm" data-lclear="${k}">Clear the files</button>` : ''}<button class="btn primary sm" data-lgo="${k}" ${ready ? '' : 'disabled'}>${ico('spark')}Learn the rules</button></div>`;
    }
    if (L.rules && L.rules.length){
      h += `<details class="howto ln-rules"><summary>${ico('down')}Learned rules in use</summary><ul>` + L.rules.map(r => `<li><span><b>${esc(r.title)}</b><span class="muted"> · ${esc(r.evidence)}</span></span><button class="close-x" data-lrm="${k}:${esc(r.id)}" aria-label="Stop using this rule" data-tip="Stop using it">${ico('x')}</button></li>`).join('') + '</ul></details>';
    }
    h += speechHTML(L);
    return h;
  }
  function paint(k){
    const el = document.querySelector(`[data-learn="${k}"]`); if (!el) return;
    const bar = el.querySelector(`[data-chain="${KEY(k)}"] .pb`), was = bar ? bar.style.transform : '';
    const open = [...el.querySelectorAll('details')].map(d => d.open);
    el.innerHTML = inner(k);
    el.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
    const nb = el.querySelector(`[data-chain="${KEY(k)}"] .pb`);
    if (nb && was){ const to = nb.style.transform; nb.style.transform = was; requestAnimationFrame(() => requestAnimationFrame(() => { nb.style.transform = to; })); }
  }

  // the channel's one Transcripts upload (index.html's data-trup row) hands its files here too; a new upload replaces the set
  async function setTranscripts(k, files){
    if (!H.channel(k)) return;
    delete DONE[k]; delete ERR[k];
    const tr = [], skipped = [];
    for (const x of files){ let t = ''; try { t = await x.text(); } catch {} const r = t.trim() ? readTranscript(x.name, t) : null; if (r && r.cues.length) tr.push(r); else skipped.push(x.name); }
    const P = PEND[k] = {tr, vids:PEND[k] ? PEND[k].vids : [], match:{}, auto:{}, hand:{}, msg:''};   // a new set (retention kept), so a run that is still going keeps its own
    autoMatch(P);
    P.msg = skipped.length ? `Not read: ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ' and ' + (skipped.length - 3) + ' more' : ''}. They had no text.` : '';
    paint(k);
  }

  /* ---------- events (delegated: Settings redraws its body) ---------- */
  document.addEventListener('change', async e => {
    const f = e.target.closest && e.target.closest('[data-lfile]');
    if (f){
      const [, k] = f.dataset.lfile.split(':'), files = [...f.files]; f.value = ''; if (!files.length || !H.channel(k)) return;   // retention only: transcripts come from the channel's upload
      delete DONE[k]; delete ERR[k];
      const P = PEND[k] = PEND[k] || {tr:[], vids:[], match:{}, auto:{}, hand:{}, msg:''}, skipped = [], got = [];
      for (const x of files){ try { const v = await readRetentionFile(x); if (v.length) got.push(...v); else skipped.push(x.name); } catch (err){ skipped.push(x.name + (err && err.message ? ' (' + err.message + ')' : '')); } }
      P.vids = mergeVideos([...P.vids.map(v => ({...v})), ...got]);
      autoMatch(P);
      P.msg = skipped.length ? `Not read: ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ' and ' + (skipped.length - 3) + ' more' : ''}. No retention or Content columns were found in them.` : '';
      paint(k); return;
    }
    const m = e.target.closest && e.target.closest('[data-lmatch]');
    if (m){ const [k, i] = m.dataset.lmatch.split(':'), P = PEND[k]; if (!P) return;
      const v = m.value; if (v) Object.keys(P.match).forEach(j => { if (j !== i && P.match[j] === v) P.match[j] = ''; });   // one transcript per video
      P.match[i] = v; P.hand[i] = true; paint(k); }
  });
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-lgo],[data-lretry],[data-lerrx],[data-lclear],[data-lrm]'); if (!t) return;
    const d = t.dataset;
    if (d.lgo){ learn(d.lgo); return; }
    if (d.lretry){ learn(d.lretry); return; }
    if (d.lerrx){ delete ERR[d.lerrx]; paint(d.lerrx); return; }
    if (d.lclear){ delete PEND[d.lclear]; delete DONE[d.lclear]; delete ERR[d.lclear]; paint(d.lclear); return; }
    if (d.lrm){ const [k, id] = d.lrm.split(/:(.*)/s), c = H.channel(k); if (!c || !c.learn) return;
      const before = JSON.stringify(c.learn.rules || []), go = () => { c.learn.rules = (c.learn.rules || []).filter(r => r.id !== id); H.save(); H.changed(); paint(k); };
      if (H.undo) H.undo('Learned rule removed', go, () => { c.learn.rules = JSON.parse(before); H.save(); H.changed(); paint(k); }); else go(); }
  });

  /* ---------- Learn from a channel (decision 59): a separate account that writes in another channel's style ----------
     Its videos come in as the fetcher's zip (manifest.json + transcripts/<id>.srt) or by hand (transcripts, each with its views and upload date).
     The page splits them into popular and less popular by views per day since upload, measures what the popular ones do differently, and sends
     Claude only those differences and short excerpts. Claude proposes the channel's voice and its rules (label "Pattern"); they wait under Rules,
     To review. The channel keeps only the voice, the rules, the fetch date, the video counts and its subscriber count: the videos are dropped. */
  const FETCHER = 'tools/fetch_channel.py';   // in Spine's own folder, wherever it is kept on the computer
  const XP = {};      // k -> {src:'zip'|'manual', vids:[...] (zip), files:[{tr, views, date}] (manual), fetched, subs, msg}: memory only, never saved
  const XERR = {};    // k -> {msg, input}
  const XDONE = {};   // k -> the last run's summary, until new files come in
  const XMIN = 3;     // videos on each side, at least
  const XKEY = k => 'learnx-' + k;
  const xrunning = k => { const m = H.ui.chainModel(XKEY(k)); return !!(m && m.stop); };
  const isLearned = c => !!(c && c.kind === 'learned');
  const formWord = f => f === 'shorts' ? 'Shorts' : f === 'both' ? 'long-form and Shorts' : 'long-form';
  const daysSince = d => { const t = Date.parse(d); return isFinite(t) ? Math.max(1, (Date.now() - t) / 864e5) : NaN; };
  const LONG_ST = ['start', 'brief', 'structure', 'outline', 'write'], SHORT_ST = ['start', 'brief', 'script', 'hook', 'rework', 'texthook', 'write'];

  function fetchRequest(k){
    const c = H.channel(k) || {}, forms = c.form === 'both' ? ['long', 'shorts'] : [c.form === 'shorts' ? 'shorts' : 'long'], link = c.yt || '<the channel\'s YouTube link>', py = SpineCore.onWindows() ? 'py -3.12' : 'python3.12';
    return [`Please run ${forms.length > 1 ? 'these two commands' : 'this'} from Spine's folder on this computer (script-studio, the one that holds tools/ and app/), then tell me where the zip${forms.length > 1 ? 's were' : ' was'} saved:`,
      ...forms.map(f => `${py} "${FETCHER}" "${link}" --form ${f} --top 12 --bottom 12`)].join('\n');
  }

  // the fetcher's zip: {spineLearn:1, channel:{name, handle, url, subscribers}, form, fetched, videos:[{id, title, views, viewsPerDay, uploaded, durationSec, group, transcript, lang}]}
  async function readLearnZip(f){
    if (!H.loadLib) throw inputErr('Zips can\'t be opened here.');
    let Z; try { Z = await H.loadLib('jszip'); } catch { throw new Error('The zip reader didn\'t load. Check your connection, then try again.'); }
    let zip; try { zip = await Z.loadAsync(await f.arrayBuffer()); } catch { throw inputErr(`${f.name} couldn't be opened as a zip.`); }
    const mf = Object.keys(zip.files).filter(n => /(^|\/)manifest\.json$/i.test(n) && !/__MACOSX/.test(n)).sort((a, b) => a.length - b.length)[0];
    if (!mf) throw inputErr(`${f.name} has no manifest.json. Use the zip Claude Code saved (spine-learn_….zip).`);
    let M; try { M = JSON.parse(await zip.files[mf].async('string')); } catch { throw inputErr(`The manifest in ${f.name} couldn't be read.`); }
    if (!M || M.spineLearn !== 1 || !Array.isArray(M.videos)) throw inputErr(`${f.name} isn't a Spine learn zip.`);
    const root = mf.replace(/manifest\.json$/i, ''), vids = [];
    for (const v of M.videos){
      const zf = zip.files[root + (v.transcript || '')] || zip.files[root + `transcripts/${v.id}.srt`] || zip.files[v.transcript || ''];
      const text = zf && !zf.dir ? await zf.async('string') : '', tr = text.trim() ? readTranscript(String(v.id || 'video') + '.srt', text) : null;
      if (!tr || !tr.cues.length) continue;
      const views = num(v.views), vpd = num(v.viewsPerDay);
      vids.push({id:String(v.id || ''), title:String(v.title || ''), views:isFinite(views) ? views : NaN, vpd:isFinite(vpd) ? vpd : isFinite(views) ? views / daysSince(v.uploaded) : NaN,
        dur:num(v.durationSec) || tr.dur || 0, group:v.group === 'top' || v.group === 'bottom' ? v.group : '', tr});
    }
    if (!vids.length) throw inputErr(`${f.name} has no transcripts Spine could read.`);
    return {vids, fetched:String(M.fetched || '').slice(0, 10), subs:num((M.channel || {}).subscribers) || 0};
  }
  async function addZips(k, files){
    delete XDONE[k]; delete XERR[k];
    const got = [], bad = []; let fetched = '', subs = 0;
    for (const f of files){ try { const r = await readLearnZip(f); got.push(...r.vids); fetched = r.fetched > fetched ? r.fetched : fetched; subs = subs || r.subs; } catch (e){ bad.push(e && e.message || f.name + ' couldn\'t be read.'); } }
    if (!got.length){ XERR[k] = {msg:bad[0] || 'Nothing in that zip could be read.', input:true}; paintX(k); return; }   // what is already added stays
    const P = XP[k] && XP[k].src === 'zip' ? XP[k] : (XP[k] = {src:'zip', vids:[], files:[], fetched:'', subs:0, msg:''});
    const seen = new Set(P.vids.map(v => v.id)); got.forEach(v => { if (!v.id || !seen.has(v.id)){ P.vids.push(v); seen.add(v.id); } });
    P.fetched = fetched || P.fetched; P.subs = subs || P.subs;
    P.msg = bad.join(' ');
    paintX(k);
  }
  async function addManual(k, files){
    delete XDONE[k]; delete XERR[k];
    const got = [], skipped = [];
    for (const x of files){ let t = ''; try { t = await x.text(); } catch {} const r = t.trim() ? readTranscript(x.name, t) : null; if (r && r.cues.length) got.push({tr:r, views:'', date:''}); else skipped.push(x.name); }
    const msg = skipped.length ? `Not read: ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ' and ' + (skipped.length - 3) + ' more' : ''}. They had no text.` : '';
    if (!got.length){ XERR[k] = {msg, input:true}; paintX(k); return; }   // what is already added stays
    const P = XP[k] && XP[k].src === 'manual' ? XP[k] : (XP[k] = {src:'manual', vids:[], files:[], fetched:'', subs:0, msg:''});
    P.files.push(...got); P.msg = msg;
    paintX(k);
  }
  // the videos a run uses: the zip's, or the hand-added files that have both their views and their upload date
  function xvids(P){
    if (P.src === 'zip') return P.vids;
    return P.files.map(f => { const views = num(f.views), days = daysSince(f.date);
      return isFinite(views) && views >= 0 && isFinite(days) ? {id:'', title:baseName(f.tr.name), views, vpd:views / days, dur:f.tr.dur, group:'', tr:f.tr} : null; }).filter(Boolean);
  }
  // popular against less popular: the zip's groups when it has them, else by views per day since upload (the middle one goes when the count is odd)
  function splitX(vids){
    if (vids.length && vids.every(v => v.group)) return {top:vids.filter(v => v.group === 'top'), bottom:vids.filter(v => v.group === 'bottom')};
    const r = [...vids].sort((a, b) => (isFinite(b.vpd) ? b.vpd : -1) - (isFinite(a.vpd) ? a.vpd : -1)), h = Math.floor(r.length / 2);
    return {top:r.slice(0, h), bottom:r.slice(r.length - h)};
  }

  /* what the page measures in each video */
  const OPEN_F = [
    ['question', 'opening', 'open on a question', t => /\?/.test(t) || /^\W*(why|what|how|who|when|where|is|are|do|does|can|kya|kyun|kyon|kaise|kab|kaun|kahan)\b/i.test(t)],
    ['you', 'opening', 'talk to the viewer as "you" in the opening', t => /\b(you|your|you're|aap|aapka|aapko|tum|tumhara)\b/i.test(t)],
    ['promise', 'promise', 'say early what the viewer will get from the video', t => /\b(in this video|by the end|you'?ll (learn|see|know|find)|i'?ll (show|tell|explain)|let'?s (find out|see)|here'?s (why|how|what)|is video mein|aaj hum|aaj main)\b/i.test(t)],
    ['story', 'opening', 'open on a scene or a story', t => /\b(imagine|one day|picture this|last (year|week|month)|when i was|ek din|socho)\b/i.test(t)],
    // "main" (Hindi for I, and for in) and a bare "hi" (a Hindi particle) are left out: they are other words too often
    ['me', 'opening', 'open in the first person', t => /\b(i|i'm|i've|my|maine|mera|meri|mujhe)\b/i.test(t)],
    ['greet', 'opening', 'open with a greeting or a welcome', t => /\b(hello|hey|namaste|welcome|what'?s up|hi[,!]? (?:guys|everyone|everybody|friends|there|all|folks|i'?m))\b/i.test(t)],
    ['figure', 'opening', 'put a figure in the opening', t => /\d|\b(million|billion|crore|lakh|thousand|hundred|percent)\b/i.test(t)],
  ];
  const END_F = [
    ['cta', 'ending', 'end by asking for a subscribe, a like or a comment', t => /\b(subscribe|(?:hit|smash|press|tap|leave|drop|give)\b[^.!?]{0,20}\b(?:like|comment|bell)|like (?:and|this video|the video|button|karo|kar|karein|kijiye)|comment(?:s)? (?:below|section|karo|mein)|in the comments|follow (?:me|us|for)|bell icon|share (?:this|the video|karo|it with))\b/i.test(t)],
    ['next', 'ending', 'end by pointing to another video', t => /\b(next video|watch this|this video next|agla video|link)\b/i.test(t)],
    ['question', 'ending', 'end on a question to the viewer', t => /\?/.test(t)],
    ['recap', 'ending', 'end with a short recap of the point', t => /\b(so that'?s|in short|to sum up|the point is|bottom line|toh yeh tha|so basically)\b/i.test(t)],
  ];
  const RATE_F = [
    ['you', 'device', '"you" and "your" per thousand words', /\b(you|your|you're|aap|aapka|aapko|tum)\b/gi],
    ['me', 'device', 'first person ("I", "my") per thousand words', /\b(i|i'm|i've|my|maine|mera|mujhe)\b/gi],
    ['questions', 'device', 'questions per thousand words', /\?/g],
    ['contrast', 'device', 'turns ("but", "however") per thousand words', /\b(but|however|lekin|magar)\b/gi],
    ['example', 'device', 'examples ("for example", "say you") per thousand words', /\b(for example|for instance|jaise|say you|let'?s say)\b/gi],
    ['markers', 'structure', 'signposts ("first", "next", "finally") per thousand words', /\b(first|second|third|next|finally|step|pehla|doosra)\b/gi],
  ];
  function measureX(v){
    const c = v.tr.cues, all = c.map(x => x.text).join(' '), W = words(all), n = W.length || 1, timed = v.tr.timed;
    const open = timed ? c.filter(x => x.s < 30).map(x => x.text).join(' ') : W.slice(0, 80).join(' ');
    const close = timed ? c.filter(x => x.e > v.tr.dur - 20).map(x => x.text).join(' ') : W.slice(-50).join(' ');
    const M = window.SpineMeasure, punct = (all.match(/[.!?।]/g) || []).length >= n / 40, sl = punct && M ? M.sentences(all).map(s => words(s).length) : [];
    const rate = {}; RATE_F.forEach(([k, , , re]) => { rate[k] = (all.match(re) || []).length / n * 1000; });
    return {open:words(open).slice(0, 80).join(' '), close:words(close).slice(-50).join(' '), wpm:timed && v.tr.dur ? n / (v.tr.dur / 60) : NaN,
      sent:sl.length ? median(sl) : NaN, short:sl.length ? sl.filter(x => x < 8).length / sl.length : NaN, part:n / (1 + (all.match(RATE_F[5][3]) || []).length), rate, toks:toks(all)};
  }
  function compareX(top, bottom, subs){
    const T = top.map(v => ({v, m:measureX(v)})), B = bottom.map(v => ({v, m:measureX(v)})), pats = [];
    const add = p => pats.push({...p, id:'P' + (pats.length + 1)});
    [[OPEN_F, 'open'], [END_F, 'close']].forEach(([F, side]) => F.forEach(([, kind, name, test]) => {
      const t = T.filter(x => test(x.m[side])).length, b = B.filter(x => test(x.m[side])).length, a = t / T.length, z = b / B.length;
      if (a - z >= 0.34 && t >= 2) add({kind, text:`More of the popular videos ${name} (${t} of ${T.length}, against ${b} of ${B.length} of the others)`, n:t});
      else if (z - a >= 0.34 && T.length - t >= 2) add({kind, text:`Fewer of the popular videos ${name} (${t} of ${T.length}, against ${b} of ${B.length} of the others)`, n:T.length - t});
    }));
    const numeric = (kind, name, get, fmt) => {
      const a = T.map(x => get(x.m)).filter(isFinite), b = B.map(x => get(x.m)).filter(isFinite); if (a.length < 2 || b.length < 2) return;
      const ma = median(a), mb = median(b); if (!ma || !mb || (ma / mb < 1.25 && mb / ma < 1.25)) return;
      const hi = ma > mb, n = T.filter(x => isFinite(get(x.m)) && (hi ? get(x.m) > mb : get(x.m) < mb)).length;
      if (n >= 2) add({kind, text:`${name}: ${hi ? 'higher' : 'lower'} in the popular videos (typically ${fmt(ma)}, against ${fmt(mb)})`, n});
    };
    const r1 = x => String(Math.round(x)), pc = x => Math.round(x * 100) + '%';
    numeric('pacing', 'Words per minute', m => m.wpm, r1);
    numeric('pacing', 'Typical sentence length in words', m => m.sent, r1);
    numeric('pacing', 'Share of short sentences (under eight words)', m => m.short, pc);
    numeric('structure', 'Words between signposts (part length)', m => m.part, r1);
    RATE_F.forEach(([k, kind, name]) => numeric(kind, cap1(name), m => m.rate[k], x => x.toFixed(1)));
    // phrases most popular videos share and the others rarely say, and the other way round
    const grams = list => list.map(x => { const g = new Set(), t = x.m.toks; for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= t.length; i++) g.add(t.slice(i, i + n).join(' ')); return g; });
    const GT = grams(T), GB = grams(B), cnt = (G, g) => G.filter(s => s.has(g)).length, found = [];
    const look = (G1, G2, n1, n2, side) => { const all = new Set(); G1.forEach(s => s.forEach(g => all.add(g)));
      all.forEach(g => { const a = cnt(G1, g); if (a < Math.max(2, Math.ceil(n1 / 2))) return; const b = cnt(G2, g); if (b > Math.floor(n2 / 6)) return; found.push({g, a, b, side, n:g.split(' ').length}); }); };
    look(GT, GB, T.length, B.length, 'top'); look(GB, GT, B.length, T.length, 'bottom');
    const keep = found.filter(p => !found.some(q => q !== p && q.side === p.side && q.n > p.n && q.a >= p.a && (' ' + q.g + ' ').includes(' ' + p.g + ' ')))
      .sort((x, y) => y.a - x.a || y.n - x.n);
    keep.filter(p => p.side === 'top').slice(0, 5).forEach(p => add({kind:'phrase', text:`Popular videos say "${p.g}" (${p.a} of ${T.length}; ${p.b} of ${B.length} of the others)`, n:p.a}));
    keep.filter(p => p.side === 'bottom').slice(0, 5).forEach(p => add({kind:'phrase', text:`Less popular videos say "${p.g}" (${p.a} of ${B.length}); the popular ones rarely do (${p.b} of ${T.length})`, n:T.length - p.b}));
    // broke out: views beyond the channel's subscribers, as a category only
    const out = v => subs > 0 && isFinite(v.views) ? (v.views >= subs ? 'broke out' : 'typical') : '';
    const bo = side => side.filter(x => out(x.v) === 'broke out').length;
    const breakout = subs > 0 ? `Broke out beyond the channel's subscribers: ${bo(T)} of the ${T.length} popular videos, ${bo(B)} of the ${B.length} others.` : '';
    const ex = (side, L) => side.slice(0, 6).map((x, i) => ({v:L + (i + 1), cat:out(x.v), open:cap(x.m.open, 40), close:cap(x.m.close, 25)}));
    return {pats, T, B, breakout, ex:{top:ex(T, 'T'), bottom:ex(B, 'B')}};
  }
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
  function analyseX(k, P){
    const vids = xvids(P);
    if (P.src === 'manual' && P.files.length && vids.length < P.files.length) throw inputErr('Give every transcript its views and its upload date first.');
    const {top, bottom} = splitX(vids);
    if (top.length < XMIN || bottom.length < XMIN) throw inputErr(`Spine needs at least ${XMIN * 2} videos: ${XMIN} popular and ${XMIN} less popular.`);
    const c = H.channel(k) || {}, subs = num(c.subs) || P.subs || 0, A = compareX(top, bottom, subs);
    if (!A.pats.length) throw inputErr('The popular videos don\'t differ clearly enough from the others to learn from. Add more videos, then try again.');
    return {...A, vids:[...top, ...bottom], m:top.length + bottom.length, top:top.length, bottom:bottom.length,
      steps:[['Read the videos', `${top.length + bottom.length} videos`], ['Compare popular and less popular', `${A.pats.length} difference${A.pats.length === 1 ? '' : 's'}`]]};
  }
  function xprompt(k, A){
    const c = H.channel(k) || {}, form = c.form || 'long', have = [...((c.learn || {}).rules || []), ...((c.learn || {}).props || [])].map(r => r.title);
    const stages = form === 'shorts' ? SHORT_ST : form === 'both' ? [...new Set([...LONG_ST, ...SHORT_ST])] : LONG_ST;
    const L = [
      'Job: learn a channel\'s style from its popular videos, as a voice and rules for writing new scripts in that style.',
      `Channel: ${chanName(k)}. Videos: ${formWord(form)}.`,
      'The page compared the channel\'s popular videos (most views per day since upload) with its less popular ones. You get the measured differences and short excerpts of openings and closings. You never see a whole transcript.',
      'Return:',
      '- voice: three to six short lines on how the channel sounds (who speaks, tone, pace, how it talks to the viewer, its devices), written as instructions a writer can follow.',
      '- rules: at most six, each a lesson for writing a new script the way the popular videos are made, resting on the differences below.',
      'Rules are lessons, never data:',
      '- No numbers, percentages, counts, times or dates anywhere in a rule or the voice.',
      '- No video titles, and never quote the excerpts. A phrase may be named in at most six words.',
      '- title: an instruction, under twelve words. why: one or two sentences on why it seems to work for this channel (it was seen more in popular videos; it is not proven). better: what to do, as a lesson, with a short made-up example if it helps.',
      `- stage: one of ${stages.join(', ')}. kind: "substance" (story, structure, opening, ending) or "wording" (phrases, sentence habits).${form === 'both' ? ' form: "longform", "shorts" or "any".' : ''}`,
      '- spot: how Claude should spot it in a new script; start with "Claude:".',
      '- patterns: the ids (P1, P2, ...) of the differences the rule rests on.',
      '- Don\'t make a rule from the videos\' topics. If nothing differs clearly, return no rules.',
      have.length ? '- The channel already has these rules; don\'t repeat them or say the same thing again:\n' + have.map(t => '  - ' + t).join('\n') : '',
      `Answer with JSON only: {"language": "...", "voice": ["..."], "rules": [{"title": "...", "why": "...", "better": "...", "stage": "write", "kind": "substance",${form === 'both' ? ' "form": "any",' : ''} "spot": "Claude: ...", "patterns": ["P1"]}]}`,
      '',
      `Videos read: ${A.top} popular, ${A.bottom} less popular.`,
      A.breakout,
      '', 'Differences:', ...A.pats.map(p => `${p.id} (${p.kind}) ${p.text}.`),
    ];
    ['top', 'bottom'].forEach(g => { L.push('', `${g === 'top' ? 'Popular' : 'Less popular'} videos (${g === 'top' ? 'T' : 'B'}), how they open and close${A.breakout ? ' (broke out = viewed beyond the channel\'s subscribers)' : ''}:`);
      A.ex[g].forEach(e => L.push(`- ${e.v}${e.cat ? ' (' + e.cat + ')' : ''} opens "${e.open}" · closes "${e.close}"`)); });
    return L.filter(x => x !== '').join('\n').replace(/\nDifferences:/, '\n\nDifferences:');
  }
  const ctoks = s => new Set(toks(s).filter(t => t.length > 3));
  const similar = (a, b) => { const A = ctoks(a), B = ctoks(b); if (!A.size || !B.size) return false; let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i) >= 0.5; };
  function toX(k, ans, A, scrub){
    const c = H.channel(k), L = c.learn, cf = c.form || 'long', today = new Date().toISOString().slice(0, 10);
    const lang = scrub(String((ans && ans.language) || '').replace(/\(.*?\)/g, '').trim()).replace(/[.]$/, '') || 'the channel\'s language';
    const byId = Object.fromEntries(A.pats.map(p => [p.id, p])), have = [...(L.rules || []), ...(L.props || [])].map(r => r.title), out = [];
    (Array.isArray(ans && ans.rules) ? ans.rules : []).slice(0, 6).forEach(r => {
      const used = [].concat(r.patterns || []).map(x => byId[String(x).trim()]).filter(Boolean), n = Math.max(0, ...used.map(p => p.n));
      const title = scrub(r.title).replace(/[.]$/, ''), why = scrub(r.why), better = scrub(r.better);
      let spot = scrub(r.spot); if (!/^Claude\b/.test(spot)) spot = 'Claude: ' + (spot || 'flags a script that doesn\'t follow this.');
      if (!title || !why || n < 2 || have.concat(out.map(x => x.title)).some(t => similar(t, title))) return;
      const form = cf === 'shorts' ? 'shorts' : cf === 'both' ? (['longform', 'shorts', 'any'].includes(r.form) ? r.form : 'any') : 'longform';
      let stage = String(r.stage || '').toLowerCase().trim();
      const ok = form === 'shorts' ? SHORT_ST : form === 'longform' ? LONG_ST : LONG_ST.filter(s => SHORT_ST.includes(s));
      if (!ok.includes(stage)) stage = form === 'shorts' && /structure|outline/.test(stage) ? 'script' : 'write';
      L.seq = (L.seq || 0) + 1;
      out.push({id:`X-${k}-${String(L.seq).padStart(2, '0')}`, set:'learn-' + k, layer:'channel', form, stage, kind:r.kind === 'wording' ? 'wording' : 'substance', title, why, better, spot, when_needed:'',
        label:'Pattern', weight:'normal', evidence:`Seen in ${n} of ${A.top} popular videos`, language:lang, learned:today});
    });
    const voice = [].concat(ans && ans.voice || []).flatMap(v => String(v).split(/\n+/)).map(v => scrub(v.replace(/^[-•*\s]+/, ''))).filter(Boolean).slice(0, 6);
    return {rules:out, voice, lang};
  }
  function learnX(k){
    const P = XP[k], c = H.channel(k); if (!P || !c || xrunning(k)) return;
    c.learn = c.learn || {props:[], rules:[]};
    delete XERR[k]; delete XDONE[k];
    let A; try { A = analyseX(k, P); } catch (e){ XERR[k] = {msg:(e && e.message) || 'Something went wrong. Try again.', input:!!e && e.code === 'input'}; paintX(k); return; }
    const scrub = scrubber(A.vids.map(v => v.tr), A.vids.map(v => ({title:v.title, name:v.title}))); let got = {rules:[], voice:[], lang:''};
    const local = ([name, label]) => [{name, st:'done', label:() => label, call:async () => null, apply(){}}];
    H.ui.chainRun(XKEY(k), 'Learning from ' + (c.name || 'this channel'), [...A.steps.map(local), [{name:'Claude writes the voice and rules',
      async call({signal}){ if (!window.SpineCore) throw Object.assign(new Error('Spine\'s core didn\'t load. Reload the page, then try again.'), {code:'core'});
        return SpineCore.ask(xprompt(k, A), {tier:'complex', json:true, signal}); },
      apply(ans){ got = toX(k, ans, A, scrub); }}]],
      {par:1, free:true, redraw:() => paintX(k), done(){
        const L = c.learn;
        L.props = (L.props || []).concat(got.rules);
        if (got.voice.length) L.voiceProp = {lines:got.voice, at:Date.now()};
        keepSpeech(c, A.vids.map(v => v.tr));
        const langs = {}; A.vids.forEach(v => { const l = v.tr.lang || 'English'; langs[l] = (langs[l] || 0) + 1; });
        c.langs = Object.entries(langs).map(([lang, n]) => ({lang, n})).sort((a, b) => b.n - a.n);
        if (!num(c.subs) && P.subs) c.subs = P.subs;
        L.last = XDONE[k] = {at:Date.now(), fetched:P.fetched || new Date().toISOString().slice(0, 10), m:A.m, top:A.top, bottom:A.bottom, n:got.rules.length, voice:got.voice.length, lang:got.lang};
        if (XP[k] === P) delete XP[k];   // the videos are dropped: only the voice, the rules, the date and the counts stay
        H.save(); H.changed(); paintX(k);
      }});
  }

  /* ---------- the learned channel's card ---------- */
  const fmtDate = d => { const t = Date.parse(d); return isFinite(t) ? new Date(t).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : ''; };
  function xinner(k){
    const {esc, ico, srow} = H, ui = H.ui, c = H.channel(k) || {}, L = c.learn || {}, P = XP[k], E = XERR[k], d = XDONE[k], prog = ui.chainModel(XKEY(k)), busy = xrunning(k);
    const last = L.last, inUse = (L.rules || []).length;
    let h = srow(`${ico('spark')}Learn from its videos`, last ? `Learned on ${esc(fmtDate(last.at))} from ${last.m} videos (${last.top} popular, ${last.bottom} less popular)${last.fetched ? ', fetched ' + esc(fmtDate(last.fetched)) : ''}` : 'Nothing learned yet',
      inUse ? `<span class="tag" tabindex="0" data-tip="Approved, and used for this channel's scripts">${inUse} in use</span>` : '');
    h += `<p class="ln-say">Spine reads this channel's popular and less popular videos and learns what the popular ones do differently. It keeps only what it learns, never the transcripts.</p>`;
    h += srow('1. Get its videos', 'Copies a request for a Claude Code chat on this computer. It saves a zip of the channel\'s videos and says where.', `<button class="btn sm" data-lxcopy="${k}" ${busy ? 'disabled' : ''}>${ico('copy')}Get them with Claude Code</button>`);
    const zipIn = P && P.src === 'zip' ? P.vids.length : 0;
    h += `<div class="lx-drop-wrap"><label class="lx-drop ${busy ? 'ln-off' : ''} ${zipIn ? 'has' : ''}" data-ldrop="${k}">${ico(zipIn ? 'check' : 'file')}<span><b>${zipIn ? `Zip added: ${zipIn} videos` : '2. Drop the spine-learn zip here'}</b><span>${zipIn ? 'Drop or choose another zip to add its videos too' : 'or click to choose it'}</span></span><input type="file" accept=".zip" multiple hidden data-lzip="${k}" ${busy ? 'disabled' : ''}></label></div>`;
    const man = P && P.src === 'manual';
    h += `<details class="howto lx-man" ${man ? 'open' : ''}><summary>${ico('down')}Or add transcripts by hand</summary>
      <p class="lx-hint">Add .txt, .srt or .vtt files, then give each its views and its upload date. Spine ranks them by views per day since upload.</p>
      <label class="btn sm ${busy ? 'ln-off' : ''}">Add transcripts<input type="file" accept=".txt,.srt,.vtt" multiple hidden data-lman="${k}" ${busy ? 'disabled' : ''}></label>
      ${man && P.files.length ? `<div class="lx-tab" role="table" aria-label="Views and upload dates"><div class="lx-tr lx-th" role="row"><span role="columnheader">Transcript</span><span role="columnheader">Views</span><span role="columnheader">Upload date</span><span></span></div>` +
        P.files.map((f, i) => `<div class="lx-tr" role="row"><span class="ln-n" role="cell" title="${esc(f.tr.name)}">${esc(f.tr.name)}</span><input type="number" min="0" step="1" inputmode="numeric" role="cell" data-lxv="${k}:${i}" value="${esc(f.views)}" aria-label="Views for ${esc(f.tr.name)}" ${busy ? 'disabled' : ''}><input type="date" role="cell" data-lxd="${k}:${i}" value="${esc(f.date)}" aria-label="Upload date for ${esc(f.tr.name)}" ${busy ? 'disabled' : ''}><button class="close-x" data-lxrm="${k}:${i}" aria-label="Remove ${esc(f.tr.name)}" ${busy ? 'disabled' : ''}>${ico('x')}</button></div>`).join('') + '</div>' : ''}
    </details>`;
    if (P && P.msg) h += `<div class="note ln-msg" role="status">${esc(P.msg)}</div>`;
    if (prog) h += ui.progressCard(prog);
    if (E) h += `<div class="ln-pad">${ui.errBox(E.msg, E.input ? '' : `data-lxretry="${k}"`, `data-lxerrx="${k}"`)}</div>`;
    if (d && !P){
      h += `<div class="srowx ln-done"><div class="lbl"><b>${d.n || d.voice ? `Claude proposed ${d.voice ? 'its voice' : ''}${d.voice && d.n ? ' and ' : ''}${d.n ? d.n + ' rule' + (d.n === 1 ? '' : 's') : ''}` : 'Nothing new came out of this'}</b><span>${d.n || d.voice ? 'They\'re under Rules, To review. The videos were dropped.' : 'The popular videos didn\'t differ clearly enough. The videos were dropped.'}</span></div><button class="btn sm" data-set-go="rules" data-chan-first="${k}">Review them</button></div>`;
    } else if (!busy && !(prog && prog.rows.some(r => r.st === 'fail'))){
      const vids = P ? xvids(P) : [], sp = splitX(vids), ready = !!P && sp.top.length >= XMIN && sp.bottom.length >= XMIN && !(P.src === 'manual' && vids.length < P.files.length);
      const why = !P ? 'Add its videos above.' : P.src === 'manual' && vids.length < P.files.length ? `${P.files.length - vids.length} of ${P.files.length} still need views and an upload date.`
        : ready ? `${vids.length} videos: ${sp.top.length} popular, ${sp.bottom.length} less popular.` : `${vids.length} video${vids.length === 1 ? '' : 's'}. At least ${XMIN * 2} are needed.`;
      h += `<div class="srowx ln-go"><div class="lbl"><span data-lxwhy="${k}">${esc(why)}</span></div>${P ? `<button class="btn sm" data-lxclear="${k}">Clear</button>` : ''}<button class="btn primary sm" data-lxgo="${k}" ${ready ? '' : 'disabled'}>${ico('spark')}${last ? 'Learn again' : 'Learn'}</button></div>`;
    }
    const v = (L.voice || {}).lines || [];
    if (v.length) h += `<details class="howto ln-rules"><summary>${ico('down')}Voice in use</summary><ul class="lx-voice">${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
    h += speechHTML(L);
    if (inUse) h += `<details class="howto ln-rules"><summary>${ico('down')}Rules in use</summary><ul>` + L.rules.map(r => `<li><span><b>${esc(r.title)}</b><span class="muted"> · ${esc(r.evidence)}</span></span><button class="close-x" data-lrm="${k}:${esc(r.id)}" aria-label="Stop using this rule" data-tip="Stop using it">${ico('x')}</button></li>`).join('') + '</ul></details>';
    return h;
  }
  function paintX(k){
    const el = document.querySelector(`[data-learnx="${k}"]`); if (!el) return;
    const open = [...el.querySelectorAll('details')].map(x => x.open);
    el.innerHTML = xinner(k);
    el.querySelectorAll('details').forEach((x, i) => { if (open[i]) x.open = true; });
  }
  // the hand-added list's start row, updated as views and dates are typed (no redraw, so the field keeps the cursor)
  function xgoState(k){
    const P = XP[k], b = document.querySelector(`[data-lxgo="${k}"]`), w = document.querySelector(`[data-lxwhy="${k}"]`); if (!P || !b) return;
    const vids = xvids(P), sp = splitX(vids), missing = P.files.length - vids.length, ready = !missing && sp.top.length >= XMIN && sp.bottom.length >= XMIN;
    b.disabled = !ready;
    if (w) w.textContent = missing ? `${missing} of ${P.files.length} still need views and an upload date.` : ready ? `${vids.length} videos: ${sp.top.length} popular, ${sp.bottom.length} less popular.` : `${vids.length} video${vids.length === 1 ? '' : 's'}. At least ${XMIN * 2} are needed.`;
  }
  document.addEventListener('change', e => {
    const z = e.target.closest && e.target.closest('[data-lzip]'); if (z){ const files = [...z.files]; z.value = ''; if (files.length) addZips(z.dataset.lzip, files); return; }
    const m = e.target.closest && e.target.closest('[data-lman]'); if (m){ const files = [...m.files]; m.value = ''; if (files.length) addManual(m.dataset.lman, files); }
  });
  document.addEventListener('input', e => {
    const t = e.target.closest && e.target.closest('[data-lxv],[data-lxd]'); if (!t) return;
    const [k, i] = (t.dataset.lxv || t.dataset.lxd).split(':'), P = XP[k]; if (!P || !P.files[i]) return;
    P.files[i][t.dataset.lxv ? 'views' : 'date'] = t.value; xgoState(k);
  });
  document.addEventListener('dragover', e => { const d = e.target.closest && e.target.closest('[data-ldrop]'); if (d){ e.preventDefault(); d.classList.add('over'); } });
  document.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('[data-ldrop]'); if (d) d.classList.remove('over'); });
  document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('[data-ldrop]'); if (!d) return; e.preventDefault(); d.classList.remove('over');
    const files = [...(e.dataTransfer && e.dataTransfer.files || [])].filter(f => /\.zip$/i.test(f.name)); if (files.length && !xrunning(d.dataset.ldrop)) addZips(d.dataset.ldrop, files); });
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-lxcopy],[data-lxgo],[data-lxretry],[data-lxerrx],[data-lxclear],[data-lxrm]'); if (!t) return;
    const d = t.dataset;
    if (d.lxcopy){ if (!H.copy){ H.notice('Copying isn\'t available on this page.'); return; }
      H.copy(fetchRequest(d.lxcopy)).then(() => H.notice('Copied. Paste it into a Claude Code chat, then drop the zip it saves here.'), err => H.notice((err && err.message) || 'Copying was blocked.')); return; }
    if (d.lxgo){ learnX(d.lxgo); return; }
    if (d.lxretry){ learnX(d.lxretry); return; }
    if (d.lxerrx){ delete XERR[d.lxerrx]; paintX(d.lxerrx); return; }
    if (d.lxclear){ delete XP[d.lxclear]; delete XDONE[d.lxclear]; delete XERR[d.lxclear]; paintX(d.lxclear); return; }
    if (d.lxrm){ const [k, i] = d.lxrm.split(':'), P = XP[k]; if (!P) return; P.files.splice(+i, 1); if (!P.files.length) delete XP[k]; paintX(k); }
  });

  /* ---------- To review: a learned channel's proposals can be edited before they're approved ---------- */
  let EDIT = null;   // the id of the proposal being edited
  function editHTML(it){
    const {esc} = H, c = H.channel(it.chan) || {}, L = c.learn || {};
    if (it.voice){ const v = (L.voiceProp || {}).lines || [];
      return `<div class="lx-edit"><label class="label" for="lxe-voice">How ${esc(c.name)} sounds, one line each</label><textarea id="lxe-voice" data-lxe="voice" rows="${Math.max(4, v.length + 1)}">${esc(v.join('\n'))}</textarea></div>`; }
    const r = (L.props || []).find(x => 'lp-' + x.id === it.id) || {};
    return `<div class="lx-edit"><label class="label" for="lxe-t">Rule</label><input type="text" id="lxe-t" data-lxe="title" value="${esc(r.title)}">
      <label class="label" for="lxe-w">Why</label><textarea id="lxe-w" data-lxe="why" rows="2">${esc(r.why)}</textarea>
      <label class="label" for="lxe-b">Better</label><textarea id="lxe-b" data-lxe="better" rows="2">${esc(r.better || '')}</textarea></div>`;
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-lrvedit],[data-lrvsave],[data-lrvcancel]'); if (!t) return;
    if (t.dataset.lrvedit){ EDIT = t.dataset.lrvedit; H.changed(); const f = document.querySelector('[data-lxe]'); if (f) f.focus(); return; }
    if (t.dataset.lrvcancel){ EDIT = null; H.changed(); return; }
    const id = t.dataset.lrvsave, row = t.closest('.rvrow'), val = n => { const f = row && row.querySelector(`[data-lxe="${n}"]`); return f ? f.value.trim() : null; };
    for (const [k, c] of allChans()){
      if (id === 'lv-' + k && c.learn.voiceProp){ const v = (val('voice') || '').split(/\n+/).map(x => x.trim()).filter(Boolean); if (!v.length){ H.notice('Write at least one line.'); return; } c.learn.voiceProp.lines = v.slice(0, 8); break; }
      const r = (c.learn.props || []).find(x => 'lp-' + x.id === id);
      if (r){ const ti = val('title'), wy = val('why'); if (!ti || !wy){ H.notice('A rule needs its title and its why.'); return; } r.title = ti.replace(/[.]$/, ''); r.why = wy; r.better = val('better') || ''; r.edited = true; break; }
    }
    EDIT = null; H.save(); H.changed();
  });

  /* ---------- what the page asks of it ---------- */
  const allChans = () => (H && H.channels ? H.channels() : []).map(k => [k, H.channel(k)]).filter(([, c]) => c && c.learn);
  const learnedName = c => isLearned(c) ? `${c.name} · learned from its videos` : `${c.name} · learned wording`;
  const api = {
    init(host){ H = host; window.SpineLearnRead.init(host); },
    cardHTML: k => isLearned(H.channel(k)) ? `<div class="card sgroup ln" data-learnx="${k}">${xinner(k)}</div>` : `<div class="card sgroup ln" data-learn="${k}">${inner(k)}</div>`,
    setTranscripts,
    isLearned: k => isLearned(H.channel(k)),
    fetchRequest,
    // To review: one item per proposal, in reviewHTML's shape plus `more` (escaped HTML), learn:true and, for a learned channel, edit (and editHTML while edited).
    // only: a channel's key, so a channel's review shows only its own proposals
    reviewItems(only){
      const {esc} = H;
      return allChans().filter(([k]) => only == null || k === only).flatMap(([k, c]) => {
        const lrn = isLearned(c), items = [];
        if (lrn && c.learn.voiceProp && (c.learn.voiceProp.lines || []).length){
          const it = {id:'lv-' + k, voice:true, learn:true, edit:true, chan:k, set:'learn-' + k, title:`How ${c.name} sounds`, setName:`${c.name} · voice`, from:(c.learn.voice || {}).lines ? 'Current voice' : 'No voice', to:'Voice',
            why:'Used to write every script for this channel.', more:`<ul class="lx-voice">${c.learn.voiceProp.lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`};
          items.push(EDIT === it.id ? {...it, editHTML:editHTML(it)} : it);
        }
        (c.learn.props || []).forEach(r => {
          const it = {id:'lp-' + r.id, rule:r.id, learn:true, edit:lrn, chan:k, set:r.set, title:r.title, setName:learnedName(c), from:'No rule', to:r.label || 'Lead', why:r.why,
            more:`${r.better ? `<div class="rd"><b>Better:</b> ${esc(r.better)}</div>` : ''}<div class="ln-ev">${esc(r.evidence)} · ${esc(r.language)} · ${r.form === 'any' ? 'long-form and Shorts' : r.form === 'shorts' ? 'Shorts' : 'long-form'}${r.edited ? ' · edited' : ''}</div>`};
          items.push(lrn && EDIT === it.id ? {...it, editHTML:editHTML(it)} : it);
        });
        return items;
      });
    },
    // Approve: the rule (or the voice) joins the channel's. Keep as it is: the proposal goes. Returns false when the id isn't a learned proposal.
    decide(id, act){
      for (const [k, c] of allChans()){
        if (id === 'lv-' + k && c.learn.voiceProp){ if (act === 'ok') c.learn.voice = {lines:c.learn.voiceProp.lines, approved:new Date().toISOString().slice(0, 10)}; delete c.learn.voiceProp; if (EDIT === id) EDIT = null; H.save(); return true; }
        const i = (c.learn.props || []).findIndex(r => 'lp-' + r.id === id); if (i < 0) continue;
        const [r] = c.learn.props.splice(i, 1); if (act === 'ok') (c.learn.rules = c.learn.rules || []).push({...r, approved:new Date().toISOString().slice(0, 10)});
        c.learn.kept = (c.learn.kept || 0) + (act === 'ok' ? 0 : 1); if (EDIT === id) EDIT = null; H.save(); return true; }
      return false;
    },
    // the channel's approved rules for a call, in rulesFor's output shape (form: 'longform' | 'shorts'); only that channel's, never another's
    rulesFor(k, stages, form, opts = {}){
      const c = H && H.channel(k); if (!c || !c.learn) return [];
      stages = [].concat(stages);
      return (c.learn.rules || []).filter(r => stages.includes(r.stage) && (r.form === 'any' || r.form === form) && (!opts.judge || /^(Claude|Both)/.test(r.spot || '')))
        .map(r => ({id:r.id, title:r.title, why:r.why, better:r.better || '', when_needed:'', spot:r.spot || '', label:r.label, kind:r.kind, stage:r.stage, language:r.language, layer:'learned'}));
    },
    // a learned channel's approved voice, as lines for the engines ([] when there is none)
    voiceOf: k => { const c = H && H.channel(k); return c && c.learn && c.learn.voice ? (c.learn.voice.lines || []) : []; },
    ruleById(id){ for (const [, c] of allChans()){ const r = (c.learn.rules || []).concat(c.learn.props || []).find(x => x.id === id); if (r) return r; } return null; },
    // which channel a learned rule belongs to (its key and name), or null
    chanOf(r){ const m = /^learn-(.+)$/.exec((r && r.set) || ''), c = m && H.channel(m[1]); return c ? {k:m[1], name:c.name, learned:isLearned(c)} : null; },
    busy: k => running(k) || xrunning(k),
    // for tests: the analysis without the UI
    _t:{readTranscript, readRetentionText, findDrops, phrasePatterns, scrubber, prompt, readLearnZip, splitX, compareX, xprompt, toX, xvids},
  };
  window.SpineLearn = api;
})();
