// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The keyboard shortcuts: MarkRoom's own, the user's file over them, the script that writes it, and what the page does with them.
//   node --test tests/shortcuts.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { ACTIONS, keyId, shortcuts } from "../skills/markroom/scripts/shortcuts.mjs";
import { BROWSER, CONNECTED, HAS_FFMPEG, SKILL, build, makeMixedBoard, mockPage, openBrowser, tmpDir } from "./helpers.mjs";

const skip = !BROWSER ? "no Edge or Chrome found" : !HAS_FFMPEG ? "no ffmpeg found" : false;
let b = null, p = null;
test.before(async () => { if (!skip) { b = await openBrowser(); p = b.page; } });
test.after(async () => { if (b) await b.close(); });

const own = (home) => path.join(home, ".claude", "markroom", "shortcuts.json");
const run = (home, ...args) => spawnSync(process.execPath, [path.join(SKILL, "scripts", "shortcuts.mjs"), ...args], { env: Object.assign({}, process.env, { HOME: home, USERPROFILE: home }), encoding: "utf8" });
const MINE = ["--set", "fit=Shift+/", "--set", "frameBack=Left,Z", "--set", "frameForward=Right,X", "--set", "secondBack=Shift+Left,Shift+Z", "--set", "secondForward=Shift+Right,Shift+X"];

test("MarkRoom's own shortcuts cover every action and never clash", () => {
  const file = JSON.parse(fs.readFileSync(path.join(SKILL, "assets", "shortcuts.json"), "utf8")), { problems } = shortcuts({});
  assert.deepEqual(Object.keys(file).filter((k) => k !== "about").sort(), Object.keys(ACTIONS).sort());
  assert.deepEqual(problems, []);
});

test("a key is read however it is written", () => {
  for (const [spec, id] of [["Z", "z"], ["shift + z", "shift+z"], ["Shift+/", "?"], ["?", "?"], ["+", "+"], ["Shift+=", "+"], ["Minus", "-"], ["Option+Left", "alt+left"],
    ["Cmd+Shift+Z", "mod+shift+z"], ["Shift+1", "shift+1"], ["Comma", ","], ["f5", "f5"]]) assert.equal(keyId(spec), id, spec);
  for (const bad of ["", "Enter", "Escape", "Tab", "Banana", "Ctrl+W"]) assert.throws(() => keyId(bad), undefined, bad);
});

test("the script saves only what changed, refuses a taken key, and puts keys back", () => {
  const home = tmpDir("home"), saved = () => JSON.parse(fs.readFileSync(own(home), "utf8"));
  assert.equal(run(home, "--set", "frameBack=Left,Z").status, 0);
  assert.deepEqual(saved(), { frameBack: ["Left", "Z"] });
  const taken = run(home, "--set", "frameForward=M");
  assert.equal(taken.status, 1); assert.match(taken.stderr, /Nothing was changed[\s\S]*belongs to marker/); assert.deepEqual(saved(), { frameBack: ["Left", "Z"] });
  assert.equal(run(home, "--set", "marker=P", "--set", "frameForward=M").status, 0, "both in one call");
  assert.equal(run(home, "--set", "fill=").status, 0, "an action can have no key");
  assert.match(run(home).stdout, /frameBack\s+Left, Z .*yours/);
  assert.equal(run(home, "--set", "nothing=Z").status, 1); assert.equal(run(home, "--set", "marker=Space").status, 1);
  assert.equal(run(home, "--reset", "all").status, 0); assert.deepEqual(saved(), {});
});

