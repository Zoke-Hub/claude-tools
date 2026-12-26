/* Spine page, Rules: loading rules.json, the Rules page by form and account, Make a ground rule (rewording, GD) and Share with (SH). */
/* ---------- rules: loaded from rules.json (the rule pack) ---------- */
let RULES = null;
async function loadRules(){
  if (RULES) return RULES;
  try { const r = await fetch('rules.json'); if (!r.ok) throw 0; RULES = await r.json(); }
  catch { RULES = {sets:[], rules:[], failed:true}; }
  return RULES;
}
const STAGE_NAMES = {start:'Start', brief:'Brief', structure:'Structure', outline:'Outline', write:'Write', script:'Script', hook:'Script: hook', rework:'Script: lock-in', texthook:'Script: text hook'};
const LTIP = {'Not supported':'Tested and not borne out: kept as a craft note, never scored', 'Style':'Your channel\'s own style, kept for its voice; not a claim about what holds viewers', 'Studio':'How Spine itself works, as you decided; not a claim about viewers', 'Ground':'Craft for any channel', 'Lead':'Points the same way, not yet proven', 'Tested':'Proven on your channel\'s own data', 'Single source':'From one file\'s advice; not tested on your channel', 'Pattern':'Seen more in this channel\'s popular videos than its others; not tested on retention.'};
// one dropdown's rules by stage; act: 'pack' (read-only), 'ground-add' (Remove, with Undo), 'shared' (Change channels, Remove) or 'channel' (Make a ground rule, Share with…);
// key: the dropdown's, so the share picker opens on the card that was clicked only
function ruleListHTML(rs, act, key){
  const made = madeIds();
  const acts = r => r.set === 'trained' ? `<div class="racts"><span class="muted">Trained from ${esc(r.file)}</span><button class="btn sm" data-trrule="${esc(r.id)}">Remove</button></div>` : act === 'pack' ? '' : GD.src === (act === 'ground-add' ? 'g:' : 'r:') + r.id || (act === 'channel' && GD.src === 'sh:' + r.id) ? groundDraftHTML()
    : act === 'shared' ? (SH.src === 's:' + r.id && SH.at === key ? sharePickHTML() : `<div class="racts"><span class="muted">Shared from ${esc(shFrom(r))}${!CHANNELS[r.fromK] ? ' (channel removed)' : ''}</span><button class="btn sm" data-shch="${esc(r.id)}">Change channels</button><button class="btn sm" data-shdel="${esc(r.id)}">Remove</button></div>`)
    : act === 'channel' ? ownActs(r, made, key)
    : act === 'ground-add' ? `<div class="racts"><span class="muted">From ${esc(r.from || 'a channel')}</span>${groundLeaks(r).length ? `<span class="tag warn" data-tip="It still has ${esc(groundLeaks(r).join(', '))}. A ground rule holds the lesson only." tabindex="0">Needs rewording</span><button class="btn sm" data-gfix="${esc(r.id)}">Rewrite</button>` : ''}<button class="btn sm" data-gdel="${esc(r.id)}">Remove</button></div>`
    : '';
  const byStage = {}; rs.forEach(r => (byStage[r.stage] = byStage[r.stage] || []).push(r));
  return Object.keys(STAGE_NAMES).filter(k => byStage[k]).map(k => `<div class="rstage">${STAGE_NAMES[k]}</div>` + byStage[k].map(r => `
    <div class="rule"><div class="rt"><span>${REVIEW.some(x => x.rule === r.id) ? '<span class="adot" title="To review"></span>' : ''}${esc(r.title)}</span><span class="tag ${r.label === 'Tested' ? 'tested' : ''}" ${ruleTip(r) ? `data-tip="${esc(ruleTip(r))}" tabindex="0"` : ''}>${r.label === 'Not supported' ? 'Craft note' : esc(r.label)}</span></div><div class="rd">${esc(r.why)}</div>
    <details><summary>${ico('down')}More</summary>${r.better ? `<p><b>Better:</b> ${esc(r.better)}</p>` : ''}${r.when_needed ? `<p><b>When it's needed:</b> ${esc(r.when_needed)}</p>` : ''}${r.spot ? `<p><b>How it's spotted:</b> ${esc(r.spot)}</p>` : ''}</details>${acts(r)}</div>`).join('')).join('');
}

