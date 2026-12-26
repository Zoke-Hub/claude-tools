// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The board scripts: page.mjs (filling the template) and build_board.mjs (a board built, extended and refreshed).
//   node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { execFileSync, spawnSync } from "child_process";
import path from "path";
import { SKILL, BUILD, build, makeBoard, png, tmpDir } from "./helpers.mjs";
import { boardTemplate, fillTemplate, checkDocument, CREDIT } from "../skills/markroom/scripts/page.mjs";

const TEMPLATE = boardTemplate();
const cfgOf = (html) => JSON.parse(/\/\*CFG\*\/([\s\S]*?)\/\*\/CFG\*\//.exec(html)[1]);

test("the template carries the credit and is a whole document", () => {
  assert.ok(TEMPLATE.includes(CREDIT));
  assert.doesNotThrow(() => checkDocument(TEMPLATE, "template"));
});

test("the name is a drawn shape: no font file or font face of it ships", () => {
  assert.ok(!fs.readdirSync(path.join(SKILL, "assets", "fonts")).some((f) => /bespoke/i.test(f)));
  const html = fillTemplate(TEMPLATE, { title: "x", key: "k", images: [] }, { title: "x", firstSrc: null });
  assert.ok(!/font-family:\s*"?[^";]*bespoke/i.test(html));
  assert.match(html, /\.brand \.nm \{[^}]*data:image\/svg\+xml/);
});

test("the template's own config holds only fields the page reads", () => {
  const cfg = cfgOf(TEMPLATE);
  assert.deepEqual(Object.keys(cfg).sort(), ["images", "key", "title"]);
});

