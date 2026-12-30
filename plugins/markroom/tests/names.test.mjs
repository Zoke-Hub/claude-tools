// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// An animation's names (A19_r12: its tab, its round, a second version, older boards) and the check that no open note is missed.
//   node --test tests/names.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { BROWSER, BUILD, CONNECTED, build, mockPage, openBrowser, png, tmpDir } from "./helpers.mjs";
import { nameRound, nextName, parseName } from "../skills/markroom/scripts/names.mjs";

const skip = !BROWSER ? "no Edge or Chrome found" : false;
let clock = 0;
// posts a file on a list of rounds, as the build does
const post = (images, file, kind, sameTab) => { const r = nameRound(images, file + ".png", kind, sameTab); images.push(Object.assign({ id: file.toLowerCase(), added: new Date(2026, 0, 1, 0, 0, clock++).toISOString() }, r)); return r; };
const see = (r) => [r.tab, r.label, r.group, r.closes || null];

test("a file's name is read: the animation, its version, the round", () => {
  assert.deepEqual(parseName("/x/A19_r12.mp4"), { full: "A19", base: "A19", ver: 1, n: 12, name: "A19_r12" });
  assert.deepEqual(parseName("A19v2_r01.png"), { full: "A19v2", base: "A19", ver: 2, n: 1, name: "A19v2_r01" });
  for (const no of ["r311_a19.mp4", "A19.mp4", "A19_v2.mp4", "A19_r12_mask.mp4"]) assert.equal(parseName(no), null, no);
});

test("storyboard to animation in one tab, a storyboard made again in its own, closed by the next render", () => {
  const l = [];
  assert.deepEqual(see(post(l, "A19_r01", "storyboard")), ["A19 Storyboard", "r01", "A19", null]);
  assert.deepEqual(see(post(l, "A19_r02", "animation")), ["A19 Animation", "r02", "A19", null], "the same tab, renamed");
  assert.deepEqual(see(post(l, "A19_r03", "storyboard")), ["A19 Storyboard", "r03", "A19 Storyboard", null], "its own tab");
  assert.equal(l[2].for, "A19");
  assert.deepEqual(see(post(l, "A19_r04", "storyboard")), ["A19 Storyboard", "r04", "A19 Storyboard", null]);
  assert.deepEqual(see(post(l, "A19_r05", "animation")), ["A19 Animation", "r05", "A19", ["A19 Storyboard"]]);
  assert.throws(() => nameRound(l, "A19_r05.mp4", "animation"), /A19_r06/); assert.throws(() => nameRound(l, "A19_final.mp4", "animation"), /A19_r12/);
});

test("an animation is never given a second tab beside its storyboard's: --group is refused, --as goes in that tab and renames it", () => {
  const dir = tmpDir("onetab"), home = tmpDir("onetabh"), B = path.join(dir, "board"), f = (n) => { const x = path.join(dir, n + ".png"); fs.writeFileSync(x, png(64, 36, [90, 90, 90])); return x; };
  build(["--out", B, "--title", "T", "--group", "Storyboard · A26", f("frames") + "=r01"], home); const images = () => JSON.parse(fs.readFileSync(path.join(B, "board.json"), "utf8")).images;
  const no = run(home, "--out", B, "--append", "--group", "Animation · A26", f("film") + "=r02"); assert.equal(no.status, 1); assert.match(no.stderr, /goes in that same tab[\s\S]*--as animation/); assert.equal(images().length, 1, "nothing was added");
  build(["--out", B, "--append", "--as", "animation", f("A26_r02")], home); const l = images(); assert.deepEqual([l[1].group, l[1].tab, l[1].label], ["Storyboard · A26", "A26 Animation", "r02"]);
  build(["--out", B, "--append", "--group", "Animation · A27", f("other") + "=r01"], home); assert.equal(images().length, 3, "with no storyboard here a tab by that name is fine");
});

test("a second version: its own tabs and count, or in the first one's tab as v2·r01, r02", () => {
  const l = []; post(l, "A19_r01", "storyboard"); post(l, "A19_r11", "animation");
  assert.deepEqual(see(post(l, "A19v2_r01", "storyboard")), ["A19v2 Storyboard", "r01", "A19v2", null]);
  assert.deepEqual(see(post(l, "A19v2_r02", "animation")), ["A19v2 Animation", "r02", "A19v2", null]);
  const m = []; post(m, "A19_r11", "animation");
  assert.deepEqual(see(post(m, "A19v2_r01", "animation", true)), ["A19 Animation", "v2·r01", "A19", null]);
  assert.deepEqual(see(post(m, "A19v2_r02", "animation")), ["A19 Animation", "r02", "A19", null], "it stays there without asking again");
  assert.throws(() => nameRound(m, "A19_r12.mp4", "animation", true), /second version/);
});

