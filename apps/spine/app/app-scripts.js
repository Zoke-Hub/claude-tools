/* Spine page, scripts: rules for a call (rulesFor, groundFor, sharedFor, judgeOK), the language, saving, opening a script, My scripts, and the stages and routing (go). */
/* ---------- rules for a call: the channel's sets, the stage and the form ---------- */
const isLearnedCh = k => (NEWCH[k] || {}).kind === 'learned';
// a learned channel (decision 59) isn't houseOnly: its own approved rules apply (never the built-in channel's), and the engines get its learned voice
// the speaking pattern to write in (ground rule H-WD-06): the built-in channel's own, the one measured when a channel's videos were learned, or the ground one
const speechFor = k => SpineMeasure.speechOr({...(isOwn(k) ? OWN.speech : ((NEWCH[k] || {}).learn || {}).speech), ...SET.speech[k]}, /^english$/i.test(curLang()));
const chan = () => isLearnedCh(S.channel)
  ? {name: CHANNELS[S.channel], houseOnly: false, learned: true, voice: SpineLearn.voiceOf(S.channel), language: curLang(), speech: speechFor(S.channel)}
  : {name: CHANNELS[S.channel] || 'Standalone', houseOnly: !isOwn(S.channel), language: curLang(), speech: speechFor(S.channel)};
