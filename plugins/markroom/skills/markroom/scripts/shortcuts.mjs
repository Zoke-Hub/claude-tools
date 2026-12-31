#!/usr/bin/env node
// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: the shortcuts themselves are free to change on any computer (LICENSE, section 9): use this script when the user asks.
//
// The board's keyboard shortcuts: lists them, and changes them for this computer.
//   node shortcuts.mjs                                   every action, its keys, and which are the user's own
//   node shortcuts.mjs --set frameBack=Left,Z [--set …]  gives an action these keys, in place of the ones it had (none: --set fill=)
//   node shortcuts.mjs --reset frameBack [--reset …]     back to the keys MarkRoom comes with; --reset all for every action
//
// The keys MarkRoom comes with are in assets/shortcuts.json. The user's own are in ~/.claude/markroom/shortcuts.json, which holds
// only the actions they changed and which an update never touches. Both go into every page built after that (page.mjs).
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const DEFAULTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "shortcuts.json");
export const ownFile = () => path.join(os.homedir(), ".claude", "markroom", "shortcuts.json");

// action: [what it does, where it works]. Two actions may share a key only when one works on image tabs and the other on video tabs.
export const ACTIONS = {
  move: ["Move tool", "any"], marker: ["Marker tool", "any"], arrow: ["Arrow tool", "any"], box: ["Box tool", "any"],
  draw: ["Draw tool", "any"], text: ["Text tool", "any"],
  red: ["Red", "any"], blue: ["Blue", "any"], green: ["Green", "any"], black: ["Black", "any"],
  undo: ["Undo", "any"], delete: ["Delete the picked mark or note", "any"],
  hide: ["Hide the marks: a tap switches, a hold only while held", "any"],
  zoomIn: ["Zoom in", "any"], zoomOut: ["Zoom out", "any"], fit: ["Fit the whole image", "any"], fill: ["Fill the viewer", "any"],
  actualSize: ["Actual pixels (1:1)", "any"], fullScreen: ["Full screen", "any"],
  tabLeft: ["Open the tab to the left", "any"], tabRight: ["Open the tab to the right", "any"],
  tabMoveLeft: ["Move the open tab left", "any"], tabMoveRight: ["Move the open tab right", "any"],
  versionNewer: ["Newer version", "any"], versionOlder: ["Older version", "any"],
  play: ["Play or pause", "video"], frameBack: ["Back one frame", "video"], frameForward: ["Forward one frame", "video"],
  secondBack: ["Back one second", "video"], secondForward: ["Forward one second", "video"],
  range: ["Start a range", "video"], writeNote: ["Write the note", "video"], doubleSpeed: ["2× speed while it plays, and back", "video"],
  cutPrev: ["Previous cut", "video"], cutNext: ["Next cut", "video"],
  timelineIn: ["Zoom in on the timeline", "video"], timelineOut: ["Zoom out on the timeline", "video"], timelineWhole: ["The whole video on the timeline, and back", "video"],
  waveToggle: ["Sound wave on or off", "video"],
  mute: ["Mute the sound", "video"],
  compare: ["Compare with the round before", "any"], guides: ["Guides on or off", "any"], lastMarks: ["The last round's notes on or off", "any"],
  copyFrame: ["Copy the image or frame", "any"], saveFrame: ["Save the image or frame", "any"], previewFull: ["The preview alone, full screen", "any"],
};

const MODS = { shift: "shift", alt: "alt", option: "alt", opt: "alt", mod: "mod", ctrl: "mod", control: "mod", cmd: "mod", command: "mod", meta: "mod", "⌘": "mod" };
const NAMED = { arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", "←": "left", "→": "right", "↑": "up", "↓": "down",
  spacebar: "space", del: "delete", backspace: "delete", plus: "+", minus: "-", comma: ",", slash: "/", period: ".", dot: "." };
const WORDS = new Set(["left", "right", "up", "down", "space", "delete", "home", "end", "pageup", "pagedown", ...Array.from({ length: 12 }, (_, i) => "f" + (i + 1))]);
const FIXED = new Set(["enter", "return", "escape", "esc", "tab"]);
const SHIFTED = { "/": "?", "=": "+", "-": "_", ";": ":", "'": '"', ",": "<", ".": ">", "[": "{", "]": "}", "\\": "|", "`": "~" };
const BROWSER = new Set(["w", "t", "n", "q", "r", "l"]);

// "Shift + Z" -> "shift+z", the form the page compares a key press with; an Error says what is wrong with it. A sign goes by the
// sign itself, however it is typed ("Shift+/" is "?"), and + and - also cover = and _, the same keys without or with Shift.
export function keyId(spec) {
  let s = String(spec).trim(), m;
  const mods = new Set();
  while ((m = /^([a-z]+|⌘)\s*\+\s*(?=\S)/i.exec(s)) && MODS[m[1].toLowerCase()]) { mods.add(MODS[m[1].toLowerCase()]); s = s.slice(m[0].length); }
  let k = s.toLowerCase(); k = NAMED[k] || k;
  if (FIXED.has(k)) throw new Error(`${spec}: Enter, Escape and Tab keep their own jobs`);
  if (!WORDS.has(k) && [...k].length !== 1) throw new Error(`${spec || "(empty)"}: not a key (a letter, a number, a sign, Left, Right, Up, Down, Space, Delete, Backspace, Home, End, PageUp, PageDown or F1 to F12, with Shift+, Alt+ or Mod+ before it)`);
  if ([...k].length === 1 && k === k.toUpperCase() && !/\d/.test(k)) {
    if (mods.has("shift") && SHIFTED[k]) k = SHIFTED[k];
    mods.delete("shift");
    k = { "=": "+", _: "-" }[k] || k;
  }
  if (mods.has("mod") && BROWSER.has(k)) throw new Error(`${spec}: the browser keeps this one for itself`);
  return ["mod", "alt", "shift"].filter((x) => mods.has(x)).map((x) => x + "+").join("") + k;
}

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
const meet = (a, b) => a === "any" || b === "any" || a === b;

