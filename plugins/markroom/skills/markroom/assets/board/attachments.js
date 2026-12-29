/* PART attachments.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Pictures and videos pasted or dropped into notes, and their large view.
   Needs: core, notes, cards, saving, send, frame
   Gives: assetsNs, assetsP, assetUrls, picIds, attCount, paintPics, picDrop */
  // ---------- pictures and videos in notes ----------
  // Paste (⌘V) or drop a picture or a video into any note box: it goes to the artifact's asset store (only editors of the
  // board can add one) and the note keeps its asset id, a picture's in `atts` and a video's in `vids` (marks/<id>,
  // overall/<image id>). Thumbnails sit under the box (a video's first frame with a play icon); a click shows the picture
  // full size or plays the video. Removing a thumbnail only takes it off the note; the stored file stays.
  let assetsNs = null, assetsP = null;         // assetsP: the asset store's answer, still on its way in the first moments
  const assetUrls = new Map();                 // asset id -> the url its upload returned (this view only)
  const PIC_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
  const VID_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
  const VID_EXT = /\.(mp4|m4v|mov|webm)$/i;     // a dropped .mov can come without a type
  const ASSET_MB = 20;                          // the asset store's limit for one file on the pinned runtime (0.2.96; newer ones allow 32)
  const isVidFile = (f) => VID_TYPES.includes(f.type) || (!f.type && VID_EXT.test(f.name || ""));
  const vidType = (f) => (VID_TYPES.includes(f.type) ? f.type : /\.webm$/i.test(f.name) ? "video/webm" : /\.mov$/i.test(f.name) ? "video/quicktime" : "video/mp4");
  function picIds(v) { return Array.isArray(v) ? v.filter(isAssetId) : []; }
  function attCount(r) { return r ? (r.atts || []).length + (r.vids || []).length : 0; }   // a function: read before this section runs
  const picUrl = (id) => assetUrls.get(id) || "/_blob/" + id;
  const PLAY = `<span class="play"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg></span>`;
  // r: the note or whole-file record (its atts and vids)
  function paintPics(el, r, owner) {
    if (!el) return;
    const ids = (r && r.atts) || [], vids = (r && r.vids) || [];
    const key = JSON.stringify([ids, vids, owner]);
    if (el.dataset.key === key) return;
    el.dataset.key = key; el.dataset.note = owner.note || ""; el.dataset.ov = owner.ov || "";
    el.hidden = !ids.length && !vids.length;
    const x = (id, what) => (RO ? "" : `<button class="picx" data-unpic="${esc(id)}" aria-label="Remove this ${what}" title="Remove from this note">×</button>`);
    el.innerHTML = ids.map((id) => `<span class="pic"><img src="${esc(picUrl(id))}" alt="Pasted picture" loading="lazy" data-pic="${esc(id)}">${x(id, "picture")}</span>`).join("")
      + vids.map((id) => `<span class="pic vid"><video src="${esc(picUrl(id))}#t=0.1" muted playsinline preload="metadata" data-vid="${esc(id)}" aria-label="Attached video. Click to play"></video>${PLAY}${x(id, "video")}</span>`).join("");
  }
  function picFiles(dt) {
    const out = [];
    for (const it of (dt && dt.items) || []) if (it.kind === "file") { const f = it.getAsFile(); if (f) out.push(f); }
    if (!out.length) for (const f of (dt && dt.files) || []) out.push(f);
    return out.filter((f) => PIC_TYPES.includes(f.type) || isVidFile(f));
  }
  // target: a function giving the note to attach to, or "overall" for the whole-image box of the file in view
  function picDrop(el, target) {
    const hasFiles = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes("Files");
    el.addEventListener("paste", (e) => { const fs = picFiles(e.clipboardData); if (!fs.length) return; e.preventDefault(); addPics(fs, target); });
    el.addEventListener("dragover", (e) => { if (hasFiles(e) && !RO) { e.preventDefault(); el.classList.add("drop-on"); } });
    el.addEventListener("dragleave", () => el.classList.remove("drop-on"));
    el.addEventListener("drop", (e) => { el.classList.remove("drop-on"); const fs = picFiles(e.dataTransfer); if (!fs.length) return; e.preventDefault(); addPics(fs, target); });
  }
  // "the picture and 2 videos" (the: true), "Picture and 2 videos"
  function attWords(np, nv, the) {
    const one = (n, w) => (n > 1 ? n + " " + w + "s" : (the ? "the " : "") + w);
    const t = [np && one(np, "picture"), nv && one(nv, "video")].filter(Boolean).join(" and ");
    return the ? t : t.charAt(0).toUpperCase() + t.slice(1);
  }
  async function addPics(files, target) {
    if (RO || stillConnecting()) return;
    if (mode !== "db") { toast("Pictures and videos need the board's database, and this copy has none."); return; }
    if (assetsP) await assetsP;
    if (!assetsNs) { toast("Only editors of this board can add pictures and videos, and only on a board published with its file store (assets)."); return; }
    const ovId = target === "overall" ? cur && cur.id : null;
    const note = ovId ? null : typeof target === "function" ? target() : null;
    if (!ovId && !note) return;
    // too big for the store: said plainly, at once when nothing else goes up, else after what did
    const big = files.filter((f) => f.size > ASSET_MB * 1048576);
    const bigMsg = !big.length ? "" : (big.length > 1 ? big.length + " files are" : "“" + (big[0].name || "That file") + "” is") + " over " + ASSET_MB
      + " MB, the limit for one file here, so " + (big.length > 1 ? "they weren't" : "it wasn't") + " added." + (big.some(isVidFile) ? " A shorter or smaller export fits." : "");
    files = files.filter((f) => !big.includes(f));
    if (!files.length) { toast(bigMsg); return; }
    const nv0 = files.filter(isVidFile).length;
    toast("Adding " + attWords(files.length - nv0, nv0, true) + "…");
    const ids = [], vids = [];
    for (const f of files) {
      const v = isVidFile(f), type = v ? vidType(f) : f.type;
      try { const r = await assetsNs.upload(f, { type }); assetUrls.set(r.id, r.url); (v ? vids : ids).push(r.id); }
      catch (e) {
        const c = e && e.code;
        toast(c === "too_large" ? "That " + (v ? "video" : "picture") + " is over " + ASSET_MB + " MB, so it wasn't added."
          : c === "unsupported_type" ? (e.message || "Only PNG, JPEG, GIF or WebP pictures and MP4, MOV or WebM videos can be added.")
          : c === "quota_or_state" ? "This board's file storage is full." : "Couldn't add the " + (v ? "video" : "picture") + ". Try again.");
      }
    }
    if (!ids.length && !vids.length) return;
    const what = attWords(ids.length, vids.length, false), more = bigMsg ? " " + bigMsg : "";
    if (note) {
      const m = marks.get(note.id); if (!m) return;
      m.atts = (m.atts || []).concat(ids); m.vids = (m.vids || []).concat(vids); touched(m); saveNow(m.id, "atts");
      toast(what + " added to #" + m.n + "." + more);
      renderAll();
    } else {
      const r = ovMeta.get(ovId) || {};
      setOverallPics(ovId, (r.atts || []).concat(ids), (r.vids || []).concat(vids));
      toast(what + " added to the whole-file notes." + more);
    }
  }
  function setOverallPics(id, atts, vids) {
    const r = ovRec(id); r.atts = atts; r.vids = vids;
    ovSave(id, { atts, vids });
    renderOv();
  }
  const viewImg = $("#picViewImg"), viewVid = $("#picViewVid");
  function closeView() { $("#picView").hidden = true; viewVid.pause(); viewVid.removeAttribute("src"); viewVid.load(); }
  document.addEventListener("click", (e) => {
    const im = e.target.closest && e.target.closest("[data-pic]");
    if (im) { viewVid.hidden = true; viewImg.hidden = false; viewImg.src = im.src; $("#picView").hidden = false; return; }
    const vd = e.target.closest && e.target.closest("[data-vid]");
    if (vd) { viewImg.hidden = true; viewVid.hidden = false; viewVid.src = picUrl(vd.dataset.vid); $("#picView").hidden = false; viewVid.play().catch(() => {}); return; }
    const x = e.target.closest && e.target.closest("[data-unpic]");
    if (!x || RO) return;
    const box = x.closest(".pics"), id = x.dataset.unpic, off = (a) => (a || []).filter((v) => v !== id);
    if (box.dataset.note) { const m = marks.get(box.dataset.note); if (m) { m.atts = off(m.atts); m.vids = off(m.vids); touched(m); saveNow(m.id, "atts"); renderAll(); } }
    else if (box.dataset.ov) { const r = ovMeta.get(box.dataset.ov) || {}; setOverallPics(box.dataset.ov, off(r.atts), off(r.vids)); }
  });
  $("#picView").addEventListener("click", (e) => { if (e.target !== viewVid) closeView(); });   // the video's own controls don't close it
  // while the large view is open the board's keys stay off: Escape closes it, Space plays or pauses a video in it
  window.addEventListener("keydown", (e) => {
    if ($("#picView").hidden) return;
    e.stopImmediatePropagation();
    if (e.key === "Escape") closeView();
    else if (e.key === " " && !viewVid.hidden && document.activeElement !== viewVid) { e.preventDefault(); if (viewVid.paused) viewVid.play().catch(() => {}); else viewVid.pause(); }
  }, true);
  picDrop(popText, () => marks.get(activeId) || (VID() && !RO ? startTimedNote() : null));
  picDrop(overallEl, "overall");