// the language of a script: the built-in channel is English only; a standalone script is open; an added channel offers the languages found in its transcripts
const STDLANG = ['English', 'Hindi', 'Hinglish'];
function langOpts(){ if (isOwn(S.channel)) return null; if (S.channel === 'standalone') return 'open'; const l = ((NEWCH[S.channel] || {}).langs || []).map(x => x.lang); return l.length ? l : ['English']; }
function curLang(){ const o = langOpts(); if (o === null) return 'English'; if (o === 'open') return (S.lang || 'English').trim() || 'English'; return o.includes(S.lang) ? S.lang : o[0]; }
function langHTML(){
  const o = langOpts(), L = curLang(), lab = '<div class="label">Language</div>';
  if (o === null) return lab + '<div class="langfix"><b>English</b><span class="muted"> · ' + esc(OWN.name) + ' scripts are in English</span></div>';
  const note = L === 'Hindi' || L === 'Hinglish' ? '<div class="note" style="margin-top:var(--s2)">Written in Roman letters, as it is spoken.</div>' : '';
  if (o === 'open'){ const other = !STDLANG.includes(L);
    return lab + `<div class="seg" role="group" aria-label="Language">${STDLANG.map(n => `<button data-lang="${n}" class="${L === n ? 'on' : ''}">${n}</button>`).join('')}<button data-lang="Other" class="${other ? 'on' : ''}">Other</button></div>` +
      (other ? `<input type="text" data-langname value="${esc(L === 'Other' ? '' : L)}" placeholder="Which language" aria-label="Language name" style="margin-top:var(--s2)">` : '') + note; }
  const has = ((NEWCH[S.channel] || {}).langs || []).length;
  return lab + `<div class="seg" role="group" aria-label="Language">${o.map(n => `<button data-lang="${esc(n)}" class="${L === n ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>` + note +
    (has ? '' : '<div class="note" style="margin-top:var(--s2)">Only English until you upload this channel\'s transcripts, in Settings, Channels.</div>');
}
const drawLang = () => $$('.langf').forEach(f => f.innerHTML = langHTML());
document.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b) return; S.lang = b.dataset.lang; drawLang(); const i = $('[data-langname]'); if (i && b.dataset.lang === 'Other') i.focus(); });
document.addEventListener('input', e => { if (e.target.matches('[data-langname]')) S.lang = e.target.value.trim() || 'Other'; });
// a reel: Instagram's own rules, then the channel's Shorts rules they don't replace (each reel rule's `replaces`). opts.plat names the platform; without it, a Short made for Instagram only is a reel
const igReplaced = R => new Set(R.rules.filter(r => ownRule(r) && r.set === OWNK + '-reels').flatMap(r => r.replaces || []));
const isReel = opts => S.form !== 'long' && (opts.plat ? opts.plat === 'ig' : S.plat.size === 1 && S.plat.has('ig'));
const formOK = (r, form) => r.form === 'any' || r.form === form || (form === 'reels' && r.form === 'shorts');
// a check's tag and its tooltip: on a reel, a Shorts rule says where it was learned
function platTag(p, rule){
  if (!rule) return {tag:'', ev:''};
  return p === 'ig' && ((OWN && rule.set === OWNK + '-shorts') || (rule.set === 'trained' && rule.form === 'shorts' && rule.layer !== 'house')) ? {tag:'From Shorts', ev:'Learned from Shorts; not tested on Instagram.'} : {tag:rule.label, ev:ruleTip(rule) || ''};
}
async function rulesFor(stages, opts = {}){
  const R = await loadRules();
  if (R.failed){ RULES = null; throw Object.assign(new Error('The rule pack didn\'t load. Check your connection, then try again.'), {code:'rules'}); }
  stages = [].concat(stages);
  const reel = isReel(opts), form = S.form === 'long' ? 'longform' : reel ? 'reels' : 'shorts', lform = reel ? 'shorts' : form, sets = ['house'];
  if (isOwn(S.channel)) sets.push(...(S.form === 'long' ? ['longform'] : reel ? ['reels', 'shorts'] : ['shorts']).map(f => OWNK + '-' + f));
  const gone = reel && isOwn(S.channel) ? igReplaced(R) : new Set();
  const own = R.rules.filter(r => sets.includes(r.set) && !gone.has(r.id) && stages.includes(r.stage) && formOK(r, form) && (!opts.judge || judgeOK(r, [r.id])))
    .map(r => ({id:r.id, title:r.title, why:r.why, better:r.better || '', when_needed:r.when_needed || '', spot:r.spot || '', label:reel ? platTag('ig', r).tag : r.label, kind:r.kind, stage:r.stage}))
    .concat(SpineLearn.rulesFor(S.channel, stages, lform, opts), trainedFor(S.channel, stages, form, opts));
  // a rule made a ground rule stays with its own channel under its own label; the ground copy is for every other channel
  const mine = new Set([...R.rules.filter(r => isOwn(S.channel) && ownRule(r)).map(r => r.id), ...SpineLearn.rulesFor(S.channel, Object.keys(STAGE_NAMES), lform, {}).map(r => r.id)]);
  return own.concat(groundFor(stages, form, opts).filter(g => !((SET.ground.find(x => x.id === g.id) || {}).origIds || []).some(id => mine.has(id))), sharedFor(S.channel, stages, form, opts));
}
const ruleById = id => (RULES && !RULES.failed ? RULES.rules.find(r => r.id === id) : null) || SET.ground.find(r => r.id === id) || SET.shared.find(r => r.id === id) || trainById(id) || SpineLearn.ruleById(id);
/* ---------- ground additions: channel rules made ground rules in Settings, Rules; they apply to every channel and standalone scripts ---------- */
// a ground addition or shared rule for this call: its stage and form, and for the judges only the ones Claude checks (its spot, or a measure that is Claude's)
// for the judges: a rule Claude checks (its spot says so, or its measure is one Claude judges: ids are the rule's own or its originals'), never a craft note
function judgeOK(r, ids){
  const SMx = window.SpineMeasure, wordRule = !!(SMx && SMx.byClaude && ids.some(id => SMx.byClaude(id)));
  return (/^(Claude|Both)/.test(r.spot || '') || wordRule) && r.label !== 'Not supported';
}
function copyOK(r, stages, form, opts){
  return stages.includes(r.stage) && formOK(r, form) && (!opts.judge || judgeOK(r, r.origIds || []));
}
const copyOut = (r, layer) => ({id:r.id, title:r.title, why:r.why, better:r.better || '', when_needed:r.when_needed || '', spot:r.spot || '', label:r.label, kind:r.kind, stage:r.stage, layer});
function groundFor(stages, form, opts = {}){
  return SET.ground.filter(r => copyOK(r, stages, form, opts)).map(r => copyOut(r, 'house'));
}
/* ---------- shared rules: a channel rule shared with chosen channels (SET.shared), reworded as a lesson like a ground rule. It applies to the
   channels in its to list only: never to its own channel (which keeps its rule), and not while the same rule is also a ground rule (that covers every channel) ---------- */
