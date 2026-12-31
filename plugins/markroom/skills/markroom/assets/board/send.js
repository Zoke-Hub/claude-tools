/* PART send.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: Copy all notes, and Send notes to Claude.
   Needs: core, tabs, marks, notes, saving, input, layout, frame, panel
   Gives: commentsNs, commentsP, allScope, renderSendBtn, toast */
  // ---------- copy all ----------
  function notesText() {
    const lines = [(CFG.title || "MarkRoom") + " · notes", ""];
    for (const im of IMAGES) {
      const list = sorted().filter((m) => m.img === im.id), ov = ovHas(im.id) && ((overall.get(im.id) || "").trim() || "(attachments only)");   // as Send words it
      if ((!list.length && !ov) || !tabShown(im.id)) continue;                   // closed tabs are listed at the end instead
      if (IMAGES.length > 1) lines.push("## " + (im.name ? tabTitle(im) : im.label));
      if (ov) lines.push("Whole " + (isVid(im) ? "video" : "image") + ": " + ov + picsNote(ovMeta.get(im.id)));
      for (const m of list) {
        const [ax, ay] = anchorI(m), words = textsOf(m);
        lines.push("#" + m.n + " " + summary(m) + " (" + m.status + ")" + (whereText(m) ? " at " + whereText(m) : "") + (m.t != null && m.items.length ? ", x " + Math.round(ax) + ", y " + Math.round(ay) : "")
          + " · note: " + (m.text.trim() || "(no note)") + picsNote(m) + (words.length ? " · text on image: " + words.map((w) => "“" + w + "”").join(", ") : "")
          + [...withPast(m)].map((t) => "\n   Claude: " + t).join(""));
      }
      lines.push("");
    }
    const closed = closedGroups();
    if (closed.length) lines.push("Closed tabs, not included: " + closed.map(tabName).join(", "));
    return lines.join("\n").trim();
  }
  // copy text to the clipboard, or show it in a box to copy by hand when the clipboard is blocked
  function copyText(text, done, title = "Copy these notes") {
    const fallback = () => {
      const box = document.createElement("div"); box.className = "copybox";
      box.innerHTML = `<div><b></b><textarea readonly></textarea><div style="display:flex;justify-content:flex-end"><button class="btn primary">Close</button></div></div>`;
      box.querySelector("b").textContent = title;
      document.body.appendChild(box);
      const ta = box.querySelector("textarea"); ta.value = text; ta.focus(); ta.select();
      box.querySelector("button").addEventListener("click", () => box.remove());
    };
    try { navigator.clipboard.writeText(text).then(() => toast(done), fallback); }
    catch (_) { fallback(); }
  }
  $("#copyAll").addEventListener("click", () => copyText(notesText(), "Copied " + marks.size + " note" + (marks.size === 1 ? "" : "s")));

  // ---------- send the open notes to Claude ----------
  // The button under the notes posts ONE comment on the artifact with the comments capability's sendToClaude:
  // it names the board, the tab(s) and every open note, and the Claude session watching this board starts on them.
  // This tab: the open notes, Overall notes with them, of the version on screen and of the tab's others. All tabs: every open note on the board,
  // closed tabs left out. Where sending can't go through (no Claude session watching, not an editor of the artifact, a
  // local copy) the same text is copied to paste into the Claude chat instead.
  const sendBtn = $("#sendClaude");
  let commentsNs = null, commentsP = null;      // commentsP: the comments capability's answer, still on its way in the first moments
  const allScope = () => scope === "all" && !$("#scopeSeg").hidden;
  const tabTitle = (im) => (im.name ? tabName(groupOf(im)) + " · " + im.name : im.group && im.group !== im.label ? im.group + " · " + im.label : im.label);
  function openSet(all) {
    const ims = all ? IMAGES.filter((im) => tabShown(im.id)) : cur ? versionsFrom(cur) : [];
    const ids = ims.map((im) => im.id);
    const notes = sorted().filter((m) => m.id !== draftId && m.status !== "done" && ids.includes(m.img));
    const ovs = ims.filter((im) => ovOpen(im.id));
    return { ims, notes, ovs };
  }
  function renderSendBtn() {
    const all = allScope(), { notes, ovs } = openSet(all), n = notes.length + ovs.length;
    $("#sendLbl").innerHTML = "Send " + (n ? n + " " : "") + (n === 1 ? "note" : "notes") + `<span class="w"> to Claude</span>`;
    sendBtn.disabled = !n || RO;
    sendBtn.title = !n ? "No open notes " + (all ? "on this board" : "here") : "Tell Claude to start on every open note " + (all ? "on this board" : "in this tab");
  }
  const clip = (t, k) => { t = String(t || "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim(); return t.length > k ? t.slice(0, k - 1) + "…" : t; };
  const bytes = (t) => new TextEncoder().encode(t).length;
  // " [+2 pictures, +1 video]" for what is attached to a note or whole-file box
  const picsNote = (r) => {
    const n = (k, one) => { const c = ((r && r[k]) || []).length; return c ? "+" + c + " " + one + (c > 1 ? "s" : "") : ""; };
    const parts = [n("atts", "picture"), n("vids", "video")].filter(Boolean);
    return parts.length ? " [" + parts.join(", ") + "]" : "";
  };
  function sendText(all) {
    const { ims, notes, ovs } = openSet(all), older = !all && [...notes.map((m) => m.img), ...ovs.map((im) => im.id)].some((id) => id !== cur.id);
    // several chats post to this board: each file is named with its chat, and each chat takes only its own files
    const chats = [...new Set(IMAGES.filter((im) => tabShown(im.id)).map(chatName).filter(Boolean))], many = chats.length > 1;
    const by = (im) => (many ? " · chat: " + (chatName(im) || "not recorded") : "");
    const out = ["MarkRoom: please start working on the open notes " + (all ? "across this board" : "in this tab") + ".",
      "Board: " + (CFG.title || "MarkRoom") + (CFG.url ? " · " + CFG.url : ""),
      all ? "Tabs: every open tab (closed tabs left out)" : "Tab: " + tabTitle(cur) + " (id " + cur.id + ")" + by(cur) + (older ? ", the version on screen. Some notes are on its other versions: each is listed under its own" : "")]
      .concat(many ? ["Chats on this board: " + chats.join(", ") + ". Each chat works only on the files it posted; the chat this reaches passes the others their files."] : [],
        ["Open notes: " + notes.length + (ovs.length ? ", plus " + ovs.length + " overall note" + (ovs.length > 1 ? "s" : "") : ""), ""]);
    const tail = ["", "Read the marks from the board's database (markroom skill, Read the feedback), work on these notes only" + (many ? ", on your own chat's files (pass each other chat its files: markroom skill, A board several chats post to)" : "")
      + ", then reply to and resolve each one when its change is made."];
    const body = [];
    for (const im of ims) {
      const list = notes.filter((m) => m.img === im.id), ov = ovs.includes(im);
      if (!list.length && !ov) continue;
      if (all || older) body.push("— " + tabTitle(im) + " (id " + im.id + ")" + by(im));
      if (ov) body.push("Whole " + (isVid(im) ? "video" : "image") + ": " + clip(overall.get(im.id) || "(attachments only)", 220) + picsNote(ovMeta.get(im.id)));
      for (const m of list) body.push("#" + m.n + (whereText(m) ? " at " + whereText(m) : "") + ": " + clip(m.text || "(no comment, marks only)", 180) + picsNote(m));
    }
    const LIMIT = 3900;                                          // a comment holds 4 KiB
    let kept = body.length;
    const build = (k) => out.concat(body.slice(0, k), k < body.length ? ["…and " + (body.length - k) + " more lines: read them from the board's database."] : [], tail).join("\n");
    while (kept > 0 && bytes(build(kept)) > LIMIT) kept--;
    return build(kept);
  }
  // "undeclared": the board was published without the comments capability (use("comments") gave null), so the page has
  // no way to send; a republish with the full capability set fixes it. Watching sessions are learned asynchronously, so a
  // "no_session" answer is checked once more before falling back to copying.
  async function sendState() {
    if (mode !== "db") return "off";
    if (commentsP) await commentsP;                              // its answer may still be on its way just after connecting
    if (!commentsNs || !("sendToClaude" in commentsNs)) return "undeclared";
    const ask = async () => { try { return await commentsNs.canSendToClaude(); } catch (_) { return "off"; } };
    let st = await ask();
    if (st === "no_session") { await sleep(1500); st = await ask(); }
    return st;
  }
  const NO_SEND = { writers_only: "Only editors of this board can send notes to Claude",
    no_session: "No Claude chat is watching this board right now (the chat that works on it may be closed, or was stopped)",
    undeclared: "This board was published without its Send to Claude setting (ask Claude to republish it with all its capabilities)",
    off: "Sending to Claude isn't available here" };
  sendBtn.addEventListener("click", async () => {
    if (tabPopFor === "send") { closeTabPop(); return; }
    const all = allScope(), { notes, ovs } = openSet(all), n = notes.length + ovs.length;
    if (!n || stillConnecting()) return;
    sendBtn.disabled = true; $("#sendLbl").textContent = "Checking…";
    const state = await sendState(), live = state === "available";
    renderSendBtn();
    if (live && (await commentsPerm()) === "denied") { askAllowComments(all); return; }   // a "no" given earlier: offer the way back first
    const what = n + " open " + (n > 1 ? "notes" : "note") + (all ? " on this board" : " in “" + tabName(groupOf(cur)) + "”");
    popDialog("send", live ? "Send notes to Claude?" : "Copy notes for Claude?",
      `<b>${live ? "Send " + esc(what) + " to Claude?" : "Copy " + esc(what) + " for Claude?"}</b>`
      + `<p>${live ? "Claude starts working on them, replies on each note and marks it done. This goes as one comment on the board."
        : esc(NO_SEND[state] || NO_SEND.off) + ", so the list will be copied for you to paste into your Claude chat."}</p>`,
      [{ act: "cancel", text: "Cancel" }, { act: "go", text: live ? "Send" : "Copy", primary: true, run: () => (live ? doSend(all) : copyForClaude(all, state)) }], sendBtn);
  });
  // What became of the last Send stays under the buttons (its message goes after a few seconds): one that went is kept in this
  // browser, so a reload still shows it; one that didn't shows until the next try or a reload.
  const SENT_KEY = LOCAL_KEY + ":sent";
  function showSent(rec, failed) {
    const el = $("#sentMsg"); el.hidden = RO || !(rec || failed); el.dataset.state = failed ? "failed" : "sent";
    if (failed) { el.textContent = failed; return; }
    if (!rec) return;
    const d = new Date(rec.at), today = d.toDateString() === new Date().toDateString();
    el.textContent = "Last sent to Claude " + (today ? "at " + d.toLocaleTimeString([], { timeStyle: "short" }) : dateText(rec.at)) + ": " + rec.n + (rec.n > 1 ? " notes" : " note");
  }
  try { showSent(JSON.parse(localStorage.getItem(SENT_KEY) || "null")); } catch (_) {}
  function copyForClaude(all, state) {
    showSent(null, "Not sent: the notes were copied instead. Paste them into your Claude chat.");
    copyText(sendText(all), "Copied for Claude. Paste it into your Claude chat.", (NO_SEND[state] || NO_SEND.off) + ". Paste this into your Claude chat:");
  }
  async function doSend(all) {
    const text = sendText(all), { notes, ovs } = openSet(all);
    sendBtn.disabled = true; $("#sendLbl").textContent = "Sending…";
    try {
      const anchor = await commentsNs.anchorFor(sendBtn);
      await commentsNs.sendToClaude({ anchor, text });
      const rec = { at: new Date().toISOString(), n: notes.length + ovs.length };
      try { localStorage.setItem(SENT_KEY, JSON.stringify(rec)); } catch (_) {}
      showSent(rec);
      toast("Sent to Claude. Its replies will show on each note.");
    } catch (e) {
      const code = e && e.code;
      showSent(null, "Not sent yet. Your notes are saved on the board.");
      // a dismissed prompt doesn't come back this page load, and "forbidden" is a standing no: offer the Permissions panel
      if (code === "consent_required" || code === "forbidden") askAllowComments(all);
      else if (code === "rate_limited") toast("Sent very recently. Wait a moment, then try again.");
      else if (code === "unavailable" || code === "upstream_error") toast("Couldn't send right now. Try again in a moment.");
      else copyForClaude(all, code === "claude_unavailable" ? "no_session" : "off");   // claude_unavailable, not_granted, …
    } finally { renderSendBtn(); }
  }
  // Send was refused because commenting isn't allowed (a "no" to the first prompt holds for this page load; one kept from an
  // earlier visit holds until it's lifted). The page's Permissions panel turns it back on without a reload; the notes are
  // already saved on the board either way. Sending needs a fresh press, so once it's on, Send asks for one more click.
  const permsNs = () => (window.claude && window.claude.use ? window.claude.use("permissions").catch(() => null) : Promise.resolve(null));
  async function commentsPerm() { const p = await permsNs(); return p ? p.state("comments").catch(() => "unavailable") : "unavailable"; }
  function askSendNow(all) {
    popDialog("send", "Send notes to Claude", `<b>Commenting is on</b><p>Press Send to post your notes to Claude.</p>`,
      [{ act: "cancel", text: "Cancel" }, { act: "go", text: "Send", primary: true, run: () => doSend(all) }], sendBtn);
  }
  function askAllowComments(all) {
    popDialog("allow", "Allow this board to comment for you", `<b>Allow this board to comment for you</b>`
      + `<p>Sending to Claude posts one comment as you, so the board needs your permission. Your notes are saved either way.</p>`,
      [{ act: "copy", text: "Copy instead", run: () => copyForClaude(all, "off") },
       { act: "allow", text: "Open permissions", primary: true, run: () => openPermissions(all) }], sendBtn);
  }
  async function openPermissions(all) {
    const perms = await permsNs();
    try { if (!perms) throw 0; await perms.manage(); }
    catch (_) { toast("Open this board's Permissions menu at the top of the page, allow comments, then press Send again."); return; }
    const st = await perms.state("comments").catch(() => "unavailable");
    if (st === "granted") askSendNow(all);
    else if (st === "prompt") toast("Commenting can be allowed again: press Send and choose Allow when asked.");
    else toast("Commenting is still off for this board. Allow it in the Permissions panel, then press Send again.");
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3400);
  }

