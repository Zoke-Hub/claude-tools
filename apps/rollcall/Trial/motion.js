/* RollCall · by Zoke. Movement in a 3D set, as plain maths (no page, no three.js scene).
   Holds: keys for people and props (where they are at a time, and what lies between), recorded camera moves (packed small, 30 a second, kept against the camera's own place), the steadying of a phone's tracking (sudden jumps taken out, then smoothing), real distances from a wave of the phone, and how a phone's movement drives a set camera, with its locks and the gimbal.
   Needs: three.js for its quaternions.
   Gives: HZ, keyAt(), stateAt(), putKey(), pack(), unpack(), moveAt(), camAt(), relTo(), movesEnd(), Steady, Metre, Rig, qYaw(), anglesOf(), lookQ(). */
import * as THREE from 'three';
export const HZ = 30, NEAR = 0.05, MAXTAKE = 120;
const D2R = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = v => Math.round(v * 1000) / 1000, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const wrap = a => ((a + 540) % 360 + 360) % 360 - 180;
const FIELDS = ['x', 'z', 'rot', 'lift', 'pose'];

/* ---------- keys: people and props ---------- */
const keyAt = (it, t) => (it.keys || []).find(k => Math.abs(k.t - t) < NEAR);
const own = it => ({ x: it.x || 0, z: it.z || 0, rot: it.rot || 0, lift: it.lift || 0, pose: it.pose || 'stand' });
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
/* where the item is at time t: { x, z, rot, lift, pose, to, mix, walk: { w, phase, speed } } */
export function stateAt(it, t) {
  const ks = it.keys; if (!ks?.length) return own(it);
  if (t <= ks[0].t) return { ...own(it), ...ks[0] };
  const last = ks[ks.length - 1]; if (t >= last.t) return { ...own(it), ...last };
  const i = ks.findIndex(k => k.t > t) - 1, a = { ...own(it), ...ks[i] }, b = { ...own(it), ...ks[i + 1] }, d = b.t - a.t, u = (t - a.t) / d, len = dist(a, b), moving = len > 0.05;
  // leave and arrive softly, but keep going through a key in the middle of a walk
  const go = j => ks[j] && ks[j + 1] && dist(ks[j], ks[j + 1]) > 0.05 ? 1 : 0, m0 = moving ? go(i - 1) : 0, m1 = moving ? go(i + 1) : 0;
  const k = (m0 + m1 - 2) * u ** 3 + (3 - 2 * m0 - m1) * u * u + m0 * u, mid = (p, q) => p + (q - p) * k;
  const s = { x: mid(a.x, b.x), z: mid(a.z, b.z), lift: mid(a.lift, b.lift), rot: a.rot + wrap(b.rot - a.rot) * k, pose: a.pose, to: b.pose, mix: k };
  if (moving) {
    let before = 0; for (let j = 0; j < i; j++) before += dist(ks[j], ks[j + 1]);
    const ramp = Math.min(0.5, d / 3), w = Math.min(m0 ? 1 : clamp((t - a.t) / ramp, 0, 1), m1 ? 1 : clamp((b.t - t) / ramp, 0, 1)), sm = w * w * (3 - 2 * w);
    s.walk = { w: sm, phase: (before + len * k) / (0.72 * ((it.height || 1.75) / 1.75) * (1 + Math.max(0, len / d - 1.6) * 0.35)) * Math.PI, speed: len / d };
    s.mix = u < 0.5 ? 0 : 1;                           // the walk hides the change from one pose to the next
    if (it.kind === 'person' && it.face !== false) { const dir = Math.atan2(b.x - a.x, b.z - a.z) / D2R, from = u < 0.5 ? a.rot : b.rot; s.rot = from + wrap(dir - from) * (m0 && u < 0.5 || m1 && u >= 0.5 ? 1 : sm); }
  }
  s.rot = wrap(s.rot); return s;
}
/* change an item at time t: with keys, the change becomes a key there; without, it is simply the item's own place */
export function putKey(it, t, ch, force) {
  if (!it.keys?.length && !force) { Object.assign(it, ch); return null; }
  const s = stateAt(it, t); it.keys = it.keys || []; let k = keyAt(it, t);
  if (!k) { k = { t: r3(t) }; for (const f of FIELDS) if (f !== 'pose' || it.kind === 'person') k[f] = typeof s[f] === 'number' ? r3(s[f]) : (s.mix > 0.5 && s.to) || s[f]; it.keys.push(k); it.keys.sort((a, b) => a.t - b.t); }
  return Object.assign(k, ch);
}

