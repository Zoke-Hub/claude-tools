/* Spine page, review and videos: things to look at (attention marks, To review), learning from new videos (posted link, day 7 and day 28 curves) and the toast. */
let toastT;
/* ---------- things to look at: marked on the profile button, the menu's Settings, the Settings section and the item itself ---------- */
const sampleDone = new Set();
let REVIEW = [];
/* learning from new videos: a script's posted link, then its day 7 and day 28 curves, answered in the chat and pasted back */
const DAY = 864e5, DROP_MIN = 8;   // a drop counts from 8 points of the audience
const KINDS = {opening:'opening', middle:'middle', sponsor:'sponsor read', turn:'turn', ending:'ending'};
const scriptsOf = () => DEMO ? [] : LIST.filter(d => d.channel === S.channel && d.id).sort((a, b) => (b.updated || 0) - (a.updated || 0));
const vidOf = d => (DOC && DOC.id === d.id && !DEMO ? VID : d.data && d.data.vid) || null;
const vidDay = v => Math.floor((Date.now() - v.at) / DAY);
const dueDay = v => !v || !v.link ? 0 : vidDay(v) >= 7 && !v.d7 ? 7 : vidDay(v) >= 28 && !v.d28 ? 28 : 0;
const dueVids = () => scriptsOf().filter(d => dueDay(vidOf(d))).length;
const secs = t => { const m = String(t).trim().match(/^(?:(\d+):)?(\d+):(\d{2})$|^(\d+)$/); return !m ? NaN : m[4] != null ? +m[4] : (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3]; };
const clock = x => Math.floor(x / 60) + ':' + String(Math.round(x % 60)).padStart(2, '0');
// a saved script's parts with where each starts, in seconds: [{name, start, kind}]
function partsOfDoc(d){
  const x = d.data || {}, pace = SET.pace, out = [];
  if (d.form !== 'short'){
    let t = 0; const L = (x.parts || []).filter(p => !p.sp || (x.S && x.S.sponsor));
    L.forEach((p, i) => { out.push({name:p.name, start:t, kind:p.sp ? 'sponsor' : i === 0 ? 'opening' : i === L.length - 1 ? 'ending' : 'middle'});
      if (!(p.sp && x.S && x.S.spMode === 'cut')) t += (p.m || 0) * 60; });
    return out;
  }
  const P = x.ss && x.ss.yt && x.ss.yt.hooks.length ? x.ss.yt : null, h = P ? (x.hooks.yt[P.hooks[0]] || {}) : null, B = x.base || {};
  const words = t => String(t || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  let t = 0; [['Hook', 'opening', h ? (h.l || '') + ' ' + (h.lock || '') : B.opening], ['Body', 'middle', B.body], ['Turn', 'turn', B.turn], ['Close', 'ending', B.close]].forEach(([name, kind, tx]) => { out.push({name, start:t, kind}); t += words(tx) / pace; });
  return out;
}
const curveTpl = (id, day) => [`SPINE-CURVE-RESULT v1 ${id} day ${day}`, 'AVG | <average percentage viewed>', 'DROP | <m:ss into the video> | <points of the audience lost around it> | <part name>', '...', 'END'];
const curveParts = d => [`The script "${d.title || 'Untitled script'}" (${d.form === 'short' ? 'Short' : 'long-form'}), its parts in order, with where each starts:`, ...partsOfDoc(d).map(p => `- ${p.name}: from ${clock(p.start)}`)];
const curveAsk = (what, when) => `Please pull ${what} audience retention curve through the Claude in Chrome extension (YouTube Studio, signed in, read only), as it stands ${when} after posting. Find where viewers left, and set each big drop against the script's parts listed below. Answer with`;
function curveRequest(d, day){
  const v = vidOf(d);
  return [`SPINE-CURVE v1 ${d.id} ${v.link} day ${day}`, '', curveAsk('this video\'s', day + ' days') + ' this block and nothing else:', ...curveTpl(d.id, day), '', ...curveParts(d)].join('\n');
}
// one request for every linked script that is due
const dueList = () => scriptsOf().map(d => [d, dueDay(vidOf(d))]).filter(x => x[1]);
function curvesRequest(list){
  return ['SPINE-CURVES v1', ...list.map(([d, day]) => `${d.id} ${vidOf(d).link} day ${day}`), 'END', '',
    curveAsk('each video\'s', '7 or 28 days, as its line says') + ' one block per video, in this form, and nothing else:', ...curveTpl('<id of the script>', '<7 or 28>'), '',
    ...list.flatMap(([d, day]) => [`For ${d.id}, day ${day}:`, ...curveParts(d), ''])].join('\n').trim();
}
// reads the SPINE-CURVE-RESULT block: {id, day, avg, drops:[{t, lost, part}]} or null
function parseCurve(text){
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.replace(/^[\s>*`-]+|[\s`]+$/g, ''));
  const a = lines.findIndex(l => /^SPINE-CURVE-RESULT v1\s+\S+\s+day\s+(7|28)$/i.test(l)); if (a < 0) return null;
  const h = lines[a].match(/v1\s+(\S+)\s+day\s+(7|28)/i), r = {id:h[1], day:+h[2], avg:null, drops:[]};
  for (const l of lines.slice(a + 1)){
    if (/^END$/i.test(l)) break;
    const c = l.split('|').map(x => x.trim());
    if (/^AVG$/i.test(c[0])){ const n = parseFloat(c[1]); if (!isNaN(n)) r.avg = n; }
    else if (/^DROP$/i.test(c[0])){ const t = secs(c[1]), lost = parseFloat(c[2]); if (!isNaN(t) && !isNaN(lost)) r.drops.push({t, lost, part:c[3] || ''}); }
  }
  return r;
}
// every SPINE-CURVE-RESULT block in a pasted answer
function parseCurves(text){
  const lines = String(text || '').replace(/\r/g, '').split('\n'), at = [];
  lines.forEach((l, i) => { if (/^SPINE-CURVE-RESULT v1\s+\S+\s+day\s+(7|28)$/i.test(l.replace(/^[\s>*`-]+|[\s`]+$/g, ''))) at.push(i); });
  return at.map((a, n) => parseCurve(lines.slice(a, at[n + 1]).join('\n'))).filter(Boolean);
}
// files one result on its script: {ok, msg}
function storeCurve(r){
  const d = LIST.find(x => x.id === r.id);
  if (!d || !(vidOf(d) || {}).link) return {ok:false, msg:'a result for a script that isn\'t linked here (' + r.id + ')'};
  const parts = partsOfDoc(d), kindAt = t => (parts.filter(p => p.start <= t).pop() || parts[0] || {}).kind || 'middle';
  setVid(d.id, v => { v['d' + r.day] = {at:Date.now(), avg:r.avg, drops:r.drops.map(x => ({t:x.t, lost:x.lost, part:x.part, kind:kindAt(x.t)}))}; });
  return {ok:true, msg:`Day ${r.day} stored for "${d.title || 'Untitled script'}": ${r.drops.length} drop${r.drops.length === 1 ? '' : 's'}.`};
}
// changes the video info of a saved script: the open one through its live state, any other through its saved copy
function setVid(id, fn){
  if (DOC && DOC.id === id && !DEMO){ fn(VID); saveNow(); return true; }
  const d = LIST.find(x => x.id === id); if (!d) return false;
  d.data = d.data || {}; d.data.vid = {...blankVid(), ...d.data.vid}; fn(d.data.vid);
  if (SAVING) CS.store.putScript(d).catch(e => notice('Not saved: ' + plainErr(e))); return true;
}
// a repeated pattern (the same part kind losing 8 points or more, in day 7 / day 28 results of two or more scripts of one form) becomes a proposed rule change
function proposals(){
  const tally = {};
  scriptsOf().forEach(d => { const v = vidOf(d); if (!v) return;
    ['d7', 'd28'].forEach(k => { if (!v[k]) return; new Set(v[k].drops.filter(x => x.lost >= DROP_MIN).map(x => x.kind)).forEach(kind => { const key = (d.form === 'short' ? 'short' : 'long') + '-' + kind; (tally[key] = tally[key] || []).push(d.id); }); }); });
  return Object.entries(tally).map(([key, ids]) => [key, [...new Set(ids)]]).filter(([, ids]) => ids.length >= 2).map(([key, ids]) => { const sh = key.startsWith('short'), kind = key.split('-')[1], n = ids.length;
    return {id:'p-' + key, set:OWNK + (sh ? '-shorts' : '-longform'), setName:OWN.name + (sh ? ' Shorts' : ' long-form'), title:`Viewers keep leaving at the ${KINDS[kind]}`, from:'No rule', to:'Lead',
      why:`${n} scripts each lost ${DROP_MIN} points or more of the audience at the ${KINDS[kind]} in a checked result. Propose a Lead rule on how to write it.`}; });
}
// a channel reviews only its own proposals: the built-in one's from its curves, an added or learned channel's from what Spine learned for it
const reviewItems = () => DEMO ? SAMPLE.review.filter(r => !sampleDone.has(r.id)) : (isOwn(S.channel) ? proposals().filter(p => !SET.rv[p.id]) : []).concat(SpineLearn.reviewItems(S.channel), trainReview());
function reviewHTML(){
  REVIEW = reviewItems();
  const ap = DEMO ? [] : SET.apply;
  return (REVIEW.length ? `<div class="card sgroup rvcard"><div class="srowx"><div class="lbl"><b><span class="adot"></span>To review</b><span>${isLearnedCh(S.channel) ? `What ${esc(CHANNELS[S.channel])}'s videos suggest. Nothing is used until you approve it.` : 'What new videos and training files suggest. Nothing changes until you approve it.'}</span></div>${DEMO ? '<span class="tag" tabindex="0" data-tip="Sample items, shown only in the sample">Sample</span>' : ''}</div>` +
    REVIEW.map(r => r.trainHTML ? `<div class="rvrow"><div class="rvt"><b>Editing</b><span class="muted">${esc(r.setName)}</span></div>${r.trainHTML}
      <div class="acts"><button class="btn primary sm" data-trrsave="${r.id}">${ico('check')}Save</button><button class="btn sm" data-trrcancel>Cancel</button></div></div>` : r.editHTML ? `<div class="rvrow"><div class="rvt"><b>Editing</b><span class="muted">${esc(r.setName)}</span></div>${r.editHTML}
      <div class="acts"><button class="btn primary sm" data-lrvsave="${r.id}">${ico('check')}Save</button><button class="btn sm" data-lrvcancel="${r.id}">Cancel</button></div></div>`
      : `<div class="rvrow"><div class="rvt"><b>${esc(r.title)}</b><span class="muted">${esc(r.setName)}</span></div>
      <div class="rvch"><span class="tag">${esc(r.from)}</span>${ico('arrow')}<span class="tag ${r.to === 'Tested' ? 'tested' : ''}" ${r.to === 'Pattern' ? `data-tip="${esc(ruleTip({label:'Pattern', set:r.set}))}" tabindex="0"` : ''}>${esc(r.to === 'Not supported' ? 'Craft note' : r.to)}</span></div>
      <div class="rd">${esc(r.why)}</div>${r.more || ''}
      <div class="acts"><button class="btn primary sm" data-rv="${r.id}:ok">${ico('check')}Approve</button>${r.tedit ? `<button class="btn sm" data-trredit="${r.id}">${ico('pen')}Edit</button>` : ''}${r.edit ? `<button class="btn sm" data-lrvedit="${r.id}">${ico('pen')}Edit</button>` : ''}<button class="btn sm" data-rv="${r.id}:keep">Keep as it is</button></div></div>`).join('') + '</div>' : '') +
    (ap.length ? `<div class="card sgroup"><div class="srowx"><div class="lbl"><b>To apply in the chat</b><span>Approved. The rule pack is changed only from the chat.</span></div><button class="btn sm" data-rapply>${ico('copy')}Copy for the chat</button></div>` +
      ap.map(r => `<div class="rvrow"><div class="rvt"><b>${esc(r.title)}</b><span class="muted">${esc(r.setName)}</span></div><div class="rd">${esc(r.why)}</div></div>`).join('') + '</div>' : '');
}
function drawAttention(){
  REVIEW = reviewItems(); const r = REVIEW.length, d = dueVids(), n = r + d, cb = $('#chanBtn'), ms = $('#menuSet');
  cb.classList.toggle('attn', n > 0); cb.querySelector('.cdot')?.remove(); if (n) cb.insertAdjacentHTML('beforeend', '<span class="cdot" aria-hidden="true"></span>');
  if (n) cb.dataset.tip = n + (n > 1 ? ' things' : ' thing') + ' to look at in Settings'; else delete cb.dataset.tip;
  ms.dataset.set = r ? 'rules' : d ? 'data' : 'appearance';
  ms.innerHTML = `<svg class="i"><use href="#i-gear"/></svg>Settings${n ? `<span class="acount" aria-label="${n} to look at">${n}</span>` : ''}`;
  $('#setNav [data-set="rules"]').classList.toggle('attn', r > 0);
  $('#setNav [data-set="data"]').classList.toggle('attn', d > 0);
}
$('#setBody').addEventListener('click', e => {
  const rv = e.target.closest('[data-rv]'); if (rv){ const [id, act] = rv.dataset.rv.split(':'), it = REVIEW.find(x => x.id === id);
    if (it && it.train){ decideTrain(id, act); return; }
    if (it && it.learn){ SpineLearn.decide(id, act); drawSettings(); drawAttention(); return; }
    if (DEMO) sampleDone.add(id); else if (it){ SET.rv[id] = act; if (act === 'ok') SET.apply.push({id, title:it.title, setName:it.setName, why:it.why, at:Date.now()}); saveSettings(); }
    drawSettings(); drawAttention(); return; }
  if (e.target.closest('[data-rapply]')){ const t = 'Spine: please apply these approved rule changes to the rule pack (rules.json and its source), and tell me what you changed:\n' + SET.apply.map(r => `- ${r.setName}: ${r.title}. ${r.why}`).join('\n');
    if (CS) CS.copyText(t).then(() => notice('Copied. Paste it into your Claude chat.'), err => notice(plainErr(err))); return; }
  if (e.target.closest('[data-rretry]')){ RULES = null; drawSettings(); return; }
  const vc = e.target.closest('[data-vcheck]'); if (vc){ const [id, day] = vc.dataset.vcheck.split(':'), d = LIST.find(x => x.id === id); if (!d) return;
    const t = curveRequest(d, +day); if (!CS){ notice('Copying isn\'t available on this page.'); return; }
    CS.copyText(t).then(() => notice('Copied. Paste it into your Claude chat, then paste its answer under the list.'), err => notice(plainErr(err))); return; }
  const vg = e.target.closest('[data-vlinkgo]'); if (vg){ const id = vg.dataset.vlinkgo, inp = $$('[data-vlink]').find(i => i.dataset.vlink === id), link = (inp.value || '').trim();
    if (!/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(link)){ notice('Paste the video\'s full https://youtube.com or https://youtu.be link.'); inp.focus(); return; }
    const dn = $$('[data-vnew]').find(i => i.dataset.vnew === id), day = dn && dn.value;
    if (!day){ notice('Add the date the video went up.'); if (dn) dn.focus(); return; }
    const row = ytId(link) && SET.studio && (SET.studio.ids || []).find(x => x[0] === ytId(link) && x[2]);
    setVid(id, v => { v.link = link; v.at = Date.parse(day + 'T00:00:00'); v.src = row && row[2] === day ? 'csv' : 'edited'; }); drawSettings(); drawAttention(); return; }
  if (e.target.closest('[data-curvesall]')){ const list = dueList();
    if (!list.length){ curveMsg = 'Nothing is due: no linked script has reached day 7 or day 28 without a stored result.'; notice(curveMsg); drawSettings(); return; }
    if (!CS){ notice('Copying isn\'t available on this page.'); return; }
    CS.copyText(curvesRequest(list)).then(() => { curveMsg = `Copied a request for ${list.length} script${list.length === 1 ? '' : 's'}. Paste Claude's answer below.`; notice('Copied. Paste it into your Claude chat, then paste its answer under the list.'); drawSettings(); }, err => notice(plainErr(err))); return; }
  if (e.target.closest('[data-curveapply]')){ curveDraft = $('#curvePaste').value; const rs = parseCurves(curveDraft);
    if (!rs.length){ curveMsg = 'No SPINE-CURVE-RESULT v1 block found. Paste Claude\'s whole answer.'; }
    else { const out = rs.map(storeCurve), good = out.filter(x => x.ok);
      curveMsg = rs.length === 1 ? out[0].msg.replace(/^a result/, 'That answer is') : `${good.length} of ${rs.length} results stored.` + out.filter(x => !x.ok).map(x => ' Skipped ' + x.msg + '.').join('');
      if (good.length) curveDraft = ''; saveSettings(); }
    drawSettings(); drawAttention(); return; }
});

