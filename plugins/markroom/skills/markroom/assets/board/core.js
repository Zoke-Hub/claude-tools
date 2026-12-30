/* PART core.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The page's setup, video times, the state every part shares, and the geometry and view (pan and zoom).
   Needs: files, tabs, marks, notes, attachments, cards, saving, send, compare, guides, start
   Gives: CFG, IMAGES, roundChats, chatName, COLORS, COLOR_NAMES, okColor, KIND, LOCAL_KEY, NEWEST, SEEN_KEY, markSeenNewest, SNAP, RO, $, viewer, img, svg, labelsEl, pop, popText, doneBtn, tedit, vid, app, isVid, VID, fpsOf, fps, snapT, tcOf, scrubWant, shownT, nowT, dragLock, vdur, rangeIn, cardsEl, overallEl, saveChip, versShort, f, esc, clamp, dateText, scrollMotion, isAssetId, marks, views, cur, W, H, view, vw, vh, tool, color, hoverId, focusId, pulseId, draft, spaceDown, lastDown, hinted, draftId, activeId, ui, hide, holdNo, isHeld, isHidden, tdraft, selMark, selIndex, filter, scope, started, viewReady, undo, tomb, queues, lost, mode, col, ovCol, inflight, myId, users, offline, overall, ovMeta, renderOverallMeta, ovHas, ovOpen, renderOv, imgById, wide, toS, toI, itemBox, anchorI, badgeI, summary, noteKey, noteColor, textsOf, whereText, cloneItems, roundItem, translateItem, measure, fitZ, fillZ, minZ, maxZ, clampView, autoFit, zoomAt, centerOn, setZoomKeepCenter, initialView, raf, schedule, frame */
  const CFG = window.MARKROOM_CFG || { images: [] };
  const IMAGES = CFG.images || [];
  // The chat that posted each file (build_board.mjs --chat): its key on the file, its name in CFG.chats, or for a live
  // round posted since the page was published, in the round itself. A Send names each file's chat when several chats post
  // to the board, and each chat works only on its own files.
  const roundChats = {};
  const chatName = (im) => (im && im.chat && ((CFG.chats || {})[im.chat] || roundChats[im.chat])) || "";
  const COLORS = { red: "#E0362C", blue: "#1F66E0", green: "#13925A", ink: "#1F1C1A" };
  const COLOR_NAMES = { red: "Red", blue: "Blue", green: "Green", ink: "Black" };
  const okColor = (c) => (COLORS[c] ? c : "red");
  const KIND = { pin: "Marker", arrow: "Arrow", box: "Box", pen: "Drawing", text: "Text" };
  const KINDS = { pin: "Markers", arrow: "Arrows", box: "Boxes", pen: "Drawings", text: "Texts" };
  // Kept from the earlier name, so drafts saved in a viewer's browser carry over to rebuilt boards.
  const LOCAL_KEY = "redline:" + (CFG.key || "board");
  // the newest render on the board (the last one added): once a viewer has seen it (or dismissed its notice), a later visit
  // doesn't bring it forward again
  const NEWEST = IMAGES.find((im) => im.id === CFG.newest) || IMAGES[IMAGES.length - 1] || null;
  const SEEN_KEY = LOCAL_KEY + ":seen";
  const markSeenNewest = () => { if (NEWEST && !RO) try { localStorage.setItem(SEEN_KEY, NEWEST.id); } catch (_) {} };
  const SNAP = CFG.snapshot || null, RO = !!SNAP;          // a saved copy: marks are embedded and nothing can change

  const $ = (s) => document.querySelector(s);
  const viewer = $("#viewer"), stage = $("#stage"), img = $("#img"), svg = $("#ov"), labelsEl = $("#labels"), pop = $("#pop"), popText = $("#popText");
  const doneBtn = $("#doneBtn"), tedit = $("#tedit");
  const vid = $("#vid"), app = $(".app");
  // ---------- video tabs: a note is stamped with a time (t, and t2 for a range); marks are drawn on that frame ----------
  const isVid = (im) => !!(im && im.type === "video");
  const VID = () => isVid(cur);
  const fpsOf = (im) => (im && im.fps) || 25;
  const fps = () => fpsOf(cur);
  const snapT = (t, f = fps()) => Math.round(t * f) / f;
  // MM:SS:FF. Frames are counted in whole numbers a second, as editing programs do: 24 for 23.976, 30 for 29.97 (render_marks.py's
  // tc() counts the same way)
  function tcOf(t, f = fps()) { const fr = Math.round((t || 0) * f), n = Math.max(1, Math.round(f)), s = Math.floor(fr / n), p = (k) => String(k).padStart(2, "0"); return p(Math.floor(s / 60)) + ":" + p(s % 60) + ":" + p(fr % n); }
  // A seek asked for while another is still loading cancels it, so a steady drag (or a held arrow key) used to land almost
  // none and the frame lagged. Scrubbing runs one seek at a time: the newest spot waits in scrubWant and goes as soon as
  // the running one lands. shownT is where the playhead is on screen, waiting or not; nowT is that frame.
  let scrubWant = null;
  const shownT = () => scrubWant ?? (vid.currentTime || 0);
  const nowT = () => snapT(shownT());
  // one page-wide switch that stops text selection while something is dragged (a tab, the playhead)
  const dragLock = (on) => document.documentElement.classList.toggle("drag-lock", on);
  const vdur = () => (isFinite(vid.duration) && vid.duration) || (cur && cur.dur) || 0;
  let rangeIn = null;
  const cardsEl = $("#cards"), overallEl = $("#overall"), saveChip = $("#save");
  const versShort = $("#versShort");
  const f = (n) => (Math.round(n * 10) / 10).toString();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dateText = (s) => { try { return new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); } catch (_) { return ""; } };
  const scrollMotion = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const isAssetId = (v) => /^[0-9a-f]{32}$/.test(String(v || ""));   // an id in the artifact's asset store

  // ---------- state ----------
  // A note is one numbered comment and every mark drawn for it: { id, n, img, items: [mark, ...], text, status, at, by, reply, edited }.
  // Marks made one after another collect into the active note until Done; selecting a note makes it the active one again.
  const marks = new Map();                     // note id -> note
  const views = new Map();                     // image id -> {z, tx, ty}
  let cur = NEWEST;
  let W = cur ? cur.w : 1, H = cur ? cur.h : 1;
  const view = { z: 1, tx: 0, ty: 0 };
  let vw = 0, vh = 0;
  let tool = "move", color = "red", hoverId = null, focusId = null, pulseId = null, draft = null, spaceDown = false, lastDown = null, hinted = false;
  let draftId = null;                          // video: the note being drawn or typed, kept out of the list until it is saved (Enter or Save in the note box)
  let activeId = null, ui = null;              // the note being made or edited; ui: "collect" (Done button showing) or "edit" (comment box open)
  // Hide marks, one state: "shown"; "hidden" (the button or a tap on E, until a new mark starts); "peek" (E held: only the
  // marks drawn meanwhile show); "peek-hidden" (E held while hidden: nothing shows; letting go goes back to hidden).
  // The button switches shown <-> hidden and peek <-> peek-hidden; E down: shown -> peek, hidden -> peek-hidden; E up after a
  // hold, or the window losing focus: back again; E up after a tap: the other way round; a new mark: hidden -> shown, peek-hidden -> peek. The hide-marks class and
  // the button's aria-pressed come from it (setHide). A mark drawn while E is held carries the hold's number (heldIn = holdNo),
  // so Undo or Delete of an earlier mark can't shift what shows; carryHeld moves it onto the store's copy of the note.
  let hide = "shown", holdNo = 0;
  const isHeld = () => hide === "peek" || hide === "peek-hidden";
  const isHidden = () => hide === "hidden" || hide === "peek-hidden";
  let tdraft = null;                           // text being typed on the image: { id, i, x, y, color } (id null: a new text mark)
  // one mark picked inside the note in hand by a second click on it: { id, i }. Cleared wherever the note in hand changes
  // or closes (newNote, finish, deleteNote) and wherever its marks are renumbered (Undo, a mark removed).
  let selMark = null;
  // the picked mark's place in its note, or -1: counts only while that note is in hand and the mark is still there
  const selIndex = (m) => (selMark && m && selMark.id === m.id && m.id === activeId && m.items[selMark.i] ? selMark.i : -1);
  let filter = "all", scope = "this", started = false, viewReady = false;
  const undo = [];
  // tomb: notes deleted here (copies arriving later are ignored); queues: one write chain per doc (`retries` holds the docs
  // whose last write didn't go: the chip shows the error until each goes); lost: live listeners that are down (the chip says so)
  const tomb = new Set(), queues = new Map(), lost = new Set();
  // mode: "connecting" (until the store answers), "db", "local" (this browser only), "snapshot" (a saved copy).
  // offline: local because the store didn't answer (not because this view has none)
  let mode = "connecting", col = null, ovCol = null, inflight = 0, myId = null, users = null, offline = false;
  const overall = new Map();                   // image id -> the text in its "Overall notes" box
  const ovMeta = new Map();                    // image id -> its save record and Claude's side of it (ovRec)
  function renderOverallMeta() {
    if (!cur) return;
    const m = ovRec(cur.id), has = ovHas(cur.id);              // words or pictures: a note, with its state and Mark done
    const st = $("#ovState"); st.hidden = !has; st.textContent = m.status === "done" ? "Done" : "Open"; st.classList.toggle("done", m.status === "done");
    paintReplies($("#ovReply"), m);
    $("#ovFoot").hidden = !has || RO || mode !== "db"; $("#ovToggle").textContent = m.status === "done" ? "Reopen" : "Mark done";
    paintOvSaid(m.said);
    paintPics($("#ovPics"), m, { ov: cur.id });
    renderSendBtn();                                           // the whole-image box counts as an open note
  }
  // a file's whole-file box holds an open note: it has words or pictures, and isn't marked done
  const ovHas = (id) => !!((overall.get(id) || "").trim() || attCount(ovMeta.get(id)));
  const ovOpen = (id) => ovHas(id) && (ovMeta.get(id) || {}).status !== "done";
  // a whole-file box changed (typed, pictures, done, a reply from Claude): the box and its tab's count. Opening a file
  // redraws the tabs anyway, so it uses renderOverallMeta alone.
  function renderOv() { renderOverallMeta(); renderTabs(); }

  const imgById = (id) => IMAGES.find((i) => i.id === id) || IMAGES[0];
  const wide = () => W / H >= 4;             // a strip so long that it is worked on zoomed in: it gets the small overview under it

  // ---------- geometry ----------
  const toS = (x, y) => [view.tx + x * view.z, view.ty + y * view.z];
  const toI = (sx, sy) => [(sx - view.tx) / view.z, (sy - view.ty) / view.z];
  function itemBox(it) {
    if (it.kind === "arrow" || it.kind === "box") return [Math.min(it.x, it.x2), Math.min(it.y, it.y2), Math.max(it.x, it.x2), Math.max(it.y, it.y2)];
    if (it.kind === "pen") {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < it.p.length; i += 2) { x0 = Math.min(x0, it.p[i]); x1 = Math.max(x1, it.p[i]); y0 = Math.min(y0, it.p[i + 1]); y1 = Math.max(y1, it.p[i + 1]); }
      return [x0, y0, x1, y1];
    }
    return [it.x, it.y, it.x, it.y];
  }
  function noteBox(m) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const it of m.items) { const c = itemBox(it); b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[2]), Math.max(b[3], c[3])]; }
    return b;
  }
  function anchorI(m) { if (!m.items.length) { const im = imgById(m.img); return [im.w / 2, im.h / 2]; } const b = noteBox(m); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  function badgeI(it) {
    if (it.kind === "box") return [Math.min(it.x, it.x2), Math.min(it.y, it.y2)];
    if (it.kind === "pen") return [it.p[0], it.p[1]];
    return [it.x, it.y];
  }
  function summary(m) {
    const n = {};
    for (const it of m.items) n[it.kind] = (n[it.kind] || 0) + 1;
    return Object.entries(n).map(([k, c]) => (c > 1 ? c + " " + KINDS[k] : KIND[k])).join(" + ") || "Note";
  }
  // a note's colour (its number and its marker on the timeline): set when it is made, from its first mark or, with no
  // marks, the colour picked in the tool bar; changed only in its box, which leaves the marks' own colours alone.
  // Notes saved before notes had a colour take their first mark's.
  const noteKey = (m) => okColor(COLORS[m.color] ? m.color : (m.items[0] || {}).color);
  const noteColor = (m) => COLORS[noteKey(m)];
  const textsOf = (m) => m.items.filter((it) => it.kind === "text").map((it) => it.label);
  function whereText(m, withImage) {
    const [x, y] = anchorI(m);
    const im = imgById(m.img);
    if (m.t == null && !m.items.length) return withImage && IMAGES.length > 1 ? fullName(im) : "";      // a note on an image without a mark
    if (m.t != null) { const fr = fpsOf(im); return (withImage && IMAGES.length > 1 ? fullName(im) + " · " : "") + tcOf(m.t, fr) + (m.t2 != null ? " → " + tcOf(m.t2, fr) : ""); }
    return (withImage && IMAGES.length > 1 ? fullName(im) + " · " : "") + "x " + Math.round(x) + ", y " + Math.round(y);
  }
  const cloneItems = (m) => m.items.map((it) => Object.assign({}, it, it.p ? { p: it.p.slice() } : {}));
  function roundItem(it) {
    if (it.p) { it.p = it.p.map(Math.round); return; }
    it.x = Math.round(it.x); it.y = Math.round(it.y);
    if (it.x2 != null) { it.x2 = Math.round(it.x2); it.y2 = Math.round(it.y2); }
  }
  function translateItem(it, dx, dy) {
    if (it.p) { it.p = it.p.map((v, i) => v + (i % 2 ? dy : dx)); return; }
    it.x += dx; it.y += dy;
    if (it.x2 != null) { it.x2 += dx; it.y2 += dy; }
  }

  // ---------- view ----------
  function measure() { const r = viewer.getBoundingClientRect(); vw = r.width; vh = r.height; }
  const fitZ = () => Math.min(vw / W, vh / H);
  const fillZ = () => (W / H >= vw / vh ? vh / H : vw / W);
  const minZ = () => fitZ() * 0.8;
  const maxZ = () => Math.max(4, fitZ() * 2);
  function clampView() {
    const w = W * view.z, h = H * view.z, m = 60;
    view.tx = w <= vw ? (vw - w) / 2 : Math.min(m, Math.max(vw - w - m, view.tx));
    view.ty = h <= vh ? (vh - h) / 2 : Math.min(m, Math.max(vh - h - m, view.ty));
  }
  let autoFit = true;                          // the view follows the viewer's size until the reviewer zooms or pans
  function zoomAt(sx, sy, k) {
    autoFit = false;
    const nz = Math.min(maxZ(), Math.max(minZ(), view.z * k));
    const [ix, iy] = toI(sx, sy);
    view.z = nz; view.tx = sx - ix * nz; view.ty = sy - iy * nz;
    clampView(); schedule();
  }
  function centerOn(ix, iy) { view.tx = vw / 2 - ix * view.z; view.ty = vh / 2 - iy * view.z; clampView(); schedule(); }
  function setZoomKeepCenter(z) { const [cx, cy] = toI(vw / 2, vh / 2); view.z = Math.min(maxZ(), Math.max(minZ(), z)); centerOn(cx, cy); }
  function initialView() {
    autoFit = !wide();
    if (wide()) { view.z = vh / H; view.tx = 0; view.ty = 0; clampView(); }
    else { view.z = fitZ(); clampView(); }
  }

  let raf = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    stage.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.z})`;
    renderMarks(); renderGuides(); placeCompare(); positionUI(); updateMiniView();
    $("#zoomval").textContent = $("#mzoomval").textContent = Math.round(view.z * 100) + "%";
    savePlaceSoon();                                           // zooms, pans and the playhead, kept for the next visit
  }