/* ---------- camera angles ---------- */
const qYaw = deg => new THREE.Quaternion().setFromAxisAngle(Y, deg * D2R);
/* a set camera's turn / tilt / roll as a three.js camera quaternion (the set's cameras face +z, three.js cameras look down -z) */
const lookQ = (rot, tilt, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * D2R, rot * D2R + Math.PI, roll * D2R, 'YXZ'));
export function anglesOf(q) { const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return { rot: wrap(e.y / D2R - 180), tilt: e.x / D2R, roll: e.z / D2R }; }

/* ---------- recorded moves ---------- */
/* samples: [{ p: Vector3, q: Quaternion }], kept against the camera's own place, so moving the camera moves what it recorded */
export function relTo(c, s) { const inv = qYaw(-(c.rot || 0)); return { p: new THREE.Vector3(s.p.x - (c.x || 0), s.p.y - (c.y ?? 1.5), s.p.z - (c.z || 0)).applyQuaternion(inv), q: inv.multiply(s.q) }; }
export function pack(list) {
  const a = new Int16Array(list.length * 7); let prev = null;
  list.forEach((s, i) => { const q = s.q.clone().normalize(); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); prev = q; [s.p.x * 1000, s.p.y * 1000, s.p.z * 1000, q.x * 32767, q.y * 32767, q.z * 32767, q.w * 32767].forEach((v, j) => { a[i * 7 + j] = clamp(Math.round(v), -32767, 32767); }); });
  const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s);
}
const opened = new Map();
function unpack(m) {
  const had = opened.get(m.id); if (had && had.s === m.s) return had.a;
  let a; try { const b = Uint8Array.from(atob(m.s || ''), c => c.charCodeAt(0)); a = new Int16Array(b.buffer, 0, Math.floor(b.length / 14) * 7); } catch { a = new Int16Array(0); }
  opened.set(m.id, { s: m.s, a }); return a;
}
export function moveAt(m, t) {
  const a = unpack(m), n = a.length / 7; if (!n) return null;
  const f = clamp(t * HZ, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1), k = f - i;
  const P = i => new THREE.Vector3(a[i * 7] / 1000, a[i * 7 + 1] / 1000, a[i * 7 + 2] / 1000), Q = i => new THREE.Quaternion(a[i * 7 + 3], a[i * 7 + 4], a[i * 7 + 5], a[i * 7 + 6]).normalize();
  return { p: P(i).lerp(P(j), k), q: Q(i).slerp(Q(j), k) };
}
/* where a set camera is at time t. Between two moves it holds the end of the last one; before the first, that one's start. */
export function camAt(c, moves, t) {
  if (moves.length) {
    const m = [...moves].reverse().find(m => m.t <= t + 1e-6) || moves[0], s = moveAt(m, t - m.t);
    if (s) { const y = qYaw(c.rot || 0); return { p: s.p.applyQuaternion(y).add(new THREE.Vector3(c.x || 0, c.y ?? 1.5, c.z || 0)), q: y.multiply(s.q).multiply(new THREE.Quaternion().setFromAxisAngle(X, ((c.tilt || 0) - (m.tilt || 0)) * D2R)), move: m }; }
  }
  return { p: new THREE.Vector3(c.x || 0, c.y ?? 1.5, c.z || 0), q: lookQ(c.rot || 0, c.tilt || 0, c.roll || 0) };
}
export const movesEnd = (items, moves) => Math.max(0, ...items.map(i => i.keys?.length ? i.keys[i.keys.length - 1].t : 0), ...moves.map(m => m.t + m.d));

/* ---------- steadying the phone's tracking ---------- */
/* The tracker works from the camera picture, so now and then it corrects its idea of where it is, which shows as a jump.
   A hand can't change speed that fast, so such a step is taken out of everything after it; what is left is smoothed,
   more when the phone is nearly still, less when it moves (a "one euro" filter). */
