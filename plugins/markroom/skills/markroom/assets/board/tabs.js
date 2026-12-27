/* PART tabs.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The row of tabs: groups and versions, the Version list, closing and reopening, dragging into another order.
   Needs: core, keys, files, cards, saving, input, send
   Gives: groupOf, tabOrder, groups, versionsOf, latestOf, tabName, tabState, tabCol, tabDocId, closedGroups, tabShown, renderTabs, tabPopFor, closeTabPop, popDialog, tabDrag, stepTab, stepVersion, moveTab, layoutCol, afterTabsChange */
  // tabs: one per group. Rounds of the same thing (build_board --group) share a tab; the tab opens the latest round and
  // the Version dropdown beside the tabs opens an older one. Notes stay on the round they were written on.
  const groupOf = (im) => (im && (im.group || im.id)) || "";
  // tab order: layout/tabs = { order: [group ids], at, by }, set by dragging a tab (or Alt + Shift + ←/→ anywhere, for the open tab) and the same for everyone.
  // Tabs it doesn't name (a new round's tab, say) follow in the board's own order.
  let tabOrder = null;
  const groups = () => { const g = []; for (const im of IMAGES) if (!g.includes(groupOf(im))) g.push(groupOf(im));
    if (!tabOrder || !tabOrder.length) return g;
    const known = tabOrder.filter((x) => g.includes(x)); return known.concat(g.filter((x) => !known.includes(x))); };
  // a tab's versions, oldest first by the time each was added (live rounds arrive in the database's order, by id, so the
  // order they were pushed in is not the order they were made); files with the same time keep the board's order
  const addedOf = ([im]) => im.added || "";                   // ISO times sort as text; none counts as oldest
  const versionsOf = (gid) => IMAGES.map((im, i) => [im, i]).filter(([im]) => groupOf(im) === gid)
    .sort((a, b) => (addedOf(a) < addedOf(b) ? -1 : addedOf(a) > addedOf(b) ? 1 : a[1] - b[1])).map(([im]) => im);
  const latestOf = (gid) => { const v = versionsOf(gid); return v[v.length - 1]; };
  const tabName = (gid) => { const im = latestOf(gid); return (im && (im.group || im.label)) || gid; };
  // closed tabs: tabs/<tabDocId(group)> = { id: <group or image id>, label, hidden: true | false, at, by }. Closing hides the tab and
  // all of its versions for everyone; the images and notes stay. Closed tabs (end of the tab row) reopens one. One tab always stays open.
  const tabState = new Map();                  // group id -> { hidden, at, by, label, src: doc id }
  let tabCol = null;
  const tabDocId = (gid) => String(gid).replace(/[^\w.-]+/g, "_").slice(0, 120) || "_";
  // a tab closed before its newest round was added opens again: a new round always shows
  const isClosed = (gid) => { const s = tabState.get(gid), im = latestOf(gid);
    return !!(s && s.hidden) && !(im && im.added && s.at && im.added > s.at); };
  function visGroups() {
    const gs = groups(), v = gs.filter((g) => !isClosed(g));
    return v.length ? v : (cur ? [groupOf(cur)] : gs.slice(-1));    // everything closed (two people at once, say): keep one showing
  }
  const closedGroups = () => { const v = visGroups(); return groups().filter((g) => !v.includes(g)); };
  const tabShown = (imgId) => { const im = IMAGES.find((i) => i.id === imgId); return !im || visGroups().includes(groupOf(im)); };
  function renderTabs() {
    const nav = $("#imgtabs"), gs = visGroups(), closed = closedGroups(), vers = cur ? versionsOf(groupOf(cur)) : [];
    nav.hidden = gs.length < 2 && vers.length < 2 && !closed.length;
    $("#scopeSeg").hidden = IMAGES.filter((im) => gs.includes(groupOf(im))).length < 2;
    $("#vers").hidden = nav.hidden || vers.length < 2;
    if (nav.hidden) { tabCue(); return; }
    const solo = gs.length < 2 || RO, sig = JSON.stringify([gs, gs.map((g) => latestOf(g).id), closed.length, solo]);
    if (nav.dataset.sig !== sig) {
      nav.dataset.sig = sig;
      const beside = pairOf("tabLeft", "tabRight"), along = pairOf("tabMoveLeft", "tabMoveRight");
      const tabTip = (beside ? beside + " opens the tab beside it. " : "") + "Drag to move this tab" + (along ? ", or " + along : "") + ".";
      nav.innerHTML = gs.map((gid) => { const im = latestOf(gid), name = tabName(gid);
        return `<span class="tabw${solo ? " solo" : ""}" data-group="${esc(gid)}"><button class="imgtab" data-group="${esc(gid)}"${solo ? "" : ` title="${esc(tabTip)}"`}><img src="${esc(im.poster || im.src)}" alt="" loading="lazy"><span>${esc((isVid(im) ? "▶ " : "") + name)}</span><span class="cnt"></span></button>`
          + (solo ? "" : `<button class="tabx" data-close="${esc(gid)}" title="Close this tab" aria-label="Close tab ${esc(name)}">×</button>`) + `</span>`; }).join("")
        + (closed.length && !RO ? `<button class="closedbtn" id="closedBtn" aria-haspopup="dialog" aria-expanded="false">Closed tabs (${closed.length})</button>` : "");
      nav.querySelectorAll(".imgtab").forEach((b) => {
        b.addEventListener("click", (e) => { if (tabDrag.justDropped) { e.preventDefault(); return; } if (groupOf(cur) !== b.dataset.group) showImage(latestOf(b.dataset.group)); });
        if (solo) return;
        b.addEventListener("pointerdown", (e) => tabPointerDown(e, b));
        b.addEventListener("keydown", (e) => {                 // a focused tab moves itself with the keys that move the open one
          const a = actionOf(e); if (a !== "tabMoveLeft" && a !== "tabMoveRight") return;
          e.preventDefault(); e.stopPropagation();
          moveTab(b.dataset.group, a === "tabMoveRight" ? 1 : -1);
        });
      });
      nav.querySelectorAll(".tabx").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); askCloseTab(b.dataset.close, b); }));
      const cb = $("#closedBtn"); if (cb) cb.addEventListener("click", () => openClosedTabs(cb));
      if (tabPopFor) closeTabPop();
    }
    for (const b of nav.querySelectorAll(".imgtab")) {
      const gid = b.dataset.group, ids = versionsOf(gid).map((im) => im.id);
      const list = [...marks.values()].filter((m) => ids.includes(m.img)), ovs = ids.filter(ovHas);
      const open = list.filter((m) => m.status !== "done").length + ovs.filter(ovOpen).length;
      b.querySelector(".cnt").textContent = list.length || ovs.length ? open + " open" : "";
      b.setAttribute("aria-current", String(!!cur && groupOf(cur) === gid));
    }
    const sel = $("#versSel");
    if (vers.length > 1) {
      const want = vers.slice().reverse().map((im, i) => { const n = [...marks.values()].filter((m) => m.img === im.id && m.status !== "done").length + (ovOpen(im.id) ? 1 : 0);
        return `<option value="${esc(im.id)}">${esc(im.label + (i === 0 ? " · latest" : "") + (n ? " · " + n + " open" : ""))}</option>`; }).join("");
      if (sel.innerHTML !== want) sel.innerHTML = want;
      sel.value = cur.id;
      const k = vers.findIndex((im) => im.id === cur.id), short = roundShort(cur, k + 1) + (k === vers.length - 1 ? " · latest" : "");
      if (versShort.textContent !== short) versShort.textContent = short;
    }
    showActiveTab();
  }
  // the closed Version control's short form of a round: the round number in its label ("r07", "v3"; the last one when
  // there are several), else its place in the tab ("Round 7")
  function roundShort(im, n) {
    const all = String(im.label || "").match(/\b[rv]\d+[a-z]?\b/gi);
    return all ? all[all.length - 1] : "Round " + n;
  }
  // The open tab is kept in view along the tab row (the newest round's tab is often far along it): when the board opens,
  // when the selection moves to another tab, and whenever the row's layout changes under it (live rounds or closed tabs
  // arriving after the first draw, the web font replacing the fallback and changing the tabs' widths, the row shown after
  // being hidden, the window resized). While neither the tab nor the row's layout changes, the row stays where the viewer
  // scrolled it.
  // The check waits for the next frame and reads the row's layout there once, so a redraw never forces a layout of its own.
  const tabRow = $("#imgtabs"), tabsL = $("#tabsL"), tabsR = $("#tabsR"), tabBar = $("#tabBar"), tabThumb = $("#tabThumb");
  let tabRowSeen = "", tabRowQueued = false, tabCueQueued = false;
  function showActiveTab() {
    if (tabRowQueued) return;
    tabRowQueued = true;
    requestAnimationFrame(() => {
      tabRowQueued = false;
      tabCue();
      const on = cur && !tabRow.hidden && tabRow.querySelector('.imgtab[aria-current="true"]'); if (!on) return;
      const key = groupOf(cur) + " " + tabRow.dataset.sig + " " + tabRow.scrollWidth + " " + tabRow.clientWidth;
      if (key === tabRowSeen) return;
      tabRowSeen = key;
      // the tab clears the faded edge and its chevron (64 px) when the row overflows, else a plain 8 px
      const nr = tabRow.getBoundingClientRect(), t = (on.closest(".tabw") || on).getBoundingClientRect();
      const pad = tabRow.scrollWidth > tabRow.clientWidth + 1 ? 64 : 8;
      if (t.left < nr.left + pad || t.right > nr.right - pad) tabRow.scrollLeft += Math.min(t.left - nr.left - pad, Math.max(0, t.right - nr.right + pad));
    });
  }
  // the overflow cue: a faded edge and a chevron on each side that has tabs past it, none when the row fits
  // the thin bar's geometry: the row's width in view (tw), how far it scrolls (max) and the thumb's width (w), the row's share in view
  function thumbGeom() {
    const tw = tabRow.clientWidth, sw = tabRow.scrollWidth;
    return { tw, max: sw - tw, w: Math.max(24, tw * tw / sw) };
  }
  function tabCue() {
    const { tw, max, w } = thumbGeom(), x = tabRow.scrollLeft, on = !tabRow.hidden && max > 1;
    const l = on && x > 1, r = on && x < max - 1;
    tabRow.classList.toggle("more-l", l); tabRow.classList.toggle("more-r", r);
    if (tabsL.hidden === l) tabsL.hidden = !l;
    if (tabsR.hidden === r) tabsR.hidden = !r;
    // the thin bar: the thumb placed where the row is scrolled
    if (tabBar.hidden === on) tabBar.hidden = !on;
    if (!on) return;
    tabThumb.style.width = w + "px";
    tabThumb.style.transform = "translateX(" + (x / max * (tw - w)) + "px)";
  }
  // a scroll (each wheel tick, each step of a chevron's smooth scroll) redraws the cue once per frame
  function queueTabCue() {
    if (tabCueQueued) return;
    tabCueQueued = true;
    requestAnimationFrame(() => { tabCueQueued = false; tabCue(); });
  }
  // dragging the thumb scrolls the row along with it; a press on the track beside it pages that way, like the chevrons
  {
    const bar = tabBar, thumb = tabThumb;
    let grab = null;
    bar.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      e.preventDefault();                                        // a note being typed keeps its focus
      if (e.target !== thumb) { const t = thumb.getBoundingClientRect(); (e.clientX < t.left ? tabsL : tabsR).click(); return; }
      grab = { id: e.pointerId, x: e.clientX, left: tabRow.scrollLeft };
      bar.classList.add("drag");
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
    });
    bar.addEventListener("pointermove", (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      const { tw, max, w } = thumbGeom();
      tabRow.scrollLeft = grab.left + (e.clientX - grab.x) * max / Math.max(1, tw - w);
    });
    const drop = (e) => { if (grab && e.pointerId === grab.id) { grab = null; bar.classList.remove("drag"); } };
    bar.addEventListener("pointerup", drop);
    bar.addEventListener("pointercancel", drop);
  }
  tabRow.addEventListener("scroll", queueTabCue, { passive: true });
  for (const [b, dir] of [[tabsL, -1], [tabsR, 1]]) {
    b.addEventListener("pointerdown", (e) => e.preventDefault());   // a note being typed keeps its focus
    b.addEventListener("click", () => tabRow.scrollBy({ left: dir * Math.max(120, tabRow.clientWidth - 96), behavior: scrollMotion() }));
  }
  if (window.ResizeObserver) new ResizeObserver(() => showActiveTab()).observe(tabRow);   // its frame redraws the cue too
  if (document.fonts) document.fonts.ready.then(() => showActiveTab());
  // the row has no native scroll bar (the slim header keeps its height): a mouse wheel scrolls it sideways; a trackpad's sideways
  // swipe already does
  tabRow.addEventListener("wheel", (e) => {
    if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || tabRow.scrollWidth <= tabRow.clientWidth) return;
    e.preventDefault(); tabRow.scrollLeft += e.deltaY;
  }, { passive: false });
  $("#versSel").addEventListener("change", (e) => switchVersion(imgById(e.target.value)));
  // the in-page confirm for closing a tab, and the Closed tabs list (window.confirm doesn't work in artifacts)
  const tabPop = $("#tabPop");
  let tabPopFor = null, tabAnchor = null;
  function placeTabPop(anchor) {
    tabPop.hidden = false; tabAnchor = anchor;
    const r = anchor.getBoundingClientRect(), w = tabPop.offsetWidth, h = tabPop.offsetHeight, cw = document.documentElement.clientWidth;
    tabPop.style.left = clamp(r.left, 12, cw - w - 12) + "px";
    // below the anchor, or above it where it sits near the bottom (the Send button at the foot of the notes panel)
    tabPop.style.top = (r.bottom + 6 + h > window.innerHeight - 12 && r.top - 6 - h >= 12 ? r.top - 6 - h : r.bottom + 6) + "px";
  }
  function closeTabPop() {
    tabPop.hidden = true; tabPop.innerHTML = ""; tabPopFor = null; tabAnchor = null;
    const cb = $("#closedBtn"); if (cb) cb.setAttribute("aria-expanded", "false");
  }
  // a small question in the page beside its button: buttons = [{ act, text, primary?, run? }]; every button closes it first,
  // then runs its action, and the primary one takes the focus
  function popDialog(key, label, html, buttons, anchor) {
    tabPop.innerHTML = html + `<div class="row">` + buttons.map((b) => `<button class="btn${b.primary ? " primary" : ""}" data-act="${b.act}">${b.text}</button>`).join("") + `</div>`;
    tabPopFor = key;
    tabPop.setAttribute("aria-label", label);
    for (const b of buttons) tabPop.querySelector(`[data-act="${b.act}"]`).addEventListener("click", () => { closeTabPop(); if (b.run) b.run(); });
    placeTabPop(anchor); tabPop.querySelector(".btn.primary").focus();
  }
  function askCloseTab(gid, anchor) {
    if (tabPopFor === "close:" + gid) { closeTabPop(); return; }
    if (stillConnecting()) return;
    if (visGroups().length < 2) { toast("A board keeps at least one tab open."); return; }
    const ids = versionsOf(gid).map((im) => im.id), n = ids.length, name = tabName(gid);
    const open = [...marks.values()].filter((m) => ids.includes(m.img) && m.status !== "done").length + ids.filter(ovOpen).length;
    popDialog("close:" + gid, "Close this tab?", `<b>Close “${esc(name)}”?</b>`
      + `<p>It disappears for everyone on this board${n > 1 ? ", with all " + n + " versions" : ""}. ${open ? "Its " + open + " open note" + (open > 1 ? "s stay" : " stays") + " saved" : "Its notes stay saved"}, and <b>Closed tabs</b> brings it back.</p>`,
      [{ act: "cancel", text: "Cancel" }, { act: "close", text: "Close tab", primary: true, run: () => setTabClosed(gid, true) }], anchor);
  }
  function openClosedTabs(anchor) {
    if (tabPopFor === "menu") { closeTabPop(); return; }
    tabPop.innerHTML = `<b>Closed tabs</b><ul>` + closedGroups().map((gid) => {
      const im = latestOf(gid), s = tabState.get(gid) || {}, who = s.by && names[s.by] ? " · " + names[s.by].name : "";
      return `<li><img src="${esc(im.poster || im.src)}" alt=""><span class="nm">${esc((isVid(im) ? "▶ " : "") + tabName(gid))}<span class="meta">${esc(s.at ? "Closed " + dateText(s.at) + who : "Closed")}</span></span>`
        + `<button class="btn" data-open="${esc(gid)}">Reopen</button></li>`; }).join("")
      + `</ul><p>Closing a tab only hides it. Its images, versions and notes are all still on the board.</p>`;
    tabPopFor = "menu";
    tabPop.setAttribute("aria-label", "Closed tabs");
    tabPop.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
      const gid = b.dataset.open; closeTabPop(); setTabClosed(gid, false); showImage(latestOf(gid));
    }));
    anchor.setAttribute("aria-expanded", "true");
    placeTabPop(anchor); const first = tabPop.querySelector("[data-open]"); if (first) first.focus();
  }
  tabPop.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTabPop(); if (e.key !== "Tab") e.stopPropagation(); });   // tool keys don't fire in here
  document.addEventListener("pointerdown", (e) => { if (tabPopFor && !e.target.closest("#tabPop, .tabx, #closedBtn, #sendClaude")) closeTabPop(); });
  window.addEventListener("resize", () => { if (tabPopFor) closeTabPop(); });
  window.addEventListener("scroll", () => { if (tabPopFor && tabAnchor && tabAnchor.isConnected) placeTabPop(tabAnchor); }, true);   // the page or the tab row
  function setTabClosed(gid, hide) {
    if (hide && !visGroups().some((g) => g !== gid)) { toast("A board keeps at least one tab open."); return; }
    const doc = { id: gid, label: tabName(gid), hidden: hide, at: new Date().toISOString(), by: myId || null };
    tabState.set(gid, Object.assign({ src: tabDocId(gid) }, doc));
    if (mode === "db") enqueue("__tab_" + gid, () => tabCol.doc(tabDocId(gid)).set(doc));
    else if (mode === "local") saveLocal();
    if (hide) toast("Closed “" + doc.label + "”. Reopen it from Closed tabs.");
    afterTabsChange(false);
  }
  // ---------- moving tabs ----------
  // Drag a tab along the row and drop it: the others make way as it passes their middle. With a mouse the drag starts after a
  // few pixels; on touch, hold the tab a moment first (a plain swipe still scrolls the row). The new order saves for everyone.
  const tabDrag = { el: null, gid: null, x0: 0, y0: 0, on: false, timer: 0, id: null, touch: false, justDropped: false, before: null };
  // run `change` (which redraws the tab row); if a tab had the focus, the tab `gid` takes it, so the keys can go on
  function keepTabFocus(gid, change) {
    const hadFocus = !!(document.activeElement && document.activeElement.classList.contains("imgtab"));
    change();
    const b = hadFocus && gid != null && [...$("#imgtabs").querySelectorAll(".imgtab")].find((x) => x.dataset.group === gid);
    if (b) b.focus();
  }
  // Alt / Option + ← / → (Shift + ← / → on an image tab): the open tab to the left (-1) or right (+1), as a click on it (its
  // latest round); a focused tab hands the focus on, so the keys can walk the row
  function stepTab(dir) {
    const vis = visGroups(), j = vis.indexOf(groupOf(cur)) + dir;
    if (j < 0 || j >= vis.length) return;
    keepTabFocus(vis[j], () => showImage(latestOf(vis[j])));
  }
  // Alt / Option + ↑ / ↓ : the newer (+1) or older (-1) version of this tab, as picking it in the Version list (keeps your place)
  function stepVersion(dir) {
    const vers = versionsOf(groupOf(cur)), j = vers.indexOf(cur) + dir;
    if (j >= 0 && j < vers.length) switchVersion(vers[j]);
  }
  function moveTab(gid, dir) {                                 // one place left (-1) or right (+1) along the row
    const vis = visGroups(), i = vis.indexOf(gid), j = i + dir;
    if (i < 0 || j < 0 || j >= vis.length) return;
    const next = vis.slice(); next.splice(i, 1); next.splice(j, 0, gid); setTabOrder(next, gid);
  }
  function tabPointerDown(e, b) {
    if (e.button > 0 || tabDrag.el) return;
    Object.assign(tabDrag, { el: b.closest(".tabw"), gid: b.dataset.group, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId, touch: e.pointerType === "touch" });
    tabDrag.before = [...$("#imgtabs").querySelectorAll(".tabw")].map((w) => w.dataset.group);
    if (tabDrag.touch) tabDrag.timer = setTimeout(() => startTabDrag(), 350);
  }
  function startTabDrag() {
    if (!tabDrag.el || tabDrag.on) return;
    tabDrag.on = true; tabDrag.el.classList.add("dragging"); $("#imgtabs").classList.add("reordering"); dragLock(true);
    if (navigator.vibrate && tabDrag.touch) try { navigator.vibrate(10); } catch (_) {}
  }
  function endTabDrag(cancel) {
    clearTimeout(tabDrag.timer);
    const { el, gid, on, before } = tabDrag; tabDrag.el = null; tabDrag.on = false;
    if (!el) return;
    el.classList.remove("dragging"); $("#imgtabs").classList.remove("reordering"); dragLock(false);
    if (!on) return;
    tabDrag.justDropped = true; setTimeout(() => { tabDrag.justDropped = false; }, 0);    // the click that follows a drop isn't a tab switch
    const after = [...$("#imgtabs").querySelectorAll(".tabw")].map((w) => w.dataset.group);
    if (cancel || after.join("\n") === before.join("\n")) { $("#imgtabs").dataset.sig = ""; renderTabs(); return; }
    setTabOrder(after, gid);
  }
  window.addEventListener("pointermove", (e) => {
    if (!tabDrag.el || e.pointerId !== tabDrag.id) return;
    const dx = e.clientX - tabDrag.x0, dy = e.clientY - tabDrag.y0;
    if (!tabDrag.on) {
      if (tabDrag.touch) { if (Math.hypot(dx, dy) > 8) endTabDrag(true); return; }    // moved before the hold: it's a swipe
      if (Math.abs(dx) < 6) return;
      startTabDrag();
    }
    const nav = $("#imgtabs"), nr = nav.getBoundingClientRect();
    if (e.clientX < nr.left + 32) nav.scrollLeft -= 12; else if (e.clientX > nr.right - 32) nav.scrollLeft += 12;
    // pass a neighbour's middle and it swaps places with the dragged tab
    for (const w of nav.querySelectorAll(".tabw")) {
      if (w === tabDrag.el) continue;
      const r = w.getBoundingClientRect(), mid = r.left + r.width / 2;
      const isBefore = tabDrag.el.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_PRECEDING;
      if (isBefore && e.clientX < mid) { nav.insertBefore(tabDrag.el, w); break; }
      if (!isBefore && e.clientX > mid) { nav.insertBefore(tabDrag.el, w.nextSibling); }
    }
  });
  window.addEventListener("pointerup", (e) => { if (tabDrag.el && e.pointerId === tabDrag.id) endTabDrag(false); });
  window.addEventListener("pointercancel", (e) => { if (tabDrag.el && e.pointerId === tabDrag.id) endTabDrag(!tabDrag.on); });
  window.addEventListener("keydown", (e) => { if (tabDrag.on && e.key === "Escape") { e.stopPropagation(); endTabDrag(true); } }, true);
  // a held touch drag mustn't scroll the row or the page under the finger
  document.addEventListener("touchmove", (e) => { if (tabDrag.on) e.preventDefault(); }, { passive: false });
  // vis: the open tabs in their new order. Closed tabs keep their place among them, so reopening one puts it back where it was.
  function setTabOrder(vis, moved) {
    const all = groups(), closed = all.filter((g) => !vis.includes(g)), next = vis.slice();
    for (const g of closed) {                       // after the open tab that came before it
      const prevOpen = all.slice(0, all.indexOf(g)).reverse().find((x) => vis.includes(x) || next.includes(x));
      next.splice(prevOpen == null ? 0 : next.indexOf(prevOpen) + 1, 0, g);
    }
    keepTabFocus(moved, () => {                    // Alt + Shift + ←/→ again keeps moving the same tab
      tabOrder = next;
      const doc = { order: next, at: new Date().toISOString(), by: myId || null };
      if (mode === "db") enqueue("__taborder", () => layoutCol.doc("tabs").set(doc));
      else if (mode === "local") saveLocal();
      renderTabs();
    });
  }
  let layoutCol = null;

  // the tab in view was closed (here, by someone else, or by Claude): move to the nearest open tab
  function afterTabsChange(remote) {
    const g = cur && groupOf(cur), vis = visGroups();
    if (!cur || vis.includes(g)) { renderAll(); return; }
    const gs = groups(), i = gs.indexOf(g), next = vis.find((x) => gs.indexOf(x) > i) || vis[vis.length - 1];
    if (remote) toast("“" + tabName(g) + "” is closed. Reopen it from Closed tabs.");
    showImage(latestOf(next));
  }

