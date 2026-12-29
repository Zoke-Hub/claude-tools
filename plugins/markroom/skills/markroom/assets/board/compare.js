/* PART compare.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Two rounds of one file at once: over each other with a slider, or side by side.
   Needs: core, tabs, input, send, video, layout, start
   Gives: cmp, cmpHow, cmpBar, cmpDefault, startCompare, stopCompare, toggleCompare, followCompare, placeCompare, syncCompare, slide */
  // ---------- comparing two rounds ----------
  // The newer of the two is always on the left. cmp.im is the other round, drawn at the size and place of the one on screen; a video's other round follows the playhead without its sound. Notes and marks stay those of the round on screen.
  let cmp = null, cmpX = .5;                                   // { im, how: "slider" | "sides" }
  const isCurNewer = () => { const all = versionsOf(groupOf(cur)); return !!cmp && all.indexOf(cur) > all.indexOf(cmp.im); };
  const cmpHow = () => (cmp ? cmp.how : ""), pane = $("#cmpPane"), img2 = $("#img2"), vid2 = $("#vid2"), cmpBar = $("#cmpBar");
  const cmpOthers = () => versionsOf(groupOf(cur)).filter((im) => im !== cur && isVid(im) === VID());
  function cmpDefault() { const all = versionsOf(groupOf(cur)), o = cmpOthers(); return o.filter((im) => all.indexOf(im) < all.indexOf(cur)).pop() || o[0] || null; }
  function startCompare(im = cmpDefault(), how = cmp ? cmp.how : "slider") {
    if (!cur) return;
    if (!im) { toast("This file has one round, so there is nothing to compare it with."); return; }
    const fresh = !cmp || cmp.how !== how;                     // another round in the same layout keeps the zoom
    cmp = { im, how };
    const v = isVid(im), sides = how === "sides";
    (sides ? viewer.parentNode : viewer).insertBefore(pane, sides ? viewer : $("#gd"));
    pane.hidden = false; img2.hidden = v; vid2.hidden = !v; cmpBar.hidden = sides; $("#cmpLabB").hidden = false;
    const el = v ? vid2 : img2; el.style.width = W + "px"; el.style.height = H + "px";
    if (el.getAttribute("src") !== im.src) el.src = im.src;
    paintCompare(); layoutWindow(); if (fresh) refit(); else schedule(); syncCompare();
  }
  function stopCompare() { if (!cmp) return; cmp = null; pane.hidden = cmpBar.hidden = $("#cmpLabB").hidden = true; vid2.pause(); paintCompare(); layoutWindow(); refit(); }
  const toggleCompare = () => (cmp ? stopCompare() : startCompare());
  function paintCompare() {
    const on = !!cmp, all = cur ? versionsOf(groupOf(cur)) : [], short = (im) => roundShort(im, all.indexOf(im) + 1);
    for (const s of ["#cmpPick", "#cmpWith", "#cmpHow"]) $(s).hidden = !on;
    app.classList.toggle("cur-left", isCurNewer());
    if (!on) return;
    const said = (im) => short(im) + (im === all[all.length - 1] ? " · latest" : "");
    $("#cmpShort").textContent = $("#cmpLabA").textContent = said(cmp.im); $("#cmpLabB").textContent = said(cur);
    $("#cmpSel").innerHTML = cmpOthers().reverse().map((im) => `<option value="${esc(im.id)}">${esc(im.label)}</option>`).join(""); $("#cmpSel").value = cmp.im.id;
    for (const [s, h] of [["#cmpSlider", "slider"], ["#cmpSides", "sides"]]) $(s).setAttribute("aria-pressed", String(cmp.how === h));
  }
  // another file or round came on screen: the comparison goes on with it while there is another round of the same file
  function followCompare() { if (!cmp) return; const o = cmpOthers(); if (o.length) startCompare(o.includes(cmp.im) ? cmp.im : cmpDefault()); else stopCompare(); }
  function placeCompare() {
    if (!cmp) return;
    $("#cmpStage").style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.z})`;
    pane.style.clipPath = cmp.how !== "slider" ? "" : isCurNewer() ? `inset(0 0 0 ${cmpX * 100}%)` : `inset(0 ${(1 - cmpX) * 100}% 0 0)`;
    cmpBar.style.left = cmpX * 100 + "%"; cmpBar.setAttribute("aria-valuenow", Math.round(cmpX * 100));
  }
  function syncCompare() {
    if (!cmp || !VID() || vid2.readyState < 1) return;
    // a shorter round waits on its last frame
    const end = Math.max(0, (vid2.duration || 0) - .02), now = vid.currentTime || 0, t = Math.min(now, end), on = !vid.paused && !vid.ended && now < end;
    if (on) { vid2.playbackRate = vid.playbackRate; if (vid2.paused) { vid2.currentTime = t; vid2.play().catch(() => {}); } else if (Math.abs(vid2.currentTime - t) > .12 && !vid2.seeking) vid2.currentTime = t; }
    else { if (!vid2.paused) vid2.pause(); if (!vid2.seeking && Math.abs(vid2.currentTime - t) > .4 / fps()) vid2.currentTime = t; }
  }
  for (const ev of ["loadedmetadata", "seeked"]) vid2.addEventListener(ev, syncCompare);
  let cmpDrag = false;
  const slide = (x) => { cmpX = clamp(x, 0, 1); schedule(); };
  cmpBar.addEventListener("pointerdown", (e) => { e.stopPropagation(); cmpDrag = true; dragLock(true); try { cmpBar.setPointerCapture(e.pointerId); } catch (_) {} });
  addEventListener("pointermove", (e) => { if (cmpDrag) { const r = viewer.getBoundingClientRect(); slide((e.clientX - r.left) / r.width); } });
  for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, () => { if (cmpDrag) { cmpDrag = false; dragLock(false); } });
  cmpBar.addEventListener("keydown", (e) => { const d = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); slide(cmpX + d); } });
  pane.addEventListener("wheel", (e) => { e.preventDefault(); const a = pane.getBoundingClientRect(), b = viewer.getBoundingClientRect();
    viewer.dispatchEvent(new WheelEvent("wheel", { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, clientX: e.clientX - a.left + b.left, clientY: e.clientY, cancelable: true })); }, { passive: false });
  $("#cmpSel").addEventListener("change", (e) => { e.target.blur(); startCompare(imgById(e.target.value)); });
  $("#cmpSlider").addEventListener("click", () => startCompare(cmp.im, "slider")); $("#cmpSides").addEventListener("click", () => startCompare(cmp.im, "sides"));
  $("#cmpDone").addEventListener("click", stopCompare);

