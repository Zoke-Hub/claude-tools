/* PART layout.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: How the window is shared out: the picture's size, the notes beside it, the player's rows.
   Needs: core, marks, input, video, wave, compare
   Gives: work, isSolo, layoutWindow */
  // ---------- the window's layout ----------
  // The picture sets it: a video's frame is as large as the room over its timeline allows, and the timeline is as wide as it;
  // the notes take the rest, 260 px at least (236 with the sound wave off, so its room goes to the picture in a wide window too). The
  // timeline and the wave stay low; with the wave off a few px of height that is still over go to the timeline, the rest to the picture's ground.
  // An image's ground fills the height. Side by side, the notes come under the two frames where there is height for them. In
  // a narrow window (the side panel) the picture runs edge to edge and everything else follows under it.
  const work = $(".work"), NARROW = matchMedia("(max-width: 1000px)");
  const isSolo = () => app.classList.contains("solo");
  const TRACK_H = 26, WAVE_H = 22, TWO_ROWS = 57, NOTES_H = 150;      // the heights at rest: the track, the wave, the player in two rows; the least for notes under two frames
  const SIDE = 12, GAP = 20, OVER_TL = 11, NOTES_W = 260, NOTES_OFF = 236;       // px, as in styles.css: beside and under everything, picture to notes, picture to timeline; the notes' least width, with the wave and without
  function layoutWindow() {
    if (!cur || isSolo()) return;
    const v = VID(), sides = cmpHow() === "sides", narrow = NARROW.matches, wave = v && waveOn();
    const w0 = work.clientWidth, h0 = work.clientHeight; if (!w0 || !h0) return;
    const cls = (n, on) => app.classList.toggle(n, on), px = (n, x) => app.style.setProperty(n, Math.floor(x) + "px"), r = W / H, room = w0 - 2 * SIDE;
    const tl = $("#tline"), tr = $("#vtrack"), wv = $("#wave");
    let pw = sides ? (room - 12) / 2 : room - GAP - (v ? (wave ? NOTES_W : NOTES_OFF) : clamp(w0 * .19, 288, 380)), ph = h0 - SIDE, ctl = 304, one = v && narrow, under = false, more = 0;
    if (narrow) { ph = clamp(w0 / r, 160, Math.max(200, h0 * .6)); ctl = room; }
    else {
      const tlh = v ? tl.offsetHeight - tr.offsetHeight + TRACK_H - (wave ? wv.offsetHeight - WAVE_H : 0) : 0;
      if (v) ph -= tlh + OVER_TL; else if (!sides && !$("#mini").hidden) ph -= pw / r + 12;
      if (v && !sides) pw = clamp(ph * r, Math.min(640, pw), pw);
      let over = v || sides ? Math.max(0, ph - pw / r) : 0; ph = Math.max(120, ph - over);
      if (v) { more = wave ? 0 : Math.min(over, 8); over -= more; one = tlh < TWO_ROWS; }
      under = sides && over >= NOTES_H;
      if (!under) ph += over;
      if (v && !sides) ctl = room - GAP - pw;
    }
    cls("is-image", !v); cls("is-video", v); cls("one", one); cls("sides", sides); cls("under", under);
    cls("mid", one && ctl < 440); cls("tight", one && !narrow && ctl < 380); cls("slim", !narrow && !sides && room - GAP - pw < 300);
    px("--pw", pw); px("--ph", ph); px("--th", TRACK_H + more); px("--wh", WAVE_H);
    document.documentElement.style.setProperty("--foot", Math.ceil(h0 - ph) + "px");            // for the notices over the timeline
    const hd = $("#vhead").style, foot = wv.hidden ? tr : wv;
    hd.top = tr.offsetTop + "px"; hd.height = foot.offsetTop + foot.offsetHeight - tr.offsetTop + 2 + "px";
  }
  new ResizeObserver(layoutWindow).observe(work);
  NARROW.addEventListener("change", layoutWindow);

