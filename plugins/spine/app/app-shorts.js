/* Spine page, Write hand-off and Shorts: the measured checks (measureLong, measureShort), facts, and the Shorts Script stage (hooks, lock-ins, text hooks, drawShorts). */
/* ---------- write ---------- */
function openChecks(){ const ids = new Set(live().map(p => p.id)); return Object.keys(DRAFT).reduce((a, k) => a + (ids.has(+k) ? (DRAFT[k].checks || []).filter(c => !done[c.k]).length : 0), 0); }
const cutPart = p => p.sp && S.spMode === 'cut';
const hasText = id => !!(DRAFT[id] && flatOf(DRAFT[id].t));
function renameAll(){ drawStructure(); drawOutline(); drawWrite(); }
function drawWrite(){ SpineWrite.draw(); }
/* ---------- measured checks: rules whose spot says Deterministic are measured here, on the text, not by Claude ---------- */
// the measures themselves live in measure.js (window.SpineMeasure), shared with the engines so Claude's drafts and fixes are measured the same way
const SM = window.SpineMeasure || {};   // if measure.js didn't load, the page still runs; the measured checks just find nothing
const {words: nW = t => String(t).split(/\s+/).filter(Boolean).length} = SM;
// every measure takes the text and returns {ruleId: short detail} for the ones that fire; language-free only (word-based rules are Claude's, measure.js BY_CLAUDE)
const measureText = (text, eng) => SM.measureText ? SM.measureText(text, {eng, pace:S.pace}) : {};
const ruleOn = (id, form) => { const r = ruleById(id); return !!r && r.label !== 'Not supported' && (r.set === 'house' || (isOwn(S.channel) && r.set === OWNK + (form === 'long' ? '-longform' : '-shorts'))) && (r.form === 'any' || r.form === (form === 'long' ? 'longform' : 'shorts')); };
// the rule a measure reports under: its own id where it applies, else a ground addition made from it (which applies to every channel)
const groundOf = (id, form) => SET.ground.find(g => (g.origIds || []).includes(id) && g.label !== 'Not supported' && (g.form === 'any' || g.form === (form === 'long' ? 'longform' : 'shorts')));
const sharedOf = (id, form) => sharedTo(S.channel).find(s => (s.origIds || []).includes(id) && s.label !== 'Not supported' && (s.form === 'any' || s.form === (form === 'long' ? 'longform' : 'shorts')));
const ruleFor = (id, form) => ruleOn(id, form) ? id : (groundOf(id, form) || sharedOf(id, form) || {}).id || '';
const effMin = q => cutPart(q) ? 0 : hasText(q.id) ? wordsOf(DRAFT[q.id].t) / wpm() : q.m;
// a part of a long-form script: [{rule, detail}]
function measureLong(p){
  const eng = curLang() === 'English', Lv = live(), i = Lv.indexOf(p), text = textOf(DRAFT[p.id].t), words = nW(text), found = [];
  const add = (id, d) => { const rid = d && ruleFor(id, 'long'); if (rid) found.push({rule:rid, detail:d}); };
  const M = measureText(text, eng); Object.keys(M).forEach(id => add(id, M[id]));
  const tgt = Math.round(p.m * wpm() / 10) * 10, num = p.sp || p.edge ? '' : ' ' + numOf(p);
  const pname = p.sp ? 'The sponsor read' : p.edge ? `"${p.name}"` : 'Part' + num;
  if (p.sp){
    if (isOwn(S.channel) && tgt && words > tgt * 1.15) add('AL-STR-05', `${pname} is ${words} words (about ${Math.round(words / S.pace)} s); the time set for it in Structure is about ${Math.round(p.m * 60)} s`);
    const before = Lv.slice(0, i).reduce((a, q) => a + effMin(q), 0), total = Lv.reduce((a, q) => a + effMin(q), 0), at = total ? before / total : 0;
    if (i === 0 || i === Lv.length - 1 || at < 0.1 || at > 0.9) add('H-STR-05', `The read sits ${Math.round(at * 100)}% into the video; a cliffhanger in the middle holds better than the very start or end`);
    const lastEdge = Lv.map((q, k) => q.edge ? k : -1).filter(k => k >= 0).pop();
    if (lastEdge !== undefined && lastEdge < i) add('H-STR-06', 'The read comes after the close');
  } else {
    if (tgt && (words > tgt * 1.25 || words < tgt * 0.5)) add('H-BRIEF-04', `${pname} is ${words} words; target about ${tgt}`);
    if (i === 0 && p.edge){ const total = Lv.reduce((a, q) => a + effMin(q), 0), at = total ? effMin(p) / total : 0; if (at > 0.1) add('AL-STR-01', `The title card lands ${Math.round(at * 100)}% in; about 8% is usual, and within the first tenth`); }
    const mid = Lv.filter(q => !q.sp && !q.edge).map(effMin);
    if (mid.length >= 3 && !p.edge && (Math.max(...mid) - Math.min(...mid)) / Math.max(...mid) <= 0.15) add('H-STR-07', `All ${mid.length} parts run within 15% of each other (${mid.map(x => Math.round(x * wpm())).join(', ')} words)`);
  }
  return found;
}
// one platform's copy of a Short
function measureShort(plat){
  const P = SS[plat], eng = curLang() === 'English', ord = order(P), T = k => plain(ptext(plat, k)).trim(), found = [];
  const add = (id, d, part) => { const rid = d && ruleFor(id, 'short'); if (rid) found.push({rule:rid, detail:d, part:ord.includes(part) ? part : 'body'}); };
  const spoken = ord.filter(k => !isTextKey(k)).map(T).filter(Boolean).join(' '), total = nW(spoken);
  const M = measureText(spoken, eng); Object.keys(M).forEach(id => { if (id !== 'AL-WR-04') add(id, M[id], 'body'); });
  const tgt = Math.round(S.sTarget * S.pace / 5) * 5;
  if (tgt && total > tgt * 1.2) add('AS-BRIEF-03', `The Short is ${total} words (about ${Math.round(total / S.pace)} s); target ${S.sTarget} s, about ${tgt} words`, 'body');
  ord.filter(isTextKey).forEach(k => { const tx = T(k); if (tx && nW(tx) > 6) add('H-SH-08', `The text hook is ${nW(tx)} words; about 6 is the most a glance reads`, k); });
  // asks, market totals, decide-questions, pointing elsewhere and hook openers are judged by Claude in the script's language (decision 58)
  return plat === 'ig' && RULES ? found.filter(f => !igReplaced(RULES).has(f.rule)) : found;
}
// measured checks Claude can fix: the flagged sentences become the check's quote, and Suggest a fix asks the engine for checked options
const FIXABLE = new Set(['H-WD-01', 'H-WD-02', 'H-WR-04']);
const measuredCheck = m => { const r = ruleById(m.rule); return {t:r.title, why:r.why, here:m.detail, tag:r.label, ev:(ruleTip(r) || '') + ' Measured in the page, not by Claude.', quote:'', find:'', now:'', rule:m.rule, measured:1}; };


