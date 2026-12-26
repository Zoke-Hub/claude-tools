/* Spine page, Structure and Outline: the part cards (drag, add, rename), the structure Discuss, the outline points and their checks. */
/* ---------- structure: cards to drag (C5), a Discuss panel beside them (C4); first arrival researches, then lays out the parts (§3) ---------- */
const live = () => PARTS.filter(p => !p.sp || S.sponsor);
const numOf = p => { if (p.sp || p.edge) return ''; return live().filter(x => !x.sp && !x.edge).indexOf(p) + 1; };
const partLabel = p => p.sp ? 'Sponsor' : numOf(p) ? `Part ${numOf(p)}: ${p.name}` : p.name;
const partTime = p => `<b>${mmss(p.m)}</b> · ${Math.round(p.m * wpm() / 10) * 10} words`;
let SFOCUS = [], sOpening = -1, sdHidden = false, sdOpen = false, sSuppress = false;
function drawTotal(){
  const L = live(), has = L.some(p => !p.sp), tot = L.reduce((a, p) => a + p.m, 0), d = tot - S.target;
  $('#totCard').hidden = !has;
  $('#totOut').textContent = mmss(tot); $('#totTarget').textContent = 'of ' + mmss(S.target);
  const st = $('#totState');
  if (Math.abs(d) <= 0.25){ st.className = 'state ok'; st.textContent = 'On target'; }
  else if (d > 0){ st.className = 'state over'; st.textContent = mmss(d) + ' over'; }
  else { st.className = 'state under'; st.textContent = mmss(-d) + ' under'; }
}
function altsHTML(){
  return SALTS.map((A, i) => { const L = A.filter(p => !p.sp || S.sponsor), tot = L.reduce((a, p) => a + p.m, 0);
    return `<div class="card salt land6"><div class="st"><b>Another structure</b><span class="muted"> · ${L.filter(p => !p.sp).length} parts, ${mmss(tot)}</span><div class="sp">${L.map(p => esc(p.sp ? 'Sponsor' : p.name)).join(' · ')}</div></div><button class="btn primary sm" data-saltuse="${i}">Use this structure</button>${xbtn(`data-saltx="${i}"`, 'Remove this structure')}</div>`; }).join('');
}
function scardHTML(p){
  const s = p.id === sSel, n = numOf(p), canRm = live().filter(x => !x.sp).length > 2;
  const body = !s ? '' : `<div class="sx disc-body ${sOpening === p.id ? '' : 'open'}"><div><div class="sxin">
      ${p.sp ? '' : `<div><div class="label">Your pointers</div><textarea data-ptrs="${p.id}" rows="2" placeholder="What this part must cover, or avoid" aria-label="Your pointers for ${esc(p.name)}">${esc(p.ptrs || '')}</textarea>
        <div class="prow2"><button class="btn sm" data-psend="${p.id}" ${(p.ptrs || '').trim() ? '' : 'disabled'}>${ico('msg')}Send to Discuss</button><span class="quiet">Kept with the part, for its outline and draft.</span></div></div>`}
      <div><div class="label">Length</div><div class="lenrow"><input type="range" min="0.25" max="6" step="0.25" value="${p.m}" data-pm="${p.id}" aria-label="${esc(p.name)} length"><span class="lt" data-ptime2="${p.id}">${partTime(p)}</span>${p.m !== p.est ? `<button class="btn sm" data-reset="${p.id}" data-tip="Claude's length: ${mmss(p.est)}">Reset</button>` : ''}</div></div>
      <div class="sact"><div class="mwrap"><button class="btn sm" data-smore="${p.id}" aria-haspopup="menu" aria-expanded="false">More${ico('down')}</button><div class="pop smenu" role="menu" hidden><button class="mi" role="menuitem" data-smv="up">Move up</button><button class="mi" role="menuitem" data-smv="down">Move down</button><button class="mi" role="menuitem" data-smv="top">Move to the top</button><button class="mi" role="menuitem" data-smv="end">Move to the end</button></div></div>
        <span class="end">${p.sp ? `<div class="seg"><button data-spm="segue" class="${S.spMode === 'segue' ? 'on' : ''}" data-tip="Claude writes the way in: one line, or the sponsor woven into the story">Write a segue</button><button data-spm="cut" class="${S.spMode === 'cut' ? 'on' : ''}" data-tip="No lead-in line; the script cuts to the read">Hard cut</button></div>`
          : `<button class="btn sm danger" data-rmpart="${p.id}" ${canRm ? '' : 'disabled data-tip="A structure needs at least two parts"'}>${ico('x')}Remove this part</button>`}</span></div>
    </div></div></div>`;
  return `<div class="card scard ${s ? 'sel' : ''} ${p.sp ? 'sp' : ''} ${SFOCUS.includes(p.id) ? 'inscope' : ''}" data-srow="${p.id}" data-k="${p.id}" data-sel-owner>
    <span class="grip" data-grip aria-hidden="true">${ico('grip')}</span><span class="num">${n}</span>
    <div><div class="nm" ${s && !p.sp ? 'contenteditable="true" spellcheck="false" data-ph="Part name"' : ''}>${esc(p.name)}</div>${p.sp ? '<span class="tag">Sponsor</span>' : ''}${p.sp ? `<div class="sum">${S.spMode === 'segue' ? 'With a segue' : 'Hard cut'}</div>` : `<div class="sum" ${s ? 'contenteditable="true" data-ph="What this part covers"' : ''}>${esc(p.sum)}</div>`}</div>
    <span class="time" data-ptime="${p.id}">${partTime(p)}</span>${body}</div>`;
}
function drawStructure(){
  const L = live(), has = L.some(p => !p.sp);
  if (sSel !== -1 && !L.some(p => p.id === sSel)) sSel = -1;
  SFOCUS = SFOCUS.filter(id => L.some(p => p.id === id));
  $('#structTop').innerHTML = CHAINS.struct ? progressHTML('struct')
    : has ? altsHTML() + `<div class="stop">${btnWork('struct', `<button class="btn sm" data-suggest>${ico('refresh')}Suggest another structure</button>`, 'btn sm', false)}</div>`
    : `<div class="card hempty">${JOBS.struct ? workHTML('struct') : `<b>No parts yet</b><span class="muted">Claude lays out the parts from the brief, against the length you set. Or add them yourself.</span><div class="acts"><button class="btn primary" data-suggest>${ico('spark','i')}Suggest a structure</button></div>`}</div>`;
  drawTotal();
  $('#srows').innerHTML = has ? L.map(scardHTML).join('') : CHAINS.struct || (JOBS.struct && JOBS.struct.ctl) ? skeleton('scard', 5) : '';
  $('#sFoot').hidden = !has && !!(CHAINS.struct || JOBS.struct);
  $('#toOutline').disabled = !has; $('#toOutline').dataset.tip = has ? '' : 'Needs parts first';
  if (sOpening !== -1){ const b = $(`#srows [data-srow="${sOpening}"] .sx`); sOpening = -1; if (b){ void b.offsetWidth; requestAnimationFrame(() => b.classList.add('open')); } }
  $$('#srows textarea[data-ptrs]').forEach(t => growTA(t, 2, 8));
  drawSDisc();
}
function drawSDisc(){
  const d = $('#sDisc'); if (!d.querySelector('[data-dscope="sd"]')) d.innerHTML = discussShell('sd', true);
  $('#sWrap').classList.toggle('nodisc', sdHidden); $('#sWrap').classList.toggle('dopen', sdOpen);
  discussFill('sd');
}
const sOf = id => PARTS.find(p => p.id === +id);
function selectCard(id){ sSel = id; SFOCUS = [id]; sOpening = id; drawStructure(); }
DESELECT.structure = () => { if (sSel === -1 && !SFOCUS.length) return false; sSel = -1; SFOCUS = []; drawStructure(); return true; };
$('#srows').addEventListener('input', e => {
  const r = e.target.closest('[data-pm]');
  if (r){ const p = sOf(r.dataset.pm); p.m = +r.value; const t = $(`[data-ptime="${p.id}"]`), t2 = $(`[data-ptime2="${p.id}"]`); if (t) t.innerHTML = partTime(p); if (t2) t2.innerHTML = partTime(p); drawTotal(); return; }   // slider: only its card's time and the total while dragging
  const pt = e.target.closest('[data-ptrs]'); if (pt){ const p = sOf(pt.dataset.ptrs); p.ptrs = pt.value; growTA(pt, 2, 8); const b = $(`[data-psend="${p.id}"]`); if (b) b.disabled = !pt.value.trim(); return; }
  const nm = e.target.closest('.nm'); if (nm && sSel !== -1){ sOf(sSel).name = nm.textContent; if (!nm.textContent) nm.innerHTML = ''; discussFill('sd'); }
  const sm = e.target.closest('.sum'); if (sm && sSel !== -1){ sOf(sSel).sum = sm.textContent; if (!sm.textContent) sm.innerHTML = ''; }
});
$('#srows').addEventListener('change', e => { const r = e.target.closest('[data-pm]'); if (!r) return; const y = $('[data-screen="structure"]').scrollTop; drawStructure(); $('[data-screen="structure"]').scrollTop = y; const n = $(`[data-pm="${r.dataset.pm}"]`); if (n) n.focus({preventScroll:true}); drawDocBar(); });
$('#srows').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.nm')){ e.preventDefault(); e.target.blur(); } });
function moveLive(id, to){   // to: an index in live()
  const L = live(), ids = L.map(p => p.id), from = ids.indexOf(id); if (from < 0) return false;
  to = Math.max(0, Math.min(L.length - 1, to)); if (to === from) return false;
  ids.splice(from, 1); ids.splice(to, 0, id); reorderLive(ids); return true;
}
function reorderLive(ids){ const L = live(), byId = new Map(L.map(p => [p.id, p])), P2 = [...PARTS]; let k = 0;
  PARTS.forEach((p, i) => { if (L.includes(p)) P2[i] = byId.get(ids[k++]); }); refill(PARTS, P2); }
