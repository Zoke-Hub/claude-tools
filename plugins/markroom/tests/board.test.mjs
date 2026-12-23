// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The board page in a headless browser (Edge or Chrome) on the mock runtime (assets/mock-runtime.js).
//   node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { BROWSER, HAS_FFMPEG, makeBoard, makeMixedBoard, mockPage, openBrowser } from "./helpers.mjs";

const skip = BROWSER ? false : "no Edge or Chrome found";
let b = null;
test.before(async () => { if (!skip) b = await openBrowser(); });
test.after(async () => { if (b) await b.close(); });

const note = (id, n, by, img) => [`marks/${id}`, { v: 2, n, img, text: "note " + n, status: "open", at: "2026-01-01T00:00:00Z", by,
  items: [{ kind: "pin", color: "red", x: 10 + n, y: 10 }] }];
const seeded = (docs) => `window.__seed = ${JSON.stringify(docs)};`;
const connected = `["idle", "saved"].includes(document.getElementById("save").dataset.state)`;

test("a board opens with its notes and no script errors", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30], Two: [40, 30] });
  await b.page.goto(mockPage(board, seeded([note("m1", 1, "u_me", "two"), note("m2", 2, "u_me", "two")])));
  assert.ok(await b.page.until(connected), "connects to the store");
  assert.equal(await b.page.eval(`document.querySelectorAll("#cards .card").length`), 2);
  assert.deepEqual(b.page.errors, []);
});

test("typing in a note asks for the authors' names once, not on every keystroke", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  await b.page.goto(mockPage(board, seeded([note("m1", 1, "u_me", "one"), note("m2", 2, "u_other", "one")])));
  assert.ok(await b.page.until(connected));
  assert.ok(await b.page.until(`[...document.querySelectorAll(".card .who")].some((e) => e.textContent.includes("Client"))`), "the other author's name shows");
  const calls = await b.page.eval(`(async () => {
    const u = await window.claude.use("user"), orig = u.profiles; window.__pc = 0;
    u.profiles = (...a) => { window.__pc++; return orig(...a); };
    const ta = document.querySelector(".card textarea");
    for (let i = 0; i < 5; i++) { ta.value += "x"; ta.dispatchEvent(new Event("input")); }
    await new Promise((r) => setTimeout(r, 200));
    return window.__pc; })()`);
  assert.equal(calls, 0);
  assert.deepEqual(b.page.errors, []);
});

test("a live round removed while its notice waits for a note doesn't open afterwards", { skip }, async () => {
  const { board } = makeBoard({ "Shot r01": [40, 30] }, ["--group", "Shot"]);
  await b.page.goto(mockPage(board));
  assert.ok(await b.page.until(connected));
  const src0 = await b.page.eval(`document.getElementById("img").getAttribute("src")`);
  await b.page.eval(`document.getElementById("overall").focus(); window.__remote.set("rounds/shot-r02", { label: "Shot r02",
    src: "0123456789abcdef0123456789abcdef", w: 40, h: 30, added: "2099-01-01T00:00:00Z", group: "Shot" }); true`);
  assert.ok(await b.page.until(`!document.getElementById("newRound").hidden`), "the notice waits for the note");
  await b.page.eval(`window.__remote.delete("rounds/shot-r02"); true`);
  assert.ok(await b.page.until(`document.getElementById("newRound").hidden`, 1500), "the notice goes with the round");
  await b.page.eval(`document.getElementById("overall").blur(); true`);
  await b.page.sleep(800);
  assert.equal(await b.page.eval(`document.getElementById("img").getAttribute("src")`), src0, "the file on screen stays");
  assert.deepEqual(b.page.errors, []);
});

// ---------- the held changes of 2026-12-18 ----------
const vskip = skip || (HAS_FFMPEG ? false : "no ffmpeg found");
const textNote = (id, n, img, extra = {}) => [`marks/${id}`, Object.assign({ v: 2, n, img, text: "keep this note", status: "open",
  at: "2026-01-01T00:00:00Z", by: "u_me", items: [{ kind: "text", color: "red", x: 20, y: 20, label: "words" }] }, extra)];
const copied = `(async () => { window.__copied = null; navigator.clipboard.writeText = async (t) => { window.__copied = t; };
  document.getElementById("copyAll").click(); await new Promise((r) => setTimeout(r, 50)); return window.__copied; })()`;

test("Copy all notes calls a video's whole-file note 'Whole video:' and an image's 'Whole image:'", { skip: vskip }, async () => {
  const { board } = makeMixedBoard();
  await b.page.goto(mockPage(board, seeded([["overall/clip", { status: "open", text: "the whole clip" }], ["overall/one", { status: "open", text: "the whole picture" }]])));
  assert.ok(await b.page.until(connected));
  const text = await b.page.eval(copied);
  assert.match(text, /Whole video: the whole clip/);
  assert.match(text, /Whole image: the whole picture/);
  assert.deepEqual(b.page.errors, []);
});

