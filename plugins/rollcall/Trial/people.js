/* RollCall · by Zoke. The people in a 3D set.
   Holds: body types, poses (as joint angles, so one can blend into another), what they hold, the walking and running cycle, ready-made groups.
   Needs: three.js; props.js (mat, box, labelSprite).
   Gives: BODIES, POSES, HOLDS, HAIR, SKIN, HAIRCOL, GROUPS, person(item), poseOf(name), mixPose(a, b, k), walkPose(phase, speed, from), holdOf(item, pose), setPose(figure, pose). */
import * as THREE from 'three';
import { mat, box, labelSprite } from './props.js';

const D2R = Math.PI / 180;
// sh shoulder width, hp hip width, dp depth, hd head size, all against the plain figure; h the usual height in metres
export const BODIES = {
  man: { name: 'Man', h: 1.77, sh: 1, hp: 1, dp: 1, hd: 1, hair: 'short' },
  woman: { name: 'Woman', h: 1.65, sh: 0.88, hp: 1.06, dp: 0.94, hd: 1, hair: 'long' },
  broad: { name: 'Broad build', h: 1.78, sh: 1.16, hp: 1.3, dp: 1.4, hd: 1.02, hair: 'short' },
  teen: { name: 'Teenager', h: 1.58, sh: 0.86, hp: 0.92, dp: 0.88, hd: 1.08, hair: 'short' },
  child: { name: 'Child', h: 1.15, sh: 0.92, hp: 1.02, dp: 1.08, hd: 1.42, hair: 'short' },
};
export const HAIR = { short: 'Short', long: 'Long', bun: 'Bun', curly: 'Curly', cap: 'Cap', none: 'None' };
export const SKIN = ['#F0D3BC', '#D8B293', '#B98663', '#8D5D3F', '#5C3A28', '#D8C7B4'];
export const HAIRCOL = ['#1E1A18', '#3B2A20', '#6B4A30', '#A77B4B', '#8E8A86', '#8C3B26'];
export const HOLDS = { auto: 'What the pose needs', none: 'Nothing', paper: 'Paper', sign: 'Sign', phone: 'Phone', cup: 'Cup', bag: 'Bag', box: 'Box' };

/* A pose in degrees. Arms: [forward, out, twist, elbow]; legs: [forward, out, knee].
   y: hip height as a share of standing (left out: the feet decide); lean, twist, side: the back; nod, turn: the head; lie: the whole body tipped back. */
const REST = [2, 6, 0, 8], ST = [0, 2, 0];
const POSES_ = {
  stand: { name: 'Standing', R: REST, L: REST },
  relaxed: { name: 'Relaxed', R: [-6, 22, -40, 62], L: REST, rl: [2, 6, 2], ll: [6, 8, 12], side: 3 },
  walk: { name: 'Mid-step', R: [-22, 5, 0, 14], L: [26, 5, 0, 24], rl: [24, 1, 6], ll: [-18, 1, 18], lean: 3 },
  sit: { name: 'Sitting', y: 0.53, R: [28, 6, -8, 52], L: [28, 6, -8, 52], rl: [86, 6, 88], ll: [86, 6, 88] },
  floor: { name: 'Sitting on the floor', y: 0.13, R: [30, 14, -20, 40], L: [30, 14, -20, 40], rl: [82, 26, 96], ll: [82, 26, 96], lean: 12 },
  kneel: { name: 'Kneeling', y: 0.56, R: [24, 6, 0, 40], L: [24, 6, 0, 40], rl: [86, 4, 86], ll: [-2, 4, 86], lean: 6 },
  lie: { name: 'Lying down', lie: 90, y: 0.12, R: [2, 14, 0, 8], L: [2, 14, 0, 8] },
  leanon: { name: 'Leaning on a counter', R: [40, 10, -20, 72], L: [40, 10, -20, 72], rl: [-8, 3, 2], ll: [4, 4, 14], lean: 24, nod: -14 },
  crossed: { name: 'Arms crossed', R: [38, 4, -62, 100], L: [32, 4, -62, 104], ll: [4, 6, 6] },
  hug: { name: 'Hugging', R: [72, 14, -52, 44], L: [56, 14, -52, 50], lean: 9, turn: 26, nod: 6 },
  give: { name: 'Handing something over', R: [58, 2, -6, 26], L: REST, lean: 5, nod: 8, hold: 'paper' },
  sign: { name: 'Holding up a sign', R: [44, 6, -30, 82], L: [44, 6, -30, 82], hold: 'sign' },
  carry: { name: 'Carrying a box', R: [26, 6, -14, 74], L: [26, 6, -14, 74], lean: -4, hold: 'box' },
  look: { name: 'Looking at a phone', R: [34, 4, -26, 96], L: REST, nod: 26, hold: 'phone' },
  call: { name: 'On a call', R: [40, 34, -30, 138], L: REST, turn: 4, nod: 4, hold: 'phone' },
  wave: { name: 'Waving', R: [20, 128, 0, 52], L: REST, nod: -4 },
  point: { name: 'Pointing', R: [84, 10, 0, 4], L: REST },
  cheer: { name: 'Cheering', R: [30, 146, 0, 24], L: [30, 146, 0, 24], nod: -12 },
};
export const POSES = Object.fromEntries(Object.entries(POSES_).map(([k, p]) => [k, p.name]));

