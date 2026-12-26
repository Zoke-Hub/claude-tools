/* RollCall · by Zoke.
   Holds: the Projects page, the New project menu, project settings, export and import of a project as one file, dropping a file on the page.
   Needs: core.js, dialogs.js; props.js for added 3D props in a file.
   Gives: shootsHTML, newMenu, shootSettings, exportProject, importFile, saveFile, walkObjs (sync.js uses it). */
'use strict';
function newMenu(anchor) {
  if ($('.pop')) { closePop(); return; }
  const pop = document.createElement('div'); pop.className = 'pop menu'; pop.setAttribute('role', 'menu');
  const it = (act, icon, name, hint) => `<div class="it mi2" role="menuitem" data-act="${act}"><span class="tick">${ic(icon)}</span><span><span class="nm">${name}</span><span class="ht">${hint}</span></span></div>`;
  pop.innerHTML = it('newblank', 'plus', 'Blank project', 'Start from nothing') + `<div class="sep"></div>` + it('import', 'upload', 'Open a project file…', 'One saved with Export project. You can also drop the file anywhere here.');
  pop.addEventListener('mousedown', e => e.stopPropagation());
  document.body.append(pop); placePop(pop, anchor);
}
/* Drop a project file (.json from Export project) anywhere to open it. */
let dropDepth = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); if (++dropDepth === 1) { const o = document.createElement('div'); o.className = 'dropzone'; o.innerHTML = `<div>${ic('upload', 'i')}Drop a RollCall project file to open it</div>`; document.body.append(o); } });
document.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
document.addEventListener('dragleave', e => { if (!hasFiles(e)) return; if (--dropDepth <= 0) { dropDepth = 0; $('.dropzone')?.remove(); } });
document.addEventListener('drop', e => {
  if (!hasFiles(e)) return; e.preventDefault(); dropDepth = 0; $('.dropzone')?.remove();
  const f = [...e.dataTransfer.files].find(x => /\.json$/i.test(x.name) || x.type === 'application/json');
  if (f) importFile(f); else if (!e.taken) toast('Drop a project file saved with Export project (.json)');
});

/* ---------- export / import: one project as one file, pictures inside ---------- */
async function saveFile(filename, data) {
  let dl = null; try { if (window.claude && typeof window.claude.use === 'function') dl = await window.claude.use('downloads'); } catch {}
  if (dl) {
    try { await dl.save({ filename, data: data instanceof Blob ? data : new Blob([data]) }); return true; }
    catch (e) { if (!(e && e.code === 'declined')) toast('Could not save the file here' + (e && e.message ? ': ' + e.message : '')); return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename;
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return true;
}
const walkObjs = (v, fn) => { if (Array.isArray(v)) v.forEach(x => walkObjs(x, fn)); else if (v && typeof v === 'object') { fn(v); Object.values(v).forEach(x => walkObjs(x, fn)); } };
const toDataURL = blob => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(blob); });
async function exportProject(d) {
  toast('Preparing the file…');
  const all = !window.RC?.load || await RC.load(d.id);          // a project not open here may have changed, or never been here
  if (!all && arriving(d)) { toast('This project isn’t on this device yet. Connect first, then export it.'); return; }
  const p = JSON.parse(JSON.stringify(d)), imgs = [];
  walkObjs(p, o => { if (typeof o.img === 'string' && !o.img.startsWith('data:')) imgs.push(o); });
  const used = new Set((p.sets || []).flatMap(x => (x.build?.items || []).map(i => i.lib).filter(Boolean))), lib = JSON.parse(JSON.stringify((S.library || []).filter(e => used.has(e.id))));
  for (const e of lib) if (e.kind === 'model') { try { e.gltf = await (await import('./props.js')).modelText(e); delete e.src; delete e.asset; } catch {} }   // added 3D props used in its sets travel with it
  let missing = 0;
  for (const o of imgs) { try { o.img = await toDataURL(await (await fetch(o.img)).blob()); delete o.asset; } catch { missing++; } }
  const file = { app: 'RollCall', kind: 'project', version: 1, exported: new Date().toISOString(), project: p, library: lib };
  const name = fileBase(d, 'RollCall ' + new Date().toISOString().slice(0, 10)) + '.json';
  if (await saveFile(name, JSON.stringify(file))) toast(missing ? `Saved. ${missing} picture${missing > 1 ? 's' : ''} couldn't be put in the file.` : all ? 'Project saved as a file' : 'Saved as this device last had it: it is offline');
}
const SAFE_IMG = /^(data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+|\/_blob\/[\w-]+)$/;
function importProject() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { if (inp.files[0]) importFile(inp.files[0]); };
  inp.click();
}
async function importFile(f) {
  let file = null; try { file = JSON.parse(await f.text()); } catch {}
  const p = file && file.app === 'RollCall' && file.project;
  if (!p || typeof p !== 'object' || !Array.isArray(p.shots) || !Array.isArray(p.scenes)) { toast('That file isn\'t a RollCall project'); return; }
  for (const k of ['sets', 'scenes', 'shots', 'order', 'actors', 'props', 'gear', 'locations', 'lenses', 'takes', 'moves']) if (!Array.isArray(p[k])) p[k] = [];
  walkObjs(p, o => { if ('img' in o && !(typeof o.img === 'string' && SAFE_IMG.test(o.img))) delete o.img; if (typeof o.img === 'string' && o.img.startsWith('data:')) delete o.asset; });
  p.moves = p.moves.filter(m => m && [m.id, m.set, m.cam].every(x => /^[\w-]{1,40}$/.test(x)) && [m.t, m.d].every(x => Number.isFinite(x) && x >= 0) && /^[A-Za-z0-9+/=]*$/.test(m.s || ''));
  p.id = uid();                                       // always a new project: importing twice never overwrites one
  p.name = String(p.name || 'Imported project');
  if (S.shoots.some(x => x.name === p.name)) { const base = p.name; p.name = base + ' (imported)'; for (let k = 2; S.shoots.some(x => x.name === p.name); k++) p.name = `${base} (imported ${k})`; }
  for (const e of Array.isArray(file.library) ? file.library : []) {
    if (!e || !/^[\w-]{1,40}$/.test(e.id) || !['recipe', 'model'].includes(e.kind) || (S.library ||= []).some(x => x.id === e.id)) continue;
    const t = e.gltf; delete e.gltf; if (e.kind === 'model') { delete e.src; delete e.asset; if (typeof t !== 'string') continue; try { await RC.kv.put('model:' + e.id, t); } catch { continue; } } S.library.push(e);
  }
  S.shoots.push(p); S.cur = p.id; save(); location.hash = '#shots'; render();
  toast(`Opened “${p.name}”`);
}

