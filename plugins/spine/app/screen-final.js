/* Spine: the Facts sheet, the Final screen and the export menu. window.SpineFinal.
   A plain browser script: it reads and changes the app only through the host given to SpineFinal.init(host), so it can load
   anywhere after export.js (and the engines, for Suggest a fix). It draws into #factList, #finBody and #finBar by default.

HOST (app-undo-final.js calls SpineFinal.init(host) once)
  script()               the script in export.js's shape, built fresh on each call (facts included; Shorts hook keys by position)
  facts() / setFacts(l)  the app's live FACTS array / replace its contents
  changed()              after a fact changed: re-sync the checks, save, redraw the app's screens (Final and Facts redraw themselves)
  repaint()              (optional) redraw the screens that show fact blocks, with no data change (a fix starting or stopping)
  undo(label, fn)        run fn as one Undo entry
  replace(f, quote, now) put `now` in place of `quote` in the fact's own part; false when those words aren't there
  fixArgs(f)             Promise of {engine:'long'|'shorts', text, context, rules, channel, pace, platform, language, form}
  ready()                [{ok, text, go, btn}] rows for "Before you export" (outline, drafts, checks); the facts row is added here
  where(f)               "Part 2", "YouTube · Body"
  title(), sub(), docId(), notice(msg), openFacts(), screen()

FACT FIELDS (on the app's own FACTS entries, saved with the script)
  export.js's {id, part, plat, quote, claim, need, status, note, source, checkedAt} (legacy st / src kept in step),
  ages (can go out of date) and asOf (its source's date),
  plus fix: {state:'open'|'accepted'|'rejected', opts:[{now, how}], none, was, at, kind} for a fact with a wording suggested (KIND below).
*/
(function(){
  'use strict';
  const X = () => window.SpineExport;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const ico = (id, cls = 'i sm') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const store = {get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch {} }};
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const spin = () => H.ui.spin();   // working states and error boxes are the page's (host.ui, C3)

  let H = null, bound = false;
  const DEF = {ready: () => [], where: () => '', sub: () => '', docId: () => '', notice(){}, openFacts(){}, screen: () => 'final',
    changed(){}, repaint(){}, undo: (label, fn) => fn(), title: () => (H.script() || {}).title || ''};
  const EL = {facts: '#factList', final: '#finBody', bar: '#finBar'};
  const el = k => document.querySelector(EL[k]);
  function init(host, targets){
    H = Object.assign({}, DEF, host); Object.assign(EL, targets || {});
    if (!bound){ bind(); bound = true; }
    loadPrefs(); return api;
  }

  /* ---------- facts: state ---------- */
  const facts = () => (H && H.facts()) || [];
  const find = id => facts().find(f => String(f.id) === String(id));
  const statusOf = f => X().statusOf(f);
  const srcOf = f => String(f.source || '').trim();
  const https = u => /^https:\/\/\S+$/.test(u);
  const siteOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'Source'; } };
  // what comes next for a fact: check (no verdict), done (true), fix (false or partly), open (unsure), fixed, kept (fix rejected)
  function nextOf(f){
    const fx = f.fix || {}, s = statusOf(f);
    if (fx.state === 'accepted') return 'fixed';
    if (fx.state === 'rejected') return 'kept';
    if (s === 'corrected') return 'fixed';
    return s === 'true' ? 'done' : s === 'false' || s === 'partly' ? 'fix' : s === 'unsure' ? 'open' : 'check';
  }
  // which wording a fact can be offered: a fix (false or partly), a safer one (couldn't be confirmed), or one that stays true (true, but it can go out of date)
  const KIND = {
    fix: {ask:'Suggest a fix', busy:'Finding a fix…', keep:'Reject', done:'Fixed'},
    safer: {ask:'Suggest safer wording', busy:'Finding safer wording…', keep:'Keep as written', done:'Reworded'},
    lasting: {ask:'Suggest lasting wording', busy:'Finding lasting wording…', keep:'Keep as written', done:'Reworded'}};
  const kindOf = f => { const s = statusOf(f); return s === 'unsure' ? 'safer' : s === 'true' && f.ages ? 'lasting' : 'fix'; };
  const doneAs = f => KIND[(f.fix && f.fix.kind) || 'fix'].done;
  const PILL = {check:['Not checked yet', 'u'], done:['True', 'v'], open:['Couldn\'t confirm', 'm'], fixed:['Fixed', 'v'], kept:['Kept as written', 'k']};
  const pillOf = f => { const n = nextOf(f); return n === 'fixed' ? [doneAs(f), 'v'] : n === 'fix' ? (statusOf(f) === 'false' ? ['False', 'f'] : ['Partly true', 'm']) : PILL[n]; };

  // the facts as the export sees them: a fixed fact's words are the corrected ones, and its line says so
  function forExport(f){
    const fx = f.fix || {};
    if (fx.state === 'accepted') return Object.assign({}, f, {status:fx.kind && fx.kind !== 'fix' ? 'reworded' : 'corrected', was:fx.was, note:f.note || ''});
    if (fx.state === 'rejected') return Object.assign({}, f, {note:(f.note ? f.note + '; ' : '') + 'kept as written'});
    return f;
  }
  function exportScript(){ const sc = (H && H.script()) || {}; sc.facts = (sc.facts || []).map(forExport); return sc; }
  // the numbers the export uses: one per fact across the whole script (a Short's YouTube facts first, then Instagram's)
  function numbersFor(sc){
    sc = sc || exportScript();
    return X().numberFacts(sc.facts || [], sc);
  }
  // one fact, for the Write module's check cards
  function factState(id){
    const f = find(id); if (!f) return null;
    const nx = nextOf(f), s = statusOf(f), src = srcOf(f), [label] = pillOf(f);
    return {id:f.id, n:numbersFor()[f.id] || 0, status:s, next:nx, label, checked:s !== 'unchecked', done:['done', 'fixed', 'kept'].includes(nx),
      needsFix:nx === 'fix', note:f.note || '', need:f.need || '', source:https(src) ? src : '', sourceName:https(src) ? siteOf(src) : '',
      quote:f.quote, was:(f.fix && f.fix.was) || '', options:(f.fix && f.fix.opts) || [], working:!!(JOBS[f.id] && JOBS[f.id].ctl)};
  }
  // a part checked again: every fact whose words are still there stays (verdict, fix and id); new claims are added unchecked
  function mergeFacts(old, fresh, o){
    const keep = (old || []).filter(f => o.has(f.quote));
    (fresh || []).forEach(x => {
      if (!x || !norm(x.quote)) return;
      const same = keep.find(f => norm(f.quote) === norm(x.quote)); if (same){ same.ages = !!x.ages; return; }
      keep.push(Object.assign({id:o.nextId(), quote:x.quote, claim:x.claim || '', need:x.need || '', status:'unchecked', note:'', source:'', ages:!!x.ages},
        o.where || {}, o.partOf ? {part:o.partOf(x.quote)} : {}));
    });
    return keep;
  }

  /* ---------- [n] markers ---------- */
  const supHTML = (t, plat) => esc(t).replace(/\[(\d+)\]/g, `<sup class="sf-fn" data-sf="fact" data-n="$1"${plat ? ` data-plat="${plat}"` : ''} role="button" tabindex="0" aria-label="Source $1" data-tip="Source $1">$1</sup>`);
  // the app's HTML of one part (Write, Shorts Script) with a number after each checked fact; scope {part} or {plat, part} in the app's keys
  function markHTML(html, scope){
    if (!H) return html;
    const nums = numbersFor(), list = facts().filter(f => String(f.part) === String(scope.part) && (f.plat || '') === (scope.plat || '')
      && statusOf(forExport(f)) !== 'unchecked' && nums[f.id] && norm(f.quote));
    if (!list.length) return html;
    const t = document.createElement('template'); t.innerHTML = html;
    list.forEach(f => {
      const at = endOf(t.content, f.quote); if (!at) return;
      const s = document.createElement('sup'); s.className = 'sf-fn'; s.contentEditable = 'false'; s.dataset.sf = 'fact'; s.dataset.id = f.id; s.textContent = nums[f.id];
      const n = at.node, rest = n.splitText(at.off); n.parentNode.insertBefore(s, rest);
    });
    return t.innerHTML;
  }
  // where a quote ends in a DOM tree, spaces collapsed, sup numbers skipped: {node, off}
  function endOf(root, quote){
    const chars = [], map = [];
    const walk = n => {
      if (n.nodeType === 3){ for (let i = 0; i < n.nodeValue.length; i++){ const ch = n.nodeValue[i];
        if (/\s/.test(ch)){ if (chars.length && chars[chars.length - 1] !== ' '){ chars.push(' '); map.push([n, i]); } } else { chars.push(ch); map.push([n, i]); } } return; }
      if (n.nodeType === 1 && n.tagName === 'SUP') return;
      if (n.nodeType === 1 && /^(P|DIV|BR|LI)$/.test(n.tagName) && chars.length && chars[chars.length - 1] !== ' '){ chars.push(' '); map.push(null); }
      n.childNodes.forEach(walk);
    };
    walk(root);
    const q = norm(quote), at = chars.join('').indexOf(q); if (at < 0 || !q) return null;
    const last = map[at + q.length - 1]; return last ? {node:last[0], off:last[1] + 1} : null;
  }

  /* ---------- facts: suggesting, accepting and undoing a fix ---------- */
  const JOBS = {};   // fact id -> {ctl, label} while working, {err, note} after a failure
  const FS = {draft:'', msg:'', bad:false, sel:'', note:{}, copyLine:'', paste:false};
  function fixNote(f, extra){
    const e = norm(extra), k = kindOf(f), found = f.note ? 'What the check found: ' + f.note : '';
    const room = 'They may run a few words longer than now, in the same voice, and must read naturally with the words around them, which stay as they are.';
    return [...(k === 'safer' ? ['A fact check could not confirm these words.', found,
        'Reword them so the line can be stood behind as it is: give the claim to whoever makes it, if the script or the check names them ("the company says"); or keep the part that is known and leave out the exact figure, date, "first" or "only"; or say plainly that nobody knows. Never put in a new fact, a made-up source or a vague "some say". One hedge at most, and the point still lands.', room]
      : k === 'lasting' ? [`These words are true${f.asOf ? ' as of ' + f.asOf : ' today'}, but they can go out of date after the video is out.`, found,
        `Reword them so they are still true whenever the video is watched: tie them to a finished event or a date ("it passed two million in 2025", "she co-founded it"), or drop the ranking. No "now", "today" or "currently".${f.asOf ? ' The date above may be used, said the way people say it (a month and year, or a year).' : ' Use only dates the script or the check gives.'}`, room]
      : [`A fact check found these words ${statusOf(f) === 'false' ? 'false' : 'only partly true'}.`, found,
        'Correct the words so they say what the source supports, about as long as they are now and in the same voice. Leave out citations and the source\'s name unless the line needs them.']),
      e && !/^another take\.?$/i.test(e) ? 'The writer adds: ' + e : e ? 'Write a different wording from the ones already suggested.' : ''].filter(Boolean).join(' ');
  }
  async function suggest(id, extra){
    const f0 = find(id); if (!f0 || (JOBS[id] && JOBS[id].ctl)) return;
    const kind = kindOf(f0), ctl = new AbortController(), job = JOBS[id] = {ctl, label:extra ? 'Writing another…' : KIND[kind].busy};
    delete FS.note[id]; draw(true);
    try {
      const a = await H.fixArgs(f0) || {};
      const E = a.engine === 'shorts' ? window.SpineShorts : window.SpineLong;
      if (!E || typeof E.fix !== 'function') throw new Error('The writing engine didn\'t load. Reload the page, then try again.');
      const r = await E.fix(Object.assign({}, a, {quote:f0.quote, why:f0.note || '', note:fixNote(f0, extra), add:kind !== 'fix', dated:kind === 'lasting', signal:ctl.signal}));
      if (JOBS[id] !== job) return;
      delete JOBS[id];
      const f = find(id); if (!f) return draw(true);
      const kept = ((f.fix && f.fix.opts) || []).map(o => ({now:o.now, how:o.how || ''}));
      const add = ((r && r.options) || []).filter(o => o && norm(o.now) && !kept.some(k => norm(k.now) === norm(o.now))).map(o => ({now:norm(o.now), how:norm(o.how), fresh:1}));
      H.undo(add.length ? `${kind === 'fix' ? 'Fix' : 'Wording'} suggested for fact ${numbersFor()[id] || ''}`.trim() : 'No fix found', () => {
        const g = find(id); g.fix = Object.assign({}, g.fix, {state:'open', opts:kept.concat(add), none:add.length ? '' : (r && r.note) || 'No fix found that passes; edit the line by hand.'}); });
      H.changed();
    } catch (e){
      if (JOBS[id] !== job) return;
      if (ctl.signal.aborted || (e && (e.code === 'aborted' || e.name === 'AbortError'))){ delete JOBS[id]; H.notice('Stopped.'); }
      else JOBS[id] = {err:(e && e.message) || 'Something went wrong. Try again.', note:extra || ''};
    }
    draw(true);
  }
  function accept(id, i){
    const f = find(id), o = f && f.fix && f.fix.opts && f.fix.opts[i]; if (!o) return;
    const was = f.quote, n = numbersFor()[id], kind = kindOf(f);
    let ok = false;
    H.undo(`Fact ${n || ''} ${KIND[kind].done.toLowerCase()}`.replace('  ', ' '), () => {
      ok = H.replace(f, was, o.now); if (!ok) return;
      f.fix = Object.assign({}, f.fix, {state:'accepted', was, now:o.now, at:Date.now(), kind}); f.quote = o.now;
    });
    if (!ok){ H.notice('Those words have changed since the check. Change the line by hand, or check the part again.'); return; }
    H.changed(); draw();
  }
  function revert(id){
    const f = find(id); if (!f || !f.fix || f.fix.state !== 'accepted') return;
    let ok = false;
    H.undo(`Fix reverted for fact ${numbersFor()[id] || ''}`.trim(), () => {
      ok = H.replace(f, f.quote, f.fix.was); if (!ok) return;
      f.quote = f.fix.was; f.fix = Object.assign({}, f.fix, {state:'open', was:'', now:'', at:0});
    });
    if (!ok){ H.notice('That line has changed since. Use Undo in the top bar to go further back.'); return; }
    H.changed(); draw();
  }
  function setFix(id, label, fn){ const f = find(id); if (!f) return; H.undo(label, () => { f.fix = Object.assign({state:'open', opts:[]}, f.fix); fn(f.fix, f); }); H.changed(); draw(); }

  /* ---------- facts: pasting the verdicts ---------- */
  function request(){
    const open = facts().filter(f => ['check', 'open'].includes(nextOf(f)));
    return [`Please check the claims in my Spine script "${H.title()}"${H.docId() ? ' (script ' + H.docId() + ')' : ''}. Search for sources, and judge each claim as true, false, partly or unsure. Give only https links as sources, each with the date it was published or last updated.`, '',
      'Answer with this block and nothing else, one line per claim, keeping each claim id as given:', 'SPINE-FACTS v1', '<claim id> | true / false / partly / unsure | one-line verdict | https source | the source\'s date, YYYY-MM-DD (or YYYY)', '...', 'END', '', 'The claims:',
      ...open.map(f => `${f.id} | "${f.quote}" | ${f.claim || f.quote}${f.need ? ' | what would settle it: ' + f.need : ''}${f.ages ? ' | can go out of date: use the newest source' : ''}${statusOf(f) === 'unsure' && f.note ? ' | last time: ' + f.note : ''}`)].join('\n');
  }
  function applyPasted(){
    const r = X().applyVerdicts(facts(), FS.draft);
    if (!r){ FS.msg = 'No SPINE-FACTS v1 block found. Paste Claude\'s whole answer, from SPINE-FACTS v1 to END.'; FS.bad = true; return draw(); }
    const unknown = r.summary.unknownIds;
    if (!r.summary.checked){ FS.msg = `None of the ids in that answer match these facts${unknown.length ? ' (' + unknown.join(', ') + ')' : ''}. Copy the request again: it carries the current ids.`; FS.bad = true; return draw(); }
    const hit = new Set(r.rows.map(x => x.id));
    H.undo(`Verdicts pasted (${r.summary.checked})`, () => {
      H.setFacts(r.facts.map(f => { if (hit.has(String(f.id).toLowerCase()) && f.fix && f.fix.state !== 'accepted') delete f.fix; delete f.done; delete f.needsFix; return f; }));
    });
    const s = r.summary, fix = s.false + s.partly;
    FS.msg = `${count(s.checked, 'verdict')} applied: ${[s.true ? s.true + ' true' : '', fix ? fix + (fix === 1 ? ' needs' : ' need') + ' a fix' : '', s.unsure ? s.unsure + ' couldn\'t be confirmed' : ''].filter(Boolean).join(', ')}.`
      + (unknown.length ? ` Not found here: ${unknown.join(', ')}.` : '');
    FS.bad = false; FS.draft = ''; FS.paste = false;
    H.changed(); draw();
  }

  /* ---------- facts: drawing ---------- */
  // what to do next with one fact; also dropped into the Write module's check cards (SpineFinal.factBlock)
  function nextHTML(f){
    const nx = nextOf(f), id = esc(f.id), j = JOBS[f.id], fx = f.fix || {};
    if (nx === 'check') return f.need ? `<p class="sf-need">To settle it: ${esc(f.need)}</p>` : '';
    if (nx === 'done' && !f.ages) return `<p class="sf-ok">${ico('check')}Done. Nothing to change.</p>`;
    if (nx === 'kept') return `<div class="sf-acts"><span class="sf-still">Kept as written.</span><button class="btn sm" data-sf="reopen" data-id="${id}">Reopen</button></div>`;
    if (nx === 'fixed') return `<div class="sf-acts"><span class="sf-ok">${ico('check')}${doneAs(f)}. It said “${esc(fx.was)}”.</span><button class="btn sm" data-sf="revert" data-id="${id}">${ico('undo')}Revert</button></div>`;
    // false or partly true (a fix), couldn't be confirmed (safer wording), or true for now (lasting wording, only offered)
    const opts = fx.opts || [], K = KIND[kindOf(f)], asked = opts.length || fx.none;
    let h = nx === 'done' ? `<p class="sf-ok">${ico('check')}Done. True for now, but it can go out of date.</p>`
      : nx === 'open' && !opts.length ? '<p class="sf-still">The sources didn\'t settle this. Say it more safely, or ask again in the chat with more to go on.</p>' : '';
    if (opts.length) h += `<ul class="sf-opts" aria-label="Suggested fixes">${opts.map((o, i) => `<li class="sf-opt${o.fresh ? ' sf-in' : ''}" style="--d:${Math.min(i, 2) * 40}ms">
        <div class="sf-ot"><div class="sf-now">${esc(o.now)}</div>${o.how ? `<div class="sf-how">How: ${esc(o.how)}</div>` : ''}</div>
        <div class="sf-oa"><button class="btn primary sm" data-sf="accept" data-id="${id}" data-i="${i}">${ico('check')}Accept</button>${opts.length > 1 ? `<button class="xb" data-sf="drop" data-id="${id}" data-i="${i}" aria-label="Remove this fix" data-tip="Remove this fix">${ico('x')}</button>` : ''}</div></li>`).join('')}</ul>`;
    else if (fx.none) h += `<p class="sf-still">${esc(fx.none)}</p>`;
    if (j && j.ctl) h += H.ui.workLine(j.label, `data-sf="stop" data-id="${id}"`, 'sf-work');
    else if (j && j.err) h += H.ui.errBox(j.err, `data-sf="retry" data-id="${id}"`, `data-sf="errx" data-id="${id}"`);
    else if (FS.note[f.id] != null) h += `<div class="sf-notebox"><input type="text" data-sf-note="${id}" value="${esc(FS.note[f.id])}" aria-label="What the new wording should do"><button class="btn primary sm" data-sf="write" data-id="${id}">Write it</button><button class="btn sm" data-sf="cancel" data-id="${id}">Cancel</button></div>`;
    else h += `<div class="sf-acts">${asked ? '' : `<button class="btn${nx === 'done' ? '' : ' primary'} sm" data-sf="suggest" data-id="${id}">${ico('spark')}${K.ask}</button>`}${asked ? `<button class="btn sm" data-sf="rewrite" data-id="${id}">${ico('refresh')}Rewrite</button>` : ''}${nx === 'done' && !asked ? '' : `<button class="btn sm" data-sf="reject" data-id="${id}" data-tip="Keep the words as they are">${ico('x')}${K.keep}</button>`}</div>`;
    return h;
  }
  // "2026-10-29" as "29 Oct 2026"; a month or a year alone stays that short
  const dayOf = d => { const n = d.split('-').length; return n === 1 ? d : new Date(d + (n === 2 ? '-01' : '') + 'T00:00:00Z').toLocaleDateString('en-GB', {timeZone:'UTC', month:'short', year:'numeric', ...(n === 3 ? {day:'numeric'} : {})}); };
  const pillHTML = f => { const [l, c] = pillOf(f); return `<span class="sf-pill ${c}">${c === 'v' ? ico('check') : ''}${esc(l)}</span>`; };
  const metaHTML = f => { const src = srcOf(f), w = H.where(f), s = statusOf(f);
    const link = https(src) ? `<a class="lnk" href="${esc(src)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(src)}">${esc(siteOf(src))}</a>` : s !== 'unchecked' ? '<span>No source given</span>' : '';
    return [w ? `<span>${esc(w)}</span>` : '', link, https(src) && f.asOf ? `<span>dated ${esc(dayOf(f.asOf))}</span>` : '', f.ages && nextOf(f) !== 'fixed' ? '<span data-tip="True or not today, this can change after the video is out">Can go out of date</span>' : ''].filter(Boolean).join('<span aria-hidden="true">·</span>'); };
  function factRow(f, n){
    const nx = nextOf(f);
    return `<article class="sf-fact${FS.sel === String(f.id) ? ' sel' : ''}" data-fact="${esc(f.id)}" data-next="${nx}">
      <div class="sf-ft"><span class="sf-num" aria-label="Fact ${n || ''}">${n || '·'}</span><span class="sf-q">“${esc(f.quote)}”</span>${pillHTML(f)}</div>
      <div class="sf-body"><div class="sf-meta">${metaHTML(f)}</div>${f.note && nx !== 'check' ? `<p class="sf-note">${esc(f.note)}</p>` : ''}${nextHTML(f)}</div></article>`;
  }
  // a fact's verdict, source and next step, for a check card in Write or the Shorts Script
  function factBlock(id){
    const f = find(id); if (!f) return '';
    const n = numbersFor()[f.id];
    return `<div class="sf-block" data-fact="${esc(f.id)}" data-next="${nextOf(f)}"><div class="sf-ft">${n ? `<span class="sf-num">${n}</span>` : ''}${pillHTML(f)}<span class="sf-meta">${metaHTML(f)}</span></div>${f.note && nextOf(f) !== 'check' ? `<p class="sf-note">${esc(f.note)}</p>` : ''}${nextHTML(f)}</div>`;
  }
  function drawFacts(){
    const box = el('facts'); if (!box || !H) return;
    const F = facts(), nums = numbersFor(), G = {fix:[], open:[], check:[], done:[]};
    if (!F.length){ box.innerHTML = '<p class="sf-empty">No facts yet. Each checkable claim is listed here when its part is checked.</p>'; return; }
    F.forEach(f => { const n = nextOf(f); G[n === 'fix' || n === 'open' || n === 'check' ? n : 'done'].push(f); });
    Object.values(G).forEach(l => l.sort((a, b) => ((a.plat === 'ig') - (b.plat === 'ig')) || ((nums[a.id] || 999) - (nums[b.id] || 999))));
    const checked = F.filter(f => statusOf(f) !== 'unchecked').length, toAsk = G.check.length + G.open.length;
    const sum = [`${checked} of ${F.length} checked`, G.fix.length ? `<b class="f">${G.fix.length} ${G.fix.length === 1 ? 'needs' : 'need'} a fix</b>` : '', G.open.length ? `<b class="m">${G.open.length} couldn't confirm</b>` : '', G.check.length ? `${G.check.length} not checked yet` : ''].filter(Boolean);
    const steps = toAsk || FS.paste ? `<ol class="sf-steps">
        <li class="sf-step"><span class="sf-sn" aria-hidden="true">1</span><div class="sf-sc"><b>Research in the chat</b><p>Copies a request for the ${count(toAsk, 'claim')} still open. Paste it into your Claude chat, where Claude can search sources.</p>
          <button class="btn ${toAsk ? 'primary' : ''} sm" data-sf="copy" ${toAsk ? '' : 'disabled'}>${ico('copy')}Research in the chat</button>${FS.copyLine ? `<div class="sf-fallback"><p>Copying was blocked. Copy this and paste it into your Claude chat:</p><textarea readonly rows="6">${esc(FS.copyLine)}</textarea></div>` : ''}</div></li>
        <li class="sf-step"><span class="sf-sn" aria-hidden="true">2</span><div class="sf-sc"><label for="sfPaste"><b>Paste the verdicts</b></label><p>Claude answers with a SPINE-FACTS block. Paste its whole answer here.</p>
          <textarea id="sfPaste" rows="4" placeholder="SPINE-FACTS v1&#10;f1 | true | one-line verdict | https://… | 2026-05-01&#10;END">${esc(FS.draft)}</textarea>
          <div class="sf-acts"><button class="btn primary sm" data-sf="apply" ${norm(FS.draft) ? '' : 'disabled'}>${ico('check')}Apply the verdicts</button></div></div></li></ol>`
      : `<div class="sf-allin"><span>${ico('check')}Every fact has a verdict.</span><button class="btn sm" data-sf="paste">Paste verdicts again</button></div>`;
    const group = (k, title) => G[k].length ? `<section class="sf-group" data-g="${k}"><h3 class="sf-gh">${title}<span>${G[k].length}</span></h3>${G[k].map(f => factRow(f, nums[f.id])).join('')}</section>` : '';
    box.innerHTML = `<div class="sf-facts">${FS.msg ? `<p class="sf-msg${FS.bad ? ' bad' : ''}" role="status">${esc(FS.msg)}</p>` : ''}
      <p class="sf-sum">${sum.join('<span aria-hidden="true">·</span>')}</p>${steps}
      ${group('fix', 'Needs a fix')}${group('open', 'Couldn\'t confirm')}${group('check', 'Not checked yet')}${group('done', 'Done')}</div>`;
  }
  function focusFact(id){
    FS.sel = String(id); drawFacts();
    const r = el('facts') && el('facts').querySelector(`[data-fact="${CSS.escape(String(id))}"]`);
    if (r) r.scrollIntoView({block:'center', behavior:H.ui ? H.ui.smooth() : 'auto'});
  }
  function openFact(id){ H.openFacts(); setTimeout(() => focusFact(id), 0); }

  /* ---------- text width (one setting with Write and the Shorts Script) ---------- */
  // the width setting, its table and its control are the Write module's (SpineWrite); Final only eases to a new width
  const WW = () => window.SpineWrite;
  window.addEventListener('spine:textw', () => { const b = el('final'); if (!b || !H || H.screen() !== 'final') return; b.classList.add('sf-tw-move'); clearTimeout(drawFinal.t); drawFinal.t = setTimeout(() => b.classList.remove('sf-tw-move'), 260); });

  /* ---------- Final ---------- */
  function drawFinal(){
    const body = el('final'); if (!body || !H) return;
    const sc = exportScript(), L = sc.form === 'long', nums = numbersFor(sc), P = ['yt', 'ig'].filter(k => sc[k]), w = WW().widthOf(WW().widthKey());
    const paras = (t, list) => String(t || '').split(/\n{2,}/).map(x => x.trim()).filter(Boolean).map(x => `<p>${supHTML(X().markText(x, list, nums), list[0] && list[0].plat)}</p>`).join('');
    body.classList.add('sf-final');
    body.style.maxWidth = `calc(${!L && P.length === 2 ? 2 * w.two + 24 : w.long}px + 2 * var(--s5))`;   // C8: max-width, the one property the width control moves
    // before you export: the app's rows, then the facts
    const F = facts(), G = {fix:0, open:0};
    F.forEach(f => { const n = nextOf(f); if (n === 'fix') G.fix++; else if (n === 'check' || n === 'open') G.open++; });
    const rows = (H.ready() || []).slice();
    rows.push(G.fix || G.open ? {ok:false, text:[G.open ? count(G.open, 'fact') + ' still to check' : '', G.fix ? count(G.fix, 'fact') + ' to fix' : ''].filter(Boolean).join(', '), facts:1}
      : {ok:true, text:F.length ? 'Every fact is checked' : 'No facts listed yet'});
    const row = r => `<div class="sf-row"><span class="dot ${r.ok ? 'green' : 'amber'}"></span><span>${esc(r.text)}</span>${r.facts ? `<button class="btn sm" data-sf="facts">Open Facts</button>` : r.go ? `<button class="btn sm" data-go="${esc(r.go)}">${esc(r.btn || 'Open')}</button>` : ''}</div>`;
    let prev;
    if (L){
      prev = `<article class="sf-prev">${(sc.parts || []).map(p => {
        const list = sc.facts.filter(f => String(f.part) === String(p.id)), has = norm(p.text) && !p.cut;
        const head = p.sp ? `<div class="sf-lab sf-sp">${p.cut ? 'Hard cut to the sponsor read' : 'Sponsor read'}</div>` : `<h2 class="sf-ch">${esc(p.name)}</h2>`;
        return head + (p.cut ? '' : has ? paras(p.text, list) : `<p class="sf-miss">${esc(p.sum || 'Not written yet')}</p>`); }).join('')}</article>`;
    } else {
      const col = p => {
        const Q = sc[p], hs = Q.hooks || [], list = sc.facts.filter(f => f.plat === p), many = hs.length > 1;
        const on = (t, key) => { const fl = list.filter(f => f.part === key);   // a fact in a text hook shows its number, as in the export
          return norm(t) ? `<div class="sf-on"><span class="sf-lab">On screen</span><p class="sf-tht">${supHTML(X().markText(t, fl, nums), p)}</p></div>` : '<p class="sf-miss sf-amb">No text hook picked yet</p>'; };
        let h = P.length > 1 ? `<div class="sf-colh">${ico(p)}<b>${p === 'yt' ? 'YouTube Shorts' : 'Instagram reels'}</b>${many ? `<span>${count(hs.length, 'trial reel')}</span>` : ''}</div>` : '';
        if (!hs.length) h += `${on(Q.text, 'text')}<p class="sf-miss sf-amb">${p === 'yt' ? 'YouTube' : 'Instagram'}: no hook picked yet</p>${paras(Q.opening, list.filter(f => f.part === 'opening'))}`;
        else hs.forEach((x, i) => {
          const fl = list.filter(f => f.part === 'h' + i || f.part === 'l' + i);
          h += `<div class="sf-trial">${many ? `<div class="sf-lab">Trial reel ${i + 1}</div>` : ''}${on(x.text, p === 'ig' ? 't' + i : 'text')}${paras(x.hook, fl)}${paras(x.lock, fl)}</div>`; });
        h += `${many ? '<div class="sf-lab sf-rest">The rest, the same in every trial reel</div>' : ''}${['body', 'turn', 'close'].map(r => paras(Q[r], list.filter(f => f.part === r))).join('')}`;
        return `<article class="sf-prev">${h}</article>`;
      };
      prev = `<div class="sf-cols${P.length > 1 ? ' two' : ''}">${P.map(col).join('')}</div>`;
    }
    body.innerHTML = `<header class="sf-fhead"><div class="sf-ftitle"><h1>Final</h1><p>${esc(H.title())}${H.sub() ? ' · ' + esc(H.sub()) : ''}</p></div>
        ${WW().widthHTML()}</header>
      <section class="card sf-ready" aria-label="Before you export"><div class="label">Before you export</div>${rows.map(row).join('')}</section>
      <div class="label sf-shead">The script</div>${prev}`;
    drawBar();
  }

  /* ---------- export: the menu rising from the bar at the foot of Final, with Copy beside it ---------- */
  const EXT = {docx:'.docx', pdf:'.pdf', txt:'.txt', md:'.md'};
  const EX = {open:false, enter:false, busy:false, name:'', forTitle:'', msg:'', fmt:'docx', plats:{yt:1, ig:1}, one:1, prompter:0, order:'body-first',
    inc:{titles:1, times:0, sponsor:1, text:1, sources:1, notes:0, checks:0}};
  function loadPrefs(){ try { const p = JSON.parse(store.get('ss-export') || 'null'); if (p){ ['fmt', 'one', 'prompter', 'order'].forEach(k => { if (p[k] != null) EX[k] = p[k]; }); Object.assign(EX.inc, p.inc || {}); } } catch {} }
  const savePrefs = () => store.set('ss-export', JSON.stringify({fmt:EX.fmt, one:EX.one, prompter:EX.prompter, order:EX.order, inc:EX.inc}));
  const SHORTNAME = {yt:'YouTube', ig:'Instagram', both:'YouTube and Instagram', long:''};
  // every file the menu's choices make: [{name, key, prompter, blocks}]
  function exportFiles(sc){
    sc = sc || exportScript();
    const L = sc.form === 'long', has = ['yt', 'ig'].filter(k => sc[k]), on = L ? [] : has.filter(k => EX.plats[k]);
    if (!L && !on.length) return [];
    const combine = on.length === 2 && EX.one && X().sameBody(sc.yt, sc.ig);
    const opts = Object.assign({}, EX.inc, {combine:combine ? 1 : 0, prompter:EX.prompter ? {order:EX.order} : null});
    let docs = X().documents({script:sc, opts}); if (!L) docs = docs.filter(d => d.key === 'both' || on.includes(d.key));
    const base = norm(EX.name) || 'Untitled script', several = docs.filter(d => !d.prompter).length > 1;
    return docs.map(d => { const tags = [several ? SHORTNAME[d.key] : '', d.prompter ? 'prompter' : ''].filter(Boolean);
      return {name:base + (tags.length ? ` (${tags.join(', ')})` : ''), key:d.key, prompter:d.prompter, blocks:d.blocks}; });
  }
  function menuHTML(sc){
    const L = sc.form === 'long', both = !L && sc.yt && sc.ig, same = both && X().sameBody(sc.yt, sc.ig), files = exportFiles(sc);
    const seg = (key, opts, cur, label) => `<div class="seg sf-seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button data-sf="set" data-k="${key}" data-v="${v}" aria-pressed="${String(cur) === String(v)}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const box = (k, l, on) => `<label class="sf-box"><input type="checkbox" data-sf-inc="${k}" ${on ? 'checked' : ''}><span>${l}</span></label>`;
    const ext = EXT[EX.fmt];
    return `<div class="sf-menu card${EX.enter ? ' sf-enter' : ''}" id="sfMenu" role="dialog" aria-label="Export">
      <div class="sf-mrow"><label class="label" for="sfName">Name</label><input type="text" id="sfName" value="${esc(EX.name)}" autocomplete="off"></div>
      <div class="sf-mrow"><span class="label">Format</span>${seg('fmt', [['docx', 'Word'], ['pdf', 'PDF'], ['txt', 'Text'], ['md', 'Markdown']], EX.fmt, 'Format')}</div>
      ${both ? `<div class="sf-mrow"><span class="label">Versions</span><div class="sf-line">${box('p:yt', 'YouTube', EX.plats.yt)}${box('p:ig', 'Instagram', EX.plats.ig)}</div>
        ${EX.plats.yt && EX.plats.ig ? (same ? seg('one', [[1, 'One document'], [0, 'A document for each']], EX.one ? 1 : 0, 'Documents') : '<p class="sf-help">A document for each: the bodies differ.</p>') : ''}</div>` : ''}
      <div class="sf-mrow"><span class="label">Include</span><div class="sf-grid">
        ${L ? box('titles', 'Chapter titles', EX.inc.titles) + box('times', 'Part lengths', EX.inc.times) + box('sponsor', 'Sponsor read', EX.inc.sponsor) : box('text', 'Text hook, on screen', EX.inc.text)}
        ${box('sources', 'Numbered sources', EX.inc.sources)}${box('notes', 'Claude\'s notes', EX.inc.notes)}${box('checks', 'Open checks', EX.inc.checks)}</div></div>
      <div class="sf-mrow"><span class="label">Prompter</span><div class="sf-line">${box('prompter', 'A prompter copy', EX.prompter)}${EX.prompter && !L ? seg('order', [['body-first', 'Body first'], ['as-script', 'As the script']], EX.order, 'Prompter order') : ''}</div></div>
      <div class="sf-mrow"><span class="label">You'll get</span><ul class="sf-files" id="sfFiles">${filesHTML(files, ext)}</ul></div>
      <div class="sf-mfoot">${EX.msg ? `<span class="sf-mmsg" role="status">${EX.busy ? spin() : ''}${esc(EX.msg)}</span>` : ''}<button class="btn primary" data-sf="go" ${files.length && !EX.busy ? '' : 'disabled'}>${ico('export')}${files.length > 1 ? `Export ${files.length} files` : 'Export'}</button></div>
    </div>`;
  }
  const filesHTML = (files, ext) => files.length ? files.map(f => `<li>${ico('file')}<span>${esc(f.name + ext)}</span></li>`).join('') : '<li class="sf-help">Tick YouTube or Instagram.</li>';
  function drawBar(){
    const bar = el('bar'); if (!bar || !H) return;
    const sc = exportScript(), t = H.title();
    if (EX.forTitle !== t){ EX.name = t; EX.forTitle = t; }
    keepFocus(bar, () => {
      bar.innerHTML = (EX.open ? menuHTML(sc) : '') + `<div class="fbar-in sf-barin"><button class="btn" data-sf="copyall">${ico('copy')}Copy</button>
        <button class="btn ${EX.open ? '' : 'primary'}" data-sf="exp" aria-expanded="${EX.open}" aria-haspopup="dialog">${EX.open ? ico('x') + 'Close' : ico('export') + 'Export' + ico('up')}</button></div>`;
    });
    EX.enter = false;
  }
  function setOpen(open){
    clearTimeout(setOpen.t);
    const m = !open && EX.open && document.getElementById('sfMenu');
    if (m){   // C1 menu exit: closed at once (state, button, focus); the menu fades out (opacity, 120 ms) where it is, then the bar redraws without it
      EX.open = false; EX.enter = false; EX.msg = ''; m.classList.add('sf-leave'); m.inert = true;
      const x = el('bar') && el('bar').querySelector('[data-sf="exp"]');
      if (x){ x.classList.add('primary'); x.setAttribute('aria-expanded', 'false'); x.innerHTML = ico('export') + 'Export' + ico('up'); x.focus(); }
      setOpen.t = setTimeout(drawBar, 120); return;
    }
    EX.open = open; EX.enter = open && !document.getElementById('sfMenu'); EX.msg = ''; drawBar();
    const b = el('bar'); if (open) b && b.querySelector('#sfName') && b.querySelector('#sfName').focus(); else b && b.querySelector('[data-sf="exp"]') && b.querySelector('[data-sf="exp"]').focus();
  }
  async function doExport(){
    const files = exportFiles(); if (!files.length || EX.busy) return;
    const CS = window.SpineCore;
    if (!CS){ EX.msg = 'Downloads aren\'t available on this page. Use Copy instead.'; return drawBar(); }
    EX.busy = true; EX.msg = 'Making the file…'; drawBar();
    try {
      let fmt = EX.fmt, data = null, fell = '';
      if (fmt === 'docx' || fmt === 'pdf'){
        try { data = await Promise.all(files.map(f => (fmt === 'docx' ? makeDocx : makePdf)(f.blocks))); }
        catch (e){ if (!e || e.code !== 'lib') throw e; fell = `${fmt === 'docx' ? 'Word' : 'PDF'} couldn't be made here (its library didn't load), so Spine saved Markdown instead.`; fmt = 'md'; }
      }
      if (!data) data = files.map(f => fmt === 'md' ? X().toMarkdown(f.blocks) : X().toText(f.blocks));
      for (const [i, f] of files.entries()) await CS.saveFile(f.name + EXT[fmt], data[i]);
      EX.busy = false; EX.open = false; EX.msg = ''; drawBar();
      H.notice(fell || (files.length > 1 ? `Exported ${files.length} files` : 'Exported ' + files[0].name + EXT[fmt]));
    } catch (e){
      EX.busy = false; EX.msg = e && e.code === 'unavailable' ? 'Downloads aren\'t available on this page. Use Copy instead.' : (e && e.message) || 'The file wasn\'t saved. Try again.'; drawBar();
    }
  }
  function copyAll(){
    const md = EX.fmt === 'md', files = exportFiles().filter(f => !f.prompter);
    const t = files.map(f => (md ? X().toMarkdown : X().toText)(f.blocks)).join(md ? '\n---\n\n' : '\n\n\n');
    const CS = window.SpineCore;
    if (!CS || !t.trim()){ H.notice(t.trim() ? 'Copying isn\'t available on this page.' : 'Nothing to copy yet.'); return; }
    CS.copyText(t).then(() => H.notice(files.length > 1 ? `Copied ${files.length} versions` : 'Copied'), e => H.notice((e && e.message) || 'Copying was blocked.'));
  }

  /* ---------- Word and PDF, from the shared blocks ---------- */
  const LIBS = {
    jszip:{url:'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.2/jszip.min.js', sri:'sha512-/ICos1xr6gGjsbC2d7Z6D0hmKAnNbkCv5Pp803Q75xgHowbEcgI4CVOHMHUux/ZorCuod6dzuJOjfNoCKV0tRw==', g:'JSZip'},
    jspdf:{url:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/4.2.1/jspdf.umd.min.js', sri:'sha512-plOdviVmws4Y3JAvbnpfKb2hVxKM1lCwsi3vmElYRj+tiDLffZ4FVUj5a8vyKJ9pIgl8JCAHEJ4D1iUKBecswg==', g:'jspdf'}};
  const libP = {};
  function loadLib(name){
    const L = LIBS[name]; if (window[L.g]) return Promise.resolve(window[L.g]);
    return libP[name] || (libP[name] = new Promise((ok, no) => {
      const s = document.createElement('script'), t = setTimeout(() => fail(), 20000), fail = () => { clearTimeout(t); s.remove(); delete libP[name]; no(Object.assign(new Error('The ' + name + ' library didn\'t load.'), {code:'lib'})); };
      s.src = L.url; s.integrity = L.sri; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer';
      s.onload = () => { clearTimeout(t); window[L.g] ? ok(window[L.g]) : fail(); }; s.onerror = fail; document.head.appendChild(s);
    }));
  }
  const xml = t => String(t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const isNum = t => /^\d+\.\s/.test(t);
  async function makeDocx(blocks){
    const Z = await loadLib('jszip'), z = new Z(), W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const run = (t, rpr = '') => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
    // [n] source markers become superscript numbers
    const runs = (t, rpr = '') => String(t).split(/(\[\d+\])/).filter(Boolean).map(s => /^\[\d+\]$/.test(s) ? run(s.slice(1, -1), rpr + '<w:vertAlign w:val="superscript"/><w:color w:val="2F6F73"/>') : run(s, rpr)).join('');
    // open checks become real Word comments: each is anchored on its quote when the words are found in a paragraph of its part, else on the whole paragraph
    const cm = [];
    const body = [];
    blocks.forEach(b => { if (b.k === 'note' && b.check){ body.push(b); return; } body.push(b); });
    const anchors = new Map();   // paragraph block -> [{id, from, to}]
    let sec = 0;
    body.forEach((b, i) => { if (b.k === 'h' || b.k === 'title') sec = i + 1;
      if (!(b.k === 'note' && b.check)) return;
      const c = b.check, id = cm.length; cm.push(c);
      const ps = body.slice(0, i).map((x, j) => [x, j]).filter(([x, j]) => j >= sec && x.k === 'p');
      let hit = ps.find(([x]) => c.quote && x.t.indexOf(c.quote) >= 0), host = hit ? hit[0] : (ps.length ? ps[ps.length - 1][0] : null);
      if (!host){ const prev = body.slice(0, i).reverse().find(x => x.k !== 'note' || !x.check); host = prev || null; }
      if (!host) { host = {k:'p', t:'', empty:true}; body.splice(i, 0, host); }
      const at = hit ? host.t.indexOf(c.quote) : -1;
      (anchors.get(host) || anchors.set(host, []).get(host)).push({id, from: at, to: at >= 0 ? at + c.quote.length : -1});
    });
    const cmark = (b, inner) => { const an = anchors.get(b); if (!an) return inner;
      const whole = an.filter(x => x.from < 0), part = an.filter(x => x.from >= 0);
      const open = x => `<w:commentRangeStart w:id="${x.id}"/>`, close = x => `<w:commentRangeEnd w:id="${x.id}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${x.id}"/></w:r>`;
      return whole.map(open).join('') + inner + whole.map(close).join(''); };
    // a paragraph's runs, split at the quoted words so the range markers sit right around them
    const anchored = (b, mk) => { const an = (anchors.get(b) || []).filter(x => x.from >= 0).sort((x, y) => x.from - y.from);
      const whole = (anchors.get(b) || []).filter(x => x.from < 0);
      let out = '', pos = 0; an.forEach(x => { if (x.from < pos) { whole.push(x); return; }
        out += mk(b.t.slice(pos, x.from)) + `<w:commentRangeStart w:id="${x.id}"/>` + mk(b.t.slice(x.from, x.to)) + `<w:commentRangeEnd w:id="${x.id}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${x.id}"/></w:r>`; pos = x.to; });
      out += mk(b.t.slice(pos));
      return whole.map(x => `<w:commentRangeStart w:id="${x.id}"/>`).join('') + out + whole.map(x => `<w:commentRangeEnd w:id="${x.id}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${x.id}"/></w:r>`).join(''); };
    const para = b => b.k === 'title' ? `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${anchored(b, t => run(t))}</w:p>`
      : b.k === 'h' ? `<w:p><w:pPr><w:pStyle w:val="${b.lvl === 2 ? 'Heading2' : 'Heading1'}"/></w:pPr>${anchored(b, t => run(t))}</w:p>`
      : b.k === 'note' && b.screen ? `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="E3EFEF"/><w:spacing w:before="60" w:after="120"/><w:ind w:left="120" w:right="120"/></w:pPr>${run(b.t, '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:b/><w:color w:val="1E5154"/><w:sz w:val="22"/>')}</w:p>`
      : b.k === 'note' ? `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr>${run(b.t, '<w:i/><w:color w:val="6B6B6B"/><w:sz w:val="21"/>')}</w:p>`
      : b.k === 'li' ? `<w:p><w:pPr><w:ind w:left="360" w:hanging="${isNum(b.t) ? 360 : 240}"/><w:spacing w:after="80"/></w:pPr>${cmark(b, run((isNum(b.t) ? '' : '• ') + b.t, '<w:sz w:val="21"/>'))}</w:p>`
      : `<w:p>${anchored(b, t => runs(t))}</w:p>`;
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' + (cm.length ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' : '') + '</Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + (cm.length ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>' : '') + '</Relationships>');
    z.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/><w:sz w:val="23"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="324" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:after="320"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="55524B"/><w:sz w:val="25"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:rPr><w:sz w:val="16"/></w:rPr></w:style></w:styles>`);
    z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body.filter(b => !(b.k === 'note' && b.check)).map(para).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    if (cm.length){
      const when = new Date().toISOString().replace(/\.\d+Z$/, 'Z'), cp = (t, rpr = '') => `<w:p><w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(t)}</w:t></w:r></w:p>`;
      z.file('word/comments.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments ${W}>${cm.map((c, i) => `<w:comment w:id="${i}" w:author="Spine" w:initials="SP" w:date="${when}">${cp(c.t, '<w:b/>')}${cp(c.why || '')}${c.fix ? cp('Suggested fix: ' + c.fix) : ''}</w:comment>`).join('')}</w:comments>`);
    }
    return z.generateAsync({type:'blob', mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }
  // PDF: a clean serif document; lines wrap to the page, and a block moves to a new page when it won't fit
  async function makePdf(blocks){
    const {jsPDF} = await loadLib('jspdf'), d = new jsPDF({unit:'pt', format:'a4'}), M = 72, PW = d.internal.pageSize.getWidth() - 2 * M, PH = d.internal.pageSize.getHeight() - M;
    const safe = t => String(t).replace(/₹/g, 'Rs ').replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF‘’“”–—•…]/g, '?');
    // [family, style, size, line height, space before, space after, colour]
    const ST = {title:['times', 'bold', 20, 26, 0, 14, 20], h:['times', 'bold', 14, 19, 14, 4, 20], h2:['times', 'bold', 12, 17, 10, 3, 85], p:['times', 'normal', 11.5, 17, 0, 8, 20],
      note:['times', 'italic', 10.5, 15, 0, 8, 107], screen:['helvetica', 'bold', 10.5, 15, 2, 8, [30, 81, 84]], li:['times', 'normal', 11, 16, 0, 4, 20]};
    let y = M;
    blocks.forEach(b => {
      const kind = b.k === 'h' && b.lvl === 2 ? 'h2' : b.k === 'note' && b.screen ? 'screen' : b.k, [fam, fs, size, lh, before, after, col] = ST[kind] || ST.p;
      const pen = () => { d.setFont(fam, fs); d.setFontSize(size); Array.isArray(col) ? d.setTextColor(...col) : d.setTextColor(col); };
      pen();
      const ind = b.k === 'li' ? 14 : 0, lines = d.splitTextToSize(safe(b.k === 'li' && !isNum(b.t) ? '• ' + b.t : b.t), PW - ind);
      const need = (b.k === 'h' ? lh * 3 : lh * Math.min(lines.length, 2)) + before;
      if (y > M && y + need > PH) y = (d.addPage(), M);
      y += y > M ? before : 0;
      lines.forEach(l => { if (y + lh > PH) y = (d.addPage(), M); pen(); d.text(l, M + ind, y + size); y += lh; });
      y += after;
    });
    return d.output('blob');
  }

  /* ---------- drawing everything this module owns ---------- */
  function draw(repaintHost){
    drawFacts();
    if (H && H.screen() === 'final') drawFinal();
    if (repaintHost && H) H.repaint();
    // a new batch of fixes enters once
    facts().forEach(f => (f.fix && f.fix.opts || []).forEach(o => { delete o.fresh; }));
  }
  // redraws without losing the focused control (or the caret in a text box)
  function keepFocus(root, fn){
    const a = document.activeElement, inside = a && root.contains(a);
    const key = inside ? (a.id ? '#' + a.id : a.dataset.sf ? `[data-sf="${a.dataset.sf}"]${a.dataset.k ? `[data-k="${a.dataset.k}"]` : ''}${a.dataset.v ? `[data-v="${a.dataset.v}"]` : ''}` : a.dataset.sfInc ? `[data-sf-inc="${a.dataset.sfInc}"]` : '') : '';
    const sel = inside && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null;
    fn();
    if (!key) return; const b = root.querySelector(key); if (!b) return; b.focus();
    if (sel && b.setSelectionRange) try { b.setSelectionRange(...sel); } catch {}
  }

  /* ---------- events ---------- */
  const idOf = b => b.dataset.id || (b.closest('[data-fact]') || {dataset:{}}).dataset.fact;
  function bind(){
    // a click outside the export menu closes it, before the click's own handlers redraw anything
    document.addEventListener('click', e => { if (EX.open && el('bar') && !el('bar').contains(e.target)){ EX.open = false; EX.msg = ''; drawBar(); } }, true);
    document.addEventListener('click', e => {
      if (!H) return;
      const b = e.target.closest('[data-sf]');
      if (!b){ const r = e.target.closest('.sf-fact'); if (r && !e.target.closest('a,button,input,textarea')){ FS.sel = FS.sel === r.dataset.fact ? '' : r.dataset.fact; drawFacts(); } return; }
      if (b.disabled) return;
      const a = b.dataset.sf, id = idOf(b), i = +b.dataset.i;
      switch (a){
        case 'copy': {
          const line = request(), CS = window.SpineCore;
          const show = () => { FS.copyLine = line; drawFacts(); const t = el('facts').querySelector('.sf-fallback textarea'); if (t) t.select(); };
          if (!CS) return show();
          CS.copyText(line).then(() => { FS.copyLine = ''; H.notice('Copied. Paste it into your Claude chat, then paste the answer back here.'); drawFacts(); }, show); return; }
        case 'apply': return applyPasted();
        case 'paste': { FS.paste = true; drawFacts(); const t = document.getElementById('sfPaste'); if (t) t.focus(); return; }
        case 'suggest': return suggest(id);
        case 'retry': { const j = JOBS[id]; delete JOBS[id]; return suggest(id, j && j.note); }
        case 'errx': delete JOBS[id]; return draw(true);
        case 'stop': if (JOBS[id] && JOBS[id].ctl) JOBS[id].ctl.abort(); delete JOBS[id]; H.notice('Stopped.'); return draw(true);
        case 'accept': return accept(id, i);
        case 'drop': return setFix(id, 'Fix option removed', fx => { fx.opts = fx.opts.filter((_, k) => k !== i); });
        case 'reject': return setFix(id, `Fact ${numbersFor()[id] || ''} kept as written`.replace('  ', ' '), (fx, f) => { if (statusOf(f) === 'true'){ fx.opts = []; fx.none = ''; } else fx.state = 'rejected'; });   // a true fact just drops the offer
        case 'reopen': return setFix(id, `Fact ${numbersFor()[id] || ''} reopened`.replace('  ', ' '), fx => { fx.state = 'open'; });
        case 'revert': return revert(id);
        case 'rewrite': {
          FS.note[id] = 'another take'; draw(true);
          const inp = document.querySelector(`[data-sf-note="${CSS.escape(String(id))}"]`); if (inp){ inp.focus(); inp.select(); } return; }
        case 'write': { const inp = document.querySelector(`[data-sf-note="${CSS.escape(String(id))}"]`); return suggest(id, inp ? inp.value || 'another take' : 'another take'); }
        case 'cancel': delete FS.note[id]; return draw(true);
        case 'facts': return H.openFacts();
        case 'fact': { const f = b.dataset.id ? find(b.dataset.id) : null;
          if (f) return openFact(f.id);
          const n = +b.dataset.n, nums = numbersFor(), plat = b.dataset.plat || '';
          const g = facts().find(x => nums[x.id] === n && (x.plat || '') === plat); if (g) openFact(g.id); return; }
        case 'exp': return setOpen(!EX.open);
        case 'copyall': return copyAll();
        case 'set': { const k = b.dataset.k, v = b.dataset.v; if (k === 'one') EX.one = +v; else EX[k] = v; EX.msg = ''; savePrefs(); return drawBar(); }
        case 'go': return doExport();
      }
    });
    document.addEventListener('change', e => {
      const c = e.target.closest('[data-sf-inc]'); if (!c || !H) return;
      const k = c.dataset.sfInc;
      if (k.startsWith('p:')){ EX.plats[k.slice(2)] = c.checked ? 1 : 0; }
      else if (k === 'prompter') EX.prompter = c.checked ? 1 : 0;
      else EX.inc[k] = c.checked ? 1 : 0;
      EX.msg = ''; savePrefs(); drawBar();
    });
    document.addEventListener('input', e => {
      if (e.target.id === 'sfName'){ EX.name = e.target.value; const l = document.getElementById('sfFiles'); if (l) l.innerHTML = filesHTML(exportFiles(), EXT[EX.fmt]); return; }
      if (e.target.id === 'sfPaste'){ FS.draft = e.target.value; const b = el('facts') && el('facts').querySelector('[data-sf="apply"]'); if (b) b.disabled = !norm(FS.draft); if (FS.bad){ FS.bad = false; } return; }
      const n = e.target.closest('[data-sf-note]'); if (n) FS.note[n.dataset.sfNote] = n.value;
    });
    document.addEventListener('keydown', e => {
      if (!H) return;
      const n = e.target.closest && e.target.closest('[data-sf-note]');
      if (n && e.key === 'Enter'){ e.preventDefault(); suggest(n.dataset.sfNote, n.value || 'another take'); return; }
      if (n && e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); delete FS.note[n.dataset.sfNote]; draw(true); return; }
      if (e.key === 'Escape' && EX.open){ e.preventDefault(); e.stopPropagation(); setOpen(false); }
    }, true);
  }

  const api = {loadLib, init, drawFacts, drawFinal, drawBar, focusFact, openFact,
    factState, factBlock, markHTML, mergeFacts, numbers: () => numbersFor(), exportScript, exportFiles,
    suggestFix: suggest, acceptFix: accept, revertFix: revert,
    get menuOpen(){ return EX.open; }, openExport(){ setOpen(true); }, closeExport(){ if (EX.open){ EX.open = false; EX.msg = ''; drawBar(); } },
    _test: {makeDocx, makePdf, request, nextOf, forExport, EX, FS}};
  window.SpineFinal = api;
})();
