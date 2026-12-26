/* Spine page, UI: a part's text (paragraphs, marks, replacements), asking Claude (run, Stop, Try again) and the shared components C1 to C11 (UIKIT). */
/* ---------- text of a part: <p> paragraphs; marks and replacements found the way the engines find quotes ---------- */
const parseHTML = h => new DOMParser().parseFromString('<!DOCTYPE html><body>' + (h || '') + '</body>', 'text/html').body;
const fold = s => s.replace(/[‘’ʼ]/g, '\'').replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '.');
// the part's words in order, spaces collapsed, with each character's text node and offset (sup marks and sponsor blocks left out)
function flatMap(root){
  const chars = [], map = [];
  const walk = n => {
    if (n.nodeType === 3){ for (let i = 0; i < n.nodeValue.length; i++){ const ch = n.nodeValue[i];
      if (/\s/.test(ch)){ if (chars.length && chars[chars.length - 1] !== ' '){ chars.push(' '); map.push([n, i]); } } else { chars.push(ch); map.push([n, i]); } } return; }
    if (n.nodeType !== 1 || n.tagName === 'SUP' || (n.classList && n.classList.contains('block'))) return;
    const blk = /^(P|DIV|BR|LI|H\d)$/.test(n.tagName);
    if (blk && chars.length && chars[chars.length - 1] !== ' '){ chars.push(' '); map.push(null); }
    n.childNodes.forEach(walk);
    if (blk && chars.length && chars[chars.length - 1] !== ' '){ chars.push(' '); map.push(null); }
  };
  walk(root);
  return {flat:chars.join(''), map};
}
const flatOf = h => flatMap(parseHTML(h)).flat.trim();
const textOf = h => [...parseHTML(h).querySelectorAll('p')].map(p => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n') || flatOf(h);
const wordsOf = h => flatOf(h).split(/\s+/).filter(Boolean).length;
// a DOM range over the quote's words, or null
function findRange(root, q){
  const {flat, map} = flatMap(root), F = fold(flat), fq = fold(String(q || '').replace(/\s+/g, ' ').trim());
  if (fq.length < 2) return null;
  let i = F.indexOf(fq); if (i < 0) i = F.toLowerCase().indexOf(fq.toLowerCase()); if (i < 0) return null;
  let a = i, b = i + fq.length - 1; while (a <= b && !map[a]) a++; while (b >= a && !map[b]) b--; if (a > b) return null;
  const r = root.ownerDocument.createRange(); r.setStart(map[a][0], map[a][1]); r.setEnd(map[b][0], map[b][1] + 1); return r;
}
// keeps <p> paragraphs and the f-new highlight; everything else becomes plain text
function cleanHTML(root){
  const inline = n => { let h = ''; n.childNodes.forEach(c => {
    if (c.nodeType === 3) h += esc(c.nodeValue);
    else if (c.nodeType === 1 && c.tagName !== 'SUP'){ if (c.tagName === 'BR') { h += ' '; return; } if (/^(P|DIV)$/.test(c.tagName)) { h += '\u0000' + inline(c) + '\u0000'; return; }
      const in2 = inline(c); h += c.tagName === 'SPAN' && c.classList.contains('f-new') && in2.trim() ? `<span class="f-new">${in2}</span>` : in2; } }); return h; };
  const out = []; let loose = '';
  const push = h => h.split('\u0000').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x && x !== '<span class="f-new"></span>').forEach(x => out.push(x));
  root.childNodes.forEach(c => {
    if (c.nodeType === 1 && c.classList && c.classList.contains('block')) return;
    if (c.nodeType === 1 && /^(P|DIV)$/.test(c.tagName)){ push(loose); loose = ''; push(inline(c)); }
    else if (c.nodeType === 3) loose += esc(c.nodeValue);
    else if (c.nodeType === 1 && c.tagName !== 'SUP') loose += c.tagName === 'BR' ? '\u0000' : inline({childNodes:[c]});
  });
  push(loose);
  return out.map(h => `<p>${h}</p>`).join('');
}
const safeHTML = h => cleanHTML(parseHTML(h));
// puts `now` in place of the quote's words (marked as new); null when the words are no longer there
function replaceQuote(html, q, now){
  const b = parseHTML(html), r = findRange(b, q); if (!r) return null;
  const s = b.ownerDocument.createElement('span'); s.className = 'f-new'; s.textContent = now;
  r.deleteContents(); r.insertNode(s); return cleanHTML(b);
}
const shortQ = q => q.length > 90 ? q.slice(0, 84).replace(/\s+\S*$/, '') + '…' : q;

