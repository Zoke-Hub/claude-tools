/* RollCall · by Zoke. Turns a 3D file (.glb, .gltf, .obj, .fbx, .stl) into the one kind the set builder keeps: a self-contained .gltf, in metres, standing on the floor, its pictures no bigger than 1024 px.
   Holds: the file reading, scaling and re-saving. Loaded only when a file is added.
   Needs: props.js (parseGltf); three.js's loaders and exporter in vendor/three/jsm.
   Gives: toGltf(file) -> { text, dims, name, tris }, TYPES. */
import * as THREE from 'three';
import { parseGltf } from './props.js';
const TYPES = ['glb', 'gltf', 'obj', 'fbx', 'stl'];
const L = p => import('three/addons/loaders/' + p + '.js');
function shrinkTex(t, max = 1024) {
  const i = t?.image; if (!i || !i.width) return; const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
  if (i.data) return; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true;
}
const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
export async function toGltf(file) {
  const ext = (file.name.match(/\.(\w+)$/) || [])[1]?.toLowerCase(); if (!TYPES.includes(ext)) throw new Error('Use a .glb, .gltf, .obj, .fbx or .stl file');
  const buf = await file.arrayBuffer(); let o;
  if (ext === 'glb' || ext === 'gltf') { try { o = await parseGltf(buf); } catch (e) { throw new Error(/draco|meshopt|ktx/i.test(e.message) ? 'This file is compressed in a way RollCall can’t open: save it again without compression' : /other files/.test(e.message) ? 'This file needs its other files: save it as one .glb' : 'The file could not be read'); } }
  else if (ext === 'obj') { const { OBJLoader } = await L('OBJLoader'); o = new OBJLoader().parse(new TextDecoder().decode(buf)); }
  else if (ext === 'fbx') { const { FBXLoader } = await L('FBXLoader'); const wait = new THREE.LoadingManager(); let busy = false; const done = new Promise(r => { wait.onStart = () => { busy = true; }; wait.onLoad = r; }); o = new FBXLoader(wait).parse(buf, ''); if (busy) await Promise.race([done, new Promise(r => setTimeout(r, 8000))]); }
  else { const { STLLoader } = await L('STLLoader'); const g = new STLLoader().parse(buf); g.rotateX(-Math.PI / 2); o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#B7B9BC', roughness: 0.7 })); }
  let tris = 0; const drop = [], seen = new Map();
  const std = m => { if (seen.has(m)) return seen.get(m); const n = m.isMeshStandardMaterial ? m : new THREE.MeshStandardMaterial({ name: m.name, color: m.color || '#B7B9BC', map: m.map || null, normalMap: m.normalMap || null, roughness: 0.7, opacity: m.opacity ?? 1, transparent: !!m.transparent, side: m.side, vertexColors: !!m.vertexColors }); seen.set(m, n); SLOTS.forEach(s => shrinkTex(n[s])); return n; };
  o.traverse(x => { if (x.isLight || x.isCamera || x.isBone) { if (!x.isBone) drop.push(x); return; } if (!x.isMesh) return; const g = x.geometry; if (!g.attributes.normal) g.computeVertexNormals(); tris += (g.index ? g.index.count : g.attributes.position.count) / 3; x.material = Array.isArray(x.material) ? x.material.map(std) : std(x.material); });
  drop.forEach(x => x.removeFromParent()); if (!tris) throw new Error('There is no 3D shape in that file');
  // size: real-world things are between a few centimetres and 20 m, so a bigger number means centimetres or millimetres
  const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), big = Math.max(s.x, s.y, s.z), k = big > 2000 ? 0.001 : big > 20 ? 0.01 : big < 0.01 ? 100 : 1, c = b.getCenter(new THREE.Vector3());
  const inner = new THREE.Group(); inner.add(o); inner.scale.setScalar(k); inner.position.set(-c.x * k, -b.min.y * k, -c.z * k); const root = new THREE.Group(); root.add(inner);
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'), out = await new GLTFExporter().parseAsync(root, { binary: false, onlyVisible: true });
  const text = JSON.stringify(out); if (text.length > 24e6) throw new Error(`It is too big (${Math.round(text.length / 1e6)} MB once converted, the limit is 24): save a lighter copy`);
  return { text, dims: [s.x * k, s.y * k, s.z * k].map(v => Math.round(v * 100) / 100), name: file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim() || '3D file', tris: Math.round(tris) };
}