/* ---------- Settings, Rules: the Ground Rules by form, then every account's own rules by form, each account under its own heading.
   Only the page is laid out this way: rulesFor still gives a script the ground rules plus its own channel's rules. ---------- */
const RFORMS = [['long', 'Long-form', 'longform'], ['shorts', 'Shorts', 'shorts'], ['reels', 'Instagram reels', 'reels']];
const inForm = (r, f) => !r.form || r.form === 'any' || r.form === f;
// a rule in one form's dropdown: the Reels dropdown holds reels rules only, the others take their form's and 'any'
const inRow = (r, f, fv) => f === 'reels' ? r.form === 'reels' : inForm(r, fv);
// where a ground addition came from: the channels of its original rules (a stable key for its dropdowns), else its saved name
function groundSrc(g){
  const ks = (g.origIds || []).map(id => { const r = ruleById(id); return !r ? null : ownRule(r) ? OWNK : (SpineLearn.chanOf(r) || {}).k || null; });
  const key = ks.length && ks.every(Boolean) ? [...new Set(ks)].sort().join('+') : String(g.from || 'channel').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {key, name:g.from || 'a channel'};
}
function rulesPage(R0){
  const house = R0.rules.filter(r => r.set === 'house'), packOf = id => R0.rules.filter(r => r.set === id);
  const ground = {title:'Ground Rules', note:'Used for every script: every channel, and standalone scripts.', cands:true, rows:[
    {key:'ground:long', name:'Long-form', sub:'Built into Spine', rules:house.filter(r => inForm(r, 'longform')), act:'pack', sets:['house'], fv:'longform'},
    {key:'ground:shorts', name:'Shorts', sub:'Built into Spine', rules:house.filter(r => inForm(r, 'shorts')), act:'pack', sets:['house'], fv:'shorts'},
    {key:'ground:reels', name:'Reels', sub:'Built into Spine. The same craft as Shorts.', rules:house.filter(r => inForm(r, 'shorts')), act:'pack', sets:['house'], fv:'shorts'}]};
  const src = new Map(); SET.ground.forEach(g => { const s = groundSrc(g); if (!src.has(s.key)) src.set(s.key, {name:s.name, rules:[]}); src.get(s.key).rules.push(g); });
  src.forEach((s, key) => RFORMS.forEach(([f, fl, fv]) => {
    const rs = s.rules.filter(r => inRow(r, f, fv));
    if (rs.length) ground.rows.push({key:`from:${key}:${f}`, name:`From ${s.name} · ${f === 'reels' ? 'Reels' : fl}`, sub:`Made ground rules from ${s.name}'s rules`, rules:rs, act:'ground-add', sets:['ground-add'], fv});
  }));
  const accts = !OWN ? [] : [{k:OWNK, name:OWN.name, rows:RFORMS.map(([f, fl, fv]) => { const id = OWNK + '-' + (f === 'long' ? 'longform' : f), st = (R0.sets || []).find(x => x.id === id) || {};
    return {key:OWNK + ':' + f, name:fl, sub:OWN.from[f], rules:st.status === 'locked' ? [] : packOf(id), act:'channel', sets:[id], fv}; })}];
  Object.entries(NEWCH).forEach(([k, c]) => { const lrn = isLearnedCh(k), rs = (c.learn && c.learn.rules) || [];
    accts.push({k, name:c.name, learned:lrn, rows:RFORMS.map(([f, fl, fv]) => ({key:k + ':' + f, name:fl, sub:lrn ? 'Learned from its popular videos' : 'Its own wording, learned from its transcripts and retention',
      rules:rs.filter(r => inRow(r, f, fv)), act:'channel', sets:['learn-' + k], fv})) }); });
  accts.forEach(a => { const by = new Map();
    sharedTo(a.k).forEach(x => { if (!by.has(x.fromK)) by.set(x.fromK, []); by.get(x.fromK).push(x); });
    by.forEach((rs0, sk) => RFORMS.forEach(([f, fl, fv]) => { const rs = rs0.filter(r => inRow(r, f, fv)), fn = shFrom(rs0[0]), gone = !CHANNELS[sk];
      if (rs.length) a.rows.push({key:`${a.k}:shared:${sk}:${f}`, name:`Shared from ${fn} · ${f === 'reels' ? 'Reels' : fl}`, sub:`Shared with ${a.name} from ${fn}'s rules${gone ? ` · ${fn} has since been removed from Spine; its shared rules stay` : ''}`, rules:rs, act:'shared', sets:['shared'], fv}); })); });
  // approved rules trained from files sit in the dropdown they were trained for
  [ground, ...accts].forEach(a => a.rows.forEach(r => { if (/^\w+:(long|shorts|reels)$/.test(r.key)){ r.rules = r.rules.concat(SET.trained.filter(t => t.to === r.key)); r.train = true; } }));
  return [ground, ...accts.map(a => ({title:a.name, learned:a.learned, note:`Used only for ${esc(a.name)}'s scripts, on top of the ground rules.`, rows:a.rows}))];
}
// one dropdown: its name, what it holds, its count; with no rules it is Locked (not yet available); openSet keeps it open across redraws
function rsetRow(row){
  const rs = row.rules, locked = !rs.length, open = !locked && openSet[row.key], tested = rs.filter(r => r.label === 'Tested').length;
  const dot = !locked && REVIEW.some(x => row.sets.includes(x.set) && (() => { const r = x.rule && ruleById(x.rule); return !r || inForm(r, row.fv); })());
  const sub = locked ? 'None yet: train them from a file' : row.sub;
  return `<div class="srowx ${locked ? '' : 'click'} ${open ? 'open' : ''}" ${locked ? '' : `data-rset="${esc(row.key)}" role="button" tabindex="0" aria-expanded="${!!open}"`}><div class="lbl"><b>${dot ? '<span class="adot"></span>' : ''}${esc(row.name)}</b><span>${esc(sub)}</span></div>
    <span class="muted rcount">${locked ? '' : rs.length + (rs.length === 1 ? ' rule' : ' rules') + (tested ? ' · ' + tested + ' tested' : '')}</span>${locked && row.train ? `<button class="btn sm" data-trgo="${esc(row.key)}">Train</button>` : ''}${locked ? '' : `<svg class="i sm chev"><use href="#i-down"/></svg>`}</div>
    ${open ? `<div class="rbody" data-rbody="${esc(row.key)}">${row.train ? `<div class="trin"><button class="btn sm" data-trgo="${esc(row.key)}">Train from a file</button></div>` : ''}${ruleListHTML(rs, row.act, row.key)}</div>` : ''}`;
}
const ruleChanName = r => ownRule(r) ? OWN.name : ((SpineLearn.chanOf(r) || {}).name || 'a channel');
const gKey = g => g.ids.slice().sort().join('+');
const madeIds = () => new Set(SET.ground.flatMap(g => g.origIds || []));
function makeGround(rules, d){
  const r0 = rules[0]; if (!r0) return;
  const g = {id:'GA-' + Date.now().toString(36), set:'ground-add', layer:'house', form:rules.every(r => r.form === r0.form) ? r0.form || 'any' : 'any', stage:r0.stage, kind:r0.kind, label:r0.label, weight:'normal',
    title:d.title, why:d.why, better:d.better || '', spot:r0.spot || 'Claude: flags a script that doesn\'t follow this.', when_needed:'',
    evidence:'', from:[...new Set(rules.map(ruleChanName))].join(', '), origIds:rules.map(r => r.id), added:new Date().toISOString().slice(0, 10)};
  const before = snapAll(); SET.ground.push(g); saveSettings(); drawSettings(); pushUndo('Ground rule made', before); notice('Made a ground rule. It applies to every channel and standalone scripts.');
}
/* ---------- a ground rule holds the lesson only (learnings, not data): Claude rewords a channel's rule first, with no numbers and no channel names;
   the person sees it in place (Make a ground rule, Edit, Cancel) before it is saved. GD is the one rewording in hand. ---------- */
