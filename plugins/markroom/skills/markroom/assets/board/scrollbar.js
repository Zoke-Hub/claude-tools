/* PART scrollbar.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The thin scroll bars, of the tab row and of the notes: how one grows, is held and is dragged.
   Needs: core, files, layout, start
   Gives: thinBar */
  // ---------- the thin scroll bars ----------
  // A bar is thick while the pointer moves over it or holds it, thin again a moment after. Never by :hover alone, nor only on "leave": a
  // pointer that slips out of the page's frame, or lets go out there, tells the page nothing, and the bar would stay thick.
  // at(e) the pointer's place along the bar, start() what is scrolled now, drag(was, by) scrolls on from there, page(e) a press beside the thumb
  function thinBar(bar, thumb, { at, start, drag, page }) {
    let grab = null, rest = 0;
    const thin = () => { clearTimeout(rest); if (!grab) bar.classList.remove("near"); };
    const near = () => { bar.classList.add("near"); clearTimeout(rest); rest = setTimeout(thin, 1200); };
    const drop = () => { if (grab) { grab = null; bar.classList.remove("drag"); near(); } };
    bar.addEventListener("pointerleave", thin);
    bar.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      e.preventDefault();                                        // a note being typed keeps its focus
      if (e.target !== thumb) { page(e); return; }
      grab = { id: e.pointerId, at: at(e), was: start() };
      bar.classList.add("drag");
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
    });
    bar.addEventListener("pointermove", (e) => {
      if (grab && !e.buttons) drop();                            // let go where the page couldn't see it
      near();
      if (grab && e.pointerId === grab.id) drag(grab.was, at(e) - grab.at);
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) bar.addEventListener(ev, (e) => { if (grab && e.pointerId === grab.id) drop(); });
    addEventListener("blur", () => { drop(); thin(); });
  }
  // the bar of a list that scrolls up and down: it lies in the list's right margin, so it takes no width from it
  function listBar(box) {
    const bar = document.createElement("div"), thumb = document.createElement("i"); bar.className = "listbar"; bar.hidden = true; bar.setAttribute("aria-hidden", "true"); bar.append(thumb); work.append(bar);
    const geom = () => { const h = box.clientHeight, all = box.scrollHeight; return { h, max: all - h, t: Math.max(24, h * h / all) }; };
    let queued = false;
    const place = () => {
      queued = false; const { h, max, t } = geom(), on = h > 0 && max > 1 && getComputedStyle(box).overflowY === "auto"; if (bar.hidden === on) bar.hidden = !on; if (!on) return;
      const r = box.getBoundingClientRect(), w = work.getBoundingClientRect(), s = bar.style;
      s.left = r.right - w.left - parseFloat(getComputedStyle(box).paddingRight) + "px"; s.top = r.top - w.top + "px"; s.height = h + "px";
      thumb.style.height = t + "px"; thumb.style.transform = "translateY(" + box.scrollTop / max * (h - t) + "px)";
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
    thinBar(bar, thumb, { at: (e) => e.clientY, start: () => box.scrollTop, drag: (was, by) => { const { h, max, t } = geom(); box.scrollTop = was + by * max / Math.max(1, h - t); },
      page: (e) => box.scrollBy({ top: (e.clientY < thumb.getBoundingClientRect().top ? -1 : 1) * Math.max(80, box.clientHeight - 60), behavior: scrollMotion() }) });
    bar.addEventListener("wheel", (e) => { box.scrollTop += e.deltaY; }, { passive: true });
    box.addEventListener("scroll", queue, { passive: true });
    const seen = new ResizeObserver(queue); seen.observe(box); seen.observe(work); for (const c of box.children) seen.observe(c);
    new MutationObserver(queue).observe(box, { childList: true, subtree: true });
  }
  for (const id of ["#side", "#notesList"]) listBar($(id));