const sharedLive = s => !SET.ground.some(g => (g.origIds || []).some(id => (s.origIds || []).includes(id)));
// the shared rules that apply to channel k: shared with it, from another channel, and not also a ground rule
const sharedTo = k => SET.shared.filter(x => (x.to || []).includes(k) && x.fromK !== k && sharedLive(x));
// layer 'learned': the engines treat it as one of the channel's own approved rules (the page passes only the current channel's)
function sharedFor(k, stages, form, opts = {}){
  return sharedTo(k).filter(r => copyOK(r, stages, form, opts)).map(r => copyOut(r, 'learned'));
}
// what a rule's label means, said for this rule: a Pattern names the channel it was learned from; a ground addition says where it came from
function ruleTip(r){
  if (!r) return '';
  const own = SpineLearn.chanOf(r), from = r.from || (own && own.name) || '';
  const base = r.label === 'Pattern' ? `Seen more in ${from || 'this channel'}'s popular videos than its others; not tested on retention.` : (LTIP[r.label] || '');
  return r.set === 'ground-add' ? (base + ` Made a ground rule from ${from || 'a channel'}'s rules.`).trim() : r.set === 'shared' ? (base + ` Shared from ${shFrom(r)}'s rules.`).trim() : base;
}
const SHORT_STAGES = ['brief', 'script', 'hook', 'rework', 'texthook', 'write'];
const JOBS_TXT = {growth:'Growth: something useful the viewer keeps; judged by subscribers (followers on Instagram)', reach:'Reach: a trick, a clash or a curiosity; judged by views'};
const briefFor = () => ({...(S.form === 'short' && JOBS_TXT[BRIEF.job] ? {job:JOBS_TXT[BRIEF.job]} : {}), title:BRIEF.title, question:BRIEF.question, oneThing:BRIEF.oneThing, stake:BRIEF.stake, people:BRIEF.people || [], notes:BRIEF.notes || [], pasted:(START.input || '').trim(), toResearch:(RES[S.form] || []).map(x => resLine(x) + (x.found && x.found.answer ? ` (first answer from memory, unchecked, ${x.found.confidence} confidence: ${x.found.answer})` : ''))});
const partFor = p => ({name:p.name, sum:(p.sum || '') + ((p.ptrs || '').trim() ? ` (writer's pointers: ${p.ptrs.trim()})` : ''), est:p.m, sp:p.sp ? 1 : 0, edge:p.edge ? 1 : 0});
const partsFor = () => live().map(partFor);

