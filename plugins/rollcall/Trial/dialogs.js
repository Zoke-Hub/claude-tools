/* RollCall · by Zoke.
   Holds: the in-page dialogs, the large picture viewer, adding pictures, the getting started window.
   Needs: core.js.
   Gives: openDlg, ask, the picture viewer, pickImages, helpDialog, SEEN. */
'use strict';
/* ---------- in-page dialog (the artifact frame blocks alert/confirm/prompt) ---------- */
// every dialog is a scrim and a box; Escape is handled once, on the page: it presses the dialog's Cancel, or its scrim
function openDlg(inner, cls = '', label = '') {
  const w = document.createElement('div');
  w.innerHTML = `<div class="scrim dlg-scrim"></div><div class="${('dlg ' + cls).trim()}" role="dialog" aria-modal="true"${label ? ` aria-label="${esc(label)}"` : ''}>${inner}</div>`;
  document.body.append(...w.children);
  return { dlg: $('.dlg'), close: () => { $('.dlg')?.remove(); $('.dlg-scrim')?.remove(); } };
}
function ask({ title, text = '', input = false, value = '', ok = 'OK', cancel = 'Cancel', danger = false, copy = null }) {
  return new Promise(res => {
    const o = openDlg(`
      <h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}
      ${input ? `<input class="fi" value="${esc(value)}">` : ''}
      ${copy !== null ? `<textarea class="fi copybox" readonly rows="8">${esc(copy)}</textarea>` : ''}
      <div class="dlg-b">${cancel ? `<div class="btn" data-dlg="no">${esc(cancel)}</div>` : ''}<div class="btn ${danger ? 'danger' : 'pri'} ml" data-dlg="yes">${esc(copy !== null ? 'Copy' : ok)}</div></div>`);
    const dlg = o.dlg, inp = $('input', dlg);
    const close = v => { o.close(); res(v); };
    const yes = async () => {
      if (copy !== null) { try { await navigator.clipboard.writeText(copy); toast('Copied. Paste it into a spreadsheet.'); } catch { $('.copybox', dlg).select(); toast('Select all and copy (Ctrl/Cmd+C).'); return; } return close(true); }
      close(input ? inp.value.trim() : true);
    };
    dlg.addEventListener('click', e => { const b = e.target.closest('[data-dlg]'); if (b) b.dataset.dlg === 'yes' ? yes() : close(input ? null : false); });
    $('.dlg-scrim').addEventListener('click', () => close(input ? null : false));
    dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && input) { e.preventDefault(); yes(); } });
    (inp || $('[data-dlg="yes"]', dlg))?.focus(); inp?.select();
  });
}

