/* PART layout.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: How the window is shared out: the picture's size, the notes beside it, the player's rows.
   Needs: core, marks, input, video, wave, compare
   Gives: work, isSolo, layoutWindow */
  // ---------- the window's layout ----------
  // The picture sets it: a video's frame is as large as the room over its timeline allows, and the timeline is as wide as it;
  // the notes take the rest, 288 px at least (264 with the sound wave off, so its room goes to the picture in a wide window
  // too). Height that is still over goes to the timeline and the wave, then to the picture's ground: nothing is left empty.
  // An image's ground fills the height. Side by side, the notes come under the two frames where there is height for them. In
  // a narrow window (the side panel) the picture runs edge to edge and everything else follows under it.
  const work = $(".work"), NARROW = matchMedia("(max-width: 1000px)");
  const isSolo = () => app.classList.contains("solo");
  const TRACK_H = 32, TWO_ROWS = 64, NOTES_H = 150;             // the track's (and the wave's) height at rest, the player's in two rows, the least for notes under two frames
  function layoutWindow() {
    if (!cur || isSolo()) return;
    const v = VID(), sides = cmpHow() === "sides", narrow = NARROW.matches, wave = v && waveOn();
    const w0 = work.clientWidth, h0 = work.clientHeight; if (!w0 || !h0) return;
    const cls = (n, on) => app.classList.toggle(n, on), px = (n, x) => app.style.setProperty(n, Math.floor(x) + "px"), r = W / H, room = w0 - 32;
    const tl = $("#tline"), tr = $("#vtrack"), wv = $("#wave");
    let pw = sides ? (room - 12) / 2 : room - 24 - (v ? (wave ? 288 : 264) : clamp(w0 * .19, 288, 380)), ph = h0 - 16, ctl = 304, one = v && narrow, under = false, more = 0, moreWave = 0;
    if (narrow) { ph = clamp(w0 / r, 160, Math.max(200, h0 * .6)); ctl = room; }
    else {
      const tlh = v ? tl.offsetHeight - tr.offsetHeight + TRACK_H - (wave ? wv.offsetHeight - TRACK_H : 0) : 0;
      if (v) ph -= tlh + (wave ? 16 : 12); else if (!sides && !$("#mini").hidden) ph -= pw / r + 12;
      if (v && !sides) pw = clamp(ph * r, Math.min(640, pw), pw);
      let over = v || sides ? Math.max(0, ph - pw / r) : 0; ph = Math.max(120, ph - over);
      if (v) { more = Math.min(over, 24); over -= more; one = tlh + more < TWO_ROWS; }
      under = sides && over >= NOTES_H;
      if (wave) { moreWave = clamp(over - (under ? NOTES_H + 60 : 0), 0, 32); over -= moreWave; }
      if (!under) ph += over;
      if (v && !sides) ctl = room - 24 - pw;
    }
    cls("is-image", !v); cls("is-video", v); cls("one", one); cls("sides", sides); cls("under", under);
    cls("mid", one && ctl < 440); cls("tight", one && !narrow && ctl < 380);
    px("--pw", pw); px("--ph", ph); px("--th", TRACK_H + more); px("--wh", TRACK_H + moreWave);
    const hd = $("#vhead").style, foot = wv.hidden ? tr : wv;
    hd.top = tr.offsetTop + "px"; hd.height = foot.offsetTop + foot.offsetHeight - tr.offsetTop + 2 + "px";
  }
  new ResizeObserver(layoutWindow).observe(work);
  NARROW.addEventListener("change", layoutWindow);

