/* RollCall · by Zoke.
   Holds: the Shots page (cards and list), the shot panel, the pickers and the framing box.
   Needs: core.js, cameras.js, sets.js.
   Gives: shotsHTML, openShot, drawer, closeDrawer, picker, closePop, placePop. */
'use strict';
/* ---------- shots: cards + list ---------- */
function shotsHTML() {
  const d = sh(), v = S.ui.shotView;
  const head = `<div class="head"><div><h2>Shots</h2><div class="sub">${arriving(d) || `${d.scenes.length} scene${d.scenes.length === 1 ? '' : 's'} · ${d.shots.length} shot${d.shots.length === 1 ? '' : 's'}`}</div></div>
    <div class="btn ml" data-act="exportshots">${ic('download', 'i')}Export</div><div class="seg"><div class="${v === 'cards' ? 'on' : ''}" data-view="cards">${ic('grid')}Cards</div><div class="${v === 'list' ? 'on' : ''}" data-view="list">${ic('table')}List</div></div>
    <div class="btn" data-act="addscene">${ic('plus', 'i')}Scene</div>
    <div class="btn pri" data-act="addshot">${ic('plus', 'i')}Add shot</div></div>`;
  return head + (v === 'list' ? listHTML() : cardsHTML());
}
function sceneShots(scId) { return sh().shots.filter(s => s.sceneId === scId).sort((a, b) => a.no - b.no); }
function cardsHTML() {
  const d = sh();
  const scenes = [...d.scenes].sort((a, b) => a.no - b.no);
  return `<div class="scenes">${scenes.map(sc => {
    const list = sceneShots(sc.id);
    const loc = [...new Set(list.map(s => findIn('locations', s.location)?.name).filter(Boolean))].join(', ');
    return `<div><div class="scene-h"><span class="badge">Scene ${sc.no}</span><span class="t" contenteditable data-scene-name="${sc.id}" data-ph="Scene name">${esc(sc.name)}</span><span class="m">${esc(loc)}${loc ? ' · ' : ''}${list.length} shot${list.length === 1 ? '' : 's'}</span>${list.length || scenes.length < 2 ? '' : `<button class="delsc" data-delscene="${sc.id}" title="Remove this empty scene" aria-label="Remove scene ${sc.no}">${ic('trash', 'i')}</button>`}${setChip(sc)}</div>
      <div class="cardrow">${list.map(cardHTML).join('')}<div class="c2 add" data-act="addshot" data-scene="${sc.id}">${ic('plus', 'i')}Add shot to scene ${sc.no}</div></div></div>`;
  }).join('')}</div>`;
}
function cardHTML(s) {
  const d = sh();
  const loc = findIn('locations', s.location);
  const need = s.props.filter(id => findIn('props', id)?.status === 'need').length;
  const acts = s.actors.map(id => findIn('actors', id)?.name).filter(Boolean).join(', ');
  return `<div class="c2" data-open="${s.id}">${picHTML(s.refs[0])}<div class="b">
    <div class="t"><span class="sc">${label(s)}</span><h3>${esc(s.title) || '<span class="muted">Untitled shot</span>'}</h3></div>
    <div class="line">${s.line ? '"' + esc(s.line) + '"' : 'No line'}</div>
    <div class="cam">${ic('cam')}<span>${camsText(s).map(esc).join('<br>') || 'No lens'}${s.move ? `<span class="mv">${esc(s.move)}</span>` : ''}</span></div>
    <div class="meta">${acts ? `<span>${ic('user')}${esc(acts)}</span>` : ''}${s.props.length ? `<span>${ic('box')}${s.props.length} prop${s.props.length > 1 ? 's' : ''}${need ? ', ' + need + ' to get' : ''}</span>` : ''}${loc ? `<span>${ic('pin')}${esc(loc.name)}</span>` : ''}</div>
  </div></div>`;
}
function chips(list, ids, cls = id => '') { return ids.map(id => { const x = findIn(list, id); return x ? `<span class="ch ${cls(x)}">${esc(x.name)}</span>` : ''; }).join(''); }
const COLW = [38, 58, 52, 68, 200, 200, 200, 180, 110, 170, 150, 120];
function colW() { try { const w = JSON.parse(localStorage.getItem('rc.colw')); if (Array.isArray(w) && w.length === COLW.length) return w.map((x, i) => Math.max(40, Number(x) || COLW[i])); } catch {} return [...COLW]; }
// drag a column's right edge, like a spreadsheet; double-click it to put the width back
document.addEventListener('pointerdown', e => {
  const h = e.target.closest('.colrs'); if (!h) return;
  e.preventDefault(); e.stopPropagation();
  const i = Number(h.dataset.col), w = colW(), x0 = e.clientX, w0 = w[i], tbl = h.closest('table'), col = tbl.querySelectorAll('col')[i];
  document.body.classList.add('resizing');
  const move = ev => { w[i] = Math.max(40, Math.round(w0 + ev.clientX - x0)); col.style.width = w[i] + 'px'; tbl.style.width = w.reduce((a, b) => a + b, 0) + 'px'; };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); document.body.classList.remove('resizing'); try { localStorage.setItem('rc.colw', JSON.stringify(w)); } catch {} };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
});
document.addEventListener('dblclick', e => { const h = e.target.closest('.colrs'); if (!h) return; const w = colW(); w[Number(h.dataset.col)] = COLW[Number(h.dataset.col)]; try { localStorage.setItem('rc.colw', JSON.stringify(w)); } catch {} render(); });
function listHTML() {
  const d = sh();
  const scenes = [...d.scenes].sort((a, b) => a.no - b.no);
  let rn = 0;
  const rows = scenes.map(sc => {
    const list = sceneShots(sc.id);
    return `<tr class="scn"><td colspan="12">Scene ${sc.no} · ${esc(sc.name)}<span>${list.length} shot${list.length === 1 ? '' : 's'}</span></td></tr>` +
      list.map(s => {
        rn++;
        return `<tr class="${openShot === s.id ? 'open' : ''}" data-row="${s.id}">
        <td class="rn" data-open="${s.id}" title="Open shot">${rn}</td>
        <td class="num"><div contenteditable data-f="sceneNo" data-id="${s.id}">${sc.no}</div></td>
        <td class="num"><div contenteditable data-f="no" data-id="${s.id}">${s.no}</div></td>
        <td>${s.refs[0] ? picHTML(s.refs[0], 'zoom', `data-zoom="refs" data-id="${s.id}" data-i="0"`) : ''}</td>
        <td class="it"><div contenteditable data-f="line" data-id="${s.id}" data-ph="No line">${esc(s.line)}</div></td>
        <td><div contenteditable data-f="desc" data-id="${s.id}" data-ph="Describe the shot">${esc(s.desc)}</div></td>
        <td class="pick" data-open="${s.id}" title="Open the shot to change its cameras">${camsText(s).map(x => `<span class="ch">${esc(x)}</span>`).join('') || '<span class="muted">—</span>'}</td>
        <td><div contenteditable data-f="move" data-id="${s.id}" data-ph="Camera movement">${esc(s.move)}</div></td>
        <td class="pick" data-pick="actors" data-id="${s.id}">${chips('actors', s.actors)}</td>
        <td class="pick" data-pick="props" data-id="${s.id}">${chips('props', s.props, x => x.status === 'need' ? 'need' : '')}</td>
        <td class="pick" data-pick="gear" data-id="${s.id}">${chips('gear', s.gear)}</td>
        <td class="pick" data-pick="locations" data-id="${s.id}">${esc(findIn('locations', s.location)?.name || '')}</td></tr>`;
      }).join('');
  }).join('');
  return `<div class="sheetwrap"><table class="sh" style="width:${colW().reduce((a, b) => a + b, 0)}px">
    <colgroup>${colW().map(w => `<col style="width:${w}px">`).join('')}</colgroup>
    <tr><th><span class="colrs" data-col="0" title="Drag to resize"></span></th><th>Scene<span class="colrs" data-col="1" title="Drag to resize"></span></th><th>Shot<span class="colrs" data-col="2" title="Drag to resize"></span></th><th>Ref<span class="colrs" data-col="3" title="Drag to resize"></span></th><th>Line<span class="colrs" data-col="4" title="Drag to resize"></span></th><th>Shot desc<span class="colrs" data-col="5" title="Drag to resize"></span></th><th><span class="grp">Camera</span>Cameras<span class="colrs" data-col="6" title="Drag to resize"></span></th><th><span class="grp">Camera</span>Movement<span class="colrs" data-col="7" title="Drag to resize"></span></th><th>Actors<span class="colrs" data-col="8" title="Drag to resize"></span></th><th>Props<span class="colrs" data-col="9" title="Drag to resize"></span></th><th>Gear<span class="colrs" data-col="10" title="Drag to resize"></span></th><th>Location<span class="colrs" data-col="11" title="Drag to resize"></span></th></tr>
    ${rows}</table>
    <div class="addrowx" data-act="addshot">${ic('plus')}Add a row</div></div>
    <div class="muted" style="font-size:13px">Click a row number to open the shot</div>`;
}

