/* PART input.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Mouse, touch and wheel on the viewer, hover hints, the tool bar and the keys.
   Needs: core, keys, files, tabs, marks, notes, cards, saving, send, video, layout, wave, menus, compare, guides, frame, solo
   Gives: act, mid, tipFor, showTip, hideTip, paintSwatches, pickColor, toggleHide, carryHeld, pressed */
  // ---------- pointer input on the viewer ----------
  const ptrs = new Map();
  let act = null;
  const loc = (e) => { const r = viewer.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  viewer.addEventListener("pointerdown", (e) => {
    if (!cur || e.target.closest("#pop, #doneBtn, #tedit, #cmpBar") || e.button === 2) return;
    const p = loc(e);
    ptrs.set(e.pointerId, p);
    try { viewer.setPointerCapture(e.pointerId); } catch (_) {}
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; act = { type: "pinch", d: dist(a, b), m: mid(a, b) }; draft = null; schedule(); return; }
    if (ptrs.size > 2) return;
    act = null;
    if (e.button === 1 || spaceDown) { e.preventDefault(); act = { type: "pan", last: p }; viewer.classList.add("panning"); return; }
    const typing = document.activeElement === popText;
    if (VID() && tool !== "move") vid.pause();                   // marking happens on a still frame
    if (tdraft) commitTextEdit();                                 // typed text is kept, and this click still counts
    const hitEl = e.target.closest("[data-id]"), hitId = hitEl && hitEl.dataset.id, m = hitId && marks.get(hitId);
    const onLabel = hitEl && labelsEl.contains(hitEl);
    if (m && (tool === "move" || onLabel || RO)) {
      const i = +hitEl.dataset.i || 0, now = performance.now();
      const again = lastDown && now - lastDown.t < 450 && dist(p, lastDown.p) < 6 && lastDown.id === hitId && lastDown.i === i;
      lastDown = { t: now, p, id: hitId, i };
      if (again && !RO && m.items[i] && m.items[i].kind === "text") { act = { type: "retext", id: hitId, i }; return; }   // double-click: edit the words
      // a first click picks the note (a drag moves all its marks); a second click on one of its marks picks that mark
      // alone (a drag then moves just it, and Delete removes just it). Alt / Option-drag always moves one mark.
      const was = hitId === activeId;
      if (!was) openComment(hitId, false);
      act = { type: "drag", id: hitId, i, one: e.altKey || selIndex(m) === i, start: p, last: p, before: cloneItems(m), moved: false, was };
      return;
    }
    if (activeId && typing && !VID()) { finish(); return; }       // a click outside the comment box only closes it (on video the box is docked)
    if (tool === "move" || RO) { if (activeId) finish(); act = { type: "pan", last: p }; viewer.classList.add("panning"); return; }
    const [ix, iy] = toI(p.x, p.y);
    if (isHidden()) setHide(isHeld() ? "peek" : "shown");         // a new mark brings every mark back
    if (tool === "pin" || tool === "text") { act = { type: "place", kind: tool, start: p }; return; }
    if (tool === "arrow" || tool === "box") { draft = { kind: tool, color, x: ix, y: iy, x2: ix, y2: iy }; act = { type: "draw", last: p }; schedule(); return; }
    if (tool === "pen") { draft = { kind: "pen", color, p: [ix, iy] }; act = { type: "draw", last: p }; schedule(); }
  });

  viewer.addEventListener("pointermove", (e) => {
    const p = loc(e);
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, p);
    if (!act) return;
    if (act.type === "pinch") {
      if (ptrs.size < 2) return;
      const [a, b] = [...ptrs.values()], d = dist(a, b), m = mid(a, b);
      view.tx += m.x - act.m.x; view.ty += m.y - act.m.y;
      zoomAt(m.x, m.y, d / act.d); act.d = d; act.m = m; return;
    }
    if (act.type === "pan") { autoFit = false; view.tx += p.x - act.last.x; view.ty += p.y - act.last.y; act.last = p; clampView(); schedule(); return; }
    if (act.type === "drag") {
      const m = marks.get(act.id); if (!m || RO) return;
      if (!act.moved && dist(p, act.start) < 4) return;
      if (!act.moved) { act.moved = true; addPending(act.id, "items"); }   // keeps an incoming copy from snapping it back mid-drag
      const dx = (p.x - act.last.x) / view.z, dy = (p.y - act.last.y) / view.z;
      if (act.one && m.items[act.i]) translateItem(m.items[act.i], dx, dy);  // Alt/Option-drag moves one mark; a plain drag moves the whole note
      else for (const it of m.items) translateItem(it, dx, dy);
      act.last = p; schedule(); return;
    }
    if (act.type === "draw" && draft) {
      const [ix, iy] = toI(p.x, p.y);
      if (draft.kind === "pen") { if (dist(p, act.last) >= 2.5) { draft.p.push(ix, iy); act.last = p; } }
      else { draft.x2 = ix; draft.y2 = iy; }
      schedule();
    }
  });

  function pointerEnd(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (act && act.type === "pinch") { act = ptrs.size ? { type: "pan", last: [...ptrs.values()][0] } : null; return; }
    if (ptrs.size) return;
    viewer.classList.remove("panning");
    const a = act; act = null;
    if (!a) return;
    if (e.type === "pointercancel") { draft = null; schedule(); return; }
    const p = loc(e);
    if (a.type === "drag") {
      const m = marks.get(a.id); if (!m) return;
      if (a.moved) { m.items.forEach(roundItem); undo.push({ t: "items", id: a.id, before: a.before }); touched(m); saveNow(a.id, "items"); renderAll(); }
      else if (a.was && !RO && m.items[a.i]) { selMark = { id: a.id, i: a.i }; setHint(); renderAll(); }   // a second click: that mark alone
      return;
    }
    if (a.type === "retext") {
      const m = marks.get(a.id), it = m && m.items[a.i];
      if (it && it.kind === "text") { if (activeId !== m.id) openComment(m.id, false); openTextEdit({ id: m.id, i: a.i, x: it.x, y: it.y, color: it.color, label: it.label }); }
      return;
    }
    if (a.type === "place") {
      if (dist(p, a.start) > 6) return;
      const [ix, iy] = toI(a.start.x, a.start.y);
      if (a.kind === "text") openTextEdit({ id: null, i: -1, x: ix, y: iy, color });
      else addItem({ kind: "pin", color, x: ix, y: iy });
      return;
    }
    if (a.type === "draw" && draft) {
      const d = draft; draft = null;
      if (d.kind === "pen") { if (d.p.length >= 4) addItem(d); else schedule(); return; }
      if (Math.hypot((d.x2 - d.x) * view.z, (d.y2 - d.y) * view.z) < 10) { schedule(); return; }
      if (d.kind === "box") { const x0 = Math.min(d.x, d.x2), x1 = Math.max(d.x, d.x2), y0 = Math.min(d.y, d.y2), y1 = Math.max(d.y, d.y2); Object.assign(d, { x: x0, y: y0, x2: x1, y2: y1 }); }
      addItem(d);
    }
  }
  viewer.addEventListener("pointerup", pointerEnd);
  viewer.addEventListener("pointercancel", pointerEnd);
  // clicking anywhere else on the page finishes the note in hand
  document.addEventListener("pointerdown", (e) => {
    if ((activeId || tdraft) && !e.target.closest(".viewer, .tools, .end, .cards, .row2, .tabpop, .menu, .mini, .copybox, #compose, .transport, .picview, .toasts, .cmppane")) finish();
  });

  viewer.addEventListener("wheel", (e) => {
    if (e.target.closest("#pop")) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1;
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) { const p = loc(e); zoomAt(p.x, p.y, Math.exp(-dy * 0.0022)); return; }
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    if (H * view.z <= vh + 1 && W * view.z > vw && Math.abs(dy) > Math.abs(dx)) { dx = dy; dy = 0; }   // nothing to scroll vertically: move sideways
    autoFit = false; view.tx -= dx; view.ty -= dy; clampView(); schedule();
  }, { passive: false });

  // ---------- instant hover hints, everywhere on the board ----------
  // A title moves to data-tip the moment the pointer (or keyboard focus) reaches it, so the browser's slow tooltip never
  // shows; ours appears at once under the element (above it near the bottom of the screen) and goes as soon as it's left.
  // A title the page sets again later (the Send button's, say) is picked up fresh on the next hover. Nothing shows while a
  // button is held, so scrubbing the timeline or dragging a tab doesn't flash hints.
  const tipEl = $("#tip"), TIP_SEL = "[title], [data-tip]";
  let tipFor = null;
  function showTip(el) {
    if (el.hasAttribute("title")) { el.dataset.tip = el.getAttribute("title"); el.removeAttribute("title"); }
    const text = el.dataset.tip; if (!text) return;
    const was = el.dataset.was && marks.get(el.dataset.was);      // a note of the last round: a card, not a line of text
    tipFor = el; tipEl.classList.toggle("card2", !!was); if (was) tipEl.replaceChildren(noteCard(was)); else tipEl.textContent = text; tipEl.hidden = false;
    const r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, cw = document.documentElement.clientWidth;
    tipEl.style.left = clamp(r.left + r.width / 2 - w / 2, 8, cw - w - 8) + "px";
    tipEl.style.top = (r.bottom + 8 + h > window.innerHeight - 8 ? Math.max(8, r.top - 8 - h) : r.bottom + 8) + "px";
  }
  function hideTip() { tipFor = null; tipEl.hidden = true; }
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest && e.target.closest(TIP_SEL);
    if (el && !e.buttons && !tabDrag.on) { if (el !== tipFor) showTip(el); } else if (tipFor) hideTip();
  });
  document.addEventListener("pointerout", (e) => { if (tipFor && !(e.relatedTarget && tipFor.contains(e.relatedTarget))) hideTip(); });
  document.addEventListener("focusin", (e) => { const el = e.target.closest && e.target.closest(TIP_SEL); if (el && el.matches(":focus-visible")) showTip(el); });
  document.addEventListener("focusout", () => { if (tipFor) hideTip(); });
  for (const ev of ["pointerdown", "wheel", "keydown"]) window.addEventListener(ev, () => { if (tipFor) hideTip(); }, true);
  window.addEventListener("scroll", () => { if (tipFor) hideTip(); }, true);

  // ---------- toolbar ----------
  function setTool(t) {
    tool = t;
    for (const b of document.querySelectorAll("[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === t));
    viewer.className = viewer.className.replace(/\bt-\w+/g, "").trim() + " t-" + t;
    toolCursor();
  }
  // each drawing tool has its own pointer: a crosshair (the exact point is its centre) with the tool's sign beside it, drawn
  // in the colour that's picked, all with a white edge so it reads on any image. Move keeps the hand, Text the text bar.
  const CURSOR_SIGN = {
    pin: '<circle cx="18.5" cy="16.5" r="2.6"/><path d="M18.5 19v3.5"/>',
    arrow: '<path d="M15 22.5l7-7M17.5 15.5h4.5v4.5"/>',
    box: '<rect x="15" y="15.5" width="7.5" height="6" rx=".8"/>',
    pen: '<path d="M14.5 21.5c1.6-.8 2-3.6 3.6-3.6s1.3 2.6 2.9 2.1 1.3-3 1.8-3.5"/>',
  };
  function toolCursor() {
    const sign = CURSOR_SIGN[tool];
    if (!sign) { viewer.style.removeProperty("--tool-cursor"); return; }
    const cross = '<path d="M12 2.5v6.5M12 15v6.5M2.5 12H9M15 12h6.5"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">`
      + `<g stroke="#fff" stroke-width="3.6">${cross}${sign}</g><g stroke="#1F1C1A" stroke-width="1.5">${cross}</g>`
      + `<g stroke="${COLORS[color] || "#1F1C1A"}" stroke-width="1.7">${sign}</g></svg>`;
    viewer.style.setProperty("--tool-cursor", `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, crosshair`);
  }
  document.querySelectorAll("[data-tool]").forEach((b) => b.addEventListener("click", () => setTool(b.dataset.tool)));
  function paintSwatches(el, current, onPick) {
    el.innerHTML = Object.keys(COLORS).map((k) => `<button class="sw" data-c="${k}" style="--c:${COLORS[k]}" aria-pressed="${k === current}" aria-label="${COLOR_NAMES[k]}" title="${COLOR_NAMES[k]}${esc(keyHint(COLOR_NAMES[k].toLowerCase()))}"></button>`).join("");
    el.querySelectorAll(".sw").forEach((b) => b.addEventListener("click", () => onPick(b.dataset.c)));
  }
  const pickColor = (k) => { color = k; paintSwatches($("#swatches"), color, pickColor); toolCursor(); };
  pickColor("red");
  $("#undo").addEventListener("click", doUndo);
  function setHide(next) {
    if (next === hide) return;
    if (!isHeld() && (next === "peek" || next === "peek-hidden")) holdNo++;   // a new hold: no earlier mark counts as drawn in it
    hide = next;
    viewer.classList.toggle("hide-marks", isHidden());
    $("#hide").setAttribute("aria-pressed", String(hide !== "shown")); if (menuEl) paintView();
    schedule();
  }
  // the button: hidden on or off, the hold (if any) going on
  const toggleHide = () => setHide({ shown: "hidden", hidden: "shown", peek: "peek-hidden", "peek-hidden": "peek" }[hide]);
  // the key coming up: a tap switched them, a hold only lasted as long as it did
  const TAP_MS = 250, endHold = (isTap) => { if (isHeld()) setHide((hide === "peek") === !!isTap ? "hidden" : "shown"); };
  // a store copy that replaces a note's marks during a hold: the marks drawn in it stay marked (matched by what they are)
  function carryHeld(from, to) {
    if (!isHeld() || !from || !to || from === to) return;
    const sigs = from.filter((it) => it.heldIn === holdNo).map((it) => JSON.stringify(itemDoc(it)));
    for (const it of to) { const k = sigs.indexOf(JSON.stringify(itemDoc(it))); if (k >= 0) { it.heldIn = holdNo; sigs.splice(k, 1); } }
  }
  $("#hide").addEventListener("click", toggleHide);
  $("#zin").addEventListener("click", () => zoomAt(vw / 2, vh / 2, view.z >= 1 ? 1.2 : 1.3));
  $("#zout").addEventListener("click", () => zoomAt(vw / 2, vh / 2, 1 / (view.z > 1.01 ? 1.2 : 1.3)));
  $("#fit").addEventListener("click", () => { view.z = fitZ(); autoFit = true; clampView(); schedule(); });
  $("#fill").addEventListener("click", () => setZoomKeepCenter(fillZ()));
  $("#actual").addEventListener("click", () => setZoomKeepCenter(1));

  // ---------- what each shortcut does (which key asks for it: keys.js) ----------
  // the key now hiding the marks, by its place too: Option held turns a letter into an accent
  let holdKey = null;
  const isHoldKey = (e) => !!holdKey && ((!!e.code && e.code === holdKey.code) || e.key.toLowerCase() === holdKey.key);
  // the picked mark, else the whole note
  function deletePicked() {
    const m = marks.get(activeId), i = selIndex(m);
    if (i >= 0) removeMark(m, i);
    else if (selMark) { selMark = null; setHint(); renderAll(); toast("That mark was removed elsewhere, so nothing was deleted. The whole note is picked."); }
    else removeNote(activeId);
  }
  const pressed = (sel) => () => $(sel).click(), byTime = (d) => () => scrubTo(shownT() + d());
  const DO = {
    move: () => setTool("move"), marker: () => setTool("pin"), arrow: () => setTool("arrow"), box: () => setTool("box"), draw: () => setTool("pen"), text: () => setTool("text"),
    red: () => pickColor("red"), blue: () => pickColor("blue"), green: () => pickColor("green"), black: () => pickColor("ink"),
    undo: () => doUndo(), delete: deletePicked,
    hide: (e) => { if (e.repeat) return; holdKey = { code: e.code, key: e.key.toLowerCase(), at: performance.now() }; if (!isHeld()) setHide(hide === "hidden" ? "peek-hidden" : "peek"); },
    zoomIn: pressed("#zin"), zoomOut: pressed("#zout"), fit: pressed("#fit"), fill: pressed("#fill"), actualSize: pressed("#actual"),
    fullScreen: () => setFull(!app.classList.contains("full")),
    // the tab beside this one, this tab along the row, and up or down the Version list (the newest is at its top)
    tabLeft: () => cur && stepTab(-1), tabRight: () => cur && stepTab(1),
    tabMoveLeft: () => cur && moveTab(groupOf(cur), -1), tabMoveRight: () => cur && moveTab(groupOf(cur), 1),
    versionNewer: () => cur && stepVersion(1), versionOlder: () => cur && stepVersion(-1),
    play: () => togglePlay(), frameBack: byTime(() => -1 / fps()), frameForward: byTime(() => 1 / fps()), secondBack: byTime(() => -1), secondForward: byTime(() => 1),
    range: () => toggleRange(), writeNote: () => { if (!RO) popText.focus(); }, doubleSpeed: () => doubleSpeed(),
    cutPrev: () => stepCut(-1), cutNext: () => stepCut(1), timelineIn: () => zoomAtHead(1), timelineOut: () => zoomAtHead(-1), timelineWhole: () => toggleSpan(), waveToggle: () => toggleWave(), mute: () => toggleMute(),
    compare: () => toggleCompare(), guides: () => toggleGuides(), lastMarks: () => toggleLast(), copyFrame: (e) => { if (!e.repeat) copyFrame(); }, saveFrame: (e) => { if (!e.repeat) saveFrame(); }, previewFull: (e) => { if (!e.repeat) setSolo(!isSolo()); },
  };
  // what a saved copy leaves out: everything that marks, picks a tool or moves a tab
  const EDIT_KEYS = new Set(["move", "marker", "arrow", "box", "draw", "text", "red", "blue", "green", "black", "undo", "delete", "tabMoveLeft", "tabMoveRight"]);

  window.addEventListener("keydown", (e) => {
    const typing = e.target.closest && e.target.closest("textarea, input");
    if (isHeld() && e.repeat && isHoldKey(e)) { e.preventDefault(); return; }   // a held key typing on into a box just opened
    if (typing) { if (e.key === "Escape" && e.target !== popText && e.target !== tedit) { e.preventDefault(); e.target.blur(); } return; }   // those two handle their own keys
    // Escape closes one thing at a time. The page an artifact stands in closes its own full screen on an Escape nobody took
    // (preventDefault says it was), so it is let through only when nothing here was open.
    if (e.key === "Escape") {                                     // a picked mark goes back to its whole note, then the note closes
      if (selIndex(marks.get(activeId)) >= 0 || menuEl || isSolo() || activeId || cmp || app.classList.contains("full")) e.preventDefault();
      if (selIndex(marks.get(activeId)) >= 0) { selMark = null; setHint(); renderAll(); }
      else if (menuEl) closeMenu(true); else if (isSolo()) setSolo(false); else if (activeId) finish(); else if (cmp) stopCompare(); else if (app.classList.contains("full")) setFull(false);
      return;
    }
    if (VID() && e.key === "Enter" && !(e.target.closest && e.target.closest("button")) && !RO) { e.preventDefault(); popText.focus(); return; }   // video: Enter goes to the note box
    if (e.key === "Enter" && activeId && !(e.target.closest && e.target.closest("button"))) {                // Enter: Done, then Enter again finishes
      e.preventDefault();
      if (ui === "collect" && !RO) openComment(activeId, true); else finish();
      return;
    }
    const a = actionOf(e);
    if (isSolo() && !["play", "previewFull", "fullScreen", "copyFrame", "saveFrame", "doubleSpeed", "cutPrev", "cutNext"].includes(a) && !/^(frame|second)/.test(a)) return;
    if (RO && EDIT_KEYS.has(a)) return;
    if (a === "delete" && !activeId) return;
    if (a === "copyFrame" && String(getSelection() || "")) return;      // words are selected: the browser copies those
    if (a) { e.preventDefault(); DO[a](e); return; }
    if (e.key === " " && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (!spaceDown) { spaceDown = true; viewer.classList.add("grab"); } }   // held: drag to pan
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === " ") { spaceDown = false; viewer.classList.remove("grab"); }
    if (isHoldKey(e)) { const isTap = performance.now() - holdKey.at < TAP_MS; holdKey = null; endHold(isTap); }
  });
  window.addEventListener("blur", () => { spaceDown = false; viewer.classList.remove("grab"); endHold(); });

