/* PART video.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The video's transport: playhead, timeline pins and ranges, speed, full screen.
   Needs: core, keys, marks, notes, cards, saving, input, send, layout, wave, menus, compare, guides, solo
   Gives: vtrack, togglePlay, setVideoTime, seekTo, scrubTo, setRange, toggleRange, buildTrack, drawTrack, renderPins, tickVideo, vdrag, trackTime, pinDrag, timed, doubleSpeed, setFull, refit, screenFull */
  // ---------- video transport ----------
  const vtrack = $("#vtrack");
  function togglePlay() { if (!VID()) return; if (vid.paused) { if (vid.currentTime >= vdur() - 0.05) vid.currentTime = 0; vid.play().catch(() => {}); } else vid.pause(); }
  // onto the frame at t, kept inside the video (just past the frame's start, so the browser shows that frame)
  function setVideoTime(t) { vid.currentTime = clamp(snapT(t), 0, Math.max(0, vdur() - 1 / fps())) + 0.0005; }
  function seekTo(t) { if (!VID()) return; vid.pause(); scrubWant = null; setVideoTime(t); tickVideo(); }
  function scrubTo(t) {
    if (!VID()) return;
    if (vid.seeking) { scrubWant = t; tickVideo(); return; }      // the playhead follows now, the frame when it lands
    seekTo(t);
  }
  vid.addEventListener("seeked", () => { if (scrubWant != null) seekTo(scrubWant); });
  vid.addEventListener("emptied", () => { scrubWant = null; });   // another file: nothing of the old one waits
  function setRange(t) {
    rangeIn = t;
    if (t != null) toast("Range from " + tcOf(t) + ": move to its end, then write or mark");
    tickVideo();
  }
  function toggleRange() { if (!VID() || RO) return; setRange(rangeIn == null ? nowT() : null); }
  function buildTrack() { resetSpan(); layoutWindow(); }
  // the timeline over the stretch it shows (wave.js): times, beats, pins and the sound
  // in seconds while it shows much, in frames once a frame is wide enough: a tick for each, and its timecode on every few
  const FRAME_SEEN = 6;                                          // px a frame takes from where each has its tick, and the playhead its roof
  const TICKS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];
  function drawTrack() {
    const d = tdur(), span = tB - tA, px = vtrack.clientWidth || 800, f1 = fps(), fw = framePx(), whole = Math.round(f1);
    const few = Array.from({ length: whole - 1 }, (_, i) => i + 1).find((n) => whole % n === 0 && n * fw >= 78);      // frames from one timecode to the next
    let h = "";
    const mark = (t, cls, text) => { const x = tpos(t) * px; if (x < 6 || x > px - 6) return;                          // none on the box's round corners
      h += `<span class="tick${cls}" style="left:${x / px * 100}%"></span>` + (text && t > 0 && x > 30 && x < px - 30 ? `<span class="tlab" style="left:${x / px * 100}%">${text}</span>` : ""); };
    if (fw >= FRAME_SEEN) for (let k = Math.ceil(tA * f1 - 1e-6); k <= tB * f1 + 1e-6; k++) if (few ? k % few : k % whole) mark(k / f1, " fr", "");
    if (few) for (let k = Math.ceil(tA * f1 / few - 1e-6) * few; k <= tB * f1 + 1e-6; k += few) mark(k / f1, "", tcOf(k / f1));
    else { const step = TICKS.find((s) => s / span * px >= 56) || 3600; for (let k = Math.ceil(tA / step - 1e-6); k * step <= tB + 1e-6; k++) mark(k * step, "", k * step + "s"); }
    $("#vticks").innerHTML = h;
    const beats = cur.beats || [], bl = $("#vbeats");
    bl.hidden = !beats.length;
    // the video's parts: a click goes to where one starts, a double-click zooms the timeline to it
    bl.innerHTML = beats.map((b, i) => { const a = clamp(tpos(b.a), 0, 1), z = clamp(tpos(b.b), 0, 1), w = (z - a) * px; if (z <= a) return "";
      return `<button class="vbeat${tpos(b.a) < -1e-4 ? " from" : ""}${tpos(b.b) > 1.0001 ? " on" : ""}" tabindex="-1" data-i="${i}" aria-label="${esc(b.label)}" style="left:${a * 100}%;width:${(z - a) * 100}%"><i></i>${w >= 34 ? `<span>${esc(b.label)}</span>` : ""}${w >= 70 ? "<b hidden></b>" : ""}</button>`; }).join("");
    bl.querySelectorAll(".vbeat").forEach((el) => { const b = beats[+el.dataset.i], pad = (b.b - b.a) * .04; el.addEventListener("click", () => seekTo(b.a)); el.addEventListener("dblclick", () => setSpan(b.a - pad, b.b + pad)); });
    renderPins(); drawWave(); if (d) tickVideo();
  }
  // A note on the timeline: a pin at its moment; a range is a solid clip in the note's colour, cut square where it starts and ends,
  // with a grip inside each end. pinsOf(at, a, b, w): the html of the clips, and of the pins and grips between a and b, each
  // time placed by at(t) in % of a line w px wide; `last` draws the last round's notes, hollow and faint, which only show where they were.
  const GRIPS = 26;                                              // px: a clip shorter than this has no room for its grips' lines
  function pinsOf(at, a, b, w, notes = onImage(), last = false) {
    const how = RO || last || isSolo() ? "" : " · drag to move";
    let p = "", r = "";
    for (const m of notes) {
      if (m.t == null) continue;
      const cls = last ? " last" : (m.status === "done" ? " done" : "") + (m.id === activeId || m.id === focusId ? " sel" : "") + (noteColor(m) === COLORS.ink ? " ink" : ""), c = `--c:${noteColor(m)}`;
      const id = (t) => (last ? `data-at="${t}" data-was="${esc(m.id)}"` : `data-id="${esc(m.id)}"`), no = (last ? "Last round, #" : "#") + m.n, about = last ? esc(noteTip(m)) : m.text ? " · " + esc(m.text.slice(0, 80)) : "", inside = (t) => t >= a - 1e-6 && t <= b + 1e-6;
      if (m.t2 == null) {
        if (inside(m.t)) p += `<span class="vpin${cls}" ${id(m.t)} data-end="t" title="${no} · ${esc(whereText(m))}${about}${how}" style="left:${at(m.t)}%;${c}"></span>`;
        continue;
      }
      const x = Math.max(m.t, a), y = Math.min(m.t2, b), thin = (at(m.t2) - at(m.t)) / 100 * w < GRIPS ? " thin" : "";
      if (y > x) r += `<span class="vrng${cls}${m.t < a ? " from" : ""}${m.t2 > b ? " on" : ""}" ${id(m.t)} title="${no} · ${esc(whereText(m))}${about}${how}" style="left:${at(x)}%;width:${at(y) - at(x)}%;${c}"></span>`;
      for (const [end, side, word] of [["t", "in", "starts"], ["t2", "out", "ends"]]) if (inside(m[end]))
        p += `<span class="vpin vend ${side}${thin}${cls}" ${id(m[end])} data-end="${end}" title="${no} ${word} at ${tcOf(m[end])}${about}${how ? " · drag to move this end" : ""}" style="left:${at(m[end])}%;${c}"></span>`;
    }
    return [r, p];
  }
  // the open notes of each part of the video, on its box
  function countBeats() {
    const open = onImage().filter((m) => m.t != null && m.status !== "done");
    for (const el of $("#vbeats").querySelectorAll(".vbeat")) {
      const b = cur.beats[+el.dataset.i], n = open.filter((m) => m.t >= b.a - 1e-3 && m.t < b.b - 1e-3).length, num = el.querySelector("b");
      el.title = [b.label, tcOf(b.a) + " to " + tcOf(b.b) + (n ? " · " + n + " open note" + (n > 1 ? "s" : "") : ""), "Double-click zooms in on it"].join("\n");
      if (num) { num.textContent = n; num.hidden = !n; }
    }
  }
  function renderPins() {
    if (!VID()) return;
    countBeats();
    const at = (t) => tpos(t) * 100, w = vtrack.clientWidth, [r, p] = pinsOf(at, tA, tB, w), [r0, p0] = pinsOf(at, tA, tB, w, lastNotes(), true);
    $("#vranges").innerHTML = r0 + r; $("#vpins").innerHTML = p0 + p;
    if (isSolo()) { const d = tdur(); $("#dpins").innerHTML = pinsOf((t) => t / d * 100, 0, d, $("#dline").clientWidth).join(""); }
  }
  let vraf = 0;
  function tickVideo() {
    if (!VID()) return;
    const t = shownT(), d = vdur() || cur.dur || 1;
    keepInView(t);
    $("#vtc").innerHTML = tcOf(t) + " <small>/ " + tcOf(d) + "</small>";
    // once frames can be told apart the playhead sits on its frame's start, and a roof as wide as the frame shows which it is
    const fw = framePx(), byFrame = fw >= 3, isSeen = fw >= FRAME_SEEN, at = tpos(byFrame ? frameStart(t) : t), h = $("#vhead"), px = vtrack.clientWidth;
    $("#vframe").style.width = isSeen ? clamp(fw, 0, Math.max(0, px - at * px)) + "px" : "0";
    h.style.left = clamp(at, 0, 1) * 100 + "%"; h.style.opacity = at < -.001 || at > 1.001 ? 0 : 1;
    const vin = $("#vin"); vin.hidden = rangeIn == null || rangeIn < tA || rangeIn > tB; if (rangeIn != null) vin.style.left = tpos(rangeIn) * 100 + "%";
    if (waveOn()) paintPast();
    syncCompare(); tickSolo();
    const playing = !vid.paused && !vid.ended;
    $("#vplay").querySelector(".lbl").textContent = playing ? "Pause" : "Play"; $("#vplay").classList.toggle("on", playing);
    $("#vplay").querySelector("svg").innerHTML = playing ? '<path d="M8 5v14M16 5v14"/>' : '<path d="M8 5l11 7-11 7z"/>';
    const beats = cur.beats || [];
    $("#vbeats").querySelectorAll(".vbeat").forEach((el) => { const b = beats[+el.dataset.i], a = Math.max(b.a, tA), z = Math.min(b.b, tB); el.classList.toggle("cur", t >= b.a && t < b.b); el.style.setProperty("--p", clamp((t - a) / (z - a), 0, 1) * 100 + "%"); });
    schedule();
  }
  function loopVideo() { tickVideo(); vraf = !vid.paused && !vid.ended ? requestAnimationFrame(loopVideo) : 0; }
  vid.addEventListener("play", () => { if (!vraf) vraf = requestAnimationFrame(loopVideo); });
  ["pause", "seeked", "ended", "durationchange"].forEach((ev) => vid.addEventListener(ev, () => { if (ev === "durationchange" && VID()) buildTrack(); tickVideo(); }));
  // Zoomed in, a drag held at or past an end of what the timeline shows moves the timeline that way, faster the further out, up to
  // the video's own start and end; the drag goes on with it. box: the timeline on screen; move(k): shows k of its length further on,
  // and says whether it could; again(e): the drag's own move, false once it has ended.
  let edge = null;
  function edgeRun(e, box, move, again) {
    const isOn = !!edge; edge = { e, box, move, again, at: isOn ? edge.at : 0 }; if (isOn) return;
    const step = (now) => {
      const g = edge; if (!g) return; const r = g.box.getBoundingClientRect(), x = g.e.clientX, out = x <= r.left + 2 ? x - r.left - 2 : x >= r.right - 2 ? x - r.right + 2 : 0;
      const dt = g.at ? Math.min(.05, (now - g.at) / 1000) : 0; g.at = now;
      if (out && dt && g.move(Math.sign(out) * (.35 + Math.min(1.65, Math.abs(out) / 60)) * dt) && g.again(g.e) === false) { edge = null; return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const edgeStop = () => { edge = null; };
  const moveSpan = (k) => { const was = tA, by = k * (tB - tA); if (isZoomed()) setSpan(tA + by, tB + by); return tA !== was; };
  let vdrag = false;
  const trackTime = (e) => { const r = vtrack.getBoundingClientRect(); return tA + clamp((e.clientX - r.left) / r.width, 0, 1) * (tB - tA); };
  const frameStart = (t) => Math.floor(t * fps() + .02) / fps();      // the start of the frame showing at t
  const trackSeek = (e) => { const t = trackTime(e); scrubTo(framePx() >= 3 ? frameStart(t) : t); };
  const endScrub = () => { if (vdrag) { vdrag = false; dragLock(false); } };
  // A note on the timeline moves by dragging it: a pin moves its note's moment; a range's in or out end moves that
  // end (never past the other: a range stays at least a frame long); a drag on the bar between them (or Shift + drag on
  // an end) slides the whole range, keeping its length. The frame follows the end being moved. A press that doesn't move (less
  // than DRAG_PX) opens the note. The playhead is moved by its handle, or anywhere on the track beside or below the notes.
  // The note is looked up by id on every move: a reply or another viewer's change arriving mid-drag puts a fresh copy of
  // it in marks, and the move goes on that copy.
  const DRAG_PX = 3;
  let pinDrag = null;                                            // { id, end: "t" | "t2" | "both", x0, grab, before, moved }
  const dragEndAt = (p, m) => (p.end === "t2" ? m.t2 : m.t);     // the time the frame follows: the end being moved
  vtrack.addEventListener("pointerdown", (e) => {
    const hit = e.target.closest(".vpin, .vrng"), m = hit && marks.get(hit.dataset.id);
    if (hit && hit.dataset.at) { if (e.button === 0) seekTo(+hit.dataset.at); return; }      // a note of the last round: its frame
    if (m) {
      if (e.button !== 0) return;
      e.preventDefault(); getSelection()?.removeAllRanges(); dragLock(true);
      const end = hit.classList.contains("vrng") || (e.shiftKey && m.t2 != null) ? "both" : hit.dataset.end || "t";
      pinDrag = { id: m.id, end, x0: e.clientX, grab: trackTime(e), before: { t: m.t, t2: m.t2, tc: m.tc }, moved: false };
      vtrack.classList.toggle("slide", end === "both" && !RO);
      try { vtrack.setPointerCapture(e.pointerId); } catch (_) {}
      return;
    }
    startScrub(e);
  });
  function startScrub(e) {
    getSelection()?.removeAllRanges();                             // a selection made before goes too
    vdrag = true; dragLock(true);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} trackSeek(e);
  }
  for (const s of ["#wave", "#vhead"]) $(s).addEventListener("pointerdown", (e) => { if (e.button === 0) startScrub(e); });
  function dragPin(e) {
    const p = pinDrag, m = marks.get(p.id), b = p.before;
    if (!m || RO || (!p.moved && Math.abs(e.clientX - p.x0) < DRAG_PX)) return;
    p.moved = true;
    const d = cur.dur || vdur(), f1 = 1 / fps(), t = snapT(trackTime(e));
    if (p.end === "both") { const len = b.t2 - b.t; m.t = clamp(snapT(b.t + t - p.grab), 0, Math.max(0, snapT(d - len))); m.t2 = snapT(m.t + len); }
    else if (p.end === "t2") m.t2 = clamp(t, m.t + f1, d);
    else m.t = m.t2 != null ? clamp(t, 0, m.t2 - f1) : clamp(t, 0, d);
    m.tc = tcOf(m.t);
    renderPins(); scrubTo(dragEndAt(p, m));
  }
  // the button comes up (or the window loses it): a move is saved and can be undone; a press that didn't move opens the note
  function endPinDrag() {
    const p = pinDrag; if (!p) return;
    pinDrag = null; dragLock(false); vtrack.classList.remove("slide");
    const m = marks.get(p.id);
    if (!m) return;                                                // deleted elsewhere meanwhile
    // a click on the bar leaves the playhead where it is inside the range
    if (!p.moved) { const t = shownT(); if (p.end !== "both" || t < m.t - 1e-3 || t > m.t2 + 1e-3) seekTo(dragEndAt(p, m)); openComment(m.id, false); return; }
    if (m.t === p.before.t && m.t2 === p.before.t2) return;        // dragged back to where it was
    undo.push({ t: "time", id: m.id, before: p.before });
    touched(m); saveNow(m.id, "time");
    renderAll();
  }
  // the drag follows the pointer and ends wherever the button comes up, also where the track couldn't capture the pointer
  const trackDrag = (e) => { if (pinDrag) dragPin(e); else if (vdrag) trackSeek(e); else return false; };
  window.addEventListener("pointermove", (e) => { if (trackDrag(e) !== false && isZoomed()) edgeRun(e, vtrack, moveSpan, trackDrag); });
  for (const ev of ["pointerup", "pointercancel", "blur"]) window.addEventListener(ev, () => { edgeStop(); endPinDrag(); endScrub(); });
  // with Shift held, a range's ends show the grab cursor too: Shift + drag slides the whole range
  addEventListener("keydown", (e) => { if (e.key === "Shift") vtrack.classList.add("shift"); });
  addEventListener("keyup", (e) => { if (e.key === "Shift") vtrack.classList.remove("shift"); });
  addEventListener("blur", () => vtrack.classList.remove("shift"));
  $("#vplay").addEventListener("click", togglePlay);
  $("#vback").addEventListener("click", () => scrubTo(shownT() - 1 / fps()));
  $("#vfwd").addEventListener("click", () => scrubTo(shownT() + 1 / fps()));
  const timed = () => onImage().filter((m) => m.t != null).sort((a, b) => a.t - b.t);
  $("#vprev").addEventListener("click", () => { const t = shownT(), p = timed().filter((m) => m.t < t - 0.02).pop(); if (p) { seekTo(p.t); openComment(p.id, false); } else seekTo(0); });
  $("#vnext").addEventListener("click", () => { const t = shownT(), n = timed().find((m) => m.t > t + 0.02); if (n) { seekTo(n.t); openComment(n.id, false); } });
  $("#vsetin").addEventListener("click", toggleRange);
  // playback speed, kept for the whole visit (other video tabs and versions too). The default rate goes with it, because
  // loading another file resets the rate to the default. Audio keeps its pitch. N is 2× only while the video plays: N again or
  // a pause goes back to the speed before, and N on a paused video plays it at 2×. A 2× picked in the menu stays.
  let speed = 1, speedBack = 1, isByKey = false;               // speedBack: the last speed that wasn't 2×, where N returns; isByKey: N set the 2×
  vid.preservesPitch = true;
  function setSpeed(r) {
    if (r !== 2) speedBack = r;
    isByKey = false;
    speed = r; vid.defaultPlaybackRate = r; vid.playbackRate = r;
    for (const b of $("#speedMenu").children) { const on = +b.dataset.speed === r; b.setAttribute("aria-checked", String(on)); if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); }
    $("#vspeedShort").textContent = r + "×"; $("#vspeed").setAttribute("aria-label", "Playback speed, " + r + "×");
  }
  function doubleSpeed() {
    const isStart = vid.paused, isFast = isStart || speed !== 2;
    setSpeed(isFast ? 2 : speedBack); isByKey = isFast;
    if (isStart) togglePlay();
  }
  vid.addEventListener("pause", () => { if (isByKey && vid.paused) setSpeed(speedBack); });
  $("#vspeed").addEventListener("click", () => openMenu($("#speedMenu"), $("#vspeed"), true));
  $("#speedMenu").addEventListener("click", (e) => { const b = e.target.closest("[data-speed]"); if (b) { closeMenu(); setSpeed(+b.dataset.speed); } });   // nothing keeps the focus, so Space plays again
  setSpeed(1);
  // full screen, for image and video tabs: the frame and the notes panel take the whole screen (the status line steps aside;
  // the slim header stays, so the tabs still switch files without leaving full screen)
  function setFull(on) {
    if (on === app.classList.contains("full")) return;
    app.classList.toggle("full", on);
    const fb = $("#fullBtn"); fb.setAttribute("aria-pressed", String(on)); fb.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    fb.removeAttribute("data-tip"); fb.title = on ? "Exit full screen (" + (keysOf("fullScreen") ? keysOf("fullScreen") + " or " : "") + "Esc)" : "Full screen" + keyHint("fullScreen");
    screenFull(on); refit();
  }
  // the picture fitted again, once the page has its new shape
  function refit() { autoFit = true; requestAnimationFrame(() => { layoutWindow(); measure(); if (vw && vh) { view.z = fitZ(); clampView(); } schedule(); }); }
  // In an artifact that already has the browser's full screen MarkRoom only fills the page: there the browser takes Escape before
  // any page sees it and leaves every full screen at once, so a second one inside the first would always go with it.
  const isPageFull = () => window.parent !== window && !document.fullscreenElement && innerWidth >= screen.width * .98 && innerHeight >= screen.height * .9;
  let isTold = false;
  function screenFull(on) {
    if (on && isPageFull()) {
      const back = keysOf(isSolo() ? "previewFull" : "fullScreen"); if (back && !isTold) toast(back + " comes back here. Escape leaves the artifact’s full screen first."); isTold = true; return;
    }
    try {
      // the whole page, not just .app: the Send and Copy pop-ups, messages and the picture viewer sit outside it
      const root = document.documentElement;
      if (on && !document.fullscreenElement && root.requestFullscreen) root.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch (_) {}
  }
  // the browser's Escape closed it: the last thing opened goes, and what was open before it stays
  document.addEventListener("fullscreenchange", () => { if (document.fullscreenElement) return; if (isSolo()) setSolo(false); else setFull(false); });
  $("#fullBtn").addEventListener("click", () => setFull(!app.classList.contains("full")));

