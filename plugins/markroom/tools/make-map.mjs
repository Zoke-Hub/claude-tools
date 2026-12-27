#!/usr/bin/env node
// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Builds skills/markroom/assets/board/MAP.md, the map of the page's code: what each part holds (its header's Holds line, kept
// by hand), and what it needs from the other parts and gives them (read from the code, and written into its header too).
// Ends with an error where a part is over 800 lines, or, with --check, where a header or the map is out of date.
//
//   node tools/make-map.mjs [--check]
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "markroom", "assets"), dir = path.join(assets, "board");
const check = process.argv.includes("--check"), read = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
// Kept by hand: to change X, open Y.
const CHANGE = [
  ["how anything looks, or the layout in a small or short window", "styles.css"],
  ["a button, a box or a label on the page", "markup.html, then styles.css"],
  ["timecodes, zoom and pan limits, colours of marks", "core.js"],
  ["what opens when a file or version is picked, the kept place", "files.js; at the first load: start.js"],
  ["the tab row, the Version list, closed tabs, the small question boxes", "tabs.js"],
  ["how a mark is drawn", "marks.js; how one is made with the mouse: input.js"],
  ["what a new mark joins, Done, undo, the comment box", "notes.js"],
  ["pasted pictures and videos", "attachments.js"],
  ["a note's card in the list, the filters", "cards.js"],
  ["when notes save, the save message, the whole-file box", "saving.js"],
  ["what arrives from the board's database, new rounds", "live.js"],
  ["which key does what", "nothing here: references/shortcuts.md; what a shortcut does: input.js; how its keys are written on the page: keys.js"],
  ["a tool, the mouse on the picture", "input.js"],
  ["the words Claude gets from Send or Copy all notes", "send.js"],
  ["playing, the timeline, ranges, full screen", "video.js"],
];

const order = [...read(path.join(assets, "board.html")).matchAll(/^(?:\/\*|<!--)PART ([\w.-]+)(?:\*\/|-->)$/gm)].map((m) => m[1]);
const parts = order.map((name) => {
  const text = read(path.join(dir, name)), m = /^(\/\*|<!--) PART (.*)\n   Holds: (.*)\n   Needs: (.*)\n   Gives: (.*) (\*\/|-->)\n/.exec(text);
  if (!m) throw new Error(`${name}: its header must be the lines PART, Holds, Needs and Gives.`);
  const body = text.slice(m[0].length);
  // words outside comments; strings stay, since code sits in template strings
  const code = body.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[\s;{}(,])\/\/.*$/gm, "$1");
  const own = new Set();
  if (name.endsWith(".js")) {   // the names declared at the parts' own level (two spaces in), which every part shares
    for (const l of code.split("\n")) {
      let d = /^  (?:async )?function (\w+)/.exec(l); if (d) own.add(d[1]);
      d = /^  (?:const|let) (.*)$/.exec(l);
      if (d) { let depth = 0, plain = ""; for (const c of d[1]) { if ("([{".includes(c)) depth++; if (!depth) plain += c; if (")]}".includes(c)) depth--; }
        for (const n of plain.split(",")) { const k = /^\s*([A-Za-z_$][\w$]*)\s*(=(?![=>])|;|$)/.exec(n); if (k) own.add(k[1]); } }
    }
  }
  return { name, text, head: m[0], open: m[1], first: m[2], holds: m[3], close: m[6], body, own, words: new Set(code.match(/[A-Za-z_$][\w$]*/g)), lines: text.split("\n").length - 1 };
});
const js = parts.filter((p) => p.name.endsWith(".js"));
let bad = 0;
for (const p of parts) {
  p.needs = js.includes(p) ? js.filter((q) => q !== p && [...q.own].some((n) => p.words.has(n) && !p.own.has(n))).map((q) => q.name.slice(0, -3)) : [];
  p.gives = [...p.own].filter((n) => js.some((q) => q !== p && q.words.has(n) && !q.own.has(n)));
  const head = `${p.open} PART ${p.first}\n   Holds: ${p.holds}\n   Needs: ${p.needs.join(", ") || "-"}\n   Gives: ${p.gives.join(", ") || "-"} ${p.close}\n`;
  if (head !== p.head) { if (check) { console.error(`${p.name}: its Needs or Gives line is out of date`); bad = 1; } else fs.writeFileSync(path.join(dir, p.name), head + p.body); }
  if (p.lines > 800) { console.error(`${p.name}: ${p.lines} lines, over 800: split it`); bad = 1; }
}
const map = `# MarkRoom · map of the page's code

Built by \`tools/make-map.mjs\` from each part's header and code; don't edit by hand: run \`node tools/make-map.mjs\` after changing what a part holds, needs or gives.
\`../board.html\` is the page's shell. \`scripts/page.mjs\` (boardTemplate) puts the parts in, in the order below, each without its header; the JavaScript parts are pieces of one closed block, so they share their names.
All of it is tested together, on the built page: \`tests/board\`, \`tests/input\`, \`tests/send\` and \`tests/saved\`.

## To change X, open Y

${CHANGE.map(([x, y]) => `- ${x}: ${y}`).join("\n")}

## The parts, in order

| Part | Lines | Holds | Needs |
|---|---|---|---|
${parts.map((p) => `| ${p.name} | ${p.lines} | ${p.holds} | ${p.needs.join(", ") || "-"} |`).join("\n")}
`;
const mapFile = path.join(dir, "MAP.md");
if (check) { if (!fs.existsSync(mapFile) || read(mapFile) !== map) { console.error("MAP.md is out of date"); bad = 1; } } else fs.writeFileSync(mapFile, map);
console.log(bad ? "Fix the above (node tools/make-map.mjs rebuilds headers and map)." : `${parts.length} parts, map ${check ? "up to date" : "written"}`);
process.exit(bad);
