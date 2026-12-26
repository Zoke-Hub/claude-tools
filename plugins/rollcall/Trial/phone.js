/* RollCall · by Zoke. The phone camera: what a 3D set's own QR code opens.
   Holds: the list of the set's cameras; one camera's live picture with the stick, up and down, lens, gimbal, the lock checklist, Track and Record as two separate things, playing the take back; the sheet with every camera setting, the takes, and how the phone's movement is used (distance, steadiness); full screen on a phone and keeping taps on the right button there.
   Needs: builder.js (kit: the set, its cameras and its time), motion.js (Steady, Rig), track.js, live.js; core.js.
   Gives: openPhone(projectId, setId), closePhone(). */
import { open, close, kit } from './builder.js';
import { Steady, Metre, Rig, relTo, pack, HZ, MAXTAKE, anglesOf } from './motion.js';
import { startTracking } from './track.js';
import { tell } from './live.js';

const $ = (s, el) => el?.querySelector(s), r2 = v => Math.round(v * 100) / 100, f1 = t => t.toFixed(1), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem('rc.phone.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rc.phone.' + k, JSON.stringify(v)); } catch {} } };
const here = { get() { try { return JSON.parse(sessionStorage.getItem('rc.phone')) || {}; } catch { return {}; } }, set(v) { try { sessionStorage.setItem('rc.phone', JSON.stringify(v)); } catch {} } };
const lockIc = '<svg class="i" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
let P = null;                                           // the open phone camera

export function closePhone() { if (!P) return; const p = P; P = null; document.documentElement.classList.remove('fs'); cancelAnimationFrame(p.raf); clearInterval(p.wait); p.track?.stop(); tell(null); if (p.feed) close(); p.el.remove(); }
export function openPhone(pid, sid) {
  if (P && P.pid === pid && P.sid === sid) return; closePhone();
  const el = document.createElement('div'); el.className = 'pc'; document.body.append(el); P = { pid, sid, el, from: Date.now() };
  el.innerHTML = '<div class="pmsg"><h2>Opening the set…</h2></div>';
  const look = () => {
    if (!P) return; const d = S.shoots.find(x => x.id === pid); if (d && S.cur !== pid) { S.cur = pid; save(); }
    if (d && kit.setById(sid)) { clearInterval(P.wait); P.wait = null; kit.firstBuild(kit.setById(sid)); const h = here.get(); list(); if (h.sid === sid && camsOf().some(c => c.id === h.cam)) feed(h.cam, h.asked); return; }
    if (Date.now() - P.from > 12000 && !P.told0) { P.told0 = true; el.innerHTML = gone('Sign in with the same Claude account as the computer.'); }      // once: drawn again it could miss a tap
  };
  P.wait = setInterval(look, 400); look();
  el.addEventListener('click', click);
}
const gone = say => `<div class="pmsg"><h2>This set isn’t here</h2><p>${say}</p><button class="bbtn" data-p="app">Open RollCall</button></div>`;
const camsOf = () => (kit.setById(P.sid)?.build?.items || []).filter(x => x.kind === 'cam');
const takes = id => (sh().moves || []).filter(m => m.set === P.sid && m.cam === id);

/* ---------- the list ---------- */
function list() {
  if (P.feed) { stopAll(); P.feed = P.hud = null; close(); } P.el.hidden = false; here.set({}); tell(null);
  const s = kit.setById(P.sid), cs = camsOf(); if (!s) { P.el.innerHTML = gone('It was deleted on another device.'); return; } P.sig = cs.map(c => c.id + c.lens + c.cam + takes(c.id).length).join();
  P.el.innerHTML = `<div class="plist"><p class="pk">${esc(sh().name)}</p><h1>${esc(s.name)}</h1><p class="psub">${cs.length ? 'Pick a camera' : 'No cameras yet'}</p>
    ${cs.map((c, i) => { const n = takes(c.id).length; return `<button class="pcam" data-pcam="${esc(c.id)}"><span class="cdot" style="background:${kit.CAMCOL[i % kit.CAMCOL.length]}"></span><span class="pn"><b>${esc(kit.camLabelOf(c))}</b><i>${c.lens || 35} mm · f/${c.fstop || 2.8} · ${esc(c.aspect || '16:9')}</i></span><span class="pt">${n ? n + (n > 1 ? ' moves' : ' move') : ''}</span>${ic('arrow', 'i')}</button>`; }).join('')}
    <button class="bbtn" data-p="add">${ic('plus', 'i')}Add a camera</button></div>`;
}