/* ---------- facts: every checkable claim the checks found; researched in the chat, the verdicts pasted back ---------- */
// a false or partly verdict marks the claim red in the script; true clears the mark
function syncFactMarks(){
  const verdict = f => SpineExport.statusOf(f) === 'false' ? 'This fact is false' : 'This fact is only partly true';
  Object.keys(DRAFT).forEach(id => { const d = DRAFT[id]; d.checks = (d.checks || []).filter(c => !c.factId);
    FACTS.filter(f => f.part == id && !f.plat && SpineFinal.factState(f.id).needsFix).forEach(f => d.checks.push({k:String(nextK++), c:'r', t:verdict(f), why:f.note || 'Checked against its sources.',
      here:f.note || '', tag:'Fact', ev:'', quote:f.quote, now:'', fact:1, rule:'', factId:f.id})); });
  ['yt', 'ig'].forEach(p => { CHECKS[p] = CHECKS[p].filter(c => !c.factId);
    FACTS.filter(f => f.plat === p && SpineFinal.factState(f.id).needsFix).forEach(f => CHECKS[p].push({id:p[0] + nextK++, part:f.part, find:f.quote, t:verdict(f), why:f.note || 'Checked against its sources.',
      here:f.note || '', now:'', tag:'Fact', ev:'', rule:'', fact:1, factId:f.id})); });
}
const factWhere = f => { if (f.part === 'brief') return 'Brief · research'; if (f.plat){ const p = SS[f.plat]; return PLAT[f.plat].short + ' · ' + partName(f.part, p && p.hooks.length > 1); }
  const p = PARTS.find(x => x.id === f.part); return p ? (numOf(p) ? 'Part ' + numOf(p) : p.name) : ''; };
