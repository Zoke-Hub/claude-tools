/* PART notes.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Notes: adding marks, deleting, undo, text on the image, the Done button and the comment box.
   Needs: core, files, tabs, marks, attachments, cards, saving, input, send, video
   Gives: touched, withPast, askedAgain, addItem, newNote, startTimedNote, removeNote, PULSE_MS, removeMark, deleteNote, release, dropSteps, isEmpty, doUndo, setText, openTextEdit, commitTextEdit, setHint, openComment, finish, positionUI */
  // ---------- notes: add marks / delete / undo ----------
  const nextN = () => Math.max(0, ...[...marks.values()].map((m) => m.n || 0)) + 1;
  const newId = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // a change after Claude's round: the note opens again and is flagged as edited
  function touched(m) {
    if (m.status === "done") { m.status = "open"; addPending(m.id, "status"); toast("#" + m.n + " is open again because it changed."); }
    askedAgain(m);
  }
  // Claude has answered this note and now it is open again (changed, or by Reopen): it waits for another answer. The one it has goes in
  // `past`, so the next stands under it as a message of its own instead of in its place.
  const withPast = (m) => { const l = m.past || []; return m.reply && l[l.length - 1] !== m.reply ? l.concat(m.reply) : l; };
  function askedAgain(m) {
    if (!m.reply) return;
    m.past = withPast(m); m.edited = new Date().toISOString(); addPending(m.id, "text");
  }
  // every new mark joins the active note; with none active it starts a new one
  function addItem(it) {
    roundItem(it);
    if (isHeld()) it.heldIn = holdNo;                             // drawn while E is held: it stays in view
    let m = activeId && marks.get(activeId);
    if (m && m.img !== cur.id) m = null;
    if (m && VID() && m.t != null && !atNote(m)) { finish(); m = null; }   // the playhead moved: a mark here starts a new note
    if (!m) {
      m = newNote([it], "collect");
      if (VID()) { draftId = m.id; popText.value = m.text; paintPopSw(m); }
      if (!hinted) { hinted = true; toast(VID() ? "Everything you mark on this frame joins #" + m.n + ". Click Done beside it (or press Enter) and write the note on the right." : "Keep marking: everything joins #" + m.n + " until you click Done beside it."); }
    } else {
      m.items.push(it); undo.push({ t: "add", id: m.id, it, sig: JSON.stringify(itemDoc(it)) });
      touched(m); saveNow(m.id, "items");
      if (ui === "edit" || VID()) paintPopSw(m);
    }
    renderAll();
    return m;
  }
  function atNote(m) { const t = vid.currentTime || 0, half = 0.5 / fps(); return t >= m.t - half && t <= (m.t2 != null ? m.t2 : m.t) + half; }
  function stampTime(m) {
    const t = nowT();
    if (rangeIn != null && Math.abs(rangeIn - t) > 0.5 / fps()) { m.t = Math.min(rangeIn, t); m.t2 = Math.max(rangeIn, t); }
    else { m.t = rangeIn != null ? rangeIn : t; m.t2 = null; }
    m.tc = tcOf(m.t);
    setRange(null);
  }
  // a new note on the file in view, made the active one and saved; on a video it is stamped with the playhead (or the range).
  // uiState: the `ui` it opens in ("collect" or "edit")
  function newNote(items, uiState) {
    const m = makeNote(items);
    activeId = m.id; ui = uiState; selMark = null;
    saveNow(m.id, "all");
    return m;
  }
  function makeNote(items, text = "") {
    const m = { id: newId(), n: nextN(), img: cur.id, items, color: items[0] ? items[0].color : color, text, status: "open", at: new Date().toISOString(), by: myId, reply: "", edited: "" };
    if (VID()) stampTime(m);
    marks.set(m.id, m); undo.push({ t: "create", id: m.id });
    return m;
  }
  // a note written on the right without marking the frame (video tabs only)
  function startTimedNote() {
    const m = newNote([], "edit");
    draftId = m.id; paintPopSw(m); renderAll();
    return m;
  }
  function removeNote(id) {
    const m = marks.get(id); if (!m) return;
    deleteNote(id); toast("Note #" + m.n + " deleted. Undo with ⌘Z / Ctrl+Z.");
  }
  const PULSE_MS = 400;                                       // how long a note shown from its card keeps .pulse (the swell is .3s)
  const keepsEmpty = (m) => m.t != null;                       // a note at a moment of a video stands without marks
  // the mark picked inside a note goes and the note stays; its only mark takes the note with it unless it keeps empty
  function removeMark(m, i) {
    selMark = null;
    if (m.items.length === 1 && !keepsEmpty(m)) { removeNote(m.id); return; }
    undo.push({ t: "items", id: m.id, before: cloneItems(m) });
    m.items.splice(i, 1); touched(m); saveNow(m.id, "items");
    setHint(); renderAll(); toast("Mark removed from #" + m.n + ". Undo with ⌘Z / Ctrl+Z.");
  }
  function deleteNote(id, record = true) {
    const m = marks.get(id); if (!m) return;
    if (record) undo.push({ t: "delete", m: Object.assign({}, m, { items: cloneItems(m) }) });
    release(id);
    marks.delete(id); tomb.add(id);
    removeNow(id);
    renderAll();
  }
  // the note is gone (deleted here or elsewhere): nothing stays in hand on it, so the next mark or keystroke starts a new note
  function release(id) {
    if (tdraft && tdraft.id === id) cancelTextEdit();
    if (activeId === id) { activeId = null; ui = null; selMark = null; if (document.activeElement === popText) popText.blur(); }
    if (draftId === id) draftId = null;
    if (focusId === id) focusId = null;
  }
  const dropSteps = (id) => { for (let i = undo.length - 1; i >= 0; i--) if (undo[i].id === id) undo.splice(i, 1); };
  // a note with nothing in it: no marks, no words, no pictures or videos (a video note started by typing, then cleared)
  const isEmpty = (m) => !m.items.length && !(m.text || "").trim() && !attCount(m);
  // an empty draft that is finished or cancelled goes: nothing of it stays in the list, the store or undo
  function discard(id) {
    const m = marks.get(id); if (!m || !isEmpty(m)) return false;
    dropSteps(id); deleteNote(id, false);
    return true;
  }
  // Undo takes back the last change on the board, wherever it was made. A change on another file opens that file first (a
  // video at the note's moment; a closed tab stays closed) and a notice names it, so nothing changes out of sight. Steps
  // whose note has gone meanwhile (deleted elsewhere) are passed over.
  function doUndo() {
    if (tdraft) cancelTextEdit();
    selMark = null;
    let op = null, m = null;
    while (undo.length && !m) { op = undo.pop(); m = op.t === "delete" ? (marks.has(op.m.id) ? null : op.m) : marks.get(op.id) || null; }
    if (!m) { toast("Nothing to undo"); return; }
    const im = IMAGES.find((i) => i.id === m.img);
    if (im && cur && im.id !== cur.id) {
      if (tabShown(im.id)) { showImage(im); if (m.t != null && VID()) seekTo(m.t); }
      toast("Undone on “" + im.label + "” (#" + m.n + ")" + (tabShown(im.id) ? "." : ", a closed tab."));
    }
    if (op.t === "create") deleteNote(op.id, false);
    else if (op.t === "delete") { tomb.delete(m.id); rec(m.id).stored = false; marks.set(m.id, m); saveNow(m.id, "all"); }   // its doc went: written again in full
    else if (op.t === "add") {
      // the mark this step added: the same object, or (once a copy came in from the store) the last mark just like it
      let i = m.items.indexOf(op.it); if (i < 0) i = m.items.map((x) => JSON.stringify(itemDoc(x))).lastIndexOf(op.sig);
      if (i < 0) toast("That mark has changed since, so it stays.");
      else { m.items.splice(i, 1); if (isEmpty(m) && !keepsEmpty(m)) deleteNote(m.id, false); else saveNow(m.id, "items"); }
    } else if (op.t === "items") { m.items = op.before; saveNow(m.id, "items"); }
    else if (op.t === "color") { m.color = op.before; saveNow(m.id, "color"); if (activeId === m.id) paintPopSw(m); }
    else if (op.t === "time") {                                    // a note moved along the timeline goes back
      m.t = op.before.t; m.t2 = op.before.t2; m.tc = op.before.tc; saveNow(m.id, "time");
      if (VID() && cur.id === m.img) seekTo(m.t);
    }
    renderAll();
  }
  function setText(m, value) { m.text = value; touched(m); saveSoon(m.id, "text"); }

  // ---------- text written on the image ----------
  function openTextEdit(t) {
    if (tdraft) commitTextEdit();
    tdraft = t;
    tedit.value = t.label || "";
    tedit.style.setProperty("--c", COLORS[t.color] || COLORS.red);
    tedit.hidden = false; placeTextEdit(); fitTextEdit(); schedule();
    tedit.focus({ preventScroll: true });
  }
  function placeTextEdit() { const [x, y] = toS(tdraft.x, tdraft.y); tedit.style.left = f(x) + "px"; tedit.style.top = f(y) + "px"; }
  function fitTextEdit() { tedit.style.height = "auto"; tedit.style.height = tedit.scrollHeight + "px"; }
  function commitTextEdit() {
    const t = tdraft; if (!t) return;
    tdraft = null; tedit.hidden = true;
    const v = tedit.value.replace(/\s+$/, "");
    if (t.id == null) { if (v.trim()) addItem({ kind: "text", color: t.color, x: t.x, y: t.y, label: v }); else schedule(); return; }
    const m = marks.get(t.id), it = m && m.items[t.i];
    if (!it || it.kind !== "text" || v === it.label) { schedule(); return; }
    if (!v.trim()) { removeMark(m, t.i); return; }              // cleared words: as Delete on the mark (a video note stays)
    undo.push({ t: "items", id: m.id, before: cloneItems(m) });
    it.label = v; touched(m); saveNow(m.id, "items"); renderAll();
  }
  function cancelTextEdit() { tdraft = null; tedit.hidden = true; schedule(); }
  tedit.addEventListener("input", fitTextEdit);
  tedit.addEventListener("blur", commitTextEdit);
  tedit.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commitTextEdit(); }
    else if (e.key === "Escape") { e.preventDefault(); cancelTextEdit(); }
  });

  // ---------- the Done button and the comment box ----------
  function paintPopSw(m) {
    paintSwatches($("#popSw"), noteKey(m), (k) => {                 // the note's colour only: its marks keep theirs
      const mk = marks.get(m.id); if (!mk || noteKey(mk) === k) return;
      undo.push({ t: "color", id: mk.id, before: mk.color });
      mk.color = k;
      saveNow(mk.id, "color"); paintPopSw(mk); renderAll();
    });
  }
  function setHint() {
    $("#popHint").textContent = document.activeElement === popText ? "Enter saves · Shift + Enter adds a line · paste or drop a picture or video to add it"
      : selIndex(marks.get(activeId)) >= 0 ? "Delete removes this mark · drag moves it · Esc picks the whole note again"
      : "Draw to add more marks to this note · Enter to finish";
  }
  // open a note's comment box. Focused, the reviewer types straight away; unfocused, new marks still join this note.
  function openComment(id, focus) {
    const m = marks.get(id); if (!m) return;
    if (tdraft) commitTextEdit();
    if (activeId && activeId !== id) finish();
    activeId = id; ui = "edit";
    popText.value = m.text; paintPopSw(m);
    renderAll();
    pop.hidden = false; positionUI();
    if (focus && !RO) popText.focus({ preventScroll: true });
    setHint();
  }
  // done with the note in hand (Enter, Esc, Save, a click elsewhere, another note or file): close its box and save it, so the
  // next mark starts a new note. A draft left empty (typed, then cleared) is thrown away instead.
  function finish() {
    if (tdraft) commitTextEdit();
    if (!activeId) return;
    const id = activeId, wasDraft = draftId === id; activeId = null; ui = null; selMark = null;
    if (wasDraft) draftId = null;                                // saved: the note joins the list now
    if (document.activeElement === popText) popText.blur();
    if (!VID()) pop.hidden = true;
    doneBtn.hidden = true;
    if (VID() && document.activeElement !== popText) popText.value = "";
    if (marks.has(id) && !(wasDraft && discard(id))) flush(id);
    renderAll();
  }
  // video: the comment box sits in the right panel, always ready. With no note in hand it starts one at the playhead.
  function dockUI() {
    pop.hidden = false;
    if (tdraft) placeTextEdit();
    const m = activeId && marks.get(activeId), on = !!(m && cur && m.img === cur.id);
    const collect = on && ui === "collect" && m.items.length > 0 && !RO && atNote(m) && vid.paused;   // Done beside the marks
    doneBtn.hidden = !collect;
    if (collect) showDone(m);
    pop.classList.toggle("is-new", !on);
    $("#vsetin").textContent = rangeIn == null ? "Set in" : "Cancel range"; $("#vsetin").hidden = on || RO;
    if (on) {
      fillPopHead(m);
      $("#sideLbl").textContent = "Note " + m.n; $("#cWhere").textContent = whereText(m, false);
    } else {
      const t = nowT();
      $("#popKind").textContent = rangeIn != null ? "New note for a range" : "New note";
      $("#popWhere").textContent = rangeIn != null ? tcOf(Math.min(rangeIn, t)) + " → " + tcOf(Math.max(rangeIn, t)) : tcOf(t);
      $("#sideLbl").textContent = $("#popKind").textContent; $("#cWhere").textContent = $("#popWhere").textContent;
      if (document.activeElement !== popText && popText.value) popText.value = "";
    }
  }
  function showDone(m) {                                       // the Done button beside a note's marks, with their count
    const cnt = m.items.length > 1 ? m.items.length + " marks" : "", ce = $("#doneCnt");
    if (ce.textContent !== cnt) ce.textContent = cnt;
    placeBeside(doneBtn, m, DONE_SPOTS);
  }
  function fillPopHead(m) {
    const num = $("#popNum"); num.textContent = m.n; num.style.setProperty("--c", noteColor(m));
    $("#popKind").textContent = summary(m); $("#popWhere").textContent = whereText(m, false);
  }
  function positionUI() {
    const m = activeId && marks.get(activeId);
    paintPics($("#popPics"), m, { note: m ? m.id : "" });
    if (VID()) { dockUI(); return; }
    const on = !!(m && cur && m.img === cur.id && m.items.length);
    doneBtn.hidden = !(on && ui === "collect");
    pop.hidden = !(on && ui === "edit");
    if (tdraft) placeTextEdit();
    if (!on) return;
    if (ui === "collect") { showDone(m); return; }
    fillPopHead(m);
    placeBeside(pop, m, POP_SPOTS);
  }
  // an image's New note box: a note of its own without a mark, made on Enter or on leaving the box. When only the window
  // loses the focus (a look at the chat), the words are saved but stay in the box, and what follows joins the same note.
  const newBox = $("#newNote");
  let boxNote = null;                                          // the id of the note whose words are still in the box
  function takeNewNote(stay) {
    const v = newBox.value.trim(); let m = marks.get(boxNote);
    if ((!v && !m) || RO || !cur || VID()) return;
    if (!m) { finish(); m = makeNote([], v); saveNow(m.id, "all"); } else if (m.text !== v) setText(m, v);
    boxNote = stay ? m.id : null;
    if (!stay) { newBox.value = ""; discard(m.id); }           // discard: only a note left with nothing in it
    renderAll();
  }
  newBox.addEventListener("keydown", (e) => { if (e.isComposing) return; if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); takeNewNote(false); } else if (e.key === "Escape") { e.preventDefault(); newBox.value = ""; newBox.blur(); } });
  newBox.addEventListener("blur", () => takeNewNote(document.activeElement === newBox));
  addEventListener("pagehide", () => takeNewNote(true), true);
  popText.addEventListener("input", () => {
    let m = marks.get(activeId);
    if (!m && VID() && !RO && popText.value.trim()) { const v = popText.value; m = startTimedNote(); popText.value = v; }
    if (!m || RO) return;
    setText(m, popText.value);
    const ta = cardEls.get(m.id)?.querySelector("textarea"); if (ta) ta.value = m.text;
    renderCards();
  });
  popText.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") { e.preventDefault(); finish(); if (VID()) popText.blur(); }
  });
  popText.addEventListener("focus", () => { if (VID() && activeId && ui === "collect") { ui = "edit"; positionUI(); } setHint(); });
  popText.addEventListener("blur", setHint);
  doneBtn.addEventListener("click", () => { if (activeId) openComment(activeId, true); });
  $("#popSave").addEventListener("click", finish);
  $("#popDel").addEventListener("click", () => removeNote(activeId));

