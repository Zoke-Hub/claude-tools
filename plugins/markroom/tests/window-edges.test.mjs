// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The window's edge cases, found in the review of 2026-12-29: notes without a mark, films whose length isn't a round number,
// rounds of two lengths compared, zoom kept between rounds, a board without a store, and an update that wants the user's own keys.
//   node --test tests/window-edges.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { execFileSync, spawnSync } from "child_process";
import { BROWSER, CONNECTED, HAS_FFMPEG, SKILL, build, mockPage, openBrowser, png, tmpDir } from "./helpers.mjs";
import { shortcuts } from "../skills/markroom/scripts/shortcuts.mjs";

const skip = !BROWSER ? "no Edge or Chrome found" : !HAS_FFMPEG ? "no ffmpeg found" : false;
let b = null, p = null, board = null;
// "Film": a round of 2 s and one of 5 s; "Odd": 130 frames at 30 fps, 4.3333 s; "Shot": two rounds of an image; "One": an image
test.before(async () => {
  if (skip) return;
  const dir = tmpDir("edges"), home = tmpDir("home"), at = (n) => path.join(dir, n); board = at("board");
  const film = (f, rate, frames) => execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc=s=320x180:r=${rate}`, "-frames:v", String(frames), "-g", "10", "-pix_fmt", "yuv420p", f]);
  film(at("a1.mp4"), 25, 50); film(at("a2.mp4"), 25, 125); film(at("odd.mp4"), 30, 130);
  for (const f of ["s1", "s2", "one"]) fs.writeFileSync(at(f + ".png"), png(1600, 900));
  build(["--out", board, "--title", "Edges", "--group", "Film", at("a1.mp4") + "=Film r01", at("a2.mp4") + "=Film r02"], home);
  build(["--append", "--out", board, "--group", "Shot", at("s1.png") + "=Shot r01", at("s2.png") + "=Shot r02"], home);
  build(["--append", "--out", board, at("odd.mp4") + "=Odd", at("one.png") + "=One"], home);
  b = await openBrowser(); p = b.page;
});
test.after(async () => { if (b) await b.close(); });

const pick = async (tab) => {
  await p.eval(`document.querySelector('.imgtab[data-group="${tab}"]').click(); true`);
  assert.ok(await p.until(["Film", "odd"].includes(tab) ? `document.getElementById("vid").readyState >= 2` : `document.getElementById("img").naturalWidth > 0`)); await p.sleep(300);
};
async function open(tab, docs = []) {
  await p.size(1600, 800); await p.goto("about:blank"); await p.goto(mockPage(board, `window.__seed = ${JSON.stringify(docs)};`)); await p.eval(`localStorage.clear(); true`);
  await p.eval(`location.reload(); true`); await p.sleep(400); assert.ok(await p.until(CONNECTED)); await pick(tab);
}
const key = (k, o) => p.key(k, o), val = (id) => p.eval(`document.getElementById("${id}").value`), cards = () => p.eval(`[...document.querySelectorAll(".card textarea")].map((t) => t.value)`);
const type = (id, text) => p.eval(`(() => { const t = document.getElementById("${id}"); t.focus(); t.value = ${JSON.stringify(text)}; t.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
const zoom = () => p.eval(`new DOMMatrix(getComputedStyle(document.getElementById("stage")).transform).a`);

test("Undo of a mark added to a note that was written first leaves the note and its words", { skip }, async () => {
  await open("one", [["marks/w", { v: 2, n: 1, img: "one", text: "Warmer", status: "open", at: "2026-01-01T00:00:00Z", by: "u_me", items: [] }]]);
  await p.eval(`document.querySelector('.card[data-id="w"] .num').click(); true`); await p.sleep(150);
  await p.press('[data-tool="pin"]'); const v = await p.rect("#viewer"); await p.click(v.x + v.w * .3, v.y + v.h * .3); await p.sleep(150);
  assert.equal(await p.eval(`document.querySelectorAll("#labels .pin").length`), 1, "the marker joined it");
  await key("Escape"); await key("z", { held: 2 }); await p.sleep(150);
  assert.equal(await p.eval(`document.querySelectorAll("#labels .pin").length`), 0); assert.deepEqual(await cards(), ["Warmer"]);
  assert.deepEqual(p.errors, []);
});

test("an image note that holds only a picture is still there after a reload", { skip }, async () => {
  await open("one", [["marks/pic", { v: 2, n: 1, img: "one", text: "", status: "open", at: "2026-01-01T00:00:00Z", by: "u_me", items: [], atts: ["a".repeat(32)] }]]);
  assert.equal((await cards()).length, 1);
});

test("New note: a look at another window saves the words but leaves them in the box, and what follows is the same note", { skip }, async () => {
  await open("one");
  await type("newNote", "Half a"); await p.eval(`document.getElementById("newNote").dispatchEvent(new FocusEvent("blur")); true`);      // the window's blur: the box is still the active element
  assert.equal(await val("newNote"), "Half a"); assert.deepEqual(await cards(), ["Half a"]);
  await type("newNote", "Half a sentence"); await p.press("#overall"); await p.sleep(100);
  assert.equal(await val("newNote"), ""); assert.deepEqual(await cards(), ["Half a sentence"]);
  assert.deepEqual(p.errors, []);
});

test("a zoomed timeline follows a film to its end when its length isn't a round number", { skip }, async () => {
  await open("odd");
  assert.ok(await p.eval(`document.getElementById("vid").duration > 4.333`), "longer than the length the board has");
  for (let i = 0; i < 4; i++) await key(".");
  await p.eval(`(async () => { const v = document.getElementById("vid"); v.muted = true; v.currentTime = 3.9; await v.play(); return true; })()`);
  assert.ok(await p.until(`document.getElementById("vid").ended`)); await p.sleep(200); await key("."); await key(".");
  assert.deepEqual(p.errors, []);
  await p.eval(`(async () => { const v = document.getElementById("vid"); v.currentTime = 0; await v.play(); return true; })()`); await p.sleep(500);
  const a = await p.eval(`document.getElementById("vtc").textContent`); await p.sleep(400); assert.notEqual(await p.eval(`document.getElementById("vtc").textContent`), a, "the clock still runs");
  await p.eval(`document.getElementById("vid").pause(); true`);
});

test("a round added without its length shows the whole of itself on the timeline", { skip }, async () => {
  await open("one");
  await p.eval(`window.__remote.set("rounds/bare", { label: "Bare", type: "video", src: "img/film-r02.mp4", w: 320, h: 180, added: "2026-01-01T00:00:00Z" }); true`);
  assert.ok(await p.until(`!!document.querySelector('.imgtab[data-group="bare"]')`)); await pick("bare"); await p.until(`document.getElementById("vid").duration > 4`); await p.sleep(300);
  assert.equal(await p.eval(`document.getElementById("zbar").classList.contains("all")`), true); assert.deepEqual(p.errors, []);
});

test("a new round's notice sits over the picture, never on the timeline", { skip }, async () => {
  await open("Film"); await p.eval(`document.getElementById("newRound").hidden = false; document.getElementById("nrText").textContent = "New round: Film r03."; true`);
  for (let i = 0; i < 2; i++) { await p.sleep(200); const n = await p.rect("#newRound"), v = await p.rect("#viewer"); assert.ok(n.w > 0 && n.y + n.h <= v.y + v.h, "wave " + (i ? "off" : "on")); await key("r"); }
  assert.deepEqual(p.errors, []);
});

test("changing round while comparing keeps the zoom, and the wheel works over either side", { skip }, async () => {
  await open("Shot");
  await key("q"); await p.sleep(300); await p.press("#cmpSides"); await p.sleep(400);
  await key("+"); await key("+"); await p.sleep(200); const z = await zoom();
  await p.press("#versBtn"); await p.press('#versMenu [data-id="shot-r01"]'); await p.sleep(500);
  assert.ok(Math.abs(await zoom() - z) < z * .02, "the same zoom: " + z + ", " + await zoom());
  const c = await p.rect("#cmpPane"); await p.wheel(c.x + c.w / 2, c.y + c.h / 2, -240, 2); await p.sleep(300);
  assert.ok(await zoom() > z * 1.05, "Ctrl + scroll over the other round zooms both");
  assert.deepEqual(p.errors, []);
});

test("compared with a shorter round, the shorter one waits on its last frame", { skip }, async () => {
  await open("Film");
  await key("q"); assert.ok(await p.until(`document.getElementById("vid2").readyState >= 2`));
  await p.eval(`(async () => { window.__seeks = 0; document.getElementById("vid2").addEventListener("seeking", () => window.__seeks++); const v = document.getElementById("vid"); v.muted = true; v.currentTime = 2.4; await v.play(); return true; })()`);
  await p.sleep(1300); assert.ok(await p.eval(`window.__seeks`) <= 3, "it isn't sought over and over: " + await p.eval(`window.__seeks`));
  assert.equal(await p.eval(`document.getElementById("vid2").paused`), true); assert.ok(await p.eval(`document.getElementById("vid2").currentTime`) > 1.9);
  await p.eval(`document.getElementById("vid").pause(); true`); assert.deepEqual(p.errors, []);
});

test("the round being compared with is taken away: the comparison ends with it", { skip }, async () => {
  await open("one");
  await p.eval(`window.__remote.set("rounds/one-r02", { label: "One r02", src: "img/shot-r02.png", w: 1600, h: 900, group: "one", added: "2026-01-01T00:00:00Z" }); true`); await p.sleep(400);
  await p.eval(`document.querySelector('.imgtab[data-group="Shot"]').click(); true`); await p.eval(`window.__remote.set("rounds/shot-r03", { label: "Shot r03", src: "img/one.png", w: 1600, h: 900, group: "Shot", added: "2026-01-02T00:00:00Z" }); true`); await p.sleep(500);
  await p.press("#versBtn"); await p.press('#versMenu [data-id="shot-r01"]'); await p.sleep(300); await key("q"); await p.sleep(200);
  await p.eval(`(() => { const s = document.getElementById("cmpSel"); s.value = "shot-r03"; s.dispatchEvent(new Event("change")); return true; })()`); await p.sleep(200); assert.equal(await val("cmpSel"), "shot-r03");
  await p.eval(`window.__remote.delete("rounds/shot-r03"); true`); await p.sleep(300);
  assert.equal(await val("cmpSel"), "shot-r02", "the round that is left takes its place"); assert.deepEqual(p.errors, []);
});

test("the preview alone: no video bar over an image, and a right-click doesn't play", { skip }, async () => {
  await open("Film");
  await key("F", { held: 8 }); await p.sleep(300);
  await p.eval(`document.getElementById("viewer").dispatchEvent(new PointerEvent("pointerdown", { button: 2, bubbles: true, cancelable: true })); true`); await p.sleep(200);
  assert.equal(await p.eval(`document.getElementById("vid").paused`), true); assert.equal(await p.eval(`document.getElementById("dock").hidden`), false);
  await p.eval(`document.querySelector('.imgtab[data-group="one"]').click(); true`); await p.sleep(200); assert.equal(await p.eval(`document.getElementById("dock").hidden`), true);
  await key("Escape"); assert.deepEqual(p.errors, []);
});

test("without a store, a shortcut changed on the board is there after a reload, notes or none", { skip }, async () => {
  const url = "file:///" + path.join(board, "index.html").split(path.sep).join("/");
  await p.goto("about:blank"); await p.goto(url); await p.eval(`localStorage.clear(); true`); await p.eval(`location.reload(); true`); await p.sleep(900);
  await p.press("#keysOpen"); await p.press('.kcap[data-a="marker"]'); await key("j"); await p.press("#kApply"); await p.sleep(200);
  await p.eval(`location.reload(); true`); await p.sleep(900); await p.press("#keysOpen");
  assert.equal(await p.eval(`document.querySelector('.kcap[data-a="marker"]').textContent`), "J");
});

test("render_marks lists an image note without a mark, and one with only a picture", (t) => {
  const dir = tmpDir("bare"), home = tmpDir("home"), img = path.join(dir, "One.png"), out = path.join(dir, "board"); fs.writeFileSync(img, png(80, 60)); build(["--out", out, "--title", "T", img], home);
  const n = (id, d) => fs.writeFileSync(path.join(dir, "marks", id + ".json"), JSON.stringify({ id, data: { v: 2, img: "one", status: "open", items: [], ...d } })); fs.mkdirSync(path.join(dir, "marks"));
  n("a", { n: 1, text: "Warmer overall" }); n("b", { n: 2, text: "", atts: ["c".repeat(32)] }); n("d", { n: 3, text: "Here", items: [{ kind: "pin", color: "red", x: 20, y: 20 }] });
  const r = spawnSync(process.platform === "win32" ? "python" : "python3", ["-B", path.join(SKILL, "scripts", "render_marks.py"), "--board", out, "--marks", path.join(dir, "marks"), "--overall", "empty"], { encoding: "utf8" });
  if (r.error || /Pillow is missing/.test(r.stderr)) { t.skip("no Python with Pillow"); return; }
  assert.equal(r.status, 0, r.stderr); const md = fs.readFileSync(path.join(out, "feedback-render", "notes.md"), "utf8");
  assert.match(md, /#1\*\* Note without a mark[\s\S]*Warmer overall/); assert.match(md, /#2\*\* Note without a mark[\s\S]*c{32}/); assert.match(md, /#3\*\* Marker/);
});

test("an update doesn't take the user's own key, and a leftover entry doesn't block a change", () => {
  const s = shortcuts({ marker: ["Q"], imageTabLeft: ["Shift+Left"] });
  assert.deepEqual([s.keys.marker, s.keys.compare, s.problems], [["q"], [], []]); assert.deepEqual(s.yields, [{ own: "marker", other: "compare", key: "q" }]);
  const home = tmpDir("home"), f = path.join(home, ".claude", "markroom", "shortcuts.json"); fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ marker: ["Q"], fit: ["Banana"], imageTabLeft: ["Shift+Left"] }));
  const run = (...a) => spawnSync(process.execPath, [path.join(SKILL, "scripts", "shortcuts.mjs"), ...a], { env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: "utf8" });
  const r = run("--set", "fill=J"); assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(fs.readFileSync(f, "utf8")), { marker: ["Q"], fit: ["Banana"], fill: ["J"] });
  assert.equal(run("--reset", "imageTabLeft").status, 0); assert.equal(run("--set", "box=G").status, 1, "a key taken now is still refused");
});
