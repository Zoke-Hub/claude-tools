/* Spine page, Start and Brief: the input, angles and their Discuss, the job tabs (ASETS), the brief fields and research items. */
/* ---------- start ---------- */
const KIND = {'a topic':'topic', 'a brief':'brief', 'a full draft':'draft', 'a title':'topic'};   // older scripts saved "a title"; a title and a topic are read the same now
function guessKind(t){ const w = t.trim().split(/\s+/).filter(Boolean).length; return w > 350 ? 'a full draft' : w > 45 || /\n\s*\n/.test(t.trim()) ? 'a brief' : 'a topic'; }
function drawKind(){ if (START.kind === 'a title') START.kind = 'a topic'; $('#kindName').textContent = START.kind; $$('#kindPick button').forEach(x => x.classList.toggle('on', x.dataset.kind === START.kind)); }
function drawStart(){
  const lc = isLearnedCh(S.channel) ? NEWCH[S.channel].learn || {} : null;
  $('#startFor').textContent = isOwn(S.channel) ? 'For ' + OWN.name : S.channel === 'standalone' ? 'Standalone: ground rules only'
    : lc ? 'For ' + CHANNELS[S.channel] + ((lc.rules || []).length || lc.voice ? ': in its learned style' : ': ground rules until its style is learned') : 'For ' + CHANNELS[S.channel] + ': ground rules until its data is in';
  const ta = $('#startIn'); if (document.activeElement !== ta) ta.value = START.input || '';
  drawKind(); drawAngles(); drawLang();
}
$('#startIn').addEventListener('input', e => { START.input = e.target.value; if (!START.kindSet){ const k = guessKind(START.input); if (k !== START.kind){ START.kind = k; drawKind(); } } });
$('#kindChange').onclick = () => $('#kindPick').hidden = !$('#kindPick').hidden;
$$('#kindPick button').forEach(b => b.onclick = () => { START.kind = b.dataset.kind; START.kindSet = true; drawKind(); $('#kindPick').hidden = true; });

/* C2 on Start: the form tabs and a Short's job tabs keep their own angles (ASETS); a Short's job keeps its own brief and script (JOBST) */
const view = () => START.view === 'short' || START.view === 'long' ? START.view : S.form;
const akey = () => view() === 'long' ? 'long' : 'short:' + (START.job || '');
const JOB_TIP = {growth:'Something useful the viewer keeps. Judged by subscribers (followers on Instagram).', reach:'A trick, a clash or a curiosity. Judged by views.'};
const JOB_NAME = {growth:'Growth', reach:'Reach'};
function stashAngles(k = akey()){ if (k) ASETS[k] = JSON.parse(JSON.stringify({angles:ANGLES, pick, adis:[...adis], tdel:[...tdel], sel})); }
function loadAngles(k = akey()){ const x = (k && ASETS[k]) || {angles:[], pick:[], adis:[], tdel:[], sel:0};
  refill(ANGLES, JSON.parse(JSON.stringify(x.angles))); refill(pick, x.pick); refillSet(adis, x.adis); refillSet(tdel, x.tdel); sel = x.sel || 0; discOn = false; START.conf = -1; }