/* ---------- saving: the open script, about 1 s after any change; versions at each stage change and accepted change ---------- */
let lastSaved = '', lastSeen = '', seenAt = 0, blankJSON = '', lastVerJSON = '', lastAcceptVer = 0;
let SAVE = 'new', saveErr = '';   // the open script's save state, one value: 'new' (nothing saved yet) | 'saving' | 'saved' | 'error'
const canSave = () => !!(SAVING && DOC && DOC.id && !DEMO);
function docTitle(){
  if (!DOC) return '';
  const a = ANGLES[sel], t = BRIEF.title && BRIEF.title.trim();
  return t || (START.used && a ? a.t[pick[sel]] || a.q : '') || (START.input || '').trim().split('\n')[0].slice(0, 80) || 'Untitled script';
}
function saveNow(){
  if (!canSave()) return;
  const j = stateJSON(); if (j === lastSaved || (SAVE === 'new' && j === blankJSON)) return;
  lastSaved = j; DOC.title = docTitle(); DOC.form = S.form; DOC.updated = Date.now();
  const doc = {...DOC, data: JSON.parse(j)};
  CS.store.putScript(doc).catch(e => saveState('error', e));
  const i = LIST.findIndex(s => s.id === DOC.id); if (i >= 0) LIST[i] = doc; else LIST.push(doc);
  if (SAVE === 'new'){ SAVE = 'saving'; addVersion('Started'); }
}
setInterval(() => {
  if (!canSave()) return;
  const j = stateJSON(), now = Date.now();
  if (j !== lastSeen){ lastSeen = j; seenAt = now; return; }
  if (j !== lastSaved && now - seenAt >= 900) saveNow();
}, 300);
function addVersion(label){
  if (!canSave() || SAVE === 'new') return;
  const j = stateJSON(); if (DOC.stage + j === lastVerJSON) return; lastVerJSON = DOC.stage + j;
  const id = DOC.id;
  CS.store.addVersion(id, label, JSON.parse(j)).then(() => { if (DOC && DOC.id === id) loadVersions(); }, e => saveState('error', e));
}
function loadVersions(){
  if (!canSave()){ VERS = []; drawDocBar(); return; }
  const id = DOC.id;
  CS.store.listVersions(id).then(v => { if (!DOC || DOC.id !== id) return; VERS = v || []; drawDocBar(); if (here() === cur && location.hash.includes('--versions')) drawVersions(); }, () => {});
}
function acceptedVersion(where){ const now = Date.now(); if (now - lastAcceptVer < 30000) return; lastAcceptVer = now; saveNow(); addVersion('Accepted a change' + (where ? ' in ' + where : '')); }
function saveState(state, err){ SAVE = state; saveErr = (err && err.message) || 'try again'; drawSaveState(); }
function drawSaveState(){
  const sv = $('#saveState'); if (!sv) return;
  sv.hidden = !DOC || ['home','prefs'].includes(cur);
  const [bad, text, tip] = DEMO ? [0, 'Sample · not saved', 'The sample is a demo. Start your own with New script.']
    : !SAVING ? [1, 'Not saved', 'Scripts aren\'t being saved: ' + WHY_UNSAVED]
    : SAVE === 'error' ? [1, 'Not saved: ' + saveErr, 'Your last change isn\'t saved yet. It\'s tried again on your next change.']
    : SAVE === 'new' ? [0, 'Not saved yet', 'Saved as soon as there\'s something in it.']
    : [0, SAVE === 'saving' ? 'Saving…' : 'Saved', ''];
  sv.className = 'save' + (bad ? ' bad' : ''); sv.textContent = text; if (tip) sv.dataset.tip = tip; else sv.removeAttribute('data-tip');
}
if (CS) CS.store.onSave((st, err) => { if (canSave()) saveState(st, err); });
// the top bar's script items: title, save state, facts and versions
function drawDocBar(){
  if (!DOC) return;
  $('#docTitle').textContent = docTitle(); $('#docForm').textContent = docSub();
  const inDoc = !['home','start','prefs'].includes(cur);
  drawSaveState();
  const facts = FACTS.filter(f => ['unchecked', 'unsure'].includes(SpineExport.statusOf(f))).length;
  $('#factChip').hidden = !inDoc || !facts;
  $('#factChip').innerHTML = `<span class="dot red"></span><b>${facts}</b><span class="ft"> fact${facts === 1 ? '' : 's'} to check</span>`; $('#factChip').setAttribute('aria-label', facts + ' facts to check'); $('#factChip').dataset.tip = facts + ' facts to check';
  const vb = $('#verBtn'); vb.hidden = !inDoc || !canSave() || SAVE === 'new';
  $('#verChip').textContent = 'v' + String(VERS.length).padStart(2, '0'); vb.dataset.tip = VERS.length + (VERS.length === 1 ? ' version' : ' versions') + ' kept';
}