const afterParts = () => { drawOutline(); drawWrite(); drawStages(); };
$('#srows').addEventListener('click', e => {
  if (sSuppress){ sSuppress = false; return; }
  const rs = e.target.closest('[data-reset]'); if (rs){ const p = sOf(rs.dataset.reset); p.m = p.est; drawStructure(); drawDocBar(); return; }
  const sp = e.target.closest('[data-spm]'); if (sp){ S.spMode = sp.dataset.spm; drawStructure(); drawOutline(); drawWrite(); return; }
  const ps = e.target.closest('[data-psend]'); if (ps){ sendPointers(+ps.dataset.psend); return; }
  const rp = e.target.closest('[data-rmpart]'); if (rp){ const p = sOf(rp.dataset.rmpart); if (!p || live().filter(x => !x.sp).length <= 2) return; const before = snapAll();
    flip($('#srows'), '.scard', () => { PARTS.splice(PARTS.indexOf(p), 1); sSel = -1; SFOCUS = SFOCUS.filter(x => x !== p.id); drawStructure(); });
    pushUndo('Part removed: ' + p.name, before); afterParts(); return; }
  const mo = e.target.closest('[data-smore]'); if (mo){ popToggle(mo.nextElementSibling, mo); return; }
  const mv = e.target.closest('[data-smv]'); if (mv){ const p = sOf(sSel), L = live(), i = L.indexOf(p), to = {up:i - 1, down:i + 1, top:0, end:L.length - 1}[mv.dataset.smv], before = snapAll();
    popToggle(mv.closest('.pop'), null, false);
    flip($('#srows'), '.scard', () => { if (moveLive(p.id, to)) drawStructure(); });
    pushUndo('Part moved: ' + p.name, before); afterParts(); return; }
  const card = e.target.closest('[data-srow]'); if (!card || e.target.closest('button, input, textarea, .pop, .sx')) return;
  const id = +card.dataset.srow;
  if (e.metaKey || e.ctrlKey){ SFOCUS = SFOCUS.includes(id) ? SFOCUS.filter(x => x !== id) : [...SFOCUS, id]; drawStructure(); return; }   // adds a card to Discuss's scope
  if (id !== sSel) selectCard(id);
  else if (!e.target.closest('[contenteditable=true]')){ sSel = -1; SFOCUS = []; drawStructure(); }   // the selected card's empty area deselects
});
$('#structTop').addEventListener('click', e => {
  if (e.target.closest('[data-suggest]')){ suggestStructure(); return; }
  const u = e.target.closest('[data-saltuse]'); if (u){ const i = +u.dataset.saltuse, A = SALTS[i], before = snapAll(); SALTS.splice(i, 1); applyStructure(A); pushUndo('Another structure used', before); return; }
  const x = e.target.closest('[data-saltx]'); if (x){ const before = snapAll(); flip($('#structTop'), '.salt', () => { SALTS.splice(+x.dataset.saltx, 1); drawStructure(); }, x.closest('.salt')); pushUndo('Structure option removed', before); }
});
const structureCall = async o => LONG().structure({brief:briefFor(), targetMin:S.target, sponsor:{on:S.sponsor, mode:S.spMode}, channel:chan(), rules:await rulesFor('structure'), ...o});
function toParts(r){
  const list = (r || []).map(p => ({id:nextId++, name:p.name || 'Part', sum:p.sum || '', est:+p.est || 2, m:+p.est || 2, ...(p.sp ? {sp:1, name:'Sponsor'} : {}), ...(p.edge ? {edge:1} : {})}));
  if (!list.length) throw Object.assign(new Error('Claude\'s answer came back in the wrong shape. Try again.'), {code:'bad_json'});
  if (!list.some(p => p.sp)) list.splice(Math.ceil(list.length / 2), 0, {id:nextId++, name:'Sponsor', sum:'', est:1.5, m:1.5, sp:1});
  return list;
}
function applyStructure(list){
  refill(PARTS, list); refill(O, list.map(p => ({id:p.id, st:'open', pts:[], notes:[]})));
  reset(DRAFT); reset(done); reset(kept); reset(take); reset(CIDEAS); cdel.clear(); refill(FACTS, FACTS.filter(f => f.part == null));
  sSel = -1; SFOCUS = []; oSel = wSel = list[0].id; if (BRIEF.auto) delete BRIEF.auto.o;
  renameAll(); drawStages();
}
function suggestStructure(){   // the first structure lands as the parts; later ones are options above them (note 30)
  const had = live().some(p => !p.sp);
  run('struct', had ? 'Suggesting another structure…' : 'Suggesting a structure…', structureCall, drawStructure, r => {
    const list = toParts(r), before = snapAll();
    if (had){ SALTS.push(list); pushUndo('Another structure suggested', before); }
    else { applyStructure(list); pushUndo('Structure suggested', before); }
  });
}
const resLine = x => x.t + ((x.pts || '').trim() ? ` (writer's points: ${x.pts.trim()})` : '');
function autoStructure(){   // §3: on first arrival with no parts, research each To-research item from Claude's own knowledge, then lay out the parts
  BRIEF.auto = BRIEF.auto || {};
  if (BRIEF.auto.s || live().some(p => !p.sp) || CHAINS.struct || JOBS.struct || !hasAngle()) return;
  BRIEF.auto.s = 1;
  const items = RES.long.filter(x => x.t && !(x.found && x.found.answer));
  chainRun('struct', 'Getting the structure ready', [
    items.map(x => ({name:'Research: ' + x.t, call: o => LONG().research({brief:briefFor(), toResearch:[resLine(x)], channel:chan(), language:curLang(), ...o}),
      apply: r => { const f = (r && r.items || [])[0]; if (!f) return; const before = snapAll(); x.found = {answer:f.answer || 'Not sure.', confidence:f.confidence || 'low', checkHow:f.checkHow || ''}; pushUndo('Research answer: ' + x.t, before); }})),
    [{name:'Laying out the parts', call: structureCall, apply: r => { if (live().some(p => !p.sp)) return; const before = snapAll(); applyStructure(toParts(r)); pushUndo('Structure suggested', before); }}]
  ], {par:2, redraw: () => { if (cur === 'structure') drawStructure(); drawStages(); }});
}
// C4 on Structure: the selected cards are the scope; changes land at once, each message with Revert
function applyDiscussParts(list){
  const hidden = PARTS.filter(p => p.sp && !S.sponsor);
  const next = list.map(np => { const old = np.id != null ? sOf(np.id) : null;
    if (old) return {...old, name: np.name || old.name, sum: np.sum != null ? np.sum : old.sum, m: np.est != null && isFinite(+np.est) && +np.est > 0 ? +np.est : old.m};
    return {id:nextId++, name:np.name || 'New part', sum:np.sum || '', est:+np.est || 2, m:+np.est || 2, ...(np.sp ? {sp:1, name:'Sponsor'} : {}), ...(np.edge ? {edge:1} : {})}; });
  hidden.forEach(h => { if (!next.some(p => p.id === h.id)) next.splice(Math.min(PARTS.indexOf(h), next.length), 0, h); });
  refill(PARTS, next);
}
DISC.sd = {ph:'Ask for a change to these parts, or the whole structure', empty:'Ask for a change to these parts, or the whole structure. Changes happen straight away; each one can be reverted.',
  off: () => live().some(p => !p.sp) ? '' : 'Parts first, then we can talk them through.',
  scope: () => { const sc = SFOCUS.map(sOf).filter(Boolean); return sc.length ? sc.map(p => ({id:p.id, label:partLabel(p), x:1})) : [{id:'all', label:'The whole structure'}]; },
  unscope(id){ SFOCUS = SFOCUS.filter(x => String(x) !== id); drawStructure(); },
  plus: () => { const rest = live().filter(p => !SFOCUS.includes(p.id)); return live().some(p => !p.sp) && rest.length ? `<button class="chip addc" data-sdplus aria-haspopup="menu" aria-expanded="false">${ico('plus')}<span>Add a part</span></button><div class="pop" id="sdPlus" role="menu" hidden>${rest.map(p => `<button class="mi" role="menuitem" data-sdadd="${p.id}">${esc(partLabel(p))}</button>`).join('')}</div>` : ''; },
  msgs: () => SDISC,
  send(v){
    SDISC.push({who:'you', text:v}); const focus = [...SFOCUS];
    run('sd', 'Thinking…', async o => LONG().discussStructure({brief:briefFor(), parts:live().map(p => ({id:p.id, name:p.name, sum:p.sum || '', est:p.m, sp:p.sp ? 1 : 0, edge:p.edge ? 1 : 0})), message:v, focus, thread:SDISC.slice(0, -1).map(m => ({who:m.who, text:m.text})), channel:chan(), rules:await rulesFor('structure'), ...o}), () => discussFill('sd'), r => {
      const m = {who:'claude', text:r.reply || ''};
      if (Array.isArray(r.parts) && r.parts.length){ const before = snapAll(), was = JSON.stringify(PARTS);
        flip($('#srows'), '.scard', () => { applyDiscussParts(r.parts); drawStructure(); });
        m.chg = (r.changes || []).length ? r.changes : ['Structure updated']; m.was = was; SDISC.push(m);
        pushUndo(`Discuss: ${m.chg.length} change${m.chg.length === 1 ? '' : 's'}`, before); afterParts(); }
      else SDISC.push(m);
    });
  },
  revert(n){ const m = SDISC[n]; if (!m || !m.was || m.reverted) return; const before = snapAll();
    flip($('#srows'), '.scard', () => { refill(PARTS, JSON.parse(m.was)); m.reverted = true; drawStructure(); }); pushUndo('Discuss: changes reverted', before); afterParts(); }
};
function sendPointers(id){
  const p = sOf(id); if (!p || !(p.ptrs || '').trim() || working('sd')) return;
  SFOCUS = [id]; if (sdHidden) sdHidden = false; if (matchMedia('(max-width:1100px)').matches) sdOpen = true; drawStructure();
  DISC.sd.send(`My pointers for ${partLabel(p)}: ${p.ptrs.trim()}`);
}
document.addEventListener('click', e => {
  const pl = e.target.closest('[data-sdplus]'); if (pl){ popToggle($('#sdPlus'), pl); return; }
  const ad = e.target.closest('[data-sdadd]'); if (ad){ SFOCUS.push(+ad.dataset.sdadd); drawStructure(); return; }
  if (e.target.closest('[data-dclose="sd"]')){ if (matchMedia('(max-width:1100px)').matches) sdOpen = false; else sdHidden = true; drawSDisc(); return; }
  if (e.target.closest('[data-sdopen]')){ sdHidden = false; sdOpen = true; drawSDisc(); const t = $('[data-dmsg="sd"]'); if (t) t.focus(); }
});
$('#addPart').onclick = () => { const id = nextId++, before = snapAll(); const at = PARTS.length && PARTS[PARTS.length - 1].edge ? PARTS.length - 1 : PARTS.length;
  PARTS.splice(at, 0, {id, name:'New part', sum:'', est:2, m:2}); O.push({id, st:'open', pts:[], notes:[]}); selectCard(id); pushUndo('Part added', before); afterParts();
  requestAnimationFrame(() => { const c = $(`#srows [data-srow="${id}"]`); if (c){ c.classList.add('land'); c.scrollIntoView({block:'nearest', behavior:smooth()}); const n = c.querySelector('.nm'); if (n){ n.focus(); document.getSelection().selectAllChildren(n); } } }); };