/* ---------- asking Claude: a working state with Stop, a plain message with Try again on error, never an automatic retry ---------- */
const JOBS = {};
const plainErr = e => (e && (e.code || e instanceof (CS ? CS.SpineError : Error)) && e.message) || 'Something went wrong. Try again.';
function peekText(raw){
  const vals = [], re = /"((?:[^"\\]|\\.)*)("?)(\s*:)?/g; let m;
  while ((m = re.exec(raw))){ if (m[3]) continue; let v = m[1].replace(/\\$/, ''); try { v = JSON.parse('"' + v + '"'); } catch {} vals.push(v); }
  return vals.join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
const tail = s => s.length > 320 ? '…' + s.slice(-320) : s;
// o.quiet: no "Stopped." toast; o.done(ok, err, aborted) runs before the redraw; o.skel: the job draws a skeleton (C3: kept up 300 ms at least)
function run(key, label, call, redraw, apply, o = {}){
  if (JOBS[key] && JOBS[key].ctl) return false;
  const ctl = new AbortController(), docAt = DOC, job = JOBS[key] = {ctl, label, peek:'', redraw, t0:performance.now(), sk:!!o.skel, retry: () => run(key, label, call, redraw, apply, o)};
  redraw();
  const onText = ({text} = {}) => { job.peek = peekText(text || ''); const el = document.querySelector(`[data-peek="${key}"]`); if (el) el.textContent = tail(job.peek); };
  const stopped = new Promise((_, rej) => ctl.signal.addEventListener('abort', () => rej(Object.assign(new Error('Stopped.'), {code:'aborted'}))));
  (async () => {
    let ok = false, err = '', aborted = false;
    try {
      if (!CS) throw Object.assign(new Error('Spine\'s core didn\'t load. Reload the page, then try again.'), {code:'core'});
      const r = await Promise.race([call({signal:ctl.signal, onText}), stopped]);
      if (JOBS[key] !== job || DOC !== docAt) return;
      await skelHold(job); if (JOBS[key] !== job || DOC !== docAt) return;
      delete JOBS[key]; apply(r); ok = true;
    } catch (e){
      if (JOBS[key] !== job || DOC !== docAt) return;
      if (ctl.signal.aborted || (e && e.code === 'aborted')){ aborted = true; delete JOBS[key]; if (!job.quiet && !o.quiet) notice('Stopped.'); }
      else { err = plainErr(e); JOBS[key] = {err, label, redraw, retry:job.retry}; }
    }
    if (o.done) o.done(ok, err, aborted);
    redraw(); drawStages(); drawDocBar();
  })();
  return true;
}
// C3: a skeleton shows 150 ms after the click; once shown it stays 300 ms, so a fast answer never flashes one
const skelHold = job => { const e = performance.now() - job.t0; return job.sk && e > 150 && e < 450 ? new Promise(r => setTimeout(r, 450 - e)) : null; };
const working = key => !!(JOBS[key] && JOBS[key].ctl);
function stopJobs(){ Object.keys(JOBS).forEach(k => { if (JOBS[k].ctl){ JOBS[k].quiet = true; JOBS[k].ctl.abort(); } delete JOBS[k]; }); Object.keys(CHAINS).forEach(k => { const c = CHAINS[k]; delete CHAINS[k]; if (c.ctl) c.ctl.abort(); }); }
document.addEventListener('click', e => {
  const s = e.target.closest('[data-stop]'); if (s){ const j = JOBS[s.dataset.stop]; if (j && j.ctl) j.ctl.abort(); return; }
  const r = e.target.closest('[data-retry]'); if (r){ const j = JOBS[r.dataset.retry]; if (j){ delete JOBS[r.dataset.retry]; j.retry(); } return; }
  const x = e.target.closest('[data-errx]'); if (x){ const j = JOBS[x.dataset.errx]; delete JOBS[x.dataset.errx]; if (j) j.redraw(); }
});

/* ---------- shared components (UI_SPEC_2026-12-05 §2, C1 to C11); each built once ---------- */
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const spin = () => '<span class="spin" aria-hidden="true"></span>';
const smooth = () => RM ? 'auto' : 'smooth';
// C3, inline: the button that started a job becomes its working state, with Stop beside it and the streamed text under it
function btnWork(key, idle, cls = 'btn sm', peek = true){
  const j = JOBS[key];
  if (j && j.ctl) return `<span class="winl"><button class="${cls}" aria-busy="true" tabindex="-1">${spin()}${esc(j.label)}</button><button class="btn sm" data-stop="${key}">${ico('x')}Stop</button></span>${peek ? `<div class="peek sm" data-peek="${key}">${esc(tail(j.peek))}</div>` : ''}`;
  if (j && j.err) return errHTML(key);
  return idle;
}
// C3: the one working line and the one error box (the page, Write, Facts and Final all draw these)
const workLine = (label, stop = '', cls = '') => `<div class="wline ${cls}">${spin()}<span>${esc(label)}</span>${stop ? `<button class="btn sm" ${stop}>${ico('x')}Stop</button>` : ''}</div>`;
const errBox = (msg, retry = '', dismiss = '') => `<div class="errbox" role="alert"><span>${esc(msg)}</span>${retry ? `<button class="btn sm" ${retry}>${ico('refresh')}Try again</button>` : ''}${dismiss ? `<button class="close-x" ${dismiss} aria-label="Dismiss">${ico('x')}</button>` : ''}</div>`;
const errHTML = key => errBox(JOBS[key].err, `data-retry="${key}"`, `data-errx="${key}"`);
// C3: inline (a line with Stop), or a skeleton of the shape that is coming; o.stop / o.peek false leave those out
function workHTML(key, kind = 'inline', o = {}){
  const j = JOBS[key]; if (!j) return '';
  if (!j.ctl) return errHTML(key);
  const line = workLine(j.label, o.stop === false ? '' : `data-stop="${key}"`);
  const [k, shape, n] = kind.split(':');
  if (k !== 'skeleton') return line + (o.peek === false ? '' : `<div class="peek" data-peek="${key}">${esc(tail(j.peek))}</div>`);
  return line + skeleton(shape, +n || 0, key);
}
function skeleton(shape, n, key){
  if (key && JOBS[key]) JOBS[key].sk = true;
  const ln = w => `<span class="sk ln" style="width:${w}%"></span>`;
  const peek = key ? `<div class="peek sm" data-peek="${key}">${esc(tail((JOBS[key] || {}).peek || ''))}</div>` : '';
  if (shape === 'angle') return `<div class="angles skw">${Array.from({length:n || 3}, (_, i) => `<div class="card skcard"><span class="sk tt" style="width:80%"></span><span class="sk tt" style="width:55%"></span>${i === 0 ? peek : ''}${ln(95)}${ln(70)}<div style="height:var(--s2)"></div>${ln(85)}${ln(78)}${ln(82)}</div>`).join('')}</div>`;
  if (shape === 'scard') return `<div class="skw">${Array.from({length:n || 5}, (_, i) => `<div class="card scard" style="cursor:default"><span></span><span></span><div><span class="sk tt" style="width:${[46, 38, 52, 41, 34][i % 5]}%"></span>${ln([82, 74, 88, 70, 64][i % 5])}</div><span class="sk ln" style="width:72px"></span></div>`).join('')}</div>`;
  if (shape === 'points') return `<div class="skw">${peek}${ln(92)}${ln(78)}${ln(85)}</div>`;
  return `<div class="skw">${peek}${ln(96)}${ln(90)}${ln(94)}${ln(88)}${ln(60)}</div>`;
}

// C3, progress line: a chain of jobs in phases (each phase `par` at a time), one Stop for all of it
const CHAINS = {};
// a chain has one state, ch.st: 'run' (Stop shown) → 'fail' (a step failed; Try again) | 'fin' (bar full, held) → 'gone' (card closing) → removed; Stop removes it at once
// free: the chain belongs to no script (Settings' learn run), so opening another script doesn't end it
function chainRun(key, title, phases, {par = 2, redraw, done, free = false} = {}){
  const old = CHAINS[key];
  if (old && old.ctl && (free || old.doc === DOC)) return false;
  if (old && old.ctl) old.ctl.abort();   // left running by another script: it stops, this one starts
  const ctl = new AbortController(), docAt = free ? null : DOC, here = () => free || DOC === docAt;
  const ch = CHAINS[key] = {title, ctl, redraw, done, free, doc:docAt, st:'run', phases: phases.map(ph => ph.map(s => ({...s, st: s.st === 'done' ? 'done' : 'wait'})))};
  const stopped = new Promise((_, rej) => ctl.signal.addEventListener('abort', () => rej(Object.assign(new Error('Stopped.'), {code:'aborted'}))));
  stopped.catch(() => {});
  const alive = () => CHAINS[key] === ch && here() && !ctl.signal.aborted;
  redraw();
  (async () => {
    for (const ph of ch.phases){
      const queue = ph.filter(s => s.st !== 'done');
      const worker = async () => { while (queue.length && alive()){
        const s = queue.shift(); s.st = 'work'; chainTick(key);
        try { const r = await Promise.race([s.call({signal:ctl.signal}), stopped]); if (!alive()) return; s.apply(r); s.st = 'done'; redraw(); }
        catch (e){ if (!alive()) return; s.st = 'fail'; s.err = plainErr(e); }
        chainTick(key);
      } };
      await Promise.all(Array.from({length: Math.min(par, queue.length) || 0}, worker));
      if (!alive()) break;
    }
    if (CHAINS[key] !== ch || !here()) return;
    if (ctl.signal.aborted){ delete CHAINS[key]; notice('Stopped.'); redraw(); drawStages(); return; }
    const all = ch.phases.flat();
    delete ch.ctl;
    if (all.some(s => s.st === 'fail')){ ch.st = 'fail'; redraw(); drawStages(); return; }
    ch.st = 'fin'; chainTick(key); if (done) done();
    setTimeout(() => { if (CHAINS[key] !== ch) return; ch.st = 'gone'; const w = document.querySelector(`[data-chain="${key}"]`); if (w) w.classList.add('gone'); }, 400);
    setTimeout(() => { if (CHAINS[key] !== ch) return; delete CHAINS[key]; redraw(); drawStages(); }, RM ? 560 : 760);
  })();
  return true;
}
const STEP_ST = {wait:'Waiting', work:'Working…', done:'Done', stop:'Stopped', fail:'Couldn\'t finish'};
// C3 progress card: one design for every chain of jobs (chainRun here; the Write module's drafts and Check all)
// m = {attrs, gone, title, stop (its Stop button's attributes, or ''), pct, rows:[{name, st:'wait'|'work'|'done'|'fail'|'stop', label, err, retry}]}
function progressCard(m){
  return `<div class="progwrap ${m.gone ? 'gone' : ''}" ${m.attrs || ''}><div><div class="card prog" aria-live="polite">${progressBody(m)}</div></div></div>`;
}
function progressBody(m){
  const mark = s => s === 'work' ? spin() : s === 'done' ? ico('check') : s === 'fail' ? '<span class="fail"></span>' : '<span class="ring"></span>';
  return `<span class="pb" style="transform:scaleX(${Math.round(m.pct || 0) / 100})"></span>
    <div class="pgh"><b>${esc(m.title)}</b>${m.stop ? `<button class="btn sm" ${m.stop}>${ico('x')}Stop</button>` : ''}</div>
    ${(m.rows || []).map(s => `<div class="pgrow"><span class="mk">${mark(s.st)}</span><span>${esc(s.name)}</span><span class="s">${esc(s.label || STEP_ST[s.st])}</span>${s.err ? errBox(s.err, s.retry) : ''}</div>`).join('')}`;
}
function chainModel(key){
  const ch = CHAINS[key]; if (!ch) return null;
  const all = ch.phases.flat(), dn = all.filter(s => s.st === 'done').length;
  return {attrs:`data-chain="${key}"`, gone:ch.st === 'gone', title:ch.title, stop:ch.ctl ? `data-cstop="${key}"` : '', pct:all.length ? dn / all.length * 100 : 0,
    rows:all.map((s, i) => ({name:s.name, st:s.st, label:s.label ? s.label(s.st) : '', err:s.st === 'fail' ? s.err : '', retry:`data-cretry="${key}:${i}"`}))};
}
const progressHTML = key => CHAINS[key] ? progressCard(chainModel(key)) : '';
const progressIn = key => progressBody(chainModel(key));
function chainTick(key){   // update the card in place, so its bar slides instead of being redrawn
  const ch = CHAINS[key], el = document.querySelector(`[data-chain="${key}"] .prog`); if (!ch) return;
  if (!el){ ch.redraw(); return; }
  const all = ch.phases.flat(), dn = all.filter(s => s.st === 'done').length, bar = el.querySelector('.pb');
  const tmp = document.createElement('div'); tmp.innerHTML = progressIn(key);
  [...el.children].forEach(c => { if (c !== bar) c.remove(); }); [...tmp.children].slice(1).forEach(c => el.appendChild(c));
  if (bar) bar.style.transform = `scaleX(${Math.round(dn / all.length * 100) / 100})`;
}
document.addEventListener('click', e => {
  const s = e.target.closest('[data-cstop]'); if (s){ const ch = CHAINS[s.dataset.cstop]; if (ch && ch.ctl) ch.ctl.abort(); return; }
  const r = e.target.closest('[data-cretry]'); if (r){ const [key] = r.dataset.cretry.split(':'), ch = CHAINS[key]; if (!ch || ch.ctl) return;
    delete CHAINS[key]; chainRun(key, ch.title, ch.phases.map(ph => ph.map(s => ({...s, st: s.st === 'done' ? 'done' : 'wait'}))), {redraw: ch.redraw, done: ch.done, free: ch.free}); }
});

// C2 tabs that keep state: one side always on; the thumb slides to it
function tabsHTML(items, on, attr, label){
  return `<span class="thumb" aria-hidden="true"></span>` + items.map(([k, l, tip, n]) => `<button ${attr}="${k}" class="${k === on ? 'on' : ''}" aria-pressed="${k === on}" ${tip ? `data-tip="${esc(tip)}"` : ''}>${esc(l)}${n ? `<span class="cn">· ${n}</span>` : ''}</button>`).join('');
}
function setTabs(el, items, on, attr, label){   // draw, or just move the thumb when only the choice changed
  if (!el) return;
  const sig = items.map(x => x.join('|')).join('/');
  el.classList.add('seg', 'tabs'); el.setAttribute('role', 'group'); if (label) el.setAttribute('aria-label', label);
  if (el.dataset.sig !== sig){ el.dataset.sig = sig; el.innerHTML = tabsHTML(items, on, attr, label); }
  else el.querySelectorAll(`[${attr}]`).forEach(b => { b.classList.toggle('on', b.getAttribute(attr) === on); b.setAttribute('aria-pressed', b.getAttribute(attr) === on); });
  placeThumb(el);
}
function placeThumb(el){
  const b = el.querySelector('button.on'), t = el.querySelector('.thumb'); if (!t) return;
  if (!b || !b.offsetWidth){ el.classList.remove('ready', 'slide'); return; }
  const was = el.classList.contains('ready');
  t.style.width = b.offsetWidth + 'px'; t.style.transform = `translateX(${b.offsetLeft}px)`;
  if (!was){ el.classList.add('ready'); requestAnimationFrame(() => { if (!RM) el.classList.add('slide'); }); }
}
const placeThumbs = () => $$('.seg.tabs').forEach(placeThumb);
// the checks panel: over the page, it slides out (150 ms, faster than its 200 ms entrance; a fade only under reduced motion); as a column it just goes
function railHide(w){
  const r = w && w.querySelector('.rail'); if (!r) return;
  const close = () => { w.dataset.panel = 'hidden'; const t = w.querySelector('.railtoggle'); if (t && (!document.activeElement || document.activeElement === document.body || r.contains(document.activeElement))) t.focus({preventScroll:true}); };
  if (getComputedStyle(r).position !== 'absolute') return close();
  if (r.getAnimations().some(a => a.id === 'railout')) return;
  const a = r.animate(RM ? [{opacity:1}, {opacity:0}] : [{opacity:1, transform:'none'}, {opacity:0, transform:'translateX(16px)'}], {id:'railout', duration:RM ? 120 : 150, easing:'cubic-bezier(0.23,1,0.32,1)', fill:'forwards'});
  a.onfinish = () => { close(); a.cancel(); };
}
addEventListener('resize', () => $$('.seg.tabs').forEach(el => { el.classList.remove('slide'); placeThumb(el); if (!RM) requestAnimationFrame(() => el.classList.add('slide')); }));
// C2 tab content: the outgoing view fades out (120 ms) where it was, out of the layout, while the new one fades in (150 ms); opacity only, so it stays under reduced motion.
// el is the container that stays (its content is redrawn by render); a copy of it fades out on top, then goes.
// a still copy of el, out of the layout at el's place (no ids, no data-*, inert), for an exit that plays while the real element has already changed or gone
function ghostOf(el){
  const g = el.cloneNode(true);
  g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id')); g.removeAttribute('id');
  g.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => { if (a.name.startsWith('data-')) n.removeAttribute(a.name); }));
  Object.assign(g.style, {position:'absolute', left:el.offsetLeft + 'px', top:el.offsetTop + 'px', width:el.offsetWidth + 'px', height:el.offsetHeight + 'px', margin:0, pointerEvents:'none', zIndex:3, overflow:'hidden'});
  g.setAttribute('aria-hidden', 'true'); g.inert = true; g.classList.add('xghost');
  return g;
}
function xswap(el, render, into){
  if (!el || !el.isConnected || !el.offsetParent){ render(); return; }
  const g = ghostOf(el);
  render();
  if (!el.isConnected) return;
  el.after(g);
  g.animate([{opacity:1}, {opacity:0}], {duration:120, easing:'cubic-bezier(0.23,1,0.32,1)', fill:'forwards'}).onfinish = () => g.remove();
  const inn = typeof into === 'function' ? into() : into || el;
  if (inn && inn.isConnected) inn.animate([{opacity:0}, {opacity:1}], {duration:150, easing:'cubic-bezier(0.23,1,0.32,1)'});
}