/* ---------- shoot settings ---------- */
function shootSettings(id) {
  const d = S.shoots.find(x => x.id === id);
  const f = (k, label, v, type = 'text') => `<div><div class="lbl">${label}</div><input class="fi" type="${type}" data-k="${k}" value="${esc(v)}"></div>`;
  const { dlg, close } = openDlg(`
    <h3>Project settings</h3>
    ${f('name', 'Project name', d.name)}
    ${f('date', 'Shoot date', d.date)}
    <p>Cameras: ${cams(d).map(c => `${esc(camLabel(c))} (next ${esc(camFile(c))})`).join(', ')}. Add cameras and set their file names on the Shoot day page or the on-set view.</p>
    <div class="dlg-b">${S.shoots.length > 1 ? `<div class="btn danger" data-dlg="del">${ic('trash')}Delete project</div>` : ''}<div class="btn ghost" data-dlg="export" title="Save this project as one file: a backup, or to open it on another account">${ic('download')}Export project</div><div class="btn ml" data-dlg="no">Cancel</div><div class="btn pri" data-dlg="yes">Save</div></div>`, 'wide');
  const saveIt = () => {
    $$('input', dlg).forEach(i => { const k = i.dataset.k; d[k] = i.value.trim() || d[k]; });
    save(); close(); render(); toast('Saved');
  };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-dlg]'); if (!b) return;
    if (b.dataset.dlg === 'yes') saveIt();
    else if (b.dataset.dlg === 'no') close();
    else if (b.dataset.dlg === 'export') { close(); exportProject(d); }
    else if (b.dataset.dlg === 'del') delProject();
  });
  async function delProject() {                                 // all of it is fetched first, so nothing stays behind in the database and Undo has everything
    close(); const all = window.RC?.load ? RC.load(d.id) : true;
    if (all !== true) { toast('Deleting…'); if (!(await all)) { toast('A shared project can’t be deleted offline. Connect first.'); return; } }
    const i = S.shoots.indexOf(d);
    if (i < 0) { render(); return; }
    S.shoots.splice(i, 1); if (S.cur === d.id) S.cur = S.shoots[0].id; save(); render();
    toast(`Deleted “${d.name}”`, () => { S.shoots.splice(i, 0, d); save(); render(); });
  }
  dlg.addEventListener('keydown', e => { if (e.key === 'Enter') saveIt(); });
  $('.dlg-scrim').onclick = close;
  $('input', dlg).focus();
}

/* ---------- projects (stored as S.shoots) ---------- */
function shootsHTML() {
  setTimeout(() => window.RC?.freshen?.(), 0);
  return `<div class="projpage">
    <div class="head"><div class="brand lk" style="padding:0">${MARK}<p class="stack"><span class="nm">RollCall</span><span class="by">by Zoke</span></p></div>
      <span class="ml" data-syncst>${window.RC ? RC.statusHTML() : ''}</span><div class="btn ghost sm" data-act="help">${ic('info')}What to try</div>${fsBtn('btn')}</div>
    <div class="head"><div><h2>Projects</h2><div class="sub">${S.shoots.length} project${S.shoots.length === 1 ? '' : 's'} · ${window.RC && RC.status !== 'local' ? 'shared with your other devices' : 'on this device only'}</div></div><div class="btn pri ml" data-act="newshoot">${ic('plus', 'i')}New project</div></div>
    <div class="shoots">
      ${S.shoots.map(s => `<div class="shoot" data-shoot="${s.id}"><span class="gear" data-shootset="${s.id}" title="Project settings">${ic('gear', 'i')}</span><div class="pic ${s.cover}"></div><div class="b"><h3>${esc(s.name)}</h3><div class="m"><span>${esc(s.date)}</span>${arriving(s) ? `<span>${arriving(s)}</span>` : `<span>${s.shots.length} shot${s.shots.length === 1 ? '' : 's'}</span><span>${s.takes.length ? s.takes.length + ` take${s.takes.length === 1 ? '' : 's'}` : 'Planning'}</span>`}</div></div></div>`).join('')}
      <div class="shoot new" data-act="newshoot"><div class="plus">${ic('plus', 'i')}</div>New project</div>
    </div></div>`;
}
