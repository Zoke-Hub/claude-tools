/* RollCall · by Zoke.
   Holds: the shooting order, the breakdown, the Shoot day page and the on-set view.
   Needs: core.js, cameras.js, shots.js.
   Gives: orderHTML, wireDrag, breakdownHTML, dayHTML, ipadHTML, afterIpad. */
'use strict';
/* ---------- shooting order ---------- */
function orderHTML() {
  const list = inOrder();
  return `<div class="head"><div><h2>Shooting order</h2><div class="sub">Drag a row to change the order you'll film in</div></div>
    <div class="btn ml" data-act="exportorder">${ic('download', 'i')}Export</div><div class="seg"><div data-act="ordscript">Reset to script order</div></div></div>
  <div class="seqwrap"><div class="seq">${list.map((s, i) => {
    const loc = findIn('locations', s.location), acts = s.actors.map(id => findIn('actors', id)?.name).filter(Boolean);
    return `<div class="srow" data-id="${s.id}">${ic('grip', 'i h')}<div class="ord">${i + 1}</div>${picHTML(s.refs[0])}<div><div class="nm">${esc(s.title)}</div><div class="was">Scene ${sceneOf(s).no} · Shot ${s.no}</div></div>
    <div class="loc">${acts.map(a => `<span class="chip">${ic('user')}${esc(a)}</span>`).join('')}${loc ? `<span class="chip">${ic('pin')}${esc(loc.name)}</span>` : ''}${camsText(s).map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div></div>`;
  }).join('')}</div>
  </div>`;
}
let dragMoved = false;
function wireDrag(listSel, itemSel, done, gripSel) {
  // Pointer-based so it works with a mouse and with a finger on the iPad.
  const box = $(listSel); if (!box) return;
  $$(itemSel, box).forEach(el => {
    el.draggable = false;
    const grip = gripSel ? $(gripSel, el) : el;
    if (!grip) return;
    grip.addEventListener('pointerdown', e => {
      if (e.button) return;
      if (!gripSel && e.pointerType !== 'mouse' && !e.target.closest('.h')) return; // a finger on a row scrolls; drag by its grip
      e.preventDefault();
      const id = el.dataset.id, items = $$(itemSel, box), from = items.indexOf(el);
      let target = null, at = e; const startY = e.clientY, page = box.closest('.queue, .main');
      try { grip.setPointerCapture(e.pointerId); } catch {}
      const clear = () => $$('.over,.over-down', box).forEach(x => x.classList.remove('over', 'over-down'));
      // held near the top or the bottom, the list scrolls on: that is how shot 140 gets to place 3
      const roll = setInterval(() => { if (!el.isConnected) { up(); return; } if (!page || !el.classList.contains('dragging')) return; const r = page.getBoundingClientRect(), v = Math.min(0, at.clientY - r.top - 80) + Math.max(0, at.clientY - r.bottom + 80); if (v) { page.scrollTop += v / 4; move(at); } }, 16);
      const move = ev => {
        at = ev; if (Math.abs(ev.clientY - startY) > 4) el.classList.add('dragging');
        const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(itemSel);
        clear(); target = null;
        if (under && under !== el && box.contains(under)) { target = under; under.classList.add(items.indexOf(under) > from ? 'over-down' : 'over'); }
      };
      const up = () => {
        clearInterval(roll); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
        el.classList.remove('dragging'); clear();
        if (!target) return;
        dragMoved = true; setTimeout(() => dragMoved = false, 60);
        const ids = items.map(x => x.dataset.id).filter(x => x !== id);
        let i = ids.indexOf(target.dataset.id); if (items.indexOf(target) > from) i++;
        ids.splice(i, 0, id); done(ids);
      };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
  });
}

/* ---------- breakdown ---------- */
function usedIn(list, id) {
  return inOrder().filter(s => list === 'locations' ? s.location === id : s[list].includes(id)).map(s => `<span class="chip sn click" data-open="${s.id}">${label(s)}</span>`).join('');
}
function breakdownHTML() {
  const d = sh();
  const rm = (list, id) => `<span class="x" data-del="${list}" data-x="${id}">${ic('x')}</span>`;
  const box = (list, icon, title, count, rows) => `<div class="box"><div class="bh">${ic(icon, 'i')}<h3>${title}</h3><span class="cnt">${count}</span><span class="addl" data-addbd="${list}">${ic('plus')}Add</span></div>${rows || '<div class="r muted">Nothing yet</div>'}</div>`;
  const ed = (list, id, f, v, ph) => `<span contenteditable data-bd="${list}" data-id="${id}" data-f="${f}" data-ph="${ph}">${esc(v)}</span>`;
  return `<div class="head"><div><h2>Breakdown</h2><div class="sub">${d.actors.length} actors · ${d.locations.length} locations · ${d.gear.length} gear · ${d.props.length} props · click any name to edit</div></div><div class="btn ml" data-act="callsheet">${ic('download', 'i')}Call sheet</div></div>
  <div class="bd">
    ${box('actors', 'user', 'Actors', d.actors.length, d.actors.map((a, i) => `<div class="r"><span class="av" style="background:${AV[i % AV.length]}">${esc(a.name[0] || '?')}</span><span class="nm">${ed('actors', a.id, 'name', a.name, 'Name')}<span class="sub">${ed('actors', a.id, 'role', a.role, 'Role')}</span></span><span class="muted" style="font-size:13px">Call ${ed('actors', a.id, 'call', a.call, '--:--')}</span><div class="uses">${usedIn('actors', a.id)}</div>${rm('actors', a.id)}</div>`).join(''))}
    ${box('locations', 'pin', 'Locations', d.locations.length, d.locations.map(l => `<div class="r">${picHTML(l.pic, 'zoom', `data-zoom="item" data-list="locations" data-id="${l.id}"`)}<span class="nm">${ed('locations', l.id, 'name', l.name, 'Name')}<span class="sub">${ed('locations', l.id, 'sub', l.sub, 'Where')}</span></span><div class="uses">${usedIn('locations', l.id)}</div>${rm('locations', l.id)}</div>`).join(''))}
    ${box('gear', 'cam', 'Gear', `${d.gear.filter(g => g.packed).length} of ${d.gear.length} packed`, d.gear.map(g => `<div class="r ${g.packed ? 'packed' : ''}"><span class="ck ${g.packed ? 'y' : ''}" data-pack="${g.id}">${g.packed ? ic('check') : ''}</span><span class="nm">${ed('gear', g.id, 'name', g.name, 'Item')}</span><div class="uses">${usedIn('gear', g.id)}</div>${rm('gear', g.id)}</div>`).join(''))}
    ${box('props', 'box', 'Props', `${d.props.filter(p => p.status === 'have').length} of ${d.props.length} got`, d.props.map(p => `<div class="r">${picHTML(p.pic, 'zoom', `data-zoom="item" data-list="props" data-id="${p.id}"`)}<span class="nm">${ed('props', p.id, 'name', p.name, 'Prop')}<span class="sub" style="color:var(--link)">${ed('props', p.id, 'link', p.link, 'Add a shop link')}</span></span><div class="uses">${usedIn('props', p.id)}</div><span class="st ${p.status === 'need' ? 'need' : 'have'}" data-propst="${p.id}">${p.status === 'need' ? 'To get' : 'Got'}</span>${rm('props', p.id)}</div>`).join(''))}
  </div>`;
}

/* ---------- shoot day (PC) ---------- */
function dayHTML() {
  const d = sh(), dup = dupFiles(d);
  const shots = inOrder();
  const withTakes = shots.filter(s => d.takes.some(t => t.shotId === s.id) || s.id === d.current);
  const done = shots.filter(s => d.takes.some(t => t.shotId === s.id) && s.id !== d.current).length;
  const curIdx = shots.findIndex(s => s.id === d.current);
  const next = shots[curIdx + 1];
  const ranges = cams(d).map(c => { const ns = d.takes.map(t => numOf(takeFiles(t)[c.id])).filter(n => !isNaN(n)); return ns.length ? `${cams(d).length > 1 ? c.name + ' ' : ''}${camFile(c, Math.min(...ns))}–${pad4(Math.max(...ns))}` : ''; }).filter(Boolean);
  return `<div class="head"><div><h2>Shoot day</h2><div class="sub"><span class="live"><i></i>Live with the on-set view</span>· ${esc(d.date)}</div></div><div class="btn" data-go="ipad">${ic('tablet', 'i')}Open on-set view</div><div class="btn" data-act="export">${ic('download', 'i')}Take sheet</div></div>
  ${dupBanner(d)}<div class="sheet"><div class="log">
    <div class="lh2"><span>Take</span><span>${cams(d).length > 1 ? 'Files' : 'File'}</span><span>Note</span><span>Time</span><span></span></div>
    ${withTakes.length ? withTakes.map(s => {
      const tk = d.takes.filter(t => t.shotId === s.id);
      return `<div class="lg ${s.id === d.current ? 'isnow' : ''}"><span class="num" style="font-size:15px">${label(s)}</span><span class="nm">${esc(s.title)}</span><span class="mt">${ord(shots.indexOf(s) + 1)} · ${tk.length} take${tk.length === 1 ? '' : 's'}</span>${s.id === d.current ? '<span class="now">Now</span>' : ''}</div>` +
        [...tk].sort((a, b) => a.n - b.n).map(t => `<div class="lr2 ${dup[t.id] ? 'dup' : ''}"><span class="click" data-edittake="${t.id}" title="Edit or delete this take">Take ${t.n}</span><span class="f click" data-edittake="${t.id}" title="Edit or delete this take">${filesText(t).map(esc).join('<br>')}</span><span class="nt" contenteditable data-take="${t.id}" data-ph="No note">${esc(t.note)}</span><span class="tm">${esc(t.time)}</span><button class="del" data-deltake="${t.id}" title="Delete take ${t.n}" aria-label="Delete take ${t.n}">${ic('trash', 'i')}</button></div>`).join('');
    }).join('') : '<div class="r muted" style="padding:20px">No takes yet. Log them from the on-set view.</div>'}
  </div>
  <div class="aside">
    <div class="stat"><div class="tag">Cameras · next file</div>${camsPanelHTML(false)}</div>
    <div class="stat"><div class="tag">So far</div><div class="stats"><div><div class="v">${done} of ${shots.length}</div><div class="l">shots done</div></div><div><div class="v">${d.takes.length}</div><div class="l">takes logged</div></div><div><div class="v">${shots.length - done}</div><div class="l">shots to go</div></div><div class="range"><div class="v">${ranges.length ? ranges.join('<br>') : '—'}</div><div class="l">file range</div></div></div></div>
    ${curIdx >= 0 && d.takes.some(t => t.shotId === d.current) ? `<div class="stat click" data-act="tonow" title="Go to its takes"><div class="tag">Now</div><div style="font-weight:600">${label(shots[curIdx])} · ${esc(shots[curIdx].title)}</div></div>` : ''}
    ${next ? `<div class="stat click" data-open="${next.id}"><div class="tag">Up next</div><div style="display:flex;gap:12px;align-items:center">${picHTML(next.refs[0], '', 'style="width:84px;height:54px;flex:none"')}<div><div style="font-weight:600">${label(next)} · ${esc(next.title)}</div><div style="font-size:13px;color:var(--ink3);margin-top:3px">${esc([...camsText(next, d), findIn('locations', next.location)?.name].filter(Boolean).join(' · '))}</div></div></div></div>` : ''}
  </div></div>`;
}

/* ---------- on-set view (its address stays #ipad, so codes already scanned keep working) ---------- */
function ipadHTML() {
  const d = sh(), dup = dupFiles(d);
  const list = inOrder();
  if (!list.length) return `<div class="ipadwrap"><div class="ibar"><span class="backpc" data-go="shots">${ic('back')}PC view</span><h2>${esc(d.name)}</h2></div><div class="later"><div class="empty">${arriving(d) || 'No shots yet. Add them on the PC first.'}</div></div></div>`;
  const s = nowShot(d), idx = list.indexOf(s);
  const tk = d.takes.filter(t => t.shotId === s.id);
  const loc = findIn('locations', s.location);
  const acts = s.actors.map(id => findIn('actors', id)).filter(Boolean).map(a => `${a.name}${a.role ? ' (' + a.role + ')' : ''}`).join(', ');
  const checks = [...s.gear.map(id => ['g', findIn('gear', id)]), ...s.props.map(id => ['p', findIn('props', id)])].filter(x => x[1]);
  return `<div class="ipadwrap">
    <div class="ibar"><span class="backpc" data-go="day">${ic('back')}PC view</span><h2 style="margin-left:12px">${esc(d.name)}</h2><span class="chip">${ord(idx + 1)} of ${list.length} · Scene ${sceneOf(s).no}, Shot ${s.no}</span><span class="sync ml" data-syncst>${window.RC ? RC.statusHTML() : ''}</span>${setOf(scene(s.sceneId)) ? `<span class="setview" data-view3d="${setOf(scene(s.sceneId)).id}" data-shot="${s.id}" title="See this scene's set and its cameras">${ic('cube', 'i s')}Set</span>` : ''}${fsBtn('icon')}</div>
    <div class="day">
      <div class="queue"><div class="qh"><span class="t">Shooting order</span><span class="e">${ic('grip')}Drag to move</span></div>
        <div class="qlist">${list.map((x, i) => {
          const n = d.takes.filter(t => t.shotId === x.id).length;
          return `<div class="q ${x.id === s.id ? 'on' : ''} ${n && x.id !== s.id && i < idx ? 'done' : ''}" data-id="${x.id}" data-cur="${x.id}">${ic('grip', 'i s g')}<span class="sn">${label(x)}</span>${picHTML(x.refs[0])}<div><div class="qn">${esc(x.title)}</div><div class="qs">${x.id === s.id ? 'Now · ' : i === idx + 1 ? 'Next · ' : ''}${n ? n + ' take' + (n > 1 ? 's' : '') : '&nbsp;'}</div></div></div>`;
        }).join('')}</div></div>
      <div class="cur">
        <div class="left" style="width:400px;display:flex;flex-direction:column;gap:14px">
          ${s.refs[0] ? picHTML(s.refs[0], 'big zoom', `style="height:220px;border-radius:10px" data-zoom="refs" data-id="${s.id}" data-i="0"`) : ''}
          ${s.refs.length > 1 ? `<div class="thumbs">${s.refs.slice(1, 4).map((p, k) => picHTML(p, 'zoom', `data-zoom="refs" data-id="${s.id}" data-i="${k + 1}"`)).join('')}</div>` : ''}
          ${s.line ? `<div class="bigline">"${esc(s.line)}"</div>` : ''}
          <div style="font-size:14px;color:var(--ink2);line-height:1.45">${esc(s.desc)}</div>
          <div class="kvs"><span>Cameras</span><span>${camsText(s).map(esc).join('<br>') || '—'}</span><span>Movement</span><span>${esc(s.move || '—')}</span><span>Actors</span><span>${esc(acts || '—')}</span><span>Location</span><span>${esc(loc?.name || '—')}</span></div>
          ${checks.length ? `<div class="check"><div class="tag" style="margin-bottom:2px">Before you roll</div>${checks.map(([k, x]) => `<div class="cl" data-chk="${x.id}"><span class="ck ${s.checked?.[x.id] ? 'y' : ''}">${s.checked?.[x.id] ? ic('check') : ''}</span>${esc(x.name)}</div>`).join('')}</div>` : ''}
        </div>
        <div class="takes">
          <h3 class="nowt"><b>${label(s)}</b><span>${esc(s.title) || 'Untitled shot'}</span></h3>
          ${camsPanelHTML(true)}${dupBanner(d)}
          <div class="logbtn ${rolling(d).length > 1 ? 'multi' : ''}" data-act="logtake">${ic('clap', 'i').replace('class="i"', 'class="i" style="width:26px;height:26px"')}Log ${label(s)} take ${nextTakeNo(s.id)} · ${rolling(d).map(id => esc(camFile(camById(id)))).join(' + ')}</div>
          <div class="tl">${tk.length ? [...tk].sort((a, b) => b.n - a.n).map(t => `<div class="tr ${t === tk[tk.length - 1] ? 'new' : ''} ${dup[t.id] ? 'dup' : ''}"><span class="tk" data-edittake="${t.id}" title="Edit or delete this take">Take ${t.n}</span><span class="f" data-edittake="${t.id}" title="Edit or delete this take">${filesText(t).map(x => `<span>${esc(x)}</span>`).join('')}</span><textarea class="tnote" rows="1" data-tnote="${t.id}" placeholder="Add a note">${esc(t.note)}</textarea><button class="del" data-deltake="${t.id}" title="Delete take ${t.n}" aria-label="Delete take ${t.n}">${ic('trash', 'i')}</button></div>`).join('') : '<div class="tr"><span class="muted" style="padding-top:9px">No takes yet. Tap Log take when you roll.</span></div>'}</div>
          <div style="display:flex;gap:12px;margin-top:auto;padding-top:12px"><div class="btn" data-act="prevshot">Previous shot</div><div class="btn pri ml" data-act="nextshot">Next shot${ic('arrow', 'i')}</div></div>
        </div>
      </div>
    </div></div>`;
}
function afterIpad() {
  growAll();
  wireDrag('.qlist', '.q', ids => { sh().order = ids; save(); render(); }, '.g');
}
