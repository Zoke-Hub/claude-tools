/* PART guides.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The guides over the picture, and the last round's marks.
   Needs: core, tabs, marks, cards, input, send, video, layout, menus
   Gives: guides, claudeGuides, guidesSaid, toggleGuides, paintGuideMenu, renderGuides, lastOn, earlier, lastRound, lastNotes, toggleLast, noteTip, noteCard, ghostMarks */
  // ---------- guides ----------
  // Safe area, thirds, centre and a crop are each viewer's own (kept in this browser). Claude's own guides come with the
  // board, for everyone: layout/guides = { list: [{ label, v: 0..1 } | { label, h: 0..1 } | { label, box: [x, y, w, h] }, …] },
  // as shares of the picture's width and height, each with `for: "<tab>"` where it belongs to one tab only.
  const GUIDE_KEY = "markroom:guides";
  let guides = { on: true, safe: false, thirds: false, centre: false, crop: "", off: [] }, claudeGuides = [];
  try { Object.assign(guides, JSON.parse(localStorage.getItem(GUIDE_KEY) || "{}")); } catch (_) {}
  const claudeHere = () => claudeGuides.filter((g) => g && g.label && (!g.for || g.for === groupOf(cur)));
  const claudeOn = () => claudeHere().filter((g) => !guides.off.includes(g.label));
  const guideNames = () => [guides.safe && "Safe area", guides.thirds && "Thirds", guides.centre && "Centre", guides.crop, ...claudeOn().map((g) => g.label)].filter(Boolean);
  const guidesSaid = () => { const n = guides.on ? guideNames() : []; return !n.length ? "Off" : n.length === 1 ? n[0] : n.length + " on"; };
  function setGuides(change) { Object.assign(guides, { on: true }, change); try { localStorage.setItem(GUIDE_KEY, JSON.stringify(guides)); } catch (_) {} paintView(); schedule(); }
  // the key: all of them on or off; with none picked yet, the safe area
  function toggleGuides() { if (guides.on && guideNames().length) setGuides({ on: false }); else setGuides(guideNames().length ? {} : { safe: true }); toast("Guides: " + guidesSaid().toLowerCase()); }
  function paintGuideMenu() {
    for (const [s, k] of [["#gSafe", "safe"], ["#gThirds", "thirds"], ["#gCentre", "centre"]]) setSwitch(s, guides.on && guides[k]);
    document.querySelectorAll("#gCrop button").forEach((b) => b.setAttribute("aria-pressed", String((guides.on ? guides.crop : "") === b.dataset.crop)));
    const list = claudeHere(), el = $("#gClaude");
    el.innerHTML = list.map((g, i) => `<button class="mi" role="switch" aria-checked="${guides.on && !guides.off.includes(g.label)}" data-i="${i}"><span>${esc(g.label)}</span><i class="swt"></i></button>`).join("") || `<p class="tip">None yet</p>`;
    el.querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => { const l = list[+b.dataset.i].label, off = guides.off.includes(l); setGuides({ off: off ? guides.off.filter((x) => x !== l) : guides.on ? [...guides.off, l] : guides.off }); }));
  }
  for (const [s, k] of [["#gSafe", "safe"], ["#gThirds", "thirds"], ["#gCentre", "centre"]]) $(s).addEventListener("click", () => setGuides({ [k]: !(guides.on && guides[k]) }));
  document.querySelectorAll("#gCrop button").forEach((b) => b.addEventListener("click", () => setGuides({ crop: b.dataset.crop })));
  function renderGuides() {
    const el = $("#gd"), names = cur && guides.on && !isSolo() ? guideNames() : [];
    if (!names.length) { if (el.firstChild) el.innerHTML = ""; return; }
    let x = 0, y = 0, w = W, h = H, s = "";
    const at = (px, py) => { const [a, b] = toS(px, py); return f(a) + " " + f(b); }, rect = (a, b, c, d) => `M${at(a, b)}L${at(a + c, b)}L${at(a + c, b + d)}L${at(a, b + d)}Z`;
    const line = (d, c = "#fff", dash = "") => `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="3"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.5"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
    if (guides.crop) {
      const [a, b] = guides.crop.split(":").map(Number), r = a / b;
      if (W / H > r) { w = H * r; x = (W - w) / 2; } else { h = W / r; y = (H - h) / 2; }
      s += `<path fill="#0b0a0a" fill-opacity=".6" fill-rule="evenodd" d="${rect(0, 0, W, H)}${rect(x, y, w, h)}"/>`;
    }
    if (guides.safe) s += line(rect(x + w * .05, y + h * .05, w * .9, h * .9), "#fff", "7 6") + line(rect(x + w * .1, y + h * .1, w * .8, h * .8), "#fff", "3 5");
    if (guides.thirds) for (const k of [1 / 3, 2 / 3]) s += line(`M${at(x + w * k, y)}L${at(x + w * k, y + h)}M${at(x, y + h * k)}L${at(x + w, y + h * k)}`);
    if (guides.centre) s += line(`M${at(x + w / 2, y)}L${at(x + w / 2, y + h)}M${at(x, y + h / 2)}L${at(x + w, y + h / 2)}`);
    for (const g of claudeOn()) {
      const box = Array.isArray(g.box) && g.box.length === 4 ? g.box.map(Number) : null, isV = typeof g.v === "number", k = isV ? g.v : +g.h;
      if (!box && !isFinite(k)) continue;
      const d = box ? rect(box[0] * W, box[1] * H, box[2] * W, box[3] * H) : isV ? `M${at(W * k, 0)}L${at(W * k, H)}` : `M${at(x, H * k)}L${at(x + w, H * k)}`;
      const [lx, ly] = box ? toS(box[0] * W, box[1] * H) : isV ? toS(W * k, 0) : toS(x, H * k);
      s += line(d, "#FFC95E") + `<text x="${f(lx + 8)}" y="${f(isV || box ? ly + 18 : ly - 8)}" fill="#FFD98F" stroke="#000" stroke-opacity=".5" stroke-width="3" paint-order="stroke" font-family="IBM Plex Sans, sans-serif" font-size="13" font-weight="500">${esc(g.label)}</text>`;
    }
    el.innerHTML = s;
  }

  // ---------- the last round's marks ----------
  // what was noted on the round before this one, faint, in its place on this one and on its timeline, and in the notes panel whatever its
  // filter (renderCards): to check that each was done. The round is the nearest earlier one that has notes, and of the same sort as this one:
  // an animation shows an animation's notes, a storyboard or picture those of a storyboard or picture.
  let lastOn = false;
  const sortOf = (im) => im.kind || (isVid(im) ? "animation" : "storyboard");
  function earlier() { const all = cur ? versionsOf(groupOf(cur)) : []; return all.slice(0, Math.max(0, all.indexOf(cur))).reverse().filter((im) => sortOf(im) === sortOf(cur)); }
  const prevRound = () => earlier().find((im) => ovHas(im.id) || sorted().some((m) => m.img === im.id)) || null;
  const lastRound = () => (lastOn ? prevRound() : null);
  const lastNotes = () => { const p = lastRound(); return p ? sorted().filter((m) => m.img === p.id) : []; };
  function toggleLast() {
    if (!lastOn && !earlier().length) { toast("This is the tab's first " + (sortOf(cur) === "animation" ? "animation" : "picture") + "."); return; }
    lastOn = !lastOn; renderPins(); renderCards(); schedule();
    const p = lastRound(), n = p ? lastNotes().length + (ovHas(p.id) ? 1 : 0) : 0;
    toast(!lastOn ? "The last round’s notes are off" : n ? `Showing ${versTag(p)}’s ${n} note${n > 1 ? "s" : ""}: in the notes, and faint ${VID() ? "on the timeline and the frames" : "on the image"}` : "No notes on the rounds before this one");
  }
  // a last round's note under the pointer: what it said, and what Claude answered
  const noteTip = (m) => { const cut = (s) => (s.length > 420 ? s.slice(0, 420) + "…" : s); return "\n" + (m.text ? "“" + cut(m.text) + "”" : "No text, marks only") + "\n" + (m.reply ? "Claude: " + cut(m.reply) : "No reply from Claude"); };
  // the same as a small card, laid out as in the notes: the number and time, the words, then the answer in its bubble (showTip)
  function noteCard(m) {
    const p = prevRound(), name = p ? " · " + versTag(p) : "", box = document.createElement("div"), cut = (s) => (s.length > 700 ? s.slice(0, 700) + "…" : s);
    box.className = "tipnote"; box.style.setProperty("--c", noteColor(m));
    box.innerHTML = `<div class="tiphead"><span class="tipnum">${m.n}</span><span>${p && p !== earlier()[0] ? "Earlier round" : "Last round"}${esc(name)}</span>${m.t != null ? `<time>${esc(whereText(m))}</time>` : ""}</div><p${m.text ? "" : ' class="none"'}>${esc(m.text ? cut(m.text) : "No text, marks only")}</p><div class="replies"></div>${m.reply ? "" : '<p class="none">No reply from Claude</p>'}`;
    paintReplies(box.querySelector(".replies"), { reply: cut(m.reply || ""), past: m.past }); return box;
  }
  function ghostMarks() {
    const p = lastOn && prevRound(); if (!p) return ["", ""];
    const kx = W / p.w, ky = H / p.h, t = vid.currentTime || 0; let s = "", h = "";
    for (const m of lastNotes()) {
      if (VID() && m.t != null && (t < m.t - .02 || t > Math.max(m.t2 ?? m.t, m.t + .4) + .02)) continue;
      m.items.forEach((o, i) => {
        const it = Object.assign({}, o), c = COLORS[it.color] || COLORS.red;
        if (it.p) it.p = it.p.map((v, k) => v * (k % 2 ? ky : kx)); else { it.x *= kx; it.y *= ky; if (it.x2 != null) { it.x2 *= kx; it.y2 *= ky; } }
        s += `<g class="ghost" stroke-dasharray="8 7">${shapeSVG(it, c, false, "", 1)}</g>`;
        h += labelHTML({ id: "", n: m.n, status: "open" }, it, i, c, false).replaceAll('data-id=""', "").replace(/^<\w+/, `$& data-was="${esc(m.id)}" title="${esc("Last round, #" + m.n + noteTip(m)).replaceAll("$", "$$$$")}"`);
      });
    }
    return [s, h && `<div class="lastmarks">${h}</div>`];
  }
