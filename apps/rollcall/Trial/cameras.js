/* RollCall · by Zoke.
   Holds: a project's cameras and their file numbers, which cameras a shot uses, takes (logging, fixing, doubled files).
   Needs: core.js; dialogs.js (openDlg, ask) and app.js (render, refreshUnder) when used.
   Gives: cams, camById, camLabel, camNext, camFile, shotCams, camsText, takeFiles, dupFiles, nextTakeNo and the camera and take dialogs. */
'use strict';
/* ---------- cameras: each with its own file prefix and next number ----------
   A project's cameras: [{id, name: 'A', prefix: 'C', next: 58}]; rolling: the cameras that roll on each take.
   A take keeps one file per camera that rolled: files: {camId: 'C0058'}. A project without
   cameras gets one, always with the id 'cam-a', so two devices opening it agree. */
const pad4 = n => String(n).padStart(4, '0');
function cams(d = sh()) {
  if (!Array.isArray(d.cameras) || !d.cameras.length) d.cameras = [{ id: 'cam-a', name: 'A', prefix: 'C', next: 1 }];
  return d.cameras;
}
function newCam(d) {                         // the next free letter, with the first camera's file prefix
  const cs = cams(d), used = new Set(cs.map(c => c.name));
  return { id: 'cam-' + uid(), name: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !used.has(l)) || String(cs.length + 1), prefix: cs[0]?.prefix ?? 'C', next: 1 };
}
const camById = (id, d = sh()) => cams(d).find(c => c.id === id);
const camLabel = c => 'Cam ' + c.name;
/* A camera's next number: its own counter, moved past any take logged on it since it was last set by hand. Two
   devices logging at once can't both move the counter (the last write wins), but both takes arrive, so the next
   number still lands past them. */