// C9 details disclosure: a button and a region whose height opens
const DOPEN = new Set();
const disclHTML = (id, label, inner, cls = '') => `<button class="disc ${cls}" data-dsc="${esc(id)}" aria-expanded="${DOPEN.has(id)}">${ico('down')}${label}</button><div class="disc-body ${DOPEN.has(id) ? 'open' : ''}" data-dscb="${esc(id)}"><div><div class="disc-in">${inner}</div></div></div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-dsc]'); if (!b) return;
  const id = b.dataset.dsc, open = !DOPEN.has(id); if (open) DOPEN.add(id); else DOPEN.delete(id);
  b.setAttribute('aria-expanded', open); const body = b.nextElementSibling; if (body && body.matches('.disc-body')) body.classList.toggle('open', open); });

// C6 / C5: FLIP; items that stay slide from their old place, removed ones fade where they were
// container must outlive the redraw. Items are matched by data-k / data-flip; with `gone` (the one element being removed), by their order instead,
// so lists keyed by position (options, points, title rows) close the gap correctly. Under reduced motion the removed item still fades; the gap snaps.
function flip(container, sel, mutate, gone){
  if (!container){ mutate(); return; }
  const fade = (o, r) => { Object.assign(o.style, {position:'fixed', left:r.left + 'px', top:r.top + 'px', width:r.width + 'px', height:r.height + 'px', margin:0, pointerEvents:'none', zIndex:5});
    o.setAttribute('aria-hidden', 'true'); document.body.appendChild(o); o.animate([{opacity:1}, {opacity:0}], {duration:150, easing:'cubic-bezier(0.23,1,0.32,1)', fill:'forwards'}).onfinish = () => o.remove(); };
  const move = (e, f) => { if (RM || !f) return; const l = e.getBoundingClientRect(), dy = f.top - l.top, dx = f.left - l.left;
    if (Math.abs(dy) > .5 || Math.abs(dx) > .5) e.animate([{transform:`translate(${dx}px,${dy}px)`}, {transform:'none'}], {duration:200, easing:'cubic-bezier(0.65,0,0.35,1)'}); };
  const olds = [...container.querySelectorAll(sel)];
  if (gone){
    const keep = olds.filter(e => e !== gone && !gone.contains(e)), first = keep.map(e => e.getBoundingClientRect()), gr = gone.getBoundingClientRect(), copy = gone.cloneNode(true);
    mutate();
    [...container.querySelectorAll(sel)].forEach((e, i) => move(e, first[i]));
    fade(copy, gr); return;
  }
  const kOf = e => e.dataset.k != null ? e.dataset.k : e.dataset.flip;
  const first = new Map(olds.map(e => [kOf(e), e.getBoundingClientRect()]));
  mutate();
  const now = new Set();
  container.querySelectorAll(sel).forEach(e => { now.add(kOf(e)); move(e, first.get(kOf(e))); });
  olds.forEach(o => { if (now.has(kOf(o)) || o.isConnected && container.contains(o)) return; const r = first.get(kOf(o)); if (r) fade(o, r); });
}
// C3 / C6: new items land with a short stagger (first three 0, 40, 70 ms)
const landStyle = (i, cls = 'land') => `class="${cls}" style="animation-delay:${[0, 40, 70][Math.min(i, 2)]}ms"`;

// C4 Discuss panel: one design on Start, Structure and Outline. A screen gives its key, scope, messages and what Send and Revert do.
const DISC = {};   // key -> {scope() -> [{id, label, x}], msgs() -> [...], send(text), revert(n), ph, empty, off(), plus()}
function discussShell(key, close){
  const d = DISC[key];
  return `<div class="dh"><h3>Discuss</h3>${close ? `<button class="close-x" data-dclose="${key}" aria-label="Close" data-tip="Close">${ico('x')}</button>` : ''}</div>
    <div class="scope" data-dscope="${key}"></div>
    <div class="msgs" data-dmsgs="${key}" aria-live="polite"></div>
    <div class="compose"><textarea data-dmsg="${key}" rows="1" placeholder="${esc(d.ph)}" aria-label="Message"></textarea><span data-dsend-slot="${key}"></span></div>`;
}
function discussFill(key){
  const d = DISC[key], sc = document.querySelector(`[data-dscope="${key}"]`); if (!d || !sc) return;
  const jk = d.job ? d.job() : key, scope = d.scope(), msgs = d.msgs(), j = JOBS[jk], off = d.off ? d.off() : '';
  sc.innerHTML = scope.map((c, i) => `<span class="chip ${c.x ? '' : 'only'}" title="${esc(c.label)}"><span>${esc(c.label)}</span>${c.x ? `<button class="xb" data-dunscope="${key}:${esc(String(c.id))}" aria-label="Take ${esc(c.label)} out of the talk">${'<svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg>'}</button>` : ''}</span>`).join('') + (d.plus ? d.plus() : '');
  const box = document.querySelector(`[data-dmsgs="${key}"]`), n0 = box.childElementCount;
  box.innerHTML = (msgs.length ? msgs.map((m, n) => m.who === 'you' ? `<div class="msg me">${esc(m.text)}</div>`
    : `<div class="msg"><b>Claude</b>${esc(m.text)}${(m.chg || []).length ? `<div class="chg">${m.chg.map(c => `<span>${esc(c)}</span>`).join('')}${m.reverted ? '<span class="rv">Reverted</span>' : `<button class="btn sm" data-drev="${key}:${n}">${ico('undo')}Revert</button>`}</div>` : ''}</div>`).join('')
    : `<p class="dempty">${esc(off || d.empty)}</p>`)
    + (j && j.ctl ? `<div class="msg think fade">${spin()}<span data-peek="${jk}">${esc(tail(j.peek) || 'Thinking…')}</span></div>` : j && j.err ? errHTML(jk) : '');
  if (box.childElementCount !== n0) box.scrollTo({top:box.scrollHeight, behavior: smooth()}); else box.scrollTop = box.scrollHeight;
  const ta = document.querySelector(`[data-dmsg="${key}"]`); ta.disabled = !!off; ta.placeholder = off ? off : d.ph; if (ta.offsetParent) growTA(ta, 1, 6);
  document.querySelector(`[data-dsend-slot="${key}"]`).innerHTML = j && j.ctl ? `<button class="btn sm" data-stop="${jk}">${ico('x')}Stop</button>` : `<button class="btn primary sm" data-dsend="${key}" ${off ? 'disabled' : ''}>${ico('send')}Send</button>`;
}
function discussSend(key){
  const d = DISC[key], ta = document.querySelector(`[data-dmsg="${key}"]`); if (!d || !ta) return;
  const v = ta.value.trim(); if (!v || working(d.job ? d.job() : key) || (d.off && d.off())) return;
  ta.value = ''; growTA(ta, 1, 6); d.send(v);
}
function growTA(ta, min, max){ const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20, pad = ta.offsetHeight - ta.clientHeight + parseFloat(getComputedStyle(ta).paddingTop) + parseFloat(getComputedStyle(ta).paddingBottom);
  ta.style.height = 'auto'; const h = Math.min(Math.max(ta.scrollHeight + (ta.offsetHeight - ta.clientHeight), lh * min + pad), lh * max + pad); ta.style.height = h + 'px'; ta.style.overflowY = ta.scrollHeight + (ta.offsetHeight - ta.clientHeight) > h + 1 ? 'auto' : 'hidden'; }
document.addEventListener('click', e => {
  const s = e.target.closest('[data-dsend]'); if (s){ discussSend(s.dataset.dsend); return; }
  const r = e.target.closest('[data-drev]'); if (r){ const [key, n] = r.dataset.drev.split(':'); DISC[key].revert(+n); return; }
  const u = e.target.closest('[data-dunscope]'); if (u){ const [key, id] = u.dataset.dunscope.split(/:(.*)/s); if (DISC[key].unscope) DISC[key].unscope(id); return; }
});
document.addEventListener('keydown', e => { const ta = e.target.closest && e.target.closest('[data-dmsg]'); if (ta && e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); discussSend(ta.dataset.dmsg); } });
document.addEventListener('input', e => { if (e.target.matches('[data-dmsg]')) growTA(e.target, 1, 6); });

// §1.3: a click on empty space clears the selection on the screens that have one; Esc clears it too (after closing anything open)
const DESELECT = {};   // screen -> () => true when something was cleared
document.querySelector('.main').addEventListener('pointerdown', e => {
  const f = DESELECT[cur]; if (!f || e.button !== 0) return;
  if (e.target.closest('[data-sel-owner], .rail, .thread, .dpanel, .pop, .toast, .sheet, button, a, input, textarea, select, label, [contenteditable=true], .seg, .errbox, .prog')) return;
  f();
});
const ESCAPES = [];   // menus and boxes that close on Esc, newest first: () => true when one closed
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  for (const f of ESCAPES) if (f()){ e.preventDefault(); return; }
  const ed = document.activeElement; if (ed && (ed.isContentEditable || ed.matches('textarea, input')) && ed.closest('.main')){ ed.blur(); e.preventDefault(); return; }
  const f = DESELECT[cur]; if (f && f()) e.preventDefault();
});
// cards and numbers that select or open on a click (check cards, Final's source numbers) are in the tab order; Enter does what a click does
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing) return;
  const t = e.target; if (!t.matches || !t.matches('.ck[data-ck][tabindex], [role=button][tabindex]:not(button)')) return;
  e.preventDefault(); t.click();
});
// small menus (More, a scope's +): open with the C1 motion, close on a pick, outside click or Esc
function popToggle(pop, btn, open = pop.hidden){
  if (open){ $$('.pop.mine').forEach(p => { if (p !== pop) popToggle(p, null, false); }); pop.hidden = false; pop.classList.remove('out', 'in'); void pop.offsetWidth; pop.classList.add('in', 'mine'); if (btn) btn.setAttribute('aria-expanded', 'true'); pop._btn = btn; }
  else if (!pop.hidden){ pop.classList.remove('in'); pop.classList.add('out'); const b = pop._btn; if (b) b.setAttribute('aria-expanded', 'false'); setTimeout(() => { if (pop.classList.contains('out')){ pop.hidden = true; pop.classList.remove('out', 'mine'); } }, RM ? 0 : 120); }
}
ESCAPES.push(() => { const p = $$('.pop.mine').find(x => !x.hidden && !x.classList.contains('out')); if (!p) return false; const b = p._btn; popToggle(p, null, false); if (b && b.isConnected) b.focus(); return true; });
document.addEventListener('pointerdown', e => { $$('.pop.mine').forEach(p => { if (!p.hidden && !p.contains(e.target) && !(p._btn && p._btn.contains(e.target))) popToggle(p, null, false); }); });


// what the modules (screen-write.js, screen-final.js) draw with: the page's own components, never copies
// C7 check card: one shell for every check (Outline in app-structure.js; Write and the Shorts Script in screen-write.js). The parts come in as HTML.
function checkCardHTML({attrs = '', cls = '', num = '', color = '', title = '', pill = '', after = '', why = '', body = ''}){
  return `<div class="ck ${cls}" ${attrs} data-sel-owner><div class="ct"><span class="k ${color}">${num}</span><span class="tt">${title}</span>${pill}</div>${after}${why}${body}</div>`;
}
const UIKIT = {run, xswap, smooth, chainRun, chainModel, chainStep:(key, pid) => chainStep(key, pid), chainTick, spin, btnWork, workHTML, workLine, errHTML, errBox, skeleton, progressCard, progressBody, tabsHTML, setTabs, placeThumbs, disclosure:disclHTML, flip, landStyle, checkCard:checkCardHTML,
  discuss:{add:(key, cfg) => { DISC[key] = cfg; }, shell:discussShell, fill:discussFill},
  deselect:(screens, fn) => screens.forEach(k => { DESELECT[k] = fn; }), escape:fn => { ESCAPES.unshift(fn); }};

