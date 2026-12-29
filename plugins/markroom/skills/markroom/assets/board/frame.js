/* PART frame.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Copying and saving the frame or image on screen.
   Needs: core, keys, tabs, saving, send
   Gives: what, copyFrame, saveFrame */
  // ---------- the frame, copied or saved ----------
  // Always the file itself at its full size, without marks or guides. Saving goes through the page's host (the downloads
  // capability), which puts it in the browser's Downloads folder; a page can't choose another one.
  let downloadsP = null;
  function frameName(ext) {
    const all = versionsOf(groupOf(cur)), parts = [tabName(groupOf(cur)), all.length > 1 ? roundShort(cur, all.indexOf(cur) + 1) : "", VID() ? tcOf(nowT()).replace(/:/g, "-") : ""];
    return parts.filter(Boolean).join(" ").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 120) + "." + ext;
  }
  function frameBlob() {
    const src = VID() ? vid : img, w = VID() ? vid.videoWidth : img.naturalWidth, h = VID() ? vid.videoHeight : img.naturalHeight, c = document.createElement("canvas");
    if (!w) return Promise.reject(new Error("not loaded"));
    c.width = w; c.height = h; c.getContext("2d").drawImage(src, 0, 0);
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/png"));
  }
  const what = () => (VID() ? "frame" : "image");
  async function copyFrame() {
    if (!cur) return;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": frameBlob() })]); toast("Copied the " + what()); }
    catch (_) { toast("Copying pictures is blocked here. Save the " + what() + " instead" + keyHint("saveFrame") + "."); }
  }
  async function saveFrame() {
    if (!cur) return;
    try {
      const blob = await frameBlob(), name = frameName("png"), inApp = !!(window.claude && window.claude.use);
      const d = inApp ? await Promise.race([downloadsP = downloadsP || window.claude.use("downloads").catch(() => null), sleep(5000).then(() => null)]) : null;
      if (!d) downloadsP = null;                               // asked again next time
      if (d) await d.save({ filename: name, data: blob });
      else if (inApp) { toast("This board can't save files yet. Ask Claude to update the board's page."); return; }
      else { const a = document.createElement("a"); a.download = name; a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      toast("Saved “" + name + "” to Downloads");
    } catch (e) { toast(e && e.code ? "Not saved." : "The " + what() + " couldn't be read here."); }
  }

