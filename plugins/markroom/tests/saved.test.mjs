// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The saved copy (snapshot_board.mjs): everything on the board, in one file that can't change.
//   node --test tests/saved.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { BROWSER, HAS_FFMPEG, SKILL, makeMixedBoard, mp4, openBrowser, png } from "./helpers.mjs";

const skip = !BROWSER ? "no Edge or Chrome found" : !HAS_FFMPEG ? "no ffmpeg found" : false;
const PIC = "a".repeat(32), VID = "b".repeat(32), OV = "c".repeat(32);

test("a saved copy keeps marks, notes, replies, and the pictures and videos in notes and whole-file boxes", { skip }, async () => {
  const { dir, board } = makeMixedBoard({ size: [400, 300] }), at = (n) => path.join(dir, n), json = (n, v) => { fs.writeFileSync(at(n), JSON.stringify(v)); return at(n); };
  const marks = json("marks.json", [{ id: "m1", version: 1, data: { v: 2, n: 1, img: "one", text: "with files", status: "done", reply: "Changed", at: "2026-01-01T00:00:00Z", by: "u", atts: [PIC], vids: [VID], items: [{ kind: "box", color: "red", x: 40, y: 40, x2: 200, y2: 160 }] } },
    { id: "m2", version: 1, data: { v: 2, n: 2, img: "clip", text: "at a moment", status: "open", at: "2026-01-01T00:00:00Z", by: "u", t: 1, items: [] } }]);
  const overall = json("overall.json", [{ id: "one", version: 1, data: { img: "one", text: "", status: "done", reply: "Seen", atts: [OV] } }]);
  fs.mkdirSync(at("assets")); fs.writeFileSync(at(`assets/${PIC}.png`), png(20, 20)); mp4(at(`assets/${VID}.mp4`), 1);
  const save = (out, extra = []) => spawnSync(process.execPath, [path.join(SKILL, "scripts", "snapshot_board.mjs"), "--board", board, "--marks", marks, "--overall", overall, ...extra, "--out", out], { encoding: "utf8" });
  const part = save(at("part.html"), ["--assets", at("assets")]);
  assert.equal(part.status, 0, part.stderr);
  assert.ok(part.stderr.includes(OV) && !part.stderr.includes(PIC), "names only the file that is missing: " + part.stderr);
  fs.writeFileSync(at(`assets/${OV}.png`), png(20, 20, [10, 90, 200]));
  const full = save(at("full.html"), ["--assets", at("assets")]);
  assert.equal(full.stderr, "");
  const b = await openBrowser();
  try {
    await b.page.goto("file:///" + at("full.html").split(path.sep).join("/") + "#open-one");
    assert.ok(await b.page.until(`document.querySelectorAll(".card:not([hidden])").length === 1`), "the image's note");
    assert.match(await b.page.eval(`document.querySelector(".card").textContent`), /Changed/);
    assert.ok(await b.page.until(`[...document.querySelectorAll(".card .pic img")].some((i) => i.naturalWidth === 20)`), "its picture shows");
    assert.ok(await b.page.until(`document.querySelector(".card .pic video")?.readyState >= 1`), "its video loads");
    assert.ok(await b.page.until(`document.querySelector("#ovPics img")?.naturalWidth === 20`), "the whole-file box's picture");
    assert.match(await b.page.eval(`document.getElementById("ovReply").textContent + document.getElementById("ovState").textContent`), /Seen.*Done/s);
    assert.equal(await b.page.eval(`document.getElementById("ovState").hidden`), false);
    assert.equal(await b.page.eval(`document.querySelectorAll(".picx").length`), 0, "nothing can be taken off");
    await b.page.eval(`document.querySelector('.imgtab[data-group="clip"]').click(); true`);
    assert.ok(await b.page.until(`document.getElementById("vid").readyState >= 2 && document.querySelectorAll("#vpins .vpin").length === 1`), "the video tab and its note");
    assert.deepEqual(b.page.errors, []);
  } finally { await b.close(); }
});