/* ---------- one camera's picture ---------- */
function feed(id, asked) {
  here.set({ sid: P.sid, cam: id }); if (P.feed) { stopAll(); P.feed = id; kit.B.sel = id; kit.setView('cam:' + id); chips(); sync(); return; }
  P.feed = id; P.el.hidden = true; const me = P; open(P.sid, { phone: true, view: true, cam: id }); if (!kit.B) { P.feed = null; P.hud = null; list(); return; } const B = kit.B; B.sel = id;
  B.onInsp = () => { if (P?.sheet) sheet(P.sheet); chips(); }; B.onMoves = () => { chips(); if (P?.sheet === 'moves') sheet('moves'); }; B.onSet = k => { if (['y', 'rot', 'tilt', 'roll', 'aspect', 'cam'].includes(k) && P?.rig && k !== 'cam' && k !== 'aspect' && !P.rec) { P.rig = null; B.live = null; } };
  B.onPlay = on => { icons(); if (on) P.from = B.t; else if (B.t >= kit.lengthOf() - 0.02 && !P.rec) kit.setTime(P.from || 0); };      // played to the end: back to where it began, ready to record again
  B.onClose = () => { if (P === me && P.feed) { stopAll(true); P.feed = P.hud = null; setTimeout(() => P === me && !P.feed && list()); } };
  const h = P.hud = document.createElement('div'); h.className = 'phud'; B.el.append(h);
  h.innerHTML = `<div class="ptop"><button class="bbtn" data-p="list">${ic('back', 'i')}Cameras</button><div class="pchips"></div><button class="bbtn" data-p="set" aria-label="Camera settings">${ic('gear', 'i')}<span>Settings</span></button></div>
    <div class="pstat" aria-live="polite"></div><div class="pcount" hidden></div>
    <div class="pmove"><div class="pstick" role="application" aria-label="Move the camera: push to walk it around"><span></span></div><div class="pud"><button class="bbtn" data-ud="1" aria-label="Up">${ic('arrow', 'i up')}</button><button class="bbtn" data-ud="-1" aria-label="Down">${ic('arrow', 'i down')}</button></div></div>
    <div class="pbar"><button class="bbtn" data-p="play" aria-label="Play or pause"></button><input type="range" class="pscrub" min="0" step="0.05" aria-label="Time"><span class="ptime"></span></div>
    <div class="pgo"><button class="bbtn" data-p="gimbal" aria-pressed="false">Gimbal</button><button class="bbtn" data-p="lock" aria-haspopup="menu" aria-expanded="false">${lockIc}<span>Lock</span></button><div class="plock" role="menu" hidden></div><div class="plens"><button class="bbtn" data-ln="-1" aria-label="Wider lens">${ic('minus', 'i')}</button><b></b><button class="bbtn" data-ln="1" aria-label="Longer lens">${ic('plus', 'i')}</button></div><button class="bbtn ptrack" data-p="track" aria-pressed="false">${ic('move', 'i')}<span>Track</span></button><button class="prec" data-p="rec" aria-label="Record"><i></i></button></div>
    <div class="psheet" hidden></div><button class="pfull" data-p="full" hidden>${ic('expand', 'i')}<b>Tap for full screen</b><span data-p="nofull">Not now</span></button>`;
  h.addEventListener('click', click); h.addEventListener('input', input); h.addEventListener('change', input); for (const n of ['pointerup', 'pointercancel', 'touchend']) h.addEventListener(n, () => { if (P) P.scrubbing = false; }); stick($('.pstick', h)); for (const b of h.querySelectorAll('[data-ud]')) { const go = v => e => { e.preventDefault(); P.ud = v; if (!v) settle(); }; b.addEventListener('pointerdown', go(+b.dataset.ud)); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, e => { if (P?.ud) go(0)(e); }); }
  drag(B.renderer.domElement); P.ud = 0; P.st = [0, 0]; P.last = performance.now(); chips(); sync(); lockMenu(); kit.fit(); loop(); cover();
  status(asked ? 'Tap Track again' : '');
}
function stopAll(gone) { if (!P) return; P.track?.stop(); P.track = null; P.rig = null; P.rec = null; clearTimeout(P.cd); P.cd = null; if (kit.B && !gone) { kit.B.lowPower = kit.B.rec = false; kit.B.live = null; kit.pause(); } if (P.hud) { $('.pcount', P.hud).hidden = true; } P.sheet = null; if ($('.psheet', P.hud)) $('.psheet', P.hud).hidden = true; }
const cam = () => kit.B && kit.cur().items.find(x => x.id === P.feed);
function chips() { if (!P?.hud) return; const cs = kit.cur().items.filter(x => x.kind === 'cam'); $('.pchips', P.hud).innerHTML = cs.map((c, i) => `<button class="${c.id === P.feed ? 'on' : ''}" data-pcam="${esc(c.id)}"><span class="cdot" style="background:${kit.CAMCOL[i % kit.CAMCOL.length]}"></span>${esc(kit.camLabelOf(c))}</button>`).join(''); $('.plens b', P.hud).textContent = (cam()?.lens || 35) + ' mm'; }
function status(t) { if (P) { P.say = t; const e = $('.pstat', P.hud); if (e) { e.textContent = t; e.hidden = !t; } } }
function icons() { if (!P?.hud) return; const B = kit.B; if (!B) return; $('[data-p="play"]', P.hud).innerHTML = `<svg class="i s" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="${B.playing && !P.rec ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M8 5v14l11-7z'}"/></svg>`; $('.ptrack', P.hud).setAttribute('aria-pressed', String(!!P.track)); $('.ptrack span', P.hud).textContent = P.starting ? 'Starting' : P.track ? 'Tracking' : 'Track'; P.hud.classList.toggle('recording', !!P.rec); }
function sync() { icons(); const s = $('.pscrub', P.hud); s.max = kit.lengthOf(); s.value = kit.B.t; $('.ptime', P.hud).textContent = `${f1(kit.B.t)} / ${f1(+s.max)} s`; }