export class Steady {
  constructor(amount = 50) { this.amount = amount; this.reset(); }
  reset() { this.off = new THREE.Vector3(); this.turn = new THREE.Quaternion(); this.raw = null; this.v = new THREE.Vector3(); this.p = null; this.q = null; this.sp = 0; this.sr = 0; this.jumps = 0; this.lost = false; }
  step(pos, quat, dt, good = true) {
    dt = clamp(dt, 1 / 120, 0.25);
    const p = pos.clone().applyQuaternion(this.turn).add(this.off), q = this.turn.clone().multiply(quat).normalize();
    if (!this.raw) { this.raw = { p: p.clone(), q: q.clone() }; this.p = p.clone(); this.q = q.clone(); return this; }
    const want = this.raw.p.clone().addScaledVector(this.v, dt), miss = p.distanceTo(want), allow = 0.03 + 25 * dt * dt;
    const spin = 2 * Math.acos(clamp(Math.abs(q.dot(this.raw.q)), 0, 1)) / D2R;
    if (spin > 12 + 700 * dt) {                        // the heading snapped: turn everything back about the upright axis
      const y = anglesOf(q).rot - anglesOf(this.raw.q).rot, back = qYaw(-wrap(y)); this.turn.premultiply(back); q.premultiply(back); this.jumps++;
      const now = pos.clone().applyQuaternion(this.turn); this.off.copy(want).sub(now); p.copy(want);
    } else if (!good || miss > allow) {                // a step no hand makes, or the tracker says it is unsure: hold the place, keep the angle
      const to = good ? want : this.raw.p; this.off.add(to.clone().sub(p)); p.copy(to); if (good) this.jumps++; else this.v.multiplyScalar(0);
    }
    if (good) this.v.lerp(p.clone().sub(this.raw.p).divideScalar(dt), 0.5);
    this.raw.p.copy(p); this.raw.q.copy(q); this.lost = !good;
    const soft = this.amount / 100, base = 6 * (0.06 ** soft), a = c => { const r = 2 * Math.PI * c * dt; return r / (r + 1); };
    this.sp += (this.v.length() - this.sp) * a(2); this.sr += (spin / dt - this.sr) * a(2);
    this.p.lerp(p, a(base + this.sp * 5)); this.q.slerp(q, a(base + this.sr * 0.09)); return this;
  }
}

/* ---------- real distances, from a wave of the phone ---------- */
/* The camera sees how the phone moved but not how far; the motion sensor feels real metres per second squared but drifts.
   Both are turned into the same kind of quick speed (same filters, slow drift taken out), and over a wave of the phone the
   one divided by the other is the size of a metre. Two halves of the wave have to agree before it is believed. */
export class Metre {
  constructor() { this.clear(); }
  clear() { this.a = { t: 0, l: [0, 0, 0], m: [0, 0, 0], v: [0, 0, 0] }; this.p = { t: 0, l: null, m: null, v: [0, 0, 0] }; this.felt = []; this.saw = []; }
  static lp(dt) { return 1 - Math.exp(-dt * 2 * Math.PI * 4); }
  feel(a, t) {                                         // acceleration without gravity, seconds
    const s = this.a, dt = t - s.t; s.t = t; if (!(dt > 0) || dt > 0.2) return; const k = Metre.lp(dt); let n = 0;
    for (let i = 0; i < 3; i++) { s.l[i] += ((a[i] || 0) - s.l[i]) * k; s.m[i] += (s.l[i] - s.m[i]) * k; s.v[i] = (s.v[i] + s.m[i] * dt) * Math.exp(-dt * 2.2); n += s.v[i] ** 2; }
    this.keep(this.felt, t, n);
  }
  see(p, t) {                                          // the camera gives 30 a second, the sensor 60: fill in between, so the filters treat both alike
    const w = this.was; this.was = { p: p.clone(), t }; if (w && t - w.t < 0.2 && t > w.t) { const n = Math.max(1, Math.round((t - w.t) * 60)); for (let i = 1; i < n; i++) this.one(w.p.clone().lerp(p, i / n), w.t + (t - w.t) * i / n); } this.one(p, t);
  }
  one(p, t) {
    const s = this.p, dt = t - s.t, q = [p.x, p.y, p.z]; s.t = t; if (!s.l || !(dt > 0) || dt > 0.2) { s.l = q; s.m = [...q]; s.v = [0, 0, 0]; s.u = [0, 0, 0]; return; } const k = Metre.lp(dt); let n = 0;
    for (let i = 0; i < 3; i++) { s.l[i] += (q[i] - s.l[i]) * k; const was = s.m[i]; s.m[i] += (s.l[i] - was) * k; const u = (s.m[i] - was) / dt; s.v[i] = (s.v[i] + u - s.u[i]) * Math.exp(-dt * 2.2); s.u[i] = u; n += s.v[i] ** 2; }
    this.keep(this.saw, t, n);
  }
  keep(l, t, n) { l.push([t, n]); while (l[0][0] < t - 2.4) l.shift(); }
  value() {
    const end = Math.min(this.felt.at(-1)?.[0] || 0, this.saw.at(-1)?.[0] || 0), from = Math.max(this.felt[0]?.[0] || 1e9, this.saw[0]?.[0] || 1e9); if (end - from < 1.7) return null;
    const mid = (end + from) / 2, rms = (l, a, b) => { const x = l.filter(e => e[0] >= a && e[0] <= b); return x.length > 8 ? Math.sqrt(x.reduce((s, e) => s + e[1], 0) / x.length) : 0; };
    const h = [[from, mid], [mid, end]].map(([a, b]) => [rms(this.felt, a, b), rms(this.saw, a, b)]); if (h.some(([f, v]) => f < 0.22 || v < 1e-4)) return null;
    const [r1, r2] = h.map(([f, v]) => f / v); return Math.abs(r1 - r2) / (r1 + r2) < 0.07 ? (r1 + r2) / 2 : null;
  }
}

