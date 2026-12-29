// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The window of 2026-12-29 and what came with it: the sound wave, the timeline's zoom, cuts, comparing rounds, guides, the last
// round's marks, saving a frame, the preview alone and the shortcuts window, by real clicks and keys.
//   node --test tests/window.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { BROWSER, CONNECTED, HAS_FFMPEG, build, mockPage, openBrowser, png, tmpDir } from "./helpers.mjs";

const skip = !BROWSER ? "no Edge or Chrome found" : !HAS_FFMPEG ? "no ffmpeg found" : false;
let b = null, p = null, board = null;
// two rounds of a 6 s film with sound, which cuts from red to blue at 2 s and to green at 4 s, and one image
test.before(async () => {
  if (skip) return;
  const dir = tmpDir("window"), home = tmpDir("home"), at = (n) => path.join(dir, n); board = at("board");
  const film = (f) => execFileSync("ffmpeg", ["-v", "error", "-y", ...["red", "blue", "green"].flatMap((c) => ["-f", "lavfi", "-i", `color=${c}:s=320x180:r=25:d=2`]), "-f", "lavfi", "-i", "sine=frequency=300:duration=6",
    "-filter_complex", "[0][1][2]concat=n=3:v=1[v]", "-map", "[v]", "-map", "3:a", "-g", "12", "-pix_fmt", "yuv420p", "-c:a", "aac", f]);
  film(at("r01.mp4")); film(at("r02.mp4")); fs.writeFileSync(at("One.png"), png(640, 360));
  build(["--out", board, "--title", "Test MarkRoom", "--group", "Film", at("r01.mp4") + "=Film r01", at("r02.mp4") + "=Film r02"], home);
  build(["--append", "--out", board, at("One.png")], home);
  b = await openBrowser(); p = b.page;
});
test.after(async () => { if (b) await b.close(); });

const note = (id, n, img, extra) => [`marks/${id}`, { v: 2, n, img, text: "note " + n, status: "open", at: "2026-01-01T00:00:00Z", by: "u_me", items: [], ...extra }];
async function open(tab = "Film", docs = [], w = 1600, h = 800) {
  await p.size(w, h); await p.goto("about:blank"); await p.goto(mockPage(board, `window.__seed = ${JSON.stringify(docs)};`)); await p.eval(`localStorage.clear(); true`);
  await p.eval(`location.reload(); true`); await p.sleep(400); assert.ok(await p.until(CONNECTED));
  await p.eval(`document.querySelector('.imgtab[data-group="${tab}"]').click(); true`);
  assert.ok(await p.until(tab === "Film" ? `document.getElementById("vid").readyState >= 2` : `document.getElementById("img").naturalWidth > 0`)); await p.sleep(250);
}
const $ = (js) => p.eval(`((s) => ${js})((q) => document.querySelector(q))`), hidden = (id) => p.eval(`document.getElementById("${id}").hidden`);
const at = async () => { await p.until(`!document.getElementById("vid").seeking`); await p.sleep(60); return p.eval(`document.getElementById("vid").currentTime`); };
const key = async (...a) => { await p.key(...a); await p.sleep(200); };
const near = (a, z, by, what) => assert.ok(Math.abs(a - z) <= by, `${what}: ${a}, expected about ${z}`);

test("the build finds a video's sound and cuts, and the cut keys go to them", { skip }, async () => {
  const film = JSON.parse(fs.readFileSync(path.join(board, "board.json"), "utf8")).images[1];
  assert.equal(film.wave.length, 300); assert.equal(film.cuts.length, 2); near(film.cuts[0], 2, .05, "first cut"); near(film.cuts[1], 4, .05, "second cut");
  await open();
  await key("ArrowDown"); near(await at(), 2, .05, "the next cut"); await key("ArrowDown"); near(await at(), 4, .05, "the one after"); await key("ArrowUp"); near(await at(), 2, .05, "and back");
  assert.deepEqual(p.errors, []);
});

test("the timeline is as wide as the picture, and turning the sound wave off gives its room to the picture", { skip }, async () => {
  await open();
  const look = async () => ({ v: await p.rect("#viewer"), t: await p.rect("#vtrack"), side: await p.rect("#side"), ctl: await p.rect("#ctl") }), on = await look();
  near(on.t.w, on.v.w, 1, "the timeline's width"); near(on.v.w / on.v.h, 16 / 9, .02, "the picture fills its frame"); assert.equal(await hidden("wave"), false);
  await key("r"); const off = await look();
  assert.equal(await hidden("wave"), true); assert.ok(off.v.h > on.v.h + 25 && off.v.w > on.v.w + 40, "the picture grows: " + on.v.w + " to " + off.v.w); near(off.t.w, off.v.w, 1, "the timeline goes with it");
  assert.ok(off.ctl.y + off.ctl.h <= 800 && off.ctl.x >= off.v.x + off.v.w, "the player is beside the timeline, in the window");
  await key("r"); near((await look()).v.w, on.v.w, 1, "and back");
  assert.deepEqual(p.errors, []);
});