const LOCKS = { pan: 'Pan', tilt: 'Tilt', roll: 'Roll', side: 'Left / right', fwd: 'Forward / back', up: 'Up / down' }, locks = () => mem.get('locks', {});
function lockMenu(open) {
  const el = $('.plock', P.hud), l = locks(); if (open !== undefined) el.hidden = !open; el.innerHTML = Object.entries(LOCKS).map(([k, n]) => `<button role="menuitemcheckbox" aria-checked="${!!l[k]}" data-lock="${k}"><i>${l[k] ? ic('check', 'i s') : ''}</i>${n}</button>`).join('');
  const n = Object.values(l).filter(Boolean).length, b = $('[data-p="lock"]', P.hud); b.setAttribute('aria-expanded', String(!el.hidden)); b.classList.toggle('has', n > 0); $('span', b).textContent = n ? `Lock · ${n}` : 'Lock'; $('[data-p="gimbal"]', P.hud).setAttribute('aria-pressed', String(mem.get('gimbal', false)));
}
/* the camera in your hand: made from where the set camera is, then moved by the tracker, the stick or a finger */
function rig() { if (!P.rig) { P.rig = new Rig(kit.camPose(cam())); P.rig.gain = mem.get('gain', 1); P.rig.setLocks(locks()); P.rig.setGimbal(mem.get('gimbal', false)); } return P.rig; }
function show() { const B = kit.B; B.live = { id: P.feed, ...P.rig.pose() }; kit.place(cam()); B.need = true; }
/* let go without recording: a camera with no recorded moves stays where you left it */
function settle(say) {
  const c = P && cam(); if (!c || !P.rig || P.track || P.rec || P.cd) return; if (takes(c.id).length) { status('Free look'); return; }
  const was = { x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: c.tilt, roll: c.roll }, s = P.rig.pose(), a = anglesOf(s.q); Object.assign(c, { x: r2(s.p.x), y: r2(s.p.y), z: r2(s.p.z), rot: r2(a.rot), tilt: r2(a.tilt), roll: r2(a.roll) });
  P.rig = null; kit.B.live = null; kit.rebuildItem(c); kit.touched(); if (P.sheet === 'cam') sheet('cam');
  if (say) toast('The camera stays here', kit.back(b => { const x = b.items.find(x => x.id === c.id); if (x) Object.assign(x, was); }));
}
function loop() {
  if (!P?.feed || !kit.B) return; if (!cam()) { toast('This camera was removed on another device'); list(); return; }
  P.raf = requestAnimationFrame(loop); const now = performance.now(), gap = now - P.last, dt = Math.min(0.1, gap / 1000), B = kit.B; P.last = now;
  if (P.rec && gap > 3000) stopRec();                      // the phone was locked or a call came in: the take ends there
  if (P.st[0] || P.st[1] || P.ud) { if (B.playing && !P.rec) kit.pause(); rig().slide(P.st[0] * 1.4 * dt, -P.st[1] * 1.4 * dt, P.ud * 0.7 * dt); show(); }
  if (P.rig?.gimbal && B.live && (P.rec || !B.playing)) { P.rig.step(dt); show(); }
  if (P.rec) {
    const el = Math.min(MAXTAKE, (now - P.rec.at) / 1000); B.t = P.rec.t + el; kit.applyTime(); const c = cam(), at = kit.camPose(c); while (P.rec.list.length <= el * HZ) P.rec.list.push(relTo(P.rec.base, at));
    $('.pstat', P.hud).textContent = `Recording ${f1(el)} s`; $('.pstat', P.hud).hidden = false; if (el >= MAXTAKE) stopRec();
  }
  if (!P.scrubbing) sync();
  if (now - (P.told || 0) > 32) { P.told = now; const on = !!B.live, a = on && B.live; tell({ set: P.sid, cam: P.feed, on, ...(on ? { p: a.p.toArray().map(v => +v.toFixed(4)), q: a.q.toArray().map(v => +v.toFixed(5)) } : {}), t: r2(B.t), rec: !!P.rec, play: B.playing }); }
}

