/* RollCall · by Zoke. Trial: live sync between devices and a local copy that survives a plain browser tab.

   Sync rides claude.ai's database for this artifact (devices signed in to the same Claude account).
   Every project, scene, shot, take, set, recorded camera move, actor, prop, gear item and location is its own document:
     projects/<pid>                 the project's own fields (name, date, order, lenses, cameras, …)
     projects/<pid>/<kind>/<id>     one item, with _o = its place in its list (a new or moved item gets a number between its neighbours)
     library/<id>                   an added 3D prop (or a request for one), shared by every project
   Only changed fields are written, so the later edit wins field by field. A changed list or a field with parts (the order, who is in
   a shot, ticks, a 3D set) is put together with what the database holds by then, thing by thing (merge3), before it is sent; takes are
   separate documents, so two devices logging at once never overwrite each other. A change from another device is held
   while someone is typing or has a menu or dialog open, then drawn.
   The local copy lives in the browser's database (IndexedDB); a device offline keeps its changes and
   sends them when it is back. Pictures go up as uploaded files; until then they stay on the device.
   Holds: the local copy (IndexedDB), live sync through claude.ai's database, picture and 3D file uploads, the sync status.
   Needs: core.js (S, save, toast, blankProject, KEY), projects.js (walkObjs), app.js (render); dev/mockdb.js on localhost with ?mock.
   Gives: window.RC: RC.changed() after every save, RC.status and RC.statusHTML() for the status line, RC.kv (this device's copies of 3D files), RC.whole(project id): is all of it on this device, RC.load(project id) fetches it, RC.freshen() does so for every project, RC.show(project id) opens one that may still be on its way. */