// C5: drag a card by its grip (or an unselected card anywhere) with the pointer; neighbours slide out of the way
let DRAG = null;
$('#srows').addEventListener('pointerdown', e => {
  if (e.button !== 0 || DRAG) return;
  const card = e.target.closest('.scard[data-srow]'); if (!card) return;
  const onGrip = !!e.target.closest('[data-grip]');
  if (!onGrip && (card.classList.contains('sel') || e.target.closest('button, input, textarea, select, [contenteditable=true], .pop, .sx'))) return;
  if (onGrip) e.preventDefault();
  DRAG = {card, id:+card.dataset.srow, x:e.clientX, y:e.clientY, py:e.clientY, pid:e.pointerId, lifted:false, raf:0};
});
document.addEventListener('pointermove', e => {
  if (!DRAG || e.pointerId !== DRAG.pid) return;
  if (!DRAG.lifted){ if (Math.hypot(e.clientX - DRAG.x, e.clientY - DRAG.y) < 4) return; dragLift(e); }
  DRAG.py = e.clientY; DRAG.px = e.clientX; dragFrame();
});
document.addEventListener('pointerup', e => { if (DRAG && e.pointerId === DRAG.pid){ if (!DRAG.lifted){ DRAG = null; return; } const r = $('#srows').getBoundingClientRect(), out = e.clientX < r.left - 48 || e.clientX > r.right + 48; dragEnd(out ? 'cancel' : 'drop'); } });
document.addEventListener('pointercancel', e => { if (DRAG && e.pointerId === DRAG.pid){ if (DRAG.lifted) dragEnd('cancel'); else DRAG = null; } });
ESCAPES.unshift(() => { if (!DRAG || !DRAG.lifted) return false; dragEnd('cancel'); return true; });
function dragLift(e){
  const card = DRAG.card, r = card.getBoundingClientRect(), ph = document.createElement('div');
  ph.className = 'sph'; ph.style.height = r.height + 'px'; card.parentNode.insertBefore(ph, card);
  try { card.setPointerCapture(e.pointerId); } catch {}
  Object.assign(card.style, {left:r.left + 'px', top:r.top + 'px', width:r.width + 'px', transform:'translate3d(0,0,0)'});
  card.classList.add('lifted'); document.body.classList.add('dragging');
  requestAnimationFrame(() => card.classList.add('up'));   // the lift: scale and shadow ease in over 120 ms while the card already follows the pointer
  Object.assign(DRAG, {lifted:true, r0:r, ph, before:snapAll()});
}
function dragFrame(){
  if (!DRAG || !DRAG.lifted) return; if (DRAG.raf){ cancelAnimationFrame(DRAG.raf); DRAG.raf = 0; }
  const list = $('#srows'), sc = $('[data-screen="structure"]'), sr = sc.getBoundingClientRect();
  const band = 56, y = DRAG.py; let v = 0;
  if (y < sr.top + band) v = -14 * Math.min(1, (sr.top + band - y) / band); else if (y > sr.bottom - band) v = 14 * Math.min(1, (y - (sr.bottom - band)) / band);
  if (v) sc.scrollTop += v;
  const dy = y - DRAG.y; DRAG.card.style.transform = `translate3d(0,${dy}px,0)`;
  const c = DRAG.r0.top + dy + DRAG.r0.height / 2 - list.getBoundingClientRect().top;   // the card's centre in the list
  const sib = (el, dir) => { let s = dir < 0 ? el.previousElementSibling : el.nextElementSibling; while (s && s === DRAG.card) s = dir < 0 ? s.previousElementSibling : s.nextElementSibling; return s && s.matches('.scard') ? s : null; };
  for (let guard = 0; guard < 40; guard++){
    const nx = sib(DRAG.ph, 1), pv = sib(DRAG.ph, -1);
    if (nx && c > nx.offsetTop + nx.offsetHeight / 2){ shiftPast(nx, () => nx.after(DRAG.ph)); continue; }
    if (pv && c < pv.offsetTop + pv.offsetHeight / 2){ shiftPast(pv, () => pv.before(DRAG.ph)); continue; }
    break;
  }
  if (v) DRAG.raf = requestAnimationFrame(dragFrame);
}
function shiftPast(el, move){ const t0 = el.offsetTop; move(); const d = t0 - el.offsetTop; if (!RM && d) el.animate([{transform:`translateY(${d}px)`}, {transform:'none'}], {duration:200, easing:'cubic-bezier(0.65,0,0.35,1)'}); }
function dragEnd(how){
  const D = DRAG; DRAG = null; if (D.raf) cancelAnimationFrame(D.raf);
  const card = D.card, ph = D.ph;
  if (how !== 'drop' && ph.nextElementSibling !== card){   // cancel: the placeholder goes back to the card's own place, the neighbours slide back with it
    const sibs = [...ph.parentNode.children].filter(el => el.matches('.scard') && el !== card), t0 = sibs.map(el => el.offsetTop);
    card.before(ph);
    if (!RM) sibs.forEach((el, i) => { const d = t0[i] - el.offsetTop; if (d) el.animate([{transform:`translateY(${d}px)`}, {transform:'none'}], {duration:150, easing:'cubic-bezier(0.23,1,0.32,1)'}); });
  }
  const ids = [...ph.parentNode.children].filter(el => el === ph || (el.matches('.scard[data-srow]') && el !== card)).map(el => el === ph ? D.id : +el.dataset.srow);
  const ms = how === 'drop' ? 200 : 150, target = ph.getBoundingClientRect().top - D.r0.top;   // where the card will sit, scrolling included
  sSuppress = true; setTimeout(() => sSuppress = false, 0);
  const finish = () => {
    card.classList.remove('lifted', 'up', 'settle'); card.removeAttribute('style'); ph.remove(); document.body.classList.remove('dragging');
    if (how !== 'drop') return;
    const was = live().map(p => p.id).join(); reorderLive(ids);
    if (live().map(p => p.id).join() !== was){ const p = sOf(D.id); pushUndo('Part moved: ' + p.name, D.before); }
    drawStructure(); afterParts();
    if (RM){ const c = $(`#srows [data-srow="${D.id}"]`); if (c) c.animate([{opacity:.6}, {opacity:1}], {duration:120, easing:'ease-out'}); }   // reduced motion: no travel, a short settle
  };
  if (RM){ finish(); return; }
  // the settle: the card travels to its slot, its scale and shadow ease back (no bounce), then it rejoins the list
  card.classList.add('settle'); card.classList.remove('up'); card.style.transitionDuration = `var(--t-fast), ${ms}ms, ${ms}ms`;
  card.style.transform = `translate3d(0,${target}px,0)`; card.style.boxShadow = 'none';
  setTimeout(finish, ms);
}