/* ---------- Track ---------- */
async function track() {
  if (P.starting) return; if (P.track) { P.track.stop(); P.track = null; kit.B.lowPower = false; icons(); status(''); if (!P.rec) settle(true); return; }
  const me = P, S1 = P.steady = new Steady(mem.get('steady', 50)); P.starting = true; P.wave = new Metre(); P.waveAt = 0; icons(); here.set({ sid: P.sid, cam: P.feed, asked: true }); if (kit.B.playing) kit.pause();
  try {
    const t = await startTracking({ say: status, fail: m => { status('Tracking stopped: ' + m); if (P !== me) return; P.track?.stop(); P.track = null; if (kit.B) kit.B.lowPower = false; icons(); if (!P.rec) settle(true); },
      feel(a, t) { if (P === me && P.wave) { P.felt = true; P.wave.feel(a, t); } },
      pose(p, q, dt, good) {
        if (P !== me || !P.feed || !cam()) return; const s = S1.step(p.clone().multiplyScalar(mem.get('metre', 1)), q, dt, good); if (P.wave) { measure(p, S1); if (!s.q) return; }      // the distance was just set: start afresh with the next one
        if (P.starting) return; rig().track(s.p, s.q, dt); if (kit.B.playing && !P.rec) return; show();     // while a take plays back, the picture is the take's
        if (!P.rec) { const m = s.lost ? 'Finding its place…' : P.wave && P.felt ? 'Wave the phone side to side' : ''; if (m !== P.say) status(m); }
      } });
    if (P !== me || !P.feed) { t.stop(); return; } P.track = t; if (P.rig) P.rig.last = null; kit.B.lowPower = true; status('');
  } catch (e) {
    if (P !== me) return;
    status(e.message === 'motion' || e.name === 'NotAllowedError' ? `Allow ${e.message === 'motion' ? 'motion' : 'the camera'}, then tap Track again. Works in Safari or Chrome, not the Claude app.` : 'Couldn’t start tracking: ' + (e.message || e));
  } finally { if (P === me) { P.starting = false; here.set({ sid: P.sid, cam: P.feed }); icons(); } }
}

/* the wave after Track is tapped: once the motion sensor and the camera agree on how far it went, a metre is a metre */
function measure(p, st) {
  const now = performance.now() / 1000; P.wave.see(p, now); if (P.rec || P.cd || now - P.waveAt < 0.2) return; P.waveAt = now; const v = P.wave.value(); if (!v) return;
  P.wave = null; mem.set('metre', clamp(v, 0.05, 20)); st.reset(); if (P.rig) P.rig.last = null; status(''); toast('Distance set'); if (P.sheet === 'phone') sheet('phone');
}