test("the timeline zooms around the playhead, a click on it still lands where it is, and ; goes back to the whole", { skip }, async () => {
  await open("Film", [note("a", 1, "film-r02", { t: 1 }), note("b", 2, "film-r02", { t: 2.6, t2: 5 })]);
  const pins = () => p.eval(`[...document.querySelectorAll("#vpins .vpin")].map((e) => e.dataset.id + e.dataset.end)`);
  assert.deepEqual(await pins(), ["at", "bt", "bt2"], "a range is a pin at each end"); assert.equal(await p.eval(`document.querySelectorAll("#vranges .vrng").length`), 1);
  await p.eval(`document.querySelector('.card[data-id="b"] .show').click(); true`); near(await at(), 2.6, .05, "at the range's start");
  await key("."); await key("."); await key(".");
  assert.equal(await hidden("zbar"), false); assert.deepEqual(await pins(), ["bt"], "only what the stretch holds");
  const r = await p.rect("#vtrack"); await p.click(r.x + r.w / 2, r.y + 26); near(await at(), 2.6, .8, "a click in the middle stays in the stretch");
  await key(";"); assert.equal(await hidden("zbar"), true); assert.equal((await pins()).length, 3);
  assert.deepEqual(p.errors, []);
});

test("Q compares with the round before, with a slider and side by side; Done ends it", { skip }, async () => {
  await open();
  await key("ArrowDown"); await key("q"); assert.ok(await p.until(`document.getElementById("vid2").readyState >= 2`));
  assert.match(await $(`s("#vid2").src`), /film-r01\.mp4$/); assert.ok(await p.until(`Math.abs(document.getElementById("vid2").currentTime - document.getElementById("vid").currentTime) < .05`), "on the same frame");
  const v = await p.rect("#viewer"); await p.drag([[v.x + v.w / 2, v.y + v.h / 2], [v.x + v.w / 4, v.y + v.h / 2]]); await p.sleep(100);
  assert.match(await $(`s("#cmpPane").style.clipPath`), /inset\(0(px)? 75%/, "the slider moves");
  await p.press("#cmpSides"); await p.sleep(400);
  const [l, r] = [await p.rect("#cmpPane"), await p.rect("#viewer")]; near(l.w, r.w, 1, "two frames of one size"); assert.ok(l.x + l.w <= r.x);
  await p.press("#cmpDone"); await p.sleep(300); assert.equal(await hidden("cmpPane"), true); near((await p.rect("#viewer")).w, v.w, 1, "the window as it was");
  assert.deepEqual(p.errors, []);
});

test("the round list opens an older round and starts a comparison; the last round's marks show dashed", { skip }, async () => {
  await open("Film", [note("old", 1, "film-r01", { t: 0, t2: 5.9, items: [{ kind: "box", color: "red", x: 40, y: 40, x2: 160, y2: 120 }] })]);
  await key("w"); assert.equal(await p.eval(`document.querySelectorAll("#labels .gnum").length`), 1); await key("w"); assert.equal(await p.eval(`document.querySelectorAll("#labels .gnum").length`), 0);
  await p.press("#versBtn"); assert.equal(await p.eval(`document.querySelectorAll("#versMenu [data-id]").length`), 2);
  await p.press("#versCmp"); await p.sleep(200); assert.equal(await hidden("cmpPane"), false); await key("Escape"); assert.equal(await hidden("cmpPane"), true);
  await p.press("#versBtn"); await p.press('#versMenu [data-id="film-r01"]'); await p.sleep(300); assert.match(await $(`s("#versShort").textContent`), /^r01$/);
  assert.deepEqual(p.errors, []);
});

test("guides: the reviewer's own, kept in the browser, and the ones Claude added to the board", { skip }, async () => {
  await open("one", [["layout/guides", { list: [{ label: "Caption line", h: .8 }, { label: "Only film", v: .5, for: "Film" }] }]]);
  assert.match(await p.eval(`document.getElementById("gd").textContent`), /^Caption line$/, "Claude's, on this tab only");
  await p.press("#viewBtn"); await p.press("#guidesOpen"); await p.press("#gThirds"); await p.press('[data-crop="1:1"]'); await p.sleep(100);
  assert.ok(await p.eval(`document.querySelectorAll("#gd path").length`) >= 5); await key("Escape");
  await key("g"); assert.equal(await p.eval(`document.getElementById("gd").childElementCount`), 0, "G hides them all"); await key("g"); assert.ok(await p.eval(`document.getElementById("gd").childElementCount`) > 0);
  assert.deepEqual(p.errors, []);
});

test("Shift + S saves the image under a name that says what it is", { skip }, async () => {
  await open("one");
  await p.eval(`window.__saved = null; const use = window.claude.use; window.claude.use = (n) => n === "downloads" ? Promise.resolve({ save: async (o) => { window.__saved = o.filename + " " + (o.data && o.data.type); } }) : use(n);
    const g = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (f) { f(new Blob(["x"], { type: "image/png" })); }; true`);     // a file:// picture taints the canvas
  await key("S", { held: 8 }); assert.equal(await p.until(`window.__saved`), "One.png image/png"); assert.match(await p.until(`document.getElementById("toast").textContent`), /Saved “One\.png” to Downloads/);
  assert.deepEqual(p.errors, []);
});

test("the preview alone: Shift + F leaves only the picture and its bar, which seeks; Esc comes back", { skip }, async () => {
  await open("Film", [note("a", 1, "film-r02", { t: 3 })]);
  await key("F", { held: 8 }); await p.sleep(300);
  assert.equal(await hidden("dock"), false); const v = await p.rect("#viewer"); assert.deepEqual([v.x, v.y, v.w], [0, 0, 1600]); assert.equal(await p.eval(`document.querySelectorAll("#dpins .vpin").length`), 1);
  const d = await p.rect("#dline"); await p.click(d.x + d.w * 2 / 3, d.y + 21); near(await at(), 4, .1, "the bar seeks");
  await key("Escape"); assert.equal(await hidden("dock"), true); assert.ok((await p.rect("#viewer")).w < 1400);
  assert.deepEqual(p.errors, []);
});

test("the shortcuts window: a new key works at once after Apply, a taken one is asked about, Esc closes it, and it is kept", { skip }, async () => {
  await open("one");
  const openIt = async () => { await p.press("#viewBtn"); await p.press("#keysOpen"); }, cap = (a) => p.press(`.kcap[data-a="${a}"]`), tool = () => $(`s('[data-tool][aria-pressed="true"]').dataset.tool`);
  await openIt(); await cap("marker"); await key("p"); await cap("compare"); await key("b");
  assert.match(await $(`s(".clash").textContent`), /B is already Box\. Use it for Compare instead\?/); await p.press('[data-k="other"]'); await key("y");
  assert.match(await $(`s("#kMsg").textContent`), /^2 changes not applied$/); await key("m"); assert.equal(await tool(), "move", "nothing works behind the window");
  await p.press("#kApply"); assert.equal(await hidden("keysPanel"), true); await key("m"); assert.equal(await tool(), "move", "M is free now"); await key("p"); assert.equal(await tool(), "pin");
  assert.match(await $(`s('[data-tool="pin"]').title || s('[data-tool="pin"]').dataset.tip`), /Marker \(P\)/, "the hint says so too");
  assert.deepEqual(await p.eval(`window.__docs.get("layout/keys-u_me").keys`), { marker: ["p"], compare: ["y"] });
  await p.press(".toast.undo button"); await p.sleep(100); await key("m"); assert.equal(await tool(), "pin", "Undo brings M back");
  await openIt(); await key("Escape"); assert.equal(await hidden("keysPanel"), true);
  assert.deepEqual(p.errors, []);
});

test("an image takes a note without a mark; it is listed, sent and can be emptied away", { skip }, async () => {
  await open("one");
  await p.press("#newNote"); await p.type("Warmer, please"); await key("Enter");
  const docs = () => p.eval(`[...window.__docs].filter(([k]) => k.startsWith("marks/")).map(([, d]) => [d.n, d.text, d.items.length])`);
  assert.deepEqual(await docs(), [[1, "Warmer, please", 0]]); assert.equal(await p.eval(`document.querySelectorAll(".card:not([hidden])").length`), 1); assert.match(await $(`s("#sendLbl").textContent`), /^Send 1 note to Claude$/);
  await p.eval(`(() => { const t = document.querySelector(".card textarea"); t.focus(); t.value = ""; t.dispatchEvent(new Event("input")); t.blur(); return true; })()`); await p.sleep(300);
  assert.deepEqual(await docs(), []);
  assert.deepEqual(p.errors, []);
});

test("in the side panel's width everything follows the picture, and Send stays in reach", { skip }, async () => {
  for (const [w, h] of [[820, 960], [560, 960], [420, 800]]) {
    await open("Film", Array.from({ length: 9 }, (_, i) => note("n" + i, i + 1, "film-r02", { t: i / 2 })), w, h);
    const v = await p.rect("#viewer"), t = await p.rect("#vtrack"), c = await p.rect("#ctl"); near(v.w, w, 16, "edge to edge"); assert.ok(t.y >= v.y + v.h && c.y >= t.y + t.h, "in order");
    await p.eval(`document.querySelector(".work").scrollTop = 9999; true`); await p.sleep(100);
    const s = await p.rect("#sendClaude"); assert.ok(s.y >= 0 && s.y + s.h <= h && s.x + s.w <= w, w + ": Send in the window: " + JSON.stringify(s));
  }
  assert.deepEqual(p.errors, []);
});