test("fillTemplate keeps $& in a title as typed and escapes < in the config", () => {
  const html = fillTemplate(TEMPLATE, { title: "A $& </script> B", key: "k", images: [] }, { title: "A $& B", firstSrc: null });
  assert.ok(html.includes("A $&amp; B"));
  assert.equal(cfgOf(html).title, "A $& </script> B");
  assert.ok(!/\/\*CFG\*\/([\s\S]*?)\/\*\/CFG\*\//.exec(html)[1].includes("</script>"));
});

test("fillTemplate refuses a template without the credit", () => {
  assert.throws(() => fillTemplate(TEMPLATE.replace(CREDIT, ""), { images: [] }, { title: "x", firstSrc: null }), /credit/);
});

test("--help prints the usage lines in order: every file spec belongs to the first usage line", () => {
  const out = build(["--help"], tmpDir("home"));
  const lines = out.split("\n");
  const first = lines.findIndex((l) => l.includes("--out <board dir> --title"));
  assert.ok(first >= 0, out);
  assert.match(lines[first + 1], /<image\|video>\[=<label>\]/, "the file spec continues the first usage line");
});

test("a board is built: page, images and board.json; a second run without --append on a published board is refused", () => {
  const { board, home } = makeBoard({ "Frame One": [40, 30], "Frame Two": [50, 20] });
  const b = JSON.parse(fs.readFileSync(path.join(board, "board.json"), "utf8"));
  assert.deepEqual(b.images.map((im) => [im.id, im.w, im.h]), [["frame-one", 40, 30], ["frame-two", 50, 20]]);
  const html = fs.readFileSync(path.join(board, "index.html"), "utf8");
  assert.doesNotThrow(() => checkDocument(html, "page"));
  assert.equal(cfgOf(html).images.length, 2);
  assert.ok(!("subtitle" in cfgOf(html)));
  b.url = "https://claude.ai/artifact/x"; fs.writeFileSync(path.join(board, "board.json"), JSON.stringify(b));
  const f = path.join(board, "..", "src", "Frame One.png");
  assert.throws(() => build(["--out", board, "--title", "Again", f], home), /already belongs/);
});

test("--append adds a round to a group and keeps the board; an append without files refreshes the page", () => {
  const { board, home, dir } = makeBoard({ "Shot r01": [40, 30] }, ["--group", "Shot"]);
  const f = path.join(dir, "src", "Shot r02.png"); fs.writeFileSync(f, png(40, 30));
  build(["--append", "--out", board, "--group", "Shot", f], home);
  let b = JSON.parse(fs.readFileSync(path.join(board, "board.json"), "utf8"));
  assert.deepEqual(b.images.map((im) => [im.id, im.group]), [["shot-r01", "Shot"], ["shot-r02", "Shot"]]);
  fs.writeFileSync(path.join(board, "index.html"), "stale");
  build(["--append", "--out", board], home);
  assert.equal(cfgOf(fs.readFileSync(path.join(board, "index.html"), "utf8")).newest, "shot-r02");
  b = JSON.parse(fs.readFileSync(path.join(board, "board.json"), "utf8"));
  assert.equal(b.images.length, 2);
});

test("the board is recorded in the home's registry, never elsewhere", () => {
  const { board, home } = makeBoard({ One: [10, 10] });
  const reg = JSON.parse(fs.readFileSync(path.join(home, ".claude", "markroom", "boards.json"), "utf8"));
  assert.ok(Object.keys(reg.boards).some((d) => path.resolve(d) === path.resolve(board)));
});

test("the build script file exists where the skill says", () => assert.ok(fs.existsSync(BUILD)));

// runs Python beside render_marks.py; null when no Python with Pillow is found (the test is skipped)
function renderPy(t, code) {
  try { return execFileSync(process.platform === "win32" ? "python" : "python3", ["-B", "-c", `import sys; sys.path.insert(0, sys.argv[1])\n` + code, path.join(SKILL, "scripts")], { encoding: "utf8" }); }
  catch (e) { if (/No module named 'PIL'|Pillow is missing|not found|ENOENT/.test(String(e.stderr || e.message))) { t.skip("no Python with Pillow"); return null; } throw e; }
}

test("render_marks lists a note's pictures and videos, each with its link", (t) => {
  const out = renderPy(t, `from render_marks import pics_line
print(pics_line({"atts": ["a" * 32], "vids": ["b" * 32, "not an id"]}))`);
  if (out == null) return;
  assert.match(out, /pictures pasted with the note.*`a{32}` \(\/_blob\/a{32}\)/);
  assert.match(out, /videos pasted with the note.*`b{32}` \(\/_blob\/b{32}\)/);
  assert.ok(!out.includes("not an id"));
});

// ---------- found on the full test of 2026-12-26 ----------
test("the first publish lists every file on the board, also one an earlier run added; once published, only the new ones", () => {
  const { dir, board, home } = makeBoard({ One: [40, 30] });
  const two = path.join(dir, "src", "Two.png"); fs.writeFileSync(two, png(20, 20));
  const first = build(["--append", "--out", board, two], home);
  assert.match(first, /img\/one\.png/); assert.match(first, /img\/two\.png/);
  const f = path.join(board, "board.json"), b = JSON.parse(fs.readFileSync(f, "utf8"));
  b.url = "https://claude.ai/artifact/x"; fs.writeFileSync(f, JSON.stringify(b));
  const three = path.join(dir, "src", "Three.png"); fs.writeFileSync(three, png(20, 20));
  const later = build(["--append", "--out", board, three], home);
  assert.match(later, /img\/three\.png/); assert.doesNotMatch(later, /img\/two\.png/);
  build(["--out", board, "--published"], home);
  for (const name of ["Four", "Five"]) { const g = path.join(dir, "src", name + ".png"); fs.writeFileSync(g, png(20, 20)); build(["--append", "--out", board, g], home); }
  const both = build(["--append", "--out", board], home);
  assert.match(both, /img\/four\.png/); assert.match(both, /img\/five\.png/); assert.doesNotMatch(both, /img\/three\.png/);
});

test("render_marks counts frames in whole numbers a second, as the page does", (t) => {
  const out = renderPy(t, `from render_marks import tc
print(tc(2.002, 29.97), tc(2.002, 23.976), tc(61.04, 25), tc(0, 0.4))`);
  if (out != null) assert.equal(out.trim(), "00:02:00 00:02:00 01:01:01 00:00:00");
});

test("the page's parts all go in, once each and without their headers, and the map of them is up to date", () => {
  const dir = path.join(SKILL, "assets", "board"), files = fs.readdirSync(dir).filter((f) => f !== "MAP.md").sort();
  const named = [...fs.readFileSync(path.join(SKILL, "assets", "board.html"), "utf8").matchAll(/PART ([\w.-]+)(?:\*\/|-->)/g)].map((m) => m[1]);
  assert.deepEqual([...named].sort(), files, "the shell names every part, and only those");
  assert.doesNotMatch(TEMPLATE, /PART [\w-]+\.(js|css|html)/, "no header or unfilled line is left in the page");
  const map = spawnSync(process.execPath, [path.join(SKILL, "..", "..", "tools", "make-map.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(map.status, 0, map.stderr);
});

test("--find leaves out trial boards in the temp folder that were never published", () => {
  const { board, home } = makeBoard({ One: [10, 10] }), find = () => build(["--find", "--project", process.cwd()], home);
  const f = path.join(board, "board.json"), b = JSON.parse(fs.readFileSync(f, "utf8")); b.project = process.cwd();
  fs.writeFileSync(f, JSON.stringify(b)); assert.match(find(), /No boards in this project/);
  b.url = "https://claude.ai/artifact/x"; fs.writeFileSync(f, JSON.stringify(b)); assert.match(find(), /Test MarkRoom · https/);
});
