/* PART cards.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The list of note cards and its filters.
   Needs: core, keys, files, tabs, marks, notes, attachments, saving, input, send, video, wave, frame
   Gives: cardEls, names, paintReplies, renderCards, renderAll */
  // ---------- note cards ----------
  const cardEls = new Map();
  const names = {};                            // user id -> profile, for the names on the cards and in All files
  const askedNames = new Set();                // user ids whose profile has been asked for
  function makeCard(m) {
    const li = document.createElement("li");
    li.className = "card"; li.dataset.id = m.id;
    li.innerHTML = `<div class="card-head"><button class="num" title="Show on the image"></button><span class="kind"></span><span class="who"></span><span class="state"></span><span class="where"></span></div>
      <div class="ontext" hidden></div>
      <textarea rows="1" id="note-${esc(m.id)}" aria-label="Note" placeholder="What should change here?"></textarea>
      <div class="pics" hidden></div>
      <div class="replies" hidden></div>
      <div class="card-foot"><button class="link show">Show</button><span class="r"><button class="link toggle"></button><button class="link danger del">Delete</button></span></div>`;
    const id = m.id, ta = li.querySelector("textarea");
    ta.readOnly = RO;
    picDrop(ta, () => marks.get(id));
    const show = () => {
      const mk = marks.get(id); if (!mk) return;
      if (mk.img !== cur.id) showImage(imgById(mk.img));
      if (mk.t != null && VID()) seekTo(mk.t);
      if (view.z < fitZ()) view.z = fitZ();
      const [x, y] = anchorI(mk); if (mk.items.length) centerOn(x, y);
      openComment(id, false);
      pulseId = id; renderAll();
      setTimeout(() => { if (pulseId === id) { pulseId = null; schedule(); } }, PULSE_MS);
      viewer.scrollIntoView({ block: "nearest", behavior: scrollMotion() });
    };
    li.querySelector(".num").addEventListener("click", show);
    li.querySelector(".show").addEventListener("click", show);
    li.querySelector(".del").addEventListener("click", () => removeNote(id));
    li.querySelector(".toggle").addEventListener("click", () => {
      const mk = marks.get(id); if (!mk) return;
      mk.status = mk.status === "done" ? "open" : "done"; if (mk.status === "open") askedAgain(mk); saveNow(id, "status"); renderAll();
    });
    ta.addEventListener("input", () => {
      const mk = marks.get(id); if (!mk) return;
      setText(mk, ta.value);
      if (activeId === id && document.activeElement !== popText) popText.value = ta.value;
      renderCards();
    });
    ta.addEventListener("keydown", (e) => { if (!e.isComposing && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
    ta.addEventListener("focus", () => { if (activeId && activeId !== id) finish(); focusId = id; renderAll(); });
    ta.addEventListener("blur", () => { if (focusId === id) { focusId = null; renderAll(); } const mk = marks.get(id); if (mk && mk.t == null && isEmpty(mk)) deleteNote(id, false); });
    li.addEventListener("mouseenter", () => { hoverId = id; schedule(); });
    li.addEventListener("mouseleave", () => { if (hoverId === id) { hoverId = null; schedule(); } });
    return li;
  }
  // Claude's answers under a note, each a message of its own, the oldest first: those from before the note was opened again (past), then the
  // last. The round an answer starts with ("r12: …") goes beside the name.
  function paintReplies(el, m) {
    const l = (m.past || []).filter((t, i, a) => t && !(i === a.length - 1 && t === m.reply)).concat(m.reply || []), sig = JSON.stringify(l);
    el.hidden = !l.length; if (el._sig === sig) return; el._sig = sig;
    el.innerHTML = l.map((t) => { const p = /^((?:v\d+\s*·\s*)?r\d+[a-z]?)\s*[:,–-]\s+(\S[\s\S]*)$/i.exec(t); return `<div class="reply"><b>Claude</b><i>${esc(p ? p[1] : "")}</i><span>${esc(p ? p[2][0].toUpperCase() + p[2].slice(1) : t)}</span></div>`; }).join("");
  }
  function showCard(el) {
    const list = $("#notesList");
    const box = el && !el.hidden && [list, $("#side")].find((b) => b.scrollHeight > b.clientHeight && getComputedStyle(b).overflowY !== "visible");
    if (box) {
      const lb = box.getBoundingClientRect(), cb = el.getBoundingClientRect(), panel = box !== list;
      const top = panel && VID() ? $("#compose").getBoundingClientRect().bottom : lb.top, bottom = panel ? $(".notes-foot").getBoundingClientRect().top : lb.bottom;
      if (cb.top < top || cb.bottom > bottom) box.scrollBy({ top: cb.top - top - Math.max(0, bottom - top - cb.height) / 2, behavior: scrollMotion() });
    }
  }
  let lastSelId = null;
  function renderCards() {
    for (const [id, el] of cardEls) if (!marks.has(id)) { el.remove(); cardEls.delete(id); }
    const all = sorted().filter((m) => m.id !== draftId), inScope = all.filter((m) => scope === "all" ? tabShown(m.img) : IMAGES.length < 2 || (cur && m.img === cur.id));
    const authors = new Set(all.map((m) => m.by).filter(Boolean));
    let prev = null, shown = 0;
    for (const m of all) {
      let el = cardEls.get(m.id);
      if (!el) { el = makeCard(m); cardEls.set(m.id, el); }
      const want = prev ? prev.nextSibling : cardsEl.firstChild;
      if (want !== el) cardsEl.insertBefore(el, want);
      prev = el;
      const num = el.querySelector(".num"), done = m.status === "done";
      num.textContent = m.n; num.style.setProperty("--c", noteColor(m));
      el.querySelector(".kind").textContent = summary(m);
      el.querySelector(".who").textContent = authors.size > 1 && m.by ? "· " + ((names[m.by] && names[m.by].name) || "Someone") : "";
      const st = el.querySelector(".state"); st.textContent = done ? "Done" : "Open"; st.classList.toggle("done", done);
      el.querySelector(".where").textContent = m.t != null ? whereText(m, scope === "all") : scope === "all" && IMAGES.length > 1 ? fullName(imgById(m.img)) : "";
      const words = textsOf(m), ot = el.querySelector(".ontext");
      ot.hidden = !words.length; ot.textContent = words.length ? "On the image: " + words.map((w) => "“" + w + "”").join(", ") : "";
      const ta = el.querySelector("textarea");
      if (document.activeElement !== ta && ta.value !== m.text) ta.value = m.text;
      paintReplies(el.querySelector(".replies"), m);
      el.querySelector(".toggle").textContent = done ? "Reopen" : "Mark done";
      el.classList.toggle("sel", m.id === activeId || m.id === focusId);
      el.classList.toggle("is-done", done);
      paintPics(el.querySelector(".pics"), m, { note: m.id });
      const visible = inScope.includes(m) && (filter === "all" || (filter === "done") === done);
      el.hidden = !visible; if (visible) shown++;
    }
    // a note picked on the frame scrolls its card into view in the panel: its list, or in a short window the whole panel,
    // between the pinned note box and the foot; never the page
    const selId = activeId || focusId || null;
    if (selId !== lastSelId) {
      lastSelId = selId;
      // after the next frame: picking a note also changes the box above the list, and with it the list's height
      if (selId) requestAnimationFrame(() => { if (selId === lastSelId) showCard(cardEls.get(selId)); });
    }
    const open = inScope.filter((m) => m.status !== "done").length;
    $("#nAll").textContent = inScope.length; $("#nOpen").textContent = open; $("#nDone").textContent = inScope.length - open;
    renderSendBtn();
    const empty = $("#empty");
    empty.hidden = shown > 0;
    if (!shown) empty.innerHTML = inScope.length
      ? "Nothing here with this filter. Switch to <b>All</b> to see every note."
      : RO ? "<b>No notes on this image.</b>"
      : VID() ? "<b>No notes on this video yet.</b> Pause on a frame and write a note on the right" + esc(keyHint("writeNote")) + ", then press Enter. To point at something, mark the frame with <b>Marker</b>, <b>Arrow</b>, <b>Box</b>, <b>Draw</b> or <b>Text</b>: the marks join the note. <b>Set in</b>" + esc(keyHint("range")) + " makes a note that covers a range."
      : "<b>No notes" + (IMAGES.length > 1 && all.length ? " on this image" : "") + " yet.</b> Pick <b>Marker</b>" + esc(keyHint("marker")) + ", <b>Arrow</b>" + esc(keyHint("arrow")) + ", <b>Box</b>" + esc(keyHint("box")) + ", <b>Draw</b>" + esc(keyHint("draw")) + " or <b>Text</b>" + esc(keyHint("text")) + " and mark the image."
        + " Add as many marks as the note needs: they stay together until you click <b>Done</b> beside them, then write what should change and press Enter."
        + " Click any mark later to reopen its note, and anything you draw then joins it.";
    // each author's name is asked for once (not on every render: a keystroke renders); a failed answer is asked again later
    const unnamed = users && authors.size > 1 ? [...authors].filter((id) => !names[id] && !askedNames.has(id)) : [];
    if (unnamed.length) {
      for (const id of unnamed) askedNames.add(id);
      users.profiles(unnamed).then((ps) => {
        let changed = false;
        for (const id of unnamed) if (ps && ps[id]) { names[id] = ps[id]; changed = true; }
        if (changed) renderCards();
      }, () => { for (const id of unnamed) askedNames.delete(id); });
    }
  }
  function renderAll() { schedule(); renderCards(); renderMiniDots(); renderTabs(); if (VID()) { renderPins(); if (waveOn()) drawWave(); } }
  document.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.filter; document.querySelectorAll("[data-filter]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderCards();
  }));
  document.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", () => {
    scope = b.dataset.scope; document.querySelectorAll("[data-scope]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderCards();
  }));

