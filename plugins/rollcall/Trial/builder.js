/* RollCall · by Zoke. 3D set builder and viewer.
   Holds: the 3D set builder (a room or an outdoor place at any time of day, props, people, film lights, cameras), its plan / 3D / camera views with real lens and sensor framing and depth of field, the set's time (playing people's keys and cameras' recorded moves), the Make new box and the Added group, saving a camera's frame to a shot, and the read-only viewer the on-set view shows. phone.js draws the phone camera on top of it.
   Needs: three.js in vendor/three (through the import map in index.html); props.js (what stands in a set), people.js (figures and poses), motion.js (keys, moves), timeline.js (the panel under the set), live.js (following a phone), sky.js (times of day), import3d.js (when a 3D file is added); core.js, cameras.js (cams, camLabel), app.js (fsLabel, fsIcon, route, render).
   Gives: kit (what phone.js uses); window.RCBuilder: open(setId, { view, cam, phone }), close(), DEFAULT_BUILD(), libraryChanged() for sync.js. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FLOORS, FURN, FRAMES, SWATCH, METAL, floorColor, floorMaterial, furniture, variantKey, addedProp, library, libById, variantsOf, propColors, modelState, modelError, onModel, free, freeShared, labelSprite, mat, box, cyl } from './props.js';
import { BODIES, POSES, HOLDS, HAIR, SKIN, HAIRCOL, GROUPS, COATS, person, poseOf, mixPose, walkPose, setPose, holdOf } from './people.js';
import { stateAt, putKey, camAt, movesEnd, anglesOf } from './motion.js';
import { timeline } from './timeline.js';
import { watchPhone, readyClaude, sendToClaude } from './live.js';
import { TIMES, timeOf, sunDir, skyDome, skyTexture, freeSky } from './sky.js';

/* ---------- what a set can hold ---------- */
const SENSORS = { ff: { name: 'Full frame', w: 36, h: 24 }, s35: { name: 'Super 35', w: 24.89, h: 18.66 }, apsc: { name: 'APS-C', w: 23.5, h: 15.6 }, mft: { name: 'Micro 4/3', w: 17.3, h: 13 } };
const ASPECTS = { '16:9': 16 / 9, '2.39:1': 2.39, '1.85:1': 1.85, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 };
const FSTOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16];
const WALLS = ['#E9E4DA', '#D8CBB6', '#B9C4C9', '#8E9B8A', '#C7826B', '#3A3D42', '#F4F2EE'];
const CAMCOL = ['#EE6A35', '#4C8DF6', '#62C58C', '#C678DD', '#E5C07B'];
// strength at 100 %, in three.js's physical units (candela), set against the daylight so a lit face sits near a well-exposed white at about 3 m
const LIGHTS = { softbox: { name: 'Soft box', angle: 55, pen: 0.95, cd: 42 }, panel: { name: 'LED panel', angle: 70, pen: 0.7, cd: 30 }, fresnel: { name: 'Fresnel (hard)', angle: 24, pen: 0.25, cd: 80 }, practical: { name: 'Practical lamp', cd: 4 } };

/* the part of the world things can stand in: the room, or a patch of ground outdoors */
const isOut = R => R.place === 'out';
const area = R => isOut(R) ? { w: R.ow || 18, d: R.od || 14 } : { w: R.w, d: R.d };
function DEFAULT_BUILD() { return { v: 1, room: { w: 6, d: 5, h: 2.8, wall: '#E9E4DA', floor: 'wood', window: 'back', daylight: 60, place: 'in', time: 'midday' }, items: [], exposure: 1 }; }

/* ---------- small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const D2R = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r2 = v => Math.round(v * 100) / 100;
const mm = s => { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? +m[1] : 35; };
function kelvin(k) {                                   // colour temperature to RGB (Tanner Helland's fit)
  const t = k / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  return new THREE.Color(clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255);
}
function fov(c) {                                      // a real lens on a real sensor, framed to the chosen aspect
  const s = SENSORS[c.sensor] || SENSORS.ff, a = ASPECTS[c.aspect] || 16 / 9, f = c.lens || 35;
  let fw = s.w, fh = s.w / a; if (fh > s.h) { fh = s.h; fw = s.h * a; }      // the frame fits inside the sensor
  return { v: 2 * Math.atan(fh / 2 / f) / D2R, h: 2 * Math.atan(fw / 2 / f) / D2R, fw, fh, a };
}
/* ---------- lights and cameras as meshes ---------- */
function lightRig(it) {
  const g = new THREE.Group(), L = LIGHTS[it.type] || LIGHTS.softbox, col = kelvin(it.k || 5600), pct = (it.power ?? 70) / 100, y = it.y ?? 2;
  const stand = mat(METAL, 0.5, 0.6);
  g.add(cyl(0.015, 0.015, y, stand, 0, y / 2, 0, 8));
  for (let i = 0; i < 3; i++) { const l = box(0.02, 0.02, 0.5, stand, Math.sin(i * 2.09) * 0.2, 0.08, Math.cos(i * 2.09) * 0.2, 0); l.rotation.y = i * 2.09; l.rotation.x = 0.3; g.add(l); }
  const head = new THREE.Group(); head.position.y = y; head.rotation.x = -(it.tilt ?? -20) * D2R; g.add(head);
  let light;
  if (it.type === 'practical') {
    light = new THREE.PointLight(col, L.cd * pct, 0, 2); light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.002;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.28, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#F3E6CF', emissive: col, emissiveIntensity: 0.6 + pct * 1.5, side: THREE.DoubleSide, roughness: 0.9 }));
    head.rotation.x = 0; head.add(shade); head.add(light);
  } else {
    light = new THREE.SpotLight(col, L.cd * pct, 0, L.angle * D2R / 2, L.pen, 2);
    light.castShadow = it.shadows !== false; light.shadow.mapSize.set(1024, 1024); light.shadow.bias = -0.0008; light.shadow.radius = 4;
    const tgt = new THREE.Object3D(); tgt.position.set(0, 0, 3); head.add(tgt); light.target = tgt; head.add(light);
    const face = it.type === 'panel' ? [0.6, 0.32] : it.type === 'fresnel' ? [0.22, 0.22] : [0.62, 0.62];
    const body = box(face[0] + 0.04, face[1] + 0.04, it.type === 'softbox' ? 0.38 : 0.12, mat('#111214', 0.6), 0, 0, -0.06, 0.01); body.castShadow = false; head.add(body);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(...face), new THREE.MeshStandardMaterial({ color: '#fff', emissive: col, emissiveIntensity: 0.4 + pct * 2.4 })); front.position.z = it.type === 'softbox' ? 0.135 : 0.065; head.add(front);
  }
  g.userData.light = light;
  return g;
}
function cameraRig(it, i) {
  const g = new THREE.Group(), y = it.y ?? 1.5, col = CAMCOL[i % CAMCOL.length], dark = mat('#17181A', 0.5, 0.3);
  const head = new THREE.Group(); head.position.y = y; head.rotation.x = -(it.tilt ?? 0) * D2R; g.add(head); const legs = new THREE.Group(); g.add(legs);
  const body = box(0.13, 0.08, 0.1, dark, 0, 0, -0.03, 0.012); head.add(body);
  const lens = cyl(0.03, 0.035, 0.06 + (it.lens || 35) / 1400, dark, 0, 0, 0.05, 20); lens.rotation.x = Math.PI / 2; head.add(lens);
  const tag = box(0.13, 0.012, 0.1, mat(col, 0.5), 0, 0.046, -0.03, 0); head.add(tag);
  const tri = mat('#222', 0.6, 0.3); legs.add(cyl(0.012, 0.012, y - 0.05, tri, 0, (y - 0.05) / 2, 0, 8));
  for (let k = 0; k < 3; k++) { const l = cyl(0.01, 0.01, y * 0.9, tri, Math.sin(k * 2.09) * y * 0.14, y * 0.43, Math.cos(k * 2.09) * y * 0.14, 6); l.rotation.z = Math.sin(k * 2.09) * 0.3; l.rotation.x = -Math.cos(k * 2.09) * 0.3; legs.add(l); }
  // the field of view, drawn 3 m out (editor views only)
  const f = fov(it), L = 3, hx = Math.tan(f.h / 2 * D2R) * L, hy = Math.tan(f.v / 2 * D2R) * L;
  const pts = [[0, 0, 0], [-hx, -hy, L], [0, 0, 0], [hx, -hy, L], [0, 0, 0], [hx, hy, L], [0, 0, 0], [-hx, hy, L], [-hx, -hy, L], [hx, -hy, L], [hx, -hy, L], [hx, hy, L], [hx, hy, L], [-hx, hy, L], [-hx, hy, L], [-hx, -hy, L]].flat();
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.7, depthTest: true })); lines.layers.set(1); head.add(lines);
  const lab = labelSprite(it.label || 'Camera', col); lab.position.y = y + 0.32; g.add(lab);
  Object.assign(g.userData, { head, legs, lab, y, color: col });
  return g;
}

/* ---------- the builder ---------- */
const UNDO = '<svg class="i" viewBox="0 0 24 24"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
let B = null;                                           // the open builder (one at a time)
const setById = id => (sh().sets || []).find(x => x.id === id);

