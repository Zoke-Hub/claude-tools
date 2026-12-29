/* PART video.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The video's transport: playhead, timeline pins and ranges, speed, full screen.
   Needs: core, keys, marks, notes, cards, saving, input, send, layout, wave, compare, solo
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
  function buildTrack() { resetSpan(); drawWave(); layoutWindow(); }
  // the timeline over the stretch it shows (wave.js): times, beats, pins and the sound
  const TICKS = [.1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];
  function drawTrack() {
    const d = tdur(), span = tB - tA, px = vtrack.clientWidth || 800, step = TICKS.find((s) => s / span * px >= 56) || 3600;
    let h = "";
    for (let k = Math.ceil(tA / step - 1e-6); k * step <= tB + 1e-6; k++) { const s = k * step, x = tpos(s);
      h += `<span class="tick" style="left:${x * 100}%"></span>` + (s > 0 && x * px > 16 && x * px < px - 16 ? `<span class="tlab" style="left:${x * 100}%">${+s.toFixed(1)}s</span>` : ""); }
    $("#vticks").innerHTML = h;
    const beats = cur.beats || [], bl = $("#vbeats");
    bl.hidden = !beats.length;
    bl.innerHTML = beats.map((b, i) => { const a = clamp(tpos(b.a), 0, 1), z = clamp(tpos(b.b), 0, 1); return z > a ? `<span class="vbeat" data-i="${i}" title="${esc(b.label)}" style="left:${a * 100}%;width:${(z - a) * 100}%">${esc(b.label)}</span>` : ""; }).join("");
    bl.querySelectorAll(".vbeat").forEach((el) => el.addEventListener("click", () => seekTo(beats[+el.dataset.i].a)));
    renderPins(); drawWave(); if (d) tickVideo();
  }
  // A note on the timeline: a pin at its moment; a range is the pin drawn out, one at each end with a bar between their heads.
  // pinsOf(at, a, b): the html of the bars and of the pins between a and b, each time placed by at(t) in %
  function pinsOf(at, a, b) {
    const how = RO ? "" : " · drag to move";
    let p = "", r = "";
    for (const m of onImage()) {
      if (m.t == null) continue;
      const cls = (m.status === "done" ? " done" : "") + (m.id === activeId || m.id === focusId ? " sel" : ""), c = `--c:${noteColor(m)}`;
      const id = esc(m.id), about = m.text ? " · " + esc(m.text.slice(0, 80)) : "", inside = (t) => t >= a - 1e-6 && t <= b + 1e-6;
      if (m.t2 == null) {
        if (inside(m.t)) p += `<span class="vpin${cls}" data-id="${id}" data-end="t" title="#${m.n} · ${esc(whereText(m, false))}${about}${how}" style="left:${at(m.t)}%;${c}"></span>`;
        continue;
      }
      const x = Math.max(m.t, a), y = Math.min(m.t2, b);
      if (y > x) r += `<span class="vrng${cls}" data-id="${id}" style="left:${at(x)}%;width:${at(y) - at(x)}%;${c}"></span>`;
      for (const [end, side, word] of [["t", "in", "starts"], ["t2", "out", "ends"]]) if (inside(m[end]))
        p += `<span class="vend vpin ${side}${cls}" data-id="${id}" data-end="${end}" title="#${m.n} ${word} at ${tcOf(m[end])}${about}${RO ? "" : " · drag to move this end; Shift + drag moves the whole range"}" style="left:${at(m[end])}%;${c}"></span>`;
    }
    return [r, p];
  }
  function renderPins() {
    if (!VID()) return;
    [$("#vranges").innerHTML, $("#vpins").innerHTML] = pinsOf((t) => tpos(t) * 100, tA, tB);
    if (isSolo()) { const d = tdur(); $("#dpins").innerHTML = pinsOf((t) => t / d * 100, 0, d).join(""); }
  }
  let vraf = 0;
  function tickVideo() {
    if (!VID()) return;
    const t = shownT(), d = vdur() || cur.dur || 1;
    keepInView(t);
    $("#vtc").innerHTML = tcOf(t) + " <small>/ " + tcOf(d) + "</small>";
    const at = tpos(t), h = $("#vhead"); h.style.left = clamp(at, 0, 1) * 100 + "%"; h.style.opacity = at < -.001 || at > 1.001 ? 0 : 1;
    const vin = $("#vin"); vin.hidden = rangeIn == null || rangeIn < tA || rangeIn > tB; if (rangeIn != null) vin.style.left = tpos(rangeIn) * 100 + "%";
    if (waveOn()) paintPast();
    syncCompare(); tickSolo();
    const playing = !vid.paused && !vid.ended;
    $("#vplay").querySelector(".lbl").textContent = playing ? "Pause" : "Play"; $("#vplay").classList.toggle("on", playing);
    $("#vplay").querySelector("svg").innerHTML = playing ? '<path d="M8 5v14M16 5v14"/>' : '<path d="M8 5l11 7-11 7z"/>';
    const beats = cur.beats || [];
    $("#vbeats").querySelectorAll(".vbeat").forEach((el) => { const b = beats[+el.dataset.i]; el.classList.toggle("cur", !!b && t >= b.a && t < b.b); });
    schedule();
  }
  function loopVideo() { tickVideo(); vraf = !vid.paused && !vid.ended ? requestAnimationFrame(loopVideo) : 0; }
  vid.addEventListener("play", () => { if (!vraf) vraf = requestAnimationFrame(loopVideo); });
  ["pause", "seeked", "ended", "durationchange"].forEach((ev) => vid.addEventListener(ev, () => { if (ev === "durationchange" && VID()) buildTrack(); tickVideo(); }));
  let vdrag = false;
  const trackTime = (e) => { const r = vtrack.getBoundingClientRect(); return tA + clamp((e.clientX - r.left) / r.width, 0, 1) * (tB - tA); };
  const trackSeek = (e) => scrubTo(trackTime(e));
  const endScrub = () => { if (vdrag) { vdrag = false; dragLock(false); } };
  // A note on the timeline moves by dragging it: a pin moves its note's moment; a range note's in or out icon moves that
  // end (never past the other: a range stays at least a frame long); Shift + drag on either end or on the bar between them
  // slides the whole range, keeping its length. The frame follows the end being moved. A press that doesn't move (less
  // than DRAG_PX) opens the note, as a click on a pin always did; the bar without Shift moves the playhead, as before.
  // The note is looked up by id on every move: a reply or another viewer's change arriving mid-drag puts a fresh copy of
  // it in marks, and the move goes on that copy.
  const DRAG_PX = 3;
  let pinDrag = null;                                            // { id, end: "t" | "t2" | "both", x0, grab, before, moved }
  const dragEndAt = (p, m) => (p.end === "t2" ? m.t2 : m.t);     // the time the frame follows: the end being moved
  vtrack.addEventListener("pointerdown", (e) => {
    const hit = e.target.closest(".vpin, .vend, .vrng"), m = hit && marks.get(hit.dataset.id);
    if (m && (e.shiftKey || !hit.classList.contains("vrng"))) {
      if (e.button !== 0) return;
      e.preventDefault(); getSelection()?.removeAllRanges(); dragLock(true);
      const end = e.shiftKey && m.t2 != null ? "both" : hit.dataset.end || "t";
      pinDrag = { id: m.id, end, x0: e.clientX, grab: trackTime(e), before: { t: m.t, t2: m.t2, tc: m.tc }, moved: false };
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
  $("#wave").addEventListener("pointerdown", (e) => { if (e.button === 0) startScrub(e); });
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
    pinDrag = null; dragLock(false);
    const m = marks.get(p.id);
    if (!m) return;                                                // deleted elsewhere meanwhile
    if (!p.moved) { seekTo(dragEndAt(p, m)); openComment(m.id, false); return; }
    if (m.t === p.before.t && m.t2 === p.before.t2) return;        // dragged back to where it was
    undo.push({ t: "time", id: m.id, before: p.before });
    touched(m); saveNow(m.id, "time");
    renderAll();
  }
  // the drag follows the pointer and ends wherever the button comes up, also where the track couldn't capture the pointer
  window.addEventListener("pointermove", (e) => { if (pinDrag) dragPin(e); else if (vdrag) trackSeek(e); });
  for (const ev of ["pointerup", "pointercancel", "blur"]) window.addEventListener(ev, () => { endPinDrag(); endScrub(); });
  // with Shift held, a range's ends and bar show the grab cursor: Shift + drag slides the whole range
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
    $("#vspeedSel").value = String(r); $("#vspeedShort").textContent = r + "×";
  }
  function doubleSpeed() {
    const isStart = vid.paused, isFast = isStart || speed !== 2;
    setSpeed(isFast ? 2 : speedBack); isByKey = isFast;
    if (isStart) togglePlay();
  }
  vid.addEventListener("pause", () => { if (isByKey && vid.paused) setSpeed(speedBack); });
  $("#vspeedSel").addEventListener("change", (e) => { setSpeed(+e.target.value); e.target.blur(); });   // let go of the menu, so Space plays again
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
  function screenFull(on) {
    try {
      // the whole page, not just .app: the Send and Copy pop-ups, messages and the picture viewer sit outside it
      const root = document.documentElement;
      if (on && !document.fullscreenElement && root.requestFullscreen) root.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch (_) {}
  }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) { app.classList.contains("full") && setFull(false); setSolo(false); } });
  $("#fullBtn").addEventListener("click", () => setFull(!app.classList.contains("full")));