const seen = k => { if (k === akey()) return ANGLES.length - adis.size; const x = ASETS[k]; return x ? x.angles.length - (x.adis || []).length : 0; };
function withList(k, fn){ if (k === akey()) return fn(); const cur0 = akey(); stashAngles(cur0); loadAngles(k); fn(); stashAngles(k); loadAngles(cur0); }
function formTabs(){ setTabs($('#formSeg'), [['long', 'Long-form', '', seen('long')], ['short', 'Short', '', seen('short:growth') + seen('short:reach') + seen('short:')]], view(), 'data-form', 'Long-form or Short'); }
const jobTabs = el => setTabs(el, [['growth', 'Growth', JOB_TIP.growth, ''], ['reach', 'Reach', JOB_TIP.reach, '']], START.job, 'data-jobtab', 'What this Short is for');
function switchForm(f){
  if (f === view()) return;
  stashAngles(); START.view = f;
  if (!hasAngle()){ S.form = f; if (DOC) DOC.form = f; }   // before a brief, the tab is the script's form; after it, the other tab only shows its own angles
  xswap($('#anglesWrap'), () => { loadAngles(); closeThread(true); drawStart(); drawStages(); drawDocBar(); });
}
function switchJob(k){
  const old = START.job; if (!k || k === old) return;
  stashAngles();
  if (S.form === 'short' && old && (hasAngle() || JOBST[k])){   // everything from the brief on is kept per job
    const keepS = JSON.parse(JSON.stringify(START)), keepA = JSON.parse(JSON.stringify(ASETS)), keepJ = {...JOBST}, keepSS = captureState().S;
    if (hasAngle()){ const snap = captureState(); delete snap.jobs; keepJ[old] = snap; }
    const t = keepJ[k]; keepJ[k] = null;
    applyState(t || {...blankState(), S:keepSS});
    reset(START, keepS); reset(ASETS, keepA); Object.assign(JOBST, keepJ);
    START.used = !!(t && t.start && t.start.used);
  }
  START.job = k; BRIEF.job = k;
  xswap(cur === 'start' ? $('#anglesWrap') : cur === 'brief' ? $('#briefFields') : null, () => { loadAngles(); closeThread(true); redrawAll(); drawBrief(); });
  drawStages(); drawDocBar(); placeThumbs();
}
document.addEventListener('click', e => {
  const f = e.target.closest('#formSeg [data-form]'); if (f){ switchForm(f.dataset.form); return; }
  const j = e.target.closest('[data-jobtab]'); if (j){ switchJob(j.dataset.jobtab); return; }
  const p = e.target.closest('[data-pickjob]'); if (p){ const carry = ANGLES.length > 0; START.job = BRIEF.job = p.dataset.pickjob; START.ask = false; delete ASETS['short:']; if (carry){ drawStart(); return; } loadAngles(); findAngles(false); return; }
  const fj = e.target.closest('[data-findjob]'); if (fj){ findAngles(false); return; }
});
$('#goAngles').onclick = () => {
  if (!(START.input || '').trim()){ $('#startIn').focus(); notice('Write a topic, a brief or a draft first.'); return; }
  if (view() === 'short' && !START.job){   // a Short's job comes first: nothing is suggested until it's chosen
    START.ask = true; if (!START.rec || START.rec.input !== START.input) recommendJob(); drawAngles(); return; }
  findAngles(false);
};
function recommendJob(){
  START.rec = null; delete JOBS.rec;
  run('rec', 'Reading the topic…', async o => LONG().recommendJob({input:START.input, form:'short', channel:chan(), rules:await rulesFor('start'), ...o}), drawAngles, r => { START.rec = {input:START.input, job:r.job, why:r.why || ''}; });
}
let ANG_K = '', NEWB = 0, useI = -1, discOn = false;
function findAngles(more){
  const k0 = akey(); ANG_K = k0;
  run('angles', more ? 'Finding more angles…' : 'Finding angles…', async o => LONG().angles({input:START.input, kind:KIND[START.kind] || 'topic', form:view(), channel:chan(), rules:await rulesFor('start'), avoid: more ? ANGLES.map(a => a.q) : [], ...o}), drawAngles, r => {
    const before = snapAll(), b = Date.now();
    const list = (r || []).map(a => ({q:a.q || '', qq:a.qq || '', stake:a.stake || '', now:a.now || '', t:(a.t || []).filter(Boolean).slice(0, 3), thread:[], b})).filter(a => a.q);
    withList(k0, () => {
      if (!more){ refill(ANGLES, []); refill(pick, []); adis.clear(); tdel.clear(); sel = 0; }
      list.forEach(a => { ANGLES.push(a); pick.push(0); });
    });
    if (!more) closeThread(true);
    NEWB = more ? b : 0; FRESH_ANG = b;
    pushUndo(more ? 'More angles' : 'Angles found', before);
    if (!more) requestAnimationFrame(() => $('#anglesWrap').scrollIntoView({block:'start', behavior:smooth()}));
    else requestAnimationFrame(() => { const n = $(`#angles [data-b="${b}"]`); if (n) n.scrollIntoView({block:'nearest', behavior:smooth()}); });
  });
}
let FRESH_ANG = 0;
const xbtn = (attr, label) => `<button class="xb" ${attr} aria-label="${label}" data-tip="${label}"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>`;
function jobAskHTML(){
  const rec = START.rec && START.rec.input === START.input ? START.rec : null, recW = working('rec');
  return `<div class="jobask land"><div class="label">What is this Short for?</div>
    <div class="jobopts">${['growth', 'reach'].map(k => `<button class="card jobopt" data-pickjob="${k}" data-tip="${JOB_TIP[k]}"><span class="jt"><b>${JOB_NAME[k]}</b>${rec && rec.job === k ? '<span class="tag acc">Recommended</span>' : ''}</span><span class="jd">${k === 'growth' ? 'Something useful the viewer keeps' : 'A trick, a clash or a curiosity'}</span></button>`).join('')}</div>
    <div class="jobwhy">${recW ? `${spin()}<span>Reading the topic…</span>` : rec ? `Spine suggests ${JOB_NAME[rec.job]} for this topic${rec.why ? ': ' + esc(rec.why.replace(/\.$/, '')) : ''}.` : JOBS.rec && JOBS.rec.err ? 'No suggestion this time.' : ''}</div></div>`;
}
function angleCard(a, i, aLeft){
  const disc = discOn && i === thr, other = JOBS.use && JOBS.use.ctl && useI !== i, isNew = NEWB && a.b === NEWB;
  const titles = a.t.map((t, j) => tdel.has(i + ':' + j) ? '' : `<div class="trow"><button class="topt ${pick[i] === j ? 'on' : ''}" data-a="${i}" data-t="${j}" role="radio" aria-checked="${pick[i] === j}"><span class="rad"></span><span>${esc(t)}</span></button>${a.t.filter((_, k) => !tdel.has(i + ':' + k)).length > 1 ? xbtn(`data-tdel="${i}:${j}"`, 'Remove this title') : ''}</div>`).join('');
  const acts = useI === i && JOBS.use ? btnWork('use', '', 'btn primary sm')
    : START.conf === i ? `<div class="confirm"><span>This starts the script again as a ${view() === 'short' ? 'Short' : 'long-form video'}. The ${S.form === 'short' ? 'Short' : 'long-form'} work stays in Undo.</span><div class="acts"><button class="btn primary sm" data-useconf="${i}">Start again as a ${view() === 'short' ? 'Short' : 'long-form video'}</button><button class="btn sm" data-usecancel>Cancel</button></div></div>`
    : `<div class="acts"><button class="btn ${i === sel ? 'primary' : ''} sm" data-use="${i}" ${other ? 'disabled data-tip="Writing the brief for another angle"' : ''}>Use this angle</button>${disc ? '' : `<button class="btn sm" data-disc="${i}">${ico('msg')}Discuss</button>`}</div>`;
  return `<div class="card angle ${i === sel ? 'sel' : ''} ${disc ? 'discussing' : ''}" data-k="${i}" data-b="${a.b || ''}" ${FRESH_ANG && a.b === FRESH_ANG ? landStyle(i % 3 === 0 ? 0 : i % 3, 'land') : ''}>${aLeft > 1 && !disc ? `<button class="xb cx" data-adis="${i}" aria-label="Remove this angle" data-tip="Remove this angle"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>` : ''}
      ${disc ? '<span class="tag acc dtag">Discussing</span>' : ''}
      <div><div class="q">${esc(a.q)}${isNew ? '<span class="tag new">New</span>' : ''}</div>${a.upd ? '<div class="upd">Updated in discussion</div>' : ''}</div>
      <div class="qq">${esc(a.qq)}</div>
      <div class="opts" role="radiogroup" aria-label="Title options">${titles}${pick[i] < 0 || tdel.has(i + ':' + pick[i]) ? '<div class="quiet" style="margin:2px 8px 0">No title picked: the first one is used.</div>' : ''}</div>
      ${disclHTML('ad' + i + ':' + (a.b || 0), 'Details', `<dl><dt>Stake</dt><dd>${esc(a.stake)}</dd><dt>Why now</dt><dd>${esc(a.now)}</dd>${isOwn(S.channel) && a.own ? `<dt>Your videos</dt><dd>${esc(a.own)}</dd>` : ''}</dl>`)}
      ${acts}
    </div>`;
}
function drawAngles(){
  const k = akey(), short = view() === 'short', shown = ANGLES.map((_, i) => i).filter(i => !adis.has(i)), aLeft = shown.length;
  const mine = JOBS.angles && ANG_K === k, finding = mine && JOBS.angles.ctl && !ANGLES.length;
  formTabs();
  $('#startJob').innerHTML = short && !START.job ? (START.ask ? jobAskHTML() : '') : (mine && (finding || JOBS.angles.err) ? workHTML('angles') : '');
  $('#anglesWrap').hidden = !(aLeft || finding || (short && START.job));
  $('#jobRow').hidden = !(short && START.job); if (short && START.job) jobTabs($('#jobTabs'));
  $('#anglesH').textContent = finding ? 'Finding angles' : !aLeft ? '' : aLeft === 3 ? 'Three angles' : aLeft + (aLeft === 1 ? ' angle' : ' angles');
  $('#anglesWrap').classList.toggle('discuss', discOn && !!ANGLES[thr]);
  if (finding) $('#angles').innerHTML = skeleton('angle', 3, 'angles');
  else if (!aLeft && short && START.job) $('#angles').innerHTML = `<div class="card hempty aempty"><b>No ${JOB_NAME[START.job]} angles yet.</b><span class="muted">${JOB_TIP[START.job]}</span><div class="acts"><button class="btn primary" data-findjob>${ico('spark', 'i')}Find ${JOB_NAME[START.job]} angles</button></div></div>`;
  else if (discOn && ANGLES[thr]){
    const others = shown.filter(i => i !== thr);
    $('#angles').innerHTML = angleCard(ANGLES[thr], thr, aLeft) + (others.length ? `<div class="aothers">${disclHTML('aothers', others.length + (others.length === 1 ? ' other angle' : ' other angles'), others.map(i => `<div class="arow"><div><b>${esc(ANGLES[i].q)}</b><span>${esc(ANGLES[i].qq)}</span></div><button class="btn sm" data-disc="${i}">${ico('msg')}Discuss</button></div>`).join(''))}</div>` : '');
  }
  else $('#angles').innerHTML = shown.map(i => angleCard(ANGLES[i], i, aLeft)).join('');
  FRESH_ANG = 0;
  $('#moreAngles').innerHTML = !aLeft || discOn ? '' : mine && JOBS.angles.ctl ? btnWork('angles', '') : mine && JOBS.angles.err ? '' : `<button class="btn sm" data-moreang>${ico('spark')}More angles</button>`;
  if (discOn && ANGLES[thr]) discussFill('disc');
}
$('#startWrap').addEventListener('click', e => {
  if (NEWB && e.target.closest('#angles')){ NEWB = 0; $$('#angles .tag.new').forEach(t => t.remove()); }
  if (e.target.closest('[data-moreang]')){ findAngles(true); return; }
  const ad = e.target.closest('[data-adis]'); if (ad){ const i = +ad.dataset.adis; flip($('#angles'), '.angle', () => { adis.add(i); if (adis.has(sel)) sel = ANGLES.findIndex((_, k) => !adis.has(k)); if (thr === i) closeThread(true); drawAngles(); }); return; }
  const td = e.target.closest('[data-tdel]'); if (td){ const [a, j] = td.dataset.tdel.split(':').map(Number); flip($('#angles'), '.trow', () => { tdel.add(a + ':' + j); if (pick[a] === j) pick[a] = -1; drawAngles(); }, td.closest('.trow')); return; }
  const t = e.target.closest('[data-t]'); if (t){ const a = +t.dataset.a, j = +t.dataset.t; pick[a] = pick[a] === j ? -1 : j; sel = a; drawAngles(); drawDocBar(); return; }   // note 44: click the picked title to unpick it
  const u = e.target.closest('[data-use]'); if (u){ useAngle(+u.dataset.use); return; }
  const uc = e.target.closest('[data-useconf]'); if (uc){ useAngle(+uc.dataset.useconf, true); return; }
  if (e.target.closest('[data-usecancel]')){ START.conf = -1; drawAngles(); return; }
  const d = e.target.closest('[data-disc]'); if (d){ sel = +d.dataset.disc; openThread(sel); }
});
const angleOf = a => ({q:a.q, qq:a.qq, stake:a.stake, now:a.now, t:a.t});
function useAngle(i, confirmed){
  const restart = hasAngle() && view() !== S.form;
  if (restart && !confirmed){ START.conf = i; drawAngles(); return; }
  sel = i; START.conf = -1; useI = i;
  const a = ANGLES[i], title = (pick[i] >= 0 && !tdel.has(i + ':' + pick[i]) ? a.t[pick[i]] : '') || a.t.find((_, k) => !tdel.has(i + ':' + k)) || a.q;
  if (DEMO && BRIEF.title){ START.used = true; go('brief'); return; }
  const f = view();
  run('use', 'Writing the brief…', async o => LONG().brief({angle:angleOf(a), title, input:START.input, form:f, job:f === 'short' ? START.job : '', channel:chan(), rules:await rulesFor('brief'), ...o}), drawAngles, r => {
    const before = snapAll();
    if (restart){   // start again in the other form: the later work goes, and stays in Undo
      stashAngles(); const keepS = JSON.parse(JSON.stringify(START)), keepA = JSON.parse(JSON.stringify(ASETS)), keepSS = captureState().S;
      applyState({...blankState(), S:keepSS}); reset(START, keepS); reset(ASETS, keepA); S.form = f; if (DOC) DOC.form = f; loadAngles(); sel = i;
    }
    Object.assign(BRIEF, {title:r.title || title, question:a.qq, oneThing:r.oneThing || '', stake:r.stake || a.stake, people:r.people || [], notes:r.notes || [], job: f === 'short' ? START.job : '', auto:{}});
    refill(RES[f], (r.toResearch || []).map(t => ({t:String(t)})));
    START.used = true; useI = -1; pushUndo('Angle used: angle ' + (i + 1), before); go('brief');
  });
}
// C4 on Start: only the discussed angle shows, marked; the panel slides in beside it
function openThread(i){
  const was = discOn, th = $('#thread');
  const show = () => { thr = i; discOn = true;
    if (!th.querySelector('[data-dscope="disc"]')) th.innerHTML = discussShell('disc', true);
    th.hidden = false; th.classList.remove('slidein'); if (!was){ void th.offsetWidth; th.classList.add('slidein'); }
    drawAngles(); };
  if (was) show(); else xswap($('#angles'), show);   // the other angles fade out where they were; the panel slides in
  const ta = th.querySelector('[data-dmsg]'); if (ta) ta.focus({preventScroll:true});
}
function closeThread(quiet){
  if (!discOn){ $('#thread').hidden = true; return; }
  const hide = () => { discOn = false; $('#anglesWrap').classList.remove('discuss'); $('#thread').hidden = true; if (!quiet) drawAngles(); };
  if (quiet) hide(); else xswap($('#anglesWrap'), hide);   // the panel and the one angle fade out; all the angles fade back in
}
function angleChanges(was, now){
  const out = [];
  if (was.q !== now.q) out.push(`Angle: “${was.q}” → “${now.q}”`);
  if (was.qq !== now.qq) out.push('New question: ' + now.qq);
  if (was.stake !== now.stake) out.push('New stake');
  if (JSON.stringify(was.t) !== JSON.stringify(now.t)) out.push('New title options');
  return out.length ? out : ['Card updated'];
}
DISC.disc = {ph:'Ask, push back, or combine two angles', empty:'Ask about this angle, push back, or combine two. Changes to the card happen straight away; each one can be reverted.',
  scope: () => ANGLES[thr] ? [{id:thr, label:`Angle ${thr + 1}: ${ANGLES[thr].q}`}] : [{id:'all', label:'All angles'}],
  msgs: () => ANGLES[thr] ? ANGLES[thr].thread : [],
  send(v){
    const i = thr, a = ANGLES[i]; a.thread.push({who:'you', text:v});
    run('disc', 'Thinking…', o => LONG().discussAngle({angle:angleOf(a), thread:a.thread.slice(0, -1).map(m => ({who:m.who, text:m.text})), message:v, form:view(), channel:chan(), ...o}), () => discussFill('disc'), r => {
      const m = {who:'claude', text:r.reply || ''};
      if (r.angle){ const before = snapAll(), was = angleOf(a);
        Object.assign(a, angleOf({...a, ...r.angle}), {upd:1}); if (!a.t.length) a.t = [a.q]; if (pick[i] >= a.t.length) pick[i] = a.t.length - 1;
        m.chg = angleChanges(was, a); m.was = JSON.parse(JSON.stringify(was)); a.thread.push(m);
        pushUndo(`Discuss: ${m.chg.length} change${m.chg.length === 1 ? '' : 's'} to angle ${i + 1}`, before); drawAngles(); drawDocBar(); }
      else a.thread.push(m);
    });
  },
  revert(n){ const a = ANGLES[thr], m = a && a.thread[n]; if (!m || !m.was || m.reverted) return;
    const before = snapAll(); Object.assign(a, m.was); if (pick[thr] >= a.t.length) pick[thr] = a.t.length - 1; m.reverted = true;
    pushUndo('Discuss: angle ' + (thr + 1) + ' reverted', before); drawAngles(); }
};
document.addEventListener('click', e => { const c = e.target.closest('[data-dclose="disc"]'); if (c) closeThread(); });