/* ---------- how the phone (and the on-screen stick) drives a set camera ---------- */
/* locks: pan, tilt, roll, side, fwd, up. A locked direction stays put whatever the phone or the stick does; side and
   fwd run along the way the camera faced when they were locked, like a laid track.
   gimbal: the camera glides after the hand, with the horizon level and the bob of walking taken out. */
export class Rig {
  constructor(at) { this.gain = 1; this.locks = {}; this.gimbal = false; this.put(at); }
  put(at) { this.p = at.p.clone(); const a = anglesOf(at.q); this.rot = a.rot; this.tilt = a.tilt; this.roll = a.roll; this.last = null; this.off = { tilt: 0, roll: 0 }; this.rail = a.rot; this.soft = null; }
  setLocks(l) { if (!this.locks.side && !this.locks.fwd) this.rail = this.rot; this.locks = { ...l }; }
  setGimbal(on) { this.gimbal = on; this.soft = null; }
  setGain(g) { this.gain = g; }
  move(d) {                                            // a step in the set, less what is locked
    const L = this.locks, f = this.rail * D2R; if (!L.side && !L.fwd) this.rail = this.rot;
    const along = Math.sin(f) * d.x + Math.cos(f) * d.z, side = -Math.cos(f) * d.x + Math.sin(f) * d.z;
    if (L.side || L.fwd) { const a = L.fwd ? 0 : along, s = L.side ? 0 : side; this.p.x += Math.sin(f) * a - Math.cos(f) * s; this.p.z += Math.cos(f) * a + Math.sin(f) * s; } else { this.p.x += d.x; this.p.z += d.z; }
    if (!L.up) this.p.y += d.y;
  }
  /* a new sample from the tracker, taken as a step from the one before; the first one only sets the start */
  track(p, q, dt = 1 / 30) {
    const a = anglesOf(q), L = this.locks, was = this.last; this.last = { p: p.clone(), rot: a.rot }; if (!was) { this.off = { tilt: this.tilt - a.tilt, roll: this.roll - a.roll }; return; }
    this.move(p.clone().sub(was.p).multiplyScalar(this.gain).applyQuaternion(qYaw(this.rot - was.rot)));
    if (!L.pan) this.rot = wrap(this.rot + wrap(a.rot - was.rot));
    const ease = Math.exp(-dt / 0.35);                 // the phone's true tilt is taken over gently, after a start or an unlock
    for (const k of ['tilt', 'roll']) { if (L[k]) this.off[k] = this[k] - a[k]; else { this.off[k] *= ease; this[k] = a[k] + this.off[k]; } }
  }
  slide(side, fwd, up) { const f = this.rot * D2R; this.move(new THREE.Vector3(Math.sin(f) * fwd - Math.cos(f) * side, up, Math.cos(f) * fwd + Math.sin(f) * side)); }
  look(dr, dt) { if (!this.locks.pan) this.rot = wrap(this.rot + dr); if (!this.locks.tilt) this.tilt = clamp(this.tilt + dt, -88, 88); }
  step(dt) {
    if (!this.gimbal) return; const s = this.soft ||= { p: this.p.clone(), v: new THREE.Vector3(), rot: this.rot, vr: 0, tilt: this.tilt, vt: 0, roll: this.roll };
    // a spring with no overshoot, so a move eases in and eases out
    const go = (x, v, to, t) => { const w = 2 / t, e = Math.exp(-w * dt), d = x - to, n = (v + w * d) * dt; return [to + (d + n) * e, (v - w * n) * e]; };
    for (const [k, t] of [['x', 0.4], ['y', 0.8], ['z', 0.4]]) [s.p[k], s.v[k]] = go(s.p[k], s.v[k], this.p[k], t);
    [s.rot, s.vr] = go(s.rot, s.vr, s.rot + wrap(this.rot - s.rot), 0.6); s.rot = wrap(s.rot); [s.tilt, s.vt] = go(s.tilt, s.vt, this.tilt, 0.6); s.roll *= Math.exp(-dt / 0.25);
  }
  pose() { const s = this.gimbal && this.soft; return s ? { p: s.p.clone(), q: lookQ(s.rot, s.tilt, this.locks.roll ? this.roll : s.roll) } : { p: this.p.clone(), q: lookQ(this.rot, this.tilt, this.roll) }; }
}
