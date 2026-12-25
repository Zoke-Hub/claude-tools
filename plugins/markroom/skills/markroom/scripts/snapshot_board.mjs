#!/usr/bin/env node
// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Save a MarkRoom board as ONE self-contained, read-only HTML file: the images (embedded), every mark and every note,
// frozen as they are now. Open it in any browser, offline, any time; nothing in it can change.
//
//   node snapshot_board.mjs --board <board dir> --marks <ArtifactData out_dir or marks.json> [--overall <dir|json>]
//                           [--assets <dir>] --out <file.html>
//
// --overall takes the ArtifactData output for the `overall` collection. --assets is a folder with the pictures and videos
// attached to notes, each fetched from the board and named by its asset id (<id>.png, <id>.mp4): they go into the copy.
// Any that is missing is named, since the copy can only show it while it can reach the board. Takes notes with several marks (`items`) and
// the older one-mark docs, including the first board's field names (comment, no img).
import fs from "fs";
import path from "path";
import { boardTemplate, entryOf, fillTemplate } from "./page.mjs";

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith("--")) opt[args[i].slice(2)] = args[++i];
if (!opt.board || !opt.marks || !opt.out) { console.error("usage: node snapshot_board.mjs --board <dir> --marks <dir|json> [--overall <dir|json>] [--assets <dir>] --out <file.html>"); process.exit(1); }

const boardDir = opt.board.endsWith(".json") ? path.dirname(opt.board) : opt.board;
const board = JSON.parse(fs.readFileSync(path.join(boardDir, "board.json"), "utf8"));
const first = board.images[0].id;

function readDocs(p) {
  const files = fs.statSync(p).isDirectory()
    ? fs.readdirSync(p, { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => path.join(p, f))
    : [p];
  const out = [];
  for (const f of files) {
    const d = JSON.parse(fs.readFileSync(f, "utf8"));
    const items = Array.isArray(d) ? d : d.documents || [d];
    for (const it of items) {
      const body = it && typeof it === "object" && it.data && typeof it.data === "object" ? it.data : it;
      out.push({ id: (it && it.id) || path.basename(f, ".json"), file: f, body });
    }
  }
  return out;
}

const marks = readDocs(opt.marks)
  .filter((d) => d.body && (Array.isArray(d.body.items) || d.body.kind || typeof d.body.t === "number") && path.basename(path.dirname(d.file)) !== "overall")
  .map(({ id, body }) => Object.assign({}, body, { id, img: body.img || first, text: body.text ?? body.comment ?? "", status: body.status || "open" }))
  .sort((a, b) => (a.n || 0) - (b.n || 0));

const overall = {};
const ids = (v) => (Array.isArray(v) ? v.filter((x) => /^[0-9a-f]{32}$/.test(x)) : []);
if (opt.overall) for (const { id, body } of readDocs(opt.overall)) if (body && (typeof body.text === "string" || ids(body.atts).length || ids(body.vids).length))
  overall[body.img || id] = { text: body.text || "", status: body.status || "open", reply: body.reply || "", atts: ids(body.atts), vids: ids(body.vids) };

const mime = (f) => ({ ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm" }[path.extname(f).toLowerCase()] || "application/octet-stream");
const dataUri = (rel) => { const file = path.resolve(boardDir, rel); return `data:${mime(file)};base64,` + fs.readFileSync(file).toString("base64"); };
// every file embedded; `added` stays out (it only drives a published board's new-round behaviour)
const images = board.images.map((im) => { const { added, ...e } = entryOf(im, (x, k) => (x[k] ? dataUri(x[k]) : undefined)); return e; });

// the pictures and videos attached to notes and whole-file boxes
const wanted = [...new Set([...marks, ...Object.values(overall)].flatMap((m) => [...ids(m.atts), ...ids(m.vids)]))], assets = {};
const have = opt.assets ? fs.readdirSync(opt.assets) : [];
for (const id of wanted) { const f = have.find((n) => n.startsWith(id + ".")); if (f) assets[id] = dataUri(path.resolve(opt.assets, f)); }
const missing = wanted.filter((id) => !assets[id]);

const savedAt = new Date().toISOString();
const cfg = { title: board.title, key: (board.key || "board") + "-snapshot", images, snapshot: { savedAt, marks, overall, assets } };
let html = fillTemplate(boardTemplate(), cfg,
  { title: board.title + " · saved copy", firstSrc: null });   // the chip says "Saved copy · <date>" too
// the page is already a whole document (doctype, head, body); a standalone copy adds only what the publish skeleton's
// own style gave the published board
html = html.replace("</head>", () => "<style>:root{color-scheme:light dark}img{max-width:100%}</style>\n</head>");
fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
fs.writeFileSync(opt.out, html);
console.log(`Saved copy: ${opt.out} · ${marks.length} note${marks.length === 1 ? "" : "s"} · ${(fs.statSync(opt.out).size / 1048576).toFixed(1)} MB`);
if (missing.length) console.warn(`note: ${missing.length} picture${missing.length === 1 ? "" : "s"} or video${missing.length === 1 ? "" : "s"} in the notes ${missing.length === 1 ? "is" : "are"} not in the copy. Fetch each from the board (the Artifact tool: read, path = the id; claude-artifacts: read_asset), save it as <id>.<ext> in one folder, and run again with --assets <that folder>: ${missing.join(", ")}`);
