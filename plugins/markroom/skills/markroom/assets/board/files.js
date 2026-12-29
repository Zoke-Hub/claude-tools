/* PART files.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Which file is on screen: opening one, switching versions, and the place each browser keeps.
   Needs: core, tabs, marks, notes, cards, saving, send, video, layout, compare, solo
   Gives: showImage, pendingView, applyRelView, switchVersion, place, placeWait, savePlaceSoon, keptPlace */
  // ---------- image switching ----------
  // keepView: a carry object (from switchVersion, or a kept place) takes that place with it; otherwise a file seen before
  // returns to the view it was left at (in this visit, or kept from an earlier one)
  function showImage(im, keepView) {
    if (!im) return;
    const carry = keepView && typeof keepView === "object" ? keepView : null;
    if (cur && started) { views.set(cur.id, { z: view.z, tx: view.tx, ty: view.ty }); notePlace(); }
    if (started) placeWait = "";                               // moved on: a kept live round no longer opens by itself
    started = true;
    finish(); draft = null;
    cur = im; W = im.w; H = im.h;
    const v = isVid(im);
    img.hidden = v; vid.hidden = !v; $("#transport").hidden = !v; $("#dock").hidden = !v || !isSolo();
    $("#newNote").hidden = v || RO; $("#compose").hidden = !v && RO; $("#cWhere").hidden = !v; $("#vsetin").hidden = !v || RO; if (!v) $("#sideLbl").textContent = "New note";
    $("#loading").hidden = false; $("#loading").textContent = v ? "Loading the video…" : "Loading the image…";
    if (v) {
      vid.style.width = W + "px"; vid.style.height = H + "px";
      if (vid.getAttribute("src") !== im.src) vid.src = im.src;
      if (vid.readyState >= 2) $("#loading").hidden = true;
      pendingSeek = carry && carry.t != null ? { t: carry.t, play: carry.play } : null;
      if (pendingSeek && vid.readyState >= 1) applySeek();
      $("#popDock").appendChild(pop); pop.classList.add("docked");
      popText.placeholder = "Write a note, or mark the frame";
      buildTrack();
    } else {
      vid.pause(); pendingSeek = null; scrubWant = null;           // nothing of the video waits to land on an image tab
      viewer.appendChild(pop); pop.classList.remove("docked", "is-new");
      popText.placeholder = "What should change here?";
      img.style.width = W + "px"; img.style.height = H + "px";
      if (img.getAttribute("src") !== im.src) img.src = im.src;
      if (img.complete && img.naturalWidth) $("#loading").hidden = true;
      $("#miniImg").src = im.src;
    }
    setRange(null);                                            // a range armed on the last file goes: its chip and Set in too
    $("#ovLabel").textContent = v ? "Notes on the whole video" : "Notes on the whole image";
    viewer.setAttribute("aria-label", (v ? "Video" : "Image") + " under review. Scroll to move, pinch or ⌘/Ctrl + scroll to zoom.");
    const mini = $("#mini"); mini.hidden = v || !wide(); mini.style.aspectRatio = W + " / " + H;
    layoutWindow(); measure();
    const sv = views.get(im.id), kept = !carry && !sv && place.files[im.id] ? place.files[im.id].view : null;
    viewReady = vw > 0 && vh > 0;                              // no size yet: the resize observer sets the first view
    pendingView = viewReady ? null : (carry ? carry.view : kept) || null;
    if (viewReady) {
      if (carry && carry.view) applyRelView(carry.view);
      else if (carry) initialView();
      else if (sv) { Object.assign(view, sv); clampView(); } else if (kept) applyRelView(kept); else initialView();
    }
    if (carry && carry.mismatch) toast(carry.mismatch);
    overallEl.value = overall.get(im.id) || ""; renderOverallMeta();
    for (const t of document.querySelectorAll(".imgtab")) t.setAttribute("aria-current", String(t.dataset.group === groupOf(im)));
    if (location.hash.slice(1) !== im.id && IMAGES.length > 1) { try { history.replaceState(null, "", "#" + im.id); } catch (_) {} }
    renderAll(); followCompare();
    writePlace();
    // the newest render, or a live round newer than it, is on screen: the next visit needn't bring the viewer to it
    if (NEWEST && (im === NEWEST || (im.added || "") > (NEWEST.added || ""))) markSeenNewest();
  }
  img.addEventListener("load", () => { if (!VID()) $("#loading").hidden = true; });
  vid.addEventListener("loadeddata", () => { if (VID()) { $("#loading").hidden = true; tickVideo(); } });
  // ---------- switching versions keeps your place ----------
  // Another round of the same tab opens at the same zoom and the same spot on the frame (mapped by proportion when the
  // sizes differ), and a video at the same moment when the two renders' timing matches: the same length (within a frame)
  // and the same fps. Beats don't count: rounds rename and re-time their beats as the work changes, at the same length.
  // Otherwise the video starts from the beginning and says why.
  let pendingSeek = null, pendingView = null;     // pendingView: a kept view waiting for the viewer's first size
  function relView() { return { nx: (vw / 2 - view.tx) / view.z / W, ny: (vh / 2 - view.ty) / view.z / H, zr: view.z / fitZ() }; }
  function applyRelView(r) {
    autoFit = false;
    view.z = clamp(r.zr * fitZ(), minZ(), maxZ());
    view.tx = vw / 2 - r.nx * W * view.z; view.ty = vh / 2 - r.ny * H * view.z;
    clampView();
  }
  function timingDiff(a, b) {
    const fa = fpsOf(a), fb = fpsOf(b), tol = 1 / Math.max(fa, fb) + 1e-3;
    if (Math.abs(fa - fb) > 0.01) return fa + " fps vs " + fb + " fps";
    if (Math.abs((a.dur || 0) - (b.dur || 0)) > tol) return (a.dur || 0).toFixed(2) + " s vs " + (b.dur || 0).toFixed(2) + " s";
    return "";
  }
  // where the playhead is on screen: a seek still waiting for the video to load, a drag still landing, or the frame shown
  const placeT = () => (pendingSeek ? pendingSeek.t : shownT());
  function switchVersion(im) {
    if (!im || !cur || im === cur) return;
    const carry = { view: !viewReady ? pendingView : autoFit ? null : relView(), t: null, play: false };
    if (isVid(cur) && isVid(im)) {
      const why = timingDiff(cur, im);
      if (!why) { carry.t = placeT(); carry.play = pendingSeek ? pendingSeek.play : !vid.paused && !vid.ended; }
      else carry.mismatch = cur.label + " and " + im.label + " are timed differently (" + why + "), so " + im.label + " starts from the beginning.";
    }
    showImage(im, carry);
  }
  function applySeek() {
    const s = pendingSeek; pendingSeek = null;
    if (!s || !VID()) return;
    setVideoTime(s.t);
    if (s.play) vid.play().catch(() => {});
    tickVideo();
  }
  vid.addEventListener("loadedmetadata", () => { if (pendingSeek && VID()) applySeek(); });
  // ---------- your place, kept in this browser ----------
  // The Claude app reloads the board when you come back to its chat, and that reload doesn't keep the page's #<file id>
  // anchor (it may bring back an old link instead). So each viewer's browser remembers the file they were on and,
  // for each file, its zoom and spot and a video's moment: a reload or a return to the chat opens where they left off.
  const PLACE_KEY = LOCAL_KEY + ":place";
  const place = (() => { try { const p = JSON.parse(localStorage.getItem(PLACE_KEY) || "null"); if (p && typeof p === "object") return p; } catch (_) {} return {}; })();
  if (!place.files || typeof place.files !== "object") place.files = {};
  let placeTimer = 0;
  let placeWait = "";                                        // the kept file is a live round: it opens when the rounds arrive
  function notePlace() {                                     // the file on screen, and how it is shown, into `place`
    if (!cur || !started || RO) return;
    const was = place.files[cur.id] || {}, f = { view: viewReady && vw && vh ? (autoFit ? null : relView()) : was.view || null };
    if (VID()) f.t = placeT();
    delete place.files[cur.id]; place.files[cur.id] = f;      // the newest last; the oldest go past 40 files
    const ids = Object.keys(place.files); for (const id of ids.slice(0, Math.max(0, ids.length - 40))) delete place.files[id];
    place.id = placeWait || cur.id;
  }
  function writePlace() {
    clearTimeout(placeTimer); placeTimer = 0;
    notePlace(); if (RO || !place.id) return;
    try { localStorage.setItem(PLACE_KEY, JSON.stringify({ id: place.id, files: place.files })); } catch (_) {}
  }
  const savePlaceSoon = () => { if (!placeTimer && !RO) placeTimer = setTimeout(writePlace, 500); };
  // leaving the page, or the page hidden (another chat, another app): the place is kept, and every note still waiting out its
  // typing pause is saved now
  addEventListener("pagehide", () => { writePlace(); flushAll(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { writePlace(); flushAll(); } });
  // a file's kept place, to open it with (showImage's carry): its view and, for a video, its moment, paused
  function keptPlace(im) { const f = im && place.files[im.id]; return f ? { view: f.view || null, t: isVid(im) && f.t != null ? f.t : null, play: false } : undefined; }
  vid.addEventListener("error", () => { if (VID()) { $("#loading").hidden = false; $("#loading").textContent = "This video did not load. Reload the page to try again."; } });
  img.addEventListener("error", () => { $("#loading").hidden = false; $("#loading").textContent = "This image did not load. Reload the page to try again."; });