/* ---------- brief (long and short) ---------- */
function drawBrief(){
  const L = S.form === 'long';
  const jb = $('#briefJob'); jb.hidden = L || !START.job; if (!L && START.job) jobTabs(jb);
  if (!L && !hasAngle()){   // a Short's other job, with nothing written for it yet
    $('#briefFields').innerHTML = `<div class="card hempty"><b>No ${JOB_NAME[START.job] || ''} brief yet.</b><span class="muted">${esc(JOB_TIP[START.job] || '')} Pick one of its angles on Start, and the brief is written from it.</span><div class="acts"><button class="btn primary" data-go="start">${ico('arrow', 'i')}Go to its angles</button></div></div>`;
    $('#briefNext').hidden = true; return;
  }
  $('#briefNext').hidden = false;
  const fld = (k, label, cls = '') => `<div class="field"><div class="label">${label}</div><div class="val ${cls}" contenteditable="true" data-bf="${k}" data-ph="${k === 'title' ? 'The video\'s title' : 'Not written yet'}">${esc(BRIEF[k] || '')}</div></div>`;
  $('#briefFields').innerHTML = `
    ${fld('title', 'Title', 'serif')}
    ${L ? fld('question', 'The question it answers') + fld('stake', 'The viewer\'s stake') : fld('oneThing', 'The one thing the viewer learns')}
    <div class="field"><div class="label">Length<button class="info" data-tip="A target, not a rule. Parts can run over or under." aria-label="About length">${ico('info')}</button></div>
      <div class="card slider"><div class="big"><b id="lenOut"></b><span class="muted" id="lenWords"></span></div>
        <input type="range" id="lenIn" ${L ? `min="4" max="40" step="0.5" value="${S.target}"` : `min="20" max="180" step="5" value="${S.sTarget}"`} aria-label="Length">
        <div class="scale"><span>${L ? '4 min' : '20 s'}</span><span>${L ? '40 min' : '3 min'}</span></div></div></div>
    <div class="field langf">${langHTML()}</div>
    ${L ? '' : `<div class="field"><div class="label">Platforms</div>${platToggle()}</div>`}
    <div class="field"><div class="label">${L ? 'Sponsor' : 'Partnership'}</div><div class="seg" id="spSeg"><button data-sp="yes" class="${(L ? S.sponsor : false) ? 'on' : ''}">Yes</button><button data-sp="no" class="${(L ? S.sponsor : false) ? '' : 'on'}">No</button></div></div>
    <div class="field"><div class="label">To research<button class="info" data-tip="When you go to Structure, Claude answers each item from what it knows, marked unchecked. Sourcing still goes through Facts." aria-label="About research">${ico('info')}</button></div><div class="card res" id="resList"></div></div>`;
  drawLen();
  $('#lenIn').oninput = e => { if (L) S.target = +e.target.value; else S.sTarget = +e.target.value; drawLen(); drawDocBar(); };
  $$('#spSeg button').forEach(b => b.onclick = () => { if (L){ S.sponsor = b.dataset.sp === 'yes'; drawStructure(); drawWrite(); } $$('#spSeg button').forEach(x => x.classList.toggle('on', x === b)); });
  resList($('#resList'), RES[L ? 'long' : 'short']);
  $('#briefNext').innerHTML = (L ? 'Structure' : 'Draft the script') + ico('arrow','i');
  $('#briefNext').onclick = () => go(L ? 'structure' : 's-script');
}
$('#briefFields').addEventListener('input', e => { const f = e.target.closest('[data-bf]'); if (!f) return; BRIEF[f.dataset.bf] = f.textContent; if (f.dataset.bf === 'title'){ drawDocBar(); drawStages(); } });
function drawLen(){
  const L = S.form === 'long';
  if (L){ $('#lenOut').textContent = S.target + ' min'; $('#lenWords').textContent = 'about ' + (Math.round(S.target * wpm() / 10) * 10).toLocaleString() + ' words'; drawStructure(); }
  else { $('#lenOut').textContent = S.sTarget + ' s'; $('#lenWords').textContent = 'about ' + Math.round(S.sTarget * S.pace / 5) * 5 + ' words'; }
  setSTarget();
}
// note 7: each research item takes Zoke's own points; once researched, Claude's first answer shows under it, unchecked
let RES_ED = -1, RES_EL = null;
const CONF = {high:'High', medium:'Medium', low:'Low'};
// a research answer that makes a checkable claim can go to Facts; from then on it shows the fact's state there (screen-final.js)
const checkable = f => !!f && !/^not sure/i.test(f.answer || '') && /\d|[A-Z][a-z]+ [A-Z]|"|“/.test(f.answer || '');
const resFactTag = f => { const st = f.factId && SpineFinal.factState(f.factId); return st ? `<span class="tag ${st.done ? 'tested' : ''}">${esc(st.label)}</span>` : '<span class="tag">Unchecked</span>'; };
const resFactAct = (f, i) => !checkable(f) ? '' : f.factId && SpineFinal.factState(f.factId) ? `<div class="acts"><button class="lbtn" data-sf="fact" data-id="${esc(f.factId)}">${ico('book')}Open in Facts</button></div>`
  : `<div class="acts"><button class="lbtn" data-rfact="${i}" data-tip="Adds this claim to Facts, to be checked with the others">${ico('book')}Send to Facts</button></div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-rfact]'); if (!b || !RES_EL) return;
  const x = RES_EL.items[+b.dataset.rfact], f = x && x.found; if (!f || f.factId) return;
  const before = snapAll(), id = 'f' + nextF++;
  FACTS.push({id, part:'brief', quote:f.answer, claim:x.t, need:f.checkHow || '', status:'unchecked', note:'', source:''}); f.factId = id;
  pushUndo('Sent to Facts', before); saveNow(); drawBrief(); drawDocBar(); notice('Sent to Facts. Check it there with the others.'); });
function resList(el, items){
  RES_EL = {el, items};
  const row = (x, i) => { const f = x.found, ed = RES_ED === i, pts = (x.pts || '').trim();
    return `<div class="it rit" data-ri="${i}"><div class="itb"><span class="itt">${esc(x.t)}</span>
      ${pts && !ed ? `<div class="ipts">${esc(pts)}</div>` : ''}
      ${ed ? `<div class="disc-body" data-rbox><div><div class="disc-in"><textarea data-rpts="${i}" rows="2" placeholder="What you know, a source, or what to look for" aria-label="Your points">${esc(x.pts || '')}</textarea></div></div></div>`
        : `<button class="lbtn" data-ript="${i}">${pts ? ico('pen') + 'Edit' : ico('plus') + 'Add your points'}</button>`}
      ${f && f.answer ? `<div class="found"><div class="fl"><span>What Claude found</span><span class="tag conf ${f.confidence === 'high' ? 'tested' : f.confidence === 'low' ? 'low' : ''}">${CONF[f.confidence] || 'Low'} confidence</span>${resFactTag(f)}</div><div class="ft">${esc(f.answer)}</div>${f.checkHow ? `<div class="fh">To check: ${esc(f.checkHow)}</div>` : ''}${resFactAct(f, i)}</div>` : ''}
      </div><button class="x" data-rm="${i}" aria-label="Remove" data-tip="Remove">${ico('x')}</button></div>`; };
  const draw = () => {
    el.innerHTML = (items.length ? '' : '<div class="it"><span class="muted">Nothing yet. Claude lists what the script needs when you use an angle.</span></div>') + items.map(row).join('') + `<div class="addrow"><input placeholder="Add something to research" aria-label="Add something to research"><button class="btn sm">Add</button></div>`;
    const box = el.querySelector('[data-rbox]'); if (box){ const t = box.querySelector('textarea'); growTA(t, 2, 6); void box.offsetWidth; requestAnimationFrame(() => box.classList.add('open')); t.focus({preventScroll:true}); t.setSelectionRange(t.value.length, t.value.length); }
  };
  RES_EL.draw = draw;
  el.onclick = e => {
    const r = e.target.closest('[data-rm]'); if (r){ const before = snapAll(), i = +r.dataset.rm; flip(el, '.rit', () => { items.splice(i, 1); RES_ED = -1; draw(); }, r.closest('.rit')); pushUndo('Research item removed', before); return; }
    const p = e.target.closest('[data-ript]'); if (p){ RES_ED = +p.dataset.ript; draw(); return; }
    if (e.target.closest('.addrow .btn')){ const v = el.querySelector('.addrow input').value.trim(); if (v){ items.push({t:v}); draw(); } }
  };
  el.oninput = e => { const t = e.target.closest('[data-rpts]'); if (t){ items[+t.dataset.rpts].pts = t.value; growTA(t, 2, 6); } };
  el.onkeydown = e => { if (e.key === 'Enter' && e.target.closest('.addrow input')){ e.preventDefault(); el.querySelector('.addrow .btn').click(); } };
  draw();
}
const closeResPts = () => { if (RES_ED < 0 || !RES_EL) return false; RES_ED = -1; RES_EL.draw(); return true; };
ESCAPES.push(closeResPts);
document.addEventListener('pointerdown', e => { if (RES_ED >= 0 && !e.target.closest(`[data-ri="${RES_ED}"]`) && !e.target.closest('[data-ript]')) closeResPts(); });