/* poses as flat numbers, so blending is one line */
const T = 0.46, S = 0.42, FOOT = 0.04;                 // thigh, shin and sole, in metres on a 1.75 m figure
const hipFor = (rl, ll) => Math.max(...[rl, ll].map(([f, o, k]) => (Math.cos(f * D2R) * T + Math.cos((k - f) * D2R) * S) * Math.cos(o * D2R))) + FOOT;
const cache = {};
export function poseOf(name) {
  if (cache[name]) return cache[name];
  const p = POSES_[name] || POSES_.stand, rl = p.rl || ST, ll = p.ll || ST;
  return cache[name] = [...p.R, ...p.L, ...rl, ...ll, p.y ? p.y * 0.92 : hipFor(rl, ll), p.lean || 0, p.twist || 0, p.side || 0, p.nod || 0, p.turn || 0, p.lie || 0];
}
export const mixPose = (a, b, k) => k <= 0 ? a : k >= 1 ? b : a.map((v, i) => v + (b[i] - v) * k);
/* one stride of walking (or running, past about 2.6 m/s); the arms of someone carrying or hugging stay as they are */
export function walkPose(phase, speed, from) {
  const run = Math.min(1, Math.max(0, (speed - 2.2) / 1.6)), A = Math.min(26, 12 + speed * 10) + run * 16, s = Math.sin(phase), leg = q => { const w = Math.sin(q); return [w * A, 1, 8 + Math.max(0, Math.cos(q)) * (34 + run * 48)]; };
  const rl = leg(phase), ll = leg(phase + Math.PI), arm = k => [k * A * 0.9, 5, 0, 16 + run * 66];
  const busy = from && (from[0] > 24 || from[1] > 40), busyL = from && (from[4] > 24 || from[5] > 40);
  return [...(busy ? from.slice(0, 4) : arm(-s)), ...(busyL ? from.slice(4, 8) : arm(s)), ...rl, ...ll, hipFor(rl, ll), 3 + run * 9, s * 4, 0, 0, 0, 0];
}

/* what someone holds: their own choice, or what the pose needs */
export const holdOf = (it, pose) => !it.hold || it.hold === 'auto' ? POSES_[pose]?.hold || 'none' : it.hold;