/* ---------- Record ---------- */
function record() {
  if (P.rec) return stopRec(); if (P.cd) { clearTimeout(P.cd); P.cd = null; $('.pcount', P.hud).hidden = true; settle(); return; }
  if (kit.B.playing) kit.pause(); if (P.sheet) hideSheet(); let n = 3; const c = $('.pcount', P.hud), go = () => { if (!P) return; if (n) { c.hidden = false; c.textContent = n--; P.cd = setTimeout(go, 800); return; } c.hidden = true; P.cd = null; begin(); }; go();
}
function begin() { const c = cam(), B = kit.B; if (!c) return; rig(); show(); B.rec = true; P.rec = { t: r2(B.t), at: performance.now(), list: [], base: { x: c.x, y: c.y, z: c.z, rot: c.rot } }; icons(); }
function stopRec() {
  const R = P.rec, c = cam(), B = kit.B; P.rec = null; B.rec = false; status(''); const d = (R.list.length - 1) / HZ;
  if (d >= 0.3 && c) {
    const all = kit.allMoves(), old = kit.movesOf(c.id).filter(m => m.t < R.t + d && m.t + m.d > R.t), m = { id: uid(), set: P.sid, cam: c.id, t: R.t, d: r2(d), tilt: c.tilt || 0, s: pack(R.list), at: new Date().toISOString() };
    kit.dropMoves(old); all.push(m); save();
    toast(`Saved, ${f1(d)} s${old.length ? '. It replaced what was there' : ''}`, kit.back(() => { kit.dropMoves([m]); kit.addMoves(old); }));
  }
  if (!P.track) { P.rig = null; B.live = null; } kit.setTime(R.t); chips(); sync();
}
function playTake() { const B = kit.B; if (P.rec) return; if (B.playing) { kit.pause(); return; } B.live = null; if (!P.track) P.rig = null; P.scrubbing = false; status(''); kit.play(); }

/* ---------- fingers ---------- */
function stick(el) {
  const k = el.firstElementChild, set = (x, y) => { P.st = [x, y]; k.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
  const mv = e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.max(1, Math.hypot(x, y)), dz = v => Math.abs(v) < 0.12 ? 0 : v; set(dz(x / l), dz(y / l)); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} P.sticking = true; mv(e); }); el.addEventListener('pointermove', e => { if (P?.sticking) mv(e); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { if (!P?.sticking) return; P.sticking = false; set(0, 0); settle(); });
}
function drag(cv) {                                      // a finger on the picture pans and tilts, while the phone isn't tracked
  let d = null; cv.addEventListener('pointerdown', e => { if (!P?.feed || P.track || P.sheet) return; if (kit.B.playing && !P.rec) kit.pause(); d = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch {} });
  cv.addEventListener('pointermove', e => { if (!d) return; const k = kit.B.shotCam.fov / cv.clientHeight; rig().look((e.clientX - d[0]) * k, (e.clientY - d[1]) * k); d = [e.clientX, e.clientY]; show(); });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { if (d) { d = null; settle(); } });
}

/* ---------- full screen ---------- */
/* On a phone the camera always runs full screen. A browser only allows that during a tap, so the first tap does it, and
   when the phone leaves full screen by itself (a permission question, a swipe) a cover asks for the next one. */
