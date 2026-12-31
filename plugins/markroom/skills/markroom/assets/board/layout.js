/* PART layout.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: How the window is shared out: the picture's size, the notes beside it, the player's rows.
   Needs: core, marks, input, video, wave, compare
   Gives: work, isSolo, layoutWindow */
  // ---------- the window's layout ----------
  // The picture sets it: a video's frame is as large as the room over its timeline allows, and the timeline is as wide as it;
  // the notes take the rest, 320 px at least (300 with the sound wave off), or the width the viewer gave them by dragging their edge. The
  // timeline and the wave stay low, unless the viewer pulled the timeline's top edge up (tall); with the wave off a few px of height that is still over go to the timeline, the rest to the picture's ground.
  // An image's ground fills the height. Side by side, the notes come under the two frames where there is height for them. In
  // a narrow window (the side panel) the picture runs edge to edge and everything else follows under it.
  const work = $(".work"), NARROW = matchMedia("(max-width: 1000px)");
  const isSolo = () => app.classList.contains("solo");
  const TRACK_H = 26, WAVE_H = 22, TWO_ROWS = 57, NOTES_H = 150;      // the track's and the wave's height at rest, the player's in two rows; the least for notes under two frames
  const SIDE = 12, GAP = 20, OVER_TL = 11, NOTES_W = 320, NOTES_OFF = 300;       // px, as in styles.css: beside and under everything, picture to notes, picture to timeline; the notes' least width, with the wave and without
  // the notes' width as this viewer set it (0: none, the layout's own), kept in this browser for this board
  const SIDE_KEY = "markroom:notes-width", SIDE_MIN = 280, sideMost = () => Math.max(SIDE_MIN, work.clientWidth * .6);
  let sideW = (() => { try { return +localStorage.getItem(SIDE_KEY) || 0; } catch (_) { return 0; } })();
  function setSide(w, keep) {
    sideW = w ? clamp(Math.round(w), SIDE_MIN, sideMost()) : 0; layoutWindow(); refit();
    if (keep) try { if (sideW) localStorage.setItem(SIDE_KEY, String(sideW)); else localStorage.removeItem(SIDE_KEY); } catch (_) {}
  }
  // the timeline's height as this viewer set it, kept as the width is: the px over its own height (0: none)
  const TALL_KEY = "markroom:timeline-height"; let tall = 0;
  try { tall = +localStorage.getItem(TALL_KEY) || 0; } catch (_) {}
  function setTall(px, keep) {
    tall = px > 0 ? Math.round(Math.min(px, tallMost())) : 0; layoutWindow(); refit();
    if (keep) try { if (tall) localStorage.setItem(TALL_KEY, String(tall)); else localStorage.removeItem(TALL_KEY); } catch (_) {}
  }
  const tallMost = () => (waveOn() ? Math.max(0, work.clientHeight * .5 - 80) : 56);
  function layoutWindow() {
    if (!cur || isSolo()) return;
    const v = VID(), sides = cmpHow() === "sides", narrow = NARROW.matches, wave = v && waveOn();
    const w0 = work.clientWidth, h0 = work.clientHeight; if (!w0 || !h0) return;
    const cls = (n, on) => app.classList.toggle(n, on), px = (n, x) => app.style.setProperty(n, Math.floor(x) + "px"), r = W / H, room = w0 - 2 * SIDE;
    const tl = $("#tline"), tr = $("#vtrack"), wv = $("#wave");
    let pw = sides ? (room - 12) / 2 : room - GAP - (v ? (wave ? NOTES_W : NOTES_OFF) : clamp(w0 * .22, 330, 440)), ph = h0 - SIDE, ctl = 304, one = v && narrow, under = false, more = 0, pulled = 0;
    const own = sideW && !sides && !narrow ? clamp(sideW, SIDE_MIN, sideMost()) : 0; if (own) pw = room - GAP - own;
    if (narrow) { ph = clamp(w0 / r, 160, Math.max(200, h0 * .6)); ctl = room; }
    else {
      const tlh = v ? tl.offsetHeight - tr.offsetHeight - (wv.hidden ? 0 : wv.offsetHeight - WAVE_H) + TRACK_H : 0;
      if (v && !sides) { pulled = Math.min(tall, tallMost()); more = wave ? Math.min(pulled / 4, 14) : pulled; ph -= pulled; }
      if (v) ph -= tlh + OVER_TL; else if (!sides && !$("#mini").hidden) ph -= Math.min(pw, 940) / r + 14;      // the overview as tall as it is (.mini)
      if (v && !sides && !own) pw = clamp((ph + pulled) * r, Math.min(640, pw), pw);      // the notes' side never moves with the timeline
      let over = v || sides ? Math.max(0, ph - pw / r) : 0; ph = Math.max(120, ph - over);
      if (v) { if (!wave && !pulled) { more = Math.min(over, 8); over -= more; } one = sides && tlh < TWO_ROWS; }
      under = sides && over >= NOTES_H;
      if (!under) ph += over;
      if (v && !sides) ctl = room - GAP - pw;
    }
    cls("is-image", !v); cls("is-video", v); cls("one", one); cls("sides", sides); cls("under", under);
    cls("mid", one && ctl < 440); cls("tight", one && !narrow && ctl < 380); cls("slim", !narrow && !sides && room - GAP - pw < 300);
    px("--pw", pw); px("--ph", ph); px("--th", TRACK_H + more); px("--wh", WAVE_H + (wave ? pulled - Math.floor(more) : 0));
    if (v && !sides && !narrow) px("--ctlh", $("#ctl").offsetHeight);                            // the notes end over the player, which stays at the foot
    document.documentElement.style.setProperty("--foot", Math.ceil(h0 - ph) + "px");            // for the notices over the timeline
    const hd = $("#vhead").style, foot = wv.hidden ? tr : wv;
    hd.top = tr.offsetTop + "px"; hd.height = foot.offsetTop + foot.offsetHeight - tr.offsetTop + 2 + "px";
  }
  {
    const grip = $("#sideGrip"), now = () => $("#side").getBoundingClientRect().width - 2 * SIDE; let g = null;
    grip.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); g = { x: e.clientX, w: now(), id: e.pointerId }; grip.classList.add("drag"); dragLock(true); try { grip.setPointerCapture(e.pointerId); } catch (_) {} });
    grip.addEventListener("pointermove", (e) => { if (g && !e.buttons) end(); if (g && e.pointerId === g.id && e.clientX !== g.x) setSide(g.w + g.x - e.clientX); });
    const end = () => { if (!g) return; g = null; grip.classList.remove("drag"); dragLock(false); setSide(sideW, true); };   // also a release the page didn't see
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) grip.addEventListener(ev, end);
    grip.addEventListener("dblclick", () => setSide(0, true));
    grip.addEventListener("keydown", (e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); e.stopPropagation(); setSide(now() + (e.key === "ArrowLeft" ? 20 : -20), true); });
  }
  {
    const grip = $("#tallGrip"), now = () => $("#vtrack").offsetHeight - TRACK_H + (waveOn() ? $("#wave").offsetHeight - WAVE_H : 0); let g = null;
    const end = () => { if (!g) return; const moved = g.moved; g = null; grip.classList.remove("drag"); dragLock(false); if (moved) setTall(tall, true); };
    grip.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); g = { y: e.clientY, h: now(), id: e.pointerId, moved: false }; grip.classList.add("drag"); dragLock(true); try { grip.setPointerCapture(e.pointerId); } catch (_) {} });
    grip.addEventListener("pointermove", (e) => { if (g && !e.buttons) end(); if (!g || e.pointerId !== g.id || (e.clientY === g.y && !g.moved)) return; g.moved = true; setTall(Math.max(0, g.h + g.y - e.clientY)); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) grip.addEventListener(ev, end);
    grip.addEventListener("dblclick", () => setTall(0, true));
    grip.addEventListener("keydown", (e) => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); e.stopPropagation(); setTall(now() + (e.key === "ArrowUp" ? 20 : -20), true); });
  }
  new ResizeObserver(layoutWindow).observe(work);
  NARROW.addEventListener("change", layoutWindow);

