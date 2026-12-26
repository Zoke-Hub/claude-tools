/* Spine page, Settings: transcripts (language only), added channels (rename, link, remove), the Settings sections and versions. */
/* ---------- transcripts: only the language of each file is kept, never its text ---------- */
const HI_WORDS = new Set('hai hain nahi nahin kya aur ke ki ka ko mein toh yeh woh tha thi hota hoga hogi kar karo kiya liye bhi par lekin kyun kyunki kaise apne hum aap tum mera meri uska uski abhi bahut sirf matlab'.split(' '));
function cleanTranscript(t){ return String(t).split(/\r?\n/).filter(l => l.trim() && !/-->/.test(l) && !/^\d+$/.test(l.trim()) && !/^(WEBVTT|NOTE|STYLE)\b/.test(l.trim())).join(' ').replace(/<[^>]+>/g, ' '); }
function detectLang(text){
  const t = cleanTranscript(text), dev = (t.match(/[\u0900-\u097F]/g) || []).length, letters = (t.match(/[A-Za-z\u0900-\u097F]/g) || []).length;
  if (letters && dev / letters > 0.3) return 'Hindi';
  const w = t.toLowerCase().match(/[a-z]+/g) || [], hits = w.filter(x => HI_WORDS.has(x)).length;
  return w.length && hits >= 3 && hits / w.length >= 0.06 ? 'Hinglish' : 'English';
}
async function readTranscripts(files){ const c = {}; for (const f of [...files]){ let t = ''; try { t = await f.text(); } catch { continue; } if (!t.trim()) continue; const l = detectLang(t); c[l] = (c[l] || 0) + 1; } return c; }
function addLangs(k, counts){ const m = {}; ((NEWCH[k] || {}).langs || []).forEach(x => m[x.lang] = x.n); Object.entries(counts).forEach(([l, n]) => m[l] = (m[l] || 0) + n); NEWCH[k].langs = Object.entries(m).map(([lang, n]) => ({lang, n})).sort((a, b) => b.n - a.n); }
const langSum = k => { const l = (NEWCH[k] || {}).langs || []; return l.length ? l.map(x => `${esc(x.lang)}: ${x.n} file${x.n === 1 ? '' : 's'}`).join(' · ') : 'None yet. Only English is offered until you add some.'; };
document.addEventListener('change', async e => {
  if (e.target.id === 'acTr'){ $('#acTrName').textContent = e.target.files.length ? e.target.files.length + ' file' + (e.target.files.length === 1 ? '' : 's') : ''; return; }
  const k = e.target.dataset && e.target.dataset.trup; if (!k || !NEWCH[k]) return;
  const files = [...e.target.files], c = await readTranscripts(files); e.target.value = '';
  if (!Object.keys(c).length){ notice('No readable text in those files.'); return; }
  NEWCH[k].langs = []; addLangs(k, c);   // a new upload replaces the set: here the language list (only that is kept), in the learn card its files for one run
  SpineLearn.setTranscripts(k, files); saveSettings(); drawSettings(); drawLang(); notice('Languages found: ' + Object.entries(c).map(([l, n]) => l + ' (' + n + ')').join(', '));
});
/* ---------- added channels: rename, change link, remove (its scripts become standalone, through the one Undo) ---------- */
let chEdit = null;   // {k, what:'ren' | 'lnk' | 'rm'}
async function removeChannel(k){
  const was = JSON.stringify(NEWCH[k]), name = (NEWCH[k] || {}).name, wasCur = S.channel === k, ids = [], shWas = JSON.stringify(SET.shared), tnWas = JSON.stringify([SET.train, SET.trainProps, SET.trained, SET.speech]);
  SET.shared = SET.shared.map(s => ({...s, to:(s.to || []).filter(x => x !== k)})).filter(s => s.to.length); SH.src = '';
  const ofK = x => (x.key || x.to).split(':')[0] === k; SET.train = SET.train.filter(x => !ofK(x)); SET.trainProps = SET.trainProps.filter(x => !ofK(x)); SET.trained = SET.trained.filter(x => !ofK(x)); delete SET.speech[k];
  if (DOC && DOC.channel === k) closeDoc();
  LIST.filter(d => d.channel === k).forEach(d => { d.channel = 'standalone'; ids.push(d.id); if (SAVING) CS.store.putScript(d).catch(e => notice('Not saved: ' + plainErr(e))); });
  delete NEWCH[k]; delete CHANNELS[k]; if (wasCur) S.channel = 'standalone';
  chEdit = null; saveSettings(); drawChan(); drawSettings(); refreshList();
  addUndo({label:'Channel removed', at:Date.now(), fn(){ NEWCH[k] = JSON.parse(was); CHANNELS[k] = name; SET.shared = JSON.parse(shWas); [SET.train, SET.trainProps, SET.trained, SET.speech] = JSON.parse(tnWas); ids.forEach(id => { const d = LIST.find(x => x.id === id); if (d){ d.channel = k; if (SAVING) CS.store.putScript(d).catch(() => {}); } });
    if (wasCur) S.channel = k; saveSettings(); drawChan(); if (cur === 'prefs') drawSettings(); refreshList(); }});
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-chact]'); if (!b) return;
  const [act, k] = b.dataset.chact.split(':'), c = NEWCH[k]; if (!c) return;
  if (act === 'ren' || act === 'lnk' || act === 'rm' || act === 'subs'){ chEdit = {k, what:act}; drawSettings(); const i = $('#chIn'); if (i) i.focus(); return; }
  if (act === 'no'){ chEdit = null; drawSettings(); return; }
  if (act === 'rensave'){ const v = $('#chIn').value.trim(); if (!v){ $('#chIn').classList.add('bad'); return; } c.name = v; CHANNELS[k] = v; chEdit = null; saveSettings(); drawChan(); drawSettings(); return; }
  if (act === 'lnksave'){ const v = $('#chIn').value.trim(); if (v && !/youtube\.com|youtu\.be/i.test(v)){ notice('That doesn\'t look like a YouTube link.'); return; } c.yt = v; chEdit = null; saveSettings(); drawSettings(); return; }
  if (act === 'subssave'){ const v = $('#chIn').value.replace(/[^\d]/g, ''); if ($('#chIn').value.trim() && !v){ $('#chIn').classList.add('bad'); return; } c.subs = v ? +v : 0; chEdit = null; saveSettings(); drawSettings(); return; }
  if (act === 'rmgo'){ removeChannel(k); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'chIn' && chEdit){ const b = $(`[data-chact="${chEdit.what}save:${chEdit.k}"]`); if (b) b.click(); } });