/* a set that was never opened starts as an empty room */
function firstBuild(set) { if (set.build) return false; set.build = DEFAULT_BUILD(); delete set.demo; save(); return true; }
export function open(setId, opts = {}) {
  close();
  const set = setById(setId); if (!set) { toast('That set is gone'); return; }
  let fresh = false;
  if (firstBuild(set)) fresh = true;
  const viewer = !!opts.view, phone = !!opts.phone;
  if (opts.shot && !opts.cam) {                       // the on-set view opens on the camera this shot uses, if the set has one
    const s = shot(opts.shot), want = s ? (s.cams || []).map(e => e.cam) : [], cs = set.build.items.filter(x => x.kind === 'cam');
    opts.cam = (cs.find(c => want.includes(c.cam)) || cs[0])?.id;
  }
  const el = document.createElement('div'); el.className = 'bld' + (viewer ? ' viewer' : '') + (phone ? ' phone' : ''); el.tabIndex = -1;
  el.innerHTML = `
    <div class="bbar">
      <button class="bbtn ghost" data-b="close" title="Back (Esc)">${ic('back', 'i')}${viewer ? 'Back' : 'Done'}</button>
      <div class="btitle"><span class="bk">3D set</span><b>${esc(set.name)}</b></div>
      <div class="bviews" role="tablist"></div>
      <div class="bright">${viewer ? '' : `<span class="bsaved" aria-live="polite"></span>`}<span class="bphone" aria-live="polite" hidden></span>${viewer ? '' : `<button class="bbtn ghost" data-act="fs" title="${fsLabel()} (Shift + ~)" aria-label="${fsLabel()}">${ic(fsIcon(), 'i')}</button><button class="bbtn ghost" data-b="undo" title="Undo (Ctrl or Cmd + Z)" aria-label="Undo" disabled>${UNDO}</button><button class="bbtn ghost redo" data-b="redo" title="Redo (Shift + Ctrl or Cmd + Z)" aria-label="Redo" disabled>${UNDO}</button><button class="bbtn" data-b="timeline" aria-pressed="false">${ic('clap', 'i')}Timeline</button><button class="bbtn" data-scenecam="${set.id}" title="Use a phone as this set’s camera">${ic('cam', 'i')}Phone camera</button>`}<button class="bbtn" data-b="shotframe" hidden>${ic('img', 'i')}Save frame to shot</button></div>
    </div>
    <div class="bbody">
      ${viewer ? '' : `<div class="brail" aria-label="Add to the set"></div>`}
      <div class="bstage"><div class="bcanvas"></div><div class="bframe" hidden><div class="bthirds"></div><div class="binfo"></div></div><div class="bhint"></div></div>
      ${viewer ? '' : `<div class="binsp" aria-label="Settings"></div>`}
    </div>
    <div class="btl" aria-label="Timeline" hidden></div>`;
  document.body.append(el);
  B = { set, setId, el, viewer, phone, t: 0, playing: false, live: null, sel: null, view: opts.cam ? 'cam:' + opts.cam : 'orbit', objs: new Map(), dirty: fresh, need: true, ref: set.build };
  B.tl = timeline(host, $('.btl', el)); setupScene(); buildAll(); B.tlOpen = !phone && moving(); showTimeline(); drawRail(); drawViews(); drawInsp(); setView(B.view, true);
  startHistory(); if (!phone) { B.unwatch = watchPhone(followPhone, all => { const here = all.filter(r => r.set === B?.setId); return here.find(r => r.on && r.cam === B.follow?.cam) || here.find(r => r.on) || here[0]; }); readyClaude(); }
  el.addEventListener('keydown', onKey); el.focus();
  loop();
}
export function close() {
  if (!B) return;
  const b = B; B = null;
  cancelAnimationFrame(b.raf); b.ro?.disconnect(); b.unwatch?.(); b.onClose?.();
  if (b.dirty && !b.viewer) {                          // the set card shows a fresh picture of the set
    try { b.set.cover = { img: snapshot(b, 640, 360) }; } catch {}
    save();
  }
  free(b.scene); freeShared(); freeSky(); b.skyEnv?.dispose(); b.roomEnv.dispose(); b.pm.dispose(); b.bokeh.dispose(); b.composer.dispose(); b.ctl.dispose(); b.pctl.dispose(); b.renderer.dispose(); b.renderer.forceContextLoss(); b.el.remove();
  if (route() === 'sets') render();
}
const cur = () => { const s = setById(B.setId); if (s && s.build && s.build !== B.ref) { B.set = s; B.ref = s.build; elsewhere(); } return B.set.build; };
/* another device changed the set: draw all of it again, but not the panel someone is working in (that waits until they leave it) */
function elsewhere() {
  startHistory(); if (B.sel && !selItem()) B.sel = null; buildAll(); if (B.railOut !== isOut(B.ref.room)) drawRail(); drawViews();
  if (B.view.startsWith('cam:') && !camItem()) setView('orbit'); else fit(); showTimeline(); panel();
}
function panel() { const a = document.activeElement; if (a && $('.binsp', B.el)?.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) B.late = true; else { B.late = false; drawInsp(); } }
document.addEventListener('focusout', () => { if (B?.late) setTimeout(() => { if (B?.late) panel(); }, 400); });
function touched() { B.dirty = B.dirtyNow = true; B.need = true; clearTimeout(B.saveT); B.saveT = setTimeout(() => { save(); keepStep(); if (B) B.dirtyNow = false; const s = $('.bsaved', B?.el); if (s) { s.textContent = 'Saved'; clearTimeout(B.svT); B.svT = setTimeout(() => { if (B) s.textContent = ''; }, 1200); } }, 350); }

/* undo and redo: the whole set after each finished change. A change from another device starts the list again, so undo never takes back someone else's work. */
const stateNow = () => JSON.stringify({ b: B.set.build, m: movesOf() });
function startHistory() { if (B.phone || B.viewer) return; B.hist = [stateNow()]; B.at = 0; B.seen = new Set(movesOf().map(m => m.id)); B.dropped = new Set(); histButtons(); }
/* a move a phone recorded or replaced meanwhile goes into every step, so undo never takes it away or brings the old one back */
function phoneMoves() {
  const now = movesOf(), ids = new Set(now.map(m => m.id)), add = now.filter(m => !B.seen.has(m.id)), gone = new Set(JSON.parse(B.hist[B.at]).m.filter(m => !ids.has(m.id) && !B.dropped.has(m.id)).map(m => m.id));
  for (const m of now) B.seen.add(m.id); if (!add.length && !gone.size) return;
  B.hist = B.hist.map(s => { const o = JSON.parse(s); o.m = [...o.m.filter(m => !gone.has(m.id)), ...add].sort((a, b) => a.t - b.t); return JSON.stringify(o); });
}
function keepStep() { if (!B?.hist) return; phoneMoves(); B.dropped.clear(); const s = stateNow(); if (s === B.hist[B.at]) return; B.hist.splice(B.at + 1); B.hist.push(s); if (B.hist.length > 100) B.hist.shift(); B.at = B.hist.length - 1; histButtons(); }
function histButtons() { for (const [k, on] of [['undo', B.at > 0], ['redo', B.at < B.hist.length - 1]]) { const b = $(`[data-b="${k}"]`, B.el); if (b) b.disabled = !on; } }
function goStep(n) {
  if (!B.hist || B.drag || B.live) return; clearTimeout(B.saveT); keepStep(); B.dirtyNow = false; const s = B.hist[B.at + n]; if (!s) return; B.at += n; if (B.playing) pause();
  const { b, m } = JSON.parse(s), all = allMoves(); dropMoves(movesOf()); all.push(...m); B.dropped.clear(); B.set.build = B.ref = b; B.sig = movesOf().map(m => m.id + m.t).join();
  if (B.sel && !b.items.some(i => i.id === B.sel)) B.sel = null; B.t = Math.min(B.t, lengthOf()); B.dirty = true;
  buildAll(); drawRail(); setView(B.view); drawViews(); showTimeline(); drawInsp(); histButtons(); save();
}

function setupScene() {
  const stage = $('.bcanvas', B.el);
  const r = B.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(devicePixelRatio, B.phone ? 1.5 : 2)); r.shadowMap.enabled = true; r.shadowMap.autoUpdate = !B.phone; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.85;
  stage.append(r.domElement);
  const sc = B.scene = new THREE.Scene(); sc.background = new THREE.Color('#121214');
  B.pm = new THREE.PMREMGenerator(r); B.roomEnv = B.pm.fromScene(new RoomEnvironment(r), 0.04); sc.environment = B.roomEnv.texture;
  sc.add(B.hemi = new THREE.HemisphereLight('#dfe8f2', '#3a3027', 0.12));
  sc.fog = new THREE.Fog('#000', 1e5, 2e5); B.fog = sc.fog;
  B.world = new THREE.Group(); sc.add(B.world);
  onModel(id => { if (!B) return; for (const it of B.set.build.items) if (it.lib === id) rebuildItem(it); panel(); frame(); });
  B.orbit = new THREE.PerspectiveCamera(38, 1, 0.05, 400); B.orbit.layers.enable(1);
  B.plan = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100); B.plan.layers.enable(1);
  B.shotCam = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 400);              // what a set camera sees: layer 0 only
  B.ctl = new OrbitControls(B.orbit, r.domElement); B.ctl.enableDamping = true; B.ctl.maxPolarAngle = 88 * D2R; B.ctl.minDistance = 1.2; B.ctl.maxDistance = 70;
  B.ctl.addEventListener('change', () => { B.need = true; });
  B.pctl = new OrbitControls(B.plan, r.domElement); B.pctl.enableRotate = false; B.pctl.screenSpacePanning = true; B.pctl.addEventListener('change', () => { B.need = true; }); B.pctl.enabled = false;
  B.composer = new EffectComposer(r); B.rp = new RenderPass(sc, B.shotCam); B.composer.addPass(B.rp);
  B.bokeh = new BokehPass(sc, B.shotCam, { focus: 3, aperture: 0.002, maxblur: 0.012 }); B.composer.addPass(B.bokeh); B.composer.addPass(new OutputPass());
  B.grid = new THREE.GridHelper(40, 80, '#5a5650', '#34322e'); B.grid.layers.set(1); B.grid.position.y = 0.003; B.grid.material.transparent = true; B.grid.material.opacity = 0.5; sc.add(B.grid);
  B.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 48), new THREE.MeshBasicMaterial({ color: '#EE6A35', transparent: true, opacity: 0.95, depthTest: false })); B.ring.rotation.x = -Math.PI / 2; B.ring.layers.set(1); B.ring.renderOrder = 9; B.ring.visible = false; sc.add(B.ring);
  B.ro = new ResizeObserver(() => { fit(); }); B.ro.observe($('.bstage', B.el));
  const cv = r.domElement; cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('wheel', onWheel, { passive: false });
}