/* ---------- shorts: one Script stage holding the text hook, the hook(s) each with its lock-in, then body, turn, close ---------- */
// One copy per platform. YouTube takes one hook; Instagram can take several, each going out as its own trial reel with its own lock-in.
// Checks are numbered to the marks in that platform's script. Instagram's use its own rules, then the Shorts rules they don't replace.
const plats = () => ['yt', 'ig'].filter(k => S.plat.has(k));
const plain = h => String(h || '').replace(/<[^>]+>/g, '');
// a part's text on one platform; parts are text, h<n>, l<n> (n = the hook's index), opening (before a hook is picked), body, turn, close
function ptext(p, key){
  const P = SS[p];
  if (p === 'ig' && key === 'text') return P.hooks.length ? ptext(p, 't' + P.hooks[0]) : '';   // Instagram: the first trial reel's
  if (key in P.edit) return P.edit[key];
  if (key === 'text') return (TEXTS[p][P.text] || {}).t || '';
  if (/^t\d+$/.test(key)){ const i = +key.slice(1), o = P.text && typeof P.text === 'object' ? P.text[i] : -1; return ((TEXTS[p][i] || [])[o] || {}).t || ''; }
  if (key[0] === 'h') return (HOOKS[p][+key.slice(1)] || {}).l || '';
  if (key[0] === 'l') return (HOOKS[p][+key.slice(1)] || {}).lock || '';
  return BASE[key] || '';
}
// Instagram's text hooks belong to its trial reels (t<hook>); YouTube's one is 'text'
const order = P => [...(P === SS.ig ? [] : ['text']), ...(P.hooks.length ? P.hooks.flatMap(i => P === SS.ig ? ['t' + i, 'h' + i, 'l' + i] : ['h' + i, 'l' + i]) : ['opening']), 'body', 'turn', 'close'];
const isTextKey = k => k === 'text' || /^t\d+$/.test(k);
// position keys, as the parts list and the script show them: h1/l1 is the first picked hook, h2/l2 the second
const posKey = (P, key) => /^[hlt]\d/.test(key) ? key[0] + (P.hooks.indexOf(+key.slice(1)) + 1) : key;
const KEY_RANK = k => k === 'text' ? 0 : /^[thl]\d/.test(k) ? 1 + 3 * (+k.slice(1) - 1) + 'thl'.indexOf(k[0]) : 900 + ['opening', 'body', 'turn', 'close'].indexOf(k);
// a check shows while its words are still in the part (or, with no words, while its part is)
function activeChecks(p){ const P = SS[p], ord = order(P);
  return CHECKS[p].filter(c => ord.includes(c.part) && (P.done[c.id] || !c.find || ptext(p, c.part).includes(c.find))).sort((a, b) => ord.indexOf(a.part) - ord.indexOf(b.part)); }
