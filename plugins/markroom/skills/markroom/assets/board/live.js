/* PART live.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The live board: connecting to the store, its listeners, and rounds added without a republish.
   Needs: core, files, tabs, notes, attachments, cards, saving, input, send, menus, compare, guides, panel, start
   Gives: connect, busy, linkWait, interacted, goTo, arrive */
  // ---------- connecting ----------
  async function connect() {
    if (SNAP) {
      mode = "snapshot";
      for (const d of SNAP.marks || []) { const m = d && fromDoc(d.id, d); if (isNote(m)) marks.set(d.id, m); }
      for (const [k, v] of Object.entries(SNAP.overall || {})) {
        overall.set(k, v.text || "");
        Object.assign(ovRec(k), { reply: v.reply || "", past: textList(v.past), status: v.status === "done" ? "done" : "open", atts: picIds(v.atts), vids: picIds(v.vids) });
      }
      for (const [id, uri] of Object.entries(SNAP.assets || {})) assetUrls.set(id, uri);   // the pictures and videos in notes, embedded
      if (cur) overallEl.value = overall.get(cur.id) || "";
      setSave("snapshot"); renderAll(); renderOv();
      return;
    }
    const has = !!(window.claude && window.claude.use);
    const use = has ? (n) => window.claude.use(n).catch(() => null) : () => Promise.resolve(null);
    const usersP = use("user");
    // The store. null is a plain answer (a local copy, a signed-out viewer: this browser keeps the notes). A failed answer is
    // asked again after 1, 2 and 4 s before the board falls back to this browser for the visit.
    let db = null, failedDb = false;
    for (let i = 0; has; i++) {
      try { db = await window.claude.use("db"); failedDb = false; break; }
      catch (e) { failedDb = true; console.warn("db", e); if (i === 3) break; await sleep(1000 * 2 ** i); }
    }
    users = await usersP;
    if (users) { try { myId = await users.id(); } catch (_) { myId = null; } for (const m of marks.values()) if (!m.by) m.by = myId; }
    if (!db) {
      mode = "local"; offline = failedDb;
      try { takeKeys(JSON.parse(localStorage.getItem(KEYS_KEY) || "null")); } catch (_) {}      // shortcuts changed here without a store
      if (offline) renderAll(); else loadLocal();               // after a failed connect only this visit's notes show (see saveLocal)
      flushAll(); renderOv(); showSave();
      toast(offline ? "Couldn't reach this board's notes. Notes you make now stay in this browser only; reload to try again."
        : "Notes are kept in this browser only here. Use Copy all to send them to Claude.");
      return;
    }
    col = db.collection("marks"); ovCol = db.collection("overall"); tabCol = db.collection("tabs"); layoutCol = db.collection("layout");
    commentsP = use("comments").then((c) => { commentsNs = c; });   // Send to Claude; null where the board doesn't declare it
    assetsP = use("assets").then((a) => { assetsNs = a; });         // pictures and videos in notes; null for viewers who can't edit, or a board without "assets"
    mode = "db";
    flushAll();                                                  // notes and whole-file notes written while connecting
    listen("marks", col, onMarks);
    listen("overall", ovCol, onOverall);
    listen("tabs", tabCol, onTabs);
    listen("layout", layoutCol, onLayout);
    listen("rounds", db.collection("rounds"), onRounds);
  }
  // A live listener. If it dies (the page's host stopped answering, say), it is opened again after 1, 2, 4… up to 30 s, and
  // the chip says the link is down until a snapshot comes through. next(snap, again): `again` marks the first snapshot of a
  // listener opened again, which lists everything there is (what was removed meanwhile doesn't come as a change).
  function listen(name, ref, next) {
    let tries = 0;
    const open = (again) => ref.onSnapshot((snap) => {
      tries = 0;
      if (lost.delete(name)) showSave();
      next(snap, again); again = false;
    }, (e) => {
      console.warn(name, e); lost.add(name); showSave();
      if (!e || (e.code !== "revoked" && e.code !== "invalid_argument")) setTimeout(() => open(true), Math.min(30000, 1000 * 2 ** tries++));
    });
    open(false);
  }
  // the notes in the store, live. A note with changes of its own waiting or under way keeps those fields and takes the rest.
  function onMarks(snap, again) {
    let changed = false;
    const seen = again ? new Set() : null;
    for (const ch of snap.docChanges()) {
      const id = ch.doc.id;
      if (ch.type === "removed") { if (marks.has(id)) { remoteRemoved(id); changed = true; } continue; }
      if (seen) seen.add(id);
      if (tomb.has(id)) continue;
      const d = ch.doc.data(); if (!d) continue;
      const remote = fromDoc(id, d); if (!isNote(remote)) continue;
      const s = rec(id);
      if (!(ch.doc.metadata && ch.doc.metadata.hasPendingWrites)) { s.stored = true; s.gone = false; }   // the store has it, not only our own write
      const local = marks.get(id), before = local && local.items;
      if (local && isDirty(id)) {
        const mine = new Set([...s.groups, ...(s.flying || [])]);
        if (!mine.has("all")) for (const [g, keys] of Object.entries(GROUPS)) if (!mine.has(g)) for (const k of keys) local[k] = remote[k];
        local.reply = remote.reply;
        if (!remote.legacy) local.legacy = false;
      } else marks.set(id, remote);
      carryHeld(before, marks.get(id).items);
      changed = true;
    }
    // the link came back: a note the store no longer lists was removed meanwhile
    if (seen && !(snap.metadata && snap.metadata.fromCache)) for (const id of [...marks.keys()]) if (!seen.has(id) && !tomb.has(id)) { remoteRemoved(id); changed = true; }
    if (changed) renderAll();
    showSave();
  }
  // the whole-file notes in the store, live: Claude's reply always; the text, pictures and status where this viewer has none
  // of their own waiting or under way
  function onOverall(snap) {
    for (const ch of snap.docChanges()) {
      const m = ovRec(ch.doc.id), d = ch.type === "removed" ? null : ch.doc.data() || {};
      m.exists = d ? "yes" : "no"; m.reply = (d && d.reply) || ""; if (!ovMine(m, "past")) m.past = textList(d && d.past);
      if (!ovMine(m, "status")) m.status = (d && d.status) || "open";
      if (!ovMine(m, "atts")) m.atts = d ? picIds(d.atts) : [];
      if (!ovMine(m, "vids")) m.vids = d ? picIds(d.vids) : [];
      if (!ovMine(m, "text")) overall.set(ch.doc.id, (d && d.text) || "");
    }
    if (!ovSeen && !(snap.metadata && snap.metadata.fromCache)) { ovSeen = true; for (const m of ovMeta.values()) if (m.exists === "unknown") m.exists = "no"; }
    if (cur && document.activeElement !== overallEl) overallEl.value = overall.get(cur.id) || "";
    renderOv();
  }
  function onTabs(snap) {
    const first = !tabsSeen; tabsSeen = true;
    for (const ch of snap.docChanges()) {
      const d = (ch.doc.data && ch.doc.data()) || {};
      const gid = d.id != null ? String(d.id) : groups().find((g) => tabDocId(g) === ch.doc.id)     // a doc written without `id`
        || [...tabState.keys()].find((g) => tabState.get(g).src === ch.doc.id);
      if (gid == null || queues.has("__tab_" + gid)) continue;                       // our own write in flight: the page already shows it
      if (ch.type === "removed") { if ((tabState.get(gid) || {}).src === ch.doc.id) tabState.delete(gid); continue; }
      const old = tabState.get(gid);
      if (old && old.src !== ch.doc.id && old.at && d.at && d.at < old.at) continue;   // two docs for one tab: the later one wins
      tabState.set(gid, { id: gid, label: d.label, hidden: !!d.hidden, at: d.at, by: d.by, src: ch.doc.id });
    }
    afterTabsChange(!first || (!!fromAnchor && cur === fromAnchor));  // say so when a link led to a closed tab
  }
  function onLayout(snap) {
    for (const ch of snap.docChanges()) {
      if (ch.doc.id === "guides") { const d = (ch.type !== "removed" && ch.doc.data()) || {}; claudeGuides = Array.isArray(d.list) ? d.list : []; schedule(); if (menuEl) paintGuideMenu(); continue; }
      if (ch.doc.id === keysDoc() && !queues.has("__keys") && ch.type !== "removed") { takeKeys(ch.doc.data()); continue; }
      if (ch.doc.id !== "tabs" || queues.has("__taborder") || tabDrag.on) continue;     // our own move in flight, or mid-drag
      const d = (ch.type !== "removed" && ch.doc.data && ch.doc.data()) || {};
      tabOrder = Array.isArray(d.order) ? d.order.map(String) : null;
      renderTabs();
    }
  }
  let tabsSeen = false;

  // ---------- live rounds: a new render added without republishing the page ----------
  // rounds/<image id> = { id, label, src, w, h, added, group?, tab?, name?, closes?, for?, type?: "video", poster?, fps?, dur?, beats? }. src and
  // poster are asset ids (the artifact's asset store serves them at /_blob/<id>) or paths. Claude adds a round by uploading
  // the file to the asset store and writing this doc: the page is not republished, so nothing reloads and no one is taken
  // off the note they are typing. An open view switches to the new round (after the note in progress) when it belongs with
  // the file on screen (related, below); otherwise the corner notice says it has arrived, with Open.
  const SEEN_LIVE_KEY = LOCAL_KEY + ":seen-live";
  const blobUrl = (v) => (isAssetId(v) ? "/_blob/" + v : String(v || ""));
  function roundFrom(id, d) {
    const w = +d.w, h = +d.h;
    if (!d.src || !(w > 0) || !(h > 0)) return null;
    const im = { id, label: String(d.label || id), src: blobUrl(d.src), w, h, added: String(d.added || ""), live: true };
    if (d.group) im.group = String(d.group);
    if (d.tab) im.tab = String(d.tab); if (d.name) im.name = String(d.name); if (Array.isArray(d.closes)) im.closes = d.closes.map(String);
    if (d.for) im.for = String(d.for);
    if (d.chat) { im.chat = String(d.chat); if (d.chatName) roundChats[im.chat] = String(d.chatName); }
    if (d.type === "video") Object.assign(im, { type: "video", poster: blobUrl(d.poster), fps: +d.fps || 25, dur: +d.dur || 0 }, Array.isArray(d.beats) ? { beats: d.beats } : {}, d.wave ? { wave: String(d.wave) } : {}, Array.isArray(d.cuts) ? { cuts: d.cuts.map(Number) } : {});
    return im;
  }
  // Tabs that belong together: a file made for another tab's work (build_board.mjs --for "<tab>": a character sheet for an
  // animation, say) names that tab. Two files' tabs are related when they are the same tab, when one is for the other, or
  // when both are for the same tab.
  const forOf = (gid) => { const v = versionsOf(gid); for (let i = v.length - 1; i >= 0; i--) if (v[i].for) return v[i].for; return ""; };
  function related(a, b) {
    const ga = groupOf(a), gb = groupOf(b);
    if (ga === gb) return true;
    const fa = forOf(ga), fb = forOf(gb);
    return fa === gb || fb === ga || (!!fa && fa === fb);
  }
  const busy = () => !!(activeId || tdraft || (document.activeElement && /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName)));
  // A link whose file isn't on the board yet (a live round the rounds haven't brought): it opens when they bring it, in
  // whichever snapshot that is (the first can come from a cache that lacks it, and the app can set the link's anchor just
  // after the page has loaded). The viewer's own first click, key press, scroll or zoom drops it: they have moved on.
  let linkWait = "", interacted = false;
  for (const ev of ["pointerdown", "keydown", "wheel"]) addEventListener(ev, () => { interacted = true; linkWait = ""; }, { capture: true, passive: true });
  let roundsSeen = false, nrFor = null;
  function onRounds(snap) {
    const first = !roundsSeen; roundsSeen = true;
    const fresh = [];
    for (const ch of snap.docChanges()) {
      const id = ch.doc.id, i = IMAGES.findIndex((im) => im.id === id);
      if (ch.type === "removed") {
        if (i < 0 || !IMAGES[i].live || IMAGES.length < 2) continue;
        const g = groupOf(IMAGES[i]); IMAGES.splice(i, 1);
        if (nrFor && nrFor.id === id) hideNewRound();               // its notice goes too: a waiting one would open it later
        if (cur && cur.id === id) showImage(latestOf(g) || IMAGES[IMAGES.length - 1]); else if (cmp && cmp.im.id === id) followCompare();
        continue;
      }
      const im = roundFrom(id, (ch.doc.data && ch.doc.data()) || {});
      if (!im) continue;
      if (i >= 0) { if (IMAGES[i].live) Object.assign(IMAGES[i], im); continue; }   // a round already baked into the page keeps its own entry
      IMAGES.push(im); fresh.push(im);
    }
    // the file a link is waiting for, now here: it opens, over newer rounds too (they open on the next plain visit)
    const linked = linkWait ? fresh.find((im) => im.id === linkWait) : undefined;
    if (linked) { linkWait = placeWait = ""; if (busy()) newRound(linked); else showImage(linked); renderAll(); return; }
    if (!fresh.length) { renderAll(); return; }
    const top = fresh.reduce((a, b) => ((b.added || "") >= (a.added || "") ? b : a));
    let seenLive = null; try { seenLive = localStorage.getItem(SEEN_LIVE_KEY); } catch (_) {}
    if (first) {
      // opening the board: the live round the viewer was on opens as they left it, and a newer round than they last saw
      // comes forward when it belongs with that place (arrive), unless they have already started on something. A link
      // holds over all of it, a file in the page or one still on its way.
      const back = placeWait && !busy() ? fresh.find((im) => im.id === placeWait) : undefined;
      placeWait = "";
      if (!fromLink && !linkWait) {
        if (back) showImage(back, keptPlace(back));
        const from = back || (cur === keptStart ? keptStart : undefined);    // the place the viewer came back to
        if (seenLive !== top.id && (top.added || "") > ((NEWEST && NEWEST.added) || "") && !RO) {
          if (from === top) markSeenLive(top);
          else if (from) arrive(top);                          // as when it arrives while the board is open
          else if (busy()) newRound(top);
          else { markSeenLive(top); showImage(top); }
        }
      }
    } else arrive(top);
    renderAll();
  }
  function markSeenLive(im) { try { localStorage.setItem(SEEN_LIVE_KEY, im.id); } catch (_) {} }
  // a round the viewer has opened or dismissed: a live round goes in the live mark, the newest file baked into the page in
  // its own (one in the other's would bring an already-seen round forward again)
  function markSeen(im) { if (im.live) markSeenLive(im); else if (im === NEWEST) markSeenNewest(); }
  // A new round opens by itself on every open view whose file it belongs with (related: the same tab, a tab it is for, or
  // one for it). Only a note being made or edited (or a field being typed in) holds it back: the notice says so, and the
  // round opens as soon as that note is saved or closed. Once it has opened, the notice offers Back to what was on screen
  // before. A round for an unrelated tab doesn't move anyone: the notice says it has arrived, with Open.
  let nrMode = null, nrBack = null, nrWait = 0, nrHide = 0;
  const roundName = (im) => (im.name ? im.name : im.label + (im.group && im.group !== im.label ? " in “" + im.group + "”" : ""));
  function goTo(im) { if (cur && groupOf(cur) === groupOf(im)) switchVersion(im); else showImage(im); }
  function hideNewRound() { $("#newRound").hidden = true; nrFor = nrBack = nrMode = null; clearInterval(nrWait); clearTimeout(nrHide); nrWait = nrHide = 0; }
  function newRound(im) {
    hideNewRound();
    nrFor = im;
    if (busy()) {
      nrMode = "wait";
      $("#nrText").textContent = "New round: " + roundName(im) + ". It opens when you finish this note.";
      $("#nrOpen").textContent = "Open now"; $("#nrOpen").hidden = false; $("#nrClose").textContent = "Not now";
      $("#newRound").hidden = false;
      nrWait = setInterval(() => { if (nrMode === "wait" && !busy()) landOn(nrFor); }, 500);
    } else landOn(im);
  }
  function landOn(im) {
    const from = cur;
    hideNewRound();
    markSeen(im); goTo(im);
    nrFor = im; nrMode = "landed"; nrBack = from && from.id !== im.id ? from : null;
    $("#nrText").textContent = "Now showing the new round: " + roundName(im) + ".";
    $("#nrOpen").textContent = "Back"; $("#nrOpen").hidden = !nrBack; $("#nrClose").textContent = "Dismiss";
    $("#newRound").hidden = false;
    nrHide = setTimeout(hideNewRound, 12000);
  }
  function arrive(im) {
    if (!cur || related(cur, im)) { newRound(im); return; }
    hideNewRound();
    nrFor = im; nrMode = "elsewhere";
    $("#nrText").textContent = "New round: " + roundName(im) + ".";
    $("#nrOpen").textContent = "Open"; $("#nrOpen").hidden = false; $("#nrClose").textContent = "Dismiss";
    $("#newRound").hidden = false;
    nrHide = setTimeout(hideNewRound, 12000);
  }
  $("#nrOpen").addEventListener("click", () => {
    const im = nrFor, back = nrBack, was = nrMode;
    if ((was === "wait" || was === "elsewhere") && im) landOn(im);
    else { hideNewRound(); if (back && IMAGES.includes(back)) goTo(back); }
  });
  $("#nrClose").addEventListener("click", () => { if (nrFor) markSeen(nrFor); hideNewRound(); });

