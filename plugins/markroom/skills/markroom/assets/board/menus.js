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
    if (e.key === "Escape") { e.stopPropagation(); closeMenu(true); return; }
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
      return `<button class="mi" role="menuitemradio" aria-checked="${im === cur}"${im === cur ? ' aria-current="true"' : ""} data-id="${esc(im.id)}"><span>${esc(im.label)}</span><span class="dim">${[n ? n + " open" : "", i ? day(im) : "Latest"].filter(Boolean).join(" · ")}</span></button>`; }).join("")
      + (other ? `<hr><button class="mi" id="versCmp"><span>Compare with ${esc(roundShort(other, versionsOf(groupOf(cur)).indexOf(other) + 1))}</span><span class="keys">${capsOf("compare")}</span></button>` : "");
    el.querySelectorAll("[data-id]").forEach((b) => b.addEventListener("click", pick(() => switchVersion(IMAGES.find((im) => im.id === b.dataset.id)))));
    const c = $("#versCmp"); if (c) c.addEventListener("click", pick(() => startCompare(other)));
    openMenu(el, $("#versBtn"));
  });

  // All files: shown while the tabs run past the row
  function paintAll() {
    const q = $("#allFind").value.trim().toLowerCase();
    $("#allList").innerHTML = visGroups().filter((g) => !q || tabName(g).toLowerCase().includes(q)).map((g) => { const im = latestOf(g), n = openIn(g);
      return `<li><button class="mi" data-g="${esc(g)}"${groupOf(cur) === g ? ' aria-current="true"' : ""}><img src="${esc(im.poster || im.src)}" alt=""><span class="nm">${esc(tabName(g))}</span>${n ? `<span class="dim">${n} open</span>` : ""}</button></li>`; }).join("") || `<li class="mi dim">No file with that name</li>`;
    const n = closedGroups().length; $("#allClosed").hidden = !n || RO; $("#allClosedN").textContent = n;
    $("#allList").querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", pick(() => { if (groupOf(cur) !== b.dataset.g) showImage(latestOf(b.dataset.g)); })));
  }
  $("#allFind").addEventListener("input", paintAll);
  $("#allFind").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#allList [data-g]")?.click(); });
  $("#allBtn").addEventListener("click", () => { $("#allFind").value = ""; paintAll(); openMenu($("#allMenu"), $("#allBtn")); $("#allList [aria-current]")?.scrollIntoView({ block: "nearest" }); });
  $("#allClosed").addEventListener("click", pick(() => openClosedTabs($("#allBtn"))));
  $("#closedBtn").addEventListener("click", () => openClosedTabs($("#closedBtn")));