const openIn = (p, key) => activeChecks(p).filter(c => c.part === key && !SS[p].done[c.id]).length;
function partName(key, many){
  if (key === 'text') return 'Text hook';
  if (/^t\d/.test(key)) return many ? 'Text hook ' + key.slice(1) : 'Text hook';
  if (key[0] === 'h') return many ? 'Hook ' + key.slice(1) : 'Hook';
  if (key[0] === 'l') return many ? 'Lock-in ' + key.slice(1) : 'Lock-in';
  return key[0].toUpperCase() + key.slice(1);
}
const marked = (p, key) => SpineWrite.markShort(p, key);
const spoken = (p, P) => [...(P.hooks.length ? [ptext(p, 'h' + P.hooks[0]), ptext(p, 'l' + P.hooks[0])] : [ptext(p, 'opening')]), ptext(p, 'body'), ptext(p, 'turn'), ptext(p, 'close')];
const hasScript = () => !!(BASE.body || BASE.opening);
const edt = (p, key, cls = '') => `<div class="text ${cls}" contenteditable="true" data-sp="${p}" data-sk="${key}">${marked(p, key)}</div>`;
function shortCol(p, both){
  const P = SS[p], many = P.hooks.length > 1, ig = p === 'ig';
  const wds = spoken(p, P).map(plain).join(' ').split(/\s+/).filter(Boolean).length, secs = Math.round(wds / S.pace);
  const sec = (key, label, body, extra = '') => `<div class="sec ${posKey(P, key) === SS.sel ? 'sel' : ''}" data-pk="${posKey(P, key)}"><div class="sh"><b>${label}</b>${extra}</div>${body}</div>`;
  const vis = HOOKS[p].slice(0, hooksShown[p]), left = vis.filter((_, i) => !hdis.has(p + ':' + i)).length;
  const opts = vis.map((h, i) => { if (hdis.has(p + ':' + i)) return ''; const on = P.hooks.includes(i);
    return `<div class="hrow"><button class="hopt ${on ? 'on' : ''}" data-hpick="${p}:${i}" role="${ig ? 'checkbox' : 'radio'}" aria-checked="${on}"><span class="hbox ${ig ? '' : 'round'}" aria-hidden="true">${on && ig ? '<svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.5 3.6"/></svg>' : ''}</span><span><span class="ln">${esc(h.l)}</span><span class="w">${esc(h.why)} ${h.tag ? `<span class="tag">${esc(h.tag)}</span>` : ''}</span></span></button>${left > 1 ? xbtn(`data-hdis="${p}:${i}"`, 'Remove this hook') : ''}</div>`; }).join('');
  // text hook options (C6 chips): YouTube's one set in its own box under Hooks; on Instagram each trial reel's own set inside its group
  const txList = i => ig ? (TEXTS.ig[i] || []) : TEXTS[p], txKey = i => ig ? 't' + i : 'text', tdk = (i, k) => ig ? `${p}:${i}:${k}` : `${p}:${k}`;
  const txOn = i => ig ? (P.text && typeof P.text === 'object' && P.text[i] != null ? P.text[i] : -1) : P.text;
  const txChips = i => { const L = txList(i), left = L.filter((_, k) => !tdis.has(tdk(i, k))).length, ed = txKey(i) in P.edit;
    return L.length ? `<div class="tchips">${L.map((x, k) => tdis.has(tdk(i, k)) ? '' : `<span class="tchip"><button class="chip ${txOn(i) === k && !ed ? 'on' : ''}" aria-pressed="${txOn(i) === k && !ed}" data-tx="${tdk(i, k)}" data-tip="${esc(x.why)}">${esc(x.t)}</button>${left > 1 ? xbtn(`data-tdis="${tdk(i, k)}"`, 'Remove this text hook') : ''}</span>`).join('')}</div>` : ''; };
  const txBtn = i => btnWork(ig ? `tx${p}-${i}` : 'tx' + p, `<button class="btn sm ${txList(i).length ? '' : 'primary'}" data-stext="${ig ? p + ':' + i : p}" ${ig || P.hooks.length ? '' : 'disabled data-tip="Pick a hook first"'}>${ico('spark')}${txList(i).length ? 'Suggest more' : 'Suggest text hooks'}</button>`);
  const txLine = i => sec(txKey(i), partName(posKey(P, txKey(i)), many) + ' · on screen', ptext(p, txKey(i)) || txKey(i) in P.edit ? edt(p, txKey(i), 'tht') : '<div class="empty">No text hook picked.</div>');
  const ytText = ig ? '' : `<div class="hopts txopts"><div class="hh"><b>Text hook · on screen</b>${TEXTS[p].length ? '<span>Pick one. Click it again to unpick.</span>' : ''}</div>${txChips(0)}${TEXTS[p].length ? '' : '<div class="empty" style="padding:4px 8px">No text hooks yet. Claude suggests them for the picked hook.</div>'}<div class="acts">${txBtn()}</div></div>`;
  const lockBody = i => { const k = `li-${p}-${i}`;
    return working(k) || (JOBS[k] && JOBS[k].err) ? btnWork(k, '') : ptext(p, 'l' + i) ? edt(p, 'l' + i)
      : `<div class="empty">No lock-in yet.</div><div class="acts" style="margin-top:var(--s2)">${btnWork(k, `<button class="btn sm" data-lockin="${p}:${i}">${ico('spark')}Write the lock-in</button>`)}</div>`; };
  return `<div class="scol"><div class="colh">${both ? `${ico(p)}<b>${PLAT[p].name}</b>${ig && DEMO ? `<span class="tag" tabindex="0" data-tip="Its checks are samples, shown only in the sample">Sample</span>` : ''}` : ''}<span class="cm"><b>${wds}</b> words · <b>${secs} s</b> of <span class="sTarget">${S.sTarget} s</span>${many ? ' a version' : ''}</span></div>` +
    `<div class="hopts"><div class="hh"><b>Hooks</b>${vis.length ? `<span>${ig ? 'Tick one or more. Each goes out as its own trial reel, with its own lock-in.' : 'Pick one.'}</span>` : ''}</div>${opts}${vis.length ? '' : '<div class="empty" style="padding:4px 8px">No hooks yet. Claude suggests them from the script.</div>'}
      ${btnWork('hk' + p, `<button class="btn sm ${vis.length ? '' : 'primary'}" data-hmore="${p}">${ico('spark')}${vis.length ? 'Suggest more hooks' : 'Suggest hooks'}</button>`)}</div>` + ytText +
    (P.hooks.length ? P.hooks.map((i, n) => `<div class="hgroup">${many ? `<div class="hgl">Trial reel ${n + 1}</div>` : ''}` +
      (ig ? `<div class="txin"><div class="hh"><b>Text hook options</b></div>${txChips(i)}<div class="acts">${txBtn(i)}</div></div>` : '') + txLine(i) +
      sec('h' + i, partName('h' + (n + 1), many) + ' · 0–3 s', edt(p, 'h' + i)) +
      sec('l' + i, partName('l' + (n + 1), many) + ' · 3–10 s', lockBody(i), '<span>Written for this hook</span>') + '</div>').join('')
      : (ig ? '' : txLine()) + sec('opening', 'Opening · 0–10 s', edt(p, 'opening'), '<span>Until a hook is picked</span>')) +
    [['body', 'Body · 10–40 s'], ['turn', 'Turn · 40–48 s'], ['close', 'Close · 48–54 s']].map(([k, l]) => sec(k, l, edt(p, k))).join('') + '</div>';
}
function drawShorts(){
  const P = plats(), both = P.length > 1;
  const ssw = $('#ssWork'), was = ssw.classList.contains('both'); ssw.classList.toggle('both', both);
  if (was !== both) ssw.dataset.panel = panelNarrow(ssw) ? 'hidden' : 'shown';
  $$('#ssWork .pt-slot').forEach(x => x.innerHTML = platToggle(true));
  $$('#ssWork .job-slot').forEach(x => { x.hidden = !START.job; if (START.job) jobTabs(x); });
  const nx = $('#ssCols').nextElementSibling;
  if (!hasScript()){
    $('#ssParts').innerHTML = ''; $('#ssSel').innerHTML = ''; $('#ssCols').classList.remove('two'); nx.innerHTML = '';
    $('#ssCols').innerHTML = `<div class="card hempty">${JOBS.ss ? workHTML('ss', 'inline') : `<b>No script yet</b><span class="muted">Claude drafts the base script from the brief: an opening, the body, the turn and the close, about ${S.sTarget} s long. Hooks come next.</span><div class="acts"><button class="btn primary" data-sscript>${ico('spark','i')}Draft the script</button></div>`}</div>`;
    SpineWrite.drawShortsRail();
    return;
  }
  // parts list: position keys, one status per platform
  const maxH = Math.max(...P.map(p => SS[p].hooks.length)), many = maxH > 1;
  const keys = [...new Set(P.flatMap(p => order(SS[p]).map(k => posKey(SS[p], k))))].sort((a, b) => KEY_RANK(a) - KEY_RANK(b));
  if (!keys.includes(SS.sel)) SS.sel = keys[1];
  $('#ssSel').innerHTML = keys.map(k => `<option value="${k}" ${k === SS.sel ? 'selected' : ''}>${partName(k, many)}</option>`).join('');
  $('#ssParts').innerHTML = '<div class="label">Parts</div>' + keys.map(k => {
    const st = P.map(p => { const Q = SS[p], key = order(Q).find(x => posKey(Q, x) === k);
      if (!key) return `<span class="pst st empty">${both ? ico(p) : ''}—</span>`;
      if (!ptext(p, key)) return `<span class="pst st empty">${both ? ico(p) : ''}Empty</span>`;
      const n = openIn(p, key); return `<span class="pst st ${n ? 'open' : 'ok'}">${both ? ico(p) : ''}${n ? n + ' open' : 'Ready'}</span>`; }).join('');
    return `<button class="part ${both ? 'two' : ''} ${k === SS.sel ? 'on' : ''}" data-spart="${k}"><span>${partName(k, many)}</span><span class="psts">${st}</span></button>`;
  }).join('');
  $('#ssCols').innerHTML = (JOBS.ss ? workHTML('ss', 'inline') : '') + P.map(p => shortCol(p, both)).join('');
  $('#ssCols').classList.toggle('two', both && !JOBS.ss);
  nx.innerHTML = `${JOBS.ss ? '' : `<button class="btn" data-sscript>${ico('refresh')}Draft the script again</button>`}<button class="btn primary" data-go="final">Final${ico('arrow', 'i')}</button>`;
  SpineWrite.drawShortsRail();
}
const scriptFor = p => ({opening:ptext(p, 'opening'), body:ptext(p, 'body'), turn:ptext(p, 'turn'), close:ptext(p, 'close')});
const hookOf = (p, i) => ({l:ptext(p, 'h' + i), why:(HOOKS[p][i] || {}).why || '', tag:(HOOKS[p][i] || {}).tag || ''});
function draftShort(){
  run('ss', 'Drafting the script…', async o => SHORT().script({brief:briefFor(), targetSec:S.sTarget, pace:S.pace, channel:chan(), rules:await rulesFor(SHORT_STAGES), ...o}), drawShorts, r => {
    if (!r || !(r.body || r.opening)) throw Object.assign(new Error('Claude\'s answer came back empty. Try again.'), {code:'bad_json'});
    const before = snapAll();
    reset(BASE, {opening:r.opening || '', body:r.body || '', turn:r.turn || '', close:r.close || '', notes:r.notes || []});
    ['yt', 'ig'].forEach(p => { const P = SS[p]; Object.keys(P.edit).filter(k => !/^[hl]\d|^text$/.test(k)).forEach(k => { delete P.edit[k]; delete P.fresh[k]; }); HOOKS[p].forEach(h => h.lock = ''); });
    pushUndo('Script drafted', before);
  });
}
function suggestHooks(p){
  if (hooksShown[p] < HOOKS[p].length){ hooksShown[p] = Math.min(HOOKS[p].length, hooksShown[p] + 2); drawShorts(); return; }
  const more = HOOKS[p].length > 0;
  run('hk' + p, more ? 'Suggesting more hooks…' : 'Suggesting hooks…', async o => SHORT().hooks({brief:briefFor(), script:scriptFor(p), platform:p, pace:S.pace, count:more ? 2 : 3, avoid:HOOKS[p].map(h => h.l), channel:chan(), rules:await rulesFor(SHORT_STAGES, {plat:p}), ...o}), drawShorts, r => {
    const before = snapAll();
    (r || []).forEach(h => { if (h && h.l) HOOKS[p].push({l:h.l, why:h.why || '', tag:h.tag || '', lock:''}); });
    hooksShown[p] = HOOKS[p].length; pushUndo(more ? 'More hooks' : 'Hooks suggested', before);
  });
}
function lockInCall(p, i){
  run(`li-${p}-${i}`, 'Writing the lock-in…', async o => SHORT().lockIn({brief:briefFor(), script:scriptFor(p), hook:hookOf(p, i), platform:p, job:JOBS_TXT[BRIEF.job] || '', pace:S.pace, channel:chan(), rules:await rulesFor(SHORT_STAGES, {plat:p}), ...o}), drawShorts, r => {
    if (!r || !r.text) throw Object.assign(new Error('Claude\'s answer came back empty. Try again.'), {code:'bad_json'});
    HOOKS[p][i].lock = r.text; delete SS[p].edit['l' + i]; delete SS[p].fresh['l' + i];
  });
}
function textHooksCall(p, i){
  const P = SS[p], ig = p === 'ig', hi = ig ? i : P.hooks[0], key = ig ? `tx${p}-${i}` : 'tx' + p; if (hi == null || !HOOKS[p][hi]) return;
  run(key, 'Suggesting text hooks…', async o => SHORT().textHooks({script:scriptFor(p), hook:hookOf(p, hi), platform:p, count:3, channel:chan(), rules:await rulesFor('texthook', {plat:p}), ...o}), drawShorts, r => {
    const before = snapAll(), got = (r || []).filter(x => x && x.t).map(x => ({t:x.t, why:x.why || ''}));
    if (!got.length) throw Object.assign(new Error('No text hooks came back this time. Try again.'), {code:'bad_json'});
    if (ig){ const L = TEXTS.ig[i] = TEXTS.ig[i] || []; L.push(...got); if (!P.text || typeof P.text !== 'object') P.text = {}; if (!(P.text[i] >= 0) && !(('t' + i) in P.edit)) P.text[i] = L.length - got.length; }
    else { const n0 = TEXTS[p].length; TEXTS[p].push(...got); if (!(P.text >= 0) && !('text' in P.edit)) P.text = n0; }
    pushUndo('Text hooks suggested' + (ig ? ` (trial reel ${P.hooks.indexOf(i) + 1})` : ''), before);
  });
}
$('#ssSel').onchange = e => { SS.sel = e.target.value; drawShorts(); $(`#ssCols [data-pk="${SS.sel}"]`)?.scrollIntoView({block:'start'}); };
// typing in a Short's part keeps that platform's own copy (marks and numbers left out)
$('#ssCols').addEventListener('input', e => { const t = e.target.closest('[data-sk]'); if (!t) return;
  const c = t.cloneNode(true); c.querySelectorAll('sup').forEach(s => s.remove()); const v = c.textContent, P = SS[t.dataset.sp], k = t.dataset.sk;
  delete P.fresh[k]; P.edit[k] = v; });
