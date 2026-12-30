/* PART saving.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Saving: what is written when, each note's save state, and the whole-file box.
   Needs: core, tabs, marks, notes, attachments, cards, input, send
   Gives: GROUPS, itemDoc, isNote, textList, fromDoc, setSave, showSave, stillConnecting, sizeChip, sleep, enqueue, flushAll, saves, rec, isDirty, addPending, saveSoon, saveNow, flush, writeNote, removeNow, remoteRemoved, saveLocal, loadLocal, ovSeen, ovRec, ovMine, paintOvSaid, ovSave, ovToggle */
  // ---------- saving: the page writes only the fields it changed, so Claude's replies are never overwritten ----------
  const GROUPS = { text: ["text", "edited", "past"], items: ["items", "v"], color: ["color"], status: ["status"], time: ["t", "t2", "tc"], atts: ["atts", "vids"] };
  function itemDoc(it) {
    const o = { kind: it.kind, color: it.color };
    if (it.kind === "pen") o.p = it.p.map(Math.round);
    else { o.x = Math.round(it.x); o.y = Math.round(it.y); }
    if (it.x2 != null) { o.x2 = Math.round(it.x2); o.y2 = Math.round(it.y2); }
    if (it.kind === "text") o.label = it.label || "";
    return o;
  }
  function toDoc(m) {
    const o = { v: 2, n: m.n, img: m.img, text: m.text || "", status: m.status || "open", at: m.at || new Date().toISOString(), items: m.items.map(itemDoc) };
    if (m.by) o.by = m.by;
    o.color = COLORS[m.color] ? m.color : null;                 // null clears a colour an undo took back
    if (m.reply) o.reply = m.reply;
    if (m.edited) o.edited = m.edited;
    if (m.past && m.past.length) o.past = m.past.slice();
    if (m.t != null) { o.t = +m.t.toFixed(3); o.tc = m.tc || tcOf(m.t, fpsOf(imgById(m.img))); }
    if (m.t2 != null) o.t2 = +m.t2.toFixed(3);
    o.atts = (m.atts || []).slice();
    o.vids = (m.vids || []).slice();
    return o;
  }
  const isNote = (m) => !!(m && (m.items.length || m.t != null || (m.text || "").trim() || attCount(m)));   // not a probe doc, say
  const isNum = (v) => typeof v === "number" && isFinite(v);
  function itemFrom(o) {
    if (!o || !KIND[o.kind]) return null;
    const it = { kind: o.kind, color: okColor(o.color) };
    if (o.kind === "pen") { if (!Array.isArray(o.p) || o.p.length < 2) return null; it.p = o.p.slice(); return it; }
    if (!isNum(o.x) || !isNum(o.y)) return null;
    it.x = o.x; it.y = o.y;
    if (o.kind === "arrow" || o.kind === "box") { if (!isNum(o.x2) || !isNum(o.y2)) return null; it.x2 = o.x2; it.y2 = o.y2; }
    if (o.kind === "text") { it.label = String(o.label || ""); if (!it.label.trim()) return null; }
    return it;
  }
  const textList = (l) => (Array.isArray(l) ? l.filter((t) => typeof t === "string" && t) : []);
  function fromDoc(id, d) {
    const m = { id, n: d.n | 0, img: d.img || (IMAGES[0] && IMAGES[0].id), text: "", status: d.status === "done" ? "done" : "open", at: d.at || "",
      by: d.by || null, reply: d.reply || "", edited: d.edited || "", past: textList(d.past), items: [], color: COLORS[d.color] ? d.color : null,
      t: isNum(d.t) ? d.t : null, t2: isNum(d.t2) ? d.t2 : null, tc: d.tc || "", atts: picIds(d.atts), vids: picIds(d.vids) };
    if (Array.isArray(d.items)) {
      m.text = d.text || "";
      for (const o of d.items) { const it = itemFrom(o); if (it) m.items.push(it); }
    } else if (KIND[d.kind]) {                                // version 1: one mark per doc, and a text mark's words were its `text`
      m.legacy = true;
      const words = d.text || d.comment || "";
      if (d.kind === "pen") {
        for (const s of d.strokes || []) { const p = Array.isArray(s) ? s : s && s.p; if (Array.isArray(p) && p.length >= 2) m.items.push({ kind: "pen", color: okColor(d.color), p: p.slice() }); }
      } else { const it = itemFrom(Object.assign({}, d, { label: words })); if (it) m.items.push(it); }
      if (d.kind !== "text") m.text = words;
    }
    return m;
  }
  const SAVE_TEXT = { connecting: "Connecting…", saving: "Saving…", saved: "Saved", local: "Saved in this browser only",
    error: "Last change not saved. Check your connection; it's tried again.", lost: "Lost the link to the board. Reconnecting…" };
  // The chip's state is its data-state alone, set only here: connecting, saving, saved (for a moment after a save), idle
  // (nothing to say: hidden), error, lost, local (notes kept in this browser only) or snapshot. "Saved" turns idle after
  // SAVED_SHOWN_MS; a save reported while idle or still connecting (nothing new was saved) goes straight to idle.
  const SAVED_SHOWN_MS = 1600;
  let idleTimer = 0;
  function setSave(state) {
    const was = saveChip.dataset.state;
    if (state === "saved" && (was === "idle" || was === "connecting")) state = "idle";
    if (state === was) return;                                           // a "Saved" already showing keeps its timer
    clearTimeout(idleTimer);
    saveChip.dataset.state = state;
    if (state === "idle") return;
    saveChip.textContent = state === "snapshot" ? "Saved copy · " + (SNAP && SNAP.savedAt ? dateText(SNAP.savedAt) : "read-only") : SAVE_TEXT[state];
    if (state === "saved") idleTimer = setTimeout(() => setSave("idle"), SAVED_SHOWN_MS);
  }
  // the chip, from where things stand: a write under way, else a write that didn't go (until it goes), else a live link that
  // is down (until it is back), else all saved (or kept in this browser)
  function showSave() {
    if (mode === "snapshot" || (mode === "connecting" && !inflight)) return;
    setSave(inflight ? "saving" : retries.size ? "error" : lost.size ? "lost" : mode === "db" ? "saved" : "local");
  }
  // Send, a pasted picture or closing a tab before the store has answered: say so (true) instead of going on
  function stillConnecting() {
    if (mode !== "connecting") return false;
    toast("Still connecting. Try again in a moment.");
    return true;
  }
  // The labels that come and go while typing (Connecting…, Saving…, Saved) differ in width: the chip's min-width is the
  // widest of them, measured before anything is saved and again once the web font is in, so it never changes size while
  // typing. A longer message (a change not saved) may widen it for as long as it shows.
  function sizeChip() {
    const st = saveChip.dataset.state, txt = saveChip.textContent;
    let w = 0;
    for (const k of ["connecting", "saving", "saved"]) { saveChip.dataset.state = k; saveChip.textContent = SAVE_TEXT[k]; w = Math.max(w, saveChip.getBoundingClientRect().width); }
    saveChip.dataset.state = st; saveChip.textContent = txt;
    if (w) saveChip.style.minWidth = Math.ceil(w) + "px";
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // One write queue per doc (a note's id, "__overall_<file id>", "__tab_<tab>", "__taborder"): one write at a time per doc,
  // in order. A doc whose last write failed is in `retries` (the chip shows the error) until a write to it goes: it is tried
  // again by itself after 2, 6 and 18 s, as soon as the browser is back online, and with the next change.
  const retries = new Map();                   // key -> { fn, n, timer }
  function enqueue(key, fn) {
    const r = retries.get(key); if (r) { clearTimeout(r.timer); r.timer = 0; }
    inflight++; showSave();
    const run = async () => { try { await fn(); } catch (e) { if (e && e.code === "unavailable") { await sleep(400 + Math.random() * 600); await fn(); } else throw e; } };
    const p = (queues.get(key) || Promise.resolve()).then(run).then(() => { retries.delete(key); return true; }, (e) => {
      console.warn("save failed", e);
      const t = retries.get(key) || { n: 0, timer: 0 }; t.fn = fn; retries.set(key, t);
      if (e && e.code === "quota_exceeded" && !t.n) toast("This board's note storage is full. Delete a few notes, then try again.");
      if (t.n < 3 && !t.timer) t.timer = setTimeout(() => { t.timer = 0; t.n++; enqueue(key, t.fn); }, 2000 * 3 ** t.n);
      return false;
    }).finally(() => {
      inflight--;
      if (queues.get(key) === p) queues.delete(key);
      showSave();
    });
    queues.set(key, p);
    return p;
  }
  // a doc nothing needs to write any more (a note deleted before its first write went): its error and its retries go too
  function forget(key) { const r = retries.get(key); if (r) clearTimeout(r.timer); if (retries.delete(key)) showSave(); }
  addEventListener("online", () => { for (const [key, r] of retries) enqueue(key, r.fn); });
  // everything still waiting (a typing pause, the store not answering yet) goes now: on leaving, and once connected
  function flushAll() { for (const id of [...saves.keys()]) flush(id); for (const id of [...ovMeta.keys()]) ovFlush(id); }

  // ---------- each note's save state ----------
  // rec(id), a note's save record: stored (the store has its doc: a first write went, or the doc came from the store; until
  // then every write is a set of the whole note, so a first write that failed goes again in full, never as an update to a
  // doc that isn't there), groups (fields changed, not sent yet), flying (the fields of the write under way), timer (typing
  // waits 600 ms), queued (a write waits its turn; it takes every change made by then), gone (the doc was removed elsewhere
  // while a write of ours was on its way: settled when that write is).
  const saves = new Map();
  function rec(id) { let s = saves.get(id); if (!s) saves.set(id, (s = { stored: false, groups: new Set(), flying: null, timer: 0, queued: false, gone: false })); return s; }
  // new (not in the store yet) · dirty (changes waiting) · saving · failed (tried again by itself, and with the next change) ·
  // clean · deleted
  function noteState(id) {
    if (!marks.has(id)) return "deleted";
    const s = saves.get(id);
    if (!s) return "clean";
    if (retries.has(id)) return "failed";
    if (s.flying || s.queued) return "saving";
    if (s.groups.size) return s.stored ? "dirty" : "new";
    return "clean";
  }
  // anything of the note's own waiting, under way or not saved: copies arriving from the store leave those fields alone
  const isDirty = (id) => !["clean", "deleted"].includes(noteState(id));
  function addPending(id, group) { rec(id).groups.add(group); }
  function saveSoon(id, group, ms = 600) { const s = rec(id); s.groups.add(group); clearTimeout(s.timer); s.timer = setTimeout(() => { s.timer = 0; flush(id); }, ms); }
  function saveNow(id, group) { rec(id).groups.add(group); flush(id); }
  function flush(id) {
    const s = saves.get(id); if (!s) return;
    clearTimeout(s.timer); s.timer = 0;
    if (!marks.has(id) || !s.groups.size) return;
    if (mode === "local") { s.groups.clear(); saveLocal(); return; }
    if (mode !== "db") return;                                   // still connecting: sent once the store answers
    if (!s.queued) { s.queued = true; enqueue(id, () => writeNote(id)); }
  }
  // a note's write, made when its turn comes, with every change made by then: a set of the whole note until the store has
  // it, then an update of the changed fields only. A note deleted here has its doc deleted.
  async function writeNote(id) {
    const s = saves.get(id); if (!s) return;
    s.queued = false;
    const m = marks.get(id);
    if (!m) { if (s.stored) await col.doc(id).delete(); if (!marks.has(id)) saves.delete(id); return; }
    const groups = s.groups;
    if (groups.size) {
      clearTimeout(s.timer); s.timer = 0;
      s.groups = new Set(); s.flying = groups;
      try {
        if (!s.stored) { m.legacy = false; await col.doc(id).set(toDoc(m)); s.stored = true; s.gone = false; }
        else {
          if (groups.has("all")) for (const g of Object.keys(GROUPS)) groups.add(g);
          if (m.legacy) { groups.add("items"); groups.add("text"); m.legacy = false; }   // first change to a version-1 doc: store it in the note shape
          const doc = toDoc(m), patch = {};
          for (const g of groups) for (const k of GROUPS[g] || []) if (doc[k] !== undefined) patch[k] = doc[k];
          if (Object.keys(patch).length) await col.doc(id).update(patch);
        }
      } catch (e) {
        if (!s.gone) { for (const g of groups) s.groups.add(g); throw e; }   // sent again: by itself shortly, and with the next change
      } finally { s.flying = null; }
    }
    if (s.gone) dropRemote(id);                                  // removed elsewhere while this was on its way: it goes here too
  }
  function removeNow(id) {
    const s = saves.get(id);
    if (s) { clearTimeout(s.timer); s.timer = 0; s.groups.clear(); }
    if (mode === "db" && s && (s.stored || queues.has(id))) enqueue(id, () => writeNote(id));   // after any write still on its way
    else { saves.delete(id); forget(id); if (mode === "local") saveLocal(); }
  }
  // a note removed elsewhere (by Claude, another viewer, this board open in another tab) goes here too, with whatever of it
  // was still waiting to be saved; if it was in hand, its box closes and a short notice says so
  function dropRemote(id) {
    const m = marks.get(id), s = saves.get(id); if (!m) return;
    const inHand = [activeId, draftId, focusId].includes(id) || !!(tdraft && tdraft.id === id);
    if (s) clearTimeout(s.timer);
    saves.delete(id); forget(id); dropSteps(id);
    release(id); marks.delete(id);
    if (inHand) toast("Note #" + m.n + " was deleted elsewhere.");
    renderAll();
  }
  // a removal from the store. A write of ours still on its way settles it (an update then finds no doc); a doc the store never
  // confirmed (our own first write, rolled back) isn't a removal
  function remoteRemoved(id) {
    const s = saves.get(id);
    if (!marks.has(id) || !s || !s.stored) return;
    if (queues.has(id)) { s.gone = true; return; }
    dropRemote(id);
  }
  function saveLocal() {
    try {
      const out = { marks: sorted().map((m) => Object.assign(toDoc(m), { id: m.id })), overall: Object.fromEntries(overall), tabs: Object.fromEntries(tabState), tabOrder };
      if (offline) {                 // this visit couldn't reach the store and shows only its own notes: an earlier visit's stay stored
        const d = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null") || {};
        out.marks = (d.marks || []).filter((o) => o && !marks.has(o.id) && !tomb.has(o.id)).concat(out.marks);
        out.overall = Object.assign({}, d.overall, out.overall); out.tabs = Object.assign({}, d.tabs, out.tabs); out.tabOrder = tabOrder || d.tabOrder || null;
      }
      localStorage.setItem(LOCAL_KEY, JSON.stringify(out));
    } catch (_) {}
    setSave("local");
  }
  function loadLocal() {
    try {
      const d = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null");
      if (!d) return;
      for (const o of d.marks || []) if (!marks.has(o.id)) { const m = fromDoc(o.id, o); if (isNote(m)) marks.set(o.id, m); }
      for (const [k, v] of Object.entries(d.overall || {})) overall.set(k, v);
      for (const [k, v] of Object.entries(d.tabs || {})) tabState.set(k, v);
      if (Array.isArray(d.tabOrder)) tabOrder = d.tabOrder.map(String);
      if (cur) overallEl.value = overall.get(cur.id) || "";
    } catch (_) {}
    afterTabsChange(false);
  }

  // ---------- the whole-file box ----------
  // ovRec(id), a file's "Overall notes" record: reply, status, atts (Claude's side, and the box's pictures), exists
  // ("unknown" until the store answers: no set then, it could wipe a reply the page hasn't seen yet; then "yes" | "no"),
  // fields (changes not sent yet), flying (the write under way), timer (typing waits 600 ms, for each file on its own),
  // queued, said (the line beside the box's label). A field waiting or under way is this viewer's: a copy arriving from the
  // store doesn't overwrite it, so Claude replying while the reviewer types keeps their words.
  let ovSeen = false;                          // the store has listed the whole-file docs: a file it didn't list has none
  function ovRec(id) {
    let m = ovMeta.get(id);
    if (!m) ovMeta.set(id, (m = { reply: "", past: [], status: "open", atts: [], vids: [], exists: ovSeen ? "no" : "unknown", fields: null, flying: null, timer: 0, queued: false, said: "" }));
    return m;
  }
  const ovMine = (m, k) => !!((m.fields && k in m.fields) || (m.flying && k in m.flying));
  // The save status beside "Overall notes", by state: the short word shown, and the full sentence (the hover
  // hint, and what screen readers hear). A failed save shows its full sentence (see .ov-saved[data-state="failed"]).
  const OV_SAID = {
    saving: ["Saving…", "Saving. Claude reads it with the other notes once it's saved."],
    saved: ["Saved", "Saved. Claude reads it with the other notes."],
    local: ["Local", "Saved in this browser only: this copy has no database, so Claude can't read it. Copy all to send them."],
    offline: ["Local", "Saved in this browser only: the board couldn't reach its database this visit, so Claude can't read it yet. Copy all to send them."],
    failed: ["Not saved yet. Check your connection; it's tried again.", "Not saved yet. Check your connection; it's tried again."],
  };
  function paintOvSaid(state) {
    const el = $("#ovSaved"), [word, full] = OV_SAID[state] || ["", ""];
    el.dataset.state = state || ""; el.firstElementChild.textContent = word; el.lastElementChild.textContent = full;
    if (word !== full) el.dataset.tip = full; else delete el.dataset.tip;
    if (tipFor === el) { if (el.dataset.tip) showTip(el); else hideTip(); }   // a hint showing follows the change
  }
  function ovSaid(id, state) { ovRec(id).said = state; if (cur && cur.id === id) paintOvSaid(state); }
  function ovSave(id, fields, ms = 0) {
    const m = ovRec(id); m.fields = Object.assign(m.fields || {}, fields);
    clearTimeout(m.timer); m.timer = 0;
    if (ms) m.timer = setTimeout(() => { m.timer = 0; ovFlush(id); }, ms); else ovFlush(id);
  }
  function ovFlush(id) {
    const m = ovMeta.get(id); if (!m) return;
    clearTimeout(m.timer); m.timer = 0;
    if (!m.fields) return;
    if (mode === "local") { m.fields = null; saveLocal(); ovSaid(id, offline ? "offline" : "local"); return; }
    if (mode !== "db" || m.queued) return;                       // still connecting: sent once the store answers
    m.queued = true; enqueue("__overall_" + id, () => writeOv(id));
  }
  // a file's whole-file write, with every change made by then. Once the doc exists, an update (a set would wipe Claude's
  // reply); while that isn't known, an update too, and a set only when the store turns out to have no doc for the file
  async function writeOv(id) {
    const m = ovMeta.get(id); if (!m) return;
    m.queued = false;
    const fields = m.fields; if (!fields) return;
    m.fields = null; m.flying = fields;
    const doc = Object.assign({ img: id }, fields, { at: new Date().toISOString() });
    if (m.reply && ("text" in fields || "atts" in fields || "vids" in fields)) { doc.edited = doc.at; doc.status = "open"; m.status = "open"; doc.past = m.past = withPast(m); }   // changed after Claude's reply: open again
    const ref = ovCol.doc(id), whole = () => Object.assign({ status: "open", text: overall.get(id) || "", atts: m.atts, vids: m.vids }, doc);
    try {
      if (m.exists === "no") await ref.set(whole());
      else try { await ref.update(doc); }
      catch (e) { if (!e || e.code !== "invalid_argument" || (await ref.get()).exists) throw e; await ref.set(whole()); }
      m.exists = "yes";
      ovSaid(id, m.fields ? "saving" : "saved");
    } catch (e) {
      m.fields = Object.assign({}, fields, m.fields);            // sent again: by itself shortly, and with the next change
      ovSaid(id, "failed");
      throw e;
    } finally { m.flying = null; }
  }
  overallEl.addEventListener("input", () => {
    if (!cur || RO) return;
    overall.set(cur.id, overallEl.value);
    ovSave(cur.id, { text: overallEl.value }, 600);
    ovSaid(cur.id, "saving"); renderOv();
  });
  function ovToggle(id) {
    if (RO || mode !== "db") return;
    const m = ovRec(id); m.status = m.status === "done" ? "open" : "done"; renderOv();
    if (m.status === "open" && m.reply) { m.past = withPast(m); ovSave(id, { status: "open", past: m.past, edited: new Date().toISOString() }); } else ovSave(id, { status: m.status });
  }
  $("#ovToggle").addEventListener("click", () => { if (cur) ovToggle(cur.id); });

