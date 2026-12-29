/* PART layout.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: How the window is shared out: the picture's size, the notes beside it, the player's rows.
   Needs: core, marks, input, video, wave, compare
   Gives: work, isSolo, layoutWindow */
  // ---------- the window's layout ----------
  // The picture sets it: a video's frame is as large as the height left over its timeline allows, and the timeline is as wide
  // as it; the notes take the rest, 288 to 380 px at least. An image's ground fills the height. In a narrow window (the side
  // panel) the picture runs edge to edge and everything else follows under it.
  const work = $(".work"), NARROW = matchMedia("(max-width: 1000px)");
  const isSolo = () => app.classList.contains("solo");
  function layoutWindow() {
    if (!cur || isSolo()) return;
    const v = VID(), sides = cmpHow() === "sides", narrow = NARROW.matches, one = v && (narrow || !waveOn());
    const w0 = work.clientWidth, h0 = work.clientHeight; if (!w0 || !h0) return;
    const cls = (n, on) => app.classList.toggle(n, on), r = W / H, room = w0 - 32, note = clamp(w0 * .19, one || !v ? 288 : 304, 380);
    cls("is-image", !v); cls("is-video", v); cls("one", one); cls("sides", sides);
    let pw = sides ? (room - 12) / 2 : room - 24 - note, ph = h0 - 16, ctl = 304;
    if (narrow) { ph = clamp(w0 / r, 160, Math.max(200, h0 * .6)); ctl = room; }
    else if (v) {
      ph -= Math.max($("#tline").offsetHeight, one ? 40 : 66) + (one ? 12 : 16);
      if (!sides) pw = clamp(ph * r, Math.min(640, pw), pw);
      ph = Math.max(120, Math.min(ph, pw / r));
      if (!sides) ctl = room - 24 - pw;
    } else if (!$("#mini").hidden) ph -= pw / r + 12;
    cls("mid", one && ctl < 440); cls("tight", one && !narrow && ctl < 380);
    app.style.setProperty("--pw", Math.floor(pw) + "px"); app.style.setProperty("--ph", Math.floor(ph) + "px");
    const tr = $("#vtrack"), wv = $("#wave"), hd = $("#vhead").style, foot = wv.hidden ? tr : wv;
    hd.top = tr.offsetTop - 3 + "px"; hd.height = foot.offsetTop + foot.offsetHeight - tr.offsetTop + 6 + "px";
  }
  new ResizeObserver(layoutWindow).observe(work);
  NARROW.addEventListener("change", layoutWindow);