/* ---------- the figure ---------- */
const TORSO = [[0, 0], [0.13, 0], [0.155, 0.05], [0.145, 0.2], [0.155, 0.34], [0.182, 0.45], [0.185, 0.5], [0.14, 0.555], [0.06, 0.585], [0, 0.585]];
export function person(it) {
  const D = BODIES[it.body] || BODIES.man, h = it.height || D.h, k = h / 1.75, g = new THREE.Group(), J = {};
  const skin = mat(it.skin || '#D8C7B4', 0.62), cloth = mat(it.color || '#3E4A5C', 0.9), legs = mat(it.legs || '#2A2C30', 0.88), shoe = mat('#1C1C1E', 0.7), hairM = mat(it.haircol || '#2B211C', 0.8);
  const joint = (parent, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
  const put = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const limb = (parent, a, b, len, m) => put(parent, new THREE.CylinderGeometry(a * k, b * k, len * k, 14), m, 0, -len * k / 2, 0);
  const ball = (parent, r, m, x = 0, y = 0, z = 0) => put(parent, new THREE.SphereGeometry(r * k, 18, 12), m, x * k, y * k, z * k);
  J.body = joint(g, 0, 0, 0); J.hips = joint(J.body, 0, 0.92 * k, 0);
  ball(J.hips, 0.13, legs, 0, 0.02, 0).scale.set(1.12 * D.hp, 0.86, 0.86 * D.dp);
  J.spine = joint(J.hips, 0, 0.02 * k, 0);
  const wide = y => D.hp + (D.sh - D.hp) * Math.min(1, y / 0.42);
  const torso = put(J.spine, new THREE.LatheGeometry(TORSO.map(([x, y]) => new THREE.Vector2(x * wide(y) * k, y * k)), 28), cloth); torso.scale.z = 0.66 * D.dp / ((D.sh + D.hp) / 2);
  J.neck = joint(J.spine, 0, 0.57 * k, 0); const nk = put(J.neck, new THREE.CylinderGeometry(0.046 * k, 0.052 * k, 0.11 * k, 14), skin, 0, 0.035 * k, 0); nk.castShadow = false;
  const head = joint(J.neck, 0, 0.18 * k, 0.01 * k); head.scale.setScalar(D.hd); if (D.hd > 1.1) head.position.y += 0.02;
  ball(head, 0.1, skin).scale.set(0.9, 1.14, 1);
  ball(head, 0.022, skin, 0, -0.012, 0.1).scale.set(0.8, 1.3, 1);                              // nose and eyes: which way they look
  for (const sx of [-1, 1]) ball(head, 0.011, shoe, sx * 0.034, 0.016, 0.088);
  hair(head, it.hair || D.hair);
  function hair(o, style) {
    if (style === 'none') return;
    const cover = (r, from, m) => { const c = put(o, new THREE.SphereGeometry(r * k, 26, 16, 0, Math.PI * 2, 0, from), m || hairM); c.scale.set(0.93, 1.14, 1.03); c.rotation.x = -0.36; c.position.set(0, 0.006 * k, -0.006 * k); return c; };
    if (style === 'cap') { cover(0.108, 1.35, cloth); const b = put(o, new THREE.CylinderGeometry(0.085 * k, 0.085 * k, 0.01 * k, 24, 1, false, -Math.PI / 2, Math.PI), cloth, 0, 0.045 * k, 0.07 * k); b.rotation.x = 0.12; return; }
    cover(style === 'curly' ? 0.122 : 0.108, style === 'curly' ? 1.75 : 1.55);
    if (style === 'bun') ball(o, 0.045, hairM, 0, 0.08, -0.105);
    if (style === 'long') { const b = put(o, new THREE.CapsuleGeometry(0.078 * k, 0.15 * k, 6, 18), hairM, 0, -0.07 * k, -0.045 * k); b.scale.z = 0.62; }
    if (style === 'curly') for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; ball(o, 0.045, hairM, Math.sin(a) * 0.085, 0.035 + Math.cos(i * 2.4) * 0.03, -0.045 + Math.cos(a) * 0.05); }
  }
  for (const [side, sx] of [['R', -1], ['L', 1]]) {      // facing +z, their right hand is at -x
    const sh = J['sh' + side] = joint(J.spine, sx * 0.188 * D.sh * k, 0.5 * k, 0); ball(sh, 0.058, cloth);
    limb(sh, 0.05, 0.04, 0.29, cloth);
    const el = J['el' + side] = joint(sh, 0, -0.29 * k, 0); ball(el, 0.041, cloth); limb(el, 0.04, 0.031, 0.25, cloth);
    const hand = J['hand' + side] = joint(el, 0, -0.27 * k, 0); ball(hand, 0.038, skin, 0, -0.02, 0).scale.set(0.72, 1.35, 1);
    const hp = J['hp' + side] = joint(J.hips, sx * 0.088 * D.hp * k, 0, 0); limb(hp, 0.082 * Math.sqrt(D.hp * D.dp), 0.058, T, legs);
    const kn = J['kn' + side] = joint(hp, 0, -T * k, 0); ball(kn, 0.058, legs); limb(kn, 0.056, 0.04, S - 0.02, legs);
    const ft = J['ft' + side] = joint(kn, 0, -S * k, 0); put(ft, box(0.088 * k, 0.062 * k, 0.25 * k, shoe, 0, 0, 0, 0.02).geometry, shoe, 0, -0.008 * k, 0.055 * k);
  }
  J.sx = { R: -1, L: 1 }; J.k = k; g.userData.J = J;
  const hold = g.userData.hold = holdOf(it, it.pose); if (hold !== 'none') held(J, hold, k);
  J.lab = labelSprite(it.name || 'Person'); g.add(J.lab);
  setPose(g, poseOf(it.pose)); return g;
}
function held(J, kind, k) {
  const paper = mat('#F2F0EA', 0.9), dark = mat('#141416', 0.35), card = mat('#C49A6C', 0.95);
  const at = (o, m, x, y, z, rx = 0, rz = 0) => { m.position.set(x * k, y * k, z * k); m.rotation.set(rx, 0, rz); o.add(m); return m; };
  if (kind === 'paper') at(J.handR, box(0.21, 0.002, 0.297, paper, 0, 0, 0, 0), 0, -0.1, 0.03, 1.35);
  if (kind === 'phone') at(J.handR, box(0.072, 0.15, 0.009, dark, 0, 0, 0, 0.004), 0, -0.07, 0.025);
  if (kind === 'cup') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.1, 20), paper); c.castShadow = true; at(J.handR, c, 0, -0.035, 0.05, Math.PI / 2); }
  if (kind === 'bag') { at(J.handR, box(0.12, 0.3, 0.34, mat('#7A4B33', 0.8), 0, 0, 0, 0.03), 0, -0.29, 0); const r = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 24, Math.PI), dark); at(J.handR, r, 0, -0.14, 0).rotation.y = Math.PI / 2; }
  if (kind === 'sign') { at(J.spine, box(0.62, 0.42, 0.012, card, 0, 0, 0, 0), 0, 0.4, 0.4); }
  if (kind === 'box') at(J.spine, box(0.42, 0.3, 0.32, card, 0, 0, 0, 0.008), 0, 0.2, 0.36);
}
export function setPose(g, p) {
  const J = g.userData.J, k = J.k, r = v => v * D2R;
  J.hips.position.y = p[14] * k; J.body.rotation.x = -r(p[20]); J.body.position.y = 0;
  J.spine.rotation.set(r(p[15]), r(p[16]), r(p[17])); J.neck.rotation.set(r(p[18]), r(p[19]), 0);
  for (const [side, a, l] of [['R', 0, 8], ['L', 4, 11]]) {
    const s = J.sx[side];
    J['sh' + side].rotation.set(-r(p[a]), r(p[a + 2]) * s, r(p[a + 1]) * s, 'XZY'); J['el' + side].rotation.x = -r(p[a + 3]);
    J['hp' + side].rotation.set(-r(p[l]), 0, r(p[l + 1]) * s); J['kn' + side].rotation.x = r(p[l + 2]);
    J['ft' + side].rotation.x = p[20] > 45 ? 0 : r(p[l] - p[l + 2]) * (p[14] > 0.2 ? 1 : 0.4);
  }
  if (p[20] > 1) { const q = p[20] / 90; J.hips.position.y = p[14] * k * (1 - q) + 0.02 * q; J.body.position.y = 0.12 * q * k; J.body.position.z = 0.4 * q * k; } else J.body.position.z = 0;
  J.lab.position.y = (p[20] > 45 ? 0.5 : p[14] * k + 1.03 * k);
}

/* people who belong together: [body, pose, x, z, turn, more] */
export const GROUPS = {
  hugpair: { name: 'Two people hugging', of: [['woman', 'hug', 0, -0.17, 0], ['man', 'hug', 0, 0.17, 180]] },
  givepair: { name: 'Handing something over', of: [['man', 'give', 0, -0.52, 0], ['woman', 'give', 0, 0.52, 180, { hold: 'none' }]] },
  talkpair: { name: 'Two people talking', of: [['man', 'crossed', -0.5, 0, 75], ['woman', 'relaxed', 0.5, 0, -75]] },
  crowd: { name: 'Small crowd', of: [['man', 'relaxed', -1.1, 0.2, 8], ['woman', 'crossed', -0.5, -0.4, -6], ['broad', 'stand', 0.15, 0.1, 12], ['woman', 'sign', 0.8, -0.3, 0], ['teen', 'look', 1.35, 0.35, -20], ['child', 'cheer', -0.4, 0.75, 4]] },
};
export const COATS = ['#3E4A5C', '#A24936', '#D9B26F', '#3E5641', '#E3DCCF', '#7A3B5C', '#6B7A8F', '#2E2E30'];
