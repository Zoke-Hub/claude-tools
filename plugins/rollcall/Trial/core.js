/* RollCall · by Zoke.
   Holds: what every other file uses: small helpers, icons, the message at the bottom, growing text boxes, the projects in memory (S) and the empty project.
   Needs: nothing (loaded first).
   Gives: $, $$, uid, esc, ic, appLink, KEY, S, sh, scene, shot, label, sceneOf, inOrder, nowShot, arriving, findIn, save, toast, picHTML, blankProject, today. */
'use strict';
const KEY = 'shotboard.proto.v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ic = (id, cls = 'i s') => `<svg class="${cls}"><use href="#${id}"/></svg>`;
/* This copy's own claude.ai link, for the QR codes. claude.ai runs the page at <the app's id>.frame.…, and the app's link is that same id
   written in base 58, so a copy on another account finds its own link by itself. Elsewhere (testing on a computer) it is the page's address. */
function appLink() {
  const m = location.hostname.match(/^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\./); if (!m) return /(^|\.)claude/.test(location.hostname) ? '' : location.href.replace(/#.*$/, '');
  const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n = BigInt('0x' + m[1].replace(/-/g, '')), s = ''; while (n) { s = A[Number(n % 58n)] + s; n /= 58n; }
  return 'https://claude.ai/artifact/' + s;
}
/* RollCall mark (Design/Logo/Kit), deep ink on the orange tile */
/* The tool lockup (Tools and Setup/logos/final/LOCKUP.md): the bare mark, cropped to its ink, in the tool's colour */
const MARK = '<svg class="rcmark" viewBox="37 32.9 182 186.2" aria-hidden="true" focusable="false"><use href="#logo" width="256" height="256"/></svg>';
const PICS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const AV = ['#E5C79A', '#C9A47C', '#8FA6B3', '#B9A88F', '#A9875A', '#617060'];

/* ---------- data ---------- */
function blankProject(name = 'New project', date = '', cover = 'a') {
  return { id: uid(), name, date, cover, sets: [], scenes: [{ id: uid(), no: 1, name: 'Scene 1' }], shots: [], order: [], actors: [], props: [], gear: [], locations: [], lenses: ['24 mm', '35 mm', '50 mm', '85 mm'], takes: [], cameras: [{ id: 'cam-a', name: 'A', prefix: 'C', next: 1 }], current: null };
}
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/* A first open starts with one empty project. */
function seed() { const p = blankProject('My first project', today(), 'a'); return { shoots: [p], cur: p.id, ui: { shotView: 'cards' } }; }

let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { S = seed(); }
const save = () => { if (window.RC && RC.changed) return RC.changed(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: storage is full (pictures take space).'); } };
const sh = () => S.shoots.find(x => x.id === S.cur) || S.shoots[0];
const scene = id => sh().scenes.find(s => s.id === id);
const shot = id => sh().shots.find(s => s.id === id);
const label = s => `${scene(s.sceneId)?.no ?? '?'}.${s.no}`;
/* what to say while a project is still on its way to this device; nothing once it is here */
const arriving = (d = sh()) => window.RC?.whole?.(d.id) ? '' : window.RC?.status === 'offline' ? 'Not on this device yet: it needs a connection once' : 'Loading…';
/* a shot's scene; on a device that is still joining, shots can be here before their scenes */
const sceneOf = s => scene(s.sceneId) || { id: s.sceneId, no: '?', name: '' };
const byScript = () => [...sh().shots].sort((a, b) => (sceneOf(a).no - sceneOf(b).no || 0) || a.no - b.no);
/* The shots in the order they are filmed. Only looks: the order itself changes when someone changes it, never because a page was drawn
   (a device that is still joining has the order before it has the shots). A shot the order doesn't name yet comes last. */
const inOrder = () => { const d = sh(), by = new Map(d.shots.map(s => [s.id, s])), ids = new Set([...d.order.filter(id => by.has(id)), ...by.keys()]); return [...ids].map(id => by.get(id)); };
/* the shot being filmed */
const nowShot = (d = sh()) => shot(d.current) || inOrder()[0];

const findIn = (list, id) => sh()[list].find(x => x.id === id);
const nowHM = () => new Date().toTimeString().slice(0, 5);
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

const picHTML = (p, cls = '', extra = '') => p?.img
  ? `<div class="pic img ${cls}" style="background-image:url('${p.img}')" ${extra}></div>`
  : `<div class="pic ${p?.pic || 'a'} ${cls}" ${extra}></div>`;

function toast(msg, undo) {
  let t = $('.toast'); if (t) t.remove();
  t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t);
  if (undo) { const u = document.createElement('span'); u.className = 'undo'; u.textContent = 'Undo'; u.onclick = () => { undo(); t.remove(); }; t.append(u); }
  setTimeout(() => { t.style.opacity = 0; setTimeout(() => t.remove(), 250); }, undo ? 6000 : Math.max(1800, msg.length * 60));   // a long message stays long enough to read
}

/* ---------- autogrow ---------- */
const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
document.addEventListener('input', e => { if (e.target.matches('textarea')) grow(e.target); });
const growAll = (root = document) => $$('textarea', root).forEach(grow);