const GD0 = () => ({src:'', rules:[], over:null, to:[], busy:false, err:'', d:null, edit:false, warn:''});
const GD = GD0();
let gdRun = 0;   // the rewording in hand: an answer for an earlier one (cancelled, or replaced by another) is dropped
const gdShare = () => GD.src.startsWith('sh:'), gdThen = () => gdShare() ? 'share it' : 'make it a ground rule';
// what still ties a text to a channel: any digit, or the name of a channel in this Spine
function groundLeaks(d){
  const t = [d.title, d.why, d.better].join(' '), out = [];
  if (/\d/.test(t)) out.push('numbers');
  const names = [...new Set(Object.entries(CHANNELS).filter(([k]) => k !== 'standalone').map(([, n]) => n).concat(Object.values(NEWCH).map(c => c.name)))].filter(Boolean);
  names.forEach(n => { if (new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(t)) out.push(n); });
  return out;
}
function groundWordPrompt(rules, over, leaks, share){
  const r0 = rules[0] || {};
  return [share ? 'Job: reword a channel\'s rule as a shared rule for other channels.' : 'Job: reword a channel\'s rule as a ground rule for every channel.',
    'Rewrite the rule below as a general lesson that suits any channel, with the same meaning.',
    'Leave out every number and count, every study figure or result, and every channel, video, show or person name. Keep the advice itself.',
    'title: an instruction under twelve words. why: one sentence on why it works. better: one sentence on what to do instead, or "" if there is nothing to add.',
    'Answer with JSON only: {"title": "...", "why": "...", "better": "..."}',
    ...(leaks && leaks.length ? [`Your last answer still had ${leaks.join(', ')}. Leave them out this time.`] : []),
    '', 'The rule:', `title: ${(over && over.title) || r0.title || ''}`, `why: ${(over && over.why) || r0.why || ''}`, `better: ${rules.map(r => r.better || '').filter(Boolean).join(' ')}`].join('\n');
}
async function startGround(rules, over, src, to){
  rules = rules.filter(Boolean); if (!rules.length) return;
  const share = src.startsWith('sh:'); SH.src = '';
  const run = ++gdRun, stale = () => run !== gdRun;
  Object.assign(GD, GD0(), {src, rules, over, to:to || [], busy:true}); drawSettings();
  const base = {title:(over && over.title) || rules[0].title, why:(over && over.why) || rules[0].why, better:over ? '' : rules[0].better || ''};
  const tidy = v => ({title:String((v && v.title) || '').trim().replace(/[.]$/, ''), why:String((v && v.why) || '').trim(), better:String((v && v.better) || '').trim()});
  try {
    if (DEMO || !window.SpineCore) throw Object.assign(new Error('Claude isn\'t available here, so word it yourself before saving.'), {code:'none'});
    let d = tidy(await SpineCore.ask(groundWordPrompt(rules, over, null, share), {tier:'quick', json:true})), L = d.title && d.why ? groundLeaks(d) : ['an empty answer'];
    if (stale()) return;
    if (L.length){ d = tidy(await SpineCore.ask(groundWordPrompt(rules, over, L, share), {tier:'quick', json:true})); L = d.title && d.why ? groundLeaks(d) : ['an empty answer']; }
    if (stale()) return;
    if (!d.title || !d.why) d = {...base, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v))};
    if (L.length){ GD.edit = true; GD.warn = `It still has ${L.join(', ')}. Take ${L.length > 1 ? 'them' : 'it'} out, then ${gdThen()}.`; }
    GD.d = d;
  } catch (e){ if (stale()) return; if (e && e.code === 'none'){ GD.d = base; GD.edit = true; GD.warn = e.message; } else GD.err = plainErr(e); }
  GD.busy = false; if (GD.src === src && setSec === 'rules') drawSettings();
}
const endGround = () => { gdRun++; Object.assign(GD, GD0()); drawSettings(); };
// the preview in place of the rule's (or the suggestion's) buttons
function groundDraftHTML(){
  if (GD.busy) return `<div class="gdraft"><div class="gdh">${spin()}<span class="muted">Rewording it as a lesson for ${gdShare() ? 'other channels' : 'every channel'}…</span></div></div>`;
  if (GD.err) return `<div class="gdraft">${errBox(GD.err, 'data-gdretry')}<div class="acts"><button class="btn sm" data-gdcancel>Cancel</button></div></div>`;
  const d = GD.d || {}, fix = GD.src.startsWith('g:'), share = gdShare();
  const body = GD.edit ? `<div class="lx-edit"><label class="label" for="gde-t">${share ? 'Shared rule' : 'Ground rule'}</label><input type="text" id="gde-t" data-gde="title" value="${esc(d.title)}">
      <label class="label" for="gde-w">Why</label><textarea id="gde-w" data-gde="why" rows="2">${esc(d.why)}</textarea>
      <label class="label" for="gde-b">Better</label><textarea id="gde-b" data-gde="better" rows="2">${esc(d.better)}</textarea></div>`
    : `<div class="gdt">${esc(d.title)}</div><div class="rd">${esc(d.why)}</div>${d.better ? `<div class="rd"><b>Better:</b> ${esc(d.better)}</div>` : ''}`;
  return `<div class="gdraft"><div class="label">${share ? `As a shared rule, for ${esc(namesOf(GD.to))}` : 'As a ground rule, for every channel'}</div>${body}${GD.warn ? `<div class="gdwarn" role="status">${esc(GD.warn)}</div>` : ''}
    <div class="acts"><button class="btn primary sm" data-gdok>${ico('check')}${fix ? 'Save the new wording' : share ? 'Share' : 'Make a ground rule'}</button>${GD.edit ? '' : `<button class="btn sm" data-gdedit>${ico('pen')}Edit</button>`}<button class="btn sm" data-gdcancel>Cancel</button></div></div>`;
}
function confirmGround(){
  if (GD.busy || !GD.d) return;
  const d = GD.edit ? {title:($('[data-gde="title"]') || {}).value || '', why:($('[data-gde="why"]') || {}).value || '', better:($('[data-gde="better"]') || {}).value || ''} : GD.d;
  ['title', 'why', 'better'].forEach(k => d[k] = String(d[k]).trim());
  const L = groundLeaks(d);
  if (!d.title || !d.why || L.length){ GD.d = d; GD.edit = true; GD.warn = !d.title || !d.why ? `A ${gdShare() ? 'shared' : 'ground'} rule needs its rule and its why.` : `It still has ${L.join(', ')}. Take ${L.length > 1 ? 'them' : 'it'} out, then ${gdThen()}.`; drawSettings(); return; }
  const src = GD.src, rules = GD.rules, to = GD.to; Object.assign(GD, GD0());
  if (src.startsWith('sh:')) return makeShared(rules, d, to);
  if (src.startsWith('g:')){ const g = SET.ground.find(x => x.id === src.slice(2)); if (!g) return drawSettings();
    const before = snapAll(); Object.assign(g, {title:d.title, why:d.why, better:d.better, when_needed:'', evidence:''}); saveSettings(); drawSettings(); pushUndo('Ground rule reworded', before); return; }
  makeGround(rules, d);
}
function removeGround(id){
  const i = SET.ground.findIndex(r => r.id === id); if (i < 0) return;
  const before = snapAll(); SET.ground.splice(i, 1); saveSettings(); drawSettings(); pushUndo('Ground rule removed', before);
}
/* ---------- Share with…: a channel rule shared with chosen accounts. A picker in place (SH: the rule or shared copy it is for, the dropdown it opened in,
   the ticks), then the same rewording as a ground rule (GD, src 'sh:<rule id>'), saved on Share through the one Undo ---------- */
