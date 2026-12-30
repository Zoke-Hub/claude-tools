// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// No open note is missed: build_board.mjs asks for what the chat read from the board (the `marks` and `overall` collections, saved
// to files) before it adds a round to a tab, and before the chat says every note is answered. The scripts can't read the
// board's database themselves, so they check that both were read, just now, and that every open note has its reply.
import fs from "fs";
import path from "path";

export const FRESH_MIN = 15;                     // minutes: the reviewer may have written since
const HOW = "ArtifactData list with out_dir, or the server's db_list with as_file, which saves a .txt";

// a file's JSON, or (the server's as_file) one JSON object a line
function parseDocs(text) {
  text = text.replace(/^\uFEFF/, "").trim(); if (!text) return [];
  try { const d = JSON.parse(text); return Array.isArray(d) ? d : d.documents || d.docs || [d]; }
  catch (e) { return text.split(/\r?\n/).filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l)).filter((d) => d.id != null); }
}
// one collection's documents from an export: a folder of JSON files, or one file with them all. "empty" says it was read and held nothing.
export function readExport(where, what) {
  if (!where) throw new Error(`the board's ${what} weren't given: read the "${what === "overall notes" ? "overall" : "marks"}" collection now (${HOW}).`);
  if (where === "empty") return [];
  if (!fs.existsSync(where)) throw new Error(`${where} isn't there. If the ${what} were read and there are none, pass the word empty.`);
  const files = [], walk = (f) => { if (fs.statSync(f).isDirectory()) for (const x of fs.readdirSync(f)) walk(path.join(f, x)); else if (/\.(json|jsonl|txt)$/i.test(f)) files.push(f); };
  walk(where);
  const docs = [];
  for (const f of files) {
    for (const it of parseDocs(fs.readFileSync(f, "utf8"))) if (it && typeof it === "object") {
      const b = it.data && typeof it.data === "object" ? it.data : it;
      docs.push(Object.assign({}, b, { id: it.id || it.doc_id || (it.path ? String(it.path).split("/").pop() : "") || path.basename(f).replace(/\.\w+$/, "") }));
    }
  }
  if (!docs.length) throw new Error(`${where} holds no notes. If the ${what} were read and there are none, pass the word empty.`);
  const old = (Date.now() - Math.max(...files.map((f) => fs.statSync(f).mtimeMs))) / 60000;
  if (old > FRESH_MIN) throw new Error(`the ${what} in ${where} were read ${Math.round(old)} minutes ago: read them again, something may have been written since.`);
  return docs;
}
const said = (d) => String(d.text || "").trim(), full = (d) => said(d) || (d.atts || []).length || (d.vids || []).length || (d.items || []).length || d.kind || typeof d.t === "number";
const state = (d) => (!d.reply ? "new" : d.edited ? "changed after your reply" : d.awaiting ? "waiting for the next round" : "replied, not acted on");

// the open notes on these files (all of them without `ids`): [{ id, img, n, overall, text, more, state, blocks }], overall notes first
export function openNotes(marks, overall, ids) {
  const has = (img) => !ids || ids.includes(img), row = (d, isOverall) => ({ id: d.id, img: isOverall ? d.img || d.id : d.img, n: d.n, overall: isOverall, text: said(d) || (d.items || []).filter((x) => x.label).map((x) => x.label).join(" / "),
    more: [(d.atts || []).length && (d.atts || []).length + " picture(s)", (d.vids || []).length && (d.vids || []).length + " video(s)"].filter(Boolean).join(", "), state: state(d) });
  const open = (d) => (d.status || "open") !== "done" && full(d);
  return [...overall.filter(open).map((d) => row(d, true)), ...marks.filter(open).map((d) => row(d, false)).sort((a, b) => (a.n || 0) - (b.n || 0))]
    .filter((x) => has(x.img)).map((x) => Object.assign(x, { blocks: x.state === "new" || x.state.startsWith("changed") }));
}
export const noteLine = (x, label) => `  - ${x.overall ? "OVERALL NOTE" : "#" + x.n} on ${label} (${x.state}; ${x.overall ? "overall" : "marks"}/${x.id}): ${x.text || "(no words)"}${x.more ? " [" + x.more + "]" : ""}`;