document.addEventListener('click', e => {
  if (e.target.closest('[data-sscript]')){ draftShort(); return; }
  const stx = e.target.closest('[data-stext]'); if (stx){ const [p, i] = stx.dataset.stext.split(':'); textHooksCall(p, i == null ? undefined : +i); return; }
  const li = e.target.closest('[data-lockin]'); if (li){ const [p, i] = li.dataset.lockin.split(':'); lockInCall(p, +i); return; }
  const hd = e.target.closest('[data-hdis]');
  if (hd){ const [p, i] = hd.dataset.hdis.split(':'); hdis.add(hd.dataset.hdis); SS[p].hooks = SS[p].hooks.filter(x => x !== +i);
    if (/^[hl]/.test(SS.sel)) SS.sel = 'text'; drawShorts(); return; }
  const tdx = e.target.closest('[data-tdis]');
  if (tdx){ const a = tdx.dataset.tdis.split(':'), p = a[0], P = SS[p]; tdis.add(tdx.dataset.tdis);
    if (p === 'ig'){ const i = +a[1], k = +a[2]; if (P.text && P.text[i] === k){ P.text[i] = (TEXTS.ig[i] || []).findIndex((_, m) => !tdis.has(`ig:${i}:${m}`)); delete P.edit['t' + i]; delete P.fresh['t' + i]; } }
    else if (P.text === +a[1]){ P.text = TEXTS[p].findIndex((_, k) => !tdis.has(p + ':' + k)); delete P.edit.text; delete P.fresh.text; }
    drawShorts(); return; }
  const h = e.target.closest('[data-hpick]');
  if (h){ const [p, i] = h.dataset.hpick.split(':'), P = SS[p], n = +i;
    if (p === 'yt') P.hooks = P.hooks[0] === n ? [] : [n];   // note 44: clicking the picked hook unpicks it
    else if (P.hooks.includes(n)) P.hooks = P.hooks.filter(x => x !== n);
    else P.hooks = [...P.hooks, n].sort((x, y) => x - y);
    drawShorts();
    P.hooks.forEach(k => { if (!ptext(p, 'l' + k) && !JOBS[`li-${p}-${k}`]) lockInCall(p, k);   // a new trial reel asks for its lock-in and its text hooks together
      if (p === 'ig' && !(TEXTS.ig[k] || []).length && !JOBS[`txig-${k}`]) textHooksCall('ig', k); });
    return; }
  const hm = e.target.closest('[data-hmore]'); if (hm){ suggestHooks(hm.dataset.hmore); return; }
  const t = e.target.closest('[data-tx]'); if (t){ const a = t.dataset.tx.split(':'), p = a[0], P = SS[p];   // note 44: the picked one unpicks
    if (p === 'ig'){ const i = +a[1], k = +a[2]; if (!P.text || typeof P.text !== 'object') P.text = {}; P.text[i] = P.text[i] === k && !(('t' + i) in P.edit) ? -1 : k; delete P.edit['t' + i]; delete P.fresh['t' + i]; }
    else { const k = +a[1]; P.text = P.text === k && !('text' in P.edit) ? -1 : k; delete P.edit.text; delete P.fresh.text; }
    drawShorts(); return; }
  const b = e.target.closest('#ssParts [data-spart]');
  if (b){ SS.sel = b.dataset.spart; drawShorts(); const x = $(`#ssCols [data-pk="${SS.sel}"]`); if (x){ x.scrollIntoView({block:'nearest'}); x.querySelector('.text')?.focus(); } return; }
  const s = e.target.closest('#ssCols [data-pk]');
  if (s && s.dataset.pk !== SS.sel){ SS.sel = s.dataset.pk;
    $$('#ssCols .sec').forEach(x => x.classList.toggle('sel', x.dataset.pk === SS.sel));
    $$('#ssParts .part').forEach(x => x.classList.toggle('on', x.dataset.spart === SS.sel)); }
});

