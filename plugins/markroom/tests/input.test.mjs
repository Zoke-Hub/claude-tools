// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The board page used as a reviewer uses it: real mouse drags, clicks and keys on the mock runtime, image and video tabs.
//   node --test tests/input.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { BROWSER, CONNECTED, HAS_FFMPEG, makeMixedBoard, mockPage, openBrowser } from "./helpers.mjs";

const skip = !BROWSER ? "no Edge or Chrome found" : !HAS_FFMPEG ? "no ffmpeg found" : false;
let b = null, p = null, url = null;
test.before(async () => {
  if (skip) return;
  b = await openBrowser(); p = b.page;
  url = mockPage(makeMixedBoard({ size: [960, 540], secs: 6 }).board);
});
test.after(async () => { if (b) await b.close(); });

const notes = () => p.eval(`[...window.__docs].filter(([k]) => k.startsWith("marks/")).map(([k, d]) => ({ id: k.slice(6), ...d }))`);
const visible = (sel) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
// opens the board fresh on one of its tabs; at(fx, fy) is a point on the picture, as a share of its width and height
let at = null;
async function open(tab) {
  await p.goto("about:blank"); await p.goto(url);
  await p.eval(`localStorage.clear(); true`);
  assert.ok(await p.until(CONNECTED), "connects");
  await p.eval(`document.querySelector('.imgtab[data-group="${tab}"]').click(); true`);
  assert.ok(await p.until(tab === "clip" ? `document.getElementById("vid").readyState >= 2` : `document.getElementById("img").naturalWidth > 0`), "the file loads");
  await p.eval(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`);   // the page places a file it opens in its next frame
  await p.sleep(150);
  const r = await p.rect(tab === "clip" ? "#vid" : "#img");
  at = (fx, fy) => [r.x + r.w * fx, r.y + r.h * fy];
}
const near = (a, z, by, what) => assert.ok(Math.abs(a - z) <= by, `${what}: ${a}, expected about ${z}`);

test("five kinds of mark made one after another gather into one note, with its comment", { skip }, async () => {
  await open("one");
  await p.key("m"); await p.click(...at(0.2, 0.3));
  await p.key("a"); await p.drag([at(0.3, 0.7), at(0.5, 0.4)]);
  await p.key("b"); await p.drag([at(0.8, 0.6), at(0.6, 0.2)]);          // up and to the left: the box still ends up the right way round
  await p.key("d"); await p.drag([at(0.1, 0.8), at(0.15, 0.7), at(0.2, 0.85)]);
  await p.key("t"); await p.click(...at(0.4, 0.8));
  assert.ok(await p.until(`!document.getElementById("tedit").hidden`), "the words can be typed on the image");
  await p.type("words here"); await p.key("Enter");
  await p.sleep(100);
  let [n, ...rest] = await notes();
  assert.equal(rest.length, 0, "one note");
  assert.deepEqual(n.items.map((i) => i.kind), ["pin", "arrow", "box", "pen", "text"]);
  near(n.items[0].x, 192, 2, "marker x"); near(n.items[0].y, 162, 2, "marker y");
  assert.ok(n.items[2].x < n.items[2].x2 && n.items[2].y < n.items[2].y2);
  assert.equal(n.items[4].label, "words here");
  assert.ok(await visible("#doneBtn"), "Done beside the marks");
  await p.press("#doneBtn");
  assert.ok(await p.until(`document.activeElement === document.getElementById("popText")`), "the comment box is ready to type");
  await p.type("move this up"); await p.key("Enter");
  assert.ok(await p.until(`window.__docs.get("marks/${n.id}").text === "move this up"`), "the comment is saved");
  assert.equal(await visible("#pop"), false, "Enter closes the box");
  await p.key("m"); await p.click(...at(0.9, 0.9)); await p.sleep(100);
  assert.deepEqual((await notes()).map((x) => x.n), [1, 2], "the next mark starts note 2");
  assert.deepEqual(p.errors, []);
});

test("a drag moves the whole note, Alt + drag one mark, and undo takes each back", { skip }, async () => {
  await open("one");
  await p.key("m"); await p.click(...at(0.3, 0.5)); await p.click(...at(0.6, 0.5));
  await p.key("Escape"); await p.key("v"); await p.sleep(100);
  const xs = async () => (await notes())[0].items.map((i) => i.x), before = await xs();
  const head = (i) => p.eval(`(() => { const r = document.querySelectorAll(".pin .head")[${i}].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const by = async (i, held) => { const [x, y] = await head(i); await p.drag([[x, y], [x + 60, y]], held); await p.sleep(100); };
  await by(0, 0);
  const moved = await xs();
  assert.ok(moved[0] > before[0] + 20 && moved[1] - moved[0] === before[1] - before[0], "both moved together: " + moved);
  await p.key("Escape"); await p.sleep(500);
  await by(0, 1);
  const one = await xs();
  assert.ok(one[0] > moved[0] + 20 && one[1] === moved[1], "only one moved: " + one);
  await p.key("z", { held: 2 }); await p.sleep(100); assert.deepEqual(await xs(), moved);
  await p.key("z", { held: 2 }); await p.sleep(100); assert.deepEqual(await xs(), before);
  assert.deepEqual(p.errors, []);
});

test("Delete removes a note, undo brings it back in full, Mark done and Reopen are saved", { skip }, async () => {
  await open("one");
  await p.key("m"); await p.click(...at(0.5, 0.5)); await p.key("Enter"); await p.type("keep me"); await p.key("Enter"); await p.sleep(100);
  const id = (await notes())[0].id;
  await p.eval(`document.querySelector(".card .show").click(); true`); await p.sleep(100);
  await p.key("Delete"); await p.sleep(100);
  assert.equal((await notes()).length, 0, "deleted");
  await p.key("z", { held: 2 });
  assert.ok(await p.until(`window.__docs.get("marks/${id}")?.text === "keep me"`), "back with its words");
  const btn = (word) => p.eval(`[...document.querySelectorAll(".card button")].find((x) => x.textContent.trim() === ${JSON.stringify(word)}).click(); true`);
  await btn("Mark done"); assert.ok(await p.until(`window.__docs.get("marks/${id}").status === "done"`));
  await btn("Reopen"); assert.ok(await p.until(`window.__docs.get("marks/${id}").status === "open"`));
  assert.deepEqual(p.errors, []);
});

test("holding E hides the marks, letting go shows them; Shift + E switches", { skip }, async () => {
  await open("one");
  await p.key("m"); await p.click(...at(0.5, 0.5)); await p.key("Escape"); await p.sleep(100);
  const shown = async () => { await p.sleep(80); return p.eval(`[...document.querySelectorAll("#labels .pin")].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length`); };
  assert.equal(await shown(), 1);
  await p.key("e", { up: false }); assert.equal(await shown(), 0, "hidden while E is held");
  await p.key("e", { down: false }); assert.equal(await shown(), 1, "back when it's let go");
  await p.key("E", { held: 8 }); assert.equal(await shown(), 0, "Shift + E hides");
  await p.key("E", { held: 8 }); assert.equal(await shown(), 1, "and shows again");
  assert.deepEqual(p.errors, []);
});

test("a reply from Claude arrives while the reviewer types, and their words stay", { skip }, async () => {
  await open("one");
  await p.key("m"); await p.click(...at(0.5, 0.5)); await p.key("Enter"); await p.type("first"); await p.key("Enter"); await p.sleep(150);
  const id = (await notes())[0].id;
  await p.eval(`document.querySelector(".card .show").click(); document.getElementById("popText").focus(); true`);
  await p.type(" and more");
  await p.eval(`window.__remote.update("marks/${id}", { reply: "On it", awaiting: "r02" }); true`); await p.sleep(50);
  assert.match(await p.eval(`document.getElementById("popText").value`), /and more/);
  assert.ok(await p.until(`(window.__docs.get("marks/${id}").text || "").includes("and more")`), "saved");
  assert.equal(await p.eval(`window.__docs.get("marks/${id}").reply`), "On it");
  assert.match(await p.eval(`document.querySelector(".card").textContent`), /On it/);
  assert.deepEqual(p.errors, []);
});

test("video: a note typed at the playhead, one with a mark, and one over a range", { skip }, async () => {
  await open("clip");
  for (let i = 0; i < 10; i++) { await p.key("ArrowRight"); await p.sleep(40); }
  await p.until(`!document.getElementById("vid").seeking`);
  await p.key("c"); await p.type("at ten frames"); await p.key("Enter"); await p.sleep(150);
  let ns = await notes();
  assert.equal(ns.length, 1); near(ns[0].t, 0.4, 0.001, "time"); assert.equal(ns[0].tc, "00:00:10");
  await p.key("ArrowRight", { held: 8 }); await p.until(`!document.getElementById("vid").seeking`); await p.sleep(100);
  await p.key("b"); await p.drag([at(0.2, 0.2), at(0.5, 0.6)]); await p.sleep(100);
  assert.ok(await visible("#doneBtn"), "Done beside the box");
  await p.press("#doneBtn"); await p.type("this box"); await p.key("Enter"); await p.sleep(150);
  await p.key("i"); await p.key("ArrowRight", { held: 8 }); await p.until(`!document.getElementById("vid").seeking`); await p.sleep(100);
  await p.key("c"); await p.type("all of this"); await p.key("Enter"); await p.sleep(150);
  ns = (await notes()).sort((x, y) => x.n - y.n);
  assert.deepEqual(ns.map((m) => [m.text, m.items.length]), [["at ten frames", 0], ["this box", 1], ["all of this", 0]]);
  near(ns[1].t, 1.4, 0.001, "marked at"); near(ns[2].t, 1.4, 0.001, "range from"); near(ns[2].t2, 2.4, 0.001, "range to");
  assert.equal(await p.eval(`document.querySelectorAll("#vpins .vpin:not(.vend)").length + "/" + document.querySelectorAll("#vpins .vend").length`), "2/2");
  // drag the first pin along the timeline, then take it back
  const r = await p.rect("#vpins .vpin"), tr = await p.rect("#vtrack");
  await p.drag([[r.x + r.w / 2, r.y + r.h / 2], [r.x + r.w / 2 + tr.w / 6, r.y + r.h / 2]]); await p.sleep(200);
  near((await notes()).find((m) => m.n === 1).t, 1.4, 0.1, "the pin's note moved a second");
  await p.key("z", { held: 2 }); await p.sleep(100);
  near((await notes()).find((m) => m.n === 1).t, 0.4, 0.001, "and back");
  assert.deepEqual(p.errors, []);
});

test("video: Space plays and pauses, N doubles the speed, and marking pauses it", { skip }, async () => {
  await open("clip");
  await p.key(" "); assert.ok(await p.until(`!document.getElementById("vid").paused`), "plays");
  await p.key("n"); assert.equal(await p.eval(`document.getElementById("vid").playbackRate`), 2);
  await p.key("m"); await p.click(...at(0.5, 0.5));
  assert.ok(await p.until(`document.getElementById("vid").paused`), "marking pauses it");
  const [n] = await notes();
  near(n.t, await p.eval(`document.getElementById("vid").currentTime`), 0.021, "the mark is on the frame shown");
  assert.deepEqual(p.errors, []);
});

test("video: N is 2× only while it plays: pausing goes back, N on a paused video plays it at 2×, a chosen 2× stays", { skip }, async () => {
  await open("clip");
  const rate = () => p.eval(`document.getElementById("vid").playbackRate`), paused = (is) => p.until(`document.getElementById("vid").paused === ${is}`);
  const choose = (r) => p.eval(`(() => { const s = document.getElementById("vspeedSel"); s.value = "${r}"; s.dispatchEvent(new Event("change")); })()`);
  await p.key("n"); assert.ok(await paused(false), "N on a paused video plays it"); assert.equal(await rate(), 2);
  await p.key(" "); assert.ok(await paused(true)); assert.ok(await p.until(`document.getElementById("vid").playbackRate === 1`), "pausing goes back to normal");
  await p.key(" "); assert.ok(await paused(false)); assert.equal(await rate(), 1, "Space plays at the normal speed");
  await p.key("n"); assert.equal(await rate(), 2); await p.key("n"); assert.equal(await rate(), 1, "N again while playing: back");
  await choose(2); await p.key(" "); assert.ok(await paused(true)); await p.sleep(100); assert.equal(await rate(), 2, "a 2× picked in the menu stays");
  assert.deepEqual(p.errors, []);
});

// ---------- found on the full test of 2026-12-26 ----------
test("a video at 23.976 or 29.97 fps shows whole-number timecodes that keep to the clock", { skip }, async () => {
  for (const [rate, base] of [["30000/1001", 30], ["24000/1001", 24]]) {
    const u = mockPage(makeMixedBoard({ size: [96, 54], secs: 4, rate }).board, `window.__seed = ${JSON.stringify([["marks/f1", { v: 2, n: 1, img: "clip", text: "x", status: "open", at: "2026-01-01T00:00:00Z", by: "u_me", items: [], t: 2 * 1001 / 1000, tc: "" }]])};`);
    await p.goto(u); assert.ok(await p.until(CONNECTED));
    await p.eval(`document.querySelector('.imgtab[data-group="clip"]').click(); true`);
    assert.ok(await p.until(`document.getElementById("vid").readyState >= 2`));
    await p.press("#vprev"); await p.sleep(100);                             // to the start (a place kept from the last board may open it further in)
    for (let i = 0; i < 3; i++) { await p.key("ArrowRight"); await p.until(`!document.getElementById("vid").seeking`); await p.sleep(60); }
    assert.equal((await p.eval(`document.getElementById("vtc").textContent`)).split(" ")[0], "00:00:03", rate);
    assert.equal(await p.until(`document.querySelector(".card .where")?.textContent.trim()`), "00:02:00", rate + ": " + base + " frames to a second");
  }
  assert.deepEqual(p.errors, []);
});

for (const [w, h] of [[1024, 768], [1280, 720], [1440, 900]])
  test(`at ${w} × ${h} the board fits its window on a video tab: no page scroll, Send and a note card in view`, { skip }, async () => {
    await p.size(w, h);
    try {
      await open("clip");
      await p.key("c"); await p.type("a note"); await p.key("Enter"); await p.sleep(200);
      await p.eval(`document.querySelector('[data-scope="all"]').click(); true`); await p.sleep(100);   // the longer Send label
      // the panel may scroll by itself in the shortest windows: the list is measured above the foot, scrolled to its end
      const d = await p.eval(`(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), e = document.documentElement, over = [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight];
        const send = r("#copyAll").bottom, copy = r("#copyAll").right; document.getElementById("side").scrollTop = 9999;
        return { over, send, copy, list: r(".notes-foot").top - Math.max(r("#notesList").top, r("#side").top), w: innerWidth, h: innerHeight }; })()`);
      assert.deepEqual(d.over, [0, 0], "the page itself doesn't scroll: " + JSON.stringify(d));
      assert.ok(d.send <= d.h && d.copy <= d.w, "Send and Copy are in the window: " + JSON.stringify(d));
      assert.ok(d.list >= 90, "room for a note card: " + JSON.stringify(d));
    } finally { await p.size(1400, 900); }
  });

test("no window width makes the page slide sideways, with the save state showing", { skip }, async () => {
  try {
    await p.size(1400, 900); await open("clip");
    const wide = [];
    for (const w of [1100, 1080, 1052, 1024, 1001, 1000, 940, 861, 860, 731, 730, 601, 420]) {
      await p.size(w, 800); await p.sleep(60);
      const over = await p.eval(`(() => { const s = document.getElementById("save"), was = [s.textContent, s.hidden]; s.hidden = false; s.textContent = "Connecting…";
        const e = document.documentElement, d = e.scrollWidth - e.clientWidth; s.textContent = was[0]; s.hidden = was[1]; return d; })()`);
      if (over > 0) wide.push(w + ": " + over);
    }
    assert.deepEqual(wide, []);
  } finally { await p.size(1400, 900); }
});

test("in a short window a mark picked on the picture brings its card into view, and a video's note box stays in place", { skip }, async () => {
  const many = (img, extra) => Array.from({ length: 8 }, (_, i) => [`marks/${img}${i}`, { v: 2, n: i + 1, img, text: "note " + i, status: "open", at: "2026-01-01T00:00:00Z", by: "u_me",
    items: [{ kind: "pin", color: "red", x: 15 + i * 9, y: 30 }], ...extra }]);
  await p.size(1280, 720);
  try {
    await p.goto(mockPage(makeMixedBoard({ size: [96, 54] }).board, `window.__seed = ${JSON.stringify([...many("one", {}), ...many("clip", { t: 0, tc: "00:00:00" })])};`));
    assert.ok(await p.until(CONNECTED));
    for (const tab of ["one", "clip"]) {
      await p.eval(`document.querySelector('.imgtab[data-group="${tab}"]').click(); true`); await p.sleep(300);
      if (tab === "clip") { await p.until(`document.getElementById("vid").readyState >= 2`); await p.press("#vprev"); await p.sleep(200); }
      await p.press(`#labels .head[data-id="${tab}7"]`); await p.sleep(900);
      const d = await p.eval(`(() => { const r = (e) => e.getBoundingClientRect(), c = r(document.querySelector(".card.sel")), box = document.getElementById("compose");
        return { sel: document.querySelector(".card.sel .num").textContent, top: c.top, bottom: c.bottom, from: box.hidden ? r(document.getElementById("side")).top : r(box).bottom, to: r(document.querySelector(".notes-foot")).top,
          box: box.hidden ? null : r(box).top - r(document.getElementById("side")).top }; })()`);
      assert.equal(d.sel, "8");
      assert.ok(d.top >= d.from - 1 && d.bottom <= d.to + 1, tab + ": the card is in view: " + JSON.stringify(d));
      if (tab === "clip") near(d.box, 0, 1, "the note box is at the top of the panel");
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.size(1400, 900); }
});