test("a wrong entry in the user's file is left out, says so, and the board still builds", () => {
  const made = makeMixedBoard(), { home, board } = made;
  fs.mkdirSync(path.dirname(own(home)), { recursive: true });
  const keys = () => { build(["--append", "--out", board], home); return JSON.parse(/\/\*CFG\*\/(.*?)\/\*\/CFG\*\//s.exec(fs.readFileSync(path.join(board, "index.html"), "utf8"))[1]).keys; };
  fs.writeFileSync(own(home), JSON.stringify({ marker: ["A"], fit: ["Banana"], fill: ["J"], what: ["Z"] }));
  const k = keys(); assert.deepEqual([k.marker, k.arrow, k.fit, k.fill], [["a"], [], ["0"], ["j"]], "their own key stays theirs");
  fs.writeFileSync(own(home), "{ not json"); assert.deepEqual(keys().fill, ["l"]);
});

// opens a board on one of its tabs
async function open(board, tab) {
  await p.goto("about:blank"); await p.goto(mockPage(board));
  assert.ok(await p.until(CONNECTED));
  await p.eval(`document.querySelector('.imgtab[data-group="${tab}"]').click(); true`);
  assert.ok(await p.until(tab === "clip" ? `document.getElementById("vid").readyState >= 2` : `document.getElementById("img").naturalWidth > 0`));
  await p.sleep(200);
}
const tip = (sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).title`);
const fits = (init) => p.eval(`(() => { let n = 0; const f = document.getElementById("fit"), on = () => n++; f.addEventListener("click", on);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...${JSON.stringify(init)} })); f.removeEventListener("click", on); return n; })()`);
const time = async () => { await p.until(`!document.getElementById("vid").seeking`); await p.sleep(60); return p.eval(`document.getElementById("vtc").textContent.split(" / ")[0]`); };

test("without a file of their own: 0 fits, the arrows step, and Z does nothing", { skip }, async () => {
  const { board } = makeMixedBoard({ size: [960, 540], secs: 4 });
  await open(board, "one");
  assert.equal(await fits({ key: "0", code: "Digit0" }), 1); assert.equal(await fits({ key: "?", code: "Slash", shiftKey: true }), 0);
  assert.equal(await tip("#fit"), "Fit the whole image (0)"); assert.equal(await tip("[data-tool=move]"), "Move and select (V or H). Drag empty space to pan.");
  assert.equal(await p.eval(`document.querySelectorAll("[title*='{']").length`), 0, "no hint keeps its {place}");
  await open(board, "clip");
  await p.key("ArrowRight"); assert.equal(await time(), "00:00:01");
  await p.key("ArrowRight", { held: 8 }); assert.equal(await time(), "00:01:01");
  await p.key("z"); assert.equal(await time(), "00:01:01");
  assert.deepEqual(p.errors, []);
});

test("with the user's keys: Shift + / fits and 0 doesn't, Z and X step beside the arrows, and Ctrl + Z still undoes", { skip }, async () => {
  const { home, board } = makeMixedBoard({ size: [960, 540], secs: 4 });
  const set = run(home, ...MINE); assert.equal(set.status, 0, set.stderr);
  build(["--append", "--out", board], home);
  await open(board, "one");
  assert.equal(await fits({ key: "?", code: "Slash", shiftKey: true }), 1); assert.equal(await fits({ key: "0", code: "Digit0" }), 0); assert.equal(await fits({ key: "/", code: "Slash" }), 0);
  assert.equal(await tip("#fit"), "Fit the whole image (Shift + /)");
  await open(board, "clip");
  assert.equal(await tip("#vback"), "Back one frame (← or Z)");
  await p.key("x"); await time(); await p.key("x"); assert.equal(await time(), "00:00:02", "X: a frame on");
  await p.key("z"); assert.equal(await time(), "00:00:01", "Z: a frame back");
  await p.key("X", { held: 8 }); assert.equal(await time(), "00:01:01", "Shift + X: a second on");
  await p.key("Z", { held: 8 }); assert.equal(await time(), "00:00:01", "Shift + Z: a second back");
  await p.key("ArrowRight"); assert.equal(await time(), "00:00:02", "the arrows still step"); await p.key("ArrowRight", { held: 8 }); assert.equal(await time(), "00:01:02");
  await p.key("m"); const r = await p.rect("#vid"); await p.click(r.x + r.w / 2, r.y + r.h / 2); await p.sleep(100);
  const marks = () => p.eval(`document.querySelectorAll("#labels .pin").length`);
  await p.key("Escape"); const n = await marks(); assert.equal(n, 1);
  await p.key("z", { held: 2 }); await p.sleep(100); assert.equal(await marks(), 0, "Ctrl + Z undoes"); assert.equal(await time(), "00:01:02", "and steps no frame");
  assert.deepEqual(p.errors, []);
});