/* outdoors: a wide ground, the sky, and the sun or moon */
function shadowLight(color, strength, from, to, half) {
  const l = new THREE.DirectionalLight(color, strength); l.position.copy(from); l.target.position.copy(to); l.castShadow = true; { const m = half > 7 && !B.phone ? 4096 : 2048; l.shadow.mapSize.set(m, m); }
  Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 0.5, far: 90 }); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.radius = 3; return l;
}
function buildOutdoors(R) {
  const g = new THREE.Group(), T = timeOf(R), A = area(R), k = (R.cloud ?? 20) / 100, az = R.sunAz ?? 40; g.name = 'room'; B.walls = []; B.ceil = null;
  const t = skyTexture(T, az, R.cloud ?? 20); g.add(B.dome = skyDome(t));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), floorMaterial(FLOORS[R.ground]?.out || R.ground === 'concrete' ? R.ground : 'paving', R.groundColor, 260, 260));
  ground.material.envMapIntensity = 0.12; ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  const half = Math.max(A.w, A.d) / 2 + 4, dir = sunDir(az, T.elev), sun = shadowLight(T.color || kelvin(T.k), T.sun * (1 - k * 0.8), dir.multiplyScalar(40), new THREE.Vector3(), half); sun.shadow.radius = 2 + k * 8; g.add(sun, sun.target);
  B.hemi.color.set(T.sky); B.hemi.groundColor.set(T.dark ? '#20222A' : '#8C8272'); B.hemi.intensity = T.amb * (1 + k * 0.45);
  B.fog.color.set(t.userData.hor); Object.assign(B.fog, { near: 35, far: 125 });
  const key = 'out' + T.name + az + (R.cloud ?? 20); if (B.envKey !== key) { B.skyEnv?.dispose(); B.skyEnv = B.pm.fromEquirectangular(t); B.envKey = key; } B.scene.environment = B.skyEnv.texture;
  return g;
}
/* the room: floor, four walls (the ones facing the viewer fade in the editor views), a ceiling that only a set camera sees, a window with daylight */
function buildRoom() {
  const R = cur().room; if (isOut(R)) return buildOutdoors(R);
  const g = new THREE.Group(), T = timeOf(R); g.name = 'room'; B.dome = null;
  Object.assign(B.fog, { near: 1e5, far: 2e5 }); B.hemi.color.set(T.dark ? T.sky : '#dfe8f2'); B.hemi.groundColor.set('#3a3027'); B.hemi.intensity = 0.3 * T.inAmb;
  if (T.dark) { const key = 'in' + T.name; if (B.envKey !== key) { B.skyEnv?.dispose(); B.skyEnv = B.pm.fromEquirectangular(skyTexture(T, 40, 30)); B.envKey = key; } B.scene.environment = B.skyEnv.texture; } else B.scene.environment = B.roomEnv.texture;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.w, R.d), floorMaterial(R.floor, R.floorColor, R.w, R.d));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.pick = 'room'; g.add(floor);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 1 })); out.rotation.x = -Math.PI / 2; out.position.y = -0.01; g.add(out);
  // without a ceiling the sun came in over the walls and lit the floor where no window is; it blocks light always, and shows only to a set camera
  B.ceil = new THREE.Mesh(new THREE.BoxGeometry(R.w + 0.4, 0.1, R.d + 0.4), new THREE.MeshStandardMaterial({ color: '#F1EFEA', roughness: 0.95, envMapIntensity: 0.18 })); B.ceil.position.y = R.h + 0.05; B.ceil.castShadow = true; g.add(B.ceil);
  const wm = new THREE.MeshStandardMaterial({ color: R.wall, roughness: 0.92, envMapIntensity: 0.18, transparent: true, side: THREE.FrontSide });
  const TH = 0.12, H = R.h, walls = [
    { k: 'back', w: R.w, pos: [0, H / 2, -R.d / 2 - TH / 2], rot: 0, n: [0, 0, 1] },
    { k: 'front', w: R.w, pos: [0, H / 2, R.d / 2 + TH / 2], rot: Math.PI, n: [0, 0, -1] },
    { k: 'left', w: R.d, pos: [-R.w / 2 - TH / 2, H / 2, 0], rot: Math.PI / 2, n: [1, 0, 0] },
    { k: 'right', w: R.d, pos: [R.w / 2 + TH / 2, H / 2, 0], rot: -Math.PI / 2, n: [-1, 0, 0] }];
  B.walls = [];
  for (const W of walls) {
    const wg = new THREE.Group(); wg.position.set(...W.pos); wg.rotation.y = W.rot;
    const m = wm.clone(); const piece = (w, h, x, y) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, TH), m); o.position.set(x, y, 0); o.castShadow = o.receiveShadow = true; o.userData.pick = 'room'; wg.add(o); };
    if (R.window === W.k) {
      const ww = Math.min(1.8, W.w - 0.6), wh = Math.min(1.5, H - 1.1), sill = 0.9, top = sill + wh;
      piece((W.w - ww) / 2 + TH, H, -(W.w + ww) / 4 - TH / 2, 0); piece((W.w - ww) / 2 + TH, H, (W.w + ww) / 4 + TH / 2, 0);
      piece(ww, sill, 0, -H / 2 + sill / 2); piece(ww, H - top, 0, H / 2 - (H - top) / 2);
      const dl = R.daylight ?? 60, sky = new THREE.Mesh(new THREE.PlaneGeometry(ww + 1, wh + 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.dark ? T.sky : T.hor).lerp(new THREE.Color('#d6e6f7'), T.dark || T === TIMES.golden ? 0 : 0.6).multiplyScalar(T.moon ? 0.12 : T.dark ? 0.35 : 0.6 + dl / 60) })); sky.position.set(0, -H / 2 + sill + wh / 2, -TH / 2 - 0.4); wg.add(sky);
      const fr = mat('#F4F2EE', 0.6); for (const x of [-ww / 2, 0, ww / 2]) wg.add(box(0.04, wh, 0.06, fr, x, -H / 2 + sill + wh / 2, 0, 0)); for (const y of [sill, sill + wh / 2, top]) wg.add(box(ww, 0.04, 0.06, fr, 0, -H / 2 + y, 0, 0));
      if (dl > 0) {                                    // the sun or moon through the window, with real shadows
        const dir = new THREE.Vector3(...W.n), wc = new THREE.Vector3(...W.pos).setY(sill + wh / 2), e = T.inElev * D2R;
        const sun = shadowLight(T.color || kelvin(T === TIMES.midday ? 6200 : T.k), 3 * T.inside * dl / 60, wc.clone().addScaledVector(dir, -9 * Math.cos(e)).add(new THREE.Vector3(0, 9 * Math.sin(e), 0)), wc, Math.max(R.w, R.d, R.h)); g.add(sun, sun.target);
      }
    } else piece(W.w + 2 * TH, H, 0, 0);
    wg.add(box(W.w, 0.08, 0.015, mat('#F4F2EE', 0.5), 0, -H / 2 + 0.04, TH / 2 + 0.008, 0));   // skirting
    wg.userData.n = new THREE.Vector3(...W.n); wg.userData.c = new THREE.Vector3(...W.pos); wg.userData.m = m;
    g.add(wg); B.walls.push(wg);
  }
  return g;
}
function camIndex(id) { return cur().items.filter(x => x.kind === 'cam').findIndex(x => x.id === id); }
function camLabelOf(it) { const c = it.cam && cams(sh()).find(x => x.id === it.cam); return c ? camLabel(c) : (it.name || 'Camera'); }
function buildItem(it) {
  let o;
  const env = { dark: !!timeOf(cur().room).dark };
  if (it.kind === 'furn') o = furniture(it, env);
  else if (it.kind === 'prop') o = addedProp(it, env);
  else if (it.kind === 'person') o = person({ ...it, pose: poseNow(it) });
  else if (it.kind === 'light') o = lightRig(it);
  else o = cameraRig({ ...it, label: camLabelOf(it) + ' · ' + (it.lens || 35) + ' mm' }, Math.max(0, camIndex(it.id)));
  const stand = it.kind === 'furn' || it.kind === 'prop'; if (stand) o.scale.setScalar((it.s || 1) * (it.kind === 'prop' ? propColors(libById(it.lib), it).v.s || 1 : 1));
  o.position.set(it.x || 0, stand ? it.lift || 0 : 0, it.z || 0); o.rotation.y = (it.rot || 0) * D2R; o.userData.id = it.id;
  o.traverse(m => { m.userData.id = it.id; });
  place(it, o); return o;
}
function buildAll() {
  free(B.world); B.world.clear(); B.objs.clear();
  B.world.add(B.room = buildRoom());
  for (const it of cur().items) { const o = buildItem(it); B.objs.set(it.id, o); B.world.add(o); }
  B.renderer.toneMappingExposure = 0.85 * (cur().exposure ?? 1);
  placeRing(); drawPath(); redraw();
}
function redoRoom() { const old = B.room; B.world.add(B.room = buildRoom()); if (old) { B.world.remove(old); free(old); } redraw(); }
function rebuildItem(it) { const old = B.objs.get(it.id); if (old) { B.world.remove(old); free(old); } const o = buildItem(it); B.objs.set(it.id, o); B.world.add(o); placeRing(); redraw(); }
function placeRing() { const it = selItem(), o = it && B.objs.get(it.id); B.ring.visible = !!o && !B.view.startsWith('cam:'); if (o) B.ring.position.set(o.position.x, 0.01, o.position.z); }
const redraw = () => { B.need = true; if (B.phone) B.renderer.shadowMap.needsUpdate = true; };      // a phone redraws its shadows only when something moved

/* ---------- the set's time: people and props with keys, cameras with recorded moves ---------- */
const allMoves = () => sh().moves ||= [];
const movesOf = id => allMoves().filter(m => m.set === B.setId && (!id || m.cam === id)).sort((a, b) => a.t - b.t);
const addMoves = list => { const all = allMoves(); for (const m of list) if (!all.some(x => x.id === m.id)) all.push(m); };
const moving = () => cur().items.some(i => i.keys?.length) || movesOf().some(m => cur().items.some(i => i.id === m.cam));
const lengthOf = () => Math.max(cur().len || 10, Math.ceil(movesEnd(cur().items, movesOf())));
const poseNow = it => { const s = stateAt(it, B.t); return s.mix > 0.5 && s.to ? s.to : s.pose; };
const camPose = c => B.live && B.live.id === c.id ? B.live : camAt(c, movesOf(c.id), B.t);
function place(it, o = B.objs.get(it.id)) {              // put one thing where it is at this moment
  if (!o) return;
  if (it.kind === 'cam') {
    const s = camPose(it), a = anglesOf(s.q), u = o.userData; o.position.set(s.p.x, 0, s.p.z); o.rotation.y = a.rot * D2R; u.head.position.y = s.p.y; u.head.rotation.set(-a.tilt * D2R, 0, -a.roll * D2R, 'YXZ'); u.legs.scale.y = Math.max(0.05, s.p.y / u.y); u.lab.position.y = s.p.y + 0.32; return;
  }
  const s = stateAt(it, B.t), stand = it.kind === 'furn' || it.kind === 'prop'; o.position.set(s.x, stand || it.kind === 'person' ? s.lift : 0, s.z); o.rotation.y = s.rot * D2R;
  if (it.kind !== 'person') return;
  let p = mixPose(poseOf(s.pose), poseOf(s.to || s.pose), s.mix || 0); if (s.walk) p = mixPose(p, walkPose(s.walk.phase, s.walk.speed, p), s.walk.w); setPose(o, p);
}
function applyTime() {
  for (const it of cur().items) {
    if (it.kind === 'person' && it.keys?.length && holdOf(it, poseNow(it)) !== B.objs.get(it.id)?.userData.hold) { rebuildItem(it); continue; }     // it now holds something else
    if (it.keys?.length || it.kind === 'cam') { place(it); if (it.keys?.length) redraw(); }
  }
  placeRing(); B.need = true;
}
function setTime(t, quiet) { B.t = clamp(t, 0, B.rec ? 1e4 : lengthOf()); applyTime(); B.tl.tick(); if (!quiet && !B.playing) { syncInsp(); frame(); } }
function play() { if (B.t >= lengthOf() - 0.02) B.t = 0; B.playing = true; B.lastT = performance.now(); B.onPlay?.(true); B.tl.tick(); }
function pause() { B.playing = false; B.onPlay?.(false); B.tl.tick(); syncInsp(); }
function changed() { applyTime(); drawPath(); B.tl.draw(); touched(); frame(); }          // after keys, moves or the length changed
function edit(it, ch) { putKey(it, B.t, ch); if (it.keys?.length) { B.tl.draw(); drawPath(); } }
function addKeys(it) { putKey(it, B.t, {}, true); B.tlOpen = true; showTimeline(); drawInsp(); changed(); }
/* what a message's Undo does: change the set it was about, also when that set was closed, undone or changed elsewhere since */
function back(fn) { const id = B.setId; return () => { const b = setById(id)?.build; if (!b) return; fn(b); if (B?.setId !== id) return save(); buildAll(); drawViews(); drawInsp(); changed(); B.onMoves?.(); }; }
function dropMoves(list) { const all = allMoves(); for (const m of list) { B?.dropped?.add(m.id); const i = all.indexOf(m); if (i >= 0) all.splice(i, 1); } }
function showTimeline() { const el = $('.btl', B.el); el.hidden = B.phone || !(B.viewer ? moving() : B.tlOpen); $('[data-b="timeline"]', B.el)?.setAttribute('aria-pressed', String(!el.hidden)); B.tl.draw(); }
function drawPath() {                                   // the way the selected thing moves, drawn on the set (editor views only)
  if (B.path) { B.scene.remove(B.path); free(B.path); B.path = null; }
  const it = selItem(); if (!it || B.phone) return; const pts = [], put = (x, y, z) => pts.push(new THREE.Vector3(x, y, z));
  if (it.kind === 'cam') { for (const m of movesOf(it.id)) for (let t = 0; t <= m.d; t += 0.1) { const s = camAt(it, [m], m.t + t); put(s.p.x, s.p.y, s.p.z); } }
  else if (it.keys?.length > 1) for (let t = it.keys[0].t; t <= it.keys.at(-1).t + 0.01; t += 0.1) { const s = stateAt(it, t); put(s.x, 0.03 + s.lift, s.z); }
  if (pts.length < 2) return; B.path = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#EE6A35', depthTest: false, transparent: true })); B.path.layers.set(1); B.path.renderOrder = 8; B.scene.add(B.path);
}
/* what the timeline panel works with */
const host = {
  time: () => B.t, setTime: t => { if (B.playing) pause(); if (B.onScrub) B.onScrub(); setTime(t); }, playing: () => B.playing, toggle: () => B.playing ? pause() : play(), length: lengthOf, setLength: n => { cur().len = clamp(Math.round(n), 1, 600); changed(); },
  rows: () => { const s = selItem(); return cur().items.filter(i => i.keys?.length || (i.kind === 'cam' && movesOf(i.id).length) || i === s).map(i => ({ it: i, name: nameOf(i), cam: i.kind === 'cam', color: i.kind === 'cam' ? CAMCOL[camIndex(i.id) % CAMCOL.length] : '#D9B26F', moves: i.kind === 'cam' ? movesOf(i.id) : [], keys: i.keys || [] })); },
  sel: () => B.sel, select: id => select(id), changed: () => changed(), viewer: () => B.viewer, addKeys: id => addKeys(cur().items.find(i => i.id === id)),
  removeMove: m => { dropMoves([m]); changed(); toast('Camera move deleted', back(() => addMoves([m]))); },
  removeKey: (it, k) => { const was = JSON.parse(JSON.stringify(it.keys)); it.keys.splice(it.keys.indexOf(k), 1); if (!it.keys.length) { Object.assign(it, k); delete it.t; delete it.keys; rebuildItem(it); } drawInsp(); changed(); toast('Key deleted', back(b => { const x = b.items.find(x => x.id === it.id); if (x) x.keys = was; })); },
};
/* a phone is moving one of this set's cameras: show it here as it happens */
function followPhone(r) {
  if (!B) return; const tag = $('.bphone', B.el), c = r && r.set === B.setId && cur().items.find(x => x.id === r.cam); tag.hidden = !c;
  if (!c) { if (B.live) { B.live = null; applyTime(); } B.follow = null; return; }
  tag.innerHTML = `<i class="${r.rec ? 'rec' : ''}"></i>${r.rec ? 'Recording' : 'Phone on'} ${esc(camLabelOf(c))}`;
  if (r.on && B.follow?.cam !== c.id && !B.drag) setView('cam:' + c.id);                  // the first time it moves, look through it
  if (!r.on) { if (B.follow) { B.live = null; applyTime(); } B.follow = null; if (r.play) setTime(r.t, true); return; }
  B.follow = { cam: c.id, p: new THREE.Vector3(...r.p), q: new THREE.Quaternion(...r.q).normalize() };
  if (!B.live || B.live.id !== c.id) B.live = { id: c.id, p: B.follow.p.clone(), q: B.follow.q.clone() };
  if (Math.abs(r.t - B.t) > 0.01) { B.t = r.t; applyTime(); B.tl.tick(); }
}
const selItem = () => B.sel && cur().items.find(x => x.id === B.sel);

