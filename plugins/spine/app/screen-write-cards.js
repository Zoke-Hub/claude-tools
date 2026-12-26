/* Spine: the check cards and the panel's list, for both forms, with the Write screen's unsaved state (window.SpineWriteCards).
   Needs: the page's host, through init(host). Gives: SpineWriteCards, used only by screen-write.js, which loads after it. */
(function(){
  'use strict';
  let H = null;   // the page's host, handed over by screen-write.js when the page mounts it
  const NOFIX = 'No fix found that passes; edit by hand.';
  /* ---------- screen state that isn't saved with the script ---------- */
  const UI = {doc:undefined, tab:'checks', selK:null, note:null, noteVal:{}, fresh:{}, anim:{}, animRun:null, timers:{}, dirty:{},
    all:null, scopeAll:false, msg:'', cpick:{}, tpick:-1, showAll:{}, sTab:'yt', open:{}, thumbs:{}, sAuto:{}, hlWait:false};
  function resetUI(){
    Object.values(UI.timers).forEach(clearTimeout);
    Object.assign(UI, {tab:'checks', selK:null, note:null, noteVal:{}, fresh:{}, anim:{}, animRun:null, timers:{}, dirty:{}, all:null,
      scopeAll:false, msg:'', cpick:{}, tpick:-1, showAll:{}, open:{}, sAuto:{}, thread:[], hlWait:false});
  }
  const fold = s => String(s || '').toLowerCase().replace(/[‘’ʼ]/g, '\'').replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
  const has = (text, q) => !!q && fold(text).includes(fold(q));
  const hhmm = t => t ? new Date(t).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'}) : '';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const ico = (id, cls) => H.ico(id, cls);
  const esc = s => H.esc(s == null ? '' : s);

  /* ---------- the page's shared components (host.ui; UI_SPEC_2026-12-05 §2): one implementation of each ---------- */
  const U = () => H.ui;
  const spin = () => U().spin();
  // C3 inline: the button that started a job turns into its working state, with Stop beside it (and the streamed text with o.peek)
  const btnWork = (key, label, idleHTML, o = {}) => U().btnWork(key, idleHTML, 'btn sm', !!o.peek);
  // C3 inline line (no button): spinner, label, Stop
  const workLine = (key, o = {}) => U().workHTML(key, 'inline', {stop:!o.noStop, peek:!!o.peek});
  const errHTML = key => H.JOBS[key] && H.JOBS[key].err ? U().errHTML(key) : '';
  // C3 skeleton for a draft
  const skelDraft = () => U().skeleton('draft', 0);
  // C2 tabs (keys are name:key, so one listener tells the sets apart)
  const tabItems = (name, items) => items.map(([k, label, n, tip]) => [name + ':' + k, label, tip || '', n || '']);
  const tabsHTML = (name, items, on, label) => `<div class="seg tabs" role="group" data-tabs="${name}" ${label ? `aria-label="${esc(label)}"` : ''}>${U().tabsHTML(tabItems(name, items), name + ':' + on, 'data-tab')}</div>`;
  const setTabs = (el, name, items, on, label) => U().setTabs(el, tabItems(name, items), name + ':' + on, 'data-tab', label);
  const placeThumbs = () => U().placeThumbs();
  // C9 disclosure
  const discHTML = (id, label, body) => U().disclosure(id, label, body);
  // FLIP (C6, C7): the page's; items carry data-flip. With `gone`, the removed item fades where it was while the rest close the gap at once
  const flip = (sel, render, gone) => U().flip(document, sel, render, gone);

  /* ---------- shared bits of the long-form state ---------- */
  const partOf = id => H.PARTS.find(p => p.id === id);
  const selPart = () => partOf(H.wSel);
  const where = p => !p ? '' : H.numOf(p) ? 'part ' + H.numOf(p) : p.name;
  const partLabel = p => !p ? '' : H.numOf(p) ? `Part ${H.numOf(p)}: ${p.name}` : p.name;
  const opts = c => { if (!c.opts) c.opts = c.now ? [{now:c.now, how:c.how || ''}] : []; return c.opts; };
  const syncNow = c => { const o = opts(c)[0]; c.now = o ? o.now : ''; c.how = o ? o.how || '' : ''; };
  function findL(k){ for (const id of Object.keys(H.DRAFT)){ const d = H.DRAFT[id]; const c = d && (d.checks || []).find(x => x.k === k); if (c) return {form:'long', id:+id, d, c}; } return null; }
  function findS(p, id){ const c = (H.CHECKS[p] || []).find(x => x.id === id); return c ? {form:'short', p, c} : null; }
  function refOf(key){ const i = key.indexOf(':'), a = key.slice(0, i), b = key.slice(i + 1); return a === 'L' ? findL(b) : findS(a, b); }
  const keyOf = ref => ref.form === 'long' ? 'L:' + ref.c.k : ref.p + ':' + ref.c.id;

  /* ---------- one view of a check, for both forms (C7) ---------- */
  function factOf(ref){
    const c = ref.c; if (!c.fact) return null;
    if (c.factId) return H.FACTS.find(f => f.id === c.factId) || null;
    const q = fold(ref.form === 'long' ? c.quote : c.find); if (!q) return null;
    return H.FACTS.find(f => f.quote && (ref.form === 'long' ? f.part === ref.id && !f.plat : f.plat === ref.p) && (fold(f.quote).includes(q) || q.includes(fold(f.quote)))) || null;
  }
  const FS = f => (f && H.factState(f.id)) || null;
  const FSTATE = f => { const st = FS(f); return !st ? 'unchecked' : st.next === 'fixed' || st.next === 'kept' ? 'true' : st.status === 'corrected' ? 'true' : st.status; };
  function view(ref){
    const c = ref.c, L = ref.form === 'long';
    const quote = L ? c.quote || '' : c.find || '';
    const text = L ? H.flatOf(ref.d.t) : H.plain(H.ptext(ref.p, c.part));
    const f = factOf(ref), fs = c.fact ? FSTATE(f) : '';
    if (fs === 'true'){ if (L) H.done[c.k] = 1; else H.SS[ref.p].done[c.id] = 1; c.st = 'true'; }   // a verdict of true settles the check
    else if (f && c.st === 'true'){ if (L) delete H.done[c.k]; else delete H.SS[ref.p].done[c.id]; c.st = ''; }   // checked again and no longer true: the check opens again
    const isDone = L ? !!H.done[c.k] : !!H.SS[ref.p].done[c.id];
    const st = !isDone ? 'open' : c.st === 'true' ? 'true' : c.st === 'acc' || (!c.st && (c.prev || c.acc)) ? 'acc' : 'rej';
    return {key:keyOf(ref), ref, c, L, quote, text, f, fs, st, stale: st === 'open' && !!quote && !has(text, quote),
      num: L ? c.k : c.n, color: L ? c.c || 'a' : c.fact ? 'r' : 'a', o: opts(c)};
  }
  function pillHTML(v){
    const c = v.c;
    if (c.fact && v.f) return '';
    if (c.measured) return `<span class="tag tip-l" tabindex="0" data-tip="${esc(c.ev || 'Measured in the page, not by Claude.')}">Measured</span>`;
    if (!c.tag) return '';
    return `<span class="tag ${c.tag === 'Tested' ? 'tested' : ''} tip-l" tabindex="0" ${c.ev ? `data-tip="${esc(c.ev)}"` : ''}>${esc(c.tag)}</span>`;
  }
  const noteBox = (nk, label) => UI.note !== nk ? '' : `<div class="notebox" data-nb="${nk}"><input type="text" aria-label="${label || 'What should change?'}" value="${esc(UI.noteVal[nk] != null ? UI.noteVal[nk] : 'another take')}"><button type="button" class="btn primary sm" data-nbgo="${nk}">Write it</button><button type="button" class="btn sm" data-nbx>Cancel</button></div>`;
  function cardHTML(v, i){
    const c = v.c, k = v.key, sel = UI.selK === k, rw = 'rw' + k, A = (act, extra = '') => `data-cact="${act}" data-ck="${k}" ${extra}`;
    const res = v.st !== 'open' && !(v.fs === 'false' || v.fs === 'partly') ? 'res' : '';
    const enter = UI.animRun && c.run === UI.animRun ? ` enter" style="animation-delay:${[0, 40, 70][Math.min(i, 2)]}ms` : '';
    let body = '';
    const whys = `<div class="cwhy">${esc(c.why || '')}</div>${c.here && c.here !== c.why ? `<div class="cwhy">${esc(c.here)}</div>` : ''}`;
    const after = c.after && v.st === 'open' ? '<div class="cafter"><span class="tag">After your change</span></div>' : '';
    const rewriteBtn = `${btnWork(rw, 'Rewriting…', `<button type="button" class="btn sm" ${A('rw')}>${ico('refresh')}Rewrite</button>`)}`;
    if (v.st === 'acc') body = `<div class="cdone">Accepted${c.at ? ' · ' + hhmm(c.at) : ''}</div><div class="acts cacts"><button type="button" class="btn sm" ${A('rev')}>${ico('undo')}Revert</button></div>`;
    else if (v.st === 'rej') body = `<div class="cdone">Rejected${c.at ? ' · ' + hhmm(c.at) : ''}</div><div class="acts cacts"><button type="button" class="btn sm" ${A('reopen')}>Reopen</button></div>`;
    else if (v.st === 'true') body = v.f ? H.factBlock(v.f.id) : `<div class="cdone ok">${ico('check')}Checked: true</div>`;
    else if (v.stale) body = `<div class="cnote2">These words have changed since the check.</div><div class="acts cacts"><button type="button" class="btn sm" ${A('again')}>${ico('check')}Check again</button></div>`;
    else if (c.fact && (v.fs === 'unchecked' || v.fs === 'unsure')){
      const open = v.f ? `<button type="button" class="btn sm" data-sf="fact" data-id="${esc(v.f.id)}">${ico('book')}Open in Facts</button>` : `<button type="button" class="btn sm" data-sheet="facts">${ico('book')}Open in Facts</button>`;
      body = (v.f ? H.factBlock(v.f.id) : '<div class="cnote2">Not checked yet.</div>') + `<div class="acts cacts">${open}${v.fs === 'unsure' ? `<button type="button" class="btn sm" ${A('rej')}>${ico('x')}Dismiss</button>` : ''}</div>`;
    } else if (c.fact && v.f && (v.fs === 'false' || v.fs === 'partly')){
      body = H.factBlock(v.f.id);   // Suggest a fix, the options with Accept and ×, Rewrite, Reject: screen-final's, on the fact itself
    } else {
      const many = v.o.length > 1, fresh = UI.fresh[k] || new Set(), anim = UI.anim[k] || [];
      const optRows = v.o.map((o, n) => `<div class="opt ${fresh.has(n) ? 'isnew' : ''} ${anim.includes(n) ? 'enter' : ''}" data-flip="${k}#${n}" ${anim.includes(n) ? `style="animation-delay:${[0, 40, 70][Math.min(anim.indexOf(n), 2)]}ms"` : ''}>
        <div class="now">${esc(o.now)}${fresh.has(n) ? ' <span class="tag tnew">New</span>' : ''}</div>${o.how ? `<div class="how">How: ${esc(o.how)}</div>` : ''}
        ${many ? `<div class="oacts"><button type="button" class="btn sm" ${A('acc', `data-opt="${n}"`)}>${ico('check')}Accept</button>${H.xbtn(`data-cact="optx" data-ck="${k}" data-opt="${n}"`, 'Remove this suggestion')}</div>` : ''}</div>`).join('');
      const fixable = c.measured && v.quote && !v.o.length;
      const acts = v.o.length === 1 ? `<button type="button" class="btn primary sm" ${A('acc', 'data-opt="0"')}>${ico('check')}Accept</button>` : '';
      body = (v.o.length || c.note ?`<div class="sugg">${v.quote ? `<div class="was">${esc(H.shortQ(v.quote))}</div>` : ''}${optRows}${c.note && !v.o.length ? `<div class="nofixl">${esc(c.note)}</div>` : ''}</div>` : '')
        + `<div class="acts cacts">${fixable ? btnWork(rw, 'Finding a fix…', `<button type="button" class="btn sm" ${A('fix')}>${ico('spark')}Suggest a fix</button>`) : acts}`
        + `<button type="button" class="btn sm" ${A('rej')}>${ico('x')}${v.o.length ? 'Reject' : 'Dismiss'}</button>${v.quote && !fixable ? rewriteBtn : ''}</div>` + noteBox('ck:' + k);
    }
    return U().checkCard({attrs:`data-ck="${k}" data-flip="${k}" tabindex="0" aria-current="${sel ? 'true' : 'false'}"`, cls:`${res} ${sel ? 'on' : ''} ${v.stale ? 'stale' : ''}${enter}`, num:v.st === 'true' ? ico('check') : esc(v.num), color:v.color,
      title:esc(c.t), pill:pillHTML(v), after, why:whys, body});
  }
  // order in the panel (note 24): the newest run's open checks (the lines around a change first), its done ones, then each earlier run under its own disclosure
  function listHTML(views, runs, gid){
    if (!views.length) return '';
    const fulls = (runs || []).filter(r => r.kind !== 'focus'), cur = fulls[fulls.length - 1];
    const atOf = id => { const r = (runs || []).find(x => x.id === id); return r ? r.at : 0; };
    // checks from before runs were kept (no run) count as one earlier check; fact marks always sit with the newest run
    const groupOf = c => { if (!cur) return '_'; if (c.factId) return cur.id; if (!c.run) return '_'; const at = atOf(c.run); if (!at) return '_'; const g = fulls.filter(f => f.at <= at).pop(); return g ? g.id : '_'; };
    const G = new Map(); views.forEach(v => { const g = groupOf(v.c); if (!G.has(g)) G.set(g, []); G.get(g).push(v); });
    const rank = v => v.st !== 'open' ? 3 : v.stale ? 2 : v.c.after && (!cur || atOf(v.c.run) > cur.at) ? 0 : 1;
    const sorted = list => list.map((v, i) => [v, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
    const curId = cur ? cur.id : '_', now = sorted(G.get(curId) || []); G.delete(curId);
    let h = now.map(cardHTML).join('');
    [...G.entries()].map(([g, list]) => [fulls.find(f => f.id === g) || {id:g, at:0}, list]).sort((a, b) => b[0].at - a[0].at).forEach(([r, list]) => {
      const op = list.filter(v => v.st === 'open').length, dn = list.length - op;
      h += discHTML(gid + ':' + r.id, `Earlier check${r.at ? ' · ' + hhmm(r.at) : ''} · ${op} open, ${dn} done`, `<div class="cklist">${sorted(list).map(cardHTML).join('')}</div>`);
    });
    return h;
  }

  window.SpineWriteCards = {init: h => { H = h; }, NOFIX, UI, resetUI, fold, has, uid, ico, esc, U, spin, btnWork, workLine, errHTML, skelDraft,
    tabsHTML, setTabs, placeThumbs, flip, partOf, selPart, where, partLabel, opts, syncNow, refOf, keyOf, factOf, FSTATE, view, noteBox, listHTML};
})();