function camNext(c, d = sh()) {
  let n = c.next || 1;
  for (const t of d.takes) {
    if ((t.at || 0) <= (c.setAt || 0)) continue;
    const f = (t.files || {})[c.id]; if (!f || !String(f).startsWith(c.prefix || '')) continue;
    const k = numOf(f); if (!isNaN(k) && k >= n) n = k + 1;
  }
  return n;
}
const camFile = (c, n) => (c.prefix || '') + pad4(n ?? camNext(c));
const setCamNext = (c, n) => { c.next = Math.max(1, n); c.setAt = Date.now(); };
/* Takes that share a camera's file name: flagged so they can be fixed. */
function dupFiles(d = sh()) {
  const seen = {}, out = {};
  d.takes.forEach(t => Object.entries(takeFiles(t)).forEach(([cid, f]) => { if (!f) return; const k = cid + '|' + f; (seen[k] = seen[k] || []).push(t); }));
  Object.entries(seen).forEach(([k, ts]) => { if (ts.length > 1) ts.forEach(t => { (out[t.id] = out[t.id] || []).push(k.split('|')[1]); }); });
  return out;
}
function dupBanner(d = sh(), only) {
  const dup = dupFiles(d), files = [...new Set(Object.entries(dup).filter(([id]) => !only || only.includes(id)).flatMap(([, f]) => f))];
  return files.length ? `<div class="dupnote">${ic('info', 'i s')}<span>${files.map(esc).join(', ')} ${files.length > 1 ? 'are' : 'is'} on two takes (logged on two devices at once?). Tap a take to fix its file.</span></div>` : '';
}
/* Cameras on a shot: [{cam, lens, frame}]. */
const FRAMES = ['Wide', 'Medium', 'Close-up', 'Extreme close-up', 'Over the shoulder', 'Insert', 'Two-shot', 'POV'];
function shotCams(s, d = sh()) {
  if (!Array.isArray(s.cams)) s.cams = [{ cam: cams(d)[0].id, lens: '', frame: '' }];
  return s.cams;
}
const liveShotCams = (s, d = sh()) => shotCams(s, d).filter(e => camById(e.cam, d));
function camsText(s, d = sh()) {
  const many = cams(d).length > 1;
  return liveShotCams(s, d).map(e => [many ? camLabel(camById(e.cam, d)) : '', e.lens, e.frame].filter(Boolean).join(' · ')).filter(Boolean);
}
/* Going to a shot on the day: its cameras become the rolling ones (tap a camera to change it). */
function goShot(d, id) {
  d.current = id;
  const sc = shot(id) ? liveShotCams(shot(id), d) : [];
  if (sc.length) d.rolling = [...new Set(sc.map(e => e.cam))];
}
function shotCamsHTML(s) {
  const d = sh(), cs = cams(d), list = shotCams(s, d);
  return list.map((e, i) => `<div class="scam">
      <select class="fi" data-scf="cam" data-i="${i}">${cs.map(c => `<option value="${c.id}" ${c.id === e.cam ? 'selected' : ''}>${esc(camLabel(c))}</option>`).join('')}${camById(e.cam, d) ? '' : '<option selected value="">Removed camera</option>'}</select>
      <select class="fi" data-scf="lens" data-i="${i}">${['', ...d.lenses].map(l => `<option ${l === e.lens ? 'selected' : ''} value="${esc(l)}">${esc(l || 'Lens')}</option>`).join('')}<option value="__add">+ Add a lens…</option></select>
      <input class="fi" data-scf="frame" data-i="${i}" value="${esc(e.frame)}" placeholder="Framing" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list">
      <span class="x" data-scrm="${i}" title="Take this camera off the shot">${ic('x')}</span></div>`).join('') +
    `<div class="addl" data-act="shotaddcam">${ic('plus', 'i s')}Add a camera</div>`;
}
function rolling(d = sh()) { const cs = cams(d); const r = [...new Set(d.rolling || cs.map(c => c.id))].filter(id => cs.some(c => c.id === id)); return r.length ? r : [cs[0].id]; }
function takeFiles(t) { return t.files ||= {}; }
function filesText(t, d = sh()) {
  const f = takeFiles(t), cs = cams(d), at = id => { const i = cs.findIndex(c => c.id === id); return i < 0 ? 99 : i; };
  return Object.keys(f).filter(k => f[k]).sort((a, b) => at(a) - at(b)).map(id => { const c = camById(id, d); return (cs.length > 1 && c ? c.name + ' ' : '') + f[id]; });
}
const numOf = f => { const m = String(f || '').match(/(\d+)\s*$/); return m ? parseInt(m[1], 10) : NaN; };
const nextTakeNo = (shotId, d = sh()) => Math.max(0, ...d.takes.filter(t => t.shotId === shotId).map(t => t.n || 0)) + 1;
const redrawCams = () => route() === 'ipad' ? render() : refreshUnder();
function camsPanelHTML(big) {
  const d = sh(), cs = cams(d), roll = rolling(d), many = cs.length > 1;
  return `<div class="camset ${big ? 'big' : ''}">${cs.map(c => `<div class="camrow ${roll.includes(c.id) ? 'on' : ''}">
    <span class="camtog ${many ? '' : 'solo'}" ${many ? `data-camroll="${c.id}" title="${roll.includes(c.id) ? 'Rolling: tap to leave it out' : 'Not rolling: tap to include it'}"` : ''}><span class="dot"></span>${esc(camLabel(c))}</span>
    <span class="fn" data-camset="${c.id}" title="Change the camera, prefix or next number">${esc(camFile(c))}</span>
    <span class="stp"><span data-camnum="-1" data-cam="${c.id}" title="Back one">${ic('minus', 'i')}</span><span data-camnum="1" data-cam="${c.id}" title="Forward one">${ic('plus', 'i')}</span></span>
  </div>`).join('')}<div class="addcam" data-act="addcam">${ic('plus', 'i s')}Add a camera</div></div>`;
}
function newItem(d, list, name) {             // a new actor, prop, gear item or location with its own fields
  const item = { id: uid(), name };
  if (list === 'actors') Object.assign(item, { role: '', call: '' });
  if (list === 'props') Object.assign(item, { link: '', status: 'need', pic: { pic: PICS[d.props.length % 8] } });
  if (list === 'gear') item.packed = false;
  if (list === 'locations') Object.assign(item, { sub: '', pic: { pic: PICS[d.locations.length % 8] } });
  return item;
}
function camDialog(id, isNew) {
  const d = sh(), c = camById(id, d); if (!c) return;
  const { dlg, close } = openDlg(`
    <h3>${isNew ? 'New camera' : esc(camLabel(c))}</h3>
    <div class="row2"><div><div class="lbl">Camera</div><input class="fi" data-k="name" value="${esc(c.name)}" placeholder="A"></div><div><div class="lbl">File prefix</div><input class="fi mono" data-k="prefix" value="${esc(c.prefix)}" placeholder="C"></div></div>
    <div class="row2"><div><div class="lbl">Next file number</div><input class="fi mono" type="number" min="1" data-k="next" value="${camNext(c, d)}"></div>
      <div><div class="lbl">Body</div><select class="fi" data-k="body"><option value="">None picked</option>${d.gear.filter(g => !cams(d).some(o => o !== c && o.body === g.id)).map(g => `<option value="${g.id}" ${c.body === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div></div>
    <p class="fprev" style="margin-top:-4px">Body: the camera from your gear list, so the call sheet shows it once.</p>
    <p class="fprev">Next file: <b>${esc(camFile(c))}</b></p>
    <div class="dlg-b">${cams(d).length > 1 ? `<div class="btn danger" data-dlg="del">${ic('trash')}Remove camera</div>` : ''}<div class="btn ml" data-dlg="no">Cancel</div><div class="btn pri" data-dlg="yes">Save</div></div>`);
  const val = () => ({ name: $('[data-k="name"]', dlg).value.trim() || c.name, prefix: $('[data-k="prefix"]', dlg).value.trim(), next: Math.max(1, parseInt($('[data-k="next"]', dlg).value, 10) || camNext(c, d)) });
  dlg.addEventListener('input', () => { const v = val(); $('.fprev b', dlg).textContent = v.prefix + pad4(v.next); });
  const saveIt = () => {
    const v = val(), c = camById(id, d);
    if (!c) { close(); redrawCams(); toast('That camera was removed on another device'); return; }
    c.name = v.name; c.prefix = v.prefix; const b = $('[data-k="body"]', dlg).value; if (b) c.body = b; else delete c.body; if (v.next !== camNext(c, d)) setCamNext(c, v.next); save(); close(); redrawCams();
  };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-dlg]'); if (!b) return;
    if (b.dataset.dlg === 'yes') saveIt();
    else if (b.dataset.dlg === 'no') close();
    else {
      const cur = camById(id, d), i = d.cameras.indexOf(cur); close();
      if (i < 0) { redrawCams(); return; }
      const was = d.rolling; d.cameras.splice(i, 1); d.rolling = rolling(d).filter(x => x !== id); save(); redrawCams();
      toast(`${camLabel(cur)} removed; its file names stay on the takes`, () => { d.cameras.splice(i, 0, cur); d.rolling = was; save(); redrawCams(); });
    }
  });
  dlg.addEventListener('keydown', e => { if (e.key === 'Enter') saveIt(); });
  setTimeout(() => $(isNew ? '[data-k="prefix"]' : '[data-k="next"]', dlg)?.select(), 0);
}
function takeDialog(id) {
  const d = sh(), t = d.takes.find(x => x.id === id); if (!t) return;
  const f = takeFiles(t), s = shot(t.shotId), cs = cams(d), gone = Object.keys(f).filter(k => f[k] && !camById(k, d));
  const fileIn = (cid, lab) => `<div><div class="lbl">${esc(lab)} file</div><input class="fi mono" data-cam="${cid}" value="${esc(f[cid] || '')}" placeholder="Didn't roll"></div>`;
  const { dlg, close } = openDlg(`
    <h3>Take ${t.n}${s ? ` · ${esc(label(s))} ${esc(s.title)}` : ''}</h3>
    <div class="row2"><div><div class="lbl">Take number</div><input class="fi mono" type="number" min="1" data-k="n" value="${t.n}"></div><div><div class="lbl">Time</div><input class="fi mono" data-k="time" value="${esc(t.time || '')}"></div></div>
    ${cs.map(c => fileIn(c.id, camLabel(c))).join('')}${gone.map(k => fileIn(k, 'Removed camera')).join('')}
    <p>Leave a camera's file empty if it didn't roll on this take. A file number past a camera's next number moves that camera on.</p>
    <div class="dlg-b"><div class="btn danger" data-dlg="del">${ic('trash')}Delete take</div><div class="btn ml" data-dlg="no">Cancel</div><div class="btn pri" data-dlg="yes">Save</div></div>`);
  const saveIt = () => {
    if (!d.takes.includes(t)) { close(); redrawCams(); toast('That take was deleted on another device'); return; }
    t.n = Math.max(1, parseInt($('[data-k="n"]', dlg).value, 10) || t.n);
    t.time = $('[data-k="time"]', dlg).value.trim();
    const nf = {}; $$('[data-cam]', dlg).forEach(i => { const v = i.value.trim(); if (v) nf[i.dataset.cam] = v; });
    t.files = nf;
    const moved = [];
    for (const [cid, file] of Object.entries(nf)) { const c = camById(cid, d), n = numOf(file); if (c && !isNaN(n) && n >= camNext(c, d)) { setCamNext(c, n + 1); moved.push(camFile(c)); } }
    save(); close(); redrawCams(); toast(moved.length ? `Saved · next file now ${moved.join(', ')}` : 'Saved');
  };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-dlg]'); if (!b) return;
    if (b.dataset.dlg === 'yes') saveIt();
    else if (b.dataset.dlg === 'no') close();
    else { const i = d.takes.indexOf(t); close(); if (i < 0) { redrawCams(); return; } d.takes.splice(i, 1); save(); redrawCams(); toast(`Take ${t.n} deleted`, () => { d.takes.splice(i, 0, t); save(); redrawCams(); }); }
  });
  dlg.addEventListener('keydown', e => { if (e.key === 'Enter') saveIt(); });
  $('[data-k="n"]', dlg).focus();
}