const full = () => document.fullscreenElement || document.webkitFullscreenElement, PHONE = matchMedia('(pointer:coarse)').matches;
function goFull() {
  const r = document.documentElement, go = r.requestFullscreen || r.webkitRequestFullscreen; if (!P || !PHONE || P.nofs || full()) return; if (!go) { P.nofs = true; return; }
  try { Promise.resolve(go.call(r, { navigationUI: 'hide' })).then(fresh, () => { if (P) { P.nofs = (P.fsNo = (P.fsNo || 0) + 1) > 1; cover(); } }); } catch { P.nofs = true; cover(); }
}
function cover() { const c = P?.hud && $('.pfull', P.hud); if (c) c.hidden = !PHONE || P.nofs || !!full() || !!P.sheet; }
/* Safari can keep the tap areas of the old screen size: draw the controls again once the new size has settled */
function fresh() {
  document.documentElement.classList.toggle('fs', !!full()); cover();
  for (const t of [60, 350, 900]) setTimeout(() => { if (!P?.hud) return; scrollTo(0, 0); P.hud.style.display = 'none'; void P.hud.offsetHeight; P.hud.style.display = ''; if (kit.B) kit.fit(); }, t);
}
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (P) fresh(); }); addEventListener('orientationchange', () => { if (P) fresh(); });
/* and if a tap still reaches another button than the one drawn under the finger, press the drawn one */
const CAN = 'button, [data-pcam], select, input, a, .pstick';
const drawn = (x, y) => [...(P?.hud?.querySelectorAll(CAN) || [])].reverse().find(b => { const r = b.getBoundingClientRect(); return r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && !b.closest('[hidden]') && getComputedStyle(b).pointerEvents !== 'none'; });
document.addEventListener('click', e => {
  if (!P?.hud || !e.isTrusted || !full() || !(e.clientX || e.clientY)) return; const top = P.sheet ? $('.psheet', P.hud) : null, want = drawn(e.clientX, e.clientY), got = e.target.closest?.(CAN);
  if (!want || want === got || (top && !top.contains(want)) || want.contains(got) || got?.contains(want) || want.tagName !== 'BUTTON') return;
  e.stopImmediatePropagation(); e.preventDefault(); want.click();
}, true);

