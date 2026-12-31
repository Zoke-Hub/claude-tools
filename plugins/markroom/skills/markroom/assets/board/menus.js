/* PART menus.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: What View, the rounds and All tabs open.
   Needs: core, keys, files, tabs, input, compare, guides, frame, panel
   Gives: menuEl, openMenu, closeMenu, setSwitch, paintView */
  // ---------- menus ----------
  // One at a time, under its button (up: over it), inside the window. Esc or a press elsewhere closes it; the arrows walk it.
  let menuEl = null, menuBtn = null;
  function openMenu(el, btn, up) {
    if (menuEl === el) { closeMenu(); return; }
    closeMenu(); closeTabPop(); hideTip();
    menuEl = el; menuBtn = btn; el.hidden = false; btn.setAttribute("aria-expanded", "true");
    const r = btn.getBoundingClientRect(), cw = document.documentElement.clientWidth;
    el.style.left = clamp(r.right - el.offsetWidth, 8, cw - el.offsetWidth - 8) + "px"; el.style.top = (up ? Math.max(8, r.top - 8 - el.offsetHeight) : r.bottom + 8) + "px";
    (el.querySelector("input") || el).focus({ preventScroll: true });
  }
  function closeMenu(back) {
    if (!menuEl) return;
    menuEl.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); if (back) menuBtn.focus();
    menuEl = menuBtn = null;
  }
  document.addEventListener("pointerdown", (e) => { if (menuEl && !e.target.closest(".menu") && !menuBtn.contains(e.target)) closeMenu(); }, true);
  addEventListener("resize", () => closeMenu());
  for (const el of document.querySelectorAll(".menu")) el.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") { if (e.target.matches("input") || e.key === "Enter" || e.key === " " || e.key === "Tab") e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
    const all = [...el.querySelectorAll("button")].filter((b) => b.getClientRects().length), i = all.indexOf(document.activeElement);
    all[(i + (e.key === "ArrowDown" ? 1 : all.length - (i < 0 ? 0 : 1))) % all.length]?.focus();
  });
  const setSwitch = (sel, on) => $(sel).setAttribute("aria-checked", String(!!on));
  const pick = (fn) => () => { closeMenu(); fn(); };

  // View: how the picture is shown, and what can be done with it
  function paintView() {
    const v = VID();
    setSwitch("#swMarks", !isHidden()); setSwitch("#swLast", lastOn); $("#swLast").disabled = !earlier().length;
    $("#guidesNow").textContent = guidesSaid();
    $("#soloMenu").hidden = $("#soloLine").hidden = v;           // a video has its button beside the timeline
    $("#copyFrameLbl").textContent = v ? "Copy the frame" : "Copy the image"; $("#saveFrameLbl").textContent = v ? "Save the frame" : "Save the image";
    for (const [id, z] of [["#fit", fitZ()], ["#fill", fillZ()], ["#actual", 1]]) $(id).setAttribute("aria-pressed", String(Math.abs(view.z - z) < z * .005));
    paintGuideMenu();
  }
  const guidePage = (on) => { $("#viewMain").hidden = on; $("#viewGuides").hidden = !on; paintView(); };
  $("#viewBtn").addEventListener("click", () => { guidePage(false); openMenu($("#viewMenu"), $("#viewBtn")); });
  $("#guidesOpen").addEventListener("click", () => { guidePage(true); $("#guidesBack").focus(); });
  $("#guidesBack").addEventListener("click", () => { guidePage(false); $("#guidesOpen").focus(); });
  $("#swMarks").addEventListener("click", () => { toggleHide(); paintView(); });
  $("#swLast").addEventListener("click", () => { toggleLast(); paintView(); });
  for (const s of ["#fit", "#fill", "#actual"]) $(s).addEventListener("click", () => requestAnimationFrame(paintView));
  document.querySelectorAll("[data-press]").forEach((b) => b.addEventListener("click", () => $(b.dataset.press).click()));
  $("#copyFrame").addEventListener("click", pick(() => copyFrame())); $("#saveFrame").addEventListener("click", pick(() => saveFrame())); $("#keysOpen").addEventListener("click", pick(() => openKeys()));

  // the rounds of the file in view, the newest first, and Compare
  $("#versBtn").addEventListener("click", () => {
    const vs = versionsOf(groupOf(cur)).reverse(), other = cmpDefault(), el = $("#versMenu");
    const day = (im) => { try { return im.added ? new Date(im.added).toLocaleDateString([], { day: "numeric", month: "short" }) : ""; } catch (_) { return ""; } };
    el.innerHTML = vs.map((im, i) => { const n = [...marks.values()].filter((m) => m.img === im.id && m.status !== "done").length + (ovOpen(im.id) ? 1 : 0);
      const can = im !== cur && isVid(im) === VID(), isNow = !!cmp && cmp.im === im;
      return `<div class="vrow"><button class="mi" role="menuitemradio" aria-checked="${im === cur}"${im === cur ? ' aria-current="true"' : ""} data-id="${esc(im.id)}"><span>${esc(im.label)}</span><span class="dim">${[isNow ? "Compared" : "", n ? n + " open" : "", i ? day(im) : "Latest"].filter(Boolean).join(" · ")}</span></button>${can ? `<button class="vcmp" data-cmp="${esc(im.id)}" title="${esc("Beside " + cur.label + (im === other ? keyHint("compare") : ""))}" aria-label="Compare ${esc(im.label)} with ${esc(cur.label)}">Compare</button>` : ""}</div>`; }).join("");
    el.querySelectorAll("[data-id]").forEach((b) => b.addEventListener("click", pick(() => switchVersion(IMAGES.find((im) => im.id === b.dataset.id)))));
    el.querySelectorAll("[data-cmp]").forEach((b) => b.addEventListener("click", pick(() => startCompare(imgById(b.dataset.cmp)))));
    openMenu(el, $("#versBtn"));
  });

  // All tabs, with the closed ones after them: shown while the tabs run past the row, or one is closed
  const GRIP = '<svg viewBox="0 0 14 20" aria-hidden="true"><circle cx="5" cy="5" r="1.4"/><circle cx="9.500" cy="5" r="1.4"/><circle cx="5" cy="10" r="1.4"/><circle cx="9.500" cy="10" r="1.4"/><circle cx="5" cy="15" r="1.4"/><circle cx="9.500" cy="15" r="1.4"/></svg>';
  function paintAll() {
    const q = $("#allFind").value.trim().toLowerCase(), can = !RO && !q && visGroups().length > 1, tip = can ? ' title="' + esc("Drag to move its tab" + (pairOf("tabMoveLeft", "tabMoveRight") ? ", or Alt/Option + Shift + ↑ / ↓" : "")) + '"' : "", found = (l) => l.filter((g) => !q || tabName(g).toLowerCase().includes(q));
    const row = (g, end, isOpen) => { const im = latestOf(g), moves = can && isOpen; return `<li${moves ? ' class="can"' : ""}><button class="mi" data-g="${esc(g)}"${moves ? tip : ""}${groupOf(cur) === g ? ' aria-current="true"' : ""}>${moves ? `<span class="grip">${GRIP}</span>` : ""}<img draggable="false" src="${esc(im.poster || im.src)}" alt=""><span class="nm">${esc(tabName(g))}</span>${end ? `<span class="dim">${end}</span>` : ""}</button></li>`; };
    const open = found(visGroups()), shut = RO ? [] : found(closedGroups());
    $("#allList").innerHTML = open.map((g) => row(g, openIn(g) ? openIn(g) + " open" : "", true)).join("") + (shut.length ? `<li class="lbl2">Closed</li>` + shut.map((g) => row(g, "Reopen")).join("") : "") || `<li class="mi dim">No tab with that name</li>`;
    $("#allList").querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", pick(() => { const g = b.dataset.g; if (shut.includes(g)) setTabClosed(g, false); if (groupOf(cur) !== g) showImage(latestOf(g)); })));
  }
  // An open tab's row dragged up or down moves its tab, the same order as dragging the tabs. With a mouse anywhere on the row;
  // on touch by its grip, so a swipe still scrolls the list. A press that doesn't move opens the tab.
  let rowDropped = false, rowDrag = null;                                          // { li, g, id, y0, y, on, rows: [{ li, top, h }], from, to, scroll0, raf }
  const allMenu = $("#allMenu");
  $("#allList").addEventListener("pointerdown", (e) => {
    const li = e.target.closest("li.can"); if (!li || e.button > 0 || (e.pointerType === "touch" && !e.target.closest(".grip"))) return;
    rowDrag = { li, g: li.firstChild.dataset.g, id: e.pointerId, y0: e.clientY, y: e.clientY, on: false, raf: 0 };
  });
  function placeRow() {
    const d = rowDrag, me = d.rows[d.from], last = d.rows[d.rows.length - 1], step = d.rows.length > 1 ? d.rows[1].top - d.rows[0].top : me.h;
    const dy = clamp(d.y - d.y0 + allMenu.scrollTop - d.scroll0, d.rows[0].top - me.top, last.top - me.top); d.li.style.transform = `translateY(${dy}px)`; d.to = clamp(d.from + Math.round(dy / step), 0, d.rows.length - 1);
    d.rows.forEach((r, i) => { if (i !== d.from) r.li.style.transform = i > d.from && i <= d.to ? `translateY(${-step}px)` : i < d.from && i >= d.to ? `translateY(${step}px)` : ""; });
  }
  function rowEdge() {                                         // held near the list's top or foot, it scrolls that way
    const d = rowDrag; if (!d || !d.on) return;
    const r = allMenu.getBoundingClientRect(), by = d.y < r.top + 36 ? d.y - r.top - 36 : d.y > r.bottom - 36 ? d.y - r.bottom + 36 : 0;
    if (by) { allMenu.scrollTop += clamp(by, -36, 36) / 4; placeRow(); } d.raf = requestAnimationFrame(rowEdge);
  }
  addEventListener("pointermove", (e) => {
    const d = rowDrag; if (!d || e.pointerId !== d.id) return; d.y = e.clientY;
    if (!d.on) {
      if (Math.abs(d.y - d.y0) < 5) return; const list = [...$("#allList").querySelectorAll("li.can")];
      Object.assign(d, { on: true, rows: list.map((li) => { const r = li.getBoundingClientRect(); return { li, top: r.top, h: r.height }; }), from: list.indexOf(d.li), to: list.indexOf(d.li), scroll0: allMenu.scrollTop });
      d.li.classList.add("drag"); $("#allList").classList.add("sorting"); dragLock(true); d.raf = requestAnimationFrame(rowEdge);
    }
    placeRow();
  });
  function endRow(cancel) {
    const d = rowDrag; rowDrag = null; if (!d || !d.on) return;
    cancelAnimationFrame(d.raf); dragLock(false); $("#allList").classList.remove("sorting");
    rowDropped = true; setTimeout(() => { rowDropped = false; }, 0);      // the click that follows a drop doesn't open the file
    if (!cancel && d.to !== d.from) { const vis = visGroups(), next = d.rows.map((r) => r.li.firstChild.dataset.g); next.splice(d.from, 1); next.splice(d.to, 0, d.g); setTabOrder(next.filter((g) => vis.includes(g)).concat(vis.filter((g) => !next.includes(g))), d.g); }
    paintAll();
  }
  addEventListener("pointerup", (e) => { if (rowDrag && e.pointerId === rowDrag.id) endRow(false); }); addEventListener("pointercancel", () => endRow(true));
  allMenu.addEventListener("keydown", (e) => {
    if (rowDrag && rowDrag.on && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); endRow(true); return; }
    const b = e.target.closest("li.can > [data-g]"); if (!b || !e.altKey || !e.shiftKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault(); e.stopImmediatePropagation(); const g = b.dataset.g; moveTab(g, e.key === "ArrowDown" ? 1 : -1); paintAll(); [...$("#allList").querySelectorAll("[data-g]")].find((x) => x.dataset.g === g)?.focus();
  }, true);
  $("#allList").addEventListener("click", (e) => { if (rowDropped) { e.preventDefault(); e.stopPropagation(); } }, true);
  $("#allFind").addEventListener("input", paintAll);
  $("#allFind").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#allList [data-g]")?.click(); });
  $("#allBtn").addEventListener("click", () => { $("#allFind").value = ""; paintAll(); openMenu($("#allMenu"), $("#allBtn")); $("#allList [aria-current]")?.scrollIntoView({ block: "nearest" }); });