test("tabs named before this are recognised, and the count goes on", () => {
  const l = [["Storyboard · A19", "r300 · A19"], ["Animation · A19", "r311 · A19"], ["Animation · A19", "r333 · A19"], ["Animation · A1", "r2 · A1"]].map(([group, label], i) => ({ id: "o" + i, group, label, added: "2025-01-0" + (i + 1) }));
  assert.equal(nextName(l, "A19"), "A19_r04"); assert.equal(nextName(l, "A31"), "A31_r01");
  assert.deepEqual(see(post(l, "A19_r04", "animation")), ["A19 Animation", "r04", "Animation · A19", ["Storyboard · A19"]]);
  const dir = tmpDir("next"); fs.mkdirSync(path.join(dir, "Renders", "A19"), { recursive: true }); fs.writeFileSync(path.join(dir, "Renders", "A19", "A19_r09.mp4"), "");
  assert.equal(nextName(l, "A19", dir), "A19_r10", "a render not on the board counts too");
});

// ---------- the check that no open note is missed ----------
const run = (home, ...args) => spawnSync(process.execPath, [BUILD, ...args], { env: Object.assign({}, process.env, { HOME: home, USERPROFILE: home, CLAUDE_CODE_SESSION_ID: "" }), encoding: "utf8" });
function published() {
  const dir = tmpDir("names"), home = tmpDir("home"), at = (n) => path.join(dir, n), board = at("board");
  for (const n of ["A19_r01", "A19_r02", "A19_r03", "A20_r01", "A20_r02"]) fs.writeFileSync(at(n + ".png"), png(320, 180));
  build(["--out", board, "--title", "Names", "--as", "animation", at("A19_r01.png")], home); build(["--append", "--out", board, "--as", "animation", at("A19_r02.png")], home); build(["--append", "--out", board, "--as", "storyboard", at("A20_r01.png")], home);
  const f = path.join(board, "board.json"), b = JSON.parse(fs.readFileSync(f, "utf8")); b.url = "https://claude.ai/artifact/x"; b.page = 6; fs.writeFileSync(f, JSON.stringify(b));
  const save = (n, l) => { fs.mkdirSync(at(n), { recursive: true }); for (const d of l) fs.writeFileSync(path.join(at(n), d.id + ".json"), JSON.stringify({ id: d.id, version: 1, data: d })); return at(n); };
  return { home, board, at, save, add: (...a) => run(home, "--append", "--out", board, "--as", "animation", at("A19_r03.png"), ...a), count: () => JSON.parse(fs.readFileSync(f, "utf8")).images.length };
}
const MARK = { id: "m1", img: "a19-r02", n: 1, items: [{ kind: "pin", x: 1, y: 1 }], text: "darker", status: "done", reply: "done" };
const OV = { id: "a19-r01", img: "a19-r01", text: "show it from above instead", status: "open" };

test("an open overall note on an older round of the tab stops the next round, and its words are shown", () => {
  const t = published(), marks = t.save("m", [MARK]), overall = t.save("o", [OV]), r = t.add("--notes", marks, "--overall", overall);
  assert.equal(r.status, 1); assert.match(r.stderr, /OVERALL NOTE on "A19 Animation" A19_r01.*show it from above instead/); assert.equal(t.count(), 3, "nothing was added");
  const o = run(t.home, "--out", t.board, "--notes", marks, "--overall", overall, "--open"); assert.equal(o.status, 1); assert.match(o.stdout, /1 open, 1 without an answer/);
  const left = t.add("--notes", marks, "--overall", overall, "--leave", "a19-r01=waiting for his storyboard"); assert.equal(left.status, 0, left.stderr); assert.match(left.stdout, /Left open \(waiting for his storyboard\)/); assert.equal(t.count(), 4);
});