function newChanCard(k){
  const c = NEWCH[k], ed = chEdit && chEdit.k === k ? chEdit.what : '', cnt = LIST.filter(d => d.channel === k).length;
  const inl = (act, val, ph, label) => `<div class="srowx"><div class="lbl"><b>${label}</b></div><div class="chedit"><input type="text" id="chIn" value="${esc(val)}" placeholder="${ph}" aria-label="${label}"><button class="btn primary sm" data-chact="${act}:${k}">Save</button><button class="btn sm" data-chact="no:${k}">Cancel</button></div></div>`;
  const rmRow = () => ed === 'rm' ? `<div class="srowx"><div class="lbl"><b>Remove ${esc(c.name)}?</b><span>${cnt ? cnt + ' script' + (cnt === 1 ? '' : 's') + ' stay, as standalone scripts. ' : 'It has no scripts. '}You can undo this.</span></div><div class="chcfm"><button class="btn sm danger" data-chact="rmgo:${k}">Remove</button><button class="btn sm" data-chact="no:${k}">Keep it</button></div></div>`
      : srow('Remove this channel', 'Its scripts stay, as standalone scripts', `<button class="btn sm danger" data-chact="rm:${k}">Remove</button>`);
  if (c.kind === 'learned'){   // Learn from a channel (decision 59): its own account, in its style
    const L = c.learn || {}, nr = (L.rules || []).length, hasV = !!(L.voice && (L.voice.lines || []).length);
    return `<div class="card sgroup">${ed === 'ren' ? inl('rensave', c.name, 'Channel name', 'Name') : srow(esc(c.name) + '<span class="tag lrn" data-tip="Writes in this channel\'s style, learned from its popular videos">Learned</span>', S.channel === k ? 'Writing for this channel now' : 'Write new scripts in its style', (S.channel === k ? '<span class="tag cur">Current</span>' : `<button class="btn primary sm" data-chan="${k}">Write for this channel</button>`) + `<button class="btn sm" data-chact="ren:${k}">Rename</button>`)}
    ${ed === 'lnk' ? inl('lnksave', c.yt || '', 'youtube.com/@…', 'YouTube link') : srow(ico('yt') + 'YouTube', esc(c.yt || 'No link yet') + ' · ' + (c.form === 'shorts' ? 'Shorts' : c.form === 'both' ? 'long-form and Shorts' : 'long-form'), `<button class="btn sm" data-chact="lnk:${k}">Change link</button>`)}
    ${ed === 'subs' ? inl('subssave', c.subs ? String(c.subs) : '', 'Subscriber count', 'Subscribers') : srow('Subscribers', c.subs ? Number(c.subs).toLocaleString('en-IN') + ' · used to see which videos broke out beyond them' : 'Not given yet · used to see which videos broke out beyond them', `<button class="btn sm" data-chact="subs:${k}">Change</button>`)}
    ${srow('Rules', nr || hasV ? `Ground rules, plus ${hasV ? 'its voice' : ''}${hasV && nr ? ' and ' : ''}${nr ? nr + ' learned rule' + (nr === 1 ? '' : 's') : ''}` : 'Ground rules until it is learned', `<button class="btn sm" data-set-go="rules" ${S.channel === k ? '' : `data-chan-first="${k}"`}>See them</button>`)}
    ${rmRow()}</div>${SpineLearn.cardHTML(k)}`;
  }
  return `<div class="card sgroup">${ed === 'ren' ? inl('rensave', c.name, 'Channel name', 'Name') : srow(esc(c.name), S.channel === k ? 'Writing for this channel now' : (c.learn && (c.learn.rules || []).length ? 'Ground rules, plus its learned wording rules' : 'Ground rules until its data is in'), (S.channel === k ? '<span class="tag cur">Current</span>' : `<button class="btn primary sm" data-chan="${k}">Write for this channel</button>`) + `<button class="btn sm" data-chact="ren:${k}">Rename</button>`)}
    ${ed === 'lnk' ? inl('lnksave', c.yt || '', 'youtube.com/@…', 'YouTube link') : srow(ico('yt') + 'YouTube', esc(c.yt || 'No link yet') + (c.csv ? ' · export: ' + esc(c.csv) : ' · no Studio export yet'), `<button class="btn sm" data-chact="lnk:${k}">Change link</button>`)}
    ${srow(ico('ig') + 'Instagram', esc(c.ig || 'No handle'), `<button class="btn sm" data-later>Change handle</button>`)}
    ${srow('Transcripts', langSum(k) + ((c.langs || []).length ? ' · also used by Learn wording rules below' : ''), `<label class="btn sm">${(c.langs || []).length ? 'Replace transcripts' : 'Add transcripts'}<input type="file" accept=".txt,.srt,.vtt" multiple hidden data-trup="${k}"></label>`)}
    ${ed === 'rm' ? `<div class="srowx"><div class="lbl"><b>Remove ${esc(c.name)}?</b><span>${cnt ? cnt + ' script' + (cnt === 1 ? '' : 's') + ' stay, as standalone scripts. ' : 'It has no scripts. '}You can undo this.</span></div><div class="chcfm"><button class="btn sm danger" data-chact="rmgo:${k}">Remove</button><button class="btn sm" data-chact="no:${k}">Keep it</button></div></div>`
      : srow('Remove this channel', 'Its scripts stay, as standalone scripts', `<button class="btn sm danger" data-chact="rm:${k}">Remove</button>`)}</div>${SpineLearn.cardHTML(k)}${LATER}`;
}

