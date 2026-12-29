/* PART keys.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The keyboard shortcuts: which action a key press asks for, and how each action's keys are written on the page.
   Needs: core, tabs, cards, saving, input, video
   Gives: KEYS, keyIds, actionOf, keyShown, capText, capsOf, keysOf, keyHint, pairOf, paintHints */
  // CFG.keys: { action: [key ids] }, put in at the build by scripts/shortcuts.mjs from assets/shortcuts.json and the user's own
  // file. The shortcuts are free to change (LICENSE, section 9): change them there, not in this code.
  const KEYS = CFG.keys || {};
  const VIDEO_KEYS = new Set(["play", "frameBack", "frameForward", "secondBack", "secondForward", "range", "writeNote", "doubleSpeed", "cutPrev", "cutNext", "timelineIn", "timelineOut", "timelineWhole", "waveToggle"]);
  const KEY_NAMES = { " ": "space", arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", "=": "+", _: "-" };
  // The ids a key press can stand for, the closest first. A sign goes by itself, with or without Shift, since keyboards differ
  // in where it sits; for a letter or a named key Shift counts, and where no action has it with Shift, the plain key's does it.
  function keyIds(e) {
    const mods = (e.metaKey || e.ctrlKey ? "mod+" : "") + (e.altKey ? "alt+" : ""), low = e.key.toLowerCase(), k = KEY_NAMES[low] || low;
    const onKey = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || ""), code = onKey && (onKey[1] || onKey[2]).toLowerCase();
    const sh = e.shiftKey ? "shift+" : "", out = [];
    if ([...k].length === 1 && k === k.toUpperCase() && !/\d/.test(k)) { out.push(mods + k); if (sh && k === "/") out.push(mods + "?"); }
    else out.push(mods + sh + k);
    if (code && (sh || e.altKey)) out.push(mods + sh + code);     // Option turns a letter into another sign, and Shift a number
    if (sh) out.push(mods + k);
    return out;
  }
  function actionOf(e) {
    for (const id of keyIds(e)) for (const a of Object.keys(KEYS))
      if (KEYS[a].includes(id) && (VID() || !VIDEO_KEYS.has(a))) return a;
    return "";
  }
  const KEY_SHOWN = { left: "←", right: "→", up: "↑", down: "↓", "-": "−", "?": "Shift + /", pageup: "Page Up", pagedown: "Page Down" };
  const keyShown = (id) => {
    const m = /^(mod\+)?(alt\+)?(shift\+)?(.+)$/s.exec(id), k = KEY_SHOWN[m[4]] || m[4].charAt(0).toUpperCase() + m[4].slice(1);
    if (m[1] && !m[2] && !m[3]) return "⌘" + k + " / Ctrl+" + k;
    return (m[1] ? "⌘/Ctrl + " : "") + (m[2] ? "Alt/Option + " : "") + (m[3] ? "Shift + " : "") + k;
  };
  // a key as its cap shows it: "Shift ←"
  const IS_MAC = /Mac|iP(hone|ad)/.test(navigator.platform || "");
  const capText = (id) => { const m = /^(mod\+)?(alt\+)?(shift\+)?(.+)$/s.exec(id), k = m[4] === "?" ? "Shift /" : KEY_SHOWN[m[4]] || m[4].charAt(0).toUpperCase() + m[4].slice(1);
    return (m[1] ? (IS_MAC ? "⌘ " : "Ctrl ") : "") + (m[2] ? (IS_MAC ? "⌥ " : "Alt ") : "") + (m[3] ? "Shift " : "") + k; };
  const capsOf = (a) => (KEYS[a] || []).slice(0, 1).map((k) => `<kbd>${esc(capText(k))}</kbd>`).join("");
  const keysOf = (a) => (KEYS[a] || []).map(keyShown).join(" or ");
  const keyHint = (a) => (keysOf(a) ? " (" + keysOf(a) + ")" : "");
  // two opposite actions in one: "Alt/Option + ← / →" ("" where either has no key)
  function pairOf(a, z) {
    const [x, y] = [a, z].map((k) => (KEYS[k] || []).length && keyShown(KEYS[k][0]));
    if (!x || !y) return "";
    const cut = x.lastIndexOf("+ ") + 1;
    return x + " / " + (cut && y.slice(0, cut) === x.slice(0, cut) ? y.slice(cut).trim() : y);
  }
  const ariaKeys = (l) => l.flatMap((a) => KEYS[a] || []).map((id) => id.replace(/^mod\+/, "control+").replace(/(^|\+)(.)/g, (_, p, c) => p + c.toUpperCase())).join(" ");
  // markup.html writes {action} where that action's keys go, and data-keys="<action>" where its cap goes; written again when
  // the shortcuts window changes them
  const HINTS = [...document.querySelectorAll("[title*='{']")].map((el) => [el, el.title]);
  function paintHints() {
    for (const [el, t] of HINTS) { el.title = t.replace(/\{(\w+)\}/g, (_, a) => keyHint(a)); delete el.dataset.tip; }
    for (const el of document.querySelectorAll("[data-keys]")) el.innerHTML = capsOf(el.dataset.keys);
    const hold = keysOf("hideHold"), flip = keysOf("hideToggle"), ways = [hold && "Hold " + hold + " to hide them while held", flip && flip + " switches hiding on or off"].filter(Boolean);
    $("#hide").title = "Hide marks to see the image clean" + (ways.length ? ". " + ways.join("; ") : "");
    $("#hide").setAttribute("aria-keyshortcuts", ariaKeys(["hideHold", "hideToggle"]));
    $("#vspeedSel").setAttribute("aria-keyshortcuts", ariaKeys(["doubleSpeed"]));
    $("#vspeed").title = "Speed" + (keysOf("doubleSpeed") ? " (" + keysOf("doubleSpeed") + " toggles 2×)" : "");
    const rounds = pairOf("versionNewer", "versionOlder");
    $("#versBtn").title = "Rounds" + (rounds ? ". " + rounds + " opens the newer or older one" : "");
    if (started) { pickColor(color); tabRow.dataset.sig = ""; renderAll(); }
  }
  paintHints();
