/* RollCall · by Zoke. Daylight, dusk and night for a 3D set.
   Holds: the five times of day (sun or moon, its colour and height, the ambient light) and the painted sky with clouds and stars.
   Needs: three.js in vendor/three; props.js (seeded).
   Gives: TIMES, timeOf(), sunDir(), skyDome(), skyTexture(). */
import * as THREE from 'three';
import { seeded } from './props.js';
const D2R = Math.PI / 180;
/* sun: strength outdoors; inside: how much of the window light is left; inElev: its angle through a window */
export const TIMES = {
  morning: { name: 'Morning', elev: 20, inElev: 22, k: 4500, sun: 3.6, inside: 1, amb: 1.9, inAmb: 1, top: '#5E97D6', hor: '#F0DDC2', sky: '#C5DAF0', disc: '#FFF0D2' },
  midday: { name: 'Midday', elev: 56, inElev: 30, k: 6000, sun: 3.8, inside: 1, amb: 2.1, inAmb: 1, top: '#3E7FCB', hor: '#CFE2F0', sky: '#CFE0F2', disc: '#FFFFFF' },
  golden: { name: 'Golden hour', elev: 9, inElev: 14, k: 2900, sun: 4.6, inside: 0.95, amb: 1.5, inAmb: 0.8, top: '#5B7FB4', hor: '#F6B172', sky: '#D9C3B5', disc: '#FFD08A' },
  dusk: { name: 'Blue hour', dark: true, elev: 42, inElev: 38, color: '#7F9BDB', sun: 0.8, inside: 0.22, amb: 1.7, inAmb: 0.9, top: '#14234A', hor: '#C28B86', sky: '#6F86C4' },
  night: { name: 'Night', dark: true, elev: 46, inElev: 40, color: '#9DB4EC', sun: 0.75, inside: 0.14, amb: 0.3, inAmb: 0.5, top: '#060A18', hor: '#1C2742', sky: '#5A70AE', disc: '#E8EEFF', moon: true },
};
export const timeOf = R => TIMES[R.time] || TIMES.midday;
export function sunDir(az, elev) { const a = az * D2R, e = elev * D2R; return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); }

let last = { key: '', tex: null };
export function skyTexture(T, az, cloud) {
  const key = [T.name, az, cloud].join(); if (last.key === key) return last.tex;
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = seeded('sky'), k = cloud / 100;
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getStyle(), over = T.dark ? (T.moon ? '#0C111D' : '#4B5166') : '#C9CED3';
  const top = mix(T.top, over, k * 0.85), hor = mix(T.hor, over, k * 0.75), q = g.createLinearGradient(0, 0, 0, H / 2);
  q.addColorStop(0, top); q.addColorStop(0.55, mix(top, hor, 0.3)); q.addColorStop(0.88, mix(top, hor, 0.8)); q.addColorStop(1, hor); g.fillStyle = q; g.fillRect(0, 0, W, H / 2 + 1); g.fillStyle = hor; g.fillRect(0, H / 2, W, H / 2);
  if (T.moon) for (let i = 0; i < 1500; i++) { const y = Math.pow(r(), 0.8) * H * 0.47, a = (0.2 + r() * 0.8) * (1 - k) * (1 - y / (H * 0.5)); g.fillStyle = `rgba(225,232,255,${a})`; const s = r() < 0.06 ? 2.2 : 1.1; g.fillRect(r() * W, y, s, s); }
  const d = sunDir(az, T.elev), sx = (Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5) * W, sy = (0.5 - Math.asin(d.y) / Math.PI) * H;
  if (T.disc) for (const ox of [-W, 0, W]) { const R = T.moon ? 80 : 330, h = g.createRadialGradient(sx + ox, sy, 0, sx + ox, sy, R), col = new THREE.Color(T.disc), rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`; h.addColorStop(0, `rgba(${rgb},${(T.moon ? 0.4 : 0.85) * (1 - k * 0.8)})`); h.addColorStop(0.25, `rgba(${rgb},${0.28 * (1 - k * 0.7)})`); h.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = h; g.fillRect(sx + ox - R, sy - R, R * 2, R * 2); if (k < 0.7) { g.fillStyle = `rgba(${T.moon ? '238,242,255' : '255,255,250'},${1 - k})`; g.beginPath(); g.arc(sx + ox, sy, T.moon ? 9 : 12, 0, 7); g.fill(); } }
  const light = T.dark ? (T.moon ? '70,82,112' : '150,130,150') : T.name === 'Golden hour' ? '255,226,200' : '255,255,255';
  for (let i = 0; i < 10 + k * 60; i++) {                                      // clouds: soft puffs, flatter near the horizon
    const x = r() * W, y = H * (0.2 + r() * 0.24), n = 14 + r() * 16, sc = 0.5 + r() * 0.9;
    for (let j = 0; j < n; j++) { const a = (r() - 0.5) * 2, px = x + a * 150 * sc, py = y - (1 - a * a) * r() * 34 * sc, R = (16 + r() * 34) * sc * (1.15 - Math.abs(a) * 0.5); for (const ox of [-W, 0, W]) { if (px + ox + R < 0 || px + ox - R > W) continue; const h = g.createRadialGradient(px + ox, py, 0, px + ox, py, R); h.addColorStop(0, `rgba(${light},${0.1 + k * 0.12})`); h.addColorStop(1, `rgba(${light},0)`); g.fillStyle = h; g.fillRect(px + ox - R, py - R, R * 2, R * 2); } }
  }
  last.tex?.dispose(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.userData = { hor }; last = { key, tex: t }; return t;
}
export function freeSky() { last.tex?.dispose(); }
export function skyDome(t) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), new THREE.MeshBasicMaterial({ map: t.clone(), side: THREE.BackSide, fog: false, depthWrite: false }));
  s.material.map.userData.own = true; s.material.map.mapping = THREE.UVMapping; s.material.map.needsUpdate = true; s.scale.z = -1; s.renderOrder = -5; s.userData.sky = true; return s;
}