/* ---------- settings ---------- */
let setSec = store.get('ss-set') || 'appearance', openSet = {};
const LATER = '<div class="note" hidden>Not available yet.</div>';
function srow(title, sub, ctl, attrs = ''){ return `<div class="srowx" ${attrs}><div class="lbl"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>${ctl}</div>`; }
let curveMsg = '', curveDraft = '', importMsg = '';
function vidRows(){
  const L = scriptsOf();
  if (!L.length) return `<div class="vidrow"><div class="s">${DEMO ? 'The sample isn\'t saved, so it can\'t be linked to a video.' : SAVING ? 'No scripts for this channel yet.' : 'Scripts aren\'t being saved here, so there is nothing to link.'}</div></div>`;
  return L.map(d => {
    const v = vidOf(d) || blankVid(), due = dueDay(v), day = v.link ? vidDay(v) : 0, f = d.form === 'short' ? 'Short' : 'Long-form';
    const right = !v.link ? `<div class="vlnk"><input placeholder="Paste the video link" data-vlink="${esc(d.id)}" aria-label="Video link"><input type="date" class="vdate" required value="${dayOf(new Date())}" data-vnew="${esc(d.id)}" aria-label="Upload date"><button class="btn sm" data-vlinkgo="${esc(d.id)}">Link</button><span class="muted vnote" data-vnote="${esc(d.id)}" style="font-size:12.5px" hidden>from your Studio export</span></div>`
      : due ? `<span class="vdue"><span class="adot"></span><button class="btn primary sm" data-vcheck="${esc(d.id)}:${due}">Check now (day ${due})</button></span>`
      : `<span class="muted" style="font-size:12.5px">${v.d28 ? 'Day 7 and day 28 stored' : v.d7 ? `Day 7 stored · day 28 check opens in ${Math.max(1, 28 - day)} days` : `Check opens in ${Math.max(1, 7 - day)} days`}</span>`;
    const iso = v.link ? dayOf(new Date(v.at)) : '';
    const sub = !v.link ? `${f} · no video linked` : `${f} · posted ${niceDay(iso)}, ${day === 0 ? 'today' : day + ' day' + (day === 1 ? '' : 's') + ' ago'}` +
      (v.src === 'csv' ? ' · date from your Studio export' : v.src === 'edited' ? `<br>Upload date: set by you <input type="date" class="vdate" data-vdate="${esc(d.id)}" value="${iso}" aria-label="Upload date">` : `<br><span class="muted">Add the upload date</span> <input type="date" class="vdate" data-vdate="${esc(d.id)}" value="" aria-label="Add the upload date">`);
    return `<div class="vidrow"><div><div class="t">${esc(d.title || 'Untitled script')}</div><div class="s">${sub}</div></div>${right}</div>`;
  }).join('');
}
// the Studio Content CSV: read here, only a small summary is kept (counts, date range, video ids and titles, the import date)
function parseCSV(t){
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++){ const c = t[i];
    if (q){ if (c === '"'){ if (t[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r'){ if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim())) rows.push(row); row = []; }
    else f += c; }
  row.push(f); if (row.some(x => x.trim())) rows.push(row); return rows;
}
const ytId = u => { const m = String(u || '').match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : ''; };
const dayOf = d => isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const niceDay = iso => iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}) : '';
function readStudioCSV(text){
  const rows = parseCSV(text.replace(/^﻿/, '')), h = (rows[0] || []).map(x => x.trim().toLowerCase());
  const iId = h.findIndex(x => x === 'content' || x === 'video id'), iT = h.findIndex(x => x === 'video title'), iD = h.findIndex(x => x === 'video publish time' || x === 'publish time');
  if (iId < 0 || iT < 0) return {err:'That doesn\'t look like a Studio Content export: the Content and Video title columns are missing.'};
  const vids = [], dates = [];
  rows.slice(1).forEach(r => { const id = (r[iId] || '').trim(); if (!id || /^total$/i.test(id)) return; const d = iD >= 0 ? dayOf(new Date(r[iD])) : ''; vids.push([id, (r[iT] || '').trim(), d]); if (d) dates.push(d); });
  if (!vids.length) return {err:'No videos found in that file.'};
  return {vids, from:dates.sort()[0] || '', to:dates[dates.length - 1] || ''};
}
function importStudio(text, name){
  const r = readStudioCSV(text); if (r.err){ importMsg = r.err; return; }
  const old = SET.studio, seen = new Set(old ? old.ids.map(x => x[0]) : []), fresh = r.vids.filter(x => !seen.has(x[0]));
  const map = new Map((old ? old.ids : []).map(x => [x[0], x])); r.vids.forEach(x => { const o = map.get(x[0]); if (!o) map.set(x[0], x); else if (!o[2] && x[2]) map.set(x[0], [o[0], o[1], x[2]]); });
  const ids = [...map.values()];   // each video's id, title and publish date, kept in your saved settings only
  SET.studio = {at:Date.now(), n:ids.length, from:[old && old.from, r.from].filter(Boolean).sort()[0] || '', to:[old && old.to, r.to].filter(Boolean).sort().pop() || '', ids};
  importMsg = `${name}: ${r.vids.length} video${r.vids.length === 1 ? '' : 's'}${r.from ? ', published ' + niceDay(r.from) + ' to ' + niceDay(r.to) : ''}. ` +
    (old ? `${fresh.length} new since the last import${fresh.length ? ': ' + fresh.slice(0, 4).map(x => '"' + x[1] + '"').join(', ') + (fresh.length > 4 ? ' and ' + (fresh.length - 4) + ' more' : '') : '.'}` : 'This is the first export added, so all of them are new.');
  saveSettings();
}
const studioSub = () => SET.studio ? `Last added ${new Date(SET.studio.at).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'})} · ${SET.studio.n} videos${SET.studio.from ? ', published ' + niceDay(SET.studio.from) + ' to ' + niceDay(SET.studio.to) : ''}` : 'Nothing added in Spine yet';
function drawSettings(){
  $$('#setNav [data-set]').forEach(b => b.classList.toggle('on', b.dataset.set === setSec));
  const th = document.documentElement.dataset.theme;
  const SEC = {
    appearance: `<h1>Appearance</h1><div class="card sgroup">
      ${srow('Theme', '', `<div class="seg" id="themeSeg"><button data-theme-set="system" class="${th === 'system' ? 'on' : ''}">System</button><button data-theme-set="light" class="${th === 'light' ? 'on' : ''}">Light</button><button data-theme-set="dark" class="${th === 'dark' ? 'on' : ''}">Dark</button></div>`)}
      ${srow('Script text size', '', `<div class="seg" id="sizeSeg"><button data-size="16">Small</button><button data-size="17" class="on">Medium</button><button data-size="19">Large</button></div>`)}
    </div>`,
    data: `<h1>Data</h1>
      ${!OWN ? `<div class="card sgroup">${srow('A channel\'s own data', 'Transcripts and retention are added on each channel\'s card', `<button class="btn sm" data-set-go="channels">Open Channels</button>`)}</div>` : `<h2 class="sgroup" style="margin-top:var(--s5)">${esc(OWN.name)}</h2>
      <div class="label sgroup" style="display:flex;align-items:center;gap:var(--s2)">${ico('yt')}YouTube</div><div class="card">
      ${srow('Studio Content export', esc(studioSub()), `<label class="btn sm">Add a new export<input type="file" accept=".csv,.zip" hidden id="studioCsv"></label>`)}
      ${importMsg ? `<div class="note" role="status">${esc(importMsg)}</div>` : ''}
      <details class="howto"><summary>${ico('down')}How to export it, and what to include</summary><ol>
        <li>Open YouTube Studio, then Analytics, then <b>Advanced mode</b> (top right).</li>
        <li>Choose <b>Content</b>, and set the date range to <b>Lifetime</b>.</li>
        <li>Add these columns: Views, Engaged views, Stayed to watch, Average percentage viewed, Average view duration, Watch time, Subscribers, Likes, Shares, Comments added, Impressions and Impressions click-through rate.</li>
        <li>Export the current view as <b>comma-separated values (.csv)</b>. Do it once for Videos and once for Shorts.</li>
        <li>Add the files here, one at a time (unzip an export first). Spine reads them in this page, says what's new since the last one, and keeps only each video's id, title and publish date in your saved settings, never its other numbers.</li></ol></details>
      ${srow('Retention curves', OWN.curves, `<button class="btn sm" data-curvesall>Ask Claude to pull them</button>`)}
      <details class="howto"><summary>${ico('down')}How curves are pulled</summary><ol>
        <li>Studio shows a video's retention curve one video at a time, with no bulk export.</li>
        <li>This button asks Claude, in your Claude chat, to read the new videos' curves from Studio through the Claude in Chrome extension, while you're signed in. It only reads.</li>
        <li>Only videos that aren't in Spine yet are pulled.</li>
        <li>Later, the read-only YouTube Analytics API can do this without the browser.</li></ol></details>
      </div>`}
      <div class="label sgroup">Learn from new videos</div>
      <div class="card">${vidRows()}<div class="fline2 vpaste"><div class="label">Paste Claude's answer</div><textarea id="curvePaste" rows="4" placeholder="SPINE-CURVE-RESULT v1 …&#10;END (one block, or several)" aria-label="Paste Claude's answer">${esc(curveDraft)}</textarea>
        <div class="acts" style="margin-top:var(--s2)"><button class="btn sm primary" data-curveapply>${ico('check')}Store the result</button><span class="muted" style="font-size:12.5px">${esc(curveMsg)}</span></div></div></div>
      <div class="muted" style="font-size:12.5px;margin-top:var(--s2)">Link a script to its video once it's posted. At day 7 and day 28, Check now copies a request for your Claude chat, which pulls the curve and says where viewers left against the script's parts. Paste its answer here.${OWN ? ' A pattern that repeats becomes a proposal under Rules, To review.' : ''}</div>
      ${!OWN ? '' : `<div class="label sgroup" style="display:flex;align-items:center;gap:var(--s2)">${ico('ig')}Instagram</div><div class="card">
      ${srow('Reels and their numbers', OWN.reels, `<button class="btn sm" data-trgo="${OWNK}:reels">Add a data file</button>`)}
      </div>${LATER}`}`,
    channels: `<h1>Channels</h1>
      ${!OWN ? '' : `<div class="card sgroup">
        ${srow(esc(OWN.name), isOwn(S.channel) ? 'Writing for this channel now' : '', isOwn(S.channel) ? '<span class="tag cur">Current</span>' : `<button class="btn primary sm" data-chan="${OWNK}">Write for this channel</button>`)}
        ${srow(ico('yt') + 'YouTube', OWN.yt, `<button class="btn sm" data-later>Change link</button>`)}
        ${srow(ico('ig') + 'Instagram', OWN.ig, `<button class="btn sm" data-later>Change handle</button>`)}
        ${srow('Rules', OWN.rules, `<button class="btn sm" data-set-go="rules">See them</button>`)}
        ${srow('How you talk', 'Your own pattern for the ground rule "Write the way people talk", measured on your long videos and Shorts', `<button class="btn sm" data-trgo="${OWNK}:speech">Train it</button>`)}
        <details class="howto ln-rules"><summary>${ico('down')}See the pattern</summary><ul class="lx-voice">${SpineMeasure.describe(speechFor(OWNK).long).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
        ${srow('Name', 'Shown in the menu and on its scripts', `<button class="btn sm" data-later>Rename</button>`)}
        ${srow('Remove this channel', 'Its scripts stay, as standalone scripts', `<button class="btn sm danger" data-later>Remove</button>`)}
      </div>${LATER}`}
      ${Object.keys(NEWCH).map(newChanCard).join('')}
      <div class="card sgroup">${srow('Add a channel', 'Its name, YouTube link and Studio export, its Instagram handle and, if you agree, its curves. Its own rules are learned from them.', `<button class="btn sm" data-sheet="addchan">Add</button>`)}</div>`,
    rules: `${reviewHTML()}<div id="setRules"><div class="card sgroup"><div class="srowx"><span class="muted">Loading…</span></div></div></div>`,
    training: trainHTML(),
    writing: `<h1>Writing</h1><div class="card sgroup">
      ${srow('Strongest Claude level Spine may use', 'Spine can\'t read the model chosen in Claude, so this is the ceiling. Smaller levels are used wherever they\'re enough.<small class="lm" id="lastModel">' + esc(lastModelText()) + '</small>', `<div class="seg" id="tierSeg">${[['quick', 'Quick'], ['default', 'Standard'], ['complex', 'Strongest']].map(([v, l]) => `<button data-tier="${v}" class="${SET.maxTier === v ? 'on' : ''}">${l}</button>`).join('')}</div>`)}
      ${srow('Default long-form length', `<span id="dLong">${SET.target} min</span> for new scripts · yours since June: ${DEFAULTS.target} min`, `<input type="range" min="4" max="40" step="0.5" value="${SET.target}" id="defLong" aria-label="Default long-form length">`)}
      ${srow('Default Short length', `<span id="dShort">${SET.sTarget} s</span> for new scripts`, `<input type="range" min="20" max="180" step="5" value="${SET.sTarget}" id="defShort" aria-label="Default Short length">`)}
      ${srow('Speaking pace', `<span id="pAll">${S.pace}</span> words a second · the average of your long-form and Shorts transcripts`, `<input type="range" min="2" max="3.6" step="0.1" value="${S.pace}" id="defPace" aria-label="Speaking pace">`)}
      </div>${LATER}`,
  };
  $('#setBody').innerHTML = SEC[setSec];
  if (setSec === 'rules') loadRules().then(R0 => {
    if (setSec !== 'rules') return;
    $('#setRules').innerHTML = R0.failed
      ? `<div class="card sgroup">${srow('The rules didn\'t load', 'Check your connection, then try again', '<button class="btn sm" data-rretry>Retry</button>')}</div>`
      : rulesPage(R0).map(sec => `<section class="rsec"><h2>${esc(sec.title)}${sec.learned ? '<span class="tag lrn">Learned</span>' : ''}</h2><p class="rnote">${sec.note}</p>
          <div class="card"><div class="rrows">${sec.rows.map(rsetRow).join('')}</div>${sec.cands ? '<div id="groundCands"></div>' : ''}</div></section>`).join('')
        + `<div class="muted rpack">Rule pack ${esc(R0.version || '—')}</div>`;
    groundCands(R0);
  });
  $$('#themeSeg [data-theme-set]').forEach(b => b.onclick = () => { setTheme(b.dataset.themeSet); drawSettings(); });
  $$('#sizeSeg [data-size]').forEach(b => b.onclick = () => { document.documentElement.style.setProperty('--script-size', b.dataset.size + 'px'); $$('#sizeSeg button').forEach(x => x.classList.toggle('on', x === b)); });
  const dl = $('#defLong'); if (dl) dl.oninput = e => { SET.target = +e.target.value; $('#dLong').textContent = SET.target + ' min'; saveSettings(); };
  const ds = $('#defShort'); if (ds) ds.oninput = e => { SET.sTarget = +e.target.value; $('#dShort').textContent = SET.sTarget + ' s'; saveSettings(); };
  const dp = $('#defPace'); if (dp) dp.oninput = e => { SET.pace = S.pace = +e.target.value; $('#pAll').textContent = S.pace.toFixed(1); drawStructure(); saveSettings(); };
  $$('#tierSeg [data-tier]').forEach(b => b.onclick = () => { SET.maxTier = b.dataset.tier; if (CS) CS.setMaxTier(SET.maxTier); saveSettings(); $$('#tierSeg button').forEach(x => x.classList.toggle('on', x === b)); });
}
$('#setNav').addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (b){ setSec = b.dataset.set; store.set('ss-set', setSec); drawSettings(); } });
$('#setBack').onclick = () => go(prevHash && prevHash !== 'prefs' ? prevHash : 'home');
$('#setBody').addEventListener('click', e => {
  const sg = e.target.closest('[data-set-go]'); if (sg){ const cf = sg.dataset.chanFirst; if (cf && cf !== S.channel && CHANNELS[cf]){ closeDoc(); S.channel = cf; drawChan(); refreshList(); drawAttention(); } setSec = sg.dataset.setGo; drawSettings(); return; }
  const tg = e.target.closest('[data-trgo]'); if (tg){ setSec = 'training'; store.set('ss-set', setSec); openTrain(tg.dataset.trgo); return; }
  const rset = e.target.closest('[data-rset]'); if (rset){ openSet[rset.dataset.rset] = !openSet[rset.dataset.rset]; drawSettings(); return; }
  const l = e.target.closest('[data-later]'); if (l){ showLater(l); return; }
});
$('#setBody').addEventListener('keydown', e => { const r = e.target.closest('[data-rset]'); if (r && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); r.click(); } });
$('#setBody').addEventListener('change', async e => { if (!e.target.matches('#studioCsv')) return;
  const f = e.target.files[0]; if (!f) return;
  try {
    if (/\.zip$/i.test(f.name)){
      const Z = await SpineFinal.loadLib('jszip'), zip = await Z.loadAsync(await f.arrayBuffer());
      const names = Object.keys(zip.files).filter(n => !zip.files[n].dir && /\.csv$/i.test(n) && !/(^|\/)__MACOSX\//.test(n));
      names.sort((a, b) => /table data/i.test(b) - /table data/i.test(a));
      let hit = null; for (const n of names){ const t = await zip.files[n].async('string'); if (!readStudioCSV(t).err){ hit = [n, t]; break; } }
      if (hit) importStudio(hit[1], f.name + ' (' + hit[0].split('/').pop() + ')');
      else importMsg = names.length ? 'That zip has no Content table: none of its CSV files has the Content and Video title columns. Export the Content tab from Studio.' : 'That zip has no table CSV in it (a "Table data.csv" is expected). Export the Content tab from Studio as a zip or a CSV.';
    } else importStudio(await f.text(), f.name);
  } catch (err) { importMsg = err && err.code === 'lib' ? 'The zip reader didn\'t load, so that zip can\'t be opened here. Unzip it and add the Table data CSV, or try again online.' : 'That file couldn\'t be read.'; }
  drawSettings(); });

/* ---------- versions: kept at each stage change and each accepted change; Restore goes through the one Undo ---------- */
function drawVersions(){
  const el = $('#versionList');
  if (!canSave() || SAVE === 'new'){ el.innerHTML = `<p class="muted" style="font-size:13.5px">${DEMO ? 'This is the sample. It isn\'t saved, so it keeps no versions.' : !SAVING ? 'Versions are kept once Spine can save. Scripts aren\'t being saved: ' + esc(WHY_UNSAVED) : 'Versions start once there\'s something in the script.'}</p>`; return; }
  const n = VERS.length;
  el.innerHTML = !n ? '<p class="muted" style="font-size:13.5px">No versions yet. One is kept at each stage change and when you accept a change.</p>'
    : VERS.map((v, i) => `<div class="vrow"><span class="v">v${String(n - i).padStart(2, '0')}</span><span class="d">${esc(v.label || '')}</span><span class="when">${esc(ago(v.at))}</span><button class="btn sm" data-vrestore="${esc(v.id)}">Restore</button></div>`).join('');
}