/* ---------- shot drawer ---------- */
let openShot = null;
function drawer(id, keep) {
  openShot = id;
  const s = shot(id); if (!s) { openShot = null; return; }
  const d = sh();
  $('.scrim[data-act="closedr"]')?.remove(); $('.dr')?.remove();
  const el = document.createElement('div');
  const sec = (list, icon, title, body, addText) => `<div class="mini"><div class="gt">${ic(icon)}${title}<span class="c">${list}</span></div>${body}<div class="addl" data-pick="${addText}" data-id="${s.id}">${ic('plus')}${addText === 'locations' ? 'Choose' : 'Add'}</div></div>`;
  const acts = s.actors.map((aid, i) => { const a = findIn('actors', aid); return a ? `<div class="mi"><span class="av" style="background:${AV[d.actors.indexOf(a) % AV.length]}">${esc(a.name[0])}</span>${esc(a.name)}<span class="sub">· ${esc(a.role)}</span><span class="x" data-rm="actors" data-x="${aid}">${ic('x')}</span></div>` : ''; }).join('') || '<div class="mi muted">None</div>';
  const loc = findIn('locations', s.location);
  const locs = loc ? `<div class="mi">${picHTML(loc.pic, 'zoom', `data-zoom="item" data-list="locations" data-id="${loc.id}"`)}${esc(loc.name)}<span class="sub">· ${esc(loc.sub)}</span></div>` : '<div class="mi muted">Not set</div>';
  const props = s.props.map(pid => { const p = findIn('props', pid); return p ? `<div class="mi">${picHTML(p.pic, 'zoom', `data-zoom="item" data-list="props" data-id="${p.id}"`)}${esc(p.name)}<span class="st ${p.status === 'need' ? 'need' : 'have'}" data-propst="${p.id}">${p.status === 'need' ? 'To get' : 'Got'}</span><span class="x" data-rm="props" data-x="${pid}" style="margin-left:6px">${ic('x')}</span></div>` : ''; }).join('') || '<div class="mi muted">None</div>';
  const gear = s.gear.map(gid => { const g = findIn('gear', gid); return g ? `<div class="mi">${esc(g.name)}<span class="x" data-rm="gear" data-x="${gid}">${ic('x')}</span></div>` : ''; }).join('') || '<div class="mi muted">None</div>';
  el.innerHTML = `<div class="scrim ${keep ? 'kept' : ''}" data-act="closedr"></div><div class="dr ${keep ? 'kept' : ''}">
    <div class="dh"><span class="badge">${label(s)}</span><h2>${esc(s.title) || 'Untitled shot'}</h2><div class="btn" style="width:40px;height:40px;padding:0;justify-content:center" data-act="closedr">${ic('x', 'i')}</div></div>
    <div class="body">
      <div class="two"><div><div class="lbl">Scene no.</div><select class="fi" data-f="sceneId" data-id="${s.id}">${[...d.scenes].sort((a, b) => a.no - b.no).map(sc => `<option value="${sc.id}" ${sc.id === s.sceneId ? 'selected' : ''}>${sc.no} · ${esc(sc.name)}</option>`).join('')}</select></div>
        <div><div class="lbl">Shot no.</div><input class="fi" type="number" min="1" data-f="no" data-id="${s.id}" value="${s.no}"></div></div>
      <div><div class="lbl">Shot name</div><input class="fi" data-f="title" data-id="${s.id}" value="${esc(s.title)}" placeholder="Name this shot"></div>
      <div><div class="lbl">${ic('quote')}Line from the script</div><textarea class="fi q" rows="1" data-f="line" data-id="${s.id}" placeholder="No line">${esc(s.line)}</textarea></div>
      <div><div class="lbl">Shot description</div><textarea class="fi" rows="1" data-f="desc" data-id="${s.id}" placeholder="What happens in the shot">${esc(s.desc)}</textarea></div>
      <div class="grpbox"><div class="gt">${ic('cam')}Cameras</div>
        <div><div class="lbl">Cameras on this shot</div><div class="scams">${shotCamsHTML(s)}</div></div>
        <div><div class="lbl">Camera movement</div><textarea class="fi" rows="1" data-f="move" data-id="${s.id}" placeholder="How the camera moves">${esc(s.move)}</textarea></div>
      </div>
      <div class="rows4">
        ${sec(s.actors.length, 'user', 'Actors', acts, 'actors')}
        ${sec(loc ? 1 : 0, 'pin', 'Location', locs, 'locations')}
        ${sec(s.props.length, 'box', 'Props', props, 'props')}
        ${sec(s.gear.length, 'cam', 'Gear', gear, 'gear')}
      </div>
      <div><div class="lbl">Reference pictures</div><div class="refs">${s.refs.map((p, i) => picHTML(p, 'zoom', `data-zoom="refs" data-id="${s.id}" data-i="${i}"`).replace('></div>', `><span class="x" data-rmref="${i}">${ic('x')}</span></div>`)).join('')}<div class="drop" data-act="addref">${ic('upload')}Add pictures</div></div></div>
      <div><div class="lbl">${ic('cube')}3D set</div><div class="att3d">From scene ${sceneOf(s).no}:&nbsp;${setChip(scene(s.sceneId))}${setOf(scene(s.sceneId)) ? `<span class="setbtn" data-open3d="${setOf(scene(s.sceneId)).id}" style="margin-left:auto">${ic('cube', 'i s')}Open in 3D</span>` : ''}</div></div>
    </div>
    <div class="df"><div class="btn danger" data-act="delshot">${ic('trash')}Delete shot</div><div class="btn pri ml" data-act="closedr">Done</div></div></div>`;
  document.body.append(...el.children);
  growAll($('.dr'));
  if (!keep) $('.dr [data-f="title"]')?.focus();
}
function markOpenRow() { $$('tr.open').forEach(r => r.classList.remove('open')); $(`tr[data-row="${openShot}"]`)?.classList.add('open'); }
function closeDrawer() { openShot = null; $('.scrim[data-act="closedr"]')?.remove(); $('.dr')?.remove(); render(); }