const SH = {src:'', at:'', ticks:[]};
const srcK = r => ownRule(r) ? OWNK : r && r.set === 'shared' ? r.fromK : (SpineLearn.chanOf(r) || {}).k || '';
const ownRowKey = r => `${srcK(r)}:${r.form === 'shorts' ? 'shorts' : r.form === 'reels' ? 'reels' : 'long'}`;
const shTargets = r => [...(OWN ? [OWNK] : []), ...Object.keys(NEWCH)].filter(k => k !== srcK(r));
const namesOf = ks => ks.map(k => CHANNELS[k] || k).join(', ');
const shFrom = x => CHANNELS[x.fromK] || x.from || 'a channel';
const shById = id => SET.shared.find(x => x.id === id);
const shOfRule = id => SET.shared.find(x => (x.origIds || []).includes(id));
// a channel rule's own line and buttons: Shared with…, Also a ground rule, Make a ground rule, Share with… (Change channels once shared)
function ownActs(r, made, key){
  const sh = shOfRule(r.id), mk = made.has(r.id);
  if (SH.at === key && SH.src === (sh ? 's:' + sh.id : 'r:' + r.id)) return sharePickHTML();
  const notes = [mk ? 'Also a ground rule' : '', sh ? `Shared with ${namesOf(sh.to || [])}${mk ? ', not used there while it is a ground rule' : ''}` : ''].filter(Boolean);
  return `<div class="racts">${notes.length ? `<span class="muted">${esc(notes.join(' · '))}</span>` : ''}${mk ? '' : `<button class="btn sm" data-gpro="${esc(r.id)}">Make a ground rule</button>`}${sh ? `<button class="btn sm" data-shch="${esc(sh.id)}">Change channels</button>` : !mk && shTargets(r).length ? `<button class="btn sm" data-shr="${esc(r.id)}">Share with…</button>` : ''}</div>`;
}
function openPick(src, btn, ticks){
  if (GD.src) endGround();
  Object.assign(SH, {src, at:(btn.closest('[data-rbody]') || {dataset:{}}).dataset.rbody || '', ticks:[...ticks]}); drawSettings();
  setTimeout(() => { const i = $('.shpick input'); if (i) i.focus(); }, 0);
}
function sharePickHTML(){
  const x = SH.src.startsWith('s:') ? shById(SH.src.slice(2)) : null, r = x || ruleById(SH.src.slice(2)); if (!r) return '';
  const ks = shTargets(r), all = ks.length && ks.every(k => SH.ticks.includes(k)), gid = x ? (x.origIds || [])[0] : r.id;
  return `<div class="gdraft shpick"><div class="label" id="shl">Share with</div>
    <div class="shlist" role="group" aria-labelledby="shl">${ks.map(k => `<label class="fpick"><input type="checkbox" data-shk="${esc(k)}"${SH.ticks.includes(k) ? ' checked' : ''}><span class="shn">${esc(CHANNELS[k] || k)}${isLearnedCh(k) ? '<span class="tag lrn">Learned</span>' : ''}</span></label>`).join('')}</div>
    <div class="shall rd"${all ? '' : ' hidden'}>That's every channel. A ground rule would cover them all, and standalone scripts too.${gid && ruleById(gid) ? `<button class="btn sm" data-gpro="${esc(gid)}">Make a ground rule</button>` : ''}</div>
    <div class="acts"><button class="btn primary sm" data-shgo${!x && !SH.ticks.length ? ' disabled' : ''}>${x ? 'Save' : 'Share'}</button><button class="btn sm" data-shcancel>Cancel</button></div></div>`;
}
$('#setBody').addEventListener('change', e => {
  const c = e.target.closest('[data-shk]'); if (!c) return; const k = c.dataset.shk;
  SH.ticks = c.checked ? [...new Set([...SH.ticks, k])] : SH.ticks.filter(x => x !== k);
  const p = c.closest('.shpick'), ks = [...p.querySelectorAll('[data-shk]')].map(x => x.dataset.shk), go = p.querySelector('[data-shgo]');
  p.querySelector('.shall').hidden = !ks.every(x => SH.ticks.includes(x)); if (SH.src.startsWith('r:')) go.disabled = !SH.ticks.length;
});
// Share: a new share goes through the rewording first; on a shared copy, Save sets its channels (none left removes it)
function shareGo(){
  const ticks = SH.ticks.slice();
  if (SH.src.startsWith('r:')){ const r = ruleById(SH.src.slice(2)); if (r && ticks.length) startGround([r], null, 'sh:' + r.id, ticks); return; }
  const x = shById(SH.src.slice(2)); SH.src = ''; if (!x) return drawSettings();
  if (!ticks.length) return removeShared(x.id);
  const before = snapAll(); x.to = ticks; saveSettings(); drawSettings(); pushUndo('Shared channels changed', before); notice('Shared with ' + namesOf(ticks) + '.');
}
function makeShared(rules, d, to){
  const r0 = rules[0]; if (!r0 || !to.length) return drawSettings();
  const x = {id:'SH-' + Date.now().toString(36), set:'shared', title:d.title, why:d.why, better:d.better || '', spot:r0.spot || 'Claude: flags a script that doesn\'t follow this.', label:r0.label, kind:r0.kind, stage:r0.stage,
    form:r0.form || 'any', from:ruleChanName(r0), fromK:srcK(r0), to:[...to], origIds:rules.map(r => r.id), added:new Date().toISOString().slice(0, 10)};
  const before = snapAll(); SET.shared.push(x); saveSettings(); drawSettings(); pushUndo('Rule shared', before);
  notice(`Shared with ${namesOf(x.to)}. It applies to ${x.to.length > 1 ? 'their' : 'its'} scripts.`);
}
function removeShared(id){
  const i = SET.shared.findIndex(x => x.id === id); if (i < 0) return;
  const before = snapAll(); SET.shared.splice(i, 1); SH.src = ''; saveSettings(); drawSettings(); pushUndo('Shared rule removed', before);
}
// every channel with rules of its own: the built-in one's from the rule pack, and each added or learned channel's approved rules
function channelRuleGroups(R0){
  const out = [], own = (R0.rules || []).filter(r => ownRule(r) && r.label !== 'Not supported');
  if (own.length) out.push({k:OWNK, name:OWN.name, rules:own});
  Object.entries(NEWCH).forEach(([k, c]) => { const rs = (c.learn && c.learn.rules) || []; if (rs.length) out.push({k, name:c.name, rules:rs}); });
  return out;
}
const strHash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
function groundPrompt(G){
  return ['Job: find lessons that appear, in meaning, in the rules of two or more channels, so they could become ground rules for every channel.',
    'Each line below is one rule of one channel: [id] title. why',
    'Group rules from different channels that teach the same lesson, even in other words. Leave out a lesson only one channel has. A rule goes in one group at most.',
    'For each group write title (an instruction under twelve words that suits any channel) and why (one sentence), with no numbers and no channel names.',
    'Answer with JSON only: {"groups": [{"ids": ["..."], "title": "...", "why": "..."}]}, or {"groups": []} when nothing repeats.',
    ...G.flatMap(g => ['', `Channel: ${g.name}`, ...g.rules.map(r => `- [${r.id}] ${r.title}. ${r.why || ''}`)])].join('\n');
}
const GC = {busy:'', failed:'', err:''};   // the comparison while it runs, and the last one that failed (by the rules' signature)
async function groundCands(R0){
  const el = $('#groundCands'); if (!el || R0.failed || DEMO || !window.SpineCore) return;
  const G = channelRuleGroups(R0); if (G.length < 2){ el.innerHTML = ''; return; }
  const sig = strHash(G.map(g => g.k + ':' + g.rules.map(r => r.id + '=' + r.title + '=' + r.why).join('|')).join('#'));
  if (SET.groundCand && SET.groundCand.sig === sig){ el.innerHTML = groundCandHTML(); return; }
  if (GC.failed === sig){ el.innerHTML = groundCandHTML(true); return; }
  if (GC.busy === sig) return;
  GC.busy = sig; el.innerHTML = `<div class="gcbusy"><div class="srowx"><div class="lbl"><b>Could be ground rules</b><span>Comparing the channels' rules…</span></div>${spin()}</div></div>`;
  try {
    const v = await SpineCore.ask(groundPrompt(G), {tier:'quick', json:true});
    const byId = new Map(G.flatMap(g => g.rules.map(r => [r.id, g.k])));
    const groups = (Array.isArray(v && v.groups) ? v.groups : Array.isArray(v) ? v : []).map(x => ({ids:[...new Set([].concat((x && x.ids) || []).map(String).filter(id => byId.has(id)))], title:String((x && x.title) || '').trim(), why:String((x && x.why) || '').trim()}))
      .filter(x => x.title && new Set(x.ids.map(id => byId.get(id))).size >= 2).slice(0, 6);
    SET.groundCand = {sig, groups}; GC.failed = ''; saveSettings();
  } catch (e){ GC.failed = sig; GC.err = plainErr(e); }
  GC.busy = '';
  const el2 = $('#groundCands'); if (setSec === 'rules' && el2) el2.innerHTML = groundCandHTML(GC.failed === sig);
}
function groundCandHTML(failed){
  const head = `<div class="srowx"><div class="lbl"><b>Could be ground rules</b><span>Lessons found in more than one channel's rules. A ground rule applies to every channel and standalone scripts.</span></div></div>`;
  if (failed) return `<div class="gcand">${head}<div class="ln-pad" style="padding-bottom:var(--s3)">${errBox(GC.err || 'The channels\' rules couldn\'t be compared.', 'data-gcretry')}</div></div>`;
  const made = madeIds(), C = ((SET.groundCand || {}).groups || []).filter(g => !SET.groundNo.includes(gKey(g)) && !g.ids.every(id => made.has(id)));
  if (!C.length) return '';
  return `<div class="gcand">${head}` + C.map(g => `<div class="rvrow"><div class="rvt"><b>${esc(g.title)}</b><span class="muted">In ${esc([...new Set(g.ids.map(id => ruleChanName(ruleById(id))))].join(', '))}</span></div>
    <div class="rd">${esc(g.why)}</div>${GD.src === 'c:' + gKey(g) ? groundDraftHTML() : `<div class="acts"><button class="btn primary sm" data-gcmake="${esc(gKey(g))}">${ico('check')}Make a ground rule</button><button class="btn sm" data-gcno="${esc(gKey(g))}">Not now</button></div>`}</div>`).join('') + '</div>';
}
$('#setBody').addEventListener('click', e => {
  const p = e.target.closest('[data-gpro]'); if (p){ const r = ruleById(p.dataset.gpro); if (r){ openSet[ownRowKey(r)] = true; startGround([r], null, 'r:' + r.id); } return; }
  const sr = e.target.closest('[data-shr]'); if (sr){ const r = ruleById(sr.dataset.shr); if (r) openPick('r:' + r.id, sr, []); return; }
  const sc = e.target.closest('[data-shch]'); if (sc){ const x = shById(sc.dataset.shch); if (x) openPick('s:' + x.id, sc, x.to || []); return; }
  if (e.target.closest('[data-shcancel]')){ SH.src = ''; drawSettings(); return; }
  if (e.target.closest('[data-shgo]')){ shareGo(); return; }
  const sd = e.target.closest('[data-shdel]'); if (sd){ removeShared(sd.dataset.shdel); return; }
  const fx = e.target.closest('[data-gfix]'); if (fx){ const g = SET.ground.find(x => x.id === fx.dataset.gfix); if (g) startGround([g], null, 'g:' + g.id); return; }
  if (e.target.closest('[data-gdok]')){ confirmGround(); return; }
  if (e.target.closest('[data-gdedit]')){ GD.edit = true; drawSettings(); return; }
  if (e.target.closest('[data-gdcancel]')){ endGround(); return; }
  if (e.target.closest('[data-gdretry]')){ startGround(GD.rules, GD.over, GD.src, GD.to); return; }
  const d = e.target.closest('[data-gdel]'); if (d){ removeGround(d.dataset.gdel); return; }
  const m = e.target.closest('[data-gcmake]'); if (m){ const g = ((SET.groundCand || {}).groups || []).find(x => gKey(x) === m.dataset.gcmake); if (g) startGround(g.ids.map(ruleById), {title:g.title, why:g.why}, 'c:' + gKey(g)); return; }
  const n = e.target.closest('[data-gcno]'); if (n){ SET.groundNo.push(n.dataset.gcno); saveSettings(); drawSettings(); return; }
  if (e.target.closest('[data-gcretry]')){ GC.failed = ''; drawSettings(); }
});

