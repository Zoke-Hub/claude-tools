// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The board scripts: page.mjs (filling the template) and build_board.mjs (a board built, extended and refreshed).
//   node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { execFileSync } from "child_process";
import path from "path";
import { SKILL, BUILD, build, makeBoard, png, tmpDir } from "./helpers.mjs";
import { fillTemplate, checkDocument, CREDIT } from "../skills/markroom/scripts/page.mjs";

const TEMPLATE = fs.readFileSync(path.join(SKILL, "assets", "board.html"), "utf8");
const cfgOf = (html) => JSON.parse(/\/\*CFG\*\/([\s\S]*?)\/\*\/CFG\*\//.exec(html)[1]);

test("the template carries the credit and is a whole document", () => {
  assert.ok(TEMPLATE.includes(CREDIT));
  assert.doesNotThrow(() => checkDocument(TEMPLATE, "template"));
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

test("render_marks lists a note's pictures and videos, each with its link", (t) => {
  const py = process.platform === "win32" ? "python" : "python3";
  const code = `import sys; sys.path.insert(0, sys.argv[1]); from render_marks import pics_line
print(pics_line({"atts": ["a" * 32], "vids": ["b" * 32, "not an id"]}))`;
  let out;
  try { out = execFileSync(py, ["-c", code, path.join(SKILL, "scripts")], { encoding: "utf8" }); }
  catch (e) { if (/No module named 'PIL'|not found|ENOENT/.test(String(e.stderr || e.message))) return t.skip("no Python with Pillow"); throw e; }
  assert.match(out, /pictures pasted with the note.*`a{32}` \(\/_blob\/a{32}\)/);
  assert.match(out, /videos pasted with the note.*`b{32}` \(\/_blob\/b{32}\)/);
  assert.ok(!out.includes("not an id"));
});