(() => {
  'use strict';
  const KINDS = ['scenes', 'shots', 'takes', 'sets', 'actors', 'props', 'gear', 'locations', 'moves'];
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  // compare by content, not field order: the server hands documents back with their fields sorted
  const canon = v => Array.isArray(v) ? v.map(canon) : isObj(v) ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {}) : v;
  const J = v => JSON.stringify(canon(v === undefined ? null : v));
  const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const RC = window.RC = { status: 'local' };
  // test mode, on localhost only: ?mock&dev=b gives a tab its own local copy, so two tabs act as two devices
  const MOCK = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /mock/.test(location.search);
  const TESTDEV = MOCK ? ((location.search.match(/dev=(\w+)/) || [])[1] ? '-' + location.search.match(/dev=(\w+)/)[1] : '') : '';
  let booting = true;            // until this device's own copy is read and it is known whether there is a shared database
  let db = null, assets = null, ever = false, decided = false, decideT = null;
  let synced = {};               // what we believe the server holds, per document path
  const inflight = new Set();
  const sent = new Map();        // what is being written right now: news that is older than it must not undo it
  const refused = new Map();     // documents the server won't take as they are (too big): not sent again until they change
  const whole = new Set();       // projects whose lists have all been here once
  const deleting = new Set();    // paths this device is deleting, until that comes back: an Undo meanwhile must not lose the item
  let again = false, full = false, failures = 0, flushT = null, retryT = null;
  let curPid = null, curUnsubs = [], projUnsub = null, libUnsub = null, resubT = null, resubN = 0;

  /* ---------- status ---------- */
  const TEXT = { local: ['cloud', 'This device only'], connecting: ['cloud', 'Connecting…'], saving: ['cloud', 'Saving…'], synced: ['cloud', 'Synced'], offline: ['cloud', 'Offline · changes kept'], refused: ['info', 'Not all shared'], full: ['info', 'Shared storage full'] };
  RC.statusHTML = () => { const [i, t] = TEXT[RC.status] || TEXT.local; return `<span class="syncst st-${RC.status}" title="${RC.status === 'local' ? 'Not connected to the shared database: changes stay on this device' : RC.status === 'refused' ? 'Something is too long to share: it stays on this device until it is shortened' : RC.status === 'full' ? 'New things stay on this device: delete old projects or pictures to make room' : 'Changes are shared with your other devices'}"><svg class="i s"><use href="#${i}"/></svg>${t}</span>`; };
  function setStatus(s) { if (RC.status === s) return; if (RC.status === 'connecting' || !RC.whole(S.cur)) requestRender(); RC.status = s; document.querySelectorAll('[data-syncst]').forEach(el => { el.innerHTML = RC.statusHTML(); }); }

  /* ---------- local copy (IndexedDB) ---------- */
  const IDB = {
    db: null,
    open() { return new Promise((res, rej) => { const r = indexedDB.open('rollcall-trial' + TESTDEV, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(this.db = r.result); r.onerror = () => rej(r.error); }); },
    get(k) { return new Promise((res, rej) => { const q = this.db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
    put(k, v) { return new Promise((res, rej) => { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); },
  };
  RC.kv = { get: k => IDB.db ? IDB.get(k) : Promise.resolve(null), put: (k, v) => IDB.db ? IDB.put(k, v) : Promise.reject(new Error('this browser can’t keep files')) };
  let localT = null, localWarned = false;
  function persistLocal(now) {
    clearTimeout(localT);
    const go = () => {
      if (!IDB.db) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!localWarned) { localWarned = true; toast('Could not save on this device: its storage is full.'); } } return; }
      IDB.put('state', { v: 1, S: clone(S), synced, ever, whole: [...whole] }).catch(() => { if (!localWarned) { localWarned = true; toast('Could not save on this device.'); } });
    };
    if (now) go(); else localT = setTimeout(go, 300);
  }

  /* ---------- documents from the app's state ---------- */
  // a picture still waiting to upload is left out of the shared copy (too big for a document)
  function strip(v) {
    if (Array.isArray(v)) return v.map(strip).filter(x => !(x && x.__pending));
    if (isObj(v)) {
      if (typeof v.img === 'string' && v.img.startsWith('data:') && !v.asset) return { __pending: true };
      const o = {}; for (const k in v) o[k] = strip(v[k]); return o;
    }
    return v;
  }
  /* Where each item of a list stands (_o). An item keeps the number the database has for it as long as the numbers still rise; only a new
     or a moved one gets another, between its neighbours. So taking one out or putting one in changes one document, not the whole list. Two
     devices adding at once give two items the same number: then the id decides, the same way everywhere. */
  const before = (o1, id1, o2, id2) => o1 < o2 || (o1 === o2 && id1 < id2);
  function places(arr, base) {
    const had = arr.map(e => synced[`${base}/${e.id}`]?._o), tails = [], prev = [], keep = new Set(), next = [], out = new Map();
    arr.forEach((e, i) => {                                                       // the longest run of numbers that already rise
      if (typeof had[i] !== 'number') return;
      let lo = 0, hi = tails.length; while (lo < hi) { const m = (lo + hi) >> 1; if (before(had[tails[m]], arr[tails[m]].id, had[i], e.id)) lo = m + 1; else hi = m; }
      prev[i] = tails[lo - 1]; tails[lo] = i;
    });
    for (let i = tails.at(-1); i !== undefined; i = prev[i]) keep.add(i);
    for (let i = arr.length - 1, n; i >= 0; i--) { next[i] = n; if (keep.has(i)) n = had[i]; }
    let po = null, pid = '';
    arr.forEach((e, i) => {
      let o = had[i]; const n = next[i];
      if (!keep.has(i) || (po !== null && !before(po, pid, o, e.id))) {
        o = po === null ? (n === undefined ? 0 : Math.ceil(n) - 1) : n === undefined ? Math.floor(po) + 1 : (po + n) / 2;
        if (po !== null && !(o > po)) o = Math.floor(po) + 1;
      }
      out.set(e.id, po = o); pid = e.id;
    });
    return out;
  }
  const metaDoc = d => { const m = {}; for (const k in d) if (!KINDS.includes(k)) m[k] = d[k]; return strip(clone(m)); };
  const itemDoc = (e, o) => strip(clone({ ...e, _o: o }));
  function docsOf(d) {
    const out = { [`projects/${d.id}`]: metaDoc(d) };
    for (const k of KINDS) { const base = `projects/${d.id}/${k}`, at = places(d[k] || [], base); for (const e of d[k] || []) out[`${base}/${e.id}`] = itemDoc(e, at.get(e.id)); }
    return out;
  }
  function docAt(p) {                                // one document as this device wants it now; nothing when it is gone here
    const [root, id, kind, item] = p.split('/');
    if (root === 'library') { const e = (S.library || []).find(x => x.id === id); return e && strip(clone(e)); }
    const d = S.shoots.find(x => x.id === id); if (!d || !kind) return d && metaDoc(d);
    const e = (d[kind] || []).find(x => x.id === item); return e && itemDoc(e, places(d[kind], `projects/${id}/${kind}`).get(item));
  }
  /* what changed between two versions of a document, as a patch the server merges in. deep: a list or a field with parts changed; gone: something was taken out, which a patch can't say */
  function diff(want, have) {
    const ch = {}; let deep = false, gone = false;
    for (const f of new Set([...Object.keys(want), ...Object.keys(have)])) {
      if (J(want[f]) === J(have[f])) continue;
      if (!(f in want)) { gone = true; continue; }
      if (want[f] && typeof want[f] === 'object') deep = true;
      if (isObj(want[f]) && isObj(have[f])) { const d = diff(want[f], have[f]); gone ||= d.gone; ch[f] = d.ch; } else ch[f] = want[f];
    }
    return { ch, deep, gone };
  }

  /* ---------- writing ---------- */
  function schedule(ms = 400) { clearTimeout(flushT); flushT = setTimeout(flush, ms); }
  async function flush() {
    if (!db || !decided) return;
    const desired = {}; S.shoots.forEach(d => Object.assign(desired, docsOf(d)));
    for (const e of S.library || []) desired['library/' + e.id] = strip(clone(e));
    const jobs = []; let held = false;
    for (const p of new Set([...Object.keys(desired), ...Object.keys(synced)])) {
      if (inflight.has(p)) { again = true; continue; }
      const want = desired[p], have = synced[p];
      if (!want && !have) continue;
      if (want && have && J(want) === J(have)) { refused.delete(p); continue; }
      if (want && refused.has(p)) { if (refused.get(p) === J(want)) { held = true; continue; } refused.delete(p); }
      jobs.push(p);
    }
    if (!jobs.length) { if (!failures) { full = false; setStatus(held ? 'refused' : 'synced'); } return; }
    setStatus('saving');
    let stop = '', done = 0;                          // stop: the line is down, or the server asks to slow down: the rest waits for the next round
    let noRoom = false;                               // the database is full: nothing new goes in, changes to what is there still do
    const run = async p => {
      if (noRoom && !synced[p]) return;
      const ref = db.doc(p); let prev = synced[p], want = desired[p];
      inflight.add(p);
      try {
        if (!want) { delete synced[p]; deleting.add(p); await ref.delete(); setTimeout(() => deleting.delete(p), 3000); done++; return; }
        let d = prev ? diff(want, prev) : null;
        if (d && (d.deep || d.gone)) {                // a whole list or field goes out: first take in what others did to it meanwhile
          const now = await ref.get();
          if (now.exists) { absorb(p, now.data()); prev = synced[p]; want = docAt(p); if (!want || !prev) return; d = diff(want, prev); }
        }
        if (d && !d.gone && !Object.keys(d.ch).length) { synced[p] = clone(want); return; }        // same content: nothing to send
        deleting.delete(p); synced[p] = clone(want); if (prev) sent.set(p, { prev, want: synced[p] });
        if (!d || d.gone) await ref.set(want);
        else try { await ref.update(d.ch); } catch (e) { if (e?.code !== 'invalid_argument') throw e; await ref.set(want); }   // deleted on another device meanwhile: this edit wins
        done++;
      } catch (e) {
        const code = e?.code, s = sent.get(p); deleting.delete(p); prev = s?.news || prev; if (prev === undefined) delete synced[p]; else synced[p] = prev;
        if (code === 'invalid_argument' && want) { refused.set(p, J(want)); again = true; const x = want.title || want.name; toast(`${x ? '“' + String(x).slice(0, 40) + '”' : 'Something'} is too long to share. It stays on this device until you shorten it.`); console.warn('RollCall: a document was refused', p, e); return; }
        if (code === 'quota_exceeded') { noRoom = true; if (!full) { full = true; toast('The shared database is full: delete old projects or pictures.'); } } else stop = code || 'unavailable';
      } finally { inflight.delete(p); sent.delete(p); }
    };
    const queue = jobs.slice();
    await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length && !stop) await run(queue.shift()); }));
    if (remoteChanged) afterRemote(); else persistLocal();
    if (stop || noRoom) {
      failures = done ? 1 : failures + 1; setStatus(!stop ? 'full' : stop === 'resource_exhausted' ? 'saving' : 'offline');
      clearTimeout(retryT); retryT = setTimeout(flush, Math.min(30000, 1000 * 2 ** Math.min(failures, 5)));
    } else { failures = 0; if (again) { again = false; schedule(100); } else schedule(50); }
  }
  /* the document as the database has it now, taken in like any other news */
  function absorb(p, r) {
    const [root, id, kind, item] = p.split('/');
    if (root === 'projects' && !kind) { applyMeta({ id, data: () => r }); return; }
    const d = root === 'library' ? S : S.shoots.find(x => x.id === id); if (!d) return;
    const doc = { id: root === 'library' ? id : item, data: () => r };
    applyList(root === 'library' ? S.library : d[kind], root === 'library' ? 'library' : `projects/${id}/${kind}`, { docs: [doc], docChanges: () => [{ type: 'modified', doc }] }, false);
  }
  /* news about a document that is on its way out: a field that still has its old value is only news from before */
  function newer(p, r) {
    const s = sent.get(p); if (!s || !r) return r;
    s.news = clone(r); const o = clone(r);
    for (const f of new Set([...Object.keys(s.want), ...Object.keys(s.prev)])) if (J(o[f]) === J(s.prev[f])) { if (f in s.want) o[f] = s.want[f]; else delete o[f]; }
    return o;
  }

  /* ---------- reading ---------- */
  /* base is what both sides last agreed on. Lists of things with ids are joined thing by thing, lists of names or ids one by one, the rest field by field; where both changed the same field, this device's stands */
  function merge3(base, mine, theirs) {
    if (J(mine) === J(base)) return clone(theirs); if (J(theirs) === J(base) || J(mine) === J(theirs)) return mine;
    if (isObj(mine) && isObj(theirs)) { const o = {}; for (const f of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = merge3(base?.[f], mine[f], theirs[f]); if (v !== undefined) o[f] = v; } return o; }
    const words = a => Array.isArray(a) && a.every(x => typeof x === 'string'); if (words(mine) && words(theirs)) return mergeWords(words(base) ? base : [], mine, theirs);
    const ids = a => Array.isArray(a) && a.every(x => isObj(x) && x.id); if (!ids(mine) || !ids(theirs)) return mine;
    const by = (a, id) => (Array.isArray(a) ? a : []).find(x => x.id === id), out = [];
    for (const t of theirs) { const m = by(mine, t.id), b = by(base, t.id); if (m) out.push(merge3(b, m, t)); else if (!b) out.push(clone(t)); }        // in the base but not here: deleted here
    for (const m of mine) { const b = by(base, m.id); if (!by(theirs, m.id) && (!b || J(m) !== J(b))) out.push(m); }                                   // new here, or changed here and deleted there
    return out;
  }
  /* the shooting order, who is in a shot, …: whoever moved things decides the order (this device, if both did); what either side added or took out counts */
  function mergeWords(base, mine, theirs) {
    const moved = J(mine.filter(x => base.includes(x))) !== J(base.filter(x => mine.includes(x))), [lead, other] = moved ? [mine, theirs] : [theirs, mine];
    const out = lead.filter(x => other.includes(x) || !base.includes(x));
    other.forEach((x, i) => { if (!out.includes(x) && !base.includes(x)) { const k = out.indexOf(other[i - 1]); out.splice(i ? (k < 0 ? out.length : k + 1) : 0, 0, x); } });
    return out;
  }
  function mergeInto(local, remote, path, meta) {
    const have = synced[path] || {};
    for (const f of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      if (f === '_o' || (meta && KINDS.includes(f))) continue;
      if (J(remote[f]) === J(have[f])) continue;                      // the server didn't change this field
      if (synced[path] && J(strip(local[f])) !== J(have[f])) { if (local[f] && remote[f] && typeof local[f] === 'object' && typeof remote[f] === 'object') local[f] = clone(merge3(have[f], local[f], remote[f])); continue; } // changed here and not sent yet: keep ours
      if (f in remote) local[f] = clone(remote[f]); else delete local[f];
    }
  }
  function ensureProject(pid) {
    let d = S.shoots.find(x => x.id === pid);
    if (!d) { d = { id: pid }; KINDS.forEach(k => { d[k] = []; }); S.shoots.push(d); }
    return d;
  }
  function onProjects(snap) {
    if (!decided) {
      if (snap.metadata.fromCache) return;            // decide on the server's answer, not a saved copy
      decided = true; clearTimeout(decideT);
      remoteChanged = true;
      if (!ever && snap.size) {                       // first connect: keep anything made here, drop only the untouched starter
        S.shoots = S.shoots.filter(d => !untouched(d)); synced = {}; toast('Joined your projects from your other devices');
      }
      ever = true;
      const ids = new Set(snap.docs.map(x => x.id));
      S.shoots = S.shoots.filter(d => { if (synced['projects/' + d.id] && !ids.has(d.id)) { dropSynced(d.id); return false; } return true; });
      snap.docs.forEach(applyMeta);
    } else {
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') { const p = 'projects/' + ch.doc.id; if (snap.docs.some(x => x.id === ch.doc.id)) continue; if (deleting.delete(p) || !synced[p]) continue; S.shoots = S.shoots.filter(d => d.id !== ch.doc.id); dropSynced(ch.doc.id); remoteChanged = true; }
        else applyMeta(ch.doc);
      }
    }
    if (!S.shoots.length) S.shoots.push(blankProject());
    if (seek()) remoteChanged = true;
    if (!S.shoots.some(d => d.id === S.cur)) S.cur = S.shoots[0].id;
    ensureSub(); afterRemote();
  }
  function untouched(d) { return !d.shots.length && !d.takes.length && !d.actors.length && !d.props.length && !d.gear.length && !d.locations.length && !(d.sets || []).length; }
  function applyMeta(doc) {
    const p = 'projects/' + doc.id, r = newer(p, doc.data()); if (!r || deleting.has(p)) return;
    if (synced[p] && !S.shoots.some(x => x.id === doc.id)) { synced[p] = clone(r); return; }     // deleted here, not sent yet: news of it must not bring it back empty
    if (J(r) !== J(synced[p])) remoteChanged = true;
    mergeInto(ensureProject(doc.id), r, p, true);
    synced[p] = clone(r);
  }
  function dropSynced(pid) { whole.delete(pid); const pre = 'projects/' + pid; Object.keys(synced).forEach(k => { if (k === pre || k.startsWith(pre + '/')) delete synced[k]; }); }
  function onEntities(pid, kind, snap, first) {
    const d = S.shoots.find(x => x.id === pid); if (!d) return;
    applyList(d[kind] = d[kind] || [], `projects/${pid}/${kind}`, snap, first);
  }
  function onLibrary(snap, first) {                  // added 3D props: redraw an open 3D set, and say which requests are ready
    const was = J(S.library), asked = new Set((S.library || []).filter(e => e.kind === 'ask').map(e => e.id)), keep = remoteChanged;
    applyList(S.library = S.library || [], 'library', snap, first); remoteChanged = keep; persistLocal();
    if (J(S.library) !== was) window.RCBuilder?.libraryChanged(S.library.filter(e => asked.has(e.id) && e.kind !== 'ask').map(e => e.name || 'Your prop'));
  }
  function applyList(arr, base, snap, first) {
    const at = places(arr, base);                      // keep this device's order unless the server moved an item
    for (const ch of snap.docChanges()) {
      const p = `${base}/${ch.doc.id}`;
      if (ch.type === 'removed') {
        if (snap.docs.some(x => x.id === ch.doc.id)) continue; deleting.delete(p);
        const i = arr.findIndex(e => e.id === ch.doc.id); if (i >= 0 && synced[p]) { arr.splice(i, 1); remoteChanged = true; }   // without a synced copy it is the echo of our own delete, already undone here
        delete synced[p]; continue;
      }
      const r = newer(p, ch.doc.data()); if (!r || deleting.has(p)) continue;                     // still there only because our delete is on its way
      let e = arr.find(x => x.id === ch.doc.id); if (!e && synced[p]) { synced[p] = clone(r); continue; }                                   // the same for one item
      if (J(r) !== J(synced[p])) remoteChanged = true;
      if (!e) { e = { id: ch.doc.id }; arr.push(e); }
      const was = J(synced[p] && synced[p]._o);
      mergeInto(e, r, p, false);
      if (J(r._o) !== was || !at.has(e.id)) at.set(e.id, r._o ?? 1e9);
      synced[p] = clone(r);
    }
    if (first) {                                     // gone from the server while this device wasn't listening
      const ids = new Set(snap.docs.map(x => x.id));
      for (const e of [...arr]) { const p = `${base}/${e.id}`; if (synced[p] && !ids.has(e.id) && !inflight.has(p)) { arr.splice(arr.indexOf(e), 1); delete synced[p]; remoteChanged = true; } }
    }
    arr.sort((a, b) => before(at.get(a.id), a.id, at.get(b.id), b.id) ? -1 : 1);
  }
  function ensureSub() {
    if (!db || !decided) return;
    const pid = S.shoots.some(d => d.id === S.cur) ? S.cur : S.shoots[0]?.id;
    if (pid === curPid) return;
    curUnsubs.forEach(u => u()); curUnsubs = []; curPid = pid;
    if (!pid) return;
    const here = new Set();
    for (const k of KINDS) {
      let first = true;
      curUnsubs.push(db.collection(`projects/${pid}/${k}`).onSnapshot(snap => {
        const f = first && !snap.metadata.fromCache; if (f) first = false;
        onEntities(pid, k, snap, f); if (!snap.metadata.fromCache && here.add(k).size === KINDS.length && !whole.has(pid)) { whole.add(pid); remoteChanged = true; }
        afterRemote();
      }, onErr));
    }
  }
  /* Only the open project is listened to. RC.whole: does this device have all of a project; RC.load: fetch all of one now: true at once when it is here, else a promise (false when it can't) */
  const shared = pid => !!db && !!synced['projects/' + pid];
  RC.whole = pid => whole.has(pid) || !(booting || shared(pid) || (RC.status === 'connecting' && !ever));
  RC.load = pid => !shared(pid) || (pid === curPid && whole.has(pid) && RC.status !== 'offline') || fetchAll(pid);
  async function fetchAll(pid) {
    try {
      const got = await Promise.race([Promise.all(KINDS.map(k => db.collection(`projects/${pid}/${k}`).get())), new Promise((_, no) => setTimeout(no, 10000))]);
      if (got.some(s => s.metadata?.fromCache) || !S.shoots.some(d => d.id === pid)) return false;
      KINDS.forEach((k, i) => onEntities(pid, k, { docs: got[i].docs, docChanges: () => got[i].docs.map(doc => ({ type: 'added', doc })) }, true));
      whole.add(pid); loaded.set(pid, Date.now()); afterRemote(); return true;
    } catch { return false; }
  }
  const loaded = new Map(); let freshening = false;
  RC.freshen = async () => {                         // for the Projects page: every project's numbers, each looked up at most once in five minutes
    if (freshening || !db || !decided) return; freshening = true;
    try { for (const d of [...S.shoots]) if (d.id !== curPid && shared(d.id) && !(Date.now() - loaded.get(d.id) < 3e5) && !(await RC.load(d.id))) break; } finally { freshening = false; }
  };
  let wanted = null, missed = false;                                 // a scanned code names its project, which may not have arrived yet
  function seek() {                                  // true when it opened another project
    if (!wanted) return false;
    if (S.shoots.some(d => d.id === wanted)) { const other = S.cur !== wanted; S.cur = wanted; wanted = null; return other; }
    if (decided && !missed) { missed = true; toast('The project of that code isn’t here. It may have been deleted, or belong to another Claude account.'); }
    return false;
  }
  RC.show = pid => { wanted = pid; missed = false; if (seek()) RC.changed(); };
  function stopListening() { if (projUnsub) projUnsub(); projUnsub = null; if (libUnsub) libUnsub(); libUnsub = null; curUnsubs.forEach(u => u()); curUnsubs = []; curPid = null; }
  function listen() {                               // (re)start every listener; the first answer is treated like a fresh start
    stopListening(); decided = false; clearTimeout(decideT);
    decideT = setTimeout(() => { if (!decided) setStatus('offline'); }, 10000);
    projUnsub = db.collection('projects').onSnapshot(snap => { resubN = 0; onProjects(snap); }, onErr);
    let first = true;
    libUnsub = db.collection('library').onSnapshot(snap => { const f = first && !snap.metadata.fromCache; if (f) first = false; onLibrary(snap, f); schedule(400); }, onErr);
  }
  function onErr(e) {
    if (e && (e.code === 'revoked' || e.code === 'not_granted' || e.code === 'capability_disabled')) { stopListening(); db = null; setStatus('local'); return; }
    setStatus('offline'); if (resubT) return;          // every listener reports the same drop: one retry for all of them
    resubT = setTimeout(() => { resubT = null; if (db) listen(); }, Math.min(60000, 3000 * 2 ** Math.min(resubN++, 4)));
  }
  // redraw only when another device changed something: this device's own saves come back too, and redrawing for them
  // made an open panel flicker
  let remoteChanged = false;
  function afterRemote() { persistLocal(); if (remoteChanged) { remoteChanged = false; requestRender(); } schedule(400); }

  /* ---------- drawing a remote change without disturbing typing ---------- */
  let rPend = false, rT = null;
  let touched = 0;                                   // a finger on the page, or a list still gliding after it: a redraw would stop it dead
  for (const [n, ms] of [['touchstart', 5000], ['touchmove', 5000], ['touchend', 700], ['touchcancel', 0]]) addEventListener(n, () => { touched = Date.now() + ms; }, { passive: true, capture: true });
  function busy() {
    if (Date.now() < touched) return true;
    const a = document.activeElement;
    if (a && a !== document.body && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return true;
    return !!document.querySelector('.pop, .dlg, .lb, .modal, .dragging');
  }
  function requestRender() { rPend = true; clearTimeout(rT); rT = setTimeout(tryRender, 60); }
  function tryRender() { if (!rPend) return; if (busy()) { rT = setTimeout(tryRender, 700); return; } rPend = false; render(); }

  /* ---------- pictures: upload, then share the file's address ---------- */
  let upBusy = false, upT = null, upFails = 0;
  async function uploadPics() {
    if (!assets || upBusy) return; upBusy = true; let n = 0, bad = 0;
    try {
      const todo = []; walkObjs(S.shoots, o => { if (typeof o.img === 'string' && o.img.startsWith('data:') && !o.asset) todo.push(o); });
      const done = new Map();
      for (const o of todo) {
        let a = done.get(o.img); try {
        if (!a) { const [h, b] = o.img.split(','), blob = new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: h.slice(5).split(';')[0] });   // not fetch(): claude.ai doesn't let a page fetch data: addresses
          a = await assets.upload(blob); done.set(o.img, a); }
        o.img = a.url || ('/_blob/' + a.id); o.asset = a.id; n++; } catch { bad++; }                    // one that fails doesn't hold up the rest
      }
      for (const e of S.library || []) {               // a 3D file added here: send it so the other devices can load it
        if (e.kind !== 'model' || e.src) continue; try { const t = await IDB.get('model:' + e.id); if (!t) continue;
        const a = await assets.upload(new Blob([t], { type: 'application/json' })); e.src = a.url || ('/_blob/' + a.id); e.asset = a.id; n++; } catch { bad++; }
      }
      if (bad) throw 0; upFails = 0;
    } catch { if (++upFails <= 5) { clearTimeout(upT); upT = setTimeout(uploadPics, 15000); } }
    finally { upBusy = false; if (n) RC.changed(); }
  }

  /* ---------- hooks for the app ---------- */
  RC.changed = () => { persistLocal(); if (db) { ensureSub(); schedule(400); clearTimeout(upT); upT = setTimeout(uploadPics, 200); } };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { persistLocal(true); flush(); } });
  addEventListener('pagehide', () => persistLocal(true));

  const booted = s => { booting = false; setStatus(s); requestRender(); };
  const loadScript = src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = res; document.head.append(s); });
  async function start() {
    try {
      await IDB.open();
      const st = await IDB.get('state');
      if (st && st.S && st.S.shoots) { S = st.S; synced = st.synced || {}; ever = !!st.ever; (st.whole || [...new Set(Object.keys(synced).filter(k => k.split('/').length === 4).map(k => k.split('/')[1]))]).forEach(p => whole.add(p)); render(); }
      else persistLocal(true);
      try { localStorage.removeItem(KEY); } catch {}       // the browser database holds it now
    } catch { IDB.db = null; }
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
    if (MOCK) await loadScript('dev/mockdb.js');
    if (!(window.claude && typeof window.claude.use === 'function')) { booted('local'); return; }
    booted('connecting');
    try { [db, assets] = await Promise.all([window.claude.use('db'), window.claude.use('assets')]); } catch { db = null; }
    if (!db) { setStatus('local'); return; }
    listen();
    uploadPics();
  }
  start();
})();
