// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { shortcuts } from "./shortcuts.mjs";

// Shared by build_board.mjs and snapshot_board.mjs: one board image's entry in the page config, joining the page template
// from its parts, and filling it with the config, title and first picture.

export const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// One image or video as the page (and the `rounds` collection) reads it: id, label, src, w, h, then group, tab (the tab's
// name from this round on), name (its whole name, A19_r12), closes (storyboard tabs it closes), for, added and chat (the chat that posted it), and for a video type, poster, fps, dur, beats, wave, cuts. srcOf(im, "src" | "poster") gives each
// file as that copy serves it (a path in img/, an asset's /_blob/ url, an asset id, a data URI).
export function entryOf(im, srcOf) {
  return Object.assign({ id: im.id, label: im.label, src: srcOf(im, "src"), w: im.w, h: im.h },
    im.group ? { group: im.group } : {}, im.tab ? { tab: im.tab } : {}, im.name ? { name: im.name } : {}, im.closes ? { closes: im.closes } : {}, im.for ? { for: im.for } : {}, im.added ? { added: im.added } : {}, im.chat ? { chat: im.chat } : {},
    im.type === "video" ? { type: "video", poster: srcOf(im, "poster"), fps: im.fps, dur: im.dur, beats: im.beats || undefined, wave: im.wave || undefined, cuts: im.cuts && im.cuts.length ? im.cuts : undefined } : {});
}

// The page template: assets/board.html is its shell, and each line there that is /*PART <name>*/ (or <!--PART <name>-->)
// stands for assets/board/<name>, which goes in without its opening header. assets/board/MAP.md says what each part holds.
const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets");
export function boardTemplate() {
  const lf = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  return lf(path.join(ASSETS, "board.html")).replace(/^(?:\/\*|<!--)PART ([\w.-]+)(?:\*\/|-->)\n/gm, (_, name) => {
    const s = lf(path.join(ASSETS, "board", name)), m = /^(?:\/\* PART [\s\S]*?\*\/|<!-- PART [\s\S]*?-->)\n/.exec(s);
    if (!m) throw new Error(`assets/board/${name} has lost its opening header ("PART ${name} …").`);
    return s.slice(m[0].length);
  });
}

// an id in the artifact's asset store, as its uploads give them
export const ASSET_ID = /^[0-9a-f]{32}$/;

// The config goes in between /*CFG*/ and /*/CFG*/ (a function replacement, so `$&` or `$$` in a title stays as typed);
// firstSrc fills the first picture's src, or null drops the attribute (a saved copy has no file to point at).
// The licence keeps the credit on every board, so a template without it builds nothing.
export const CREDIT = '<p class="stack"><span class="nm">MarkRoom</span><span class="by">by Zoke</span></p>';
// The page is a whole document that begins with the doctype: the claude-artifacts server refuses a page that doesn't
// ("must be HTML ... ensure it begins with <!DOCTYPE html>"). Checked on the template and on every page built from it, so
// nothing that rewrites index.html (a rebuild, --append, --asset) can strip, move or repeat it.
export const DOCTYPE = "<!DOCTYPE html>";
export function checkDocument(html, what) {
  const n = (html.match(/<!doctype/gi) || []).length;
  if (!html.startsWith(DOCTYPE) || n !== 1 || !/<html[\s>]/i.test(html) || !/<\/head>\s*<body[\s>]/i.test(html) || !/<\/body>\s*<\/html>\s*$/i.test(html))
    throw new Error(`${what} must be a whole document: ${DOCTYPE} first (once), then <html>, <head>…</head>, <body>…</body></html>.`);
}
export function checkTemplate(html) {
  if (!html.includes(CREDIT) || !html.includes("Copyright 2026 Zoke"))
    throw new Error("The page template (assets/board.html, assets/board/markup.html) has lost its \"MarkRoom · by Zoke\" credit or its licence notice; the licence (see LICENSE) requires both.");
  checkDocument(html, "The page template (assets/board.html)");
}
// The lockup's font for "by Zoke" (Hubot Sans 400; the name is a shape in styles.css) ships in assets/fonts/ with its
// licence beside it, and goes into every built page as a data URI where the template has /*LOCKUP-FONTS*/: a published
// board is one page, and no font is offered as a loose file. Used for the lockup only; the system font is the fallback.
// The interface fonts go in the same way where the template has /*UI-FONTS*/: IBM Plex Sans and JetBrains Mono, each one
// latin variable file (weights 400-600 and 400-500 used) with its SIL OFL licence beside it.
const FONTS = path.join(ASSETS, "fonts");
const face = (family, weight, file) => `@font-face { font-family: "${family}"; font-weight: ${weight}; font-style: normal; font-display: block; `
  + `src: url(data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, file)).toString("base64")}) format("woff2"); }`;
let lockupFonts = null, uiFonts = null;
function lockupFontFaces() {
  return lockupFonts ??= face("MarkRoom Hubot Sans", 400, "HubotSans-400.woff2");
}
function uiFontFaces() {
  return uiFonts ??= face("IBM Plex Sans", "400 600", "IBMPlexSans.woff2") + "\n" + face("JetBrains Mono", "400 500", "JetBrainsMono.woff2");
}
// The keyboard shortcuts go into the config here, for a board and a saved copy alike (CFG.keys).
export function fillTemplate(html, cfg, { title, firstSrc }) {
  checkTemplate(html);
  const { keys, problems, yields } = shortcuts();
  for (const p of problems) console.warn("note, your own shortcuts: " + p + " (left out)");
  for (const y of yields) console.warn(`note, your own shortcuts: ${y.key} stays yours for ${y.own}; ${y.other}, which MarkRoom gives it to, goes without it`);
  cfg = Object.assign({}, cfg, { keys });
  html = html.replace("/*UI-FONTS*/", () => uiFontFaces());
  html = html.replace("/*LOCKUP-FONTS*/", () => lockupFontFaces());
  html = html.replace(/\/\*CFG\*\/[\s\S]*?\/\*\/CFG\*\//, () => "/*CFG*/" + JSON.stringify(cfg).replace(/</g, "\\u003c") + "/*/CFG*/");
  html = html.split("__TITLE__").join(escHtml(title));
  html = firstSrc == null ? html.split(' src="__FIRST_SRC__"').join("") : html.split("__FIRST_SRC__").join(escHtml(firstSrc));
  checkDocument(html, "The built page");
  return html;
}
