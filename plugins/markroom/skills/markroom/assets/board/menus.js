/* PART menus.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: What View, the rounds and All files open.
   Needs: core, keys, files, tabs, input, compare, guides, frame, panel
   Gives: menuEl, closeMenu, setSwitch, paintView */
  // ---------- menus ----------
  // One at a time, under its button, inside the window. Esc or a press elsewhere closes it; the arrows walk it.
  let menuEl = null, menuBtn = null;
  function openMenu(el, btn) {
    if (menuEl === el) { closeMenu(); return; }
    closeMenu(); closeTabPop(); hideTip();
    menuEl = el; menuBtn = btn; el.hidden = false; btn.setAttribute("aria-expanded", "true");
    const r = btn.getBoundingClientRect(), cw = document.documentElement.clientWidth;
    el.style.left = clamp(r.right - el.offsetWidth, 8, cw - el.offsetWidth - 8) + "px"; el.style.top = r.bottom + 8 + "px";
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
    setSwitch("#swMarks", !isHidden()); setSwitch("#swLast", lastOn); $("#swLast").disabled = !prevRound();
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
      return `<div class="vrow"><button class="mi" role="menuitemradio" aria-checked="${im === cur}"${im === cur ? ' aria-current="true"' : ""} data-id="${esc(im.id)}"><span>${esc(im.label)}</span><span class="dim">${[im === cur ? "Selected" : isNow ? "Compared" : "", n ? n + " open" : "", i ? day(im) : "Latest"].filter(Boolean).join(" · ")}</span></button>${can ? `<button class="vcmp" data-cmp="${esc(im.id)}" title="${esc("Beside " + cur.label + (im === other ? keyHint("compare") : ""))}" aria-label="Compare ${esc(im.label)} with ${esc(cur.label)}">Compare</button>` : ""}</div>`; }).join("");
    el.querySelectorAll("[data-id]").forEach((b) => b.addEventListener("click", pick(() => switchVersion(IMAGES.find((im) => im.id === b.dataset.id)))));
    el.querySelectorAll("[data-cmp]").forEach((b) => b.addEventListener("click", pick(() => startCompare(imgById(b.dataset.cmp)))));
    openMenu(el, $("#versBtn"));
  });

  // All files, with the closed ones after them: shown while the tabs run past the row, or a file is closed
  function paintAll() {
    const q = $("#allFind").value.trim().toLowerCase(), found = (l) => l.filter((g) => !q || tabName(g).toLowerCase().includes(q));
    const row = (g, end) => { const im = latestOf(g); return `<li><button class="mi" data-g="${esc(g)}"${groupOf(cur) === g ? ' aria-current="true"' : ""}><img src="${esc(im.poster || im.src)}" alt=""><span class="nm">${esc(tabName(g))}</span>${end ? `<span class="dim">${end}</span>` : ""}</button></li>`; };
    const open = found(visGroups()), shut = RO ? [] : found(closedGroups());
    $("#allList").innerHTML = open.map((g) => row(g, openIn(g) ? openIn(g) + " open" : "")).join("") + (shut.length ? `<li class="lbl2">Closed</li>` + shut.map((g) => row(g, "Reopen")).join("") : "") || `<li class="mi dim">No file with that name</li>`;
    $("#allList").querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", pick(() => { const g = b.dataset.g; if (shut.includes(g)) setTabClosed(g, false); if (groupOf(cur) !== g) showImage(latestOf(g)); })));
  }
  $("#allFind").addEventListener("input", paintAll);
  $("#allFind").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#allList [data-g]")?.click(); });
  $("#allBtn").addEventListener("click", () => { $("#allFind").value = ""; paintAll(); openMenu($("#allMenu"), $("#allBtn")); $("#allList [aria-current]")?.scrollIntoView({ block: "nearest" }); });
