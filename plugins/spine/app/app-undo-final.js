/* Spine page, Undo and Final: the one Undo and its history menu, the Final stage, the platforms toggle, and the host handed to screen-final.js. */
/* ---------- one Undo: every option, pick, accept, reject and removal can be taken back ---------- */
const UNDO = [];
const UNDOABLE = [['[data-hdis]', 'Hook removed'], ['[data-tdis]', 'Text hook option removed'], ['[data-hpick]', 'Hook picked'], ['[data-tx]', 'Text hook picked'],
  
  ['[data-oact="agree"]', 'Outline part agreed'], ['[data-oact="skip"]', 'Outline part skipped'], ['[data-rmpt]', 'Point removed'],
  ['[data-adis]', 'Angle removed'], ['[data-tdel]', 'Title option removed'], ['[data-t]', 'Title picked'], ['[data-rv$=":ok"]', 'Rule change approved'], ['[data-rv$=":keep"]', 'Rule kept as it is']];
function snapAll(){ return JSON.stringify({d:captureState(), rv:SET.rv, ap:SET.apply, sd:[...sampleDone], gr:SET.ground, sh:SET.shared, tn:[SET.train, SET.trainProps, SET.trained, SET.speech]}); }
function restoreAll(j){ const x = JSON.parse(j);
  applyState(x.d);
  SET.rv = x.rv; SET.apply = x.ap; if (x.gr) SET.ground = x.gr; if (x.sh) SET.shared = x.sh; if (x.tn) [SET.train, SET.trainProps, SET.trained, SET.speech] = x.tn; refillSet(sampleDone, x.sd); saveSettings(); drawAttention(); if (cur === 'prefs') drawSettings();
  redrawAll(); }