test("both collections must be read, just now; read and empty is said, never guessed", () => {
  const t = published(), marks = t.save("m", [MARK]);
  assert.match(t.add().stderr, /notes weren't given/); assert.match(t.add("--notes", marks).stderr, /overall notes weren't given/);
  fs.mkdirSync(t.at("none")); assert.match(t.add("--notes", marks, "--overall", t.at("none")).stderr, /pass the word empty/);
  const old = t.save("old", [MARK]), when = new Date(Date.now() - 16 * 60000); fs.utimesSync(path.join(old, "m1.json"), when, when);
  assert.match(t.add("--notes", old, "--overall", "empty").stderr, /16 minutes ago/); assert.equal(t.count(), 3);
  const lines = t.at("overall.txt"); fs.writeFileSync(lines, [OV, Object.assign({}, OV, { id: "a19-r02", img: "a19-r02", text: "slower" })].map((d) => JSON.stringify({ notice: "data", id: d.id, data: d, version: 1 })).join("\n") + "\n");
  assert.match(t.add("--notes", marks, "--overall", lines).stderr, /2 open notes[\s\S]*from above[\s\S]*slower/, "the server's own file, a note a line");
  const ok = t.add("--notes", marks, "--overall", "empty"); assert.equal(ok.status, 0, ok.stderr); assert.equal(t.count(), 4);
});

test("a note answered and waiting passes, one changed after the answer stops, one in another tab doesn't count", () => {
  const t = published(), wait = Object.assign({}, OV, { reply: "new idea in r03", awaiting: "r03" }), other = Object.assign({}, OV, { id: "a20-r01", img: "a20-r01", text: "wider" });
  assert.match(t.add("--notes", "empty", "--overall", t.save("e", [Object.assign({}, wait, { edited: "2026-01-01" })])).stderr, /changed after your reply/);
  const ok = t.add("--notes", "empty", "--overall", t.save("w", [wait, other])); assert.equal(ok.status, 0, ok.stderr);
  assert.equal(run(t.home, "--append", "--out", t.board, "--group", "New tab", t.at("A20_r02.png") + "=First").status, 0, "a new tab asks for nothing");
  assert.match(run(t.home, "--append", "--out", t.board, t.at("A20_r02.png")).stderr, /--as animation/);
});

test("render_marks won't go on without the overall notes", (t) => {
  const { board, save } = published(), r = spawnSync(process.platform === "win32" ? "python" : "python3", ["-B", path.join(path.dirname(BUILD), "render_marks.py"), "--board", board, "--marks", save("m", [MARK])], { encoding: "utf8" });
  if (r.error || /Pillow/.test(r.stderr)) { t.skip("no Python with Pillow"); return; }
  assert.equal(r.status, 2); assert.match(r.stderr, /Overall notes box/);
});

test("in the page: the tab renames itself, the storyboard's closes by itself, and All files brings it back", { skip }, async () => {
  const dir = tmpDir("tabs"), home = tmpDir("home"), at = (n) => path.join(dir, n), board = at("board"), add = (kind, n, ...more) => { fs.writeFileSync(at(n + ".png"), png(640, 360)); build(["--out", board, ...more, "--as", kind, at(n + ".png")], home); };
  add("storyboard", "A19_r01", "--title", "T"); add("storyboard", "A7_r01", "--append"); add("animation", "A19_r02", "--append"); add("storyboard", "A19_r03", "--append");
  const { page: p, close } = await openBrowser();
  try {
    const names = () => p.eval(`[...document.querySelectorAll(".imgtab")].map((b) => b.children[1].textContent)`), open = async () => { await p.goto("about:blank"); await p.goto(mockPage(board)); assert.ok(await p.until(CONNECTED)); await p.sleep(200); };
    await open(); assert.deepEqual(await names(), ["A19 Animation", "A7 Storyboard", "A19 Storyboard"]);
    // the render arrives while the storyboard is on screen: it opens, and the storyboard's tab goes
    const doc = { id: "a19-r04", label: "r04", name: "A19_r04", src: "img/a19-r02.png", w: 640, h: 360, added: new Date(Date.now() + 1000).toISOString(), group: "A19", tab: "A19 Animation", closes: ["A19 Storyboard"] };
    await p.eval(`window.claude.use("db").then((d) => d.doc("rounds/a19-r04").set(${JSON.stringify(doc)}))`); await p.sleep(900);
    assert.deepEqual(await names(), ["A19 Animation", "A7 Storyboard"]); assert.match(await p.eval(`document.getElementById("versShort").textContent`), /^r04 · latest$/);
    await p.press("#allBtn"); await p.press('#allList [data-g="A19 Storyboard"]'); await p.sleep(300);
    await p.press('.imgtab[data-group="A7"]'); await p.sleep(200); assert.deepEqual(await names(), ["A19 Animation", "A7 Storyboard", "A19 Storyboard"], "opened again, it stays");
    assert.deepEqual(p.errors, []);
  } finally { await close(); }
});
