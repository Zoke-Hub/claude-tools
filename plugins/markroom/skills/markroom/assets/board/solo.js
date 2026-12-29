/* PART solo.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The preview alone, full screen, with its seek bar.
   Needs: core, notes, video, layout, wave, menus, compare
   Gives: dock, dline, setSolo, tickSolo */
  // ---------- the preview alone ----------
  // The picture fills the screen, without its marks; a video has one slim bar over it: play, the time, a line to seek along
  // with the notes' pins, and the way out. The bar goes while nothing moves. A click on the picture plays or pauses.
  const dock = $("#dock"), dline = $("#dline");
  let idleSolo = 0, soloDrag = false;
  function wakeDock() {
    document.body.classList.remove("idle"); clearTimeout(idleSolo);
    if (isSolo()) idleSolo = setTimeout(() => { if (!soloDrag && !dock.matches(":hover")) document.body.classList.add("idle"); }, 2200);
  }
  function setSolo(on) {
    if (on === isSolo() || !cur) return;
    finish(); if (on) { stopCompare(); closeMenu(); }
    app.classList.toggle("solo", on); dock.hidden = !on || !VID();
    screenFull(on || app.classList.contains("full"));
    if (on) { renderPins(); tickSolo(); } else layoutWindow();
    wakeDock(); refit();
  }
  function tickSolo() {
    if (!isSolo() || !VID()) return;
    const t = shownT(), d = tdur(), at = clamp(t / d, 0, 1) * 100 + "%", on = !vid.paused && !vid.ended;
    $("#dnow").textContent = tcOf(t); $("#dall").textContent = tcOf(d); $("#dpast").style.width = $("#dhead").style.left = at;
    const b = $("#dplay"); b.classList.toggle("on", on); b.setAttribute("aria-label", on ? "Pause" : "Play"); b.querySelector("path").setAttribute("d", on ? "M8 5v14M16 5v14" : "M8 5l11 7-11 7z");
  }
  const soloSeek = (e) => { const r = dline.getBoundingClientRect(); scrubTo(clamp((e.clientX - r.left) / r.width, 0, 1) * tdur()); };
  dline.addEventListener("pointerdown", (e) => {
    const pin = e.target.closest("[data-id]"), m = pin && marks.get(pin.dataset.id);
    if (m) { seekTo(pin.dataset.end === "t2" ? m.t2 : m.t); return; }
    soloDrag = true; dragLock(true); soloSeek(e);
  });
  addEventListener("pointermove", (e) => { if (isSolo()) { wakeDock(); if (soloDrag) soloSeek(e); } });
  for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, () => { if (soloDrag) { soloDrag = false; dragLock(false); } });
  viewer.addEventListener("pointerdown", (e) => { if (!isSolo()) return; e.stopImmediatePropagation(); if (!e.button) togglePlay(); }, true);
  $("#dplay").addEventListener("click", togglePlay);
  $("#dexit").addEventListener("click", () => setSolo(false));
  for (const s of ["#soloBtn", "#soloMenu"]) $(s).addEventListener("click", () => setSolo(true));