// a pasted link found in the saved Studio export fills the upload date, with a short note
$('#setBody').addEventListener('input', e => { const id = e.target.dataset && e.target.dataset.vlink; if (!id) return;
  const dn = $$('[data-vnew]').find(i => i.dataset.vnew === id), nt = $$('[data-vnote]').find(i => i.dataset.vnote === id);
  const row = ytId(e.target.value) && SET.studio && (SET.studio.ids || []).find(x => x[0] === ytId(e.target.value) && x[2]);
  if (row && dn){ dn.value = row[2]; nt.hidden = false; } else if (nt) nt.hidden = true; });
document.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.vdate; if (!id || !e.target.value) return;
  setVid(id, v => { v.at = Date.parse(e.target.value + 'T00:00:00'); v.src = 'edited'; }); drawSettings(); drawAttention(); });
function arrive(scr){ if (DEMO || !DOC || S.form !== 'long') return; if (scr === 'structure') autoStructure(); if (scr === 'outline') autoOutline(); }
// the toast has one state at a time: hidden, shown (with its timer), or fading out (150 ms); showing it again cancels a fade under way
function toastShow(html, ms){ const t = $('#toast'); t.getAnimations().forEach(a => { if (a.id === 'toastout') a.cancel(); }); t.innerHTML = html; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(toastOut, ms); }
function notice(msg){ toastShow(`<span>${esc(msg)}</span>`, 4000); }
function toastOut(){ const t = $('#toast'); if (t.hidden) return; const a = t.animate([{opacity:1}, {opacity:0}], {id:'toastout', duration:150, easing:'ease-out', fill:'forwards'}); toastT = setTimeout(() => { t.hidden = true; a.cancel(); }, 150); }
// restoring a version goes through the one Undo
document.addEventListener('click', e => { const b = e.target.closest('[data-vrestore]'); if (!b) return;
  const v = VERS.find(x => x.id === b.dataset.vrestore); if (!v) return;
  const before = snapAll(); applyState(v.data);
  redrawAll(); go(here()); addUndo({label:'Version restored', before, at:Date.now()}); });