test("Show on the image: one short, small swell; with reduced motion a still ring instead", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  await b.page.goto(mockPage(board, seeded([note("m1", 1, "u_me", "one")])));
  assert.ok(await b.page.until(connected));
  const peak = await b.page.eval(`(() => { for (const sh of document.styleSheets) for (const r of sh.cssRules) if (r.type === CSSRule.KEYFRAMES_RULE && r.name === "pulse")
    return Math.max(...[...r.cssRules].map((k) => +((/scale\\(([\\d.]+)\\)/.exec(k.style.transform) || [0, 1])[1]))); })()`);
  assert.ok(peak > 1 && peak <= 1.2, "the swell stays small: " + peak);
  const look = `(async () => { document.querySelector(".card .show").click();
    for (let i = 0; i < 20 && !document.querySelector(".pulse .head"); i++) await new Promise((r) => requestAnimationFrame(r));
    const h = document.querySelector(".pulse .head"); if (!h) return null; const cs = getComputedStyle(h);
    return { name: cs.animationName, dur: cs.animationDuration, count: cs.animationIterationCount, ring: cs.boxShadow }; })()`;
  const moving = await b.page.eval(look);
  assert.equal(moving.name, "pulse");
  assert.equal(moving.dur, "0.3s");
  assert.equal(moving.count, "1");
  assert.ok(await b.page.until(`!document.querySelector(".pulse")`, 1000), "the cue is over within a second");
  await b.page.reducedMotion(true);
  try {
    const still = await b.page.eval(look);
    assert.equal(still.name, "none");
    assert.match(still.ring, /7px/, "a still accent ring: " + still.ring);
  } finally { await b.page.reducedMotion(false); }
  assert.deepEqual(b.page.errors, []);
});

// double-clicks the note's text mark, clears its words and presses Enter
const clearWords = async (id) => {
  const r = await b.page.until(`(() => { const e = document.querySelector('.tlabel[data-id="${id}"]'); if (!e) return null; const q = e.getBoundingClientRect(); return { x: q.left + 6, y: q.top + q.height / 2 }; })()`);
  assert.ok(r, "the text mark shows");
  await b.page.click(r.x, r.y, 2);
  assert.ok(await b.page.until(`!document.getElementById("tedit").hidden`), "the words open for editing");
  await b.page.eval(`(() => { const t = document.getElementById("tedit"); t.value = "";
    t.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return true; })()`);
  await b.page.sleep(150);
};

test("clearing the words of a video note's only text mark keeps the note, its written note and pictures", { skip: vskip }, async () => {
  const { board } = makeMixedBoard();
  const pic = "0123456789abcdef0123456789abcdef";
  await b.page.goto(mockPage(board, seeded([textNote("v1", 1, "clip", { t: 0.5, tc: "00:00:00:12", atts: [pic] })])));
  assert.ok(await b.page.until(connected));
  await b.page.eval(`document.querySelector('.imgtab[data-group="clip"]').click(); true`);
  await b.page.until(`document.querySelectorAll(".card").length === 1`);
  await b.page.eval(`document.querySelector(".card .show").click(); true`);
  await clearWords("v1");
  const doc = await b.page.eval(`window.__docs.get("marks/v1") || null`);
  assert.ok(doc, "the note is still stored");
  assert.equal(doc.text, "keep this note");
  assert.deepEqual(doc.atts, [pic]);
  assert.equal(doc.items.length, 0, "only the text mark went");
  assert.equal(await b.page.eval(`document.querySelectorAll(".card").length`), 1);
  assert.deepEqual(b.page.errors, []);
});

test("clearing the words of one of an image note's two marks keeps the note and its other mark", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  const two = textNote("i1", 1, "one"); two[1].items.push({ kind: "pin", color: "red", x: 30, y: 25 });
  await b.page.goto(mockPage(board, seeded([two])));
  assert.ok(await b.page.until(connected));
  await clearWords("i1");
  const doc = await b.page.eval(`window.__docs.get("marks/i1") || null`);
  assert.ok(doc && doc.items.length === 1 && doc.items[0].kind === "pin");
  assert.deepEqual(b.page.errors, []);
});

// ---------- videos attached to notes ----------
// drops files (made in the page by `make`, an expression giving File[]) on the element `sel`
const dropOn = (sel, make) => `(async () => { const dt = new DataTransfer(); for (const f of await (${make})) dt.items.add(f);
  document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true })); return true; })()`;
// the board's own test clip as a File (the page is a file:// copy, read with XHR)
const clipFile = `new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open("GET", document.querySelector('.imgtab[data-group="clip"] img').src.replace(/\\.poster\\.jpg$/, ".mp4"));
  x.responseType = "blob"; x.onload = () => ok([new File([x.response], "take.mp4", { type: "video/mp4" })]); x.onerror = no; x.send(); })`;

