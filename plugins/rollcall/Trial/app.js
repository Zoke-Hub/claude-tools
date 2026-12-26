/* RollCall · by Zoke.
   Holds: which page shows, the side menu, full screen, and what every click, edit and key on the pages does. Starts the app.
   Needs: every file above, loaded before it.
   Gives: route, render, refreshUnder, toggleFullscreen, fsLabel, fsIcon. */
'use strict';
/* ---------- routing ---------- */
/* #ipad--<project> is the on-set view of one project (its QR code): the device opens that project, also when it has yet to arrive */
const route = () => { const h = location.hash.slice(1) || 'shots'; return h.startsWith('ipad') ? 'ipad' : h; };
function codeProject() { const m = location.hash.match(/^#ipad--([\w-]+)$/); if (m && window.RC?.show) { RC.show(m[1]); history.replaceState(null, '', '#ipad'); } }
window.addEventListener('hashchange', render);

/* ---------- full screen (button + Shift+~) ---------- */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsLabel = () => fsEl() ? 'Exit full screen' : 'Full screen';
const fsIcon = () => fsEl() ? 'shrink' : 'expand';
function fsBtn(kind) {
  const tip = `${fsLabel()} (Shift + ~)`;
  if (kind === 'nav') return `<div class="nav" data-act="fs" title="${tip}">${ic(fsIcon(), 'i')}<span class="fsl">${fsLabel()}</span><span class="kbs" aria-hidden="true"><kbd>Shift</kbd><kbd>~</kbd></span></div>`;
  if (kind === 'btn') return `<div class="btn ghost sm" data-act="fs" title="${tip}">${ic(fsIcon())}<span class="fsl">${fsLabel()}</span></div>`;
  return `<span class="click fsico" data-act="fs" title="${tip}" aria-label="${fsLabel()}">${ic(fsIcon(), 'i')}</span>`;
}
async function toggleFullscreen() {
  const d = document, root = d.documentElement;
  try {
    if (fsEl()) await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen());
    else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
    else throw new Error('unsupported');
  } catch {
    toast(d.fullscreenEnabled === false
      ? 'Full screen is blocked inside this frame: open RollCall in its own tab, or use the browser’s full screen'
      : 'This browser can’t go full screen here');
  }
}
/* In the Claude app the top of the window stays the strip it is dragged by, even with this page full screen over it: clicks there never
   reach the page. So in full screen there, every screen starts below that strip (--top in app.css). A browser needs none of this. */
const IN_CLAUDE = CSS.supports('-electron-corner-smoothing', 'system-ui') || /\b(Claude|Electron)\//.test(navigator.userAgent);
function syncFsButtons() {
  document.documentElement.classList.toggle('inapp', IN_CLAUDE && !!fsEl());
  $$('[data-act="fs"]').forEach(b => {
    b.title = `${fsLabel()} (Shift + ~)`; b.setAttribute('aria-label', fsLabel());
    const l = b.querySelector('.fsl'); if (l) l.textContent = fsLabel();
    const u = b.querySelector('use'); if (u) u.setAttribute('href', '#' + fsIcon());
  });
}
document.addEventListener('fullscreenchange', syncFsButtons);
document.addEventListener('webkitfullscreenchange', syncFsButtons);
document.addEventListener('keydown', e => {
  if (!(e.shiftKey && (e.code === 'Backquote' || e.key === '~')) || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; // let ~ be typed in fields
  e.preventDefault(); toggleFullscreen();
});

function sideHTML(active) {
  const d = sh();
  const nav = (k, icon, text, extra = '') => `<div class="nav ${active === k ? 'on' : ''}" data-go="${k}" title="${text}">${ic(icon, 'i')}${text}${extra}</div>`;
  return `<div class="side">
    <div class="brand lk click" data-go="projects">${MARK}<p class="stack"><span class="nm">RollCall</span><span class="by">by Zoke</span></p></div>
    <div class="syncwrap" data-syncst>${window.RC ? RC.statusHTML() : ''}</div>
    <div class="shootname click" data-go="projects" title="All projects">${esc(d.name)} · ${esc(d.date)}</div>
    ${nav('shots', 'list', 'Shots', `<span class="c">${d.shots.length}</span>`)}
    ${nav('order', 'sort', 'Shooting order')}
    ${nav('breakdown', 'layers', 'Breakdown')}
    ${nav('day', 'clap', 'Shoot day')}
    ${nav('sets', 'cube', '3D sets')}
    <div class="spacer"></div>
    ${nav('ipad', 'tablet', 'On-set view')}
    <div class="nav" data-act="qr" title="Open the on-set view on a phone or an iPad">${ic('link', 'i')}Open on a device</div>
    <div class="nav" data-act="help" title="What to try">${ic('info', 'i')}What to try</div>
    ${fsBtn('nav')}
  </div>`;
}

const VIEWS = { projects: shootsHTML, shots: shotsHTML, order: orderHTML, breakdown: breakdownHTML, day: dayHTML, sets: threeHTML };
/* a 3D set's own code: #cam--<project>--<set> opens that set's phone camera */
const phoneHash = () => { const m = location.hash.match(/^#cam--([\w-]+?)--([\w-]+)$/); return m && [m[1], m[2]]; }, closers = {};
/* Drawing a page again keeps its lists where they were: a shoot has hundreds of rows, and other devices' changes redraw the page at any time.
   Another page, project or view starts at its top; the on-set view brings the shot being filmed into sight when it changes. */
const scrolled = () => $$('.main, .sheetwrap, .queue, .cur, .ipadwrap').map(e => [e.classList[0], e.scrollTop, e.scrollLeft]);
const putBack = was => was.forEach(([c, t, l]) => { const e = $('.' + c); if (e) { e.scrollTop = t; e.scrollLeft = l; } });
let drawn = [];
function render() {
  const was = scrolled(), [page, now] = drawn; drawPage();
  drawn = [[route(), S.cur, S.ui.shotView].join(), nowShot()?.id];
  const same = page === drawn[0]; if (same) putBack(route() === 'ipad' && now !== drawn[1] ? was.filter(x => x[0] === 'queue') : was);
  if (route() === 'ipad' && !(same && now === drawn[1])) showNow('.queue', '.q.on');
}
function showNow(list, row) {                      // only that list scrolls, and only when the row is out of sight
  const l = $(list), e = $(row); if (!l || !e) return; const a = l.getBoundingClientRect(), b = e.getBoundingClientRect();
  if (b.top < a.top + 40 || b.bottom > a.bottom - 60) l.scrollTop += b.top - a.top - (a.height - b.height) / 2;
  if (b.left < a.left || b.right > a.right) l.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
}
function drawPage() {
  codeProject(); const r = route();
  closePop();
  const app = $('#app');
  const ph = phoneHash(); if (ph) { app.innerHTML = ''; import('./phone.js').then(m => { if (!phoneHash()) return; m.openPhone(ph[0], ph[1]); m.phoneChanged(); closers.phone = m.closePhone; }).catch(e => toast('Couldn’t open the phone camera: ' + (e?.message || e))); return; }
  if (closers.phone) { closers.phone(); closers.phone = null; }
  if (r === 'ipad') { if (openShot) { openShot = null; $('.scrim[data-act="closedr"]')?.remove(); $('.dr')?.remove(); } app.innerHTML = ipadHTML(); afterIpad(); return; }
  const v = VIEWS[r] || shotsHTML;
  const home = r === 'projects';
  app.innerHTML = (home ? '' : sideHTML(r)) + `<div class="main">${home ? '' : mtopHTML()}${v()}</div>`;
  growAll(app);
  if (r === 'order') wireDrag('.seq', '.srow', ids => { sh().order = ids; save(); render(); });
  if (openShot) drawer(openShot, true);
}

/* phone only: which project, and a way back to the list */
function mtopHTML() {
  return `<div class="mtop">${MARK}<span class="click" data-go="projects">${esc(sh().name)} · ${esc(sh().date)} ▾</span><span class="ml click" data-act="help" title="What to try">${ic('info', 'i')}</span>${fsBtn('icon')}</div>`;
}

function refreshUnder() {
  // re-render the page under the drawer/popover without losing them
  const was = scrolled();
  const pop = $('.pop'); if (pop) pop.remove();
  const keepDr = openShot;
  const r = route();
  if (r !== 'projects' && VIEWS[r]) { $('.main').innerHTML = mtopHTML() + VIEWS[r](); growAll($('.main')); if (r === 'order') wireDrag('.seq', '.srow', ids => { sh().order = ids; save(); render(); }); }
  $('.side')?.replaceWith(Object.assign(document.createElement('div'), { innerHTML: sideHTML(r) }).firstElementChild);
  if (keepDr) { const sc = $('.dr .body')?.scrollTop; drawer(keepDr, true); if (sc) $('.dr .body').scrollTop = sc; }
  putBack(was); if (pop) document.body.append(pop);
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  const qc = t.closest('[data-scenecam]'); if (qc) { qrModal(qc.dataset.scenecam); return; }
  const o3 = t.closest('[data-open3d]'); if (o3) { open3d(o3.dataset.open3d); return; }
  const v3 = t.closest('[data-view3d]'); if (v3) { open3d(v3.dataset.view3d, { view: true, shot: v3.dataset.shot }); return; }
  const go = t.closest('[data-go]');
  const act = t.closest('[data-act]')?.dataset.act;
  const d = sh();
  if (act === 'closeqr') { $$('.scrim,.modal').forEach(x => x.remove()); }
  if (go) { if (openShot && !t.closest('.dr')) { openShot = null; $('.scrim[data-act="closedr"]')?.remove(); $('.dr')?.remove(); } location.hash = '#' + go.dataset.go; return; }

  const ss = t.closest('[data-shootset]');
  if (ss) { shootSettings(ss.dataset.shootset); return; }
  const shootEl = t.closest('[data-shoot]');
  if (shootEl) { S.cur = shootEl.dataset.shoot; save(); location.hash = '#shots'; render(); return; }
  const zm = t.closest('[data-zoom]');
  if (zm && !t.closest('[data-rmref]') && !dragMoved) { viewer(zoomSet(zm)); return; }
  const op = t.closest('[data-open]');
  if (op && !t.closest('[contenteditable]')) { drawer(op.dataset.open); markOpenRow(); return; }
  const view = t.closest('[data-view]');
  if (view) { S.ui.shotView = view.dataset.view; save(); render(); return; }
  const sp = t.closest('[data-setpick]');
  if (sp) { setPicker(sp, sp.dataset.setpick); return; }
  const ds = t.closest('[data-delset]');
  if (ds) { const x = d.sets.find(y => y.id === ds.dataset.delset), i = d.sets.indexOf(x), was = d.scenes.filter(sc => sc.setId === x.id); const gone = (d.moves || []).filter(m => m.set === x.id); d.sets.splice(i, 1); d.moves = (d.moves || []).filter(m => m.set !== x.id); was.forEach(sc => sc.setId = null); save(); refreshUnder(); toast(`Removed “${x.name}”`, () => { d.sets.splice(i, 0, x); d.moves.push(...gone); was.forEach(sc => sc.setId = x.id); save(); refreshUnder(); }); return; }
  const pk = t.closest('[data-pick]');
  if (pk) { picker(pk, pk.dataset.pick, pk.dataset.id); return; }
  const rmx = t.closest('[data-rm]');
  if (rmx) { const s = shot(openShot); s[rmx.dataset.rm] = s[rmx.dataset.rm].filter(x => x !== rmx.dataset.x); save(); refreshUnder(); return; }
  const rr = t.closest('[data-rmref]');
  if (rr) { const s = shot(openShot), i = +rr.dataset.rmref, [gone] = s.refs.splice(i, 1); save(); refreshUnder(); toast('Picture removed', () => { s.refs.splice(i, 0, gone); save(); refreshUnder(); }); return; }
  const dsc = t.closest('[data-delscene]');
  if (dsc) { const i = d.scenes.findIndex(x => x.id === dsc.dataset.delscene), sc = d.scenes[i]; if (!sc || d.shots.some(s => s.sceneId === sc.id)) { refreshUnder(); return; } d.scenes.splice(i, 1); save(); refreshUnder(); toast(`Scene ${sc.no} removed`, () => { d.scenes.splice(i, 0, sc); save(); refreshUnder(); }); return; }
  const scr = t.closest('[data-scrm]'); if (scr) { const s = shot(openShot); shotCams(s).splice(Number(scr.dataset.scrm), 1); save(); refreshUnder(); return; }
  const ps = t.closest('[data-propst]');
  if (ps) { const p = findIn('props', ps.dataset.propst); p.status = p.status === 'need' ? 'have' : 'need'; save(); refreshUnder(); return; }
  const pack = t.closest('[data-pack]');
  if (pack) { const g = findIn('gear', pack.dataset.pack); g.packed = !g.packed; save(); refreshUnder(); return; }
  const del = t.closest('[data-del]');
  if (del) {
    const list = del.dataset.del, id = del.dataset.x, one = list === 'locations', at = d[list].findIndex(x => x.id === id), gone = d[list][at]; if (!gone) { refreshUnder(); return; }
    const used = d.shots.filter(s => one ? s.location === id : s[list].includes(id)), spot = new Map(used.map(s => [s.id, one ? 0 : s[list].indexOf(id)]));
    d[list] = d[list].filter(x => x.id !== id);
    used.forEach(s => { if (one) s.location = null; else s[list] = s[list].filter(x => x !== id); });
    save(); refreshUnder(); toast(`Removed ${gone.name ? `“${gone.name}”` : ''}${used.length ? ` from ${used.length} shot${used.length > 1 ? 's' : ''}` : ''}`, () => {
      d[list].splice(at, 0, gone); d.shots.forEach(s => { if (!spot.has(s.id)) return; if (one) s.location ||= id; else if (!s[list].includes(id)) { const a = [...s[list]]; a.splice(spot.get(s.id), 0, id); s[list] = a; } });
      save(); refreshUnder(); }); return;
  }
  const addbd = t.closest('[data-addbd]');
  if (addbd) {
    const list = addbd.dataset.addbd, item = newItem(d, list, '');
    d[list].push(item); save(); refreshUnder();
    $(`[data-bd="${list}"][data-id="${item.id}"][data-f="name"]`)?.focus(); return;
  }
  const cur = t.closest('[data-cur]');
  if (cur && !dragMoved) { goShot(d, cur.dataset.cur); save(); render(); return; }
  const chk = t.closest('[data-chk]');
  if (chk) { const s = nowShot(d); s.checked = s.checked || {}; s.checked[chk.dataset.chk] = !s.checked[chk.dataset.chk]; save(); render(); return; }
  const dt = t.closest('[data-deltake]');
  if (dt) { const i = d.takes.findIndex(x => x.id === dt.dataset.deltake); if (i < 0) { render(); return; } const [gone] = d.takes.splice(i, 1); save(); render(); toast(`Take ${gone.n} deleted`, () => { d.takes.splice(i, 0, gone); save(); render(); }); return; }
  const et = t.closest('[data-edittake]'); if (et) { takeDialog(et.dataset.edittake); return; }
  const cr = t.closest('[data-camroll]');
  if (cr) { const id = cr.dataset.camroll, r = rolling(d); d.rolling = r.includes(id) ? r.filter(x => x !== id) : [...r, id]; if (!d.rolling.length) { d.rolling = [id]; toast('At least one camera rolls'); } save(); redrawCams(); return; }
  const cn = t.closest('[data-camnum]'); if (cn) { const c = camById(cn.dataset.cam); if (c) { setCamNext(c, camNext(c) + Number(cn.dataset.camnum)); save(); redrawCams(); } return; }
  const cst = t.closest('[data-camset]'); if (cst) { camDialog(cst.dataset.camset); return; }

  switch (act) {
    case 'qr': qrModal(); break;
    case 'help': helpDialog(); break;
    case 'fs': toggleFullscreen(); break;
    case 'newset': ask({ title: 'Name the new 3D set', input: true, value: '', ok: 'Create' }).then(n => { if (!n) return; d.sets.push({ id: uid(), name: n }); save(); refreshUnder(); }); break;
    case 'sameset': {
      if (!d.sets.length) { toast('Make a set first'); break; }
      const first = d.sets[0];
      ask({ title: 'Use one set for every scene?', text: `Every scene will use “${first.name}”. You can change any scene afterwards.`, ok: 'Use for all' }).then(y => { if (!y) return; d.scenes.forEach(sc => sc.setId = first.id); save(); refreshUnder(); });
      break;
    }
    case 'copylink': { const l = appLink() + '#' + (t.closest('[data-hash]')?.dataset.hash || 'ipad'); navigator.clipboard.writeText(l).then(() => toast('Link copied'), () => ask({ title: 'Link', copy: l, cancel: 'Close' })); break; }
    case 'import': closePop(); importProject(); break;
    case 'newshoot': newMenu(t.closest('[data-act]')); break;
    case 'newblank': {
      closePop();
      const n = blankProject('New project', today(), PICS[S.shoots.length % 8]);
      ask({ title: 'Name the project', input: true, value: 'New project', ok: 'Create' }).then(name => { if (name === null) return; n.name = name || 'New project'; S.shoots.push(n); S.cur = n.id; save(); location.hash = '#shots'; render(); }); break;
    }
    case 'addscene': { const no = Math.max(0, ...d.scenes.map(s => s.no)) + 1; d.scenes.push({ id: uid(), no, name: '' }); save(); render(); $(`[data-scene-name="${d.scenes.at(-1).id}"]`)?.focus(); break; }
    case 'addshot': {
      const scId = t.closest('[data-scene]')?.dataset.scene || [...d.scenes].sort((a, b) => b.no - a.no)[0]?.id || (d.scenes.push({ id: uid(), no: 1, name: 'Scene 1' }), d.scenes[0].id);
      const no = Math.max(0, ...d.shots.filter(s => s.sceneId === scId).map(s => s.no)) + 1;
      const s = { id: uid(), sceneId: scId, no, title: '', line: '', desc: '', cams: [{ cam: cams(d)[0].id, lens: '', frame: '' }], move: '', actors: [], props: [], gear: [], location: null, refs: [], checked: {} };
      d.shots.push(s); d.order.push(s.id); save(); render(); drawer(s.id); break;
    }
    case 'closedr': closeDrawer(); break;
    case 'delshot': {
      const s = shot(openShot), tk = d.takes.filter(x => x.shotId === s.id), od = inOrder().map(x => x.id), oi = od.indexOf(s.id);
      d.shots = d.shots.filter(x => x !== s); d.takes = d.takes.filter(x => x.shotId !== s.id); d.order = od.filter(x => x !== s.id); save(); closeDrawer();
      toast(`Deleted ${label(s)}`, () => { d.shots.push(s); d.takes.push(...tk); d.order.splice(oi, 0, s.id); save(); render(); });
      break;
    }
    case 'shotaddcam': {
      const s = shot(openShot), list = shotCams(s), free = cams(d).find(c => !list.some(e => e.cam === c.id));
      if (free) { list.push({ cam: free.id, lens: '', frame: '' }); save(); refreshUnder(); break; }
      const c = newCam(d); cams(d).push(c); list.push({ cam: c.id, lens: '', frame: '' }); save(); refreshUnder(); camDialog(c.id, true); break;
    }
    case 'addref': pickImages(ps => { shot(openShot).refs.push(...ps); save(); refreshUnder(); }); break;
    case 'ordscript': { const was = d.order; d.order = byScript().map(s => s.id); save(); render(); toast('Back to script order', () => { d.order = was; save(); render(); }); break; }
    case 'addcam': {
      const cs = cams(d), c = newCam(d), roll = rolling(d); cs.push(c); d.rolling = [...roll, c.id]; save(); redrawCams(); camDialog(c.id, true); break;
    }
    case 'logtake': {
      const files = {}, s = nowShot(d); if (!s) break; d.current = s.id;
      rolling(d).forEach(id => { const c = camById(id), n = camNext(c); files[id] = camFile(c, n); c.next = n + 1; });
      d.takes.push({ id: uid(), shotId: d.current, n: nextTakeNo(d.current), files, note: '', time: nowHM(), at: Date.now() });
      save(); render(); if (!matchMedia('(pointer: coarse)').matches) $('.tr.new textarea')?.focus({ preventScroll: true }); break;   // on a touch screen the keyboard would cover the page after every take
    }
    case 'nextshot': case 'prevshot': {
      const list = inOrder(), i = list.indexOf(nowShot(d)) + (act === 'nextshot' ? 1 : -1);
      if (list[i]) { goShot(d, list[i].id); save(); render(); } break;
    }
    case 'tonow': showNow('.main', '.lg.isnow'); break;
    case 'export': sheetDialog('take'); break;
    case 'callsheet': sheetDialog('call'); break;
    case 'exportshots': sheetDialog('shots', false); break;
    case 'exportorder': sheetDialog('shots', true); break;
  }
});

// typing: drawer fields, list cells, breakdown names, take notes, scene names
document.addEventListener('input', e => {
  const t = e.target, d = sh();
  if (t.matches('.dr [data-f]')) {
    const s = shot(t.dataset.id), f = t.dataset.f;
    if (f === 'no') s.no = Math.max(1, parseInt(t.value, 10) || 1);
    else if (f === 'sceneId') s.sceneId = t.value;
    else s[f] = t.value;
    save();
    if (f === 'title') $('.dr .dh h2').textContent = t.value || 'Untitled shot';
    if (f === 'no' || f === 'sceneId') $('.dr .badge').textContent = label(s);
    softRefresh();
  }
  if (t.matches('[data-tnote]')) { const tk = d.takes.find(x => x.id === t.dataset.tnote); tk.note = t.value; save(); }
  if (t.matches('.dr input[data-scf="frame"]')) { const en = shotCams(shot(openShot))[Number(t.dataset.i)]; if (en) { en.frame = t.value; save(); softRefresh(); } frameSuggest(t); }
});
document.addEventListener('change', e => {
  const t = e.target, d = sh();
  if (t.matches('.dr [data-scf]')) {
    const s = shot(openShot), en = shotCams(s)[Number(t.dataset.i)]; if (!en) return;
    if (t.dataset.scf === 'lens' && t.value === '__add') { ask({ title: 'Add a lens', input: true, ok: 'Add' }).then(l => { if (l) { if (!d.lenses.includes(l)) d.lenses.push(l); en.lens = l; } save(); refreshUnder(); }); return; }
    en[t.dataset.scf] = t.value; save(); refreshUnder(); return;
  }
  if (t.matches('.dr select[data-f="sceneId"]')) refreshUnder();
});
document.addEventListener('focusout', e => {
  const t = e.target, d = sh();
  if (!t.isContentEditable) return;
  const v = t.innerText.replace(/\n+$/, '').trim();
  if (t.dataset.sceneName) { scene(t.dataset.sceneName).name = v; save(); return; }
  if (t.dataset.setname) { const x = sh().sets.find(y => y.id === t.dataset.setname); if (x) { x.name = v || x.name; save(); setTimeout(refreshUnder, 0); } return; }
  if (t.dataset.take) { d.takes.find(x => x.id === t.dataset.take).note = v; save(); return; }
  if (t.dataset.bd) { findIn(t.dataset.bd, t.dataset.id)[t.dataset.f] = v; save(); setTimeout(refreshUnder, 0); return; }
  if (t.closest('table.sh') && t.dataset.f) {
    const s = shot(t.dataset.id), f = t.dataset.f;
    if (f === 'sceneNo') {
      const n = parseInt(v, 10); if (!n) { setTimeout(refreshUnder, 0); return; }
      let sc = d.scenes.find(x => x.no === n); if (!sc) { sc = { id: uid(), no: n, name: '' }; d.scenes.push(sc); }
      s.sceneId = sc.id;
    } else if (f === 'no') s.no = Math.max(1, parseInt(v, 10) || s.no);
    else s[f] = v;
    save(); setTimeout(refreshUnder, 0);
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { const dl = $('.dlg'); if (dl) { ($('[data-dlg="no"]', dl) || $('.dlg-scrim'))?.click(); return; } if ($('.pop')) closePop(); else if ($('.modal')) $$('.scrim,.modal').forEach(x => x.remove()); else if (openShot) closeDrawer(); }
  if (e.key === 'Enter' && e.target.isContentEditable && !e.shiftKey) { e.preventDefault(); e.target.blur(); }
});
let softT;
function softRefresh() {
  // update the page under the drawer while typing, without touching the drawer
  clearTimeout(softT);
  softT = setTimeout(() => {
    const r = route(), card = r === 'shots' && openShot && shot(openShot) && $(`.c2[data-open="${openShot}"]`);
    if (card) { card.outerHTML = cardHTML(shot(openShot)); return; }      // only this shot's card: drawing 150 of them at every pause holds up typing on an iPad
    // not the 3D sets page: redrawing it would reload the set
    if (r !== 'projects' && r !== 'sets' && VIEWS[r] && $('.main')) { const was = scrolled(); $('.main').innerHTML = mtopHTML() + VIEWS[r](); growAll($('.main')); putBack(was); }
  }, 250);
}

if (!location.hash) history.replaceState(null, '', '#shots');
try { if (!localStorage.getItem(SEEN) && route() !== 'ipad' && !phoneHash()) setTimeout(helpDialog, 300); } catch {}
render();
