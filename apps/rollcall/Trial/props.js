/* RollCall · by Zoke. Everything that can stand in a 3D set, and the surfaces under it.
   Holds: the floor and ground surfaces, furniture and outdoor props with their variants, the shared library of added props (made by Claude from a recipe, or loaded from a 3D file), and the mesh helpers they share.
   Needs: three.js in vendor/three; core.js (S, uid, save); sync.js (RC.kv for the device's copy of a 3D file).
   Gives: FLOORS, FURN, floorMaterial(), furniture(), addedProp(), library(), libById(), variantsOf(), onModel(), free(), freeShared(), and the helpers mat, box, cyl, labelSprite, METAL, SWATCH. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
export const SWATCH = ['#6B7A8F', '#A24936', '#D9B26F', '#3E5641', '#2E2E30', '#E3DCCF', '#8C6A4F', '#B7B9BC'];
export const FRAMES = ['#7A5A40', '#B98B5E', '#4A3222', '#D8BE98', '#2A2B2E', '#A9ABB0', '#F1EEE8', '#B08D4A'];
/* the same seed always gives the same numbers, so boards, books and leaves stay put when something is redrawn */
export function seeded(str) { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- surfaces: each is drawn once in light greys, then tinted with the chosen colour ---------- */
const TEX = new Map();
function tex(key, draw, size = 1024) {
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size, seeded(key));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; TEX.set(key, t); return t;
}
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
const speck = (g, s, r, n, size, a) => { for (let i = 0; i < n; i++) { g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${r() * a})` : `rgba(0,0,0,${r() * a})`; const z = size * (0.5 + r()); g.fillRect(r() * s, r() * s, z, z); } };
function blotch(g, s, r, n, a, rad = 0.2) { for (let i = 0; i < n; i++) { const x = r() * s, y = r() * s, R = s * rad * (0.5 + r()), v = r() > 0.5 ? 255 : 0; for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { if (x + dx + R < 0 || x + dx - R > s || y + dy + R < 0 || y + dy - R > s) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); q.addColorStop(0, grey(v, a)); q.addColorStop(1, grey(v, 0)); g.fillStyle = q; g.fillRect(x + dx - R, y + dy - R, R * 2, R * 2); } } }
function plank(g, x, y, w, h, r, vary = 40, grain = 0.1) {   // one board: its own shade, grain along its length, a dark edge
  const v = 240 - r() * vary; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = `rgb(${v},${v - 4},${v - 9})`; g.fillRect(x, y, w, h);
  const along = w >= h, n = Math.round((along ? h : w) / 3.2);
  for (let i = 0; i < n; i++) { const p = r() * (along ? h : w), L = along ? w : h, wob = 2 + r() * 4; g.strokeStyle = `rgba(50,28,10,${r() * grain})`; g.lineWidth = 0.6 + r() * 1.3; g.beginPath(); if (along) { g.moveTo(x, y + p); g.bezierCurveTo(x + L * .3, y + p + wob, x + L * .7, y + p - wob, x + L, y + p); } else { g.moveTo(x + p, y); g.bezierCurveTo(x + p + wob, y + L * .3, x + p - wob, y + L * .7, x + p, y + L); } g.stroke(); }
  g.strokeStyle = 'rgba(20,10,4,.5)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); g.restore();
}
const DRAW = {
  wood: (vary, grain) => (g, s, r) => { const rows = 16, h = s / rows; for (let i = 0; i < rows; i++) { const o = r() * s, n = 2; for (let k = 0; k < n; k++) { const x = (o + k * s / n) % s; const id = 'p' + i + '_' + k; plank(g, x, i * h, s / n, h, seeded(id), vary, grain); if (x + s / n > s) plank(g, x - s, i * h, s / n, h, seeded(id), vary, grain); } } },
  herring: (g, s, r) => { const n = 4, W = s / (n * 2); for (let k = 0; k < n * 2; k++) for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { const q = seeded('h' + k), q2 = seeded('v' + k); plank(g, k * W + ox, k * W + oy, n * W, W, q, 46); plank(g, (k - 1) * W + ox, k * W + oy, W, n * W, q2, 46); } },
  parquet: (g, s, r) => { const n = 4, q = s / n, k = 5; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let m = 0; m < k; m++) (i + j) % 2 ? plank(g, i * q, j * q + m * q / k, q, q / k, r, 42) : plank(g, i * q + m * q / k, j * q, q / k, q, r, 42); },
  plain: (v, sp, bl) => (g, s, r) => { g.fillStyle = grey(v); g.fillRect(0, 0, s, s); blotch(g, s, r, 26, bl); speck(g, s, r, 26000, 2, sp); },
  tiles: (n, vary, line, check) => (g, s, r) => { const q = s / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = check && (i + j) % 2 ? 46 : 244 - r() * vary; g.fillStyle = grey(v); g.fillRect(i * q, j * q, q, q); } blotch(g, s, r, 14, 0.05); speck(g, s, r, 6000, 2, 0.05); g.strokeStyle = line; g.lineWidth = s / 220; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * q, 0); g.lineTo(i * q, s); g.moveTo(0, i * q); g.lineTo(s, i * q); g.stroke(); } },
  marble: (g, s, r) => { g.fillStyle = grey(244); g.fillRect(0, 0, s, s); blotch(g, s, r, 20, 0.06); for (let i = 0; i < 16; i++) { let x = r() * s, y = r() * s, a = r() * TAU; g.strokeStyle = grey(90, 0.1 + r() * 0.22); g.lineWidth = 0.8 + r() * 3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 34; y += Math.sin(a) * 34; g.lineTo(x, y); } g.stroke(); } g.strokeStyle = grey(120, 0.5); g.lineWidth = 2; g.strokeRect(0, 0, s, s); g.strokeRect(s / 2, 0, 0, s); g.strokeRect(0, s / 2, s, 0); },
  grass: (g, s, r) => { g.fillStyle = grey(168); g.fillRect(0, 0, s, s); blotch(g, s, r, 40, 0.1, 0.14); for (let i = 0; i < 34000; i++) { const x = r() * s, y = r() * s, v = 110 + r() * 145; g.strokeStyle = `rgba(${v},${v},${v * 0.82},.5)`; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 9, y - 3 - r() * 10); g.stroke(); } },
  stones: (n, gap) => (g, s, r) => { g.fillStyle = grey(gap); g.fillRect(0, 0, s, s); const q = s / n; for (let i = -1; i <= n; i++) for (let j = 0; j < n; j++) { const v = 175 + seeded('st' + ((i + n) % n) + '_' + j)() * 70; g.fillStyle = grey(v); g.beginPath(); g.roundRect(i * q + (j % 2) * q / 2 + q * .05, j * q + q * .05, q * .9, q * .9, q * .22); g.fill(); } speck(g, s, r, 14000, 2, 0.12); },
  gravel: (g, s, r) => { g.fillStyle = grey(120); g.fillRect(0, 0, s, s); for (let i = 0; i < 15000; i++) { g.fillStyle = grey(130 + r() * 120); g.beginPath(); g.ellipse(r() * s, r() * s, 3 + r() * 5, 2 + r() * 4, r() * 3, 0, TAU); g.fill(); } },
  brick: (g, s, r) => { g.fillStyle = grey(225); g.fillRect(0, 0, s, s); const rows = 16, h = s / rows, w = s / 5; for (let j = 0; j < rows; j++) for (let i = -1; i <= 5; i++) { const v = 195 + seeded('b' + ((i + 5) % 5) + '_' + j)() * 58; g.fillStyle = `rgb(${v},${v * .96},${v * .93})`; g.fillRect(i * w + (j % 2) * w / 2 + 3, j * h + 3, w - 6, h - 6); } speck(g, s, r, 16000, 2, 0.12); },
  grain: (g, s, r) => plank(g, -4, -4, s + 8, s + 8, r, 10, 0.16),
};
/* m = metres one drawing covers; bump = relief; tones = ready colours */
const WOODS = [['#B5835A', 'Oak'], ['#7B4A2D', 'Walnut'], ['#D9B98C', 'Pine'], ['#4A2F22', 'Dark stain'], ['#9A4E32', 'Cherry'], ['#CFC4B4', 'Whitewashed'], ['#85817B', 'Weathered grey']];
export const FLOORS = {
  wood: { name: 'Wood boards', draw: DRAW.wood(44, 0.11), m: 2.4, rough: 0.5, bump: 0.6, tones: WOODS },
  herring: { name: 'Herringbone wood', draw: DRAW.herring, m: 0.96, rough: 0.45, bump: 0.5, tones: WOODS },
  parquet: { name: 'Parquet squares', draw: DRAW.parquet, m: 1.6, rough: 0.45, bump: 0.5, tones: WOODS },
  painted: { name: 'Painted boards', draw: DRAW.wood(8, 0.03), m: 2.4, rough: 0.4, bump: 0.6, tones: [['#E9E6DF', 'White'], ['#5E6B73', 'Slate'], ['#3B4A3F', 'Green'], ['#2A2A2C', 'Black'], ['#8FA3AD', 'Pale blue']] },
  concrete: { name: 'Concrete', draw: DRAW.plain(215, 0.1, 0.03), m: 4, rough: 0.8, bump: 0.2, tones: [['#A09C96', 'Grey'], ['#6C6A68', 'Dark'], ['#C9C4BB', 'Light'], ['#A88F7A', 'Warm']] },
  tile: { name: 'Tiles', draw: DRAW.tiles(4, 14, 'rgba(90,84,76,.8)'), m: 1.6, rough: 0.28, bump: 0.5, tones: [['#E2DDD3', 'Cream'], ['#B96F4C', 'Terracotta'], ['#5C6468', 'Slate'], ['#AFC3BF', 'Sea green'], ['#F2F1EE', 'White']] },
  checker: { name: 'Chequered tiles', draw: DRAW.tiles(4, 8, 'rgba(90,84,76,.6)', true), m: 1.6, rough: 0.22, bump: 0.3, tones: [['#F0ECE3', 'Black and cream'], ['#C9574A', 'Black and red'], ['#9DB8A6', 'Black and green']] },
  marble: { name: 'Marble', draw: DRAW.marble, m: 2, rough: 0.14, bump: 0, tones: [['#F2EFEA', 'White'], ['#3A3B3F', 'Black'], ['#CDBBA3', 'Beige'], ['#7F9486', 'Green']] },
  carpet: { name: 'Carpet', draw: DRAW.plain(200, 0.22, 0.012), m: 1.2, rough: 1, bump: 1, tones: [['#6E7686', 'Blue grey'], ['#8A4038', 'Red'], ['#B7A98F', 'Sand'], ['#3F4B42', 'Green'], ['#2F2F33', 'Charcoal']] },
  grass: { out: true, name: 'Grass', draw: DRAW.grass, m: 3, rough: 1, bump: 1.5, tones: [['#6E9248', 'Summer'], ['#4F7A3A', 'Lush'], ['#A79A55', 'Dry']] },
  asphalt: { out: true, name: 'Road', draw: DRAW.plain(190, 0.3, 0.07), m: 3, rough: 0.92, bump: 0.8, tones: [['#56575A', 'Worn'], ['#333438', 'New'], ['#77736D', 'Dusty']] },
  paving: { out: true, name: 'Paving slabs', draw: DRAW.tiles(4, 34, 'rgba(60,56,50,.75)'), m: 2.4, rough: 0.85, bump: 0.8, tones: [['#A8A297', 'Stone'], ['#7C7B7A', 'Grey'], ['#B58D72', 'Red clay']] },
  cobble: { out: true, name: 'Cobbles', draw: DRAW.stones(12, 70), m: 1.8, rough: 0.75, bump: 2, tones: [['#8C8984', 'Grey'], ['#6A5F58', 'Brown'], ['#A79B88', 'Sand']] },
  gravel: { out: true, name: 'Gravel', draw: DRAW.gravel, m: 2, rough: 1, bump: 2, tones: [['#A69D8F', 'Pale'], ['#77756F', 'Grey'], ['#B39468', 'Gold']] },
  sand: { out: true, name: 'Sand', draw: DRAW.plain(225, 0.14, 0.1), m: 3, rough: 1, bump: 0.8, tones: [['#DCC08E', 'Beach'], ['#C28F5C', 'Desert'], ['#EDE0C4', 'White']] },
  dirt: { out: true, name: 'Earth', draw: DRAW.plain(185, 0.3, 0.16), m: 3, rough: 1, bump: 1.5, tones: [['#7D5F43', 'Brown'], ['#9C5B3B', 'Red'], ['#4B3B2E', 'Wet']] },
};
export const floorColor = (kind, c) => c || (FLOORS[kind] || FLOORS.wood).tones[0][0];
export function floorMaterial(kind, color, w, d) {
  const k = FLOORS[kind] ? kind : 'wood', F = FLOORS[k], t = tex('floor:' + k, F.draw); t.repeat.set(w / F.m, d / F.m);
  return new THREE.MeshStandardMaterial({ map: t, color: floorColor(k, color), bumpMap: F.bump ? t : null, bumpScale: F.bump, roughness: F.rough, envMapIntensity: 0.4 });
}

/* ---------- materials and simple shapes ---------- */
const MATS = new Map();
const keep = (k, make) => { if (!MATS.has(k)) { const m = make(); m.userData.shared = true; MATS.set(k, m); } return MATS.get(k); };
/* give back the graphics memory of something taken off the set; what is shared (kept materials, a 3D file's own shapes) stays */
export function free(o) {
  o.traverse(x => { if (x.geometry && !x.isSprite && !x.geometry.userData.shared) x.geometry.dispose(); if (x.isLight || x.isInstancedMesh) x.dispose?.();
    for (const m of [x.material].flat()) if (m && !m.userData.shared) { if (m.map?.userData.own) m.map.dispose(); m.dispose(); } });
}
/* a set was closed: let go of its graphics card copies of the shared things too (they are sent again when the next set opens) */
export function freeShared() { for (const m of MATS.values()) m.dispose(); for (const t of TEX.values()) t.dispose(); leafGeo.dispose(); for (const r of MODELS.values()) r.scene?.traverse(x => { x.geometry?.dispose(); for (const m of [x.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }); }
export function mat(color, rough = 0.85, metal = 0, opts = {}) { return keep(color + rough + metal + JSON.stringify(opts), () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: metal > 0.3 ? 0.9 : 0.28, ...opts })); }
function woodMat(color, rough = 0.55) { return keep('wood' + color + rough, () => new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.3, map: tex('grain', DRAW.grain, 512) })); }
const brickMat = color => keep('brick' + color, () => { const t = tex('brick', DRAW.brick); return new THREE.MeshStandardMaterial({ color, map: t, bumpMap: t, bumpScale: 1.5, roughness: 0.95, envMapIntensity: 0.2 }); });
const glass = () => mat('#2B3A44', 0.06, 0.1, { transparent: true, opacity: 0.62, envMapIntensity: 1.4 });
const clear = () => mat('#CFE0E2', 0.05, 0, { transparent: true, opacity: 0.3, envMapIntensity: 1.6 });
const glow = (color, k) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k });
export const METAL = '#2A2B2E'; const STONE = '#D6D1C8';
const steel = (c = METAL) => mat(c, 0.35, 0.75);
export function box(w, h, d, m, x = 0, y = 0, z = 0, r = 0.02) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)) : new THREE.BoxGeometry(w, h, d);
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o;
}
export function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 28) { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; }
const ball = (r, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const turn = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
function wallBox(w, h, d, m, x, y, z) {                  // a box whose texture is laid out in metres (one drawing = 1.2 m)
  const o = box(w, h, d, m, x, y, z, 0), uv = o.geometry.attributes.uv, n = o.geometry.attributes.normal;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.abs(n.getX(i)) > 0.5 ? d : w) / 1.2, uv.getY(i) * (Math.abs(n.getY(i)) > 0.5 ? d : h) / 1.2);
  return o;
}
function tube(pts, r, m, seg = 40) { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 10), m); o.castShadow = o.receiveShadow = true; return o; }
function legs(g, w, d, h, m, inset = 0.06, t = 0.045, splay = 0) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = splay ? cyl(t * 0.55, t * 0.32, h, m, 0, 0, 0, 12) : box(t, h, t, m, 0, 0, 0, 0.008); l.position.set(sx * (w / 2 - inset + splay * h / 2), h / 2, sz * (d / 2 - inset + splay * h / 2)); l.rotation.set(sz * -splay, 0, sx * splay); g.add(l); } }
/* leaves scattered over soft round clumps: [x, y, z, radius] */
const leafGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, -1); s.quadraticCurveTo(0.62, -0.1, 0, 1); s.quadraticCurveTo(-0.62, -0.1, 0, -1); const g = new THREE.ShapeGeometry(s, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.5); g.computeVertexNormals(); g.userData.shared = true; return g; })();
function leaves(g, clumps, per, size, color, r) {
  const m = new THREE.InstancedMesh(leafGeo, mat('#FFFFFF', 0.7, 0, { side: THREE.DoubleSide }), clumps.length * (per = Math.round(per * 1.5))), o = new THREE.Object3D(), c = new THREE.Color(); let i = 0;
  for (const [cx, cy, cz, R] of clumps) for (let k = 0; k < per; k++) {
    const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), rad = R * (0.76 + r() * 0.3); o.position.set(cx + q * Math.cos(a) * rad, cy + u * rad * 0.86, cz + q * Math.sin(a) * rad);
    o.rotation.set(r() * TAU, r() * TAU, r() * TAU); const s = size * (0.7 + r() * 0.6); o.scale.set(s, s, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    c.set(color).offsetHSL((r() - 0.5) * 0.04, 0, (u * 0.07) + (r() - 0.5) * 0.1); m.setColorAt(i, c); i++;
  }
  m.castShadow = m.receiveShadow = true; g.add(m);
  const core = mat(new THREE.Color(color).offsetHSL(0, 0, -0.04).getStyle(), 1); for (const [x, y, z, R] of clumps) { const b = ball(R * 0.8, core, x, y, z); b.scale.y = 0.86; g.add(b); }
}

/* ---------- furniture and outdoor props ----------
   v = variants, the first is the one that is added; frame: true = it has a second colour for its legs or frame */
export const FURN = {
  sofa: { name: 'Sofa', color: '#6B7A8F', icon: 'sofa', frame: '#7A5A40', v: { two: 'Two-seater', three: 'Three-seater', corner: 'Corner', mid: 'Wooden legs', chester: 'Buttoned leather' } },
  armchair: { name: 'Armchair', color: '#A24936', icon: 'sofa', frame: '#7A5A40', v: { classic: 'Classic', wing: 'Wingback', tub: 'Tub', mid: 'Wooden frame' } },
  chair: { name: 'Chair', color: '#8C6A4F', icon: 'chair', frame: '#7A5A40', v: { wood: 'Wooden', bistro: 'Bistro', office: 'Office', stool: 'Bar stool', folding: 'Folding' } },
  table: { name: 'Dining table', color: '#8C6A4F', icon: 'table', frame: '#7A5A40', v: { rect: 'Rectangular', round: 'Round', long: 'Long', trestle: 'Trestle' } },
  cafetable: { name: 'Café table', color: '#D6D1C8', icon: 'table', frame: '#2A2B2E', v: { round: 'Round', square: 'Square', high: 'Tall bar table' } },
  coffeetable: { name: 'Coffee table', color: '#8C6A4F', icon: 'table', frame: '#7A5A40', v: { rect: 'Rectangular', round: 'Round', glass: 'Glass', chest: 'Trunk' } },
  desk: { name: 'Desk', color: '#D9B26F', icon: 'table', frame: '#2A2B2E', v: { panel: 'Panel sides', drawers: 'With drawers', steel: 'Steel legs' } },
  counter: { name: 'Counter', color: '#3E5641', icon: 'counter', frame: '#D6D1C8', v: { stone: 'Stone top', slat: 'Wood slats', display: 'Glass display' } },
  shelf: { name: 'Shelf', color: '#8C6A4F', icon: 'shelf', frame: '#2A2B2E', v: { books: 'Bookcase', empty: 'Empty', rack: 'Metal rack', low: 'Low unit' } },
  bed: { name: 'Bed', color: '#B7B9BC', icon: 'bed', frame: '#7A5A40', v: { double: 'Double', single: 'Single', platform: 'Low platform', metal: 'Metal frame' } },
  plant: { name: 'Plant', color: '#4F7345', icon: 'plant', frame: '#B5643E', v: { bushy: 'Bushy', snake: 'Tall leaves', palm: 'Indoor palm', small: 'Small pot' } },
  rug: { name: 'Rug', color: '#A24936', icon: 'rug', frame: '#E3DCCF', v: { border: 'Bordered', round: 'Round', stripe: 'Striped', runner: 'Runner' } },
  tree: { out: true, name: 'Tree', color: '#56793D', icon: 'plant', frame: '#6A503A', v: { round: 'Leafy', pine: 'Pine', palm: 'Palm', bare: 'Bare' } },
  bush: { out: true, name: 'Bush', color: '#4E7140', icon: 'plant', v: { round: 'Round', hedge: 'Hedge', flower: 'Flowering' } },
  bench: { out: true, name: 'Bench', color: '#8C6A4F', icon: 'table', frame: '#2A2B2E', v: { park: 'Park', stone: 'Stone', picnic: 'Picnic table' } },
  streetlamp: { out: true, name: 'Street lamp', color: '#2A2B2E', icon: 'light', lit: true, v: { classic: 'Lantern', modern: 'Modern', bulbs: 'String lights' } },
  car: { out: true, name: 'Car', color: '#A24936', icon: 'car', lit: true, v: { saloon: 'Saloon', hatch: 'Hatchback', suv: 'SUV', van: 'Van' } },
  fence: { out: true, name: 'Fence', color: '#F1EEE8', icon: 'shelf', v: { picket: 'Picket', rail: 'Rails', brick: 'Low brick wall', mesh: 'Wire mesh' } },
  building: { out: true, name: 'Building front', color: '#B5674C', icon: 'room', frame: '#2F4A45', lit: true, v: { shop: 'Shop', house: 'House', flats: 'Flats', wall: 'Blank wall' } },
};
export const variantKey = it => { const v = FURN[it.type]?.v || {}; return v[it.v] ? it.v : Object.keys(v)[0]; };

export function furniture(it, env = {}) {
  const g = new THREE.Group(), F = FURN[it.type]; if (!F) return g;
  const v = variantKey(it), c = it.color || F.color, fc = it.frame || F.frame || METAL, r = seeded(it.id || it.type), lit = it.lit === 'on' || (it.lit !== 'off' && env.dark);
  const fab = mat(c, 0.95), top = woodMat(c, 0.5), frame = new THREE.Color(fc), dark = frame.getHSL({}).s < 0.12, fr = dark ? steel(fc) : woodMat(fc);
  const cushion = (w, h, d, x, y, z, m = fab, rr = 0.06) => g.add(box(w, h, d, m, x, y, z, rr));
  switch (it.type) {
    case 'sofa': case 'armchair': {
      if (v === 'tub') { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.4, 0.62, 40, 1, false, 0, TAU), fab); s.position.y = 0.36; s.castShadow = s.receiveShadow = true;
        const back = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.1, 16, 40, Math.PI * 1.15), fab); back.rotation.set(Math.PI / 2, 0, Math.PI * 0.925); back.scale.z = 2.6; back.position.y = 0.58; back.castShadow = true; s.scale.y = 0.6; s.position.y = 0.26; const seat = cyl(0.33, 0.33, 0.12, fab, 0, 0.5, 0.03); g.add(s, back, seat); legs(g, 0.6, 0.6, 0.08, fr, 0.05, 0.05); break; }
      const W = it.type === 'armchair' ? 0.9 : v === 'three' ? 2.5 : v === 'corner' ? 2.6 : 2.0, n = it.type === 'armchair' ? 1 : v === 'three' || v === 'corner' ? 3 : 2, mid = v === 'mid', base = mid ? 0.36 : 0.25;
      const fm = v === 'chester' ? mat(c, 0.38, 0, { envMapIntensity: 0.7 }) : fab, aw = mid ? 0.07 : 0.2, in0 = W - aw * 2;
      if (mid) { g.add(box(W, 0.05, 0.8, fr, 0, 0.27, 0, 0.01)); for (const s of [-1, 1]) g.add(box(0.05, 0.04, 0.82, fr, s * (W / 2 - 0.03), 0.6, 0, 0.015), box(0.045, 0.34, 0.05, fr, s * (W / 2 - 0.03), 0.43, 0.34, 0.01)); legs(g, W, 0.8, 0.27, fr, 0.08, 0.06, 0.12); }
      else { cushion(W, 0.3, 0.9, 0, 0.23, 0, fm); legs(g, W - 0.1, 0.82, 0.08, fr, 0.04, 0.05); }
      if (v === 'chester') { for (const s of [-1, 1]) { const a = cyl(0.14, 0.14, 0.88, fm, s * (W / 2 - 0.12), 0.64, 0.01); g.add(turn(a, Math.PI / 2)); cushion(0.2, 0.44, 0.88, s * (W / 2 - 0.12), 0.42, 0, fm); } g.add(turn(cyl(0.14, 0.14, W - 0.06, fm, 0, 0.7, -0.35), 0, 0, Math.PI / 2)); cushion(W - 0.3, 0.46, 0.2, 0, 0.5, -0.34, fm); const btn = mat(new THREE.Color(c).multiplyScalar(0.55).getStyle(), 0.4); for (let y = 0; y < 2; y++) for (let i = 0; i < Math.round(in0 / 0.2); i++) g.add(ball(0.013, btn, -in0 / 2 + 0.1 + i * 0.2 + (y % 2) * 0.1 - 0.05, 0.6 + y * 0.12, -0.23)); }
      else { const bh = v === 'wing' ? 0.85 : 0.5; for (let i = 0; i < n; i++) { const w = in0 / n; const b = box(w - 0.015, bh, 0.18, fm, -in0 / 2 + w * (i + 0.5), base + 0.22 + bh / 2 - 0.02, -0.3, 0.07); b.rotation.x = -0.1; g.add(b); } if (!mid) { cushion(W, v === 'wing' ? 0.95 : 0.52, 0.12, 0, v === 'wing' ? 0.72 : 0.52, -0.41, fm, 0.05); for (const s of [-1, 1]) cushion(aw, 0.4, 0.9, s * (W / 2 - aw / 2), 0.43, 0, fm, 0.08); } if (v === 'wing') for (const s of [-1, 1]) cushion(0.1, 0.62, 0.34, s * (W / 2 - 0.07), 0.9, -0.24, fm, 0.05); }
      for (let i = 0; i < n; i++) { const w = in0 / n; cushion(w - 0.012, 0.15, 0.7, -in0 / 2 + w * (i + 0.5), base + 0.2, 0.08, fm, 0.055); }
      if (v === 'corner') { cushion(0.9, 0.3, 0.9, W / 2 - 0.45, 0.23, 0.88, fm); cushion(0.68, 0.15, 0.96, W / 2 - 0.55, 0.45, 0.83, fm, 0.055); cushion(0.2, 0.4, 0.9, W / 2 - 0.1, 0.43, 0.88, fm, 0.08); }
      if (it.type === 'sofa' && v !== 'chester') for (const s of [-1, 1]) { const p = box(0.4, 0.4, 0.12, mat(new THREE.Color(c).offsetHSL(0.02, 0, s * 0.1).getStyle(), 0.95), s * (in0 / 2 - 0.22), base + 0.47, -0.1, 0.06); g.add(turn(p, -0.25, 0, s * 0.12)); }
      break; }
    case 'chair':
      if (v === 'wood') { g.add(box(0.45, 0.035, 0.44, top, 0, 0.45, 0, 0.015), box(0.42, 0.09, 0.025, top, 0, 0.87, -0.235, 0.012), box(0.4, 0.05, 0.02, top, 0, 0.7, -0.222, 0.01)); for (const s of [-1, 1]) g.add(turn(box(0.036, 0.94, 0.036, fr, s * 0.2, 0.455, -0.215, 0.01), -0.04), box(0.036, 0.44, 0.036, fr, s * 0.2, 0.22, 0.19, 0.01), box(0.02, 0.03, 0.38, fr, s * 0.2, 0.2, -0.01, 0)); for (let i = -1; i <= 1; i++) g.add(box(0.022, 0.16, 0.014, fr, i * 0.1, 0.785, -0.228, 0)); }
      else if (v === 'bistro') { g.add(cyl(0.21, 0.21, 0.03, top, 0, 0.46), tube([[-0.19, 0.46, -0.1], [-0.21, 0.75, -0.18], [-0.12, 0.92, -0.22], [0.12, 0.92, -0.22], [0.21, 0.75, -0.18], [0.19, 0.46, -0.1]], 0.014, fr), tube([[-0.12, 0.46, -0.17], [-0.12, 0.7, -0.2], [0, 0.82, -0.215], [0.12, 0.7, -0.2], [0.12, 0.46, -0.17]], 0.011, fr)); legs(g, 0.36, 0.36, 0.45, fr, 0.03, 0.034, 0.12); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.009, 8, 32), fr); ring.rotation.x = Math.PI / 2; ring.position.y = 0.24; g.add(ring); }
      else if (v === 'office') { const s = steel(); g.add(box(0.5, 0.09, 0.48, fab, 0, 0.48, 0, 0.04), turn(box(0.46, 0.56, 0.07, fab, 0, 0.88, -0.24, 0.035), -0.1), cyl(0.028, 0.028, 0.34, s, 0, 0.27), box(0.05, 0.4, 0.02, s, 0, 0.6, -0.27)); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; g.add(turn(box(0.28, 0.03, 0.045, s, Math.cos(a) * 0.14, 0.09, -Math.sin(a) * 0.14, 0.01), 0, a, 0), ball(0.032, s, Math.cos(a) * 0.28, 0.035, -Math.sin(a) * 0.28)); } for (const q of [-1, 1]) g.add(box(0.05, 0.03, 0.26, s, q * 0.28, 0.68, 0, 0.012), box(0.03, 0.2, 0.04, s, q * 0.28, 0.57, -0.04, 0)); }
      else if (v === 'stool') { g.add(cyl(0.18, 0.17, 0.05, top, 0, 0.74)); legs(g, 0.26, 0.26, 0.72, fr, 0.02, 0.036, 0.09); for (const s of [-1, 1]) g.add(box(0.3, 0.02, 0.02, fr, 0, 0.26, s * 0.16, 0), box(0.02, 0.02, 0.3, fr, s * 0.16, 0.26, 0, 0)); }
      else { g.add(box(0.42, 0.025, 0.4, top, 0, 0.45, 0.02, 0.01), turn(box(0.42, 0.18, 0.02, top, 0, 0.78, -0.22, 0.01), -0.12)); for (const s of [-1, 1]) g.add(turn(box(0.022, 1.0, 0.03, fr, s * 0.22, 0.44, -0.02, 0.005), 0.36), turn(box(0.022, 0.9, 0.03, fr, s * 0.2, 0.44, 0, 0.005), -0.46)); }
      break;
    case 'table':
      if (v === 'round') { g.add(cyl(0.6, 0.6, 0.035, top, 0, 0.75, 0, 56), cyl(0.05, 0.08, 0.7, fr, 0, 0.38)); for (let i = 0; i < 4; i++) g.add(turn(box(0.4, 0.05, 0.07, fr, Math.cos(i * Math.PI / 2) * 0.2, 0.03, -Math.sin(i * Math.PI / 2) * 0.2, 0.015), 0, i * Math.PI / 2, 0)); }
      else { const W = v === 'long' ? 2.6 : 1.6, D = v === 'long' ? 1.0 : 0.9; g.add(box(W, 0.04, D, top, 0, 0.75, 0, 0.01));
        if (v === 'trestle') { for (const s of [-1, 1]) { for (const q of [-1, 1]) g.add(turn(box(0.05, 0.76, 0.05, fr, s * 0.55, 0.365, q * 0.17, 0.006), q * -0.42)); g.add(box(0.05, 0.04, 0.6, fr, s * 0.55, 0.71, 0, 0), box(0.04, 0.03, 0.46, fr, s * 0.55, 0.24, 0, 0)); } }
        else { g.add(box(W - 0.18, 0.08, 0.02, fr, 0, 0.69, D / 2 - 0.09, 0), box(W - 0.18, 0.08, 0.02, fr, 0, 0.69, -D / 2 + 0.09, 0), box(0.02, 0.08, D - 0.18, fr, W / 2 - 0.09, 0.69, 0, 0), box(0.02, 0.08, D - 0.18, fr, -W / 2 + 0.09, 0.69, 0, 0)); legs(g, W, D, 0.73, fr, 0.08, 0.06); } }
      break;
    case 'cafetable': { const h = v === 'high' ? 1.05 : 0.73, tm = new THREE.Color(c).getHSL({}).s > 0.15 ? top : mat(c, 0.3); g.add(v === 'square' ? box(0.65, 0.03, 0.65, tm, 0, h + 0.015, 0, 0.01) : cyl(v === 'high' ? 0.31 : 0.36, v === 'high' ? 0.31 : 0.36, 0.028, tm, 0, h + 0.015, 0, 48), cyl(0.028, 0.028, h, fr, 0, h / 2), cyl(0.07, 0.24, 0.04, fr, 0, 0.02), cyl(0.09, 0.03, 0.03, fr, 0, h - 0.015)); break; }
    case 'coffeetable':
      if (v === 'round') { g.add(cyl(0.45, 0.45, 0.035, top, 0, 0.4, 0, 48)); legs(g, 0.6, 0.6, 0.38, fr, 0.04, 0.05, 0.12); }
      else if (v === 'glass') { g.add(box(1.1, 0.014, 0.6, clear(), 0, 0.41, 0, 0.004), box(1.0, 0.012, 0.5, clear(), 0, 0.15, 0, 0)); for (const s of [-1, 1]) g.add(box(1.06, 0.02, 0.02, fr, 0, 0.395, s * 0.28, 0), box(0.02, 0.02, 0.56, fr, s * 0.53, 0.395, 0, 0), box(1.06, 0.02, 0.02, fr, 0, 0.14, s * 0.28, 0)); legs(g, 1.08, 0.58, 0.4, fr, 0.01, 0.022); }
      else if (v === 'chest') { g.add(box(1.0, 0.4, 0.55, top, 0, 0.22, 0, 0.015), box(1.02, 0.02, 0.57, fr, 0, 0.35, 0, 0)); for (const s of [-1, 1]) g.add(box(0.05, 0.43, 0.575, fr, s * 0.32, 0.22, 0, 0.004)); g.add(box(0.09, 0.1, 0.02, steel('#B08D4A'), 0, 0.33, 0.29, 0.01)); }
      else { g.add(box(1.1, 0.04, 0.6, top, 0, 0.42, 0, 0.012), box(1.0, 0.018, 0.5, top, 0, 0.14, 0, 0)); legs(g, 1.1, 0.6, 0.4, fr, 0.05, 0.04); }
      break;
    case 'desk': g.add(box(1.4, 0.035, 0.7, top, 0, 0.74, 0, 0.01));
      if (v === 'steel') { for (const s of [-1, 1]) g.add(box(0.035, 0.72, 0.035, fr, s * 0.64, 0.36, 0.28, 0), box(0.035, 0.72, 0.035, fr, s * 0.64, 0.36, -0.28, 0), box(0.035, 0.035, 0.56, fr, s * 0.64, 0.02, 0, 0)); g.add(box(1.25, 0.04, 0.03, fr, 0, 0.7, -0.28, 0)); }
      else { if (v === 'panel') g.add(box(0.035, 0.72, 0.66, top, -0.66, 0.36, 0), box(0.035, 0.72, 0.66, top, 0.66, 0.36, 0)); else for (const s of [-1, 1]) { g.add(box(0.4, 0.68, 0.64, top, s * 0.48, 0.38, 0, 0.008)); for (let i = 0; i < 3; i++) g.add(box(0.37, 0.2, 0.015, top, s * 0.48, 0.16 + i * 0.218, 0.325, 0.006), box(0.1, 0.015, 0.02, steel('#B08D4A'), s * 0.48, 0.18 + i * 0.218, 0.342, 0.005)); } g.add(box(1.3, 0.34, 0.018, top, 0, 0.55, -0.32, 0)); }
      break;
    case 'counter': { g.add(box(2.36, 0.09, 0.54, mat('#1c1c1c', 0.9), 0, 0.045, -0.02, 0), box(2.5, 0.045, 0.7, mat(fc, 0.25), 0, 1.02, 0, 0.008));
      if (v === 'display') { g.add(box(2.4, 0.42, 0.62, mat(c, 0.6), 0, 0.3, 0, 0.01), box(2.36, 0.48, 0.02, clear(), 0, 0.75, 0.3, 0), box(2.36, 0.012, 0.5, clear(), 0, 0.76, 0.03, 0), box(2.4, 0.5, 0.03, mat(c, 0.6), 0, 0.75, -0.29, 0)); for (const s of [-1, 1]) g.add(box(0.03, 0.5, 0.6, mat(c, 0.6), s * 1.185, 0.75, 0, 0)); for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) g.add(r() < 0.5 ? cyl(0.07, 0.075, 0.06, mat(['#C98F4E', '#7A4A2A', '#E7CFA2', '#B5533C'][(r() * 4) | 0], 0.8), -1 + i * 0.25, 0.545 + j * 0.255, 0.04) : box(0.14, 0.07, 0.1, mat(['#D7A765', '#8C5A34', '#EAD9B8'][(r() * 3) | 0], 0.85), -1 + i * 0.25, 0.55 + j * 0.255, 0.04, 0.03)); }
      else { g.add(box(2.4, 0.92, 0.6, mat(c, 0.6), 0, 0.54, 0, 0.008)); if (v === 'slat') for (let i = 0; i < 40; i++) g.add(box(0.036, 0.9, 0.025, top, -1.17 + i * 0.06, 0.54, 0.31, 0.006)); else for (let i = 0; i < 4; i++) { const x = -0.885 + i * 0.59; for (const [w, h, dx, dy] of [[0.5, 0.03, 0, 0.36], [0.5, 0.03, 0, -0.36], [0.03, 0.75, 0.235, 0], [0.03, 0.75, -0.235, 0]]) g.add(box(w, h, 0.016, mat(c, 0.6), x + dx, 0.54 + dy, 0.305, 0.004)); } }
      break; }
    case 'shelf': { const low = v === 'low', H = low ? 0.82 : 1.9, W = low ? 1.5 : 1.0, n = low ? 2 : 4, st = (H - 0.06) / n, rack = v === 'rack', m = rack ? fr : top;
      if (rack) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.03, H, 0.03, m, sx * W / 2, H / 2, sz * 0.18, 0)); g.add(turn(box(0.012, 1.35, 0.012, m, 0, 0.95, -0.18, 0), 0, 0, 0.75), turn(box(0.012, 1.35, 0.012, m, 0, 0.95, -0.18, 0), 0, 0, -0.75)); } else g.add(box(0.025, H, 0.35, m, -W / 2, H / 2, 0, 0.004), box(0.025, H, 0.35, m, W / 2, H / 2, 0, 0.004), box(W, H, 0.012, m, 0, H / 2, -0.168, 0));
      for (let i = 0; i <= n; i++) { const y = 0.04 + i * st; g.add(box(W, 0.025, 0.35, rack ? top : m, 0, y, 0, 0.003)); if (i === n || v === 'empty') continue;
        if (rack) { let x = -0.36; while (x < 0.4) { const w = 0.16 + r() * 0.16, h = 0.14 + r() * 0.16; g.add(r() < 0.5 ? box(w, h, 0.26, mat(['#B98F63', '#A67C50', '#8F9499', '#4E6A78'][(r() * 4) | 0], 0.9), x + w / 2 - 0.08, y + 0.013 + h / 2, 0, 0.008) : cyl(w * 0.4, w * 0.4, h, mat(SWATCH[(r() * 8) | 0], 0.5), x + w / 2 - 0.08, y + 0.013 + h / 2, 0)); x += w + 0.05; } continue; }
        let x = -W / 2 + 0.03; const end = W / 2 - 0.06; while (x < end) { const bw = 0.02 + r() * 0.035, bh = Math.min(st - 0.06, 0.21 + r() * 0.12); g.add(box(bw, bh, 0.2 + r() * 0.05, mat(['#7D2F2A', '#2F4858', '#D9C9A3', '#3E5641', '#B7793A', '#4B3B52', '#E8E2D4', '#1F2A38'][(r() * 8) | 0], 0.8), x + bw / 2, y + 0.013 + bh / 2, 0.01, 0.003)); x += bw + 0.002; if (r() < 0.09) { if (x + 0.2 < end && r() < 0.6) { const ph = 0.1 + r() * 0.08; g.add(cyl(0.035, 0.05, ph, mat(SWATCH[(r() * 8) | 0], 0.4), x + 0.09, y + 0.013 + ph / 2, 0.02)); } x += 0.18; } } }
      break; }
    case 'bed': { const W = v === 'single' ? 0.95 : 1.6, low = v === 'platform', b = low ? 0.18 : 0.3, linen = mat('#F1EEE8', 0.95), pil = mat('#FBFAF7', 0.95);
      if (v === 'metal') { const tubeH = (z, H) => { for (const s of [-1, 1]) g.add(cyl(0.018, 0.018, H, fr, s * W / 2, H / 2, z, 12)); g.add(turn(cyl(0.018, 0.018, W, fr, 0, H, z, 12), 0, 0, Math.PI / 2)); for (let i = 1; i < 8; i++) g.add(cyl(0.008, 0.008, H - 0.3, fr, -W / 2 + i * W / 8, (H + 0.3) / 2, z, 8)); }; tubeH(-1.03, 1.1); tubeH(1.03, 0.65); g.add(box(W, 0.04, 2.04, fr, 0, 0.29, 0, 0)); }
      else g.add(box(low ? W + 0.35 : W + 0.06, b * 0.66, low ? 2.3 : 2.08, fr, 0, low ? b * 0.5 : b * 0.66, 0, 0.015), box(low ? W + 0.35 : W + 0.06, low ? 0.6 : 1.05, 0.06, fr, 0, low ? 0.36 : 0.55, -1.06, 0.02));
      g.add(box(W, 0.24, 2.0, linen, 0, b + 0.12, 0.01, 0.07), box(W + 0.06, 0.2, 1.42, fab, 0, b + 0.175, 0.33, 0.07), box(W + 0.05, 0.05, 0.28, linen, 0, b + 0.262, -0.34, 0.024));
      const n = v === 'single' ? 1 : 2; for (let i = 0; i < n; i++) g.add(turn(box(0.66, 0.15, 0.42, pil, n === 1 ? 0 : (i ? 0.39 : -0.39), b + 0.33, -0.74, 0.07), 0.25)); break; }
    case 'plant': { const pot = (R, H) => { const p = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [R * 0.72, 0], [R, H * 0.9], [R * 1.06, H * 0.9], [R * 1.06, H], [R * 0.9, H], [R * 0.88, H * 0.9], [0, H * 0.9]].map(a => new THREE.Vector2(...a)), 32), mat(fc, 0.85)); p.castShadow = p.receiveShadow = true; g.add(p); g.add(cyl(R * 0.86, R * 0.86, 0.01, mat('#3A2A1E', 1), 0, H * 0.9)); };
      const blade = (L, w, a, lean, y, bend = 0.25) => { const ge = new THREE.PlaneGeometry(w, L, 2, 8); ge.translate(0, L / 2, 0); const p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / L; p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(0.97, 0.18 + t * 0.8))); p.setZ(i, bend * t * t * L + Math.abs(p.getX(i)) * 0.35); } ge.computeVertexNormals(); const o = new THREE.Mesh(ge, mat(new THREE.Color(c).offsetHSL(0, 0, (r() - 0.5) * 0.08).getStyle(), 0.6, 0, { side: THREE.DoubleSide })); o.position.y = y; o.rotation.set(0, a, 0); o.rotateX(lean); o.castShadow = o.receiveShadow = true; g.add(o); };
      if (v === 'snake') { pot(0.17, 0.32); for (let i = 0; i < 15; i++) blade(0.5 + r() * 0.45, 0.075, r() * TAU, 0.05 + r() * 0.22, 0.28, 0.05); }
      else if (v === 'palm') { pot(0.2, 0.36); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.add(tube([[0, 0.3, 0], [Math.sin(a) * 0.05, 0.8, Math.cos(a) * 0.05], [Math.sin(a) * 0.13, 1.2, Math.cos(a) * 0.13]], 0.01, mat('#7C8A4E', 0.8), 10)); } for (let i = 0; i < 26; i++) blade(0.55 + r() * 0.35, 0.06, r() * TAU, 0.35 + r() * 0.7, 1.0 + r() * 0.25, 0.5); }
      else if (v === 'small') { pot(0.08, 0.13); leaves(g, [[0, 0.21, 0, 0.1]], 90, 0.03, c, r); }
      else { pot(0.18, 0.34); g.add(cyl(0.012, 0.016, 0.4, mat('#6A503A', 0.9), 0, 0.5)); leaves(g, [[0, 0.78, 0, 0.26], [0.15, 0.62, 0.08, 0.18], [-0.15, 0.66, -0.05, 0.19], [0.02, 1.0, -0.04, 0.17]], 130, 0.062, c, r); } break; }
    case 'rug': { const flat = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.receiveShadow = true; g.add(o); }, f2 = mat(fc, 1);
      if (v === 'round') { flat(new THREE.CylinderGeometry(1.1, 1.1, 0.012, 64), fab, 0.006); flat(new THREE.CylinderGeometry(0.95, 0.95, 0.013, 64), f2, 0.0072); flat(new THREE.CylinderGeometry(0.88, 0.88, 0.014, 64), fab, 0.0084); break; }
      const W = v === 'runner' ? 3 : 2.2, D = v === 'runner' ? 0.8 : 1.5; flat(new THREE.BoxGeometry(W, 0.012, D), fab, 0.006);
      if (v === 'stripe') for (let i = 0; i < 6; i++) flat(new THREE.BoxGeometry(W / 14, 0.013, D), f2, 0.0072), g.children.at(-1).position.x = -W / 2 + W / 12 + i * W / 6; else { flat(new THREE.BoxGeometry(W - 0.2, 0.013, D - 0.2), f2, 0.0072); flat(new THREE.BoxGeometry(W - 0.28, 0.014, D - 0.28), fab, 0.0084); }
      for (const s of [-1, 1]) for (let i = 0; i < D / 0.03; i++) { const o = box(0.05, 0.005, 0.008, f2, s * (W / 2 + 0.025), 0.004, -D / 2 + 0.015 + i * 0.03, 0); o.castShadow = false; g.add(o); } break; }
    case 'tree': { const bark = mat(fc, 0.95);
      if (v === 'pine') { g.add(cyl(0.06, 0.15, 5.4, bark, 0, 2.7)); const cl = []; for (let i = 0; i < 9; i++) { const y = 1.1 + i * 0.52, R = 1.35 * (1 - i / 10), n = Math.max(1, Math.round(R * 7)); for (let k = 0; k < n; k++) { const a = k / n * TAU + i; cl.push([Math.cos(a) * R * 0.62, y, Math.sin(a) * R * 0.62, 0.14 + R * 0.26]); } } leaves(g, cl, 70, 0.085, it.color || '#33553A', r); }
      else if (v === 'palm') { const pts = [[0, 0, 0], [0.12, 1.6, 0], [0.42, 3.2, 0], [0.9, 4.7, 0]]; g.add(tube(pts, 0.12, bark)); for (let i = 0; i < 15; i++) { const a = i * TAU / 15 + r() * 0.2, L = 1.7 + r() * 0.5, ge = new THREE.PlaneGeometry(0.5, L, 4, 14); ge.translate(0, L / 2, 0); const p = ge.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / L, jag = 0.78 + 0.22 * Math.sin(p.getY(k) * 60); p.setX(k, p.getX(k) * Math.sin(Math.PI * Math.min(0.96, 0.1 + t * 0.86)) * jag); p.setZ(k, 1.0 * t * t * L * 0.55 + Math.abs(p.getX(k)) * 0.6); } ge.computeVertexNormals(); const o = new THREE.Mesh(ge, mat(new THREE.Color(c).offsetHSL(0, 0, (r() - 0.5) * 0.08).getStyle(), 0.65, 0, { side: THREE.DoubleSide })); o.position.set(0.9, 4.72, 0); o.rotation.y = a; o.rotateX(0.65 + r() * 0.5); o.castShadow = o.receiveShadow = true; g.add(o); } }
      else { const tips = [], grow = (p, dir, len, rad, d) => { const q = p.clone().addScaledVector(dir, len), o = cyl(rad * 0.66, rad, len, bark, 0, 0, 0, 9); o.position.copy(p).lerp(q, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(o); if (!d) { tips.push(q); return; } const n = d > 2 ? 4 : 3; for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 1.2, t = 0.45 + r() * 0.4; const nd = new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).normalize(); grow(q, nd, len * (0.6 + r() * 0.14), rad * 0.6, d - 1); } };
        grow(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 1.75, 0.15, v === 'bare' ? 4 : 2); if (v !== 'bare') leaves(g, [...tips.map(t => [t.x * 1.05, t.y + 0.1, t.z * 1.05, 0.62 + r() * 0.22]), [0, 3.5, 0, 0.95]], 230, 0.1, c, r); }
      break; }
    case 'bush': if (v === 'hedge') { const cl = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) cl.push([-0.94 + i * 0.268, 0.22 + j * 0.34, (r() - 0.5) * 0.05, 0.29]); leaves(g, cl, 110, 0.045, c, r); } else { const cl = [[0, 0.45, 0, 0.5], [0.42, 0.34, 0.1, 0.36], [-0.4, 0.36, -0.06, 0.38], [0.05, 0.36, 0.36, 0.34], [-0.05, 0.36, -0.34, 0.34]]; leaves(g, cl, 260, 0.055, c, r); if (v === 'flower') leaves(g, cl.map(([x, y, z, R]) => [x, y + 0.03, z, R * 1.07]), 26, 0.042, '#D9728F', r); } break;
    case 'bench': if (v === 'stone') { const s = mat(it.color || '#B4AFA6', 0.95); g.add(box(1.7, 0.11, 0.46, s, 0, 0.44, 0, 0.02), box(0.2, 0.39, 0.38, s, -0.6, 0.195, 0, 0.02), box(0.2, 0.39, 0.38, s, 0.6, 0.195, 0, 0.02)); }
      else if (v === 'picnic') { for (let i = 0; i < 5; i++) g.add(box(1.8, 0.035, 0.135, top, 0, 0.74, -0.29 + i * 0.145, 0.006)); for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) g.add(box(1.8, 0.035, 0.13, top, 0, 0.45, s * (0.62 + i * 0.14), 0.006)); g.add(box(0.05, 0.08, 1.5, top, s * 0.62, 0.4, 0, 0), box(0.05, 0.08, 0.7, top, s * 0.62, 0.69, 0, 0)); for (const q of [-1, 1]) g.add(turn(box(0.05, 0.84, 0.09, top, s * 0.62, 0.36, q * 0.38, 0), q * -0.5)); } }
      else { for (let i = 0; i < 4; i++) g.add(box(1.6, 0.03, 0.09, top, 0, 0.45, -0.14 + i * 0.105, 0.008)); for (let i = 0; i < 3; i++) g.add(turn(box(1.6, 0.085, 0.026, top, 0, 0.6 + i * 0.11, -0.225 - i * 0.022, 0.008), -0.2)); for (const s of [-1, 1]) g.add(tube([[s * 0.7, 0.01, 0.22], [s * 0.7, 0.42, 0.2], [s * 0.7, 0.43, -0.16], [s * 0.7, 0.86, -0.3]], 0.02, fr), tube([[s * 0.7, 0.42, -0.14], [s * 0.7, 0.01, -0.28]], 0.02, fr, 6), tube([[s * 0.7, 0.44, 0.2], [s * 0.7, 0.64, 0.2], [s * 0.7, 0.65, -0.2]], 0.015, fr)); } break;
    case 'streetlamp': { const p = steel(c), warm = '#FFD9A0', bulb = lit ? glow(warm, 5) : mat('#EFEBDD', 0.3);
      const shine = (x, y, z, cd, ang = 72) => { if (!lit) return; const s = new THREE.SpotLight(warm, cd, 0, ang * D2R, 0.9, 2); s.position.set(x, y, z); s.target.position.set(x, 0, z); g.add(s, s.target); };
      if (v === 'modern') { g.add(cyl(0.05, 0.09, 5.2, p, 0, 2.6), tube([[0, 5.1, 0], [0, 5.35, 0.1], [0, 5.45, 0.6], [0, 5.45, 1.1]], 0.04, p), box(0.2, 0.06, 0.6, p, 0, 5.44, 1.2, 0.02), box(0.15, 0.02, 0.5, bulb, 0, 5.4, 1.2, 0)); shine(0, 5.35, 1.2, 150); }
      else if (v === 'bulbs') { for (const s of [-1, 1]) g.add(cyl(0.03, 0.04, 2.9, p, s * 2.5, 1.45), cyl(0.18, 0.2, 0.06, p, s * 2.5, 0.03)); const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1; pts.push([t * 2.5, 2.32 + t * t * 0.55, 0]); } g.add(tube(pts, 0.006, p, 60)); pts.slice(1, -1).forEach(q => g.add(cyl(0.012, 0.012, 0.04, p, q[0], q[1] - 0.02, 0, 8), ball(0.032, lit ? glow(warm, 4) : mat('#F3E9CF', 0.2), q[0], q[1] - 0.065, 0))); if (lit) for (const x of [-1.2, 1.2]) { const l = new THREE.PointLight(warm, 5, 0, 2); l.position.set(x, 2.3, 0); g.add(l); } }
      else { g.add(cyl(0.16, 0.2, 0.3, p, 0, 0.15, 0, 8), cyl(0.045, 0.075, 3.1, p, 0, 1.85), cyl(0.09, 0.05, 0.08, p, 0, 3.42), cyl(0.2, 0.13, 0.42, lit ? glow(warm, 2.2) : clear(), 0, 3.68, 0, 6), cyl(0.04, 0.25, 0.18, p, 0, 3.98, 0, 6), ball(0.035, p, 0, 4.1, 0)); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.add(turn(cyl(0.008, 0.008, 0.43, p, Math.sin(a) * 0.168, 3.68, Math.cos(a) * 0.168, 6), Math.cos(a) * 0.165, 0, -Math.sin(a) * 0.165)); } if (lit) { const l = new THREE.PointLight(warm, 34, 0, 2); l.position.set(0, 3.62, 0); g.add(l); } } break; }
    case 'car': { const pr = { saloon: { L: 4.5, w: 1.8, b: [[-2.25, .36], [-2.24, .78], [-2.1, .92], [-1.45, .98], [.9, .96], [2.0, .82], [2.23, .68], [2.25, .36]], t: [[-1.75, .95], [-1.05, 1.42], [.15, 1.43], [1.05, .94]] }, hatch: { L: 3.9, w: 1.72, b: [[-1.95, .36], [-1.97, .9], [-1.85, 1.0], [.7, .98], [1.7, .84], [1.93, .68], [1.95, .36]], t: [[-1.9, .98], [-1.55, 1.46], [.0, 1.48], [.85, .96]] }, suv: { L: 4.6, w: 1.9, b: [[-2.28, .46], [-2.3, 1.05], [-2.2, 1.14], [.95, 1.12], [2.05, 1.0], [2.28, .82], [2.3, .46]], t: [[-2.2, 1.12], [-1.95, 1.72], [.15, 1.74], [1.05, 1.1]] }, van: { L: 5.0, w: 1.95, b: [[-2.48, .42], [-2.5, 2.1], [-2.4, 2.2], [.75, 2.2], [1.0, 2.12], [1.75, 1.22], [2.4, 1.0], [2.5, .7], [2.5, .42]], t: null } }[v];
      const paint = mat(c, 0.22, 0.25, { envMapIntensity: 1.2 }), trim = mat('#141517', 0.6), win = mat('#12181D', 0.05, 0.2, { envMapIntensity: 1.6 });
      const ext = (pts, w, m, bev = 0.06) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), ge = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.7, bevelSegments: 4 }); ge.translate(0, 0, -w / 2 + bev); const o = new THREE.Mesh(ge, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      ext(pr.b, pr.w, paint); if (pr.t) { ext(pr.t, pr.w - 0.22, win, 0.1); const [a, b, d, e] = pr.t; ext([[b[0] + .02, b[1] - .02], [b[0] + .1, b[1] + .03], [d[0] - .08, d[1] + .03], [d[0], d[1] - .02]], pr.w - 0.26, paint, 0.06); for (const s of [-1, 1]) g.add(box(0.06, b[1] - a[1] + .02, 0.05, paint, (b[0] + d[0]) / 2, (a[1] + b[1]) / 2, s * (pr.w / 2 - 0.12), 0.01)); }
      else { g.add(turn(box(0.03, 1.16, pr.w - 0.24, win, 1.4, 1.68, 0, 0.01), 0, 0, 0.69)); for (const s of [-1, 1]) g.add(box(0.85, 0.6, 0.02, win, 0.45, 1.68, s * (pr.w / 2 + 0.002), 0.01)); }
      const base = pr.b[0][1], rw = v === 'suv' ? 0.37 : 0.32; g.add(box(pr.L - 0.3, 0.14, pr.w - 0.16, trim, 0, base - 0.02, 0, 0.03));
      for (const x of [-pr.L * 0.3, pr.L * 0.31]) for (const s of [-1, 1]) g.add(turn(cyl(rw + 0.05, rw + 0.05, 0.03, trim, x, rw + 0.01, s * (pr.w / 2 + 0.028)), Math.PI / 2), turn(cyl(rw, rw, 0.2, mat('#191A1C', 0.9), x, rw, s * (pr.w / 2 - 0.04)), Math.PI / 2), turn(cyl(rw * 0.64, rw * 0.6, 0.21, steel('#B9BCC2'), x, rw, s * (pr.w / 2 - 0.035), 10), Math.PI / 2));
      const f = pr.L / 2 - 0.02, hy = base + 0.32; for (const s of [-1, 1]) { g.add(box(0.06, 0.13, 0.34, lit ? glow('#FFF3DA', 6) : mat('#E9EDF0', 0.1), f, hy, s * (pr.w / 2 - 0.3), 0.03), box(0.05, 0.14, 0.3, lit ? glow('#FF2A1E', 2) : mat('#8E1B16', 0.25), -f, hy + 0.1, s * (pr.w / 2 - 0.26), 0.02), box(0.14, 0.11, 0.18, paint, pr.L * 0.16, base + (v === 'van' ? 0.95 : 0.66), s * (pr.w / 2 + 0.1), 0.04), box(0.16, 0.025, 0.02, steel('#B9BCC2'), -0.25, base + 0.45, s * (pr.w / 2 + 0.012), 0.005)); }
      g.add(box(0.03, 0.14, 0.8, trim, f + 0.02, base + 0.14, 0, 0.01), box(0.02, 0.11, 0.5, mat('#F1EFE6', 0.5), f + 0.035, base + 0.02, 0, 0.004), box(0.02, 0.11, 0.5, mat('#E8D36A', 0.5), -f - 0.035, base + 0.1, 0, 0.004));
      if (lit) { const s = new THREE.SpotLight('#FFF1D6', 90, 0, 0.42, 0.7, 2); s.position.set(f + 0.1, hy, 0); s.target.position.set(f + 8, 0, 0); g.add(s, s.target); } break; }
    case 'fence': { const pm = mat(it.color || '#F1EEE8', 0.75);
      if (v === 'brick') { g.add(wallBox(2.4, 0.85, 0.22, brickMat(it.color || '#A65B43'), 0, 0.425, 0), box(2.44, 0.07, 0.28, mat('#B4AFA6', 0.9), 0, 0.885, 0, 0.01)); }
      else if (v === 'rail') { for (const x of [-1.15, 0, 1.15]) g.add(box(0.1, 1.15, 0.1, woodMat(it.color || '#8C6A4F'), x, 0.575, 0, 0.01)); for (const y of [0.3, 0.65, 1.0]) g.add(box(2.4, 0.11, 0.035, woodMat(it.color || '#8C6A4F'), 0, y, 0.06, 0.008)); }
      else if (v === 'mesh') { const s = steel(it.color || '#8F9499'); for (const x of [-1.2, 1.2]) g.add(cyl(0.025, 0.025, 1.9, s, x, 0.95)); for (const y of [0.06, 1.86]) g.add(turn(cyl(0.015, 0.015, 2.4, s, 0, y, 0, 10), 0, 0, Math.PI / 2)); const p = []; for (let k = -18; k < 24; k++) for (const q of [1, -1]) { let x0 = -1.2 + k * 0.1, x1 = x0 + 1.8, y0 = q > 0 ? 0.06 : 1.86, y1 = q > 0 ? 1.86 : 0.06; const cut = (xa, ya, xb, yb, X) => ya + (yb - ya) * (X - xa) / (xb - xa); if (x1 < -1.2 || x0 > 1.2) continue; let a = x0, b = x1, ya = y0, yb = y1; if (a < -1.2) { ya = cut(x0, y0, x1, y1, -1.2); a = -1.2; } if (b > 1.2) { yb = cut(x0, y0, x1, y1, 1.2); b = 1.2; } p.push(a, ya, 0, b, yb, 0); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.add(new THREE.LineSegments(ge, new THREE.LineBasicMaterial({ color: it.color || '#A9ADB2' }))); const hit = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), mat('#888888', 1, 0, { transparent: true, opacity: 0.04, side: THREE.DoubleSide, depthWrite: false })); hit.position.y = 0.96; hit.userData.solid = true; g.add(hit); }
      else { for (const y of [0.28, 0.72]) g.add(box(2.4, 0.07, 0.03, pm, 0, y, -0.02, 0.006)); const s = new THREE.Shape([[-.04, 0], [.04, 0], [.04, .88], [0, .96], [-.04, .88]].map(p => new THREE.Vector2(...p))), ge = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }); for (let i = 0; i < 18; i++) { const o = new THREE.Mesh(ge, pm); o.position.set(-1.13 + i * 0.133, 0.04, 0); o.castShadow = o.receiveShadow = true; g.add(o); } } break; }
    case 'building': { const wallM = v === 'wall' ? mat(c, 0.95) : brickMat(c), fm = mat(fc, 0.5), white = mat('#F1EEE8', 0.6), pane = (w, h, x, y, z, on) => { const p = box(w, h, 0.02, on ? glow('#FFCF8A', 0.75 + r() * 0.5) : mat('#1C262D', 0.06, 0.2, { envMapIntensity: 1.5 }), x, y, z, 0); p.castShadow = false; g.add(p); };
      const W = 6, H = v === 'flats' ? 9 : v === 'house' ? 5.6 : v === 'shop' ? 6.2 : 4, D = 0.5, zf = D / 2;
      const window_ = (x, y, w = 1.0, h = 1.3) => { pane(w, h, x, y, zf + 0.005, lit && r() < 0.6); for (const [ww, hh, dx, dy] of [[w + 0.16, 0.07, 0, h / 2 + 0.03], [0.06, h, w / 2 + 0.02, 0], [0.06, h, -w / 2 - 0.02, 0], [0.035, h, 0, 0], [w, 0.035, 0, 0.08]]) g.add(box(ww, hh, 0.07, white, x + dx, y + dy, zf + 0.02, 0.005)); g.add(box(w + 0.24, 0.07, 0.16, mat(STONE, 0.9), x, y - h / 2 - 0.04, zf + 0.05, 0.008)); };
      const door = (x, m = fm) => { g.add(box(1.06, 2.2, 0.06, white, x, 1.1, zf + 0.005, 0.006), box(0.92, 2.1, 0.06, m, x, 1.05, zf + 0.02, 0.006), box(0.62, 0.62, 0.02, m, x, 0.5, zf + 0.055, 0.01), ball(0.03, steel('#B08D4A'), x + 0.36, 1.02, zf + 0.08)); pane(0.6, 0.75, x, 1.5, zf + 0.055, lit); g.add(box(1.3, 0.12, 0.36, mat(STONE, 0.9), x, 0.06, zf + 0.2, 0.01)); };
      g.add(wallBox(W, H, D, wallM, 0, H / 2, 0));
      if (v === 'shop') { g.add(box(W - 0.2, 0.55, 0.16, fm, 0, 2.95, zf + 0.06, 0.015), box(W - 0.1, 0.06, 0.26, fm, 0, 3.26, zf + 0.1, 0.01), box(W - 0.2, 0.5, 0.14, fm, 0, 0.25, zf + 0.04, 0.01)); pane(3.5, 2.1, -1.0, 1.58, zf + 0.04, lit); for (const x of [-2.78, -1.6, -0.42, 0.78]) g.add(box(0.08, 2.15, 0.12, fm, x, 1.58, zf + 0.06, 0.008)); door(1.75); for (const x of [-2.82, 2.82]) g.add(box(0.2, 3.2, 0.2, fm, x, 1.6, zf + 0.05, 0.01));
        const n = 14, aw = W - 0.7; for (let i = 0; i < n; i++) { const o = box(aw / n, 0.02, 1.15, i % 2 ? white : fm, -aw / 2 + aw / n * (i + 0.5), 2.55, zf + 0.6, 0); g.add(turn(o, 0.36)); } for (const x of [-1.8, 0, 1.8]) window_(x, 4.7, 1.0, 1.4); g.add(box(W + 0.16, 0.2, D + 0.3, mat(STONE, 0.9), 0, H, 0.06, 0.02)); if (lit) { const l = new THREE.SpotLight('#FFD29A', 60, 0, 1.0, 0.9, 2); l.position.set(-1, 2.2, zf + 0.1); l.target.position.set(-1, 0, zf + 2.2); g.add(l, l.target); } }
      else if (v === 'house') { door(-1.7); window_(1.0, 1.5, 1.6, 1.3); for (const x of [-1.7, 1.0]) window_(x, 4.1); g.add(box(W + 0.3, 0.14, D + 0.5, white, 0, H, 0.1, 0.01)); const roof = box(W + 0.4, 0.1, 1.9, mat('#4A4542', 0.9), 0, H + 0.62, -0.5, 0.01); g.add(turn(roof, 0.72)); g.add(box(0.5, 1.0, 0.5, wallM, 2.1, H + 1.1, -0.5, 0)); }
      else if (v === 'flats') { door(0); window_(-1.9, 1.5); window_(1.9, 1.5); for (const y of [4.1, 6.9]) for (const x of [-1.9, 0, 1.9]) { window_(x, y); } for (const y of [2.75, 5.55]) g.add(box(W + 0.04, 0.12, D + 0.1, mat(STONE, 0.9), 0, y, 0, 0.01)); g.add(box(W + 0.2, 0.25, D + 0.35, mat(STONE, 0.9), 0, H, 0.06, 0.02)); }
      else g.add(box(W + 0.06, 0.1, D + 0.08, mat(STONE, 0.9), 0, H + 0.03, 0, 0.01));
      break; }
  }
  return g;
}

/* ---------- added props: one shared library for every project ----------
   An entry is { id, name, cat, kind, color?, frame?, v: [{ id, name, color?, frame?, s?, parts? }], at }
   kind 'recipe': parts = simple shapes, the format Claude writes when a prop is asked for (see PROPS.md)
   kind 'model':  src = the address of a .gltf file (or this device's own copy until it has been sent)
   kind 'ask':    text = what was typed under Make new, waiting for Claude; of = the prop a variant is wanted of */
export const library = () => (S.library ||= []);
export const libById = id => library().find(x => x.id === id);
export const variantsOf = e => [{ id: '', name: 'Original' }, ...(e?.v || [])];
const num = (v, d = 0) => Number.isFinite(+v) ? +v : d, vec = (a, d = [0, 0, 0]) => d.map((x, i) => num(a?.[i], x));
const V2 = a => (a || []).map(p => new THREE.Vector2(num(p?.[0]), num(p?.[1])));
function partMesh(p, col, env) {
  const d = p.d || [], m = /^#[0-9a-f]{6}$/i.test(p.c) ? p.c : p.c === 'frame' ? col.frame : col.main; let geo;
  switch (p.s) {
    case 'box': { const [w, h, z] = vec(d, [0.2, 0.2, 0.2]).map(x => Math.max(0.001, x)), rr = num(p.round, 0.01); geo = rr ? new RoundedBoxGeometry(w, h, z, 3, Math.min(rr, w / 2.2, h / 2.2, z / 2.2)) : new THREE.BoxGeometry(w, h, z); break; }
    case 'cyl': geo = new THREE.CylinderGeometry(num(d[0], 0.1), num(d[1], num(d[0], 0.1)), num(d[2], 0.2), Math.min(64, num(p.seg, 32)), 1, !!p.open); break;
    case 'cone': geo = new THREE.ConeGeometry(num(d[0], 0.1), num(d[1], 0.2), 32); break;
    case 'sphere': geo = new THREE.SphereGeometry(num(d[0], 0.1), 32, 20); break;
    case 'torus': geo = new THREE.TorusGeometry(num(d[0], 0.1), num(d[1], 0.02), 14, 48, num(d[2], 360) * D2R); break;
    case 'lathe': geo = new THREE.LatheGeometry(V2(p.pts), 40); break;
    case 'tube': geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3((p.pts || []).map(q => new THREE.Vector3(...vec(q))), !!p.closed), 48, num(d[0], 0.01), 10, !!p.closed); break;
    case 'extrude': geo = new THREE.ExtrudeGeometry(new THREE.Shape(V2(p.pts)), { depth: num(d[0], 0.05), bevelEnabled: num(p.round) > 0, bevelSize: num(p.round), bevelThickness: num(p.round), bevelSegments: 3 }); geo.translate(0, 0, -num(d[0], 0.05) / 2); break;
    default: return null;
  }
  const M = { wood: () => woodMat(m), metal: () => steel(m), gloss: () => mat(m, 0.15, 0, { envMapIntensity: 1 }), fabric: () => mat(m, 1), glass: () => clear(), brick: () => brickMat(m), glow: () => env.dark || p.always ? glow(m, num(p.k, 2)) : mat(m, 0.4) }[p.m] || (() => mat(m, num(p.rough, 0.7)));
  const o = new THREE.Mesh(geo, M()); o.material.side = p.open || p.s === 'lathe' ? THREE.DoubleSide : o.material.side; o.position.set(...vec(p.p)); o.rotation.set(...vec(p.r).map(x => x * D2R)); if (p.k3) o.scale.set(...vec(p.k3, [1, 1, 1])); o.castShadow = p.m !== 'glass'; o.receiveShadow = true; return o;
}
function recipe(parts, col, env) {
  const g = new THREE.Group();
  for (const p of (Array.isArray(parts) ? parts : []).slice(0, 400)) { let o = null; try { o = partMesh(p, col, env); } catch {} if (!o) continue; g.add(o);
    if (p.mirror === 'x' || p.mirror === 'z') { const q = new THREE.Group(); q.scale[p.mirror] = -1; q.add(o.clone()); g.add(q); }
    for (const l of p.light && (env.dark || p.always) ? [p.light] : []) { const L = new THREE.PointLight(m6(l.c), Math.min(80, num(l.cd, 5)), 0, 2); L.position.copy(o.position); g.add(L); } }
  return g;
}
const m6 = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#FFD9A0';
export const propColors = (e, it) => { const v = variantsOf(e).find(x => x.id === (it.v || '')) || {}; return { main: it.color || v.color || e.color || '#B7B9BC', frame: it.frame || v.frame || e.frame || '#7A5A40', tint: it.color || v.color || null, parts: v.parts || e.parts, v }; };

/* 3D files: loaded once, then copied for each use */
const MODELS = new Map(); let modelReady = () => {};
export const onModel = fn => { modelReady = fn; };
export async function modelText(e) { const own = await window.RC?.kv?.get('model:' + e.id).catch(() => null); if (own) return own; if (!e.src) throw new Error('not on this device yet'); const r = await fetch(e.src); if (!r.ok) throw new Error('file ' + r.status); const t = await r.text(); window.RC?.kv?.put('model:' + e.id, t).catch(() => {}); return t; }
/* claude.ai lets a page fetch only its own addresses, not data: or blob: ones, so a .gltf's built-in data is unpacked here instead of by the loader */
const bytes = uri => Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), c => c.charCodeAt(0));
const asURL = (b, type) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(new Blob([b], { type })); });
export async function parseGltf(data) {                  // a .gltf's text, or the bytes of a .glb or .gltf
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), L = new GLTFLoader(), head = typeof data !== 'string' && new TextDecoder().decode(new Uint8Array(data, 0, 4)); let buf = data;
  if (head !== 'glTF') {
    const j = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data)), bs = (j.buffers || []).map(b => { if (!/^data:/.test(b.uri || '')) throw new Error('needs its other files'); return bytes(b.uri); });
    const at = []; let n = 0; for (const b of bs) { at.push(n); n += (b.length + 3) & ~3; } for (const v of j.bufferViews || []) { v.byteOffset = (v.byteOffset || 0) + at[v.buffer]; v.buffer = 0; } if (n) j.buffers = [{ byteLength: n }];
    const t = new TextEncoder().encode(JSON.stringify(j)), tl = (t.length + 3) & ~3; buf = new ArrayBuffer(20 + tl + (n ? 8 + n : 0)); const d = new DataView(buf), u = new Uint8Array(buf);
    d.setUint32(0, 0x46546C67, true); d.setUint32(4, 2, true); d.setUint32(8, buf.byteLength, true); d.setUint32(12, tl, true); d.setUint32(16, 0x4E4F534A, true); u.fill(32, 20, 20 + tl); u.set(t, 20);
    if (n) { d.setUint32(20 + tl, n, true); d.setUint32(24 + tl, 0x004E4942, true); bs.forEach((b, i) => u.set(b, 28 + tl + at[i])); }
  }
  L.register(p => { const tl = new THREE.TextureLoader(), got = {}; p.loadImageSource = i => (got[i] ||= (async () => { const m = p.json.images[i], uri = m.bufferView !== undefined ? await asURL(await p.getDependency('bufferView', m.bufferView), m.mimeType || 'image/png') : m.uri; if (!/^data:/.test(uri || '')) throw new Error('needs its other files'); return tl.loadAsync(uri); })()).then(t => t.clone()); return { name: 'RC_own_images' }; });
  return (await L.parseAsync(buf, '')).scene;
}
function loadModel(e) {
  const had = MODELS.get(e.id); if (had && !(had.err && had.src !== e.src)) return had;      // it failed before its upload was done: try again now
  const rec = { scene: null, err: null, src: e.src }; MODELS.set(e.id, rec);
  (async () => { const g = { scene: await parseGltf(await modelText(e)) }; g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.geometry.userData.shared = true; for (const m of [o.material].flat()) { m.userData.shared = true; if ('envMapIntensity' in m) m.envMapIntensity = 0.5; } } }); rec.scene = g.scene; })()
    .catch(x => { rec.err = x?.message || 'could not be read'; setTimeout(() => { if (MODELS.get(e.id) === rec) MODELS.delete(e.id); }, 8000); }).finally(() => modelReady(e.id));
  return rec;
}
export const modelError = e => MODELS.get(e.id)?.err || '';
export const modelState = e => { const r = MODELS.get(e.id); return !r ? '' : r.err ? 'error' : r.scene ? 'ready' : 'loading'; };
export function addedProp(it, env = {}) {
  const e = libById(it.lib), g = new THREE.Group(); let o = null;
  if (e?.kind === 'recipe') { const c = propColors(e, it); o = recipe(c.parts, c, env); }
  else if (e?.kind === 'model') { const r = loadModel(e), c = propColors(e, it); if (r.scene) { o = r.scene.clone(true); if (c.tint) o.traverse(m => { if (m.isMesh) { const one = x => { const y = x.clone(); y.userData.shared = false; y.color?.set(c.tint); return y; }; m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); } }); } }
  if (o) g.add(o);
  else { const [w, h, d] = vec(e?.dims, [0.6, 0.6, 0.6]); const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#8F9499', 0.9, 0, { transparent: true, opacity: 0.55 })); b.position.y = h / 2; g.add(b); const l = labelSprite(e ? (modelState(e) === 'error' ? e.name + ' · could not load' : e.name + ' · loading') : 'Removed from Added'); l.position.y = h + 0.2; g.add(l); }
  return g;
}

export function labelSprite(text, color = '#EEECE7') {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96;
  g.font = '600 44px "IBM Plex Sans", system-ui, sans-serif'; const w = Math.min(500, g.measureText(text).width + 40);
  g.fillStyle = 'rgba(20,20,19,.82)'; g.beginPath(); g.roundRect((512 - w) / 2, 14, w, 68, 34); g.fill(); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.own = true;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.2, 0.225, 1); s.renderOrder = 10; s.layers.set(1); return s;
}