/* ---------- the settings sheet ---------- */
function hideSheet() { P.sheet = null; $('.psheet', P.hud).hidden = true; cover(); }
function sheet(k) {
  const el = $('.psheet', P.hud), c = cam(); if (!c) return; P.sheet = k; el.hidden = false; lockMenu(false); cover(); const top = el.querySelector('.psb')?.scrollTop || 0, tab = (id, n) => `<button data-tab="${id}" class="${k === id ? 'on' : ''}">${n}</button>`; let h;
  if (k === 'cam') h = kit.camSettings(c);
  else if (k === 'moves') { const ms = kit.movesOf(c.id); h = (ms.length ? ms.map((m, i) => `<div class="pmv"><div><b>Move ${i + 1}</b><i>starts at ${f1(m.t)} s, lasts ${f1(m.d)} s</i></div><button class="bbtn" data-mvat="${esc(m.id)}">Go to</button><button class="bbtn danger" data-mvdel="${esc(m.id)}" aria-label="Delete move ${i + 1}">${ic('trash', 'i s')}</button></div><label class="irow"><span>Starts at</span><span class="rng"><input type="range" data-mvt="${esc(m.id)}" min="0" max="${Math.max(30, Math.ceil(kit.lengthOf()))}" step="0.1" value="${m.t}"><output>${m.t} s</output></span></label>`).join('') : '<p class="inote">No moves yet</p>'); }
  else { h = `<div class="irow"><span>Distance</span><div class="ibtns"><button class="bbtn" data-p="measure" ${P.track ? '' : 'disabled'}>${P.track ? 'Set it again' : 'Set when you tap Track'}</button></div></div>`
    + kit.row('Movement scale', `<span class="rng"><input type="range" data-ph="gain" min="0.25" max="5" step="0.25" value="${mem.get('gain', 1)}"><output>${mem.get('gain', 1)}×</output></span>`)
    + kit.row('Steadiness', `<span class="rng"><input type="range" data-ph="steady" min="0" max="100" step="5" value="${mem.get('steady', 50)}"><output>${mem.get('steady', 50)} %</output></span>`)
    + `<div class="ibtns"><button class="bbtn" data-p="recentre">Reset position</button></div>`
    + '<p class="inote">Tracking: <a href="https://github.com/8thwall/engine/blob/main/LICENSE" target="_blank" rel="noopener">XR Engine</a>, © 2026 Niantic Spatial, Inc.</p>'; }
  el.innerHTML = `<div class="psh"><div class="ptabs">${tab('cam', 'Camera')}${tab('moves', 'Moves')}${tab('phone', 'Phone')}</div><button class="bbtn" data-p="hide" aria-label="Close settings">${ic('x', 'i')}</button></div><div class="psb">${h}</div>`; el.querySelector('.psb').scrollTop = top;
}
function input(e) {
  const t = e.target, out = t.nextElementSibling; if (t.classList.contains('pscrub')) { if (P.rec) return; const B = kit.B; B.live = null; if (!P.track) P.rig = null; if (B.playing) kit.pause(); P.scrubbing = e.type === 'input'; kit.setTime(+t.value); status(''); sync(); return; }
  if (t.dataset.mvt) { const m = kit.allMoves().find(m => m.id === t.dataset.mvt); if (m) { m.t = +t.value; out.textContent = m.t + ' s'; if (e.type === 'change') { kit.changed(); sheet('moves'); } } return; }
  const k = t.dataset.ph; if (!k) return; const v = +t.value; mem.set(k, v); if (out?.tagName === 'OUTPUT') out.textContent = v + (k === 'gain' ? '×' : ' %'); if (k === 'gain') P.rig?.setGain(v); if (k === 'steady' && P.steady) P.steady.amount = v;
}
function click(e) {
  if (!e.target.closest('[data-p="track"],[data-p="nofull"],[data-p="app"]')) goFull();
  const pc = e.target.closest('[data-pcam]'), ln = e.target.closest('[data-ln]'), tb = e.target.closest('[data-tab]'), ma = e.target.closest('[data-mvat]'), md = e.target.closest('[data-mvdel]'), b = e.target.closest('[data-p]'); if (!P) return;
  if (pc) { if (!P.rec && !P.cd && pc.dataset.pcam !== P.feed) feed(pc.dataset.pcam); return; }
  if (ln) { const c = cam(); if (!c) return; const all = kit.lensList(), now = c.lens || 35, n = +ln.dataset.ln > 0 ? all.find(l => l > now) : [...all].reverse().find(l => l < now); if (n) { c.lens = n; kit.rebuildItem(c); kit.touched(); chips(); if (P.sheet === 'cam') sheet('cam'); } return; }
  if (tb) { sheet(tb.dataset.tab); return; }
  if (ma) { const m = kit.allMoves().find(m => m.id === ma.dataset.mvat); if (m) { kit.B.live = null; if (!P.track) P.rig = null; kit.setTime(m.t); hideSheet(); } return; }
  if (md) { const m = kit.allMoves().find(m => m.id === md.dataset.mvdel); if (m) { kit.dropMoves([m]); kit.changed(); sheet('moves'); chips(); toast('Camera move deleted', kit.back(() => kit.addMoves([m]))); } return; }
  const lk = e.target.closest('[data-lock]');
  if (lk) { const l = locks(); l[lk.dataset.lock] = !l[lk.dataset.lock]; mem.set('locks', l); P.rig?.setLocks(l); lockMenu(); return; }
  if (P.hud && b?.dataset.p !== 'lock') lockMenu(false);
  if (!b) return;
  switch (b.dataset.p) {
    case 'list': list(); break; case 'app': closePhone(); location.hash = '#shots'; break; case 'track': track(); break; case 'rec': record(); break; case 'play': playTake(); break;
    case 'set': P.sheet ? hideSheet() : sheet('cam'); break; case 'hide': hideSheet(); break;
    case 'measure': P.wave = new Metre(); hideSheet(); break;
    case 'gimbal': { const on = !mem.get('gimbal', false); mem.set('gimbal', on); if (P.rig) P.rig.setGimbal(on); lockMenu(); break; } case 'lock': lockMenu($('.plock', P.hud).hidden); break;
    case 'full': break; case 'nofull': P.nofs = true; cover(); break;
    case 'recentre': { const c = cam(); if (!c) break; const has = takes(c.id).length; P.rig = null; kit.B.live = null; kit.applyTime(); hideSheet(); if (!has) toast('Position reset'); break; }
    case 'add': { const s = kit.setById(P.sid); open(P.sid, { phone: true, view: true }); if (kit.B) { kit.add(); const id = camsOf().at(-1)?.id; close(); save(); list(); if (id) feed(id); } break; }
  }
}
/* a change from the other device while the list is open */
export function phoneChanged() { if (P && !P.feed && !P.wait && kit.setById(P.sid)) { const s = camsOf().map(c => c.id + c.lens + c.cam + takes(c.id).length).join(); if (s !== P.sig) list(); } }