/* ---------- outline: starting points on arrival (§3), points checked against the outline rules, Checks and Discuss in the rail ---------- */
const oOf = id => { let o = O.find(o => o.id === id); if (!o && PARTS.some(p => p.id === id)){ o = {id, st:'open', pts:[], notes:[]}; O.push(o); } return o; };
const ptsOf = o => (o.pts || []).filter(t => (t || '').trim());
let oTab = 'checks', FRESH_PTS = new Set();
const oJudgeT = {};
const chainStep = (key, pid) => { const ch = CHAINS[key]; if (!ch) return ''; const s = ch.phases.flat().find(x => x.pid === pid); return s ? s.st : ''; };
function oStatus(p){
  const o = oOf(p.id), cs = chainStep('outl', p.id);
  if (working('o' + p.id) || cs === 'work') return {t:'Writing points…', w:1};
  if (working('oj' + p.id)) return {t:'Checking…', w:1};
  if (cs === 'wait') return {t:'Waiting'};
  const open = (o.chk || []).filter(c => c.st === 'open').length;
  return o.st === 'agreed' ? {c:'ok', t:'Agreed'} : o.st === 'skip' ? {t:'Skipped'} : {c:'open', t: open ? `Open · ${open} to look at` : 'Open'};
}
function drawOutline(){
  const L = live();
  if (oSel !== -1 && !L.some(p => p.id === oSel)) oSel = -1;
  if (!L.length){ $('#oParts').innerHTML = ''; $('#oSel').innerHTML = ''; $('#oAgreed').textContent = '0 of 0'; $('#oLeft').textContent = ''; $('#toWrite').disabled = true;
    $('#oList').innerHTML = '<div class="empty">No parts yet. Suggest or add them in Structure.</div>'; $('#oFoot').hidden = true; drawORail(); return; }
  $('#oFoot').hidden = false;
  $('#oParts').innerHTML = '<div class="label">Parts</div>' + L.map(p => { const s = oStatus(p);   // C11
    return `<button class="prow ${p.id === oSel ? 'on' : ''}" data-op="${p.id}"><span class="pn">${numOf(p) || ''}</span><span class="pm"><span class="pnm">${esc(p.sp ? 'Sponsor' : p.name)}</span><span class="pst ${s.c || ''}">${s.w ? spin() : ''}${esc(s.t)}</span></span></button>`; }).join('');
  $('#oSel').innerHTML = (oSel === -1 ? '<option value="-1" selected>Choose a part</option>' : '') + L.map(p => `<option value="${p.id}" ${p.id === oSel ? 'selected' : ''}>${esc(partLabel(p))}</option>`).join('');
  const dn = L.filter(p => oOf(p.id).st !== 'open').length;
  $('#oAgreed').textContent = dn + ' of ' + L.length;
  $('#oLeft').textContent = dn < L.length ? (L.length - dn) + ' to go' : '';
  $('#toWrite').disabled = dn < L.length;
  $('#toWrite').dataset.tip = dn < L.length ? 'Agree or skip every part first' : '';
  $('#oList').innerHTML = progressHTML('outl') + L.map(p => {
    const o = oOf(p.id), s = p.id === oSel, cs = chainStep('outl', p.id), key = 'o' + p.id, has = ptsOf(o).length || o.pts.length;
    const fresh = FRESH_PTS.has(p.id);
    const body = (working(key) || cs === 'work' || cs === 'wait') && !has ? skeleton('points', 0, working(key) ? key : null)
      : (JOBS[key] && JOBS[key].err ? errHTML(key) : '') + (o.pts.length ? `<ul class="points">${o.pts.map((t, i) => {
          const sg = o.sugg && o.sugg.at === i ? o.sugg : null, empty = !(t || '').trim(), sk = `sp${p.id}_${i}`;
          if (!s && empty) return '';
          return `<li class="pt" data-k="${i}" ${fresh ? landStyle(i) : ''}><span class="ptx" ${s ? `contenteditable="true" role="textbox" aria-label="Point ${i + 1}"` : ''} data-pt="${i}" data-ph="New point">${esc(t)}</span>${s ? `<span class="pta">${empty || working(sk) ? btnWork(sk, `<button class="btn sm" data-sugpt="${i}" data-tip="Claude writes a point for this place">${ico('spark')}Suggest</button>`, 'btn sm', false) : ''}${xbtn(`data-rmpt="${i}"`, 'Remove this point')}</span>` : ''}</li>
            ${s && sg && sg.options.length ? `<li class="psugg"><div class="oplist">${sg.options.map((x, k) => `<div class="oprow" ${k >= (sg.seen || 0) ? landStyle(k - (sg.seen || 0), 'land6') : ''}><span>${esc(x)}</span><button class="btn primary sm" data-suguse="${i}:${k}">Use</button>${sg.options.length > 1 ? xbtn(`data-sugx="${i}:${k}"`, 'Remove this suggestion') : ''}</div>`).join('')}</div></li>` : ''}`; }).join('')}</ul>`
        : `<div class="empty">No points yet.</div>`);
    if (o.sugg) o.sugg.seen = o.sugg.options.length;
    const busy = working(key);
    return `<div class="sec osec ${s ? 'sel' : ''}" data-os="${p.id}" id="osec${p.id}" data-sel-owner>
      <div class="sh"><b>${numOf(p) ? numOf(p) + '. ' : ''}${esc(p.sp ? 'Sponsor' : p.name)}</b><span>${esc(p.sp ? (S.spMode === 'segue' ? 'Segue into the sponsor' : 'Hard cut') : p.sum)}</span></div>
      ${body}
      ${s ? `<div class="tools">
        ${busy ? btnWork(key, '', 'btn primary sm', false) : has ? `<button class="btn ${o.st === 'agreed' ? '' : 'primary'} sm" data-oact="agree">${ico('check')}${o.st === 'agreed' ? 'Agreed' : 'Agree'}</button><button class="btn sm" data-oact="addpt">${ico('plus')}Point</button><button class="btn sm" data-oact="rewrite">${ico('refresh')}Rewrite</button>`
          : `<button class="btn primary sm" data-oact="suggest">${ico('spark')}Suggest points</button><button class="btn sm" data-oact="addpt">${ico('plus')}Write my own</button>`}
        ${busy ? '' : `<button class="btn sm" data-oact="skip">${o.st === 'skip' ? 'Unskip' : 'Skip'}</button>`}
        <div class="note-in" id="oNote" hidden><input placeholder="What should change? (optional)"><button class="btn primary sm" data-oact="rewritego">Rewrite</button></div>
      </div>` : ''}
    </div>`;
  }).join('');
  FRESH_PTS.clear();
  drawORail(); drawStages();
}
// the rail: C2 tabs Checks and Discuss
function drawORail(){
  const p = PARTS.find(x => x.id === oSel), o = p ? oOf(p.id) : null, open = o ? (o.chk || []).filter(c => c.st === 'open').length : 0;
  setTabs($('#oRailSeg'), [['checks', 'Checks', '', open || ''], ['discuss', 'Discuss', '', '']], oTab, 'data-otab', 'Checks or Discuss');
  $('#oChecks').hidden = oTab !== 'checks'; $('#oDiscWrap').hidden = oTab !== 'discuss';
  if (oTab === 'checks'){
    if (!p){ $('#oChecks').innerHTML = '<div class="rs"><p class="muted" style="font-size:13px">Select a part to see its checks.</p></div>'; }
    else {
      const C = o.chk || [], openC = C.filter(c => c.st === 'open'), doneC = C.filter(c => c.st !== 'open'), jk = 'oj' + p.id;
      $('#oChecks').innerHTML = `<div class="rs"><div class="label"><span>${esc(partLabel(p))}</span>${ptsOf(o).length && !working(jk) ? `<button class="btn sm" data-ojudge>${ico('check')}Check again</button>` : ''}</div>
        ${working(jk) ? workHTML(jk) : JOBS[jk] && JOBS[jk].err ? errHTML(jk) : ''}
        ${!working(jk) && o.chkAt && !C.length ? '<p class="muted" style="font-size:13px">No problems found in these points.</p>' : ''}
        ${!working(jk) && !o.chkAt && !C.length ? `<p class="muted" style="font-size:13px">${ptsOf(o).length ? 'The points are checked against the outline rules after each suggestion, and a moment after you edit them.' : 'Points are checked against the outline rules once there are some.'}</p>` : ''}
        ${openC.concat(doneC).map((c, n) => checkCard(c, {n: C.indexOf(c) + 1})).join('')}</div>
        <div class="rs"><div class="label">Why these points</div>${(o.notes || []).length ? o.notes.map(n => `<div class="cnote">${esc(n)}</div>`).join('') : '<p class="muted" style="font-size:13px">Claude\'s notes on the points show here.</p>'}</div>`;
    }
  }
  const d = $('#oDiscWrap'); if (!d.querySelector('[data-dscope="od"]')) d.innerHTML = discussShell('od', false);
  discussFill('od');
}
// Outline: one card per rule problem; Accept puts the suggested point in its place
function checkCard(c, ctx){
  const r = ruleById(c.rule) || {title:c.title, label:c.label}, isDone = c.st !== 'open', lab = r.label === 'Not supported' ? 'Craft note' : r.label;
  return checkCardHTML({attrs:`data-ock="${c.k}"`, cls:`ock ${isDone ? 'res' : ''}`, num:ctx.n, title:esc(r.title || c.rule), pill:lab ? `<span class="tag ${r.label === 'Tested' ? 'tested' : ''}">${esc(lab)}</span>` : '',
    why:c.why ? `<div class="cwhy">${esc(c.why)}</div>` : '',
    body:isDone ? `<div class="cdone"><span>${c.st === 'acc' ? 'Accepted' : 'Rejected'} · ${agoShort(c.at)}</span><button class="btn sm" data-ocrev="${c.k}">${ico('undo')}${c.st === 'acc' ? 'Revert' : 'Reopen'}</button></div>`
      : c.now ? `<div class="sugg"><div class="was">Point ${c.pt + 1}: ${esc(c.point)}</div><div class="now">${esc(c.now)}</div>${c.how ? `<div class="how">How: ${esc(c.how)}</div>` : ''}<div class="acts cacts"><button class="btn primary sm" data-ocacc="${c.k}">${ico('check')}Accept</button><button class="btn sm" data-ocrej="${c.k}">${ico('x')}Reject</button></div></div>`
      : `<div class="cnote2">Point ${c.pt + 1}. No fix found that passes; edit the point by hand.</div><div class="acts cacts"><button class="btn sm" data-ocrej="${c.k}">Dismiss</button></div>`});
}
function judgeOutlineCall(id){
  const L = live(), idx = L.findIndex(p => p.id === id), o = oOf(id), pts = ptsOf(o); if (!pts.length || idx < 0) return;
  clearTimeout(oJudgeT[id]); if (working('oj' + id)){ judgeSoon(id); return; }
  run('oj' + id, 'Checking the points…', async o2 => LONG().judgeOutline({brief:briefFor(), parts:partsFor(), partIndex:idx, pts, rules:await rulesFor('outline'), channel:chan(), ...o2}), drawOutline, r => {
    const P = ptsOf(o); o.chk = (r || []).map((c, n) => ({...c, pt: o.pts.indexOf(P[c.pt]) >= 0 ? o.pts.indexOf(P[c.pt]) : c.pt, k:'oc' + Date.now().toString(36) + n, st:'open', title:(ruleById(c.rule) || {}).title || '', label:(ruleById(c.rule) || {}).label || ''})); o.chkAt = Date.now();
  });
}
function outlineCall(id, note, viaChat){
  const L = live(), idx = L.findIndex(p => p.id === id), o = oOf(id), key = (viaChat ? 'od' : 'o') + id;
  run(key, viaChat ? 'Thinking…' : note === null ? 'Suggesting points…' : 'Rewriting the points…', async o2 => {
    const args = {brief:briefFor(), parts:partsFor(), partIndex:idx, channel:chan(), rules:await rulesFor('outline'), ...o2};
    return note === null ? LONG().outline(args) : LONG().rewriteOutline({...args, pts:ptsOf(o), note});
  }, drawOutline, r => {
    const pts = (r.pts || []).filter(Boolean), before = snapAll(), nm = p => p ? p.name : '';
    if (viaChat){ o.msgs = o.msgs || []; o.msgs.push({who:'claude', text:(r.notes || []).join(' ') || 'Here are the points with that change.', chg:[`Points rewritten: ${pts.length} points`], was:[...o.pts]}); }
    o.pts = pts; o.notes = r.notes || []; o.st = 'open'; o.sugg = null; FRESH_PTS.add(id);
    pushUndo(viaChat ? 'Discuss: points changed in ' + nm(PARTS.find(p => p.id === id)) : (note === null ? 'Points suggested in ' : 'Points rewritten in ') + nm(PARTS.find(p => p.id === id)), before);
    judgeOutlineCall(id);
  });
}
function suggestPointCall(id, i){
  const L = live(), idx = L.findIndex(p => p.id === id), o = oOf(id), at = o.pts.slice(0, i).filter(t => (t || '').trim()).length - 1;
  run(`sp${id}_${i}`, 'Suggesting…', async o2 => LONG().suggestPoint({brief:briefFor(), parts:partsFor(), partIndex:idx, pts:ptsOf(o), at, channel:chan(), ...o2}), drawOutline, r => {
    const opts = (r.options || []).filter(Boolean); if (!opts.length) throw Object.assign(new Error('No point came back this time. Try again.'), {code:'bad_json'});
    const keep = o.sugg && o.sugg.at === i ? o.sugg : {at:i, options:[], seen:0}; keep.options.push(...opts); o.sugg = keep;   // added after the earlier ones (note 30)
  });
}
function autoOutline(){   // §3: starting points for every part without any, two at a time, one Stop
  BRIEF.auto = BRIEF.auto || {};
  if (BRIEF.auto.o || CHAINS.outl) return;
  const todo = live().filter(p => !p.sp && !ptsOf(oOf(p.id)).length && !working('o' + p.id));
  if (!todo.length) return;
  BRIEF.auto.o = 1;
  chainRun('outl', 'Writing the starting points', [todo.map(p => ({name:partLabel(p), pid:p.id,
    call: async o2 => LONG().outline({brief:briefFor(), parts:partsFor(), partIndex:live().findIndex(x => x.id === p.id), channel:chan(), rules:await rulesFor('outline'), ...o2}),
    apply: r => { const o = oOf(p.id); if (ptsOf(o).length) return; const before = snapAll(); o.pts = (r.pts || []).filter(Boolean); o.notes = r.notes || []; o.st = 'open'; FRESH_PTS.add(p.id);
      pushUndo('Starting points in ' + p.name, before); judgeOutlineCall(p.id); }}))],
    {par:2, redraw: () => { if (cur === 'outline') drawOutline(); else drawStages(); }});
}
const selPart = id => { oSel = id; drawOutline(); const s = $('#osec' + oSel); if (s) s.scrollIntoView({block:'nearest', behavior:smooth()}); };
DESELECT.outline = () => { if (oSel === -1) return false; oSel = -1; drawOutline(); return true; };
$('#oParts').addEventListener('click', e => { const b = e.target.closest('[data-op]'); if (b) selPart(+b.dataset.op); });
$('#oSel').onchange = e => selPart(+e.target.value);
$('#oList').addEventListener('click', e => {
  const a = e.target.closest('[data-oact]');
  if (a){
    const o = oOf(oSel), act = a.dataset.oact;
    if (act === 'agree'){ o.st = o.st === 'agreed' ? 'open' : 'agreed'; const nx = live().find(p => oOf(p.id).st === 'open'); if (o.st === 'agreed' && nx) oSel = nx.id; drawOutline(); }
    else if (act === 'skip'){ o.st = o.st === 'skip' ? 'open' : 'skip'; drawOutline(); }
    else if (act === 'suggest') outlineCall(oSel, null);
    else if (act === 'rewrite'){ $('#oNote').hidden = false; $('#oNote input').focus(); }
    else if (act === 'rewritego') outlineCall(oSel, $('#oNote input').value.trim());
    else if (act === 'addpt'){ o.pts.push(''); drawOutline(); const sp = $$(`#osec${oSel} [data-pt]`).pop(); if (sp) sp.focus(); }   // note 15: a placeholder, not text
    return;
  }
  const sg = e.target.closest('[data-sugpt]'); if (sg){ suggestPointCall(oSel, +sg.dataset.sugpt); return; }
  const su = e.target.closest('[data-suguse]'); if (su){ const [i, k] = su.dataset.suguse.split(':').map(Number), o = oOf(oSel), before = snapAll(); o.pts[i] = o.sugg.options[k]; o.sugg = null; FRESH_PTS.add(oSel);
    pushUndo('Point added in ' + (PARTS.find(p => p.id === oSel) || {}).name, before); drawOutline(); judgeSoon(oSel); return; }
  const sx = e.target.closest('[data-sugx]'); if (sx){ const [, k] = sx.dataset.sugx.split(':').map(Number), o = oOf(oSel), before = snapAll(); flip($('#oList'), '.oprow', () => { o.sugg.options.splice(k, 1); o.sugg.seen = o.sugg.options.length; drawOutline(); }, sx.closest('.oprow')); pushUndo('Suggestion removed', before); return; }
  const rm = e.target.closest('[data-rmpt]'); if (rm){ const o = oOf(oSel), i = +rm.dataset.rmpt, before = snapAll(); flip($('#oList'), 'li.pt', () => { o.pts.splice(i, 1); if (o.sugg && o.sugg.at === i) o.sugg = null; else if (o.sugg && o.sugg.at > i) o.sugg.at--; drawOutline(); }, rm.closest('li.pt')); pushUndo('Point removed', before); judgeSoon(oSel); return; }
  const s = e.target.closest('[data-os]'); if (s && +s.dataset.os !== oSel){ oSel = +s.dataset.os; drawOutline(); }
});
$('#oList').addEventListener('keydown', e => {
  if (e.target.closest('#oNote input') && e.key === 'Enter') $('#oNote [data-oact="rewritego"]').click();
  if (e.key === 'Enter' && e.target.closest('[data-pt]')){ e.preventDefault(); e.target.blur(); }
});
function judgeSoon(id){ clearTimeout(oJudgeT[id]); oJudgeT[id] = setTimeout(() => { if (DOC) judgeOutlineCall(id); }, 2000); }   // 2 s after the last edit
$('#oList').addEventListener('input', e => { const sp = e.target.closest('[data-pt]'); if (!sp) return; const o = oOf(oSel); o.pts[+sp.dataset.pt] = sp.textContent; if (!sp.textContent) sp.innerHTML = '';
  const a = sp.parentNode.querySelector('.pta'); if (a){ const sg = a.querySelector('[data-sugpt]'); if (sg && sp.textContent.trim()) sg.remove(); } judgeSoon(oSel); });
