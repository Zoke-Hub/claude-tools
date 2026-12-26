/* Spine: the Write screen (long-form) and the checks for both forms (window.SpineWrite).
   Built to UI_SPEC_2026-12-05.md (C2, C3, C4, C6, C7, C8, C9, C10, C11 and the Write notes 17 to 30, 39 to 44).
   The page hands over its state and helpers once, with SpineWrite.mount(host); nothing here reaches into the page by name.
   Shared components (tabs, working states, progress card, Discuss, check card, disclosure, click-outside, Esc, FLIP) are the page's own,
   handed over in host.ui; this module has no copies of them. */
(function(){
  'use strict';
  let H = null;                                    // the page's state and helpers (see mount)
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const {NOFIX, UI, resetUI, fold, has, uid, ico, esc, U, spin, btnWork, workLine, errHTML, skelDraft, tabsHTML, setTabs, placeThumbs, flip, partOf,
    selPart, where, partLabel, opts, syncNow, refOf, keyOf, factOf, FSTATE, view, noteBox, listHTML} = window.SpineWriteCards;

  const AUTO_MS = 3000;                            // a part is checked this long after the last change
  const MAX_RUNS = 6;                              // full check runs kept per part, with the checks after each change made since (older ones drop with their checks)

  /* ---------- jobs: the page's JOBS, so its Stop / Try again / dismiss buttons work on these too ---------- */
  // the page's job runner (its Stop / Try again / dismiss buttons work on these too); o.quiet, o.done(ok, err, aborted), o.skel, o.redraw
  const task = (key, label, call, apply, o = {}) => U().run(key, label, call, o.redraw || draw, apply, o);
  const working = k => !!(H.JOBS[k] && H.JOBS[k].ctl);
  function quietStop(k){ const j = H.JOBS[k]; if (j && j.ctl){ j.quiet = true; j.ctl.abort(); } }

  /* ---------- the text width (C8): one setting for Write, Script and Final ---------- */
  const WIDTHS = {narrow:{label:'Narrow', long:600, one:520, two:380}, medium:{label:'Medium', long:720, one:620, two:460}, wide:{label:'Wide', long:900, one:760, two:560}};
  const wkey = () => { let v = null; try { v = localStorage.getItem('ss-textw'); } catch {} return WIDTHS[v] ? v : 'medium'; };
  function applyWidth(){
    const w = WIDTHS[wkey()], r = document.documentElement;
    r.style.setProperty('--textw', w.long + 'px'); r.style.setProperty('--colw1', w.one + 'px'); r.style.setProperty('--colw2', w.two + 'px'); r.dataset.textwidth = wkey();   // not data-textw: that marks the width buttons
  }
  function widthHTML(){
    const k = wkey();
    return `<div class="seg wseg" role="group" aria-label="Text width" data-tip="Text width">${Object.keys(WIDTHS).map(x => `<button type="button" data-textw="${x}" aria-pressed="${x === k}" class="${x === k ? 'on' : ''}">${WIDTHS[x].label}</button>`).join('')}</div>`;
  }
  function setWidth(k){
    if (!WIDTHS[k]) return;
    try { localStorage.setItem('ss-textw', k); } catch {}
    applyWidth();
    $$('.wseg button').forEach(b => { b.classList.toggle('on', b.dataset.textw === k); b.setAttribute('aria-pressed', b.dataset.textw === k); });
    layout();
    window.dispatchEvent(new CustomEvent('spine:textw', {detail:{key:k, px:WIDTHS[k].long}}));
    if (H && H.drawFinal && H.here() === 'final') H.drawFinal();
  }
  // the panel goes over the page when the window can't hold the parts, the chosen width and the panel side by side (note 18, §6 item 10)
  const PARTS_W = 220, RAIL_W = 360, RAIL2_W = 616, PAD = 2 * 32;
  function setOver(w, over){
    if (!w) return;
    const was = w.classList.contains('over'); w.classList.toggle('over', over);
    if (was !== over || w.dataset.panel == null) w.dataset.panel = over ? 'hidden' : 'shown';
  }
  function layout(){
    const W = window.innerWidth, k = WIDTHS[wkey()];
    setOver($('#wWork'), W < PARTS_W + k.long + PAD + RAIL_W);
    layoutShorts();
  }
  function layoutShorts(){
    const w = $('#ssWork'); if (!w || !H) return;
    const W = window.innerWidth, k = WIDTHS[wkey()], both = H.plats().length > 1;
    const page = both ? 2 * k.two + 24 + PAD : k.one + PAD;
    const cols2 = both && W >= page + RAIL2_W;              // parts fold into the dropdown, the panel holds two columns
    const was = w.classList.contains('cols2');
    w.classList.toggle('cols2', cols2); w.classList.toggle('fold', cols2);
    setOver(w, !cols2 && W < PARTS_W + page + RAIL_W);
    if (was !== cols2 && !layoutShorts.busy && H.here() === 's-script'){ layoutShorts.busy = true; try { drawShortsRail(); } finally { layoutShorts.busy = false; } }
  }
  const textWidth = () => WIDTHS[wkey()].long;

  /* ---------- long-form checks: a whole part, the lines around a change, every part ---------- */
  // only full runs count: accepting six changes in a row must not push out the run whose other checks are still open
  function trimRuns(runs, checks){
    const full = runs.filter(r => r.kind !== 'focus'); if (full.length <= MAX_RUNS) return {runs, checks};
    const from = runs.indexOf(full[full.length - MAX_RUNS]), drop = new Set(runs.slice(0, from).map(r => r.id));
    return {runs:runs.slice(from), checks:checks.filter(c => !drop.has(c.run))};
  }
  const keepRuns = d => Object.assign(d, trimRuns(d.runs || [], d.checks || []));
  function checkOf(x, rule, run){
    return {k:H.nextK(), c:x.kind === 'wording' ? 'g' : 'a', t:rule ? rule.title : 'Check this line', why:rule ? rule.why : x.why || '', here:x.why || '',
      tag:rule ? rule.label : '', ev:rule ? (H.ruleTip ? H.ruleTip(rule) : H.LTIP[rule.label]) || '' : '', quote:x.quote || '', now:x.now || '', how:x.how || '',
      opts:!x.now ? [] : [{now:x.now, how:x.how || ''}], note:x.note || '', fact:0, rule:x.rule || '', run};
  }
  async function judgeArgs(p, text, o){
    const L = H.live();
    return {brief:H.briefFor(), part:H.partFor(p), parts:H.partsFor(), partIndex:L.indexOf(p), text, rules:await H.rulesFor('write', {judge:true}), channel:H.chan(), pace:H.S.pace, language:H.curLang(), ...o};
  }
  function checkPart(id, o = {}){
    const p = partOf(id), d = H.DRAFT[id]; if (!p || !d || !H.flatOf(d.t) || H.cutPart(p)){ if (o.done) o.done(false); return false; }
    clearTimeout(UI.timers[id]); delete UI.dirty[id]; quietStop('cf' + id);
    const started = task('c' + id, 'Checking this part…', async x => {
      const text = d.t;
      const [j, f] = await Promise.all([H.LONG().judge(await judgeArgs(p, text, x)), H.LONG().facts({text, signal:x.signal})]);
      return {j, f, flat:H.flatOf(text)};
    }, r => {
      const run = {id:'r' + uid(), at:Date.now(), kind:'full'};
      const fresh = (r.j || []).map(x => { const rule = H.ruleById(x.rule); return rule && rule.label === 'Not supported' ? null : checkOf(x, rule, run.id); }).filter(Boolean).slice(0, 6);
      H.measureLong(p).filter(m => !fresh.some(c => c.rule === m.rule)).forEach(m => fresh.push({k:H.nextK(), c:'a', fact:0, ...H.measuredCheck(m), run:run.id, opts:[],
        quote:H.FIXABLE.has(m.rule) && H.SM.flagged ? H.SM.flagged(H.textOf(d.t), m.rule) : ''}));
      // earlier checks stay (note 24); an earlier open one the new run raises again, and every earlier open measured one, gives way to the new
      d.checks = (d.checks || []).filter(c => H.done[c.k] || c.factId || !(c.measured || fresh.some(n => n.rule === c.rule && fold(n.quote) === fold(c.quote))));
      d.checks.push(...fresh); d.runs = (d.runs || []).concat(run); keepRuns(d);
      d.checked = r.flat; UI.animRun = run.id;
      // the facts this part holds: new claims join, settled ones keep their verdicts, unchecked ones stay while their words are there (note 28)
      const flat = H.flatOf(d.t);
      H.refill(H.FACTS, H.FACTS.filter(x => x.part !== id || x.plat).concat(H.mergeFacts(H.FACTS.filter(x => x.part === id && !x.plat), r.f, {where:{part:id}, has:q => has(flat, q)})));
      H.syncFactMarks();
      if (H.here() === 'write' && location.hash.includes('--facts')) H.drawFacts();
    }, {done:o.done, quiet:o.quiet});
    if (!started && o.done) o.done(false);
    return started;
  }
  // note 23: right after an accept, the accepted words and one sentence either side are checked
  function focusCheck(id, words){
    const p = partOf(id), d = H.DRAFT[id]; if (!p || !d || !words) return;
    task('cf' + id, 'Checking the lines around your change…', async x => H.LONG().judge({...(await judgeArgs(p, d.t, x)), focus:words}), r => {
      const run = {id:'f' + uid(), at:Date.now(), kind:'focus'};
      const open = (d.checks || []).filter(c => !H.done[c.k]);
      const fresh = (r || []).map(x => { const rule = H.ruleById(x.rule); return rule && rule.label === 'Not supported' ? null : {...checkOf(x, rule, run.id), after:1}; })
        .filter(c => c && !open.some(o => o.rule === c.rule && fold(o.quote) === fold(c.quote))).slice(0, 4);
      d.checks = (d.checks || []).concat(fresh); d.runs = (d.runs || []).concat(run); keepRuns(d); UI.animRun = run.id;
    }, {quiet:true});
  }
  // 3 s after the last change in a part, it's checked; typing again restarts the wait and stops a check that's running (note 19)
  function changed(id){
    UI.dirty[id] = 1; clearTimeout(UI.timers[id]);
    quietStop('c' + id); quietStop('cf' + id);
    UI.timers[id] = setTimeout(() => { delete UI.timers[id]; if (UI.dirty[id] && H.here() !== 'home') checkPart(id, {quiet:true}); }, AUTO_MS);
  }
  // Check all: two parts at a time, one Stop
  function checkAll(){
    if (UI.all) return;
    const ids = H.live().filter(p => !H.cutPart(p) && H.hasText(p.id)).map(p => p.id); if (!ids.length) return;
    UI.all = {ids, st:Object.fromEntries(ids.map(i => [i, 'wait'])), stopped:false}; pumpAll(); draw();
  }
  function pumpAll(){
    const A = UI.all; if (!A || A.stopped) return;
    while (A.ids.filter(i => A.st[i] === 'run').length < 2){
      const i = A.ids.find(x => A.st[x] === 'wait'); if (i == null) break;
      A.st[i] = 'run';
      if (!checkPart(i, {quiet:true, done: ok => { if (UI.all !== A) return; A.st[i] = ok ? 'done' : 'err'; pumpAll(); }})) A.st[i] = 'done';
    }
    if (A.ids.every(i => A.st[i] !== 'wait' && A.st[i] !== 'run')) setTimeout(() => { if (UI.all === A){ UI.all = null; draw(); } }, 600);
    draw();
  }
  function stopAll(){ const A = UI.all; if (!A) return; A.stopped = true; A.ids.forEach(i => { if (A.st[i] === 'run') quietStop('c' + i); }); UI.all = null; H.notice('Stopped.'); draw(); }

  /* ---------- drafts on arrival (note 17): every empty part, in order, two at a time, each checked as it lands ---------- */
  // what every job that writes a part is told: the agreed outlines, and how the part before it ends
  const partContext = (L, idx) => ({outlines:L.map(q => (H.oOf(q.id) || {pts:[]}).pts), prevText:idx > 0 && H.DRAFT[L[idx - 1].id] ? H.textOf(H.DRAFT[L[idx - 1].id].t) : ''});
  function draftPart(id, o = {}){
    const L = H.live(), idx = L.findIndex(p => p.id === id), p = L[idx]; if (!p){ if (o.done) o.done(false); return false; }
    const started = task('w' + id, 'Drafting from the outline…', async x => H.LONG().draftPart({brief:H.briefFor(), parts:H.partsFor(), partIndex:idx, ...partContext(L, idx), targetWords:Math.round(p.m * H.wpm()),
      channel:H.chan(), language:H.curLang(), pace:H.S.pace, rules:await H.rulesFor('write'), ...x}), r => {
      const html = H.safeHTML(r.html || ''); if (!H.flatOf(html)) throw Object.assign(new Error('Claude\'s answer came back empty. Try again.'), {code:'bad_json'});
      if (H.hasText(id)) return;   // written by hand while it drafted: the hand wins
      const before = H.snapAll();
      H.DRAFT[id] = {...(H.DRAFT[id] || {}), t:html, notes:r.notes || [], checks:(H.DRAFT[id] || {}).checks || [], runs:(H.DRAFT[id] || {}).runs || []}; delete H.kept[id];
      UI.anim['d' + id] = 1;
      H.pushUndo('Drafted ' + where(p), before);
    }, {quiet:!!o.chain, skel:true, done:(ok, err, ab) => { if (o.done) o.done(ok, err, ab); else if (ok) checkPart(id, {quiet:true}); }});
    if (!started && o.done) o.done(false);
    return started;
  }
  // the page's chainRun (one Stop, Try again per failed row, the C3 progress card): a step per empty part, two at a time; a step drafts its part, then checks it
  const CHAIN = 'wdraft', PHASE = {};   // PHASE[id]: 'check' once a part's draft has landed and its check runs
  const chainSt = id => U().chainStep(CHAIN, id);
  function draftThenCheck(id, signal){
    return new Promise((res, rej) => {
      signal.addEventListener('abort', () => { quietStop('w' + id); quietStop('c' + id); });
      const ok = draftPart(id, {chain:true, done:(fine, err, ab) => {
        if (!fine) return rej(Object.assign(new Error(err || 'Couldn\'t finish'), {code: ab ? 'aborted' : 'draft'}));
        PHASE[id] = 'check'; U().chainTick(CHAIN);
        if (!checkPart(id, {quiet:true, done: () => res()})) res();
      }});
      if (!ok) rej(Object.assign(new Error('Couldn\'t start the draft.'), {code:'draft'}));
    });
  }
  function rowLabel(id, st){
    if (st === 'work') return PHASE[id] === 'check' ? 'Checking…' : 'Drafting…';
    if (st !== 'done') return '';
    const d = H.DRAFT[id], o = d ? (d.checks || []).filter(c => !H.done[c.k]).length : 0; return 'Done' + (o ? ` · ${o} open` : '');
  }
  function startChain(){
    if (!H.DOC) return;
    const ids = H.live().filter(p => !H.cutPart(p) && !H.hasText(p.id) && !working('w' + p.id)).map(p => p.id); if (!ids.length) return;
    ids.forEach(id => delete PHASE[id]);
    U().chainRun(CHAIN, 'Drafting the script', [ids.map(id => { const p = partOf(id);
      return {name:p ? (H.numOf(p) ? H.numOf(p) + '. ' : '') + p.name : '', pid:id, label:st => rowLabel(id, st), call:({signal}) => draftThenCheck(id, signal), apply:() => {}}; })],
      {par:2, redraw:draw});
  }
  function progressHTML(){
    const m = U().chainModel(CHAIN); if (!m) return '';
    return U().progressCard({...m, attrs:`id="wProg" ${m.attrs}`});
  }

  /* ---------- the Write screen ---------- */
  function mountWrite(){
    const sec = document.querySelector('[data-screen="write"]'); if (!sec || sec.dataset.mounted) return;
    sec.dataset.mounted = '1';
    sec.innerHTML = `<div class="work" id="wWork">
      <nav class="parts wparts" id="wParts" aria-label="Parts"></nav>
      <div class="page" id="wPage"><div class="page-in">
        <select class="partsel" id="wSel" aria-label="Part"></select>
        <div class="tip1" id="wTip" hidden><span>Click into any part to edit it. Each part is checked a few seconds after you stop typing.</span><button type="button" class="close-x" id="wTipX" aria-label="Dismiss">${ico('x')}</button></div>
        <div id="wHead"></div>
        <div class="meta" id="wMeta"></div>
        <div id="wProgSlot"></div>
        <div id="wScript"></div>
        <div class="next"><button type="button" class="btn primary" data-go="final">Final${ico('arrow', 'i')}</button></div>
      </div></div>
      <aside class="rail" id="wRail" data-sel-owner>
        <div class="rh"><h3 id="wRailTitle"></h3><button type="button" class="close-x railx" aria-label="Hide">${ico('x', 'i')}</button></div><div class="rtabs"><div id="wTabs"></div></div>
        <div id="wRailBody"></div>
      </aside>
    </div>`;
    bindWrite(sec);
  }
  // a redraw keeps the caret where it was (a check landing while Zoke types must not move it)
  function textLen(node){ let n = 0; const walk = x => { if (x.nodeType === 3){ n += x.nodeValue.length; return; } if (x.nodeName === 'SUP') return; x.childNodes.forEach(walk); }; walk(node); return n; }
  function keepCaret(render){
    const a = document.activeElement, id = a && (a.dataset.wt != null ? '[data-wt="' + a.dataset.wt + '"]' : a.dataset.ctitle != null ? '[data-ctitle="' + a.dataset.ctitle + '"]' : a.id === 'wTitle' ? '#wTitle' : a.matches('[data-dmsg="wd"]') ? '[data-dmsg="wd"]' : null);
    let pos = null;
    if (id && a.isContentEditable){ const s = getSelection(); if (s.rangeCount && a.contains(s.getRangeAt(0).endContainer)){ const r = document.createRange(); r.selectNodeContents(a); r.setEnd(s.getRangeAt(0).endContainer, s.getRangeAt(0).endOffset); pos = textLen(r.cloneContents()); } }
    else if (id && a.selectionStart != null) pos = a.selectionStart;
    render();
    if (!id) return;
    const b = $('#wWork ' + id); if (!b) return;
    b.focus({preventScroll:true});
    if (pos == null) return;
    if (b.selectionStart != null){ b.selectionStart = b.selectionEnd = pos; return; }
    let left = pos; const walk = x => { if (left < 0) return null; if (x.nodeType === 3){ if (left <= x.nodeValue.length){ const r = document.createRange(); r.setStart(x, left); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); left = -1; return; } left -= x.nodeValue.length; return; } if (x.nodeName === 'SUP') return; for (const c of x.childNodes){ walk(c); if (left < 0) return; } };
    walk(b);
  }
  function draw(){
    if (!H) return;
    if (UI.doc !== H.DOC){ resetUI(); UI.doc = H.DOC; }
    mountWrite();
    const L = H.live();
    if (!L.some(p => p.id === H.wSel)) H.wSel = L.length ? L[0].id : -1;
    keepCaret(() => { drawParts(L); drawHead(); drawMeta(L); $('#wProgSlot').innerHTML = progressHTML(); drawScript(L); drawRail(); });
    UI.animRun = null; UI.anim = {};
    H.drawStages(); layout();
  }
  function status(p){
    const id = p.id, d = H.DRAFT[id];
    if (H.cutPart(p)) return '<span class="st empty">Hard cut</span>';
    if (working('w' + id)) return `<span class="st work">${spin()}Drafting…</span>`;
    if (chainSt(id) === 'wait') return '<span class="st empty">Waiting</span>';
    if (H.JOBS['w' + id] && H.JOBS['w' + id].err) return '<span class="st open">Couldn\'t draft</span>';
    if (!d || !H.flatOf(d.t)) return '<span class="st empty">Empty</span>';
    if (working('c' + id) || working('cf' + id)) return `<span class="st work">${spin()}Checking…</span>`;
    if (UI.dirty[id]) return '<span class="st empty">Changed</span>';
    if (H.kept[id]) return '<span class="st ok">Kept</span>';
    const n = (d.checks || []).filter(c => !H.done[c.k]).length;
    return n ? `<span class="st open">${n} open</span>` : d.checked !== H.flatOf(d.t) ? '<span class="st empty">Not checked</span>' : '<span class="st ok">Ready</span>';
  }
  function drawParts(L){
    $('#wParts').innerHTML = '<div class="label">Parts</div>' + L.map(p => `<button type="button" class="part wpart ${p.id === H.wSel ? 'on' : ''}" data-wp="${p.id}"><span class="pnum">${H.numOf(p) || ''}</span><span class="pnm"><span class="pname">${esc(p.name)}</span>${status(p)}</span></button>`).join('');
    $('#wSel').innerHTML = L.map(p => `<option value="${p.id}" ${p.id === H.wSel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  }
  // note 29: the title at the top, editable, with Rewrite and its suggestions kept as options
  function drawHead(){
    const B = H.BRIEF, ideas = B.titleIdeas || [], fresh = UI.fresh.title || new Set(), anim = UI.anim.title || [];
    const t = $('#wTitle');
    const titleHTML = `<h1 class="wtitle" id="wTitle" contenteditable="true" spellcheck="false" data-ph="The video's title" aria-label="The video's title">${esc(B.title || '')}</h1>`;
    $('#wHead').innerHTML = `<div class="wthead">${t && document.activeElement === t ? t.outerHTML : titleHTML}<div class="wtacts">${btnWork('ttl', 'Rewriting…', `<button type="button" class="btn sm" data-wtrw ${(B.title || '').trim() ? '' : 'disabled data-tip="Write a title first"'}>${ico('refresh')}Rewrite</button>`)}</div></div>`
      + noteBox('title', 'What should change in the title?')
      + (ideas.length ? `<div class="tchips wtopts" data-sel-owner>${ideas.map((x, i) => `<span class="tchip ${anim.includes(i) ? 'enter' : ''}" data-flip="title#${i}" ${anim.includes(i) ? `style="animation-delay:${[0, 40, 70][Math.min(anim.indexOf(i), 2)]}ms"` : ''}><button type="button" class="chip ${UI.tpick === i ? 'on' : ''}" data-wtuse="${i}" aria-pressed="${UI.tpick === i}">${esc(x)}${fresh.has(i) ? ' <span class="tag tnew">New</span>' : ''}</button>${ideas.length > 1 ? H.xbtn(`data-wtdel="${i}"`, 'Remove this title') : ''}</span>`).join('')}</div>` : '');
  }
  function drawMeta(L){
    const tw = L.reduce((a, p) => a + (H.DRAFT[p.id] && !H.cutPart(p) ? H.wordsOf(H.DRAFT[p.id].t) : 0), 0), any = L.some(p => !H.cutPart(p) && H.hasText(p.id));
    $('#wMeta').innerHTML = `<span><b>${tw.toLocaleString()}</b> words</span><span><b>${H.mmss(tw / H.wpm())}</b> of ${H.mmss(H.S.target)}</span><span class="end">`
      + (UI.all ? `<button class="btn sm" aria-busy="true" tabindex="-1">${spin()}Checking…</button>` : `<button type="button" class="btn sm" data-wall ${any ? '' : 'disabled data-tip="Nothing to check yet"'}>${ico('check')}Check all</button>`)
      + widthHTML() + `<button type="button" class="btn sm railtoggle" data-rail="wWork">${ico('panel')}Checks</button></span>`;
  }
  function markPart(d){
    const b = H.parseHTML(d.t), doc = b.ownerDocument, wrap = (q, cls, k, sup) => {
      const r = H.findRange(b, q); if (!r) return;
      const s = doc.createElement('span'); s.className = cls + (UI.selK === 'L:' + k && !UI.hlWait ? ' hl' : ''); s.dataset.mark = 'w:' + k;
      try { s.appendChild(r.extractContents()); r.insertNode(s); } catch { return; }
      if (sup){ const x = doc.createElement('sup'); x.className = 'k ' + sup; x.textContent = k; s.after(x); } };
    const cs = d.checks || [];
    cs.forEach(c => { if (!H.done[c.k] && c.quote) wrap(c.quote, {a:'f-sub', r:'f-fact', g:'f-word'}[c.c] || 'f-sub', c.k, c.c || 'a'); });
    cs.forEach(c => { if (H.done[c.k] && (c.acc || c.quote)) wrap(c.st === 'acc' || c.prev ? c.acc || '' : c.quote, 'f-done', c.k, ''); });
    // words with many checks show their first two numbers and "+n" (the rest in its hover text), not a long run of numbers
    let run = [];
    const flush = () => { if (run.length > 3){ const m = doc.createElement('sup'); m.className = 'k more'; m.textContent = '+' + (run.length - 2); m.title = 'Also ' + run.slice(2).map(x => x.textContent).join(', '); run[1].after(m); run.slice(2).forEach(x => x.remove()); } run = []; };
    b.querySelectorAll('sup.k').forEach(x => { if (run.length){ const r = doc.createRange(); r.setStartAfter(run[run.length - 1]); r.setEndBefore(x); if (r.toString().trim()) flush(); } run.push(x); });
    flush();
    return b.innerHTML;
  }
  function takesHTML(p, d){
    const T = d.takes || []; if (!T.length) return '';
    const fresh = UI.fresh['take' + p.id] || new Set(), anim = UI.anim['take' + p.id] || [];
    return T.map((t, i) => `<div class="sugg take ${anim.includes(i) ? 'enter' : ''}" data-flip="take${p.id}#${i}" data-sel-owner>
      <div class="tkh"><b>Take ${t.n}</b>${t.note ? `<span class="muted">${esc(t.note)}</span>` : ''}${fresh.has(i) ? '<span class="tag tnew">New</span>' : ''}${H.xbtn(`data-tkx="${p.id}:${i}"`, 'Remove this take')}</div>
      <div class="tkt ${UI.showAll['tk' + p.id + ':' + i] ? 'all' : ''}">${t.html}</div>
      ${H.wordsOf(t.html) > 150 ? `<button type="button" class="disc" data-tkall="${p.id}:${i}" aria-expanded="${!!UI.showAll['tk' + p.id + ':' + i]}">${ico('down')}<span>${UI.showAll['tk' + p.id + ':' + i] ? 'Show less' : 'Show all'}</span></button>` : ''}
      <div class="acts"><button type="button" class="btn primary sm" data-tkuse="${p.id}:${i}">${ico('check')}Use this take</button><span class="muted">${H.wordsOf(t.html)} words, against ${H.wordsOf(d.t)} now</span></div></div>`).join('');
  }
  function toolsHTML(p){
    const id = p.id;
    if (H.cutPart(p)) return `<div class="tools"><button type="button" class="btn sm" data-wact="segue">${ico('spark')}Try a segue?</button></div>`;
    if (working('w' + id)) return '';
    if (!H.hasText(id)) return `<div class="tools">${btnWork('w' + id, 'Drafting from the outline…', `<button type="button" class="btn primary sm" data-wact="draft">${ico('spark')}Draft from the outline</button>`)}</div>`;
    const d = H.DRAFT[id], fresh = d.checked !== H.flatOf(d.t);
    return `<div class="tools">
      <button type="button" class="btn sm ${H.kept[id] ? 'on' : ''}" data-wact="keep" aria-pressed="${!!H.kept[id]}">${ico('check')}${H.kept[id] ? 'Kept' : 'Keep'}</button>
      ${btnWork('c' + id, 'Checking…', `<button type="button" class="btn sm ${fresh ? 'primary' : ''}" data-wact="check">${ico('check')}Check this part</button>`)}
      ${btnWork('tk' + id, 'Rewriting…', `<button type="button" class="btn sm" data-wact="rw">${ico('refresh')}Rewrite</button>`)}
    </div>${noteBox('part:' + id, 'What should change in this part?')}`;
  }
  function drawScript(L){
    if (!L.length){ $('#wScript').innerHTML = '<div class="empty">No parts yet. Suggest or add them in Structure.</div>'; return; }
    $('#wScript').innerHTML = L.map(p => {
      const id = p.id, d = H.DRAFT[id], on = id === H.wSel, j = H.JOBS['w' + id], ideas = H.CIDEAS[id] || [], vis = ideas.map((t, i) => [t, i]).filter(([, i]) => !H.cdel.has(id + ':' + i));
      const chain = chainSt(id) === 'work';
      let body;
      if (H.cutPart(p)) body = '<div class="block">Hard cut to the sponsor\'s read · about 60 s</div>';
      else if (j && j.ctl) body = (chain ? workLine('w' + id, {noStop:true}) : workLine('w' + id)) + `<div class="peek" data-peek="w${id}">${esc(H.tail(j.peek || ''))}</div>` + skelDraft();
      else body = errHTML('w' + id) + (d && H.flatOf(d.t) ? `<div class="text ${UI.anim['d' + id] ? 'enter' : ''}" contenteditable="true" spellcheck="false" data-wt="${id}">${markPart(d)}</div>`
        : `<div class="text" contenteditable="true" data-wt="${id}" data-ph="Write this part here, or draft it from the outline."></div>`) + (p.sp ? '<div class="block">Sponsor read · from the sponsor\'s brief · about 60 s</div>' : '');
      const fresh = UI.fresh['ct' + id] || new Set();
      const chips = on && UI.open['ct' + id] && vis.length ? `<div class="tchips cideas" data-sel-owner>${vis.map(([t, i]) => `<span class="tchip"><button type="button" class="chip ${UI.cpick[id] === i ? 'on' : ''}" data-cpick="${id}:${i}" aria-pressed="${UI.cpick[id] === i}">${esc(t)}${fresh.has(i) ? ' <span class="tag tnew">New</span>' : ''}</button>${vis.length > 1 ? H.xbtn(`data-cdx="${id}:${i}"`, 'Remove this title') : ''}</span>`).join('')}${btnWork('t' + id, 'Finding title ideas…', `<button type="button" class="btn sm" data-cmore="${id}">${ico('spark')}More ideas</button>`)}</div>` : '';
      const ideasBtn = on && !p.sp && !(UI.open['ct' + id] && vis.length) ? btnWork('t' + id, 'Finding title ideas…', `<button type="button" class="btn sm" data-cideas="${id}">${ico('spark')}Title ideas</button>`) : '';
      return `<div class="sec ${on ? 'sel' : ''}" data-ws="${id}" id="sec${id}">
        <div class="sh"><b>${H.numOf(p) ? H.numOf(p) + '. ' : ''}${p.sp ? esc(p.name) : `<span class="ctitle" contenteditable="true" spellcheck="false" data-ctitle="${id}" aria-label="Chapter title" data-tip="Chapter title: click to change">${esc(p.name)}</span>`}</b><span>${H.mmss(p.m)}</span>${ideasBtn}${status(p)}</div>
        ${chips}${body}${d && on ? takesHTML(p, d) : ''}${on ? toolsHTML(p) : ''}
      </div>`;
    }).join('');
  }
  function drawRail(){
    const p = selPart(), d = p && H.DRAFT[p.id];
    $('#wRailTitle').textContent = p ? partLabel(p) : '';
    const open = d && p && !H.cutPart(p) ? (d.checks || []).filter(c => !H.done[c.k]).length : 0;
    setTabs($('#wTabs'), 'wrail', [['checks', 'Checks', open], ['discuss', 'Discuss', 0], ['outline', 'Outline', 0]], UI.tab, 'Checks, Discuss or Outline');
    const body = UI.tab === 'discuss' ? discussHTML() : UI.tab === 'outline' ? outlineHTML(p) : checksHTML(p, d);
    $('#wRailBody').innerHTML = `<div class="tabpane" data-pane="${UI.tab}">${body}</div>`;
    if (UI.tab === 'discuss'){ U().discuss.fill('wd'); const ta = $('[data-dmsg="wd"]'); if (ta && UI.msg) ta.value = UI.msg; }
  }
  function allHTML(){
    const A = UI.all; if (!A) return '';
    const n = A.ids.length, dn = A.ids.filter(i => A.st[i] === 'done' || A.st[i] === 'err').length, at = Math.min(n, dn + 1);
    return `<div class="rprog">${U().progressCard({title:`Checking ${at} of ${n} parts`, stop:'data-wstop="all"', pct:dn / n * 100, rows:[]})}</div>`;
  }
  function checksHTML(p, d){
    if (!p) return '<div class="rs"><p class="muted rs-empty">No parts yet.</p></div>';
    const cs = d && !H.cutPart(p) ? d.checks || [] : [];
    const views = cs.map(c => view({form:'long', id:p.id, d, c}));
    const busy = working('c' + p.id), hasT = d && H.flatOf(d.t) && !H.cutPart(p);
    let empty = '';
    if (!views.length && !busy){
      if (!hasT) empty = '<p class="muted rs-empty">Nothing to check here yet.</p>';
      else if (UI.dirty[p.id]) empty = '<p class="muted rs-empty">Changed. Checking in a moment…</p>';
      else if (d.checked === H.flatOf(d.t)) empty = '<p class="muted rs-empty">Nothing found in the last check.</p>';
      else empty = `<p class="muted rs-empty">Not checked since the last change.</p><button type="button" class="btn sm" data-wact="check">${ico('check')}Check this part</button>`;
    }
    return allHTML() + `<div class="rs"><div class="label"><span>Checks</span></div><div class="mkey"><span class="f-sub">Substance</span><span class="f-fact">Fact</span><span class="f-word">Wording</span></div>
      ${workLine('c' + p.id)}${workLine('cf' + p.id, {noStop:false})}<div class="cklist">${listHTML(views, d && d.runs, 'L' + p.id)}</div>${empty}</div>
      <div class="rs"><div class="label">Claude's notes</div>${d && (d.notes || []).length ? d.notes.map(n => `<div class="cnote">${esc(n)}</div>`).join('') : '<p class="muted rs-empty">None.</p>'}</div>`;
  }
  function outlineHTML(p){
    const o = p && H.oOf(p.id);
    return `<div class="rs"><div class="label">Agreed outline</div><ul class="points">${(o ? o.pts : []).map(t => `<li><span>${esc(t)}</span></li>`).join('') || '<li><span class="muted">No outline for this part.</span></li>'}</ul></div>`;
  }
  // C4 inside the rail (the page's panel): the selected part is the scope (or the whole script); a rewrite applies at once, with Revert
  const threadOf = () => { const p = selPart(), d = p && H.DRAFT[p.id]; return UI.scopeAll || !p ? (UI.thread || (UI.thread = [])) : d ? (d.thread || (d.thread = [])) : []; };
  const DISCUSS = {
    job: () => { const p = selPart(); return UI.scopeAll || !p ? 'dpall' : 'dp' + p.id; },
    scope: () => { const p = selPart(); return UI.scopeAll || !p ? [{id:'all', label:'The whole script'}] : [{id:'part', label:partLabel(p), x:1}]; },
    unscope(){ UI.scopeAll = true; drawRail(); },
    msgs: () => threadOf().map(m => m.who === 'you' ? m : {who:'claude', text:m.text, chg:m.chg ? m.chg.lines : [], reverted:!!(m.chg && m.chg.reverted)}),
    send: msg => sendDiscuss(msg), revert: n => revertDiscuss(n),
    ph:'Ask about this part, or ask for a change', empty:'Ask about this part, or ask for a change. Changes to a part happen straight away; each one can be reverted.',
  };
  function discussHTML(){ return `<div class="wdisc dpanel inrail">${U().discuss.shell('wd', false)}</div>`; }
  function sendDiscuss(msg){
    const p = selPart(); msg = String(msg || '').trim(); if (!msg) return;
    const whole = UI.scopeAll || !p, d = p && H.DRAFT[p.id];
    const key = whole ? 'dpall' : 'dp' + p.id; if (working(key)) return;
    const T = whole ? (UI.thread || (UI.thread = [])) : (d ? (d.thread || (d.thread = [])) : null);
    if (!T){ H.notice('Write or draft this part first, then talk it through.'); return; }
    const prior = T.map(m => ({who:m.who, text:m.text}));
    T.push({who:'you', text:msg}); UI.msg = '';
    const L = H.live(), idx = L.indexOf(p);
    task(key, 'Thinking…', async x => {
      const on = whole ? {whole:L.filter(q => !H.cutPart(q) && H.hasText(q.id)).map(q => ({name:q.name, text:H.DRAFT[q.id].t}))} : {partIndex:idx, text:d.t, ...partContext(L, idx)};
      return H.LONG().discussPart({brief:H.briefFor(), parts:H.partsFor(), ...on, message:msg, thread:prior, channel:H.chan(), rules:await H.rulesFor('write'), language:H.curLang(), ...x});
    }, r => {
      const m = {who:'claude', text:r.reply || ''};
      if (r.html){
        const old = d.t, html = H.safeHTML(r.html);
        if (H.flatOf(html)){ const before = H.snapAll(); d.t = html; delete H.kept[p.id];
          m.chg = {lines:[`${partLabel(p)} rewritten: ${H.wordsOf(old)} → ${H.wordsOf(html)} words`], before:old, after:html};
          H.pushUndo('Discuss: ' + where(p) + ' rewritten', before); changed(p.id); }
      }
      T.push(m);
    });
  }
  function revertDiscuss(i){
    const p = selPart(), d = p && H.DRAFT[p.id], m = d && (d.thread || [])[i]; if (!m || !m.chg || m.chg.reverted) return;
    if (H.flatOf(d.t) !== H.flatOf(m.chg.after)){ H.notice('That part has changed since. Use Undo in the top bar to go further back.'); return; }
    const before = H.snapAll(); d.t = m.chg.before; m.chg.reverted = true; H.pushUndo('Discuss change reverted in ' + where(p), before); changed(p.id); draw();
  }

  /* ---------- check actions, for both forms ---------- */
  function redrawFor(ref){ if (ref.form === 'long') draw(); else H.drawShorts(); }
  function placeOf(ref){ if (ref.form === 'long') return where(partOf(ref.id)); const P = H.SS[ref.p]; return `${H.PLAT[ref.p].short}, ${H.partName(H.posKey(P, ref.c.part), P.hooks.length > 1)}`; }
  function accept(ref, n){
    const c = ref.c, o = opts(c)[n]; if (!o) return;
    const before = H.snapAll();
    if (ref.form === 'long'){
      const d = ref.d, t = c.quote ? H.replaceQuote(d.t, c.quote, o.now) : null;
      if (!t){ H.notice('Those words have changed since the check. Edit them by hand.'); return; }
      c.prev = d.t; d.t = t; if (d.checked !== undefined) d.checked = H.flatOf(t); delete H.kept[ref.id];
      c.acc = o.now; c.st = 'acc'; c.at = Date.now(); H.done[c.k] = 1;
      H.pushUndo('Change accepted in ' + placeOf(ref), before); H.acceptedVersion(placeOf(ref));
      draw(); focusCheck(ref.id, o.now);
    } else {
      const P = H.SS[ref.p], old = H.plain(H.ptext(ref.p, c.part));
      if (c.find && !old.includes(c.find)){ H.notice('Those words have changed since the check. Edit them by hand.'); return; }
      c.prev = old; P.edit[c.part] = c.find ? old.replace(c.find, () => o.now) : o.now; P.fresh[c.part] = o.now;
      c.acc = o.now; c.st = 'acc'; c.at = Date.now(); P.done[c.id] = 1; H.SS.sel = H.posKey(P, c.part);
      H.pushUndo('Change accepted (' + placeOf(ref) + ')', before); H.acceptedVersion(H.PLAT[ref.p].short);
      H.drawShorts(); focusShort(ref.p, c.part, o.now);
    }
  }
  function reject(ref){
    const c = ref.c, before = H.snapAll(); c.st = 'rej'; c.at = Date.now();
    if (ref.form === 'long') H.done[c.k] = 1; else H.SS[ref.p].done[c.id] = 1;
    H.pushUndo('Check rejected in ' + placeOf(ref), before); redrawFor(ref);
  }
  function reopen(ref){
    const c = ref.c, before = H.snapAll(); c.st = ''; delete c.at;
    if (ref.form === 'long') delete H.done[c.k]; else delete H.SS[ref.p].done[c.id];
    H.pushUndo('Check reopened in ' + placeOf(ref), before); redrawFor(ref);
  }
  // note 42: Revert puts back the line from before the accept, while the accepted words are still there
  function revert(ref){
    const c = ref.c, before = H.snapAll(), gone = () => H.notice('That line has changed since. Use Undo in the top bar to go further back.');
    if (ref.form === 'long'){
      const d = ref.d, t = c.acc && c.quote ? H.replaceQuote(d.t, c.acc, c.quote) : null;
      if (!t) return gone();
      d.t = t; delete H.done[c.k]; c.st = ''; delete c.at; delete c.prev;
      H.pushUndo('Change reverted in ' + placeOf(ref), before); changed(ref.id); draw();
    } else {
      const P = H.SS[ref.p], cur = H.plain(H.ptext(ref.p, c.part));
      if (!c.acc || !cur.includes(c.acc)) return gone();
      P.edit[c.part] = c.find ? cur.replace(c.acc, () => c.find) : c.prev != null ? c.prev : cur; delete P.fresh[c.part];
      delete P.done[c.id]; c.st = ''; delete c.at;
      H.pushUndo('Change reverted (' + placeOf(ref) + ')', before); H.drawShorts(); changedShort(ref.p);
    }
  }
  function dropOpt(ref, n, el){
    const c = ref.c, before = H.snapAll();
    flip('#wRail [data-flip], #ssRail [data-flip]', () => { opts(c).splice(n, 1); syncNow(c); delete UI.fresh[keyOf(ref)]; redrawFor(ref); }, el);
    H.pushUndo('Suggestion removed in ' + placeOf(ref), before);
  }
  // Rewrite on a check (C7.5) and Suggest a fix on a measured one: fix() gives up to three options, added after the ones there
  async function fixArgs(ref, note, x){
    const c = ref.c, f = factOf(ref), why = c.fact && f ? 'The fact check found: ' + (f.note || FSTATE(f)) : c.here || c.why || '';
    if (ref.form === 'long'){
      const p = partOf(ref.id);
      return H.LONG().fix({text:ref.d.t, quote:c.quote, rule:c.fact ? null : H.ruleById(c.rule) || c.rule || null, why, note, context:{brief:H.briefFor(), part:H.partFor(p)},
        rules:await H.rulesFor('write'), channel:H.chan(), language:H.curLang(), pace:H.S.pace, form:'long', ...x});
    }
    const P = H.SS[ref.p], ord = H.order(P), text = H.isTextKey(c.part) ? H.plain(H.ptext(ref.p, c.part)) : ord.filter(k => !H.isTextKey(k)).map(k => H.plain(H.ptext(ref.p, k))).filter(Boolean).join('\n\n');
    return H.SHORT().fix({text, quote:c.find || H.plain(H.ptext(ref.p, c.part)), rule:c.fact ? null : H.ruleById(c.rule) || c.rule || null, why, note, context:{brief:H.briefFor()},
      platform:ref.p, channel:H.chan(), language:H.curLang(), pace:H.S.pace, rules:await H.rulesFor(H.SHORT_STAGES, {plat:ref.p}), ...x});
  }
  function rewrite(ref, note){
    const k = keyOf(ref); UI.note = null;
    task('rw' + k, note === '' ? 'Finding a fix…' : 'Rewriting…', x => fixArgs(ref, note, x), r => {
      const c = ref.c, list = opts(c), got = (r && r.options || []).filter(o => o && o.now && !list.some(y => fold(y.now) === fold(o.now)));
      if (!got.length){ c.note = (r && r.note) || NOFIX; return; }
      c.note = ''; const from = list.length; list.push(...got.map(o => ({now:o.now, how:o.how || ''}))); syncNow(c);
      UI.fresh[k] = new Set(got.map((_, i) => from + i)); UI.anim[k] = got.map((_, i) => from + i);
    }, {redraw:() => redrawFor(ref)});
  }
  function select(key, fromMark){
    if (UI.selK === key && !fromMark){ clearSel(); return; }
    UI.selK = key; UI.hlWait = true;
    const ref = refOf(key); if (!ref){ UI.hlWait = false; return; }
    if (ref.form === 'long'){ if (UI.tab !== 'checks') U().xswap($('#wRailBody'), () => { UI.tab = 'checks'; draw(); }); else draw(); }
    else { UI.sTab = ref.p; H.SS.sel = H.posKey(H.SS[ref.p], ref.c.part); H.drawShorts(); }
    const card = document.querySelector(`.ck[data-ck="${CSS.escape(key)}"]`); if (card) card.scrollIntoView({block:'nearest', behavior:U().smooth()});
    if (fromMark) showLine(true); else setTimeout(showLine, 150);   // the card first, then its line (note 25)
  }
  function showLine(noScroll){
    UI.hlWait = false;
    const key = UI.selK; if (!key) return;
    const ref = refOf(key); if (!ref) return;
    const sel = ref.form === 'long' ? `[data-mark="w:${ref.c.k}"]` : `[data-mark="${ref.p}:${ref.c.id}"]`;
    $$('.hl').forEach(x => { if (!x.matches(sel)) x.classList.remove('hl'); });
    const m = document.querySelector(sel); if (!m) return;
    m.classList.add('hl'); if (noScroll !== true) m.scrollIntoView({block:'center', behavior:U().smooth()});
  }
  function clearSel(){ if (!UI.selK) return; UI.selK = null; $$('.ck.on').forEach(x => x.classList.remove('on')); $$('.hl').forEach(x => x.classList.remove('hl')); }

  /* ---------- Shorts: the checks panel, one group per platform, side by side when there's room (C10, note 41) ---------- */
  function nums(p){ const P = H.SS[p]; let n = (H.CHECKS[p] || []).reduce((a, c) => Math.max(a, c.n || 0), P.nk || 0); (H.CHECKS[p] || []).forEach(c => { if (!c.n) c.n = ++n; }); P.nk = n; }
  const shortScript = (p, P) => ({text:H.ptext(p, 'text'), hooks:P.hooks.map(i => ({key:String(i), l:H.ptext(p, 'h' + i), lock:H.ptext(p, 'l' + i)})), ...(P.hooks.length ? {} : {opening:H.ptext(p, 'opening')}), body:H.ptext(p, 'body'), turn:H.ptext(p, 'turn'), close:H.ptext(p, 'close')});
  // the engine sees one text hook; on Instagram it is the first trial reel's (t<hook>)
  const partIn = (c, ord) => c.part === 'text' && !ord.includes('text') ? ord.find(k => /^t\d/.test(k)) || '' : c.part;
  function shortCheckOf(p, c, run){
    const rule = H.ruleById(c.rule); if (rule && rule.label === 'Not supported') return null;
    return {id:p[0] + H.nextK(), part:c.part, find:c.find || '', t:rule ? rule.title : c.t || 'Check this line', why:rule ? rule.why : c.why || '', here:c.why || '',
      now:c.now || '', how:c.how || '', opts:!c.now ? [] : [{now:c.now, how:c.how || ''}], note:c.note || '', fact:0,
      ...H.platTag(p, rule), rule:c.rule || '', run};
  }
  // note 23 on Shorts: right after an accept, the accepted words and one sentence either side are checked
  function focusShort(p, part, words){
    const P = H.SS[p]; if (!P || !words) return;
    task('sf' + p, 'Checking the lines around your change…', async x => H.SHORT().judge({platform:p, script:shortScript(p, P), focus:{part:part === H.order(P).find(k => /^t\d/.test(k)) ? 'text' : part, words},
      rules:await H.rulesFor(H.SHORT_STAGES, {judge:true, plat:p}), channel:H.chan(), language:H.curLang(), pace:H.S.pace, ...x}), r => {
      const ord = H.order(P), run = {id:'f' + uid(), at:Date.now(), kind:'focus'}, open = (H.CHECKS[p] || []).filter(c => !P.done[c.id]);
      const fresh = (r || []).map(c => c && {...c, part:partIn(c, ord)}).filter(c => c && ord.includes(c.part)).map(c => shortCheckOf(p, c, run.id)).filter(Boolean)
        .filter(c => !open.some(o => o.rule === c.rule && fold(o.find) === fold(c.find))).slice(0, 4).map(c => ({...c, after:1}));
      H.CHECKS[p] = (H.CHECKS[p] || []).concat(fresh); P.runs = (P.runs || []).concat(run); nums(p); UI.animRun = run.id;
    }, {redraw:H.drawShorts, quiet:true});
  }
  function checkShort(p, o = {}){
    const P = H.SS[p]; if (!P || !H.hasScript()) return false;
    clearTimeout(UI.timers['s' + p]); delete UI.dirty['s' + p];
    return task('jd' + p, 'Checking the script…', async x => ({
      j:await H.SHORT().judge({platform:p, script:shortScript(p, P),
        rules:await H.rulesFor(H.SHORT_STAGES, {judge:true, plat:p}), channel:H.chan(), language:H.curLang(), pace:H.S.pace, ...x}),
      f:await H.LONG().facts({text:H.order(P).map(k => '<p>' + esc(H.plain(H.ptext(p, k))) + '</p>').join(''), signal:x.signal})}), r => {
      const ord = H.order(P), run = {id:'r' + uid(), at:Date.now(), kind:'full'};
      const old = H.FACTS.filter(x => x.plat === p);
      H.refill(H.FACTS, H.FACTS.filter(x => x.plat !== p).concat(H.mergeFacts(old, r.f, {where:{plat:p}, has:q => ord.some(k => has(H.plain(H.ptext(p, k)), q)), partOf:q => ord.find(k => has(H.plain(H.ptext(p, k)), q)) || 'body'})));
      const fresh = (r.j || []).map(c => c && {...c, part:partIn(c, ord)}).filter(c => c && ord.includes(c.part)).map(c => shortCheckOf(p, c, run.id)).filter(Boolean).slice(0, 6);
      H.measureShort(p).filter(m => !fresh.some(c => c.rule === m.rule)).forEach(m => {
        let part = m.part, find = '';
        if (H.FIXABLE.has(m.rule) && H.SM.flagged) for (const k of ord.filter(x => !H.isTextKey(x))){ const f = H.SM.flagged(H.plain(H.ptext(p, k)), m.rule); if (f){ part = k; find = f; break; } }
        fresh.push({id:p[0] + H.nextK(), part, ...H.measuredCheck(m), find, opts:[], run:run.id, ...(p === 'ig' ? H.platTag(p, H.ruleById(m.rule)) : {})}); });
      H.CHECKS[p] = (H.CHECKS[p] || []).filter(c => P.done[c.id] || c.factId || !(c.measured || fresh.some(n => n.rule === c.rule && fold(n.find) === fold(c.find))));
      H.CHECKS[p].push(...fresh); P.runs = (P.runs || []).concat(run);
      const kept = trimRuns(P.runs, H.CHECKS[p]); P.runs = kept.runs; H.CHECKS[p] = kept.checks;
      nums(p); H.syncFactMarks(); nums(p); P.checked = Date.now(); UI.animRun = run.id;
    }, {redraw:H.drawShorts, quiet:o.quiet});
  }
  function changedShort(p){
    UI.dirty['s' + p] = 1; clearTimeout(UI.timers['s' + p]); quietStop('jd' + p); quietStop('sf' + p);
    UI.timers['s' + p] = setTimeout(() => { delete UI.timers['s' + p]; if (UI.dirty['s' + p] && H.here() !== 'home') checkShort(p, {quiet:true}); }, AUTO_MS);
  }
  // the marks in a Short's part: open checks styled and numbered, done ones wrapped plainly so their line can still be found (note 25)
  function markShort(p, key){
    const P = H.SS[p]; nums(p); let h = esc(H.plain(H.ptext(p, key)));
    if (P.fresh[key]) h = h.replace(esc(P.fresh[key]), w => `<span class="f-new">${w}</span>`);   // a function: "$&" in the words is text, not a pattern
    const mine = (H.CHECKS[p] || []).filter(c => c.part === key), hl = c => UI.selK === p + ':' + c.id && !UI.hlWait ? ' hl' : '';
    mine.forEach(c => { if (P.done[c.id]) return; const f = esc(c.find || H.plain(H.ptext(p, key))); if (!f || !h.includes(f)) return;
      h = h.replace(f, () => `<span class="${c.fact ? 'f-fact' : 'f-sub'}${hl(c)}" data-mark="${p}:${c.id}">${f}</span><sup class="k ${c.fact ? 'r' : 'a'}">${c.n}</sup>`); });
    mine.forEach(c => { if (!P.done[c.id]) return; const w = esc(c.st === 'acc' ? c.acc || '' : c.find || ''); if (!w || !h.includes(w) || h.includes(`data-mark="${p}:${c.id}"`)) return;
      h = h.replace(w, () => `<span class="f-done${hl(c)}" data-mark="${p}:${c.id}">${w}</span>`); });
    return h;
  }
  function ensurePbar(){
    const bar = $('#ssWork .pbar'); if (!bar) return;
    let s = bar.querySelector('.wslot'); if (!s){ s = document.createElement('span'); s.className = 'wslot'; const t = bar.querySelector('.railtoggle'); bar.insertBefore(s, t || null); }
    s.innerHTML = widthHTML();
  }
  function shortGroup(p){
    nums(p);
    const P = H.SS[p], cs = H.CHECKS[p] || [], views = cs.map(c => view({form:'short', p, c})).filter(v => H.order(P).includes(v.c.part));
    const open = views.filter(v => v.st === 'open' && !v.stale).length;
    const cnt = P.checked == null && !cs.length ? 'Not checked' : open ? open + ' open' : 'All done';
    return `<div class="rs sgrp" data-splat="${p}"><div class="sgh">${ico(p)}<b>${esc(H.PLAT[p].short)}</b><span class="cnt">${working('jd' + p) ? '' : cnt}</span>
      ${btnWork('jd' + p, 'Checking…', `<button type="button" class="btn sm ${P.checked == null && !cs.length ? 'primary' : ''}" data-ssck="${p}">${ico('check')}${P.checked == null && !cs.length ? 'Check the script' : 'Check again'}</button>`)}</div>
      <div class="cklist">${listHTML(views, P.runs, 'S' + p)}</div>${!views.length && !working('jd' + p) ? `<p class="muted rs-empty">${P.checked == null ? 'Checks run once the script lands.' : 'Nothing found in the last check.'}</p>` : ''}</div>`;
  }
  function drawShortsRail(){
    const rail = $('#ssRail'); if (!rail || !H) return;
    if (UI.doc !== H.DOC){ resetUI(); UI.doc = H.DOC; }
    ensurePbar(); layoutShorts();
    if (!H.hasScript()){ rail.innerHTML = `<div class="rs"><p class="muted rs-empty">Checks run by themselves once the script is drafted.</p></div>`; return; }
    const P = H.plats(), both = P.length > 1, cols = $('#ssWork').classList.contains('cols2');
    // a script that has just come in is checked by itself (note 19)
    P.forEach(p => { const Q = H.SS[p]; if (Q.checked == null && !(H.CHECKS[p] || []).length && !H.JOBS['jd' + p] && !UI.sAuto[p]){ UI.sAuto[p] = 1; setTimeout(() => checkShort(p, {quiet:true}), 0); } });
    if (!P.includes(UI.sTab)) UI.sTab = P[0];
    const tabs = both && !cols ? tabsHTML('splat', P.map(p => [p, H.PLAT[p].short, (H.CHECKS[p] || []).filter(c => !H.SS[p].done[c.id]).length]), UI.sTab) : '';
    const shown = both && !cols ? [UI.sTab] : P;
    rail.classList.toggle('two', both && cols);
    rail.innerHTML = (tabs ? `<div class="stabs">${tabs}</div>` : '') + `<div class="sgrid">${shown.map(shortGroup).join('')}</div>`
      + ((H.BASE.notes || []).length ? `<div class="rs"><div class="label">Claude's notes</div>${H.BASE.notes.map(n => `<div class="cnote">${esc(n)}</div>`).join('')}</div>` : '');
    placeThumbs(rail); UI.animRun = null; UI.anim = {};
  }
  function arriveShorts(){ if (H && !H.hasScript() && !H.JOBS.ss && H.draftShort) H.draftShort(); }

  /* ---------- events ---------- */
  function noteGo(nk){
    const box = document.querySelector(`[data-nb="${CSS.escape(nk)}"] input`), v = box ? box.value.trim() || 'another take' : 'another take';
    UI.note = null; delete UI.noteVal[nk];
    if (nk === 'title') return titleRewrite(v);
    if (nk.startsWith('part:')) return takeCall(+nk.slice(5), v);
    if (nk.startsWith('ck:')){ const ref = refOf(nk.slice(3)); if (ref) rewrite(ref, v); }
  }
  function openNote(nk, ref){
    UI.note = nk; delete UI.noteVal[nk];
    if (ref && ref.form === 'short') H.drawShorts(); else draw();
    const i = document.querySelector(`[data-nb="${CSS.escape(nk)}"] input`); if (i){ i.focus(); i.select(); }
  }
  function titleRewrite(note){
    const t = (H.BRIEF.title || '').trim(); if (!t) return;
    task('ttl', 'Rewriting…', async x => H.LONG().fix({text:'<p>' + esc(t) + '</p>', quote:t, rule:null, note, context:{brief:H.briefFor()}, rules:[], channel:H.chan(), language:H.curLang(), form:'long', ...x}), r => {
      const B = H.BRIEF, list = B.titleIdeas || (B.titleIdeas = []), got = (r && r.options || []).map(o => o && o.now).filter(s => s && !list.some(y => fold(y) === fold(s)) && fold(s) !== fold(t));
      if (!got.length){ H.notice('No new title passed the checks. Try a note saying what to change.'); return; }
      const from = list.length; list.push(...got); UI.fresh.title = new Set(got.map((_, i) => from + i)); UI.anim.title = got.map((_, i) => from + i);
    });
  }
  function takeCall(id, note){
    const L = H.live(), idx = L.findIndex(p => p.id === id), p = L[idx], d = H.DRAFT[id]; if (!p || !d) return;
    task('tk' + id, 'Rewriting…', async x => H.LONG().anotherTake({brief:H.briefFor(), parts:H.partsFor(), partIndex:idx, ...partContext(L, idx), targetWords:Math.round(p.m * H.wpm()),
      channel:H.chan(), language:H.curLang(), pace:H.S.pace, rules:await H.rulesFor('write'), text:H.textOf(d.t), note, ...x}), r => {
      const html = H.safeHTML(r.html || ''); if (!H.flatOf(html)) throw Object.assign(new Error('Claude\'s answer came back empty. Try again.'), {code:'bad_json'});
      d.takes = d.takes || []; d.takeN = (d.takeN || 1) + 1; d.takes.push({html, note:/^another take$/i.test(note) ? '' : note, at:Date.now(), n:d.takeN});
      const i = d.takes.length - 1; UI.fresh['take' + id] = new Set([i]); UI.anim['take' + id] = [i];
    });
  }
  function bindWrite(sec){
    sec.addEventListener('click', e => {
      const t = e.target;
      // tabs
      const tb = t.closest('[data-tab^="wrail:"]'); if (tb){ const k = tb.dataset.tab.slice(6); if (k !== UI.tab) U().xswap($('#wRailBody'), () => { UI.tab = k; drawRail(); }); return; }
      if (t.closest('#wTipX')){ $('#wTip').hidden = true; H.store.set('ss-tip-write', '1'); return; }
      const wp = t.closest('[data-wp]'); if (wp){ selectPart(+wp.dataset.wp, true); return; }
      if (t.closest('[data-wall]')){ checkAll(); return; }
      if (t.closest('[data-wstop="all"]')){ stopAll(); return; }
      // title
      if (t.closest('[data-wtrw]')){ openNote('title'); return; }
      const tu = t.closest('[data-wtuse]'); if (tu){ const i = +tu.dataset.wtuse; delete UI.fresh.title;
        if (UI.tpick === i){ UI.tpick = -1; drawHead(); return; }
        const before = H.snapAll(); UI.tpick = i; H.BRIEF.title = H.BRIEF.titleIdeas[i]; H.pushUndo('Title changed', before); H.drawDocBar(); drawHead(); return; }
      const td = t.closest('[data-wtdel]'); if (td){ const i = +td.dataset.wtdel; const before = H.snapAll(); flip('#wHead [data-flip]', () => { H.BRIEF.titleIdeas.splice(i, 1); if (UI.tpick === i) UI.tpick = -1; else if (UI.tpick > i) UI.tpick--; delete UI.fresh.title; drawHead(); }, td.closest('.tchip')); H.pushUndo('Title suggestion removed', before); return; }
      // note boxes
      const ng = t.closest('[data-nbgo]'); if (ng){ noteGo(ng.dataset.nbgo); return; }
      if (t.closest('[data-nbx]')){ UI.note = null; draw(); return; }
      // chapter titles
      if (t.closest('[data-ctitle]')) return;
      const ci = t.closest('[data-cideas], [data-cmore]'); if (ci){ const id = +(ci.dataset.cideas || ci.dataset.cmore), p = partOf(id);
        if (ci.dataset.cideas && (H.CIDEAS[id] || []).some((_, i) => !H.cdel.has(id + ':' + i))){ UI.open['ct' + id] = 1; draw(); return; }
        task('t' + id, 'Finding title ideas…', x => H.LONG().titleIdeas({brief:H.briefFor(), channel:H.chan(), part:H.partFor(p), text:H.DRAFT[id] ? H.textOf(H.DRAFT[id].t) : '', ...x}), r => {
          const list = H.CIDEAS[id] || (H.CIDEAS[id] = []), got = (r || []).map(x => typeof x === 'string' ? x : x && (x.t || x.title) || '').filter(s => s && !list.some(y => fold(y) === fold(s)));
          const from = list.length; list.push(...got); UI.fresh['ct' + id] = new Set(got.map((_, i) => from + i)); UI.open['ct' + id] = 1; });
        return; }
      const cp = t.closest('[data-cpick]'); if (cp){ const [id, i] = cp.dataset.cpick.split(':').map(Number); delete UI.fresh['ct' + id];
        if (UI.cpick[id] === i){ UI.cpick[id] = -1; draw(); return; }   // unpicking leaves the name as it is (note 44)
        const before = H.snapAll(); UI.cpick[id] = i; partOf(id).name = H.CIDEAS[id][i]; H.pushUndo('Chapter title changed in ' + where(partOf(id)), before); H.renameAll(); return; }
      const cd = t.closest('[data-cdx]'); if (cd){ const before = H.snapAll(); flip('#wScript .cideas .tchip', () => { H.cdel.add(cd.dataset.cdx); draw(); }, cd.closest('.tchip')); H.pushUndo('Title idea removed', before); return; }
      // takes
      const tku = t.closest('[data-tkuse]'); if (tku){ const [id, i] = tku.dataset.tkuse.split(':').map(Number), d = H.DRAFT[id], tk = d.takes[i], before = H.snapAll();
        d.t = tk.html; d.takes.splice(i, 1); delete H.kept[id]; delete UI.fresh['take' + id]; H.pushUndo(`Take ${tk.n} used in ${where(partOf(id))}`, before); changed(id); draw(); return; }
      const tkx = t.closest('[data-tkx]'); if (tkx){ const [id, i] = tkx.dataset.tkx.split(':').map(Number); const d = H.DRAFT[id], before = H.snapAll(); let tk; flip('#wScript [data-flip]', () => { tk = d.takes.splice(i, 1)[0]; delete UI.fresh['take' + id]; draw(); }, tkx.closest('.take')); H.pushUndo(`Take ${tk.n} removed in ${where(partOf(id))}`, before); return; }
      const tka = t.closest('[data-tkall]'); if (tka){ const k = 'tk' + tka.dataset.tkall; UI.showAll[k] = !UI.showAll[k]; draw(); return; }
      // part tools
      const a = t.closest('[data-wact]');
      if (a){ const id = H.wSel, act = a.dataset.wact;
        if (act === 'keep'){ const before = H.snapAll(); if (H.kept[id]) delete H.kept[id]; else H.kept[id] = 1; H.pushUndo(H.kept[id] ? 'Kept ' + where(partOf(id)) : 'Unkept ' + where(partOf(id)), before); draw(); }
        else if (act === 'rw') openNote('part:' + id);
        else if (act === 'draft') draftPart(id);
        else if (act === 'check') checkPart(id);
        else if (act === 'segue'){ H.S.spMode = 'segue'; H.drawStructure(); draw(); }
        return; }
      // a mark in the script selects its check
      const mk = t.closest('#wScript [data-mark]'); if (mk && mk.dataset.mark.slice(2) !== (UI.selK || '').slice(2)) select('L:' + mk.dataset.mark.slice(2), true);
      const s = t.closest('[data-ws]'); if (s && +s.dataset.ws !== H.wSel) selectPart(+s.dataset.ws, false);
    });
    sec.addEventListener('change', e => { if (e.target.id === 'wSel') selectPart(+e.target.value, true); });
    sec.addEventListener('input', e => {
      const t = e.target.closest('[data-wt]');
      if (t){ const id = +t.dataset.wt, first = !H.hasText(id);
        H.DRAFT[id] = H.DRAFT[id] || {t:'', notes:[], checks:[]}; H.DRAFT[id].t = H.cleanHTML(t); delete H.kept[id];
        changed(id);
        const tw = H.live().reduce((a, p) => a + (H.DRAFT[p.id] && !H.cutPart(p) ? H.wordsOf(H.DRAFT[p.id].t) : 0), 0); const b = $('#wMeta b'); if (b) b.textContent = tw.toLocaleString();
        const st = $(`#wParts [data-wp="${id}"] .st`), p = partOf(id); if (st && p) st.outerHTML = status(p); const s2 = $(`#sec${id} .sh .st`); if (s2 && p) s2.outerHTML = status(p);
        if (first && H.hasText(id)){ const tl = $(`#sec${id} .tools`); if (tl && p) tl.outerHTML = toolsHTML(p); }
        return; }
      if (e.target.matches('[data-dmsg="wd"]')){ UI.msg = e.target.value; return; }
      const nb = e.target.closest('[data-nb]'); if (nb) UI.noteVal[nb.dataset.nb] = e.target.value;
    });
    sec.addEventListener('keydown', e => {
      const nb = e.target.closest('[data-nb] input');
      if (nb && e.key === 'Enter'){ e.preventDefault(); noteGo(nb.closest('[data-nb]').dataset.nb); return; }
      if (nb && e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); UI.note = null; draw(); return; }
      if ((e.target.closest('[data-ctitle]') || e.target.id === 'wTitle') && (e.key === 'Enter' || e.key === 'Escape')){ e.preventDefault(); e.stopPropagation(); e.target.blur(); return; }
      if (e.target.closest('[data-wt]') && e.key === 'Escape'){ e.stopPropagation(); e.target.closest('[data-wt]').blur(); }
    });
    sec.addEventListener('focusout', e => {
      const ct = e.target.closest('[data-ctitle]');
      if (ct){ const p = partOf(+ct.dataset.ctitle), v = ct.textContent.trim(); if (p && v && v !== p.name){ const before = H.snapAll(); p.name = v; UI.cpick[p.id] = -1; H.pushUndo('Chapter title changed in ' + where(p), before); H.renameAll(); } else if (p) ct.textContent = p.name; return; }
      if (e.target.id === 'wTitle'){ const v = e.target.textContent.replace(/\s+/g, ' ').trim(); if (v !== (H.BRIEF.title || '')){ const before = H.snapAll(); H.BRIEF.title = v; UI.tpick = -1; H.pushUndo('Title changed', before); H.drawDocBar(); setTimeout(drawHead, 0); } return; }
      const t = e.target.closest('[data-wt]'); if (t){ const p = partOf(+t.dataset.wt); const b = $(`#wParts [data-wp="${t.dataset.wt}"] .st`); if (b && p) b.outerHTML = status(p); H.drawStages(); }
    });
    // the "New" tag on fresh suggestions goes at the next click in their list (C6)
    sec.addEventListener('pointerdown', e => {
      const ck = e.target.closest('.ck[data-ck]'); if (ck && UI.fresh[ck.dataset.ck] && !e.target.closest('button')) { delete UI.fresh[ck.dataset.ck]; }
      if (e.target.closest('.wtopts') && !e.target.closest('[data-wtuse],[data-wtdel]')) delete UI.fresh.title;
    });
  }
  function selectPart(id, scroll){
    if (H.wSel === id){ if (scroll){ const s = $('#sec' + id); if (s) s.scrollIntoView({block:'start', behavior:U().smooth()}); } return; }
    H.wSel = id; UI.scopeAll = false; UI.selK = null; UI.note = null; draw();
    if (scroll){ const s = $('#sec' + id); if (s) s.scrollIntoView({block:'start', behavior:U().smooth()}); }
  }
  // one listener for the checks panels of both screens and the disclosures
  function onDocClick(e){
    if (!H) return;
    const t = e.target;
    const tw = t.closest('button[data-textw]'); if (tw){ setWidth(tw.dataset.textw); return; }
    const st = t.closest('[data-tab^="splat:"]'); if (st){ const k = st.dataset.tab.slice(6); if (k !== UI.sTab) U().xswap($('#ssRail'), () => { UI.sTab = k; drawShortsRail(); }); return; }
    const sc = t.closest('[data-ssck]'); if (sc){ checkShort(sc.dataset.ssck); return; }
    const ca = t.closest('[data-cact]');
    if (ca){ const ref = refOf(ca.dataset.ck); if (!ref) return; const act = ca.dataset.cact;
      if (act === 'acc') accept(ref, +ca.dataset.opt || 0);
      else if (act === 'rej') reject(ref);
      else if (act === 'reopen') reopen(ref);
      else if (act === 'rev') revert(ref);
      else if (act === 'optx') dropOpt(ref, +ca.dataset.opt, ca.closest('.opt'));
      else if (act === 'rw') openNote('ck:' + keyOf(ref), ref);
      else if (act === 'fix') rewrite(ref, '');
      else if (act === 'again'){ if (ref.form === 'long') checkPart(ref.id); else checkShort(ref.p); }
      return; }
    const sng = t.closest('#ssRail [data-nbgo]'); if (sng){ noteGo(sng.dataset.nbgo); return; }
    if (t.closest('#ssRail [data-nbx]')){ UI.note = null; H.drawShorts(); return; }
    const card = t.closest('.ck[data-ck]'); if (card && !t.closest('button, a, input')){ select(card.dataset.ck); return; }
    const sm = t.closest('#ssCols [data-mark]'); if (sm){ const [p] = sm.dataset.mark.split(':'); UI.sTab = p; select(sm.dataset.mark, true); return; }
  }
  // click outside and Esc (§1.3) are the page's: it calls these for Write and the Shorts Script
  const deselect = () => { if (!UI.selK) return false; clearSel(); return true; };
  function escNote(){
    const scr = H && H.here(); if (!UI.note || (scr !== 'write' && scr !== 's-script')) return false;
    const nk = UI.note; UI.note = null; if (nk.startsWith('ck:') && nk[3] !== 'L') H.drawShorts(); else draw(); return true;
  }
  function onShortsInput(e){ const t = e.target.closest && e.target.closest('#ssCols [data-sk]'); if (t) changedShort(t.dataset.sp); }
  const onShortsKey = e => { const nb = e.target.closest && e.target.closest('#ssRail [data-nb] input'); if (!nb) return;
    if (e.key === 'Enter'){ e.preventDefault(); noteGo(nb.closest('[data-nb]').dataset.nb); } };
  const onShortsNote = e => { const nb = e.target.closest && e.target.closest('#ssRail [data-nb]'); if (nb && e.target.tagName === 'INPUT') UI.noteVal[nb.dataset.nb] = e.target.value; };

  /* ---------- hooking up ---------- */
  function mount(host){
    H = host; window.SpineWriteCards.init(host); applyWidth();
    if (mount.done) return; mount.done = true;
    document.addEventListener('click', onDocClick);
    document.addEventListener('pointerdown', e => { const ck = e.target.closest && e.target.closest('#ssRail .ck[data-ck]'); if (ck && !e.target.closest('button')) delete UI.fresh[ck.dataset.ck]; });
    U().deselect(['write', 's-script'], deselect);
    U().escape(escNote);
    U().discuss.add('wd', DISCUSS);
    document.addEventListener('keydown', onShortsKey);
    document.addEventListener('input', onShortsInput);
    document.addEventListener('input', onShortsNote);
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => layout(), 80); });
  }
  function arrive(){ if (!H) return; draw(); startChain(); }

  window.SpineWrite = {mount, draw, arrive, arriveShorts, drawShortsRail, markShort, checkPart, checkShort, checkAll, textWidth, widthHTML, setWidth, setTextWidth:setWidth, layout,
    widthKey:wkey, widthOf:k => WIDTHS[k] || WIDTHS.medium,
    panelNarrow: w => w.classList.contains('over') || window.innerWidth <= 1100, clearSelection:clearSel,
    _ui:UI};
})();