// The keys in force: the user's own over MarkRoom's, as { action: [key ids] }. An entry of theirs that can't work (an unknown
// action or key, or a key another entry of theirs has) is left out, that action keeps MarkRoom's keys, and `problems` says so in
// words. A key of theirs that MarkRoom gives another action (a new one, after an update) stays theirs: `yields` lists each as
// { own, other, key }, the other action going without it.
const GONE = new Set(["imageTabLeft", "imageTabRight", "hideHold", "hideToggle"]);        // actions that are no more: an old file's entries for them are passed over
export function shortcuts(own) {
  const base = read(DEFAULTS), problems = [], yields = [], mine = {}, ids = {};
  if (own === undefined) {
    try { own = fs.existsSync(ownFile()) ? read(ownFile()) : {}; } catch (e) { own = {}; problems.push(`${ownFile()} can't be read (${e.message}), so MarkRoom's own are used`); }
  }
  if (!own || typeof own !== "object" || Array.isArray(own)) own = {};
  if (!own.hide && (own.hideHold || own.hideToggle)) own = Object.assign({}, own, { hide: own.hideHold || own.hideToggle });      // two keys became one
  for (const a of Object.keys(ACTIONS)) ids[a] = base[a].map(keyId);
  for (const [a, v] of Object.entries(own)) {
    if (a === "about" || GONE.has(a)) continue;
    if (!Object.hasOwn(ACTIONS, a)) { problems.push(`${a}: no such action`); continue; }
    try {
      const l = [...new Set((Array.isArray(v) ? v : [v]).map(keyId))];
      if (a !== "play" && l.includes("space")) throw new Error("Space plays, and pans the picture while held: only play can have it");
      mine[a] = l;
    } catch (e) { problems.push(`${a}: ${e.message}`); }
  }
  for (;;) {
    const now = Object.assign({}, ids, mine), names = Object.keys(ACTIONS);
    let clash = null;
    for (let i = 0; i < names.length && !clash; i++) for (let j = i + 1; j < names.length && !clash; j++)
      if (meet(ACTIONS[names[i]][1], ACTIONS[names[j]][1])) { const k = now[names[i]].find((x) => now[names[j]].includes(x)); if (k) clash = [names[i], names[j], k]; }
    if (!clash) return { keys: now, own: Object.keys(mine), problems, yields };
    const [a, b, k] = clash;
    if (!mine[a] !== !mine[b]) { const [mineA, other] = mine[a] ? [a, b] : [b, a]; ids[other] = ids[other].filter((x) => x !== k); yields.push({ own: mineA, other, key: k }); continue; }
    const out = mine[b] ? b : a;
    problems.push(`${out}: ${k} already belongs to ${out === a ? b : a} (${ACTIONS[out === a ? b : a][0]}); give that one another key too`);
    delete mine[out];
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), set = new Set(), fail = (t) => { console.error(t); process.exit(1); };
  if (args.length) {
    let own = {};
    if (fs.existsSync(ownFile())) try { own = read(ownFile()); } catch (e) { fail(`${ownFile()} can't be read (${e.message}): put it right first, nothing was changed.`); }
    const before = new Set(shortcuts(own).problems);            // what was wrong already doesn't stop a change to another action
    for (let i = 0; i < args.length; i += 2) {
      const [flag, val] = [args[i], args[i + 1]], m = /^(\w+)=(.*)$/s.exec(val || "");
      if (flag === "--set" && m) { if (!Object.hasOwn(ACTIONS, m[1])) fail(`${m[1]}: no such action. Run without arguments for the list.`); set.add(m[1]); own[m[1]] = m[2].split(",").map((s) => s.trim()).filter(Boolean); }
      else if (flag === "--reset" && val === "all") own = {};
      else if (flag === "--reset" && (Object.hasOwn(ACTIONS, val || "") || GONE.has(val))) delete own[val];
      else fail("Use --set <action>=<key>[,<key>…] or --reset <action>|all. Run without arguments for the list.");
    }
    for (const a of GONE) delete own[a];
    const now = shortcuts(own), problems = now.problems.filter((p) => !before.has(p) || set.has(p.split(":")[0]))
      .concat(now.yields.filter((y) => set.has(y.own)).map((y) => `${y.own}: ${y.key} already belongs to ${y.other} (${ACTIONS[y.other][0]}); give that one another key too`));
    if (problems.length) fail("Nothing was changed:\n  " + problems.join("\n  "));
    fs.mkdirSync(path.dirname(ownFile()), { recursive: true });
    fs.writeFileSync(ownFile(), JSON.stringify(own, null, 2) + "\n");
    console.log(`Saved in ${ownFile()}. Pages built from now on have it; a published board gets it at its next republish.\n`);
  }
  const { keys, own, problems, yields } = shortcuts();
  const shown = (id) => id.replace(/\?$/, "shift+/").replace(/(^|\+)([a-z])/g, (_, p, c) => p + c.toUpperCase());
  for (const [a, [what, where]] of Object.entries(ACTIONS)) console.log(`${a.padEnd(14)} ${(keys[a].map(shown).join(", ") || "(none)").padEnd(22)} ${what}${where === "any" ? "" : `, ${where} tabs`}${own.includes(a) ? " · yours" : ""}`);
  for (const y of yields) console.log(`\n${y.other}: MarkRoom gives it ${shown(y.key)}, which is yours for ${y.own}, so it goes without`);
  if (problems.length) console.log("\nLeft out of your own shortcuts:\n  " + problems.join("\n  "));
}