/* ---------- views ---------- */
function fit() {
  if (!B) return;
  const st = $('.bstage', B.el), W = st.clientWidth, H = st.clientHeight, cv = B.renderer.domElement, fr = $('.bframe', B.el);
  const c = camItem();
  if (c) {                                             // letterbox to the camera's aspect
    const a = ASPECTS[c.aspect] || 16 / 9; const pad = B.phone ? 0 : 32; let w = W - pad, h = w / a; if (h > H - pad) { h = H - pad; w = h * a; }
    w = Math.floor(w); h = Math.floor(h);
    B.renderer.setSize(w, h); B.composer.setSize(w, h); B.bokeh.uniforms.aspect.value = w / h;
    Object.assign(cv.style, { position: 'absolute', left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px' });
    Object.assign(fr.style, { left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px', width: w + 'px', height: h + 'px' }); fr.hidden = false;
    B.shotCam.aspect = w / h; B.shotCam.updateProjectionMatrix();
  } else {
    B.renderer.setSize(W, H); Object.assign(cv.style, { position: 'absolute', left: 0, top: 0 }); fr.hidden = true;
    B.orbit.aspect = W / H; B.orbit.updateProjectionMatrix();
    const R = area(cur().room), s = Math.max(R.w, R.d * W / H) * 0.62; Object.assign(B.plan, { left: -s, right: s, top: s * H / W, bottom: -s * H / W }); B.plan.updateProjectionMatrix();
  }
  B.need = true;
}
const camItem = () => B.view.startsWith('cam:') ? cur().items.find(x => x.id === B.view.slice(4)) : null;
function setView(v, first) {
  const R = area(cur().room);
  if (v.startsWith('cam:') && !cur().items.some(x => x.id === v.slice(4))) v = 'orbit';
  B.view = v; B.ctl.enabled = v === 'orbit'; B.pctl.enabled = v === 'plan';
  if (v === 'orbit' && (first || !B.orbitSet)) { B.orbit.position.set(R.w * 0.55, Math.max(R.w, R.d) * 0.75, R.d * 1.05); B.ctl.target.set(0, 0.8, 0); B.ctl.update(); B.orbitSet = true; }
  if (v === 'plan') { B.plan.position.set(0, 30, 0); B.plan.up.set(0, 0, -1); B.plan.lookAt(0, 0, 0); B.pctl.target.set(0, 0, 0); B.pctl.update(); }
  $$('.bviews [data-bview]', B.el).forEach(b => b.classList.toggle('on', b.dataset.bview === v));
  $('[data-b="shotframe"]', B.el).hidden = !v.startsWith('cam:') || B.viewer;
  B.el.classList.toggle('camview', v.startsWith('cam:'));
  hint(); placeRing(); fit(); frame(); if (!first && B.sel) drawInsp();
}
function hint() {
  const h = $('.bhint', B.el);
  const c = camItem(), say = c ? (B.viewer ? '' : movesOf(c.id).length ? 'Recorded move: press play' : 'Drag to aim · scroll to move')
    : B.view === 'plan' ? (B.viewer ? '' : 'Drag to move · Q / E turn')
    : (B.viewer ? '' : 'Drag to move · Q / E turn');
  h.textContent = say; h.hidden = !say;
}
function drawViews() {
  const camsIn = cur().items.filter(x => x.kind === 'cam');
  $('.bviews', B.el).innerHTML = `<button data-bview="orbit">${ic('cube', 'i s')}3D</button>${B.viewer ? '' : `<button data-bview="plan">${ic('grid', 'i s')}Plan</button>`}` +
    camsIn.map((c, i) => `<button data-bview="cam:${c.id}" title="Look through ${esc(camLabelOf(c))}"><span class="cdot" style="background:${CAMCOL[i % CAMCOL.length]}"></span>${esc(camLabelOf(c))} · ${c.lens || 35}</button>`).join('');
  $$('.bviews [data-bview]', B.el).forEach(b => b.classList.toggle('on', b.dataset.bview === B.view));
}

/* each frame: fade the walls between the viewer and the room; render only when something changed */
function loop() {
  if (!B) return;
  B.raf = requestAnimationFrame(loop);
  if (B.view === 'orbit') B.ctl.update();
  const now = performance.now();
  if (B.playing) { const t = B.t + (now - B.lastT) / 1000; B.lastT = now; if (t >= lengthOf() && !B.rec) { B.t = lengthOf(); applyTime(); pause(); } else { B.t = t; applyTime(); B.tl.tick(); } }
  if (B.follow && B.live) { B.live.p.lerp(B.follow.p, 0.45); B.live.q.slerp(B.follow.q, 0.45); const c = cur().items.find(x => x.id === B.live.id); if (c) place(c); B.need = true; }
  if (now - (B.sigAt || 0) > 500 && !B.tl.dragging()) { B.sigAt = now; const s = movesOf().map(m => m.id + m.t).join(); if (B.sig !== undefined && s !== B.sig) { if (B.hist && !B.dirtyNow) { phoneMoves(); if (stateNow() !== B.hist[B.at]) startHistory(); } applyTime(); drawPath(); showTimeline(); hint(); B.onMoves?.(); } B.sig = s; }     // a move recorded on another device arrived
  if (B.need) frame();
}
function frame() {                                     // draw now (also called straight after a change, so a paused tab still updates)
  if (!B) return;
  cur(); B.need = false;
  const c = camItem();
  for (const w of B.walls || []) {
    let op = 1;
    if (!c) { const eye = (B.view === 'plan' ? null : B.orbit.position); if (eye) { const to = eye.clone().sub(w.userData.c); op = to.dot(w.userData.n) < 0 ? 0.08 : 1; } }
    w.userData.m.opacity = op; w.userData.m.depthWrite = op > 0.5; w.children.forEach(m => { if (m.material !== w.userData.m) m.visible = op === 1; });
  }
  B.grid.visible = B.view === 'plan'; if (B.ceil) { B.ceil.material.colorWrite = B.ceil.material.depthWrite = !!c; }
  const outV = isOut(cur().room) && B.view !== 'plan'; if (B.dome) B.dome.visible = outV; if (isOut(cur().room)) Object.assign(B.fog, outV ? { near: 35, far: 125 } : { near: 1e5, far: 2e5 });
  if (c) {
    if (!B.objs.get(c.id)) return; camsHidden(B, true);     // a camera sees neither itself nor the others
    const at = camPose(c); B.shotCam.position.copy(at.p); B.shotCam.quaternion.copy(at.q);
    const f = fov(c); B.shotCam.fov = f.v; B.shotCam.updateProjectionMatrix();
    const dof = c.dof !== false && !B.lowPower, focus = focusDist(c);
    B.bokeh.enabled = dof; B.bokeh.uniforms.focus.value = focus;
    const s = SENSORS[c.sensor] || SENSORS.ff, fm = (c.lens || 35) / 1000;
    B.bokeh.uniforms.aperture.value = 2.6 * fm * fm / ((c.fstop || 2.8) * Math.max(0.3, focus)) * (36 / s.w) * 10;
    B.bokeh.uniforms.maxblur.value = 0.014;
    if (dof) B.composer.render(); else B.renderer.render(B.scene, B.shotCam);
    camsHidden(B, false);
    info(c, f, focus, at.p.y);
  } else B.renderer.render(B.scene, B.view === 'plan' ? B.plan : B.orbit);
}
const camsHidden = (b, on) => { for (const it of b.set.build.items) if (it.kind === 'cam') { const o = b.objs.get(it.id); if (o) o.visible = !on; } };
function focusDist(c) {
  if (c.focusOn) { const o = B.objs.get(c.focusOn), at = camPose(c).p; if (o) return Math.max(0.3, Math.hypot(o.position.x - at.x, 1.55 - at.y, o.position.z - at.z)); }
  return c.focus || 3;
}
function info(c, f, focus, high) {
  const s = SENSORS[c.sensor] || SENSORS.ff, p = c.focusOn && cur().items.find(x => x.id === c.focusOn);
  $('.binfo', B.el).innerHTML = `<span><b>${esc(camLabelOf(c))}</b></span><span>${c.lens || 35} mm</span><span>f/${c.fstop || 2.8}</span><span>${esc(s.name)}</span><span>${esc(c.aspect || '16:9')}</span><span>${Math.round(f.h)}° wide</span><span>${r2(high)} m high</span><span>focus ${p ? esc(p.name || 'actor') + ' · ' : ''}${r2(focus)} m</span>`;
}

/* ---------- picking, dragging ---------- */
const ray = new THREE.Raycaster(); ray.layers.enable(1);
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function ndc(e) { const r = B.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
function viewCam() { return camItem() ? B.shotCam : B.view === 'plan' ? B.plan : B.orbit; }
function pick(e) {
  ray.setFromCamera(ndc(e), viewCam());
  const hits = ray.intersectObjects(B.world.children, true).filter(h => h.object.visible && h.object.type !== 'LineSegments' && h.object.type !== 'Sprite' && h.object !== B.ceil && !h.object.userData.sky && (h.object.userData.id ? true : (h.object.material?.opacity ?? 1) > 0.5));
  const h = hits.find(h => h.object.userData.id) || hits[0];
  return h ? (h.object.userData.id || 'room') : null;
}
function floorAt(e) { ray.setFromCamera(ndc(e), viewCam()); const p = new THREE.Vector3(); return ray.ray.intersectPlane(floorPlane, p) ? p : null; }
function onDown(e) {
  B.el.focus();
  const c = camItem();
  if (c) { if (B.viewer || B.live || movesOf(c.id).length) return; B.drag = { look: true, x: e.clientX, y: e.clientY, rot: c.rot || 0, tilt: c.tilt || 0 }; e.target.setPointerCapture(e.pointerId); return; }
  if (B.viewer) return;
  const id = pick(e);
  if (id && id !== 'room') {
    select(id); if (B.playing) pause(); const it = selItem(), p = floorAt(e), s = it && stateAt(it, B.t);
    if (it && p) { B.drag = { id, dx: s.x - p.x, dz: s.z - p.z, moved: false }; B.ctl.enabled = B.pctl.enabled = false; e.target.setPointerCapture(e.pointerId); }
  } else if (e.button === 0) { B.downAt = [e.clientX, e.clientY]; }
}
function onMove(e) {
  const d = B?.drag; if (!d) return;
  if (d.look) {                                        // in a camera view, dragging pans and tilts that camera
    const c = camItem(); if (!c) return;
    const k = fov(c).v / B.renderer.domElement.clientHeight;
    const nr = d.rot - (e.clientX - d.x) * k, nt = clamp(d.tilt - (e.clientY - d.y) * k, -80, 80);
    c.rot = r2(((nr + 540) % 360) - 180); c.tilt = r2(nt);
    const o = B.objs.get(c.id); o.rotation.y = c.rot * D2R; o.userData.head.rotation.x = -c.tilt * D2R; B.need = true;
    d.moved = true; syncInsp();
    return;
  }
  const it = cur().items.find(x => x.id === d.id), p = floorAt(e); if (!it || !p) return;
  const R = area(cur().room), snap = v => Math.round(v * 20) / 20;
  edit(it, { x: clamp(snap(p.x + d.dx), -R.w / 2 + 0.1, R.w / 2 - 0.1), z: clamp(snap(p.z + d.dz), -R.d / 2 + 0.1, R.d / 2 - 0.1) });
  place(it); d.moved = true; placeRing(); redraw(); syncInsp();
}
function onUp(e) {
  const d = B?.drag; B.drag = null;
  if (d) { B.ctl.enabled = B.view === 'orbit'; B.pctl.enabled = B.view === 'plan'; if (d.moved && !B.viewer) touched(); return; }
  if (B.downAt && Math.hypot(e.clientX - B.downAt[0], e.clientY - B.downAt[1]) < 4 && !B.viewer) select(null);
  B.downAt = null;
}
function onWheel(e) {
  const c = camItem(); if (!c) return;
  e.preventDefault(); if (B.viewer || B.live || movesOf(c.id).length) return;
  const step = -Math.sign(e.deltaY) * 0.1, a = (c.rot || 0) * D2R, R = area(cur().room);
  c.x = clamp(r2((c.x || 0) + Math.sin(a) * step), -R.w / 2 + 0.1, R.w / 2 - 0.1); c.z = clamp(r2((c.z || 0) + Math.cos(a) * step), -R.d / 2 + 0.1, R.d / 2 - 0.1);
  place(c); B.need = true; syncInsp(); touched();
}
function select(id) { B.sel = id; placeRing(); drawPath(); drawInsp(); B.tl.draw(); B.need = true; }
function onKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { B.el.focus(); return; } if (document.querySelector('.modal')) { document.querySelectorAll('.scrim,.modal').forEach(x => x.remove()); return; } if ($('.bpop', B.el)) $('.bpop', B.el).remove(); else close(); return; }
  if (e.key === 'Enter' && !e.shiftKey && e.target.dataset.ask !== undefined) { e.preventDefault(); askFor(e.target); return; }
  if (e.key === 'Enter' && e.target.dataset.varname !== undefined) { e.preventDefault(); saveVariant(); return; }
  const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/^(range|color|checkbox)$/.test(e.target.type), z = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase();
  if (!typing && (z === 'z' || z === 'y')) { e.preventDefault(); e.stopPropagation(); goStep(z === 'y' || e.shiftKey ? 1 : -1); return; }
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.key === ' ' && !B.phone && moving()) { e.preventDefault(); e.stopPropagation(); host.toggle(); return; }
  if (B.viewer) return; if (B.tl.key(e)) { e.preventDefault(); e.stopPropagation(); return; }
  const it = selItem();
  if (it && (e.key === 'q' || e.key === 'e' || e.key === 'Q' || e.key === 'E')) { edit(it, { rot: ((stateAt(it, B.t).rot + (e.key.toLowerCase() === 'q' ? 15 : -15)) + 540) % 360 - 180 }); rebuildItem(it); drawInsp(); touched(); }
  if (it && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removeItem(it); }
  if (it && (e.key === 'd' || e.key === 'D') && !e.metaKey && !e.ctrlKey) dup(it);
  stopShortcut(e);
}
function stopShortcut(e) { if (['q', 'e', 'd', 'Q', 'E', 'D', 'Delete', 'Backspace'].includes(e.key)) e.stopPropagation(); }

/* ---------- adding, removing ---------- */
function add(kind, type) {
  const b = cur(), it = { id: uid(), kind, x: 0, z: 0, rot: 0 };
  if (kind === 'furn') Object.assign(it, { type, color: FURN[type].color, v: variantKey({ type }) });
  if (kind === 'prop') Object.assign(it, { lib: type, v: '' });
  if (kind === 'person') { const a = sh().actors.find(a => !b.items.some(x => x.actor === a.id)); if (type && GROUPS[type]) return addGroup(type); const D = BODIES[type || 'man']; Object.assign(it, { name: type ? D.name : a?.name || 'Actor', actor: type ? null : a?.id || null, body: type || 'man', height: D.h, pose: 'stand', color: COATS[b.items.filter(x => x.kind === 'person').length % COATS.length] }); }
  if (kind === 'light') Object.assign(it, { type, power: 70, k: type === 'practical' ? 2900 : 5600, y: type === 'practical' ? 1.4 : 2.1, tilt: -25, x: -1.2, z: 1.2, rot: 140 });
  if (kind === 'cam') { const used = new Set(b.items.filter(x => x.kind === 'cam').map(x => x.cam)); const free = cams(sh()).find(c => !used.has(c.id));
    Object.assign(it, { cam: free?.id || null, name: free ? '' : 'Camera ' + (b.items.filter(x => x.kind === 'cam').length + 1), lens: mm(sh().lenses?.[1] || 35), sensor: 'ff', aspect: '16:9', y: 1.5, tilt: -4, fstop: 2.8, focus: 3, dof: true, x: 0, z: area(b.room).d / 2 - 0.6, rot: 180 }); }
  b.items.push(it); rebuildItem(it); select(it.id); drawViews(); touched();
}
function addGroup(type) {
  const b = cur(), n = b.items.filter(x => x.kind === 'person').length;
  const made = GROUPS[type].of.map(([body, pose, x, z, rot, more], i) => ({ id: uid(), kind: 'person', name: BODIES[body].name, actor: null, body, height: BODIES[body].h, pose, x, z, rot, color: COATS[(n + i * 3) % COATS.length], skin: SKIN[(n + i * 2) % 5], haircol: HAIRCOL[(n + i) % 4], ...more }));
  b.items.push(...made); made.forEach(rebuildItem); select(made[0].id); touched();
}
function removeItem(it) {
  const b = cur(), i = b.items.indexOf(it), gone = it.kind === 'cam' ? movesOf(it.id) : []; if (i < 0) return;
  dropMoves(gone);
  b.items.splice(i, 1); const o = B.objs.get(it.id); if (o) { B.world.remove(o); free(o); } B.objs.delete(it.id);
  if (B.view === 'cam:' + it.id) setView('orbit');
  select(null); drawViews(); touched();
  toast(`${nameOf(it)} removed`, back(b => { if (!b.items.some(x => x.id === it.id)) b.items.splice(i, 0, it); addMoves(gone); }));
  B.tl.draw();
}
function dup(it) { const c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.x = (c.x || 0) + 0.4; c.z = (c.z || 0) + 0.4; if (c.kind === 'cam') c.cam = null; c.keys?.forEach(k => { k.x += 0.4; k.z += 0.4; }); cur().items.push(c); rebuildItem(c); select(c.id); drawViews(); touched(); }
const nameOf = it => it.kind === 'prop' ? (libById(it.lib)?.name || 'Added prop') : it.kind === 'furn' ? FURN[it.type]?.name : it.kind === 'person' ? (it.name || 'Actor') : it.kind === 'light' ? LIGHTS[it.type]?.name : camLabelOf(it);

/* ---------- the left rail and the inspector ---------- */
const BI = {                                           // small line icons, drawn like the app's own
  sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v4H2zM5 17v2M19 17v2"/>',
  chair: '<path d="M7 3v9h10V3M7 12v9M17 12v9M7 16h10"/>', table: '<path d="M3 8h18M5 8v12M19 8v12M8 8v4h8V8"/>', shelf: '<path d="M5 3v18M19 3v18M5 8h14M5 13h14M5 18h14"/>',
  plant: '<path d="M12 21v-8M8 21h8l-1-5H9zM12 13c0-4 3-7 7-7 0 4-3 7-7 7zM12 11C12 7 9 5 5 5c0 4 3 6 7 6z"/>', bed: '<path d="M3 18V8M21 18v-5a3 3 0 0 0-3-3h-8v5M3 15h18M6 11h2"/>',
  person: '<circle cx="12" cy="5" r="2.5"/><path d="M8 21v-6l-1-4h10l-1 4v6M10 15h4"/>', people: '<circle cx="8" cy="6" r="2.5"/><circle cx="17" cy="7" r="2.2"/><path d="M4 21v-6l-.5-3.5h9L12 15v6M15 21v-5M19 21v-5l1-4h-5"/>', light: '<path d="M9 18h6M10 22h4M12 2a6 6 0 0 1 4 10.5c-.8.8-1 1.5-1 2.5H9c0-1-.2-1.7-1-2.5A6 6 0 0 1 12 2z"/>',
  cam: '<path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/>', room: '<path d="M3 21V9l9-6 9 6v12M3 21h18M9 21v-6h6v6"/>',
  car: '<path d="M3 16v-3l2-1 2-4h8l3 4 3 1v3h-2M9 16h6M3 16h2"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/>', tree: '<path d="M12 22v-8M12 14a5 5 0 0 1-4-8 4.5 4.5 0 0 1 8 0 5 5 0 0 1-4 8z"/>', box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  rug: '<rect x="3" y="7" width="18" height="10" rx="1"/><path d="M6 10h12M6 14h12"/>', counter: '<path d="M2 9h20M4 9v11h16V9M4 14h16"/>',
};
const bi = k => `<svg class="i" viewBox="0 0 24 24">${BI[k] || BI.table}</svg>`;
const FICON = k => k === 'tree' ? 'tree' : FURN[k]?.icon || 'table';
function drawRail() {
  if (B.viewer) return; B.railOut = isOut(cur().room); const said = $('textarea[data-ask]', B.el)?.value;
  const group = out => Object.entries(FURN).filter(([, f]) => !!f.out === out).map(([k, f]) => `<button data-add="furn:${k}">${bi(FICON(k))}${f.name}</button>`).join('');
  const ins = `<div class="rh">Furniture</div>${group(false)}`, outs = `<div class="rh">Outdoor</div>${group(true)}`;
  $('.brail', B.el).innerHTML = `<div class="rnew"><div class="rh">Make new</div><textarea data-ask rows="2" maxlength="600" placeholder="Describe a prop, like “old red scooter”" aria-label="Describe a prop for Claude to make"></textarea>
      <div class="rbtns"><button class="bbtn pri" data-b="ask">${ic('send', 'i s')}Send to Claude</button><button class="bbtn" data-b="file" title="Add a 3D file (.glb, .gltf, .obj, .fbx, .stl). You can also drop it on the set.">${ic('upload', 'i s')}</button></div></div>
    <div class="radded"></div>${isOut(cur().room) ? outs + ins : ins + outs}
    <div class="rh">People</div><button data-add="person:">${bi('person')}One of the actors</button>${Object.entries(BODIES).map(([k, d]) => `<button data-add="person:${k}">${bi('person')}${d.name}</button>`).join('')}${Object.entries(GROUPS).map(([k, d]) => `<button data-add="person:${k}">${bi('people')}${d.name}</button>`).join('')}
    <div class="rh">Lights</div>${Object.entries(LIGHTS).map(([k, l]) => `<button data-add="light:${k}">${bi('light')}${l.name}</button>`).join('')}
    <div class="rh">Cameras</div><button data-add="cam:">${bi('cam')}Camera</button>`;
  if (said) $('textarea[data-ask]', B.el).value = said; drawAdded();
}
/* the Added group: what Claude made and what came from 3D files, by category; requests still waiting are listed first */
function drawAdded() {
  const el = B && $('.radded', B.el); if (!el) return;
  const all = library(), asks = all.filter(x => x.kind === 'ask'), made = all.filter(x => x.kind !== 'ask').sort((a, b) => (a.name || '').localeCompare(b.name || '')), cats = [...new Set(made.map(x => x.cat || ''))].sort();
  el.innerHTML = (asks.length ? `<div class="rh">Waiting for Claude</div>${asks.map(x => `<div class="rask" title="${esc(x.text)}"><span>${x.of ? esc(libById(x.of)?.name || 'Variant') + ': ' : ''}${esc(x.text)}</span><button data-askcopy="${esc(x.id)}" title="Send it to Claude again">${ic('send', 'i s')}</button><button data-askdel="${esc(x.id)}" title="Cancel this request">${ic('x', 'i s')}</button></div>`).join('')}` : '')
    + `<div class="rh">Added</div>` + (made.length ? cats.map(c => (c || cats.length > 1 ? `<div class="rcat">${esc(c || 'No category')}</div>` : '') + made.filter(x => (x.cat || '') === c).map(x => `<button data-add="prop:${esc(x.id)}">${bi('box')}<span class="rn">${esc(x.name || 'Prop')}</span></button>`).join('')).join('') : '<p class="rnone">Nothing yet</p>');
}
function libraryChanged(fresh = []) { if (!B) return; drawAdded(); const ids = new Set(B.set.build.items.map(x => x.lib).filter(Boolean)); if (ids.size) for (const it of B.set.build.items) if (it.lib) rebuildItem(it); panel(); frame(); if (fresh.length) toast(`${fresh.join(', ')} ${fresh.length > 1 ? 'are' : 'is'} ready under Added`); }

/* ---------- asking Claude for a prop: the request is kept in the shared database, and copied to paste into the chat ---------- */
const askText = x => x.of ? `RollCall: make a variant of my added prop “${libById(x.of)?.name || ''}”: ${x.text} (request ${x.id})` : `RollCall: make this prop and put it under Added: ${x.text} (request ${x.id})`;
/* straight into the Claude chat that is open beside RollCall, when there is one (Claude asks before it sends); otherwise copied, to paste */
function sendAsk(x) {
  const m = x.of && libById(x.of), sent = sendToClaude({ label: 'RollCall prop: ' + x.text.slice(0, 80), task: m ? 'Make a variant of an added prop for RollCall’s 3D sets' : 'Make a prop for RollCall’s 3D sets', wanted: x.text, ...(m ? { variantOf: m.name || 'Prop', variantOfId: x.of } : {}), requestId: x.id, how: 'The request waits in this artifact’s database at library/' + x.id + '. The file props-guide.md in this artifact says how to make the prop and where to put it.' }, ok => { if (!ok) copyAsk(x); });
  if (!sent) copyAsk(x);
}
async function copyAsk(x) { let ok = false; try { await navigator.clipboard.writeText(askText(x)); ok = true; } catch {} toast(ok ? 'Saved and copied. Paste it into the Claude chat to have it made.' : 'Saved. Tell Claude in the chat: “make my RollCall props”.'); }
function askFor(input) {
  const text = input.value.trim(); if (!text) { input.focus(); return; }
  const x = { id: uid(), kind: 'ask', text, of: input.dataset.ask || null, at: new Date().toISOString() }; library().push(x); input.value = ''; save(); drawAdded(); sendAsk(x);
}
function saveVariant() {
  const it = selItem(), e = it && libById(it.lib), i = $('[data-varname]', B.el); if (!e || !i) return;
  const name = i.value.trim() || 'Variant ' + ((e.v || []).length + 2), c = propColors(e, it), v = { id: uid(), name, s: Math.round((it.s || 1) * (c.v.s || 1) * 100) / 100 };
  if (c.tint) v.color = c.tint; if (it.frame || c.v.frame) v.frame = c.frame; if (c.v.parts) v.parts = c.v.parts;
  e.v = [...(e.v || []), v]; it.v = v.id; delete it.color; delete it.frame; delete it.s; rebuildItem(it); drawInsp(); touched(); toast(`${name} saved as a variant of ${e.name}`);
}
async function addFile(f) {
  const me = B;
  toast(`Opening ${f.name}…`);
  try {
    const m = await (await import('./import3d.js')).toGltf(f), e = { id: uid(), kind: 'model', name: m.name, cat: '3D files', dims: m.dims, v: [], at: new Date().toISOString() };
    if (!window.RC?.kv) throw new Error('this browser can’t keep files'); await RC.kv.put('model:' + e.id, m.text); library().push(e); save(); if (B) drawAdded(); if (!B || B !== me) { toast(`${m.name} is under Added in every 3D set`); return; } add('prop', e.id);
    toast(m.tris > 400000 ? `${m.name} added. It is heavy (${Math.round(m.tris / 1000)}k triangles), so it may be slow on a phone or an iPad.` : `${m.name} added, ${m.dims[1]} m tall. Change its size on the right if that’s off.`);
  } catch (x) { toast('Couldn’t add that file: ' + (x?.message || x)); }
}
const row = (label, ctl) => `<label class="irow"><span>${label}</span>${ctl}</label>`;
const rng = (k, v, a, b, s, unit = '') => `<span class="rng"><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${v}"><output>${v}${unit}</output></span>`;
const sel = (k, v, opts) => `<select data-k="${k}">${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const swatches = (k, v, list) => `<span class="sw">${list.map(c => `<button data-sw="${k}" data-v="${c}" class="${c.toLowerCase() === String(v).toLowerCase() ? 'on' : ''}" style="background:${c}" title="${c}"></button>`).join('')}<input type="color" data-k="${k}" value="${v}" title="Any colour"></span>`;
const lensList = () => [...new Set([...(sh().lenses || []).map(mm), 18, 24, 35, 50, 85, 135])].sort((a, b) => a - b);
/* a camera's settings: the panel here and the phone camera's sheet use the same ones */
function camSettings(it) {
  const R = cur().room;
      const f = fov(it), lenses = lensList();
      return row('Camera', sel('cam', it.cam || '', [['', 'Not one of the project’s cameras'], ...cams(sh()).map(c => [c.id, camLabel(c)])]))
        + `<div class="irow"><span>Lens</span><span class="lens">${lenses.map(l => `<button data-lens="${l}" class="${l === it.lens ? 'on' : ''}">${l}</button>`).join('')}<input type="number" data-k="lens" min="8" max="600" value="${it.lens || 35}" title="Focal length, mm"><i>mm</i></span></div>`
        + row('Sensor', sel('sensor', it.sensor || 'ff', Object.entries(SENSORS).map(([k, s]) => [k, `${s.name} (${s.w} × ${s.h} mm)`]))) + row('Frame', sel('aspect', it.aspect || '16:9', Object.keys(ASPECTS).map(a => [a, a])))
        + `<p class="inote">${Math.round(f.h)}° × ${Math.round(f.v)}°</p>`
        + row('Aperture', sel('fstop', it.fstop || 2.8, FSTOPS.map(n => [n, 'f/' + n]))) + row('Depth of field', sel('dof', it.dof === false ? 'off' : 'on', [['on', 'Show'], ['off', 'Off (faster)']]))
        + row('Focus on', sel('focusOn', it.focusOn || '', [['', 'A distance'], ...cur().items.filter(x => x.kind === 'person').map(p => [p.id, p.name || 'Actor'])]))
        + (it.focusOn ? '' : row('Focus distance', rng('focus', it.focus || 3, 0.3, 15, 0.05, ' m')))
        + row('Height', rng('y', it.y ?? 1.5, 0.15, isOut(R) ? 8 : Math.min(4, R.h - 0.1), 0.05, ' m')) + row('Tilt', rng('tilt', it.tilt ?? 0, -80, 80, 1, '°')) + row('Turn', rng('rot', Math.round(it.rot || 0), -180, 180, 1, '°')) + row('Lean sideways', rng('roll', Math.round(it.roll || 0), -45, 45, 1, '°'));
}
function drawInsp() {
  if (B.viewer) { B.onInsp?.(); return; }
  const box = $('.binsp', B.el), it = selItem(), R = cur().room;
  let h;
  const tones = (list, v, k) => `<span class="sw tones">${list.map(([c, n]) => `<button data-sw="${k}" data-v="${c}" class="${c.toLowerCase() === String(v).toLowerCase() ? 'on' : ''}" style="background:${c}" title="${n}" aria-label="${n}"></button>`).join('')}<input type="color" data-k="${k}" value="${v}" title="Any colour"></span>`;
  const chips = (attr, v, list) => `<span class="chips">${list.map(([k, n]) => `<button ${attr}="${esc(k)}" class="${k === v ? 'on' : ''}">${esc(n)}</button>`).join('')}</span>`;
  const block = (label, ctl) => `<div class="irow"><span>${label}</span>${ctl}</div>`;
  if (!it) { const out = isOut(R), A = area(R), time = TIMES[R.time] ? R.time : 'midday', surf = out ? (FLOORS[R.ground]?.out || R.ground === 'concrete' ? R.ground : 'paving') : FLOORS[R.floor] ? R.floor : 'wood', sk = out ? 'groundColor' : 'floorColor';
    h = `<div class="ih">${bi(out ? 'tree' : 'room')}<b>${out ? 'Outdoor set' : 'Room'}</b></div>
    ${block('Where', chips('data-place', out ? 'out' : 'in', [['in', 'Indoors'], ['out', 'Outdoors']]))}
    ${block('Time of day', chips('data-time', time, Object.entries(TIMES).map(([k, t]) => [k, t.name])))}
    ${out ? row('Width', rng('room.ow', A.w, 6, 60, 1, ' m')) + row('Depth', rng('room.od', A.d, 6, 60, 1, ' m'))
      : row('Width', rng('room.w', R.w, 2, 16, 0.1, ' m')) + row('Depth', rng('room.d', R.d, 2, 16, 0.1, ' m')) + row('Ceiling height', rng('room.h', R.h, 2.2, 6, 0.1, ' m')) + block('Walls', swatches('room.wall', R.wall, WALLS))}
    ${row(out ? 'Ground' : 'Floor', sel(out ? 'room.ground' : 'room.floor', surf, Object.entries(FLOORS).filter(([k, f]) => !!f.out === out || (out && k === 'concrete')).map(([k, f]) => [k, f.name])))}
    ${block(out ? 'Ground colour' : 'Floor colour', tones(FLOORS[surf].tones, floorColor(surf, R[sk]), 'room.' + sk))}
    ${out ? row(time === 'dusk' ? 'Sky light from' : time === 'night' ? 'Moonlight from' : 'Sun from', rng('room.sunAz', R.sunAz ?? 40, -180, 180, 5, '°')) + row('Cloud', rng('room.cloud', R.cloud ?? 20, 0, 100, 5, ' %'))
      : row('Window', sel('room.window', R.window, [['none', 'No window'], ['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall'], ['front', 'Front wall']])) + (R.window !== 'none' ? row(TIMES[time].dark ? 'Light from outside' : 'Daylight', rng('room.daylight', R.daylight ?? 60, 0, 100, 1, ' %')) : '')}
    ${row('Overall brightness', rng('exposure', cur().exposure ?? 1, 0.3, 2.5, 0.05, '×'))}`; }
  else {
    const head = `<div class="ih">${bi(it.kind === 'prop' ? 'box' : it.kind === 'furn' ? FICON(it.type) : it.kind === 'person' ? 'person' : it.kind === 'light' ? 'light' : 'cam')}<b>${esc(nameOf(it))}</b><button class="ix" data-b="desel" title="Back to the room">${ic('x', 'i s')}</button></div>`;
    const now = stateAt(it, B.t), pos = row('Turn', rng('rot', Math.round(now.rot), -180, 180, 5, '°'));
    const mv = it.kind === 'cam' || it.kind === 'light' ? '' : `<div class="isec">Movement</div>` + (it.keys?.length ? `${it.kind === 'person' ? row('While walking', sel('face', it.face === false ? 'off' : 'on', [['on', 'Face the way they walk'], ['off', 'Keep the turn you set']])) : ''}<div class="ibtns"><button class="bbtn" data-b="key">Key here</button><button class="bbtn danger" data-b="unkey">Remove movement</button></div>`
      : `<div class="ibtns"><button class="bbtn" data-b="key">${ic('plus', 'i s')}Add movement</button></div>`);
    const foot = `<div class="ibtns"><button class="bbtn" data-b="dup">Duplicate</button><button class="bbtn danger" data-b="del">${ic('trash', 'i s')}Remove</button></div>`;
    const place = row('Size', rng('s', Math.round((it.s || 1) * 100), 20, 300, 5, ' %')) + row('Off the floor', rng('lift', now.lift, 0, 3, 0.01, ' m')) + pos + mv;
    if (it.kind === 'furn') { const F = FURN[it.type] || {}; h = head + block('Variant', chips('data-var', variantKey(it), Object.entries(F.v || {}))) + block('Colour', swatches('color', it.color || F.color, SWATCH)) + (F.frame ? block('Second colour', swatches('frame', it.frame || F.frame, FRAMES)) : '') + (F.lit ? row('Lights', sel('lit', it.lit || 'auto', [['auto', 'On after dark'], ['on', 'Always on'], ['off', 'Off']])) : '') + place + foot; }
    else if (it.kind === 'prop') { const e = libById(it.lib);
      if (!e) h = head + '<p class="inote">This prop was removed from Added.</p>' + foot;
      else { const c = propColors(e, it), cats = [...new Set(library().map(x => x.cat).filter(Boolean))], st = e.kind === 'model' ? modelState(e) : '';
        h = head + (st === 'error' ? '<p class="inote">The 3D file could not be loaded (' + esc(modelError(e)) + ')</p>' : '')
          + block('Variant', chips('data-var', it.v || '', variantsOf(e).map(v => [v.id, v.name])) + (it.v ? `<button class="lnk" data-b="vardel">Delete this variant</button>` : ''))
          + block('Colour', swatches('color', c.main, SWATCH)) + (e.kind === 'recipe' && JSON.stringify(c.parts || []).includes('"frame"') ? block('Second colour', swatches('frame', c.frame, FRAMES)) : '') + place
          + `<div class="isec">Make a variant</div>` + block('Save this look', `<span class="iadd"><input type="text" data-varname maxlength="40" placeholder="Variant name"><button class="bbtn" data-b="varsave">Save</button></span>`)
          + (e.kind === 'recipe' ? block('Ask Claude', `<span class="iadd"><input type="text" data-ask="${esc(e.id)}" maxlength="600" placeholder="Like “rusty, missing a wheel”"><button class="bbtn" data-b="askvar">Send</button></span>`) : '')
          + `<div class="isec">In the Added list</div>` + row('Name', `<input type="text" data-k="lib.name" maxlength="60" value="${esc(e.name || '')}">`) + row('Category', `<input type="text" data-k="lib.cat" maxlength="40" list="bcats" value="${esc(e.cat || '')}" placeholder="Like Kitchen, Vehicles"><datalist id="bcats">${cats.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`)
          + foot + `<button class="lnk danger" data-b="libdel">Remove from Added in every project</button>`; } }
    else if (it.kind === 'person') h = head + row('Who', sel('actor', it.actor || '', [['', 'Someone else'], ...sh().actors.map(a => [a.id, a.name + (a.role ? ' · ' + a.role : '')])])) + (it.actor ? '' : row('Name', `<input type="text" data-k="name" value="${esc(it.name || '')}">`)) + row('Height', rng('height', it.height || 1.75, 0.8, 2.1, 0.01, ' m'))
        + block('Pose', chips('data-pose', poseNow(it), Object.entries(POSES))) + row('Holding', sel('hold', it.hold || 'auto', Object.entries(HOLDS))) + row('Off the floor', rng('lift', now.lift, 0, 3, 0.01, ' m')) + pos + mv
        + `<div class="isec">Looks</div>` + block('Build', chips('data-body', it.body || 'man', Object.entries(BODIES).map(([k, d]) => [k, d.name]))) + block('Top', swatches('color', it.color || '#3E4A5C', COATS)) + block('Trousers', swatches('legs', it.legs || '#2A2C30', ['#2A2C30', '#3E4A5C', '#6B5A45', '#8E8A82', '#4F5B4A'])) + block('Skin', swatches('skin', it.skin || '#D8C7B4', SKIN)) + row('Hair', sel('hair', it.hair || BODIES[it.body || 'man'].hair, Object.entries(HAIR))) + block('Hair colour', swatches('haircol', it.haircol || '#2B211C', HAIRCOL)) + foot;
    else if (it.kind === 'light') h = head + row('Kind', sel('type', it.type, Object.entries(LIGHTS).map(([k, l]) => [k, l.name]))) + row('Power', rng('power', it.power ?? 70, 0, 100, 1, ' %')) + row('Colour temperature', rng('k', it.k || 5600, 2500, 7500, 100, ' K')) + `<div class="ktemp" style="background:${kelvin(it.k || 5600).getStyle()}"></div>` + row('Height', rng('y', it.y ?? 2, 0.3, isOut(R) ? 8 : Math.min(5, R.h), 0.05, ' m')) + (it.type === 'practical' ? '' : row('Tilt', rng('tilt', it.tilt ?? -20, -80, 30, 1, '°'))) + pos + (it.type === 'practical' ? '' : row('Shadows', sel('shadows', it.shadows === false ? 'off' : 'on', [['on', 'On'], ['off', 'Off']]))) + foot;
    else { const ms = movesOf(it.id);
      h = head + camSettings(it) + `<div class="ibtns">${B.view === 'cam:' + it.id ? `<button class="bbtn" data-b="leave">${ic('x', 'i s')}Exit camera view</button>` : `<button class="bbtn pri" data-bview="cam:${it.id}">${ic('cam', 'i s')}Look through</button>`}</div><div class="isec">Movement</div>` + (ms.length ? `<p class="inote">${ms.length} recorded move${ms.length > 1 ? 's' : ''}</p>` : '<p class="inote">None recorded</p>') + foot;
    }
  }
  box.innerHTML = h;
}
function syncInsp() {                                  // keep the inspector's numbers in step while dragging
  const it = selItem(); if (!it || B.viewer) return;
  const s = it.kind === 'cam' ? it : stateAt(it, B.t);
  for (const k of ['rot', 'tilt', 'lift']) { const i = $(`.binsp [data-k="${k}"]`, B.el), v = s[k] ?? it[k] ?? 0; if (i && document.activeElement !== i) { i.value = k === 'lift' ? v : Math.round(v); i.nextElementSibling.textContent = k === 'lift' ? r2(v) + ' m' : Math.round(v) + '°'; } }
  if (it.kind === 'person') { const p = poseNow(it); $$('.binsp [data-pose]', B.el).forEach(b => b.classList.toggle('on', b.dataset.pose === p)); }
}
function setVal(k, v) {
  const b = cur();
  if (k === 'exposure') { b.exposure = +v; B.renderer.toneMappingExposure = 0.85 * v; B.need = true; return touched(); }
  if (k.startsWith('room.')) { const f = k.slice(5), A0 = isOut(b.room); b.room[f] = ['w', 'd', 'h', 'daylight', 'ow', 'od', 'sunAz', 'cloud'].includes(f) ? +v : v;
    if (f === 'floor') delete b.room.floorColor; if (f === 'ground') delete b.room.groundColor;     // a new surface starts in its own colour
    if (['w', 'd', 'ow', 'od'].includes(f)) { const A = area(b.room); for (const it of b.items) { it.x = clamp(it.x || 0, -A.w / 2 + 0.1, A.w / 2 - 0.1); it.z = clamp(it.z || 0, -A.d / 2 + 0.1, A.d / 2 - 0.1); for (const k of it.keys || []) { k.x = clamp(k.x || 0, -A.w / 2 + 0.1, A.w / 2 - 0.1); k.z = clamp(k.z || 0, -A.d / 2 + 0.1, A.d / 2 - 0.1); } B.objs.get(it.id)?.position.setX(it.x).setZ(it.z); } applyTime(); drawPath(); fit(); }
    if (f === 'place' || f === 'time') { buildAll(); if (f === 'place') { if (A0 !== isOut(b.room)) B.orbitSet = false; drawRail(); setView(B.view); } } else redoRoom();
    frame(); return touched(); }
  if (k.startsWith('lib.')) { const e = libById(selItem()?.lib); if (!e) return; const f = k.slice(4); e[f] = String(v).trim(); if (f === 'name' && !e.name) e.name = 'Prop'; drawAdded(); return touched(); }
  const it = selItem(); if (!it) return;
  const num = ['rot', 'tilt', 'y', 'power', 'k', 'height', 'lens', 'focus', 'fstop', 'lift', 'roll'];
  if (k === 'actor') { it.actor = v || null; const a = sh().actors.find(x => x.id === v); if (a) it.name = a.name; drawInsp(); }
  else if (k === 'shadows' || k === 'dof' || k === 'face') it[k] = v === 'on';
  else if (it.kind !== 'cam' && (k === 'rot' || k === 'lift' || k === 'pose')) edit(it, { [k]: k === 'pose' ? v : +v });
  else if (k === 'focusOn') { it.focusOn = v || null; drawInsp(); }
  else if (k === 's') it.s = v / 100;
  else it[k] = num.includes(k) ? +v : v;
  if (k === 'cam' || k === 'lens' || k === 'type') { drawViews(); if (k !== 'lens') drawInsp(); }
  B.onSet?.(k); rebuildItem(it); if (camItem()) fit(); touched();
}

/* ---------- save a camera's frame to a shot ---------- */
function snapshot(b, w, h) {
  const r = b.renderer, keep = new THREE.Vector2(); r.getSize(keep);
  const c = b.view.startsWith('cam:') && b.set.build.items.find(x => x.id === b.view.slice(4));
  r.setSize(w, h, false);
  if (c) { b.composer.setSize(w, h); b.shotCam.aspect = w / h; b.shotCam.updateProjectionMatrix(); camsHidden(b, true); if (b.bokeh.enabled) b.composer.render(); else r.render(b.scene, b.shotCam); camsHidden(b, false); }
  else { const cam = b.orbit.clone(); cam.aspect = w / h; cam.updateProjectionMatrix(); const ring = b.ring.visible; b.ring.visible = false; cam.layers.set(0); r.render(b.scene, cam); b.ring.visible = ring; }
  const url = r.domElement.toDataURL('image/jpeg', 0.82);
  r.setSize(keep.x, keep.y, false); if (c) { b.composer.setSize(keep.x, keep.y); b.shotCam.aspect = keep.x / keep.y; b.shotCam.updateProjectionMatrix(); }
  b.need = true; return url;
}
function shotPicker(anchor) {
  $('.bpop', B.el)?.remove();
  const d = sh(), using = d.scenes.filter(sc => sc.setId === B.setId).map(sc => sc.id);
  const list = [...d.shots].sort((a, b) => (using.includes(b.sceneId) - using.includes(a.sceneId)) || (scene(a.sceneId)?.no - scene(b.sceneId)?.no) || a.no - b.no);
  const pop = document.createElement('div'); pop.className = 'bpop';
  pop.innerHTML = `<div class="ph">Add this frame to a shot’s reference pictures</div>` + (list.length ? list.map(s => `<button data-toshot="${s.id}"><b>${esc(label(s))}</b> ${esc(s.title || 'Untitled shot')}${using.includes(s.sceneId) ? '' : ' <i>other set</i>'}</button>`).join('') : '<p class="inote">No shots yet.</p>');
  B.el.append(pop); const r = anchor.getBoundingClientRect(); Object.assign(pop.style, { top: r.bottom + 8 + 'px', right: Math.max(12, innerWidth - r.right) + 'px' });
}

/* ---------- one click handler for the whole builder ---------- */
document.addEventListener('click', e => {
  if (!B || !B.el.contains(e.target)) return;
  const t = e.target, bt = t.closest('[data-b]'), v = t.closest('[data-bview]'), ad = t.closest('[data-add]'), sw = t.closest('[data-sw]'), ln = t.closest('[data-lens]'), ts = t.closest('[data-toshot]'), pl = t.closest('[data-place]'), tm = t.closest('[data-time]'), vr = t.closest('[data-var]'), ac = t.closest('[data-askcopy]'), ax = t.closest('[data-askdel]'), ps = t.closest('[data-pose]'), bd = t.closest('[data-body]');
  if (!t.closest('.bpop') && !t.closest('[data-b="shotframe"]')) $('.bpop', B.el)?.remove();
  if (v) { setView(v.dataset.bview); return; }
  if (pl) { setVal('room.place', pl.dataset.place); drawInsp(); return; }
  if (tm) { setVal('room.time', tm.dataset.time); drawInsp(); return; }
  if (vr) { const it = selItem(); if (it) { it.v = vr.dataset.var; if (it.kind === 'prop') { delete it.color; delete it.frame; delete it.s; } rebuildItem(it); drawInsp(); touched(); } return; }
  if (ac) { const x = libById(ac.dataset.askcopy); if (x) sendAsk(x); return; }
  if (ax) { const l = library(), i = l.findIndex(x => x.id === ax.dataset.askdel); if (i >= 0) { const [x] = l.splice(i, 1); save(); drawAdded(); toast('Request cancelled', () => { library().push(x); save(); drawAdded(); }); } return; }
  if (ad) { const [k, ty] = ad.dataset.add.split(':'); add(k, ty); return; }
  if (sw) { setVal(sw.dataset.sw, sw.dataset.v); drawInsp(); return; }
  if (ln) { setVal('lens', ln.dataset.lens); drawInsp(); return; }
  if (ps) { setVal('pose', ps.dataset.pose); drawInsp(); return; }
  if (bd) { const it = selItem(); if (it) { it.body = bd.dataset.body; it.height = BODIES[it.body].h; delete it.hair; rebuildItem(it); drawInsp(); touched(); } return; }
  if (ts) { const s = shot(ts.dataset.toshot); const url = snapshot(B, 1280, Math.round(1280 / (ASPECTS[camItem()?.aspect] || 16 / 9))); if (s) { s.refs.push({ img: url }); save(); toast(`Frame added to ${label(s)}’s reference pictures`); } $('.bpop', B.el)?.remove(); return; }
  if (!bt) return;
  const it = selItem();
  switch (bt.dataset.b) {
    case 'close': close(); break;
    case 'desel': select(null); break;
    case 'del': if (it) removeItem(it); break;
    case 'dup': if (it) dup(it); break;
    case 'undo': goStep(-1); break;
    case 'redo': goStep(1); break;
    case 'leave': setView('orbit'); break;
    case 'timeline': B.tlOpen = !B.tlOpen; showTimeline(); break;
    case 'key': if (it) addKeys(it); break;
    case 'unkey': if (it) { const was = it.keys, s = stateAt(it, B.t); Object.assign(it, { x: s.x, z: s.z, rot: s.rot, lift: s.lift }); if (it.kind === 'person') it.pose = poseNow(it); delete it.keys; rebuildItem(it); drawInsp(); changed(); toast('Movement removed', back(b => { const x = b.items.find(x => x.id === it.id); if (x) x.keys = was; })); } break;
    case 'ask': askFor($('textarea[data-ask]', B.el)); break;
    case 'askvar': askFor($('.binsp [data-ask]', B.el)); break;
    case 'varsave': saveVariant(); break;
    case 'vardel': { const e = libById(it?.lib), v = e?.v?.find(x => x.id === it.v); if (v) { e.v = e.v.filter(x => x !== v); it.v = ''; rebuildItem(it); drawInsp(); touched(); toast(`${v.name} deleted`, () => { e.v = [...e.v, v]; save(); if (B) drawInsp(); }); } break; }
    case 'libdel': { const e = libById(it?.lib), l = library(); if (e) { l.splice(l.indexOf(e), 1); libraryChanged(); touched(); toast(`${e.name} removed from Added`, () => { library().push(e); save(); libraryChanged(); }); } break; }
    case 'file': { const i = document.createElement('input'); i.type = 'file'; i.accept = '.glb,.gltf,.obj,.fbx,.stl'; i.onchange = () => i.files[0] && addFile(i.files[0]); i.click(); break; }
    case 'shotframe': if ($('.bpop', B.el)) $('.bpop', B.el).remove(); else shotPicker(bt); break;
  }
});
document.addEventListener('input', e => { if (!B || !B.el.contains(e.target)) return; const k = e.target.dataset.k; if (!k) return; const o = e.target.nextElementSibling; if (o && o.tagName === 'OUTPUT') o.textContent = e.target.value + (o.textContent.match(/[^\d.\-]+$/) || [''])[0]; if (e.target.type === 'range' || e.target.type === 'color') setVal(k, e.target.value); });
document.addEventListener('focusin', e => { if (B && e.target.dataset?.ask !== undefined) readyClaude(); });
document.addEventListener('change', e => { if (!B || !B.el.contains(e.target)) return; const k = e.target.dataset.k; if (!k) return; setVal(k, e.target.value); if (e.target.type !== 'range') drawInsp(); });

/* a 3D file dropped anywhere on the open builder (caught before the app's own project-file drop) */
document.addEventListener('drop', e => { const f = [...(e.dataTransfer?.files || [])].find(x => /\.(glb|gltf|obj|fbx|stl)$/i.test(x.name)); if (!B || B.viewer || !f) return; e.taken = true; addFile(f); }, true);

window.RCBuilder = { open, close, DEFAULT_BUILD, libraryChanged, addFile, get isOpen() { return !!B; } };
/* what phone.js builds on */
export const kit = { get B() { return B; }, cur: () => cur(), camPose, camSettings, camLabelOf, movesOf, allMoves, dropMoves, addMoves, back, lensList, setTime, play, pause, place, applyTime, changed, touched, rebuildItem, frame, fit, setView, lengthOf, row, setById, firstBuild, add: () => add('cam'), CAMCOL };