/* ---------- picture viewer ---------- */
// Opens any picture large. refs: a shot's reference pictures (arrows between them); item: one prop or location picture.
function zoomSet(z) {
  if (z.dataset.zoom === 'refs') {
    const s = shot(z.dataset.id);
    return { pics: s.refs, i: +z.dataset.i || 0, cap: `${label(s)} · ${s.title || 'Untitled shot'}` };
  }
  const it = findIn(z.dataset.list, z.dataset.id);
  return { pics: [it.pic], i: 0, cap: it.name, change: { list: z.dataset.list, id: it.id } };
}
function viewer(set) {
  closeViewer();
  let i = set.i;
  const w = document.createElement('div');
  w.className = 'lb';
  const draw = () => {
    const p = set.pics[i];
    const many = set.pics.length > 1;
    w.innerHTML = `<div class="lb-top"><span class="lb-cap">${esc(set.cap)}${many ? ` <span class="muted">· ${i + 1} of ${set.pics.length}</span>` : ''}</span>
        ${set.change ? `<div class="btn sm" data-lb="change">${ic('upload')}Change picture</div>` : ''}
        <div class="btn sm lb-x" data-lb="close" title="Close (Esc)">${ic('x', 'i')}</div></div>
      <div class="lb-stage" data-lb="bg">${p?.img ? `<img src="${p.img}" alt="">` : `<div class="pic ${p?.pic || 'a'} lb-ph"></div>`}</div>
      ${many ? `<div class="lb-nav prev" data-lb="prev" title="Previous (←)">${ic('back', 'i')}</div><div class="lb-nav next" data-lb="next" title="Next (→)">${ic('arrow', 'i')}</div>
      <div class="lb-strip">${set.pics.map((q, k) => picHTML(q, k === i ? 'on' : '', `data-lb="go" data-k="${k}"`)).join('')}</div>` : ''}`;
  };
  const step = d => { i = (i + d + set.pics.length) % set.pics.length; draw(); };
  w.addEventListener('click', e => {
    const b = e.target.closest('[data-lb]'); if (!b) return;
    const a = b.dataset.lb;
    if (a === 'close' || (a === 'bg' && e.target === b)) closeViewer();
    if (a === 'prev') step(-1);
    if (a === 'next') step(1);
    if (a === 'go') { i = +b.dataset.k; draw(); }
    if (a === 'change') pickImages(([p]) => { if (!p) return; findIn(set.change.list, set.change.id).pic = p; set.pics = [p]; save(); refreshUnder(); draw(); }, false);
  });
  // swipe left / right on the iPad
  let sx = null;
  w.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') sx = e.clientX; });
  w.addEventListener('pointerup', e => { if (sx === null || set.pics.length < 2) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
  w._step = step;
  draw();
  document.body.append(w);
}
function closeViewer() { $('.lb')?.remove(); }
document.addEventListener('keydown', e => {
  const w = $('.lb'); if (!w) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeViewer(); }
  if (e.key === 'ArrowLeft') w._step(-1);
  if (e.key === 'ArrowRight') w._step(1);
}, true);

/* ---------- images ---------- */
function pickImages(cb, multiple = true) {
  const inp = $('#filein'); inp.multiple = multiple; inp.value = '';
  inp.onchange = async () => {
    const out = [];
    for (const f of inp.files) { const p = await shrink(f); if (p) out.push(p); }
    if (out.length < inp.files.length) toast(out.length ? 'Some pictures couldn’t be read and were skipped' : 'That picture couldn’t be read');
    if (out.length) cb(out);
  };
  inp.click();
}
function shrink(file) {
  return new Promise(res => {
    const r = new FileReader(); r.onerror = () => res(null);
    r.onload = () => {
      const im = new Image(); im.onerror = () => res(null);
      im.onload = () => {
        const k = Math.min(1, 900 / Math.max(im.width, im.height));
        const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k;
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res({ img: c.toDataURL('image/jpeg', 0.8) });
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/* ---------- what to try (welcome) ---------- */
const SEEN = 'shotboard.proto.seen';
function helpDialog() {
  const o = openDlg(`
    <h3>RollCall: getting started</h3>
    <p>Sign in to the same Claude account on every device and they stay in step.</p>
    <div class="helplist">
      <div><b>Projects:</b> <b>New project</b> starts a blank one or opens a project file. The gear on a card has settings and export.</div>
      <div><b>Shots:</b> Cards or List, top right. Click one to open it.</div>
      <div><b>Shooting order:</b> drag into the order you'll film.</div>
      <div><b>Breakdown:</b> actors, locations, gear and props.</div>
      <div><b>Shoot day:</b> open the <b>on-set view</b> and tap <b>Log take</b>.</div>
      <div><b>3D sets:</b> build a set, look through its cameras, save the frame to a shot.</div>
      <div><b>Movement:</b> <b>Add movement</b> on a person or a prop, go to another time, move it.</div>
      <div><b>Phone camera:</b> scan a set's code, pick a camera, then <b>Track</b> or record.</div>
    </div>
    <div class="dlg-b"><div class="btn pri ml" data-dlg="yes">Get started</div></div>`, 'wide');
  const close = () => { o.close(); try { localStorage.setItem(SEEN, '1'); } catch {} };
  $('.dlg [data-dlg]').onclick = close; $('.dlg-scrim').onclick = close;
  $('.dlg [data-dlg]').focus();
}
