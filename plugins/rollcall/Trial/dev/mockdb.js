/* RollCall trial: a stand-in for claude.ai's db and assets, for testing on localhost only. Never shipped.
   Holds: an in-browser copy of claude.ai's db and assets API. Needs: nothing. Gives: window.claude.use('db' | 'assets' | 'room') on localhost with ?mock.
   Loaded by sync.js when the page runs on localhost with ?mock in the address.
   Tabs share one store through localStorage + BroadcastChannel, so two tabs act as two devices.
   window.__mockOffline = true makes this tab's writes fail and stops it hearing other tabs.
   window.__mockNet, or the same on the page's own iframe before it loads (dev/rehearsal.js), makes the network real: write: ms a write takes;
   first(path): ms until a list answers for the first time; hear: ms until another device's change arrives; rate: [writes, ms] at most, more are refused; full: true takes nothing new.
   As on claude.ai a document over 256 KiB is refused. __mockWrites counts what this tab sent.
   window.__mockDropListeners() fails every listener once, as a dropped connection does. */
(() => {
  const KEY = 'rc.mockdb.v1', bc = new BroadcastChannel('rc-mockdb');
  let store = {}; try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const persist = () => localStorage.setItem(KEY, JSON.stringify(store));
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  // like the real server: documents come back with their fields sorted
  const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : (v && typeof v === 'object') ? Object.keys(v).sort().reduce((o, k) => { o[k] = sortKeys(v[k]); return o; }, {}) : v;
  const parent = p => p.split('/').slice(0, -1).join('/');
  let net0 = null; try { net0 = frameElement?.__mockNet; } catch {}
  const NET = window.__mockNet = Object.assign(window.__mockNet || {}, net0 || {}), sent = []; window.__mockWrites = 0;
  const lat = () => new Promise(r => setTimeout(r, (NET.write ?? 60) * (1 + Math.random())));
  const answer = l => { l.wait = true; setTimeout(() => { l.wait = false; notify(false); }, NET.first ? NET.first(l.path) : 50); };
  const listeners = new Set(); // {kind:'col'|'doc', path, fn, err, last: Map id->json}
  window.__mockDropListeners = () => { for (const l of [...listeners]) { listeners.delete(l); l.err && l.err({ code: 'unavailable' }); } };
  const snapDoc = (path, pending) => { const d = store[path]; return { id: path.split('/').pop(), exists: !!d, data: () => sortKeys(clone(d)), metadata: { fromCache: false, hasPendingWrites: !!pending } }; };
  function notify(pending) {
    if (window.__mockOffline || window.__mockDeaf) return;
    for (const l of listeners) {
      if (l.wait) continue;
      if (l.kind === 'doc') { const j = JSON.stringify(store[l.path] ?? null); if (j !== l.last) { l.last = j; l.fn(snapDoc(l.path, pending)); } continue; }
      const ids = Object.keys(store).filter(p => parent(p) === l.path).sort();
      const now = new Map(ids.map(p => [p.split('/').pop(), JSON.stringify(store[p])]));
      const changes = [];
      for (const [id, j] of now) { if (!l.last.has(id)) changes.push({ type: 'added', id }); else if (l.last.get(id) !== j) changes.push({ type: 'modified', id }); }
      for (const [id, j] of l.last) if (!now.has(id)) changes.push({ type: 'removed', id, body: JSON.parse(j) });
      if (!changes.length && l.sent) continue;
      l.last = now; l.sent = true;
      const docs = ids.map(p => snapDoc(p, pending));
      l.fn({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: !!pending },
        docChanges: () => changes.map(c => ({ type: c.type, doc: c.type === 'removed' ? { id: c.id, exists: true, data: () => c.body, metadata: {} } : snapDoc(l.path + '/' + c.id, pending) })) });
    }
  }
  const reread = () => { try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { store = {}; } };
  bc.onmessage = () => setTimeout(() => { if (window.__mockOffline || window.__mockDeaf) return; reread(); notify(false); }, NET.hear || 0);
  // like a real server: every write is applied to the one shared store (localStorage), an update merges fields there
  async function write(path, op, data) {
    await lat();
    if (window.__mockOffline) throw { code: 'unavailable', message: 'mock offline' };
    if (NET.rate) { const now = Date.now(); while (sent.length && now - sent[0] > NET.rate[1]) sent.shift(); if (sent.length >= NET.rate[0]) { window.__mockRefused = (window.__mockRefused || 0) + 1; throw { code: 'resource_exhausted', message: 'too many calls' }; } sent.push(now); }
    if (data && JSON.stringify(data).length > 262144) throw { code: 'invalid_argument', message: 'document over 256 KiB' };
    reread(); if (NET.full && op === 'set' && !store[path]) throw { code: 'quota_exceeded', message: 'the database is full' };
    window.__mockWrites++;
    if (op === 'update' && !store[path]) throw { code: 'invalid_argument', message: 'no such document' };
    if (op === 'delete') delete store[path]; else if (op === 'set') store[path] = data; else store[path] = merge(store[path], data);
    persist(); bc.postMessage(1); setTimeout(() => notify(false), 0);
  }
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) ? merge(a[k], b[k]) : b[k]; return o; };
  const docRef = path => ({
    id: path.split('/').pop(), path,
    get: async () => { await lat(); if (window.__mockOffline) throw { code: 'unavailable', message: 'mock offline' }; reread(); return snapDoc(path); },
    set: data => write(path, 'set', clone(data)),
    update: data => write(path, 'update', clone(data)),
    delete: () => write(path, 'delete'),
    onSnapshot(fn, err) { const l = { kind: 'doc', path, fn, err, last: undefined }; listeners.add(l); answer(l); return () => listeners.delete(l); },
    collection: p => colRef(path + '/' + p),
  });
  const colRef = path => ({
    path, doc: id => docRef(path + '/' + (id || Math.random().toString(36).slice(2, 10))),
    get: async () => { await lat(); if (window.__mockOffline) throw { code: 'unavailable', message: 'mock offline' }; reread(); const docs = Object.keys(store).filter(p => parent(p) === path).sort().map(p => snapDoc(p)); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [] , metadata: { fromCache: false } }; },
    onSnapshot(fn, err) { const l = { kind: 'col', path, fn, err, last: new Map(), sent: false }; listeners.add(l); answer(l); return () => listeners.delete(l); },
  });
  const db = { doc: docRef, collection: colRef };
  const assets = { upload: async blob => { await lat(); if (window.__mockOffline) throw { code: 'unavailable' }; const url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); const id = 'mock' + Math.random().toString(36).slice(2, 9); return { id, url, sizeBytes: blob.size, contentType: blob.type }; } };
  const user = { id: async () => 'mock-user', isOwner: async () => true, canEdit: async () => true, can: async () => true };
  // the live room: every tab's presence goes to the others through a BroadcastChannel
  const rc = new BroadcastChannel('rc-mockroom'), me = 'p' + Math.random().toString(36).slice(2, 9), others = new Map(), hear = new Set(); let mine = {};
  const peers = () => [{ peer: me, sameTab: true, isMe: true, presence: mine, updatedAt: Date.now() }, ...others.values()], ring = () => hear.forEach(f => f({ peers: peers(), joined: [], left: [], updated: [] }));
  rc.onmessage = e => { if (e.data.bye) others.delete(e.data.peer); else others.set(e.data.peer, { peer: e.data.peer, sameTab: false, isMe: true, presence: e.data.presence, updatedAt: Date.now() }); ring(); };
  addEventListener('pagehide', () => rc.postMessage({ peer: me, bye: true }));
  const room = { presence: async p => { mine = { ...mine, ...p }; rc.postMessage({ peer: me, presence: mine }); }, peers, canSendToClaudeSession: async () => window.__mockChat ? 'available' : 'no_session', sendToClaudeSession: async (d, o) => { if (window.__mockChat === 'refuse') throw { code: 'claude_unavailable' }; (window.__sentToClaude ||= []).push({ d, o }); return { to: 'pane' }; }, onPeers: f => { hear.add(f); setTimeout(ring); return () => hear.delete(f); }, connected: () => true };
  window.__mockPhone = (s, id = 'test') => { if (s) others.set(id, { peer: id, sameTab: false, presence: { phone: s }, updatedAt: Date.now() }); else others.delete(id); ring(); };
  window.__mockReset = () => { store = {}; persist(); };
  // back online; with a number, this device can send at once but hears what it missed only after that many ms
  window.__mockOnline = (after = 0) => { window.__mockOffline = false; if (!after) { reread(); notify(false); return; } window.__mockDeaf = true; setTimeout(() => { window.__mockDeaf = false; reread(); notify(false); }, after); };
  window.claude = { use: async name => ({ db, assets, user, room })[name] ?? null };
})();
