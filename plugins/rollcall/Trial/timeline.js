/* RollCall · by Zoke. The timeline under a 3D set.
   Holds: the panel with play, the time ruler, one row for each thing that moves: keys (diamonds) for people and props, recorded moves (bars) for cameras; dragging, picking and deleting them.
   Needs: core.js (ic, esc); builder.js hands it a host: what is in the set, the time, and what to do on a change.
   Gives: timeline(host, element) with draw(), tick(), dragging(), key(event). */
const f1 = t => (Math.round(t * 10) / 10).toFixed(1);
export function timeline(host, el) {
  let picked = null, drag = null;                       // picked: { id } of a move, or { it, t } of a key
  const isMove = m => picked?.id === m.id, isKey = (r, k) => picked?.it === r.it.id && picked.t === k.t;
  function draw() {
    if (el.hidden) return; const L = host.length(), rows = host.viewer() ? [] : host.rows(), pc = t => (t / L * 100) + '%', step = L <= 12 ? 1 : L <= 30 ? 2 : L <= 90 ? 5 : 20, marks = []; for (let t = 0; t <= L; t += step) marks.push(t);
    el.classList.toggle('ro', host.viewer());
    el.innerHTML = `<div class="tlh"><button class="bbtn" data-tl="play" aria-label="Play or pause (space)" title="Play or pause (space)">${icon(false)}</button><span class="tlt"><b></b> / ${host.viewer() ? f1(L) + ' s' : `<input type="number" data-tl="len" min="1" max="600" value="${L}" aria-label="Length of the timeline in seconds"> s`}</span></div>
      <div class="tlr" data-tl="ruler">${marks.map(t => `<i style="left:${pc(t)}">${t}</i>`).join('')}</div>
      ${rows.map(r => `<div class="tln ${r.it.id === host.sel() ? 'on' : ''}" data-tlsel="${esc(r.it.id)}"><span class="cdot" style="background:${r.color}"></span><span class="nm">${esc(r.name)}</span></div>
      <div class="tlk" data-tl="track" data-row="${esc(r.it.id)}">${r.moves.map(m => `<button class="mv ${isMove(m) ? 'on' : ''}" data-mv="${esc(m.id)}" style="left:${pc(m.t)};width:${pc(m.d)};--c:${r.color}" title="Recorded move, ${f1(m.d)} s. Drag to change when it starts.">${f1(m.d)} s</button>`).join('')}
        ${r.keys.length > 1 ? `<span class="span" style="left:${pc(r.keys[0].t)};width:${pc(r.keys.at(-1).t - r.keys[0].t)}"></span>` : ''}${r.keys.map((k, i) => `<button class="ky ${isKey(r, k) ? 'on' : ''}" data-ky="${i}" style="left:${pc(k.t)}" aria-label="Key at ${f1(k.t)} s" title="Key at ${f1(k.t)} s. Drag to change its time."></button>`).join('')}
        ${!r.moves.length && !r.keys.length ? (r.cam ? '<span class="none">No movement</span>' : `<button class="lnk" data-tl="add" data-row="${esc(r.it.id)}">Add movement</button>`) : ''}</div>`).join('')}
      ${rows.length || host.viewer() ? '' : '<div class="tlempty">Nothing moves yet</div>'}
      <div class="tlp"><span></span></div>${picked && !host.viewer() ? `<button class="bbtn danger tld" data-tl="del">${ic('trash', 'i s')}Delete ${picked.id ? 'move' : 'key'}</button>` : ''}`;
    tick();
  }
  const icon = on => `<svg class="i s" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="${on ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M8 5v14l11-7z'}"/></svg>`;
  function tick() {
    if (el.hidden) return; const b = el.querySelector('.tlt b'); if (!b) return; b.textContent = f1(host.time());
    el.querySelector('.tlp span').style.left = (host.time() / host.length() * 100) + '%';
    const p = el.querySelector('[data-tl="play"]'), on = String(host.playing()); if (p.dataset.on !== on) { p.dataset.on = on; p.innerHTML = icon(host.playing()); }
  }
  const timeAt = e => { const r = el.querySelector('.tlr').getBoundingClientRect(); return Math.min(host.length(), Math.max(0, (e.clientX - r.left) / r.width * host.length())); };
  const row = id => host.rows().find(r => r.it.id === id), snap = t => Math.round(t * 20) / 20;
  el.addEventListener('pointerdown', e => {
    const mv = e.target.closest('[data-mv]'), ky = e.target.closest('[data-ky]'), tr = e.target.closest('[data-tl="track"],[data-tl="ruler"]'); if (e.target.closest('[data-tl="add"]') || !tr) return;
    e.preventDefault(); const r = row(tr.dataset.row), at = timeAt(e);
    if (mv) { const m = r.moves.find(m => m.id === mv.dataset.mv); picked = { id: m.id }; drag = { m, off: at - m.t }; host.select(r.it.id); }
    else if (ky) { const k = r.keys[+ky.dataset.ky]; picked = { it: r.it.id, t: k.t }; drag = { it: r.it, k, off: at - k.t, from: k.t }; if (host.sel() !== r.it.id) host.select(r.it.id); host.setTime(k.t); draw(); }
    else { const had = picked; picked = null; drag = { scrub: true }; host.setTime(snap(at)); if (had) draw(); }
    try { el.setPointerCapture(e.pointerId); } catch {}
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return; const at = timeAt(e);
    if (drag.scrub) return host.setTime(snap(at));
    const t = Math.max(0, snap(at - drag.off)); if (t === (drag.m || drag.k).t) return; drag.moved = true;
    if (drag.m) { drag.m.t = t; const b = el.querySelector(`[data-mv="${drag.m.id}"]`); if (b) b.style.left = t / host.length() * 100 + '%'; }
    else if (!drag.it.keys.some(k => k !== drag.k && Math.abs(k.t - t) < 0.05)) { drag.k.t = t; picked.t = t; drag.it.keys.sort((a, b) => a.t - b.t); draw(); }
  });
  const up = () => { const d = drag; drag = null; if (d?.moved) { if (d.k) host.setTime(d.k.t); host.changed(); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-tl]')?.dataset.tl, s = e.target.closest('[data-tlsel]');
    if (b === 'play') host.toggle(); else if (b === 'del') remove(); else if (b === 'add') host.addKeys(e.target.closest('[data-row]').dataset.row); else if (s) host.select(s.dataset.tlsel);
  });
  el.addEventListener('change', e => { if (e.target.dataset.tl === 'len') host.setLength(+e.target.value || 10); });
  function remove() {
    const p = picked; if (!p) return false; picked = null;
    for (const r of host.rows()) { const m = r.moves.find(m => m.id === p.id); if (m) { host.removeMove(m); return true; } const k = r.it.id === p.it && r.keys.find(k => k.t === p.t); if (k) { host.removeKey(r.it, k); return true; } }
    draw(); return false;
  }
  return { draw, tick, dragging: () => !!drag && !drag.scrub, key: e => (e.key === 'Delete' || e.key === 'Backspace') && !!picked && !el.hidden && remove() };
}