/* ---------- opening a script: saved or new ---------- */
function afterOpen(){ lastAcceptVer = 0; UNDO.length = 0; drawUndo(false); reset(JOBS); drawChan(); redrawAll(); }
async function openDoc(id, hash){
  let d = null; try { d = await CS.store.getScript(id); } catch {}
  if (!d){ notice('That script couldn\'t be opened.'); return false; }
  stopJobs(); DEMO = false;
  DOC = {id:d.id, channel:d.channel, form:d.form === 'short' ? 'short' : 'long', title:d.title || '', stage:d.stage || 'start', created:d.created || 0, updated:d.updated || 0};
  if (CHANNELS[d.channel]) S.channel = d.channel;
  S.form = DOC.form; applyState(d.data);
  lastSaved = lastSeen = stateJSON(); lastVerJSON = DOC.stage + lastSaved; SAVE = 'saved'; VERS = [];
  store.set('ss-open', id); afterOpen(); loadVersions();
  go(hash && hash.split('--')[0] !== 'home' ? hash : DOC.stage);
  return true;
}
function newScript(){
  saveNow(); stopJobs(); DEMO = false;
  DOC = {id: SAVING ? 'sc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : null, channel:S.channel, form:S.form === 'short' ? 'short' : 'long', title:'', stage:'start', created:Date.now(), updated:0};
  S.form = DOC.form; applyState(blankState());
  blankJSON = lastSaved = lastSeen = stateJSON(); lastVerJSON = ''; SAVE = 'new'; VERS = [];
  store.set('ss-open', DOC.id || ''); afterOpen(); go('start'); $('#startIn').focus();
}
function closeDoc(){ saveNow(); stopJobs(); DOC = null; DEMO = false; store.set('ss-open', ''); UNDO.length = 0; drawUndo(false); }
async function refreshList(){ if (!SAVING) return; try { LIST = (await CS.store.listScripts()) || []; } catch { notice('Your scripts couldn\'t be listed. Try again in a moment.'); } if (cur === 'home') drawHome(); }
async function delScript(id){
  const d = LIST.find(s => s.id === id); if (!d) return;
  try { await CS.store.deleteScript(id); } catch (e){ notice('Not deleted: ' + plainErr(e)); return; }
  LIST = LIST.filter(s => s.id !== id); if (DOC && DOC.id === id) closeDoc();
  drawHome(); addUndo({label:'Script deleted', at:Date.now(), fn: async () => { try { await CS.store.putScript(d); LIST.push(d); } catch (e){ notice('Not restored: ' + plainErr(e)); } drawHome(); }});
}
// redraws every screen from the state (after an undo, a restore or opening a script)
function redrawAll(){ drawStructure(); drawOutline(); drawWrite(); drawShorts(); drawAngles(); drawStages(); drawDocBar();
  if (cur === 'start') drawStart(); if (cur === 'brief') drawBrief(); if (cur === 'final') SpineFinal.drawFinal(); }

/* ---------- my scripts ---------- */
const FORMN = {long:'Long-form', short:'Short'};
const STAGE_LABEL = {start:'Start', brief:'Brief', structure:'Structure', outline:'Outline', write:'Write', 's-script':'Script', final:'Final'};
function ago(t){ if (!t) return ''; const s = (Date.now() - t) / 1000; if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  const d = Math.floor(s / 86400); return d === 1 ? 'Yesterday' : d < 7 ? d + ' days ago' : new Date(t).toLocaleDateString(undefined, {day:'numeric', month:'short'}); }
const emptyHome = msg => `<div class="card hempty"><b>${msg}</b><span class="muted">Start one from a topic, a brief or a draft.</span><div class="acts"><button class="btn primary" data-new>${ico('plus','i')}New script</button></div></div>`;
function drawHome(){
  $('#homeSub').textContent = CHANNELS[S.channel];
  const note = $('#homeNote');
  if (SAVING === null){ note.hidden = true; $('#homeList').innerHTML = '<div class="empty" style="padding:var(--s5) var(--s4)">Loading your scripts…</div>'; return; }
  if (SAMPLE) return SAMPLE.home(note);
  if (!SAVING){ note.hidden = false; note.textContent = 'Scripts aren\'t being saved: ' + WHY_UNSAVED; $('#homeList').innerHTML = emptyHome('No scripts here'); return; }
  note.hidden = true;
  const mine = LIST.filter(s => s.channel === S.channel).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  if (!mine.length){ $('#homeList').innerHTML = emptyHome('No scripts for ' + esc(CHANNELS[S.channel]) + ' yet'); return; }
  $('#homeList').innerHTML = '<div class="row r5 head"><span>Title</span><span>Form</span><span>Stage</span><span>Edited</span><span></span></div>' +
    mine.map(s => { const t = s.title || 'Untitled script', pl = (s.data && s.data.S && s.data.S.plat) || ['yt'];
      return `<div class="row r5" data-open="${esc(s.id)}"><button class="t">${esc(t)}</button><span class="m">${FORMN[s.form] || 'Long-form'}${s.form === 'short' ? pl.map(x => ico(x)).join('') : ''}</span><span class="m">${esc(STAGE_LABEL[s.stage] || 'Start')}</span><span class="m">${esc(ago(s.updated))}</span><button class="x" data-del="${esc(s.id)}" aria-label="Delete ${esc(t)}" data-tip="Delete">${ico('x')}</button></div>`; }).join('');
}

/* ---------- stages and routing: #screen or #screen--sheet ---------- */
const FLOWS = {
  long: [['start','Start'],['brief','Brief'],['structure','Structure'],['outline','Outline'],['write','Write'],['final','Final']],
  short: [['start','Start'],['brief','Brief'],['s-script','Script'],['final','Final']],
};
let cur = 'home', prevHash = 'home';
const hasAngle = () => !!((BRIEF.title || '').trim() || START.used);
// a stage with nothing to work on yet is locked, and says why
function stageLock(id){
  if (!DOC || DEMO || id === 'start') return '';
  if (!hasAngle()) return id === 'brief' ? 'Locked: choose an angle on Start first' : 'Locked: needs an angle first';
  if (S.form === 'long'){ if (['outline','write','final'].includes(id) && !live().some(p => !p.sp)) return 'Locked: needs parts. Suggest or add them in Structure'; }
  else if (id === 'final' && !BASE.body) return 'Locked: needs a drafted script. Draft it in Script';
  return '';
}
function stageState(id){
  if (S.form === 'long'){
    const L = live();
    if (id === 'outline'){ if (!L.length) return {}; const n = L.filter(p => (oOf(p.id) || {}).st === 'open').length; return n ? {cnt:n} : {fin:1}; }
    if (id === 'write'){ const n = openChecks(); return n ? {cnt:n} : {fin: L.length && L.every(p => (p.sp && S.spMode === 'cut') || (DRAFT[p.id] && flatOf(DRAFT[p.id].t))) ? 1 : 0}; }
    if (id === 'structure') return {fin: L.length ? 1 : 0};
  } else if (id === 's-script'){ const n = plats().reduce((a, p) => a + activeChecks(p).filter(c => !SS[p].done[c.id]).length, 0); return n ? {cnt:n} : {fin: BASE.body ? 1 : 0}; }
  if (id === 'start') return {fin: hasAngle() ? 1 : 0};
  if (id === 'brief') return {fin: (BRIEF.title || '').trim() ? 1 : 0};
  return {};
}
function drawStages(){
  const fl = FLOWS[S.form];
  $('#stages').innerHTML = fl.map(([id, label], i) => {
    const lk = stageLock(id);
    if (lk) return `<button class="stage lock" data-lock="${esc(lk)}" aria-disabled="true" aria-label="${label}. ${esc(lk)}" data-tip="${esc(lk)}"><span class="n">${ico('lock')}</span><span class="lbl">${label}</span></button>`;
    const ss = stageState(id), on = id === cur || (cur === 'export' && id === 'final');
    return `<button class="stage ${on ? 'on' : ss.fin ? 'fin' : ''} " data-go="${id}" aria-label="${label}${ss.cnt ? ', ' + ss.cnt + ' open' : ''}" ${ss.cnt ? `data-tip="${label} · ${ss.cnt} open"` : ''}><span class="n">${i + 1}</span><span class="lbl">${label}</span>${ss.cnt ? `<span class="cnt">${ss.cnt}</span>` : ''}</button>`;
  }).join('');
}
let openExp = false;
function go(hash){
  drawAttention();
  let [scr, sh] = (hash || 'home').split('--');
  if (['s-hook','s-rework','s-text'].includes(scr)) scr = 's-script';
  if (scr === 'export'){ scr = 'final'; sh = ''; openExp = true; }   // the old export page: Final with the export menu open
  if (scr === 'prefs' && cur !== 'prefs') prevHash = location.hash.slice(1) || 'home';
  if (!document.querySelector(`[data-screen="${scr}"]`)) return go('home');
  const docScr = !['home','prefs'].includes(scr);
  if (docScr && !DOC){ if (SAMPLE) return SAMPLE.open(scr.startsWith('s-') ? 'short' : 'long', hash); scr = 'home'; sh = ''; }
  if (docScr && DOC && !DEMO && FLOWS[DOC.form].every(([id]) => id !== scr)) scr = DOC.stage && FLOWS[DOC.form].some(([id]) => id === DOC.stage) ? DOC.stage : 'start';
  if (docScr && DEMO){ const f = scr.startsWith('s-') ? 'short' : ['structure','outline','write'].includes(scr) ? 'long' : S.form;
    if (f !== S.form){ S.form = DOC.form = f; const x = SAMPLE.state(f); reset(BRIEF, x.brief); reset(START, x.start); } }
  const lk = docScr ? stageLock(scr) : '';
  if (lk){ notice(lk.replace(/^Locked: /, '')); scr = DOC.stage && !stageLock(DOC.stage) ? DOC.stage : 'start'; sh = ''; }
  if (scr !== 'final') SpineFinal.closeExport();
  cur = scr; hash = scr + (sh ? '--' + sh : '');
  if (DOC && docScr && scr !== DOC.stage && !DEMO){ DOC.stage = scr; if (canSave()){ saveNow(); addVersion('Moved to ' + (STAGE_LABEL[scr] || scr)); } }
  $$('[data-screen]').forEach(s => s.hidden = s.dataset.screen !== scr);
  const inDoc = !['home','start','prefs'].includes(scr);
  $$('[data-doc]').forEach(e => e.hidden = !inDoc);
  $('#stages').hidden = scr === 'home' || scr === 'prefs';
  if (!docScr) $('#saveState').hidden = true;
  drawDocBar(); drawStages();
  if (scr === 'home') drawHome();
  if (scr === 'brief') drawBrief();
  if (scr === 'start') drawStart();
  if (scr === 'structure') drawStructure();
  if (scr === 'outline') drawOutline();
  if (scr === 'write') SpineWrite.arrive();
  if (scr === 's-script'){ drawShorts(); SpineWrite.arriveShorts(); }
  if (scr === 'prefs') drawSettings();
  if (scr === 'final') SpineFinal.drawFinal();
  if (openExp){ openExp = false; SpineFinal.openExport(); }
  drawUndo(false);
  $$('.sheet').forEach(s => { const hide = s.id !== 'sheet-' + sh;
    if (hide && !s.hidden && s.offsetParent){ const g = ghostOf(s); g.style.zIndex = 20; s.after(g);
      g.animate(RM ? [{opacity:1}, {opacity:0}] : [{opacity:1, transform:'none'}, {opacity:0, transform:'translateX(24px)'}], {duration:200, easing:'cubic-bezier(0.23,1,0.32,1)', fill:'forwards'}).onfinish = () => g.remove(); }
    s.hidden = hide; });
  if (sh === 'versions') drawVersions();
  if (sh === 'facts') SpineFinal.drawFacts();
  $('#chanMenu').hidden = true;
  if (location.hash.slice(1) !== hash) history.replaceState(null, '', '#' + hash);
  const sc = document.querySelector(`[data-screen="${scr}"]`); if (sc.classList.contains('scroll')) sc.scrollTop = 0;
  if (scr === 'write' && !store.get('ss-tip-write')) $('#wTip').hidden = false;
  placeThumbs(); arrive(scr);
}
const here = () => (location.hash.slice(1) || 'home').split('--')[0];
document.addEventListener('click', e => {
  const tip = e.target.closest('.info'); if (tip){ tip.classList.toggle('tip-on'); return; }
  $$('.tip-on').forEach(t => t.classList.remove('tip-on'));
  if (e.target.closest('[data-new]')){ newScript(); return; }
  const dl = e.target.closest('[data-del]'); if (dl){ delScript(dl.dataset.del); return; }
  const op = e.target.closest('[data-open]'); if (op){ openDoc(op.dataset.open); return; }
  const lk = e.target.closest('[data-lock]'); if (lk){ notice(lk.dataset.lock.replace(/^Locked: /, '')); return; }
  const g = e.target.closest('[data-go]'); if (g){ go(g.dataset.go); return; }
  const s = e.target.closest('[data-sheet]'); if (s){ go(here() + '--' + s.dataset.sheet); return; }
  if (e.target.closest('[data-close]')){ go(here()); return; }
  const st = e.target.closest('#chanMenu [data-set]'); if (st){ setSec = st.dataset.set; openSet = {}; go('prefs'); return; }
  const c = e.target.closest('[data-chan]'); if (c){ if (c.dataset.chan !== S.channel) closeDoc(); S.channel = c.dataset.chan; drawChan(); go('home'); refreshList(); return; }
  if (e.target.closest('#chanBtn')){ $('#chanMenu').hidden = !$('#chanMenu').hidden; return; }
  const rt = e.target.closest('[data-rail]'); if (rt){ const w = $('#' + rt.dataset.rail); w.dataset.panel = 'shown'; const x = w.querySelector('.railx'); if (x && e.detail === 0) x.focus({preventScroll:true}); return; }
  const rc = e.target.closest('.railx'); if (rc){ railHide(rc.closest('.work')); return; }
  if (e.target.closest('.brand')) refreshList();
  if (!e.target.closest('#chanMenu')) $('#chanMenu').hidden = true;
});
function drawChan(){
  $('#chanName').textContent = CHANNELS[S.channel];
  $('#chanBtn').setAttribute('aria-label', 'Writing for ' + CHANNELS[S.channel] + ': menu');
  $('#chanList').innerHTML = Object.keys(CHANNELS).map(k => `<button class="mi" data-chan="${k}">${ico(k === 'standalone' ? 'file' : 'user', 'i')}${esc(k === 'standalone' ? 'Standalone script' : CHANNELS[k])}${(NEWCH[k] || {}).kind === 'learned' ? '<span class="tag lrn" data-tip="Writes in this channel\'s style, learned from its popular videos">Learned</span>' : ''}<svg class="i ok" style="visibility:${k === S.channel ? 'visible' : 'hidden'}"><use href="#i-check"/></svg></button>`).join('');
}

