/* PART marks.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Drawing the marks over the picture, and the minimap.
   Needs: core, guides
   Gives: shapeSVG, labelHTML, sorted, onImage, placeBeside, DONE_SPOTS, POP_SPOTS, renderMarks, mini, updateMiniView, renderMiniDots */
  // ---------- drawing the marks (screen space: lines and numbers keep their size at every zoom) ----------
  const HL = 'style="stroke:var(--accent)"';
  function strokeSet(d, c, hl, hit, op) {
    return `<g opacity="${op}">` + (hl ? `<path d="${d}" fill="none" ${HL} stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>` : "")
      + `<path d="${d}" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>`
      + `<path d="${d}" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></g>`
      + (hit ? `<path class="hit" ${hit} d="${d}" fill="none" stroke="transparent" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>` : "");
  }
  function shapeSVG(it, c, hl, hit, op) {
    if (it.kind === "arrow") {
      const [ax, ay] = toS(it.x, it.y), [bx, by] = toS(it.x2, it.y2);
      const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, hlen = Math.min(20, L * 0.45), hw = hlen * 0.55;
      const sx = bx - ux * hlen * 0.6, sy = by - uy * hlen * 0.6;
      const p1x = bx - ux * hlen - uy * hw, p1y = by - uy * hlen + ux * hw, p2x = bx - ux * hlen + uy * hw, p2y = by - uy * hlen - ux * hw;
      const shaft = `M${f(ax)} ${f(ay)}L${f(sx)} ${f(sy)}`, head = `M${f(bx)} ${f(by)}L${f(p1x)} ${f(p1y)}L${f(p2x)} ${f(p2y)}Z`;
      return `<g opacity="${op}">` + (hl ? `<path d="${shaft}" fill="none" ${HL} stroke-width="13" stroke-linecap="round" opacity=".5"/>` : "")
        + `<path d="${shaft}" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" opacity=".92"/>`
        + `<path d="${head}" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" opacity=".92"/>`
        + `<path d="${shaft}" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>`
        + `<path d="${head}" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/></g>`
        + (hit ? `<path class="hit" ${hit} d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}" stroke="transparent" stroke-width="18" stroke-linecap="round"/>` : "");
    }
    if (it.kind === "box") {
      const [ax, ay] = toS(Math.min(it.x, it.x2), Math.min(it.y, it.y2)), [bx, by] = toS(Math.max(it.x, it.x2), Math.max(it.y, it.y2));
      return strokeSet(`M${f(ax)} ${f(ay)}H${f(bx)}V${f(by)}H${f(ax)}Z`, c, hl, hit, op);
    }
    if (it.kind === "pen") {
      const s = it.p;
      let d = "";
      for (let i = 0; i < s.length; i += 2) { const [x, y] = toS(s[i], s[i + 1]); d += (i ? "L" : "M") + f(x) + " " + f(y); }
      if (s.length === 2) { const [x, y] = toS(s[0], s[1]); d += "L" + f(x + 0.1) + " " + f(y); }
      return strokeSet(d, c, hl, hit, op);
    }
    return "";
  }
  // every mark carries its note's number, so it's clear which marks belong together
  function labelHTML(m, it, i, c, hl) {
    const cls = (hl ? " sel" : "") + (m.id === pulseId ? " pulse" : "") + (m.status === "done" && !hl ? " done-mark" : "");
    const at = `data-id="${esc(m.id)}" data-i="${i}"`;
    if (it.kind === "pin") {
      const [x, y] = toS(it.x, it.y);
      return `<div class="pin${cls}" style="left:${f(x)}px;top:${f(y)}px;--c:${c}"><span class="stem"></span><span class="tip"></span><span class="head" ${at}>${m.n}</span></div>`;
    }
    if (it.kind === "text") {
      const [x, y] = toS(it.x, it.y);
      return `<div class="tlabel${cls}" ${at} style="left:${f(x)}px;top:${f(y)}px;--c:${c}"><span class="tnum">${m.n}</span>${esc(it.label)}</div>`;
    }
    const [x, y] = toS(...badgeI(it));
    return `<span class="badge${cls}" ${at} style="left:${f(x)}px;top:${f(y)}px;--c:${c}">${m.n}</span>`;
  }
  const sorted = () => [...marks.values()].sort((a, b) => a.n - b.n);
  const onImage = () => sorted().filter((m) => cur && m.img === cur.id);
  // where each of a note's marks sits on screen (with its number), and all of them together, padded:
  // the dashed frame, the Done button and the comment box go around these
  function itemRects(m) {
    return m.items.map((it, i) => {
      if (it.kind === "pin") { const [x, y] = toS(it.x, it.y); return { x0: x - 14, y0: y - 42, x1: x + 14, y1: y + 4 }; }
      if (it.kind === "text") {
        const [x, y] = toS(it.x, it.y), el = labelsEl.querySelector(`.tlabel[data-id="${CSS.escape(m.id)}"][data-i="${i}"]`);
        return { x0: x - 13, y0: y - 13, x1: x + (el ? el.offsetWidth : 120), y1: y + (el ? el.offsetHeight : 30) };
      }
      const b = itemBox(it), [ax, ay] = toS(b[0], b[1]), [bx, by] = toS(b[2], b[3]);
      return { x0: ax - 11, y0: ay - 11, x1: bx + 11, y1: by + 11 };
    });
  }
  const padRect = (r, p) => ({ x0: r.x0 - p, y0: r.y0 - p, x1: r.x1 + p, y1: r.y1 + p });
  function bundleRect(m, rs = itemRects(m)) {
    return padRect(rs.reduce((a, r) => ({ x0: Math.min(a.x0, r.x0), y0: Math.min(a.y0, r.y0), x1: Math.max(a.x1, r.x1), y1: Math.max(a.y1, r.y1) })), 6);
  }
  // put a floating box beside the note without covering its marks: try spots around the whole note, then around its
  // newest mark, and take the first that is clear (or the least covered one)
  function placeBeside(el, m, spots) {
    const w = el.offsetWidth, h = el.offsetHeight, rs = itemRects(m);
    const anchors = [bundleRect(m, rs), ...rs.slice().reverse().map((r) => padRect(r, 6))];
    let best = null;
    search: for (const r of anchors) for (const [x, y] of spots(r, w, h)) {
      const cx = clamp(x, 8, vw - w - 8), cy = clamp(y, 8, vh - h - 8);
      let cover = 0;
      for (const q of rs) cover += Math.max(0, Math.min(cx + w, q.x1) - Math.max(cx, q.x0)) * Math.max(0, Math.min(cy + h, q.y1) - Math.max(cy, q.y0));
      if (!best || cover < best.cover) best = { cx, cy, cover };
      if (!cover) break search;
    }
    el.style.left = best.cx + "px"; el.style.top = best.cy + "px";
  }
  const DONE_SPOTS = (r, w, h) => [[r.x1 + 8, r.y1 + 8], [r.x1 - w, r.y1 + 8], [r.x1 + 8, r.y1 - h], [r.x1 - w, r.y0 - h - 8], [r.x0 - w - 8, r.y1 - h]];
  const POP_SPOTS = (r, w, h) => [[r.x1 + 12, r.y0], [r.x0 - 12 - w, r.y0], [r.x0, r.y1 + 12], [r.x0, r.y0 - 12 - h]];
  // on a video, a note's marks show on its frame (or range), and whenever the note is in hand, hovered or focused
  function shownNow(m) {
    if (!VID() || m.t == null || m.id === activeId || m.id === hoverId || m.id === focusId) return true;
    const t = vid.currentTime || 0, half = 0.5 / fps();
    return t >= m.t - half && t <= Math.max(m.t2 != null ? m.t2 : m.t, m.t + 0.4) + half;
  }
  function renderMarks() {
    let [s, h] = ghostMarks();                                 // the last round's, under this one's
    for (const m of onImage()) {
      if (!shownNow(m)) continue;
      const hl = m.id === activeId || m.id === hoverId || m.id === focusId, op = m.status === "done" && !hl ? 0.45 : 1, one = selIndex(m);
      m.items.forEach((it, i) => {
        if (isHeld() && it.heldIn !== holdNo) return;              // E held: only the marks drawn meanwhile show
        const c = COLORS[it.color] || COLORS.red, lit = hl && (one < 0 || one === i);   // a picked mark is lit alone
        s += shapeSVG(it, c, lit, `data-id="${esc(m.id)}" data-i="${i}"`, op);
        if (!(tdraft && tdraft.id === m.id && tdraft.i === i)) h += labelHTML(m, it, i, c, lit);
      });
    }
    if (draft) s += shapeSVG(draft, COLORS[draft.color], false, "", 1);
    labelsEl.innerHTML = h;
    const am = activeId && marks.get(activeId);
    if (am && cur && am.img === cur.id && am.items.length && !isHeld()) {      // a dashed frame shows which marks belong to the note in hand (or the one picked)
      const one = selIndex(am), r = one < 0 ? bundleRect(am) : bundleRect(am, [itemRects(am)[one]]), box = `x="${f(r.x0)}" y="${f(r.y0)}" width="${f(r.x1 - r.x0)}" height="${f(r.y1 - r.y0)}" rx="10" fill="none"`;
      s = `<rect ${box} stroke="#fff" stroke-width="3.5" opacity=".55"/><rect ${box} ${HL} stroke-width="1.6" stroke-dasharray="6 5"/>` + s;
    }
    svg.innerHTML = s;
  }

  // ---------- minimap (wide strips only) ----------
  const mini = $("#mini"), mview = $("#mview"), mdots = $("#mdots");
  function updateMiniView() {
    if (mini.hidden) return;
    const x = -view.tx / view.z, y = -view.ty / view.z, w = vw / view.z, h = vh / view.z;
    const l = Math.max(0, x), t = Math.max(0, y), r = Math.min(W, x + w), b = Math.min(H, y + h);
    Object.assign(mview.style, { left: (l / W * 100) + "%", top: (t / H * 100) + "%", width: (Math.max(0, r - l) / W * 100) + "%", height: (Math.max(0, b - t) / H * 100) + "%" });
  }
  function renderMiniDots() {
    mdots.innerHTML = onImage().filter((m) => m.items.length).map((m) => { const [x, y] = anchorI(m); return `<span class="mdot" style="left:${x / W * 100}%;top:${y / H * 100}%;--c:${noteColor(m)}"></span>`; }).join("");
  }
  let miniDrag = false;
  const miniJump = (e) => { const r = mini.getBoundingClientRect(); centerOn((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H); };
  mini.addEventListener("pointerdown", (e) => { miniDrag = true; try { mini.setPointerCapture(e.pointerId); } catch (_) {} miniJump(e); });
  mini.addEventListener("pointermove", (e) => { if (miniDrag) miniJump(e); });
  mini.addEventListener("pointerup", () => { miniDrag = false; });
  mini.addEventListener("pointercancel", () => { miniDrag = false; });