/* ---------- picker popover ---------- */
/* Framing: type anything; the list under the box suggests the usual ones and narrows as you type. */
function frameSuggest(inp) {
  $('.pop.sugg')?.remove(); inp.setAttribute('aria-expanded', 'false');
  const q = inp.value.trim().toLowerCase(), list = FRAMES.filter(f => !q || f.toLowerCase().includes(q));
  if (!list.length || (list.length === 1 && list[0].toLowerCase() === q)) return;
  const pop = document.createElement('div'); pop.className = 'pop sugg'; pop.setAttribute('role', 'listbox');
  pop.innerHTML = list.map(f => `<div class="it" role="option" data-frame="${esc(f)}">${esc(f)}</div>`).join('');
  pop.style.width = Math.max(180, inp.offsetWidth) + 'px';
  pop.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); const it = e.target.closest('[data-frame]'); if (it) pickFrame(inp, it.dataset.frame); });
  document.body.append(pop); placePop(pop, inp); inp.setAttribute('aria-expanded', 'true');
}
function pickFrame(inp, v) {
  inp.value = v; const en = shotCams(shot(openShot))[Number(inp.dataset.i)];
  if (en) { en.frame = v; save(); softRefresh(); }
  $('.pop.sugg')?.remove(); inp.setAttribute('aria-expanded', 'false');
}
document.addEventListener('focusin', e => { if (e.target.matches('.dr input[data-scf="frame"]')) frameSuggest(e.target); });
document.addEventListener('focusout', e => { if (e.target.matches('.dr input[data-scf="frame"]')) setTimeout(() => { if (document.activeElement !== e.target) $('.pop.sugg')?.remove(); }, 0); });
document.addEventListener('keydown', e => {
  const inp = e.target; if (!inp.matches || !inp.matches('.dr input[data-scf="frame"]')) return;
  const pop = $('.pop.sugg'), its = pop ? $$('.it', pop) : [], k = its.findIndex(x => x.classList.contains('hi'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!pop) { frameSuggest(inp); return; }
    const n = e.key === 'ArrowDown' ? (k + 1) % its.length : (k <= 0 ? its.length - 1 : k - 1);
    its.forEach((x, j) => x.classList.toggle('hi', j === n)); its[n]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') { e.preventDefault(); if (k >= 0) pickFrame(inp, its[k].dataset.frame); else { pop?.remove(); inp.blur(); } }
  else if (e.key === 'Escape' && pop) { e.preventDefault(); e.stopPropagation(); pop.remove(); inp.setAttribute('aria-expanded', 'false'); }
});
function closePop() { $('.pop')?.remove(); $$('.popopen').forEach(x => x.classList.remove('popopen', 'up')); }
/* Place a menu right under its button, or right above it when there's no room below; the button's chevron points
   the way the menu opened, and the menu grows from the button. */
function placePop(pop, anchor) {
  const r = anchor.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
  const up = r.bottom + 6 + h > innerHeight - 8 && r.top - 6 - h >= 8;
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  pop.style.top = (up ? r.top - 6 - h : Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px';
  pop.style.transformOrigin = up ? 'bottom left' : 'top left';
  anchor.classList.add('popopen'); anchor.classList.toggle('up', up);
}
function picker(anchor, list, shotId) {
  closePop();
  const s = shot(shotId), d = sh();
  const single = list === 'locations';
  const names = { actors: 'actor', props: 'prop', gear: 'gear', locations: 'location' };
  const pop = document.createElement('div'); pop.className = 'pop';
  const draw = (q = '') => {
    const sel = single ? [s.location] : s[list];
    const items = d[list].filter(x => x.name.toLowerCase().includes(q.toLowerCase()));
    pop.innerHTML = `<input placeholder="Find or add a ${names[list]}…" value="${esc(q)}">` +
      items.map(x => `<div class="it ${single ? 'one' : ''} ${sel.includes(x.id) ? 'on' : ''}" data-pid="${x.id}"><span class="${single ? 'tick' : 'ckb'}">${sel.includes(x.id) ? ic('check') : ''}</span>${esc(x.name)}</div>`).join('') +
      (q && !d[list].some(x => x.name.toLowerCase() === q.toLowerCase()) ? `<div class="it" data-new="1">${ic('plus')}Add “${esc(q)}”</div>` : '');
    const inp = pop.querySelector('input'); inp.focus(); inp.setSelectionRange(q.length, q.length);
    inp.oninput = () => draw(inp.value);
    inp.onkeydown = e => { if (e.key === 'Enter' && inp.value.trim()) addNew(inp.value.trim()); if (e.key === 'Escape') closePop(); };
  };
  const toggle = id => {
    if (single) s.location = s.location === id ? null : id;
    else s[list] = s[list].includes(id) ? s[list].filter(x => x !== id) : [...s[list], id];
    save(); refreshUnder();
  };
  const addNew = name => {
    const item = newItem(d, list, name);
    d[list].push(item); toggle(item.id); draw('');
  };
  pop.addEventListener('mousedown', e => e.stopPropagation());
  pop.addEventListener('click', e => {
    const it = e.target.closest('.it'); if (!it) return;
    if (it.dataset.new) addNew(pop.querySelector('input').value.trim());
    else { toggle(it.dataset.pid); if (single) closePop(); else draw(pop.querySelector('input').value); }
  });
  document.body.append(pop);
  draw(); placePop(pop, anchor);
}
document.addEventListener('mousedown', e => { if (!e.target.closest('.pop')) closePop(); });