document.addEventListener('click', e => {
  const t = e.target.closest('[data-otab]'); if (t){ if (t.dataset.otab === oTab) return; xswap(oTab === 'checks' ? $('#oChecks') : $('#oDiscWrap'), () => { oTab = t.dataset.otab; drawORail(); }, () => oTab === 'checks' ? $('#oChecks') : $('#oDiscWrap')); return; }
  if (e.target.closest('[data-ojudge]')){ judgeOutlineCall(oSel); return; }
  const fc = c => { const o = oOf(oSel); return o && (o.chk || []).find(x => x.k === c); };
  const ac = e.target.closest('[data-ocacc]'); if (ac){ const c = fc(ac.dataset.ocacc), o = oOf(oSel); if (!c) return; const i = o.pts[c.pt] === c.point ? c.pt : o.pts.indexOf(c.point);
    if (i < 0){ notice('That point has changed since. Edit it by hand.'); return; } const before = snapAll(); o.pts[i] = c.now; c.st = 'acc'; c.at = Date.now(); c.pt = i;
    pushUndo('Change accepted in ' + PARTS.find(p => p.id === oSel).name, before); drawOutline(); return; }
  const rj = e.target.closest('[data-ocrej]'); if (rj){ const c = fc(rj.dataset.ocrej); if (!c) return; const before = snapAll(); c.st = 'rej'; c.at = Date.now(); pushUndo('Check rejected in ' + PARTS.find(p => p.id === oSel).name, before); drawOutline(); return; }
  const rv = e.target.closest('[data-ocrev]'); if (rv){ const c = fc(rv.dataset.ocrev), o = oOf(oSel); if (!c) return; const before = snapAll();
    if (c.st === 'acc'){ const i = o.pts[c.pt] === c.now ? c.pt : o.pts.indexOf(c.now); if (i < 0){ notice('That point has changed since. Use Undo in the top bar to go further back.'); return; } o.pts[i] = c.point; }
    const lab = c.st === 'acc' ? 'Change reverted in ' : 'Check reopened in '; c.st = 'open'; pushUndo(lab + PARTS.find(p => p.id === oSel).name, before); drawOutline(); }
});
DISC.od = {ph:'Ask, push back, add a point', empty:'Talk this part\'s points through. Changes happen straight away; each one can be reverted.',
  job: () => 'od' + oSel,
  off: () => oSel === -1 ? 'Select a part to talk it through.' : '',
  scope: () => { const p = PARTS.find(x => x.id === oSel); return p ? [{id:p.id, label:partLabel(p)}] : [{id:'all', label:'The whole outline'}]; },
  msgs: () => oSel === -1 ? [] : (oOf(oSel).msgs || []).map(m => m.who ? m : {who: m.me ? 'you' : 'claude', text: m.t || ''}),
  send(v){ const o = oOf(oSel); o.msgs = o.msgs || []; o.msgs.push({who:'you', text:v}); outlineCall(oSel, v, true); },
  revert(n){ const o = oOf(oSel), m = o && (o.msgs || [])[n]; if (!m || !m.was || m.reverted) return; const before = snapAll(); o.pts = [...m.was]; m.reverted = true; FRESH_PTS.add(oSel);
    pushUndo('Discuss: points reverted in ' + PARTS.find(p => p.id === oSel).name, before); drawOutline(); judgeSoon(oSel); }
};
$('#toWrite').onclick = () => go('write');

