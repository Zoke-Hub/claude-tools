/* PART panel.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The shortcuts window: every key at once, changed by pressing another.
   Needs: core, keys, tabs, notes, saving, video, guides, frame
   Gives: openKeys, recorded, keysDoc, KEYS_KEY, takeKeys */
  // ---------- the shortcuts window ----------
  // A key is changed by a click on its cap and a press of the new one; nothing changes on the board until Apply. The changes
  // are this viewer's: kept with the board (layout/keys-<user id> = { keys: { action: [key ids] }, at }), where Claude finds
  // them and offers them for every board (references/shortcuts.md), or in this browser where the board has no store.
  const KEYS0 = JSON.parse(JSON.stringify(KEYS)), kp = $("#keysPanel"), kList = $("#kList");
  const KEY_GROUPS = [
    ["Tools", { move: "Move", marker: "Marker", arrow: "Arrow", box: "Box", draw: "Draw", text: "Text", red: "Red", blue: "Blue", green: "Green", black: "Black", undo: "Undo" }],
    ["Notes", { writeNote: "Write a note", range: "Start a range", delete: "Delete a mark or note", hide: "Hide marks (hold: only while held)", lastMarks: "Last round’s notes" }],
    ["Playing", { play: "Play or pause", frameBack: "Back a frame", frameForward: "Forward a frame", secondBack: "Back a second", secondForward: "Forward a second", cutPrev: "Previous cut", cutNext: "Next cut", doubleSpeed: "Play at 2×" }],
    ["Timeline", { timelineIn: "Zoom in on the timeline", timelineOut: "Zoom out on the timeline", timelineWhole: "Whole video, and back", waveToggle: "Sound wave on or off", mute: "Mute the sound" }],
    ["Picture", { fit: "Fit", fill: "Fill", actualSize: "Actual size", zoomIn: "Zoom in", zoomOut: "Zoom out", compare: "Compare", guides: "Guides", copyFrame: "Copy the image or frame", saveFrame: "Save the image or frame", fullScreen: "Full screen", previewFull: "Preview full screen" }],
    ["Tabs", { tabLeft: "Previous tab", tabRight: "Next tab", versionNewer: "Newer round", versionOlder: "Older round", tabMoveLeft: "Move this tab left", tabMoveRight: "Move this tab right" }],
  ];
  const keyName = {}; for (const [, g] of KEY_GROUPS) Object.assign(keyName, g);
  let pend = {}, picking = null, clash = null;                     // pend: action -> its keys to be; picking: { a, i } the cap waiting for a key; clash: { a, i, id, with }
  const keysNow = (a) => pend[a] || KEYS[a] || [];
  function openKeys() { finish(); stopRec(); pend = {}; clash = null; $("#kFind").value = ""; kp.hidden = false; paintKeys(); kp.querySelector(".dlg").focus({ preventScroll: true }); }
  function closeKeys() { kp.hidden = true; stopRec(); }
  const stopRec = () => { picking = null; };
  function paintKeys() {
    const q = $("#kFind").value.trim().toLowerCase(), n = Object.keys(pend).length;
    kList.innerHTML = `<div class="kcols">` + (KEY_GROUPS.map(([title, g]) => {
      const rows = Object.entries(g).filter(([a, l]) => !q || l.toLowerCase().includes(q) || keysNow(a).some((k) => k === q || capText(k).toLowerCase() === q)).map(([a, l]) => {
        const ks = keysNow(a), isNew = !!pend[a], cap = (k, i) => (picking && picking.a === a && picking.i === i ? `<button class="kcap rec" data-a="${a}" data-i="${i}">Press a key</button>`
          : `<button class="kcap${k == null ? " none" : isNew ? " new" : ""}" data-a="${a}" data-i="${i}" aria-label="${esc(l)}: ${k == null ? "no key" : esc(keyShown(k))}. Change it">${k == null ? "None" : esc(capText(k))}</button>`);
        const list = ks.length ? ks.slice() : [null], pickNew = picking && picking.a === a && picking.i >= list.length; if (pickNew) list.push(null);
        const more = RO ? "" : ks.length > 1 ? `<button class="kmore" data-less="${a}" title="Remove the added key" aria-label="Remove the added key of ${esc(l)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`
          : ks.length && !pickNew ? `<button class="kmore" data-more="${a}" title="Add another key" aria-label="Add another key for ${esc(l)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button>` : '<span class="kmore"></span>';
        const c = clash && clash.a === a ? `<div class="clash"><p>${esc(capText(clash.id))} is already ${esc(keyName[clash.with])}. Use it for ${esc(l)} instead?</p><button class="btn" data-k="use">Use it</button> <button class="btn" data-k="other">Pick another</button></div>` : "";
        const dot = COLORS[a === "black" ? "ink" : a] ? `<span class="dot" style="--c:${COLORS[a === "black" ? "ink" : a]}"></span>` : "";
        return `<div class="kr${c ? " wrap" : ""}">${dot}<span class="nm2">${esc(l)}</span>${list.map(cap).join("")}${more}${c}</div>`; });
      return rows.length ? `<section><h3>${title}</h3>${rows.join("")}</section>` : ""; }).join("") || `<p class="dim">No shortcut like that</p>`) + `</div>`;
    $("#kMsg").textContent = picking ? "Esc cancels, Backspace leaves it with no key" : n ? n + (n > 1 ? " changes" : " change") + " not applied" : RO ? "" : "Click a key to change it, + to add another";
    $("#kApply").disabled = !n || !!picking || !!clash; $("#kReset").hidden = $("#kApply").hidden = RO;
    const to = kList.querySelector(".rec, .clash .btn") || (kp.contains(document.activeElement) ? null : kp.querySelector(".dlg")); if (to) to.focus({ preventScroll: true });
  }
  kList.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || RO) return;
    if (b.dataset.k === "use") { const c = clash; clash = null; pend[c.with] = keysNow(c.with).filter((k) => k !== c.id); setKey(c.a, c.i, c.id); }
    else if (b.dataset.k === "other") { picking = { a: clash.a, i: clash.i }; clash = null; }
    else if (b.dataset.less) { clash = null; stopRec(); setKey(b.dataset.less, keysNow(b.dataset.less).length - 1, null); }
    else { clash = null; picking = b.dataset.more ? { a: b.dataset.more, i: 1 } : { a: b.dataset.a, i: +b.dataset.i }; }
    paintKeys();
  });
  function setKey(a, i, id) { const l = keysNow(a).slice(); if (id == null) l.splice(i, 1); else l[Math.min(i, l.length)] = id; pend[a] = [...new Set(l)]; if (JSON.stringify(pend[a]) === JSON.stringify(KEYS[a] || [])) delete pend[a]; }
  function recorded(e) {
    if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
    const { a, i } = picking;
    if (e.key === "Escape") { e.preventDefault(); stopRec(); return paintKeys(); }
    if (e.key === "Backspace") { stopRec(); setKey(a, i, null); return paintKeys(); }
    const id = keyIds(e)[0], no = ["enter", "tab"].includes(id.split("+").pop()) ? "Enter and Tab keep their own jobs" : id.endsWith("space") && a !== "play" ? "Space plays, and pans the picture while held" : /^mod\+[wtnqrl]$/.test(id) ? "The browser keeps that one for itself" : "";
    if (no) { $("#kMsg").textContent = no; return; }
    stopRec();
    const other = Object.keys(keyName).find((b) => b !== a && keysNow(b).includes(id));
    if (other) clash = { a, i, id, with: other }; else setKey(a, i, id);
    paintKeys();
  }
  // while the window is open every key press is its own, wherever the focus is: no shortcut works behind it
  window.addEventListener("keydown", (e) => {
    if (kp.hidden) return;
    e.stopImmediatePropagation();
    if (picking) { e.preventDefault(); recorded(e); return; }
    if (e.key === "Escape") { e.preventDefault(); if (clash) { clash = null; paintKeys(); } else closeKeys(); return; }
    if (e.key === "Tab") { const all = [...kp.querySelectorAll("button, input")].filter((x) => !x.disabled && x.getClientRects().length), at = document.activeElement, end = e.shiftKey ? all[0] : all[all.length - 1]; if (at === end || !kp.contains(at)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); } }
  }, true);
  kp.addEventListener("pointerdown", (e) => { e.stopPropagation(); if (e.target === kp) closeKeys(); });
  $("#kFind").addEventListener("input", paintKeys);
  for (const s of ["#kClose", "#kCancel"]) $(s).addEventListener("click", closeKeys);
  $("#kReset").addEventListener("click", () => { stopRec(); clash = null; pend = {}; for (const a of Object.keys(keyName)) if (JSON.stringify(KEYS[a]) !== JSON.stringify(KEYS0[a])) pend[a] = (KEYS0[a] || []).slice(); paintKeys(); if (!Object.keys(pend).length) $("#kMsg").textContent = "These are the keys the board came with"; });
  $("#kApply").addEventListener("click", () => {
    const before = JSON.parse(JSON.stringify(KEYS)), n = Object.keys(pend).length;
    useKeys(Object.assign({}, KEYS, pend)); keepKeys(); closeKeys();
    pushUndo(n + (n > 1 ? " shortcuts changed" : " shortcut changed"), () => { useKeys(before); keepKeys(); });
  });
  function useKeys(all) { for (const a of Object.keys(keyName)) KEYS[a] = (all[a] || []).slice(); paintHints(); }
  const ownKeys = () => Object.fromEntries(Object.keys(keyName).filter((a) => JSON.stringify(KEYS[a]) !== JSON.stringify(KEYS0[a])).map((a) => [a, KEYS[a]]));
  const keysDoc = () => "keys-" + String(myId || "me").replace(/[^\w-]+/g, "_"), KEYS_KEY = LOCAL_KEY + ":keys";
  function keepKeys() {
    const doc = { keys: ownKeys(), at: new Date().toISOString() };
    if (mode === "db") enqueue("__keys", () => layoutCol.doc(keysDoc()).set(doc)); else try { localStorage.setItem(KEYS_KEY, JSON.stringify(doc)); } catch (_) {}
  }
  // The viewer's own keys over the page's. A key of theirs that the page gives another action (a new one, after an update) stays theirs:
  // that action goes without it. An action the page no longer has is passed over.
  function takeKeys(doc) {
    if (!doc || !doc.keys || typeof doc.keys !== "object") return;
    const own = Object.assign({}, doc.keys), old = own.hideHold || own.hideToggle; if (old && !own.hide) own.hide = old;      // two keys became one
    const mine = Object.fromEntries(Object.entries(own).filter(([a, l]) => keyName[a] && Array.isArray(l)).map(([a, l]) => [a, l.map((k) => String(k).replace("backspace", "delete"))]));
    const taken = new Set(Object.values(mine).flat());
    useKeys(Object.assign(Object.fromEntries(Object.entries(KEYS0).map(([a, l]) => [a, l.filter((k) => !taken.has(k))])), mine));
  }

