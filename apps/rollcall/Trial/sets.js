/* RollCall · by Zoke.
   Holds: the 3D sets page, which set a scene uses, opening a set in 3D, the QR code windows.
   Needs: core.js; vendor/qrcode.min.js; builder.js when a set is opened.
   Gives: threeHTML, setOf, setChip, setPicker, open3d, qrModal. */
'use strict';
/* ---------- 3D sets: a library per project; each scene picks one (or none), scenes can share ---------- */
const setOf = sc => sc && sc.setId ? (sh().sets || []).find(x => x.id === sc.setId) : null;
const ROOM = `<svg viewBox="0 0 120 70" class="room" aria-hidden="true"><path d="M60 8 104 26 60 44 16 26Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 26v24l44 18 44-18V26M60 44v24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" opacity=".55"/><rect x="46" y="22" width="14" height="8" rx="1.5" fill="currentColor" opacity=".5" transform="skewY(22) translate(0 -14)"/></svg>`;
function setChip(sc) {
  const st = setOf(sc);
  return `<span class="setpick ${st ? '' : 'none'}" data-setpick="${sc.id}" title="3D set for this scene">${ic('cube')}${st ? esc(st.name) : 'No 3D set'}${ic('chev')}</span>`;
}
function setPicker(anchor, sceneId) {
  closePop();
  const d = sh(), sc = scene(sceneId);
  const pop = document.createElement('div'); pop.className = 'pop';
  const one = (on, attr, name) => `<div class="it one ${on ? 'on' : ''}" ${attr} role="menuitemradio" aria-checked="${on}"><span class="tick">${on ? ic('check') : ''}</span>${name}</div>`;
  pop.innerHTML = (d.sets || []).map(x => one(sc.setId === x.id, `data-set="${x.id}"`, esc(x.name))).join('')
    + one(!sc.setId, 'data-set=""', 'No 3D set')
    + `<div class="sep"></div><div class="it" data-newset="1"><span class="tick">${ic('plus')}</span>New set…</div>`;
  pop.addEventListener('mousedown', e => e.stopPropagation());
  pop.addEventListener('click', e => {
    const it = e.target.closest('.it'); if (!it) return;
    if (it.dataset.newset) { closePop(); ask({ title: 'Name the new 3D set', input: true, value: '', ok: 'Create' }).then(n => { if (!n) return; const x = { id: uid(), name: n }; d.sets.push(x); sc.setId = x.id; save(); refreshUnder(); }); return; }
    sc.setId = it.dataset.set || null; save(); closePop(); refreshUnder();
  });
  document.body.append(pop);
  placePop(pop, anchor);
}
function threeHTML() {
  const d = sh();
  const scenes = [...d.scenes].sort((a, b) => a.no - b.no);
  const uses = id => scenes.filter(sc => sc.setId === id);
  return `<div class="head"><div><h2>3D sets</h2><div class="sub">${d.sets.length} set${d.sets.length === 1 ? '' : 's'} · each scene uses its own set, or scenes share one</div></div>
    <div class="btn ml" data-act="sameset">${ic('layers', 'i')}Same set for every scene</div><div class="btn pri" data-act="newset">${ic('plus', 'i')}New set</div></div>
  <div class="sets">${d.sets.map(x => `<div class="setcard"><div class="sv click" data-open3d="${x.id}" title="Build this set in 3D">${x.cover?.img ? `<img src="${esc(x.cover.img)}" alt="">` : ROOM}<span class="open3d">${ic('cube', 'i s')}${x.build || x.demo ? 'Open' : 'Build'} in 3D</span></div>
      <div class="sb"><div class="nm" contenteditable data-setname="${x.id}" data-ph="Set name">${esc(x.name)}</div>
      <div class="uses"><button class="chip camqr" data-scenecam="${x.id}" title="Use a phone as this set’s camera">${ic('cam', 'i s')}Phone camera</button>${uses(x.id).map(sc => `<span class="chip">Scene ${sc.no}</span>`).join('') || '<span class="muted">Not used by any scene</span>'}</div></div>
      <span class="x" data-delset="${x.id}" title="Remove set">${ic('x')}</span></div>`).join('')}
    <div class="setcard add" data-act="newset">${ic('plus', 'i')}New set</div></div>
  <div class="box"><div class="bh">${ic('list', 'i')}<h3>Which set each scene uses</h3></div>
    ${scenes.map(sc => `<div class="r"><span class="badge">Scene ${sc.no}</span><span class="nm">${esc(sc.name) || '<span class="muted">Untitled scene</span>'}</span>${setChip(sc)}</div>`).join('')}</div>
`;
}
/* the 3D set builder lives in builder.js and loads the first time a set is opened (it brings three.js) */
function open3d(id, opts) { import('./builder.js').then(m => m.open(id, opts)).catch(e => toast('Couldn’t open the 3D set: ' + (e?.message || e))); }

/* ---------- QR modal ---------- */
function qrModal(setId) {
  const st = setId && sh().sets.find(x => x.id === setId), hash = st ? `cam--${sh().id}--${st.id}` : `ipad--${sh().id}`, app = appLink(), link = app && app + '#' + hash;
  let svg = '';
  if (link && window.qrcode) { const q = qrcode(0, 'M'); q.addData(link); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
  const steps = st ? ['Scan with the phone and open in <b>Safari or Chrome</b>, not the Claude app.', 'Sign in with the same Claude account.', 'Pick a camera, then <b>Track</b> or record.']
    : ['Scan with an <b>iPad or a phone</b>.', 'Sign in with the same Claude account.'];
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="scrim over" data-act="closeqr"></div><div class="modal over">
    <div class="qr"><div class="qrbox">${svg || `<div style="width:220px;height:220px;display:flex;align-items:center;justify-content:center;color:#7B776F;font-size:13px;text-align:center;padding:20px">${link ? 'Couldn’t draw the code. Use Copy link.' : 'Couldn’t work out this app’s link. Copy it from the browser’s address bar.'}</div>`}</div>
      ${link ? `<div class="qrlink">${esc(link)}</div>` : ''}</div>
    <div class="txt"><h2>${st ? `Phone camera for “${esc(st.name)}”` : `Open “${esc(sh().name)}” on set`}</h2>
      <ol>${steps.map((x, i) => `<li><span class="k">${i + 1}</span><span>${x}</span></li>`).join('')}</ol>
      <div style="display:flex;gap:12px;margin-top:auto">${link ? `<div class="btn" data-act="copylink" data-hash="${hash}">Copy link</div>` : ''}${st ? '' : `<div class="btn pri" data-go="ipad" data-act="closeqr">${ic('tablet', 'i')}Open it here</div>`}<div class="btn ml" data-act="closeqr">Close</div></div></div></div>`;
  document.body.append(...wrap.children);
}