test("a video dropped into a note uploads, shows a thumbnail with a play icon, plays large, and is listed and removable", { skip: vskip }, async () => {
  const { board } = makeMixedBoard();
  await b.page.goto(mockPage(board, seeded([note("m1", 1, "u_me", "one")])));
  assert.ok(await b.page.until(connected));
  await b.page.eval(dropOn(".card textarea", clipFile));
  const id = await b.page.until(`(window.__docs.get("marks/m1").vids || [])[0]`);
  assert.ok(id, "the note keeps the video's asset id");
  assert.ok(await b.page.eval(`!!window.__assets[${JSON.stringify(id)}]`), "uploaded to the asset store");
  assert.deepEqual(await b.page.eval(`window.__docs.get("marks/m1").atts`), [], "not listed as a picture");
  assert.ok(await b.page.until(`document.querySelector(".card .pic.vid video[data-vid]")?.readyState >= 1`), "the thumbnail loads the video's first frame");
  assert.ok(await b.page.eval(`!!document.querySelector(".card .pic.vid .play svg")`), "a play icon (an SVG) over it");
  assert.match(await b.page.eval(copied), /\[\+1 video\]/);
  await b.page.eval(`document.querySelector(".card .pic.vid video").click(); true`);
  assert.ok(await b.page.until(`!document.getElementById("picView").hidden && !document.getElementById("picViewVid").hidden && document.getElementById("picViewImg").hidden`), "plays in the large view");
  assert.equal(await b.page.eval(`document.getElementById("picViewVid").controls`), true);
  await b.page.eval(`document.getElementById("picViewVid").click(); true`);
  assert.equal(await b.page.eval(`document.getElementById("picView").hidden`), false, "a click on the video itself (its controls) keeps it open");
  await b.page.eval(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); true`);
  assert.ok(await b.page.until(`document.getElementById("picView").hidden`), "Escape closes it");
  await b.page.eval(`document.querySelector(".card .pic.vid .picx").click(); true`);
  assert.ok(await b.page.until(`(window.__docs.get("marks/m1").vids || []).length === 0`), "removed from the note");
  assert.deepEqual(b.page.errors, []);
});

test("a video over the store's limit isn't uploaded and the page says so plainly", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  await b.page.goto(mockPage(board, seeded([note("m1", 1, "u_me", "one")])));
  assert.ok(await b.page.until(connected));
  await b.page.eval(dropOn(".card textarea", `[new File([new Uint8Array(33 * 1048576)], "long take.mov", { type: "video/quicktime" })]`));
  assert.match(await b.page.until(`document.getElementById("toast").textContent.includes("MB") && document.getElementById("toast").textContent`), /“long take\.mov” is over 20 MB/);
  assert.equal(await b.page.eval(`Object.keys(window.__assets).length`), 0);
  assert.deepEqual(await b.page.eval(`window.__docs.get("marks/m1").vids || []`), []);
  assert.deepEqual(b.page.errors, []);
});

test("a video dropped into the whole-file box is kept on that file's whole-file note and sent with it", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  await b.page.goto(mockPage(board));
  assert.ok(await b.page.until(connected));
  await b.page.eval(dropOn("#overall", `[new File([new Uint8Array(64)], "ref.webm", { type: "video/webm" })]`));
  assert.ok(await b.page.until(`(window.__docs.get("overall/one")?.vids || []).length === 1`), "stored on overall/one");
  assert.ok(await b.page.until(`!document.getElementById("ovPics").hidden && !!document.querySelector("#ovPics .pic.vid")`));
  assert.match(await b.page.eval(copied), /Whole image: \(attachments only\) \[\+1 video\]/);
  assert.deepEqual(b.page.errors, []);
});

test("with a file too big beside one that fits, the one that fits is added and the page still says what wasn't", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  await b.page.goto(mockPage(board, seeded([note("m1", 1, "u_me", "one")])));
  assert.ok(await b.page.until(connected));
  await b.page.eval(dropOn(".card textarea", `[new File([new Uint8Array(33 * 1048576)], "long.mp4", { type: "video/mp4" }), new File([new Uint8Array(64)], "short.mp4", { type: "video/mp4" })]`));
  assert.ok(await b.page.until(`(window.__docs.get("marks/m1").vids || []).length === 1`));
  assert.match(await b.page.until(`document.getElementById("toast").textContent.includes("added to") && document.getElementById("toast").textContent`), /Video added to #1\. “long\.mp4” is over 20 MB/);
  assert.deepEqual(b.page.errors, []);
});

test("Shift + / fits the image, and 0 no longer does", { skip }, async () => {
  const { board } = makeBoard({ One: [40, 30] });
  await b.page.goto(mockPage(board, seeded([])));
  assert.ok(await b.page.until(connected));
  const pressed = (init) => b.page.eval(`(() => { let n = 0; const f = document.getElementById("fit"), on = () => n++;
    f.addEventListener("click", on); document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...${JSON.stringify(init)} }));
    f.removeEventListener("click", on); return n; })()`);
  assert.equal(await pressed({ key: "?", code: "Slash", shiftKey: true }), 1, "Shift + / presses Fit");
  assert.equal(await pressed({ key: "0", code: "Digit0" }), 0, "0 does nothing");
  assert.equal(await pressed({ key: "/", code: "Slash" }), 0, "/ alone does nothing");
});