function addUndo(u){ UNDO.push(u); if (UNDO.length > 30) UNDO.shift(); drawUndo(true); }   // the one way onto the Undo list (30 kept)
function pushUndo(label, before){ if (snapAll() !== before) addUndo({label, before, at:Date.now()}); }
function drawUndo(toast){
  const last = UNDO[UNDO.length - 1], b = $('#undoBtn'); b.hidden = $('#undoPill').hidden = !last || cur === 'home';
  if (last) b.dataset.tip = 'Undo: ' + last.label;
  if (!last || cur === 'home') undoMenu(false); else if (!$('#undoMenu').hidden) drawUndoMenu();
  if (toast && last) toastShow(`<span>${esc(last.label)}</span><button class="btn sm" data-undo-last>${ico('undo')}Undo</button>`, 6000);
  else if (!last) $('#toast').hidden = true;
}
// watch undoable clicks before their own handlers run; keep the state as it was if the click changed anything
document.addEventListener('click', e => {
  const hit = UNDOABLE.find(([sel]) => e.target.closest(sel)); if (!hit) return;
  const before = snapAll();
  const label = typeof hit[1] === 'function' ? hit[1](e.target.closest(hit[0])) : hit[1] + placeOf(e.target);
  setTimeout(() => pushUndo(label, before), 0);
}, true);
document.addEventListener('click', e => {
  if (!e.target.closest('#undoBtn, [data-undo-last]')) return;
  const u = UNDO.pop(); if (u){ if (u.fn) u.fn(); else restoreAll(u.before); }
  $('#toast').hidden = true; drawUndo(false);
});
// where an undoable click happened, for its label ("Change accepted in Cold open", "Hook picked (Instagram)")
function placeOf(el){
  const pl = el.closest('[data-hpick],[data-tx],[data-hdis],[data-tdis]');
  if (pl){ const v = Object.values(pl.dataset)[0] || ''; return v.startsWith('ig') ? ' (Instagram)' : v.startsWith('yt') ? ' (YouTube)' : ''; }
  const nm = id => { const p = PARTS.find(x => x.id === id); return p ? ' in ' + (p.sp ? 'the sponsor part' : p.name) : ''; };
  if (el.closest('[data-screen="write"]')) return nm(wSel);
  if (el.closest('[data-screen="outline"]')) return nm(oSel);
  const a = el.closest('.angle'); if (a && a.dataset.k != null) return ': angle ' + (+a.dataset.k + 1);
  return '';
}
// C1: the history menu; hovering a row shades everything that picking it would undo
const agoShort = t => { const s = (Date.now() - (t || Date.now())) / 1000; return s < 60 ? 'Just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : Math.floor(s / 3600) + ' h ago'; };
function drawUndoMenu(){
  const m = $('#undoMenu'), rows = UNDO.slice().reverse();
  m.innerHTML = `<div class="uh"><span class="label">Changes</span><span class="muted">Newest first</span></div><div class="ul">${rows.map((u, i) => `<button class="urow" role="menuitem" data-uback="${i + 1}"><span class="l">${esc(u.label)}</span><span class="w">${agoShort(u.at)}</span></button>`).join('')}</div><div class="uf" id="undoFoot">Pick how far back to go</div>`;
}
function undoMenu(open){
  const m = $('#undoMenu'), b = $('#undoMore'); if (!m) return;
  if (open){ drawUndoMenu(); popToggle(m, b, true); }
  else if (!m.hidden) popToggle(m, null, false);
}
document.addEventListener('click', e => {
  if (e.target.closest('#undoMore')){ undoMenu($('#undoMenu').hidden || $('#undoMenu').classList.contains('out')); return; }
  const r = e.target.closest('[data-uback]'); if (!r) return;
  const n = +r.dataset.uback, u = UNDO[UNDO.length - n]; if (!u) return;
  undoMenu(false); restoreAll(u.before); UNDO.splice(UNDO.length - n);
  drawUndo(false); notice(n === 1 ? 'Undid 1 change' : 'Undid ' + n + ' changes'); $('#undoMore').focus();
});
const undoShade = n => { $$('#undoMenu .urow').forEach((r, i) => r.classList.toggle('shade', i < n)); const f = $('#undoFoot'); if (f) f.textContent = n ? 'Undo ' + n + (n === 1 ? ' change' : ' changes') : 'Pick how far back to go'; };
document.addEventListener('pointerover', e => { if (!e.target.closest || !e.target.closest('#undoMenu')) return; const r = e.target.closest('[data-uback]'); undoShade(r ? +r.dataset.uback : 0); });
document.addEventListener('focusin', e => { const r = e.target.closest && e.target.closest('#undoMenu [data-uback]'); if (r) undoShade(+r.dataset.uback); });

// the checks panel: shown or hidden per work area; the window's width decides whether shown is a column or a panel over the script.
// Crossing a width edge resets it: shown on wide windows, hidden on narrow ones.
const panelNarrow = w => SpineWrite.panelNarrow(w);
function panelDefaults(){ $$('.work').forEach(w => w.dataset.panel = panelNarrow(w) ? 'hidden' : 'shown'); }
['(max-width:1100px)', '(max-width:1359px)'].forEach(q => matchMedia(q).addEventListener('change', panelDefaults));
// Structure's Discuss: one state per width (wide: a column, shown unless closed; narrow: over the page, closed until asked for). Crossing the edge resets the narrow one,
// so a panel opened on a narrow window doesn't come back over the page after a trip through a wide one.
matchMedia('(max-width:1100px)').addEventListener('change', () => { sdOpen = false; if (cur === 'structure') drawSDisc(); });

/* ---------- final: the finished script, for both forms; Copy and Export in the bar at its foot ---------- */
// an emptied part falls back to its placeholder
document.addEventListener('change', e => { if (e.target.id === 'acCsv') $('#acCsvName').textContent = e.target.files[0]?.name || ''; });
document.addEventListener('input', e => { if (e.target.id === 'acName' || e.target.id === 'acYt') e.target.classList.remove('bad'); const t = e.target.closest('[data-ph]'); if (t && !t.textContent.trim()) t.innerHTML = ''; });
document.addEventListener('click', e => {
  const kb = e.target.closest('[data-ackind]'); if (kb){ const f = $('.acf'); f.dataset.kind = kb.dataset.ackind; $$('[data-ackind]').forEach(b => { b.classList.toggle('on', b === kb); b.setAttribute('aria-pressed', b === kb); }); $('#acName').focus(); return; }
  const fb = e.target.closest('[data-acform]'); if (fb){ $$('[data-acform]').forEach(b => { b.classList.toggle('on', b === fb); b.setAttribute('aria-pressed', b === fb); }); return; }
  if (e.target.closest('#acAdd') && $('.acf').dataset.kind === 'learned'){
    // Learn from a channel (decision 59): its own account, written in its style once Spine has learned it
    const name = $('#acName').value.trim(), yt = $('#acYt').value.trim(), subs = parseInt(($('#acSubs').value || '').replace(/[^\d]/g, ''), 10);
    if (!name){ $('#acName').classList.add('bad'); $('#acName').focus(); return; }
    if (yt && !/youtube\.com|youtu\.be/i.test(yt)){ $('#acYt').classList.add('bad'); $('#acYt').focus(); notice('That doesn\'t look like a YouTube link.'); return; }
    const k = 'c' + Date.now(); CHANNELS[k] = name;
    NEWCH[k] = {name, kind:'learned', yt, form:($('[data-acform].on') || {dataset:{acform:'long'}}).dataset.acform, subs:isFinite(subs) ? subs : 0, learn:{props:[], rules:[]}};
    ['#acName', '#acYt', '#acSubs'].forEach(x => { $(x).value = ''; $(x).classList.remove('bad'); });
    closeDoc(); S.channel = k; saveSettings(); drawChan(); setSec = 'channels'; go('prefs');
    requestAnimationFrame(() => { const c = $(`[data-learnx="${k}"]`); if (c) c.scrollIntoView({block:'nearest'}); }); return; }
  if (e.target.closest('#acAdd')){
    const trFiles = [...$('#acTr').files];
    const name = $('#acName').value.trim(); if (!name){ $('#acName').classList.add('bad'); $('#acName').focus(); return; }
    const k = 'c' + Date.now(); CHANNELS[k] = name;
    NEWCH[k] = {name, yt:$('#acYt').value.trim(), ig:$('#acIg').value.trim(), csv:$('#acCsv').files[0]?.name || '', curves:$('#acCurves').checked};
    ['#acName', '#acYt', '#acIg'].forEach(x => { $(x).value = ''; $(x).classList.remove('bad'); }); $('#acCsv').value = ''; $('#acCsvName').textContent = ''; $('#acCurves').checked = false;
    closeDoc(); S.channel = k; saveSettings(); drawChan(); go('home');
    if (trFiles.length){ SpineLearn.setTranscripts(k, trFiles); readTranscripts(trFiles).then(c => { if (NEWCH[k] && Object.keys(c).length){ addLangs(k, c); saveSettings(); drawLang(); if (cur === 'prefs') drawSettings(); } }); }
    $('#acTr').value = ''; $('#acTrName').textContent = ''; return; }
});

/* ---------- platforms (Shorts): YouTube and Instagram, one or both ---------- */
function platToggle(labels){
  return `<div class="ptog ${labels ? 'lab' : ''}" role="group" aria-label="Platforms">${['yt', 'ig'].map(k =>
    `<button data-plat="${k}" aria-pressed="${S.plat.has(k)}" ${labels ? '' : `data-tip="${PLAT[k].name}"`} aria-label="${PLAT[k].name}"><svg class="i"><use href="#i-${k}"/></svg>${labels ? `<span>${PLAT[k].short}</span>${S.plat.has(k) ? '<svg class="pchk" viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.5 3.6"/></svg>' : ''}` : ''}</button>`).join('')}</div>`;
}
/* ---------- Facts, Final and export: screen-final.js (window.SpineFinal) reads and changes the script through this host ---------- */
// a hook's on-screen text hook: YouTube has one; on Instagram each trial hook has its own (the Write module's TEXTS.ig[i] / SS.ig.text[i] / SS.ig.edit['t' + i])
const textHookOf = (p, i) => {
  const W = window.SpineWrite; if (W && typeof W.textHook === 'function') return W.textHook(p, i);
  const P = SS[p];
  if (p === 'ig' && ('t' + i) in P.edit) return P.edit['t' + i];
  if (p === 'ig' && Array.isArray(TEXTS.ig[i])) return ((TEXTS.ig[i] || [])[P.text && typeof P.text === 'object' ? P.text[i] : -1] || {}).t || '';
  return ptext(p, 'text');
};
// the script in export.js's shape; Final, Facts and the export all read it
function spineScript(){
  const facts = FACTS.map(f => ({...f})), sc = {form:S.form === 'long' ? 'long' : 'shorts', title:docTitle(), facts};
  if (S.form === 'long'){
    sc.parts = live().map(p => { const d = DRAFT[p.id];
      return {id:p.id, name:p.name, sum:p.sum || '', sp:!!p.sp, cut:cutPart(p), mins:Math.round((p.m || 0) * 60), text:hasText(p.id) ? textOf(d.t) : '', notes:(d && d.notes) || [],
        checks:((d && d.checks) || []).map(c => ({id:c.k, t:c.t, why:c.why || '', quote:c.quote || '', done:!!done[c.k]}))}; });
    return sc;
  }
  plats().forEach(p => { const P = SS[p];
    sc[p] = {hooks:P.hooks.map(i => ({hook:plain(ptext(p, 'h' + i)), lock:plain(ptext(p, 'l' + i)), text:plain(textHookOf(p, i))})),
      text:plain(P.hooks.length ? textHookOf(p, P.hooks[0]) : ptext(p, 'text')),
      opening:plain(ptext(p, 'opening')), body:plain(ptext(p, 'body')), turn:plain(ptext(p, 'turn')), close:plain(ptext(p, 'close')),
      checks:activeChecks(p).map(c => ({t:c.t, why:c.why || '', done:!!P.done[c.id]}))}; });
  // the app keys a hook's facts by its HOOKS index (h3, l3); export.js counts hooks by position
  sc.facts = facts.filter(f => !f.plat || S.plat.has(f.plat)).map(f => f.plat && /^[hlt]\d+$/.test(f.part) ? {...f, part:f.part[0] + SS[f.plat].hooks.indexOf(+f.part.slice(1))} : f);
  sc.notes = BASE.notes || [];
  return sc;
}
SpineFinal.init({
  ui: UIKIT,
  script: spineScript,
  facts: () => FACTS,
  setFacts: list => refill(FACTS, SpineExport.migrateFacts(list)),
  changed(){ syncFactMarks(); saveNow(); redrawAll(); },
  repaint(){ if (cur === 'write') drawWrite(); if (cur === 's-script') drawShorts(); },
  undo(label, fn){ const before = snapAll(); fn(); pushUndo(label, before); },
  replace(f, quote, now){
    if (f.plat){ const P = SS[f.plat], t = ptext(f.plat, f.part); if (!t.includes(quote)) return false; P.edit[f.part] = t.replace(quote, now); P.fresh[f.part] = now; return true; }
    const d = DRAFT[f.part]; if (!d) return false; const h = replaceQuote(d.t, quote, now); if (h == null) return false; d.t = h; return true; },
  async fixArgs(f){
    if (f.plat) return {engine:'shorts', text:plain(ptext(f.plat, f.part)), platform:f.plat, context:{brief:briefFor()}, rules:await rulesFor(SHORT_STAGES, {plat:f.plat}), channel:chan(), pace:S.pace};
    const p = PARTS.find(x => x.id === f.part), d = DRAFT[f.part];
    return {engine:'long', text:d ? d.t : '', context:{brief:briefFor(), part:p ? partFor(p) : null}, rules:await rulesFor('write'), channel:chan(), pace:S.pace};
  },
  ready(){
    if (S.form === 'long'){
      const Lv = live(), oc = openChecks(), oOpen = Lv.filter(p => (oOf(p.id) || {}).st === 'open').length, empty = Lv.filter(p => !cutPart(p) && !hasText(p.id)).length;
      return [{ok:!oOpen, text:oOpen ? `${oOpen} outline part${oOpen > 1 ? 's' : ''} still open` : 'Outline agreed', go:oOpen ? 'outline' : '', btn:'Open Outline'},
        {ok:!empty, text:empty ? `${empty} part${empty > 1 ? 's' : ''} not written yet` : 'Every part is written', go:empty ? 'write' : '', btn:'Open Write'},
        {ok:!oc, text:oc ? `${oc} check${oc > 1 ? 's' : ''} still open in Write` : 'Every check in Write is answered', go:oc ? 'write' : '', btn:'Open Write'}];
    }
    return plats().map(p => { const n = activeChecks(p).filter(c => !SS[p].done[c.id]).length, hk = SS[p].hooks.length;
      return {ok:!n && !!hk, text:`${PLAT[p].name}: ${!hk ? 'no hook picked yet' : n ? n + ' check' + (n > 1 ? 's' : '') + ' still open' : SS[p].checked == null ? 'not checked yet' : 'every check answered'}${p === 'ig' && hk > 1 ? ` · ${hk} trial reels` : ''}`,
        go:n || !hk ? 's-script' : '', btn:'Open Script'}; });
  },
  where: factWhere,
  title: docTitle, sub: docSub, docId: () => (DOC && DOC.id) || '',
  notice, openFacts: () => go(here() + '--facts'), screen: () => cur,
});
function setSTarget(){ $$('.sTarget').forEach(x => x.textContent = S.sTarget + ' s'); }
function docSub(){ return (S.form === 'long' ? 'Long-form · ' + S.target + ' min' : 'Short · ' + S.sTarget + ' s · ' + (JOB_NAME[BRIEF.job] ? JOB_NAME[BRIEF.job] + ' · ' : '') + platName()) + (S.channel === 'standalone' ? ' · standalone' : ''); }
function showLater(from){ let n = from.closest('.card'); n = n && n.nextElementSibling; while (n && !n.classList.contains('note')) n = n.nextElementSibling; if (n) n.hidden = false; }
function drawPlat(){
  drawShorts();
  if (S.form === 'short' && cur !== 'home') $('#docForm').textContent = docSub();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-plat]'); if (!b) return;
  const k = b.dataset.plat;
  if (S.plat.has(k)){ if (S.plat.size > 1) S.plat.delete(k); } else S.plat.add(k);
  drawPlat();
  if (cur === 'brief') { const f = b.closest('.field'); if (f) f.querySelector('.ptog').outerHTML = platToggle(); }
});

