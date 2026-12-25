/* PART start.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The start: links to one file, the kept place, what opens first.
   Needs: core, files, saving, live, send
   Gives: fromAnchor, fromLink, seen, fresh, keptStart */
  // ---------- start ----------
  sizeChip(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeChip, () => {});   // again once the web font is in
  if (!cur) { $("#loading").textContent = "This board has no images yet."; setSave("local"); return; }
  if (RO) {
    document.body.classList.add("ro");
    popText.readOnly = true; overallEl.readOnly = true; $("#popSave").textContent = "Close";
    $(".notes-head p").textContent = "A saved copy of this board's marks and notes. It is read-only: pan, zoom and click any number to read its note.";
  }
  // A link sent to open one file names it as #open-<file id> (claude.ai passes an anchor of letters, digits and hyphens
  // only). Links to boards whose page came before that name it as a plain #<file id>, and older messages keep them, so a
  // plain anchor opens its file too, unless it names the file this browser was last on: then it is the page's own anchor
  // (the page writes one as files open; a reload in a browser brings it back), which keeps your place.
  function linkedFile(hash) { const m = /^open-([a-z0-9-]+)$/.exec(hash || ""); return m ? m[1] : ""; }
  // The file an anchor names (a link's or the page's own), among IMAGES or among rounds just arrived.
  function anchored(hash) { const id = linkedFile(hash) || hash; return id ? IMAGES.find((i) => i.id === id) : undefined; }
  const START_HASH = location.hash.slice(1);                  // a live round in the link arrives later, from the database
  // A link opens its file once in each browser: the Claude app brings the same link back whenever it reloads the board
  // (coming back to the chat), and that reload is a plain visit, which goes back to where the viewer left off.
  const LINK_KEY = LOCAL_KEY + ":link";
  let lastLink = null; try { lastLink = localStorage.getItem(LINK_KEY); } catch (_) {}
  // (A saved copy keeps no place, so any anchor in it is a link.)
  const isLink = !!START_HASH && (!!linkedFile(START_HASH) || RO || START_HASH !== place.id);
  const newLink = isLink && (RO || START_HASH !== lastLink), fromAnchor = anchored(START_HASH);
  const fromLink = newLink ? fromAnchor : undefined;
  const noteLink = (h) => { if (h && !RO) try { localStorage.setItem(LINK_KEY, h); } catch (_) {} };
  if (newLink) noteLink(START_HASH);
  if (newLink && !fromAnchor) linkWait = linkedFile(START_HASH) || START_HASH;   // a live round: it opens when the rounds bring it
  measure();
  new ResizeObserver(() => {
    measure();
    if (!vw || !vh) return;
    if (!viewReady) { viewReady = true; if (pendingView) applyRelView(pendingView); else initialView(); pendingView = null; } else if (autoFit) { view.z = fitZ(); clampView(); } else clampView();
    schedule();
  }).observe(viewer);
  // A new link to one file opens that file, whatever else is new; a newer round it passes over still opens on the next plain
  // visit. Otherwise the place this browser kept (which the page's own anchor names) opens as it was left: the same zoom
  // and spot, a video at the same moment, paused, and a new round since this viewer last opened the board comes forward
  // when it belongs with that place (arrive), with the notice and Back; else the notice says it has arrived. A kept live
  // round opens when the rounds arrive (onRounds).
  let seen = null; try { seen = localStorage.getItem(SEEN_KEY); } catch (_) {}
  const fresh = !RO && !!NEWEST && seen !== NEWEST.id;
  const keptFile = !RO && place.id ? IMAGES.find((i) => i.id === place.id) : undefined;
  if (!RO && place.id && !keptFile && !fromLink && !fresh) placeWait = place.id;
  const startAt = fromLink || (fresh ? NEWEST : (keptFile || cur));
  const keptStart = fromLink ? undefined : fresh ? keptFile : startAt === keptFile ? startAt : undefined;
  const openAt = fresh && keptStart ? keptStart : startAt;    // the file opened first (a newer round follows with arrive)
  showImage(openAt, fromLink ? undefined : keptPlace(openAt));
  if (fresh && keptStart && keptStart !== NEWEST && !linkWait) arrive(NEWEST);
  // A link followed while the board is already open arrives as a new anchor, without a reload; so can a link that opened
  // the board, when the app sets its anchor just after the page has loaded. The app setting the link this browser has
  // already followed again, as it reloads the board, is a plain visit and keeps the viewer's place, as at the start.
  addEventListener("hashchange", () => {
    const h = location.hash.slice(1);
    if (h === lastLink && !interacted) return;
    const im = anchored(h);
    noteLink(h);
    if (!im) { if (h) linkWait = linkedFile(h) || h; return; }   // a live round on its way: it opens when the rounds bring it
    linkWait = "";
    if (im === cur) return;
    if (busy()) toast("Save or close this note, then follow the link again."); else showImage(im);
  });
  connect();
