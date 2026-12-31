// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Used with a real mouse: tabs reordered from All tabs, a timeline drag that goes on past its edge, the notes' width; and the
// viewer's own shortcuts kept over an update.
//   node --test tests/comfort.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { BROWSER, CONNECTED, HAS_FFMPEG, build, makeBoard, mockPage, mp4, openBrowser, png, tmpDir } from "./helpers.mjs";
import { shortcuts } from "../skills/markroom/scripts/shortcuts.mjs";

const skip = !BROWSER ? "no browser found" : !HAS_FFMPEG ? "no ffmpeg found" : false;
let b = null, p = null, many = null, film = null, home = null;
test.before(async () => {
  if (skip) return; b = await openBrowser(); p = b.page; await p.size(1300, 800);
  many = makeBoard(Object.fromEntries(Array.from({ length: 14 }, (_, i) => ["File number " + (i + 1), [320, 180]]))).board;
  const dir = tmpDir("film"); home = tmpDir("home"); film = path.join(dir, "board"); build(["--out", film, "--title", "Film", mp4(path.join(dir, "Clip.mp4"), 20)], home);
});
test.after(async () => { if (b) await b.close(); });
const open = async (board, keep) => { await p.goto("about:blank"); await p.goto(mockPage(board)); if (!keep) await p.eval(`localStorage.clear(); true`); if (!keep) await p.goto(mockPage(board)); assert.ok(await p.until(CONNECTED)); await p.sleep(300); };
const tabs = () => p.eval(`[...document.querySelectorAll(".imgtab")].map((x) => x.dataset.group)`);

test("a row dragged in All tabs moves its tab, the keys do too, and a click still opens the tab", { skip }, async () => {
  await open(many); const was = await tabs(); await p.press("#allBtn"); await p.sleep(100);
  await p.eval(`document.getElementById("allMenu").scrollTop = 0; true`);
  const row = (i) => p.eval(`(() => { const r = document.querySelectorAll("#allList li.can")[${i}].getBoundingClientRect(); return [r.left + 120, r.top + r.height / 2]; })()`), a = await row(1), z = await row(4);
  await p.drag([a, [a[0], a[1] + 20], z]); await p.sleep(300);
  const want = was.slice(); want.splice(4, 0, want.splice(1, 1)[0]); assert.deepEqual(await tabs(), want); assert.equal(await p.eval(`document.getElementById("allMenu").hidden`), false, "the list stays open");
  assert.deepEqual(await p.eval(`window.__docs.get("layout/tabs").order`), want, "saved for everyone");
  await p.eval(`document.querySelector('#allList [data-g="${want[4]}"]').focus(); true`); await p.key("ArrowUp", { held: 9 }); await p.sleep(100);
  const up = want.slice(); up.splice(3, 0, up.splice(4, 1)[0]); assert.deepEqual(await tabs(), up);
  await p.click(...(await row(2))); await p.sleep(200); assert.equal(await p.eval(`document.querySelector('.imgtab[aria-current="true"]').dataset.group`), up[2]);
  await p.press("#allBtn"); await p.type("number 1"); await p.sleep(100); assert.equal(await p.eval(`document.querySelectorAll("#allList li.can").length`), 0, "no dragging in a search");
  assert.deepEqual(p.errors, []);
});

// the stretch of the video the timeline shows, in % of it
const span = () => p.eval(`(() => { const s = document.getElementById("zthumb").style; return [parseFloat(s.left), parseFloat(s.width)]; })()`);
test("zoomed in, a playhead held past the timeline's edge moves the timeline on, both ways, to the video's ends", { skip }, async () => {
  await open(film); const r = await p.rect("#vtrack"), y = r.y + r.h / 2;
  for (let i = 0; i < 4; i++) { await p.wheel(r.x + 10, y, -200, 2); await p.sleep(30); }
  const [a0, w0] = await span(); assert.ok(w0 < 50 && a0 < 5, "zoomed in at the start: " + [a0, w0]);
  // held just past the right edge, without moving further
  const held = async (x, ms) => { await p.eval(`(() => { const t = document.getElementById("vtrack"), o = (type, x, b) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: type === "pointermove" ? -1 : 0, buttons: b, clientX: x, clientY: ${y} })); o("pointerdown", ${r.x + r.w / 2}, 1); o("pointermove", ${x}, 1); return true; })()`); await p.sleep(ms); };
  const up = () => p.eval(`window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 })); true`);
  await held(r.x + r.w + 40, 500); const [a1, w1] = await span(); assert.ok(a1 > a0 + w0 / 4, "it went on: " + a1); assert.ok(Math.abs(w1 - w0) < .5, "at the same zoom");
  await up(); await p.sleep(150); const [a2] = await span(); await p.sleep(250); assert.equal((await span())[0], a2, "let go, it stands still");
  await held(r.x + r.w + 200, 300); await p.until(`(() => { const s = document.getElementById("zthumb").style; return parseFloat(s.left) + parseFloat(s.width) > 99.95; })()`, 8000); await p.sleep(100); const [a3, w3] = await span(); await up(); assert.ok(a3 + w3 > 99.9, "as far as the video's end: " + (a3 + w3)); assert.ok(await p.until(`/^00:(19:2|20:00)/.test(document.getElementById("vtc").textContent)`), "on the last frame (or the end itself: Chrome moves a paused video there now and then)");
  await held(r.x - 200, 300); await p.until(`parseFloat(document.getElementById("zthumb").style.left) < .05`, 8000); await up(); assert.ok((await span())[0] < .1, "and back to its start");
  assert.deepEqual(p.errors, []);
});

test("the notes' edge sets their width, which is kept, and a double-click puts it back", { skip }, async () => {
  await open(film); const w = () => p.eval(`document.getElementById("side").getBoundingClientRect().width - 24`), was = await w(); assert.ok(was >= 299, "roomy to start with: " + was);
  const g = await p.rect("#sideGrip"), at = [g.x + g.w / 2, g.y + 200];
  const pic = await p.rect("#viewer"); assert.ok(Math.abs(g.x + 2 - pic.x - pic.w) < 1, "its line stands on the picture's edge");
  await p.drag([at, [at[0] - 140, at[1]]]); await p.sleep(200); const wide = await w(); assert.ok(Math.abs(wide - was - 140) < 4, `${was} to ${wide}`);
  await open(film, true); assert.ok(Math.abs(await w() - wide) < 2, "kept after a reload");
  assert.ok(await p.eval(`(() => { const v = document.getElementById("viewer").getBoundingClientRect(), s = document.getElementById("side").getBoundingClientRect(); return v.right <= s.left + 13; })()`), "the picture makes room");
  await p.eval(`document.getElementById("sideGrip").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); true`); await p.sleep(200); assert.ok(Math.abs(await w() - was) < 2);
  assert.deepEqual(p.errors, []);
});

test("the timeline's top edge sets its height, which is kept, and a double-click puts it back", { skip }, async () => {
  await open(film); const v = async () => (await p.rect("#viewer")).h, was = await v(), t = await p.rect("#vtrack"), g = await p.rect("#tallGrip"), at = [g.x + g.w / 2, g.y + 3];
  await p.drag([at, [at[0], at[1] - 40]]); await p.sleep(250); const low = await v(); assert.ok(Math.abs(was - low - 40) < 4, `${was} to ${low}`);
  assert.ok((await p.rect("#vtrack")).h > t.h + 5, "the timeline takes the room"); const z = await p.rect("#zbar"); assert.ok(z.y + z.h <= 800, "and stays in the window");
  await open(film, true); assert.ok(Math.abs(await v() - low) < 2, "kept after a reload");
  await p.eval(`document.getElementById("tallGrip").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); true`); await p.sleep(250); assert.ok(Math.abs(await v() - was) < 2, "its own height again"); assert.deepEqual(p.errors, []);
});

test("the notes and the player are a column of their own: the timeline's height never moves them, and their bar is the tab row's", { skip }, async () => {
  const id = JSON.parse(fs.readFileSync(path.join(film, "board.json"), "utf8")).images[0].id;
  const seed = `window.__seed = [...Array(20)].map((_, i) => ["marks/n" + i, { n: i + 1, img: "${id}", t: 1, text: "note " + i, status: "open", items: [], at: "2026-01-01" }]);`;
  await p.goto("about:blank"); await p.size(1300, 800); await p.goto(mockPage(film, seed)); assert.ok(await p.until(CONNECTED)); await p.sleep(400);
  const see = async () => { const o = []; for (const q of ["#side", ".notes-foot", "#ctl"]) { const r = await p.rect(q); o.push([r.x, r.y, r.w, r.h].map(Math.round)); } return o; };
  const was = await see(), [, foot, ctl] = was; assert.ok(800 - ctl[1] - ctl[3] <= 13, "the player at the foot"); assert.ok(ctl[1] - foot[1] - foot[3] >= 8 && ctl[1] - foot[1] - foot[3] <= 32, "the notes end over it");
  const g = await p.rect("#tallGrip"), at = [g.x + 200, g.y + 3]; await p.drag([at, [at[0], at[1] - 45]]); await p.sleep(250); assert.deepEqual(await see(), was, "nothing there has moved");
  const bar = async () => p.eval(`(() => { const b = [...document.querySelectorAll(".listbar")].find((x) => !x.hidden), r = b.firstChild.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`), b = await bar();
  assert.ok(b.w < 4, "thin"); await p.move(b.x + 1, b.y + 10); await p.sleep(250); assert.ok((await bar()).w > 7, "thicker under the pointer"); await p.sleep(1600); assert.ok((await bar()).w < 4, "and thin again by itself");
  await p.drag([[b.x + 1, b.y + 10], [b.x + 1, b.y + 60]]); assert.ok(await p.eval(`document.getElementById("notesList").scrollTop`) > 100, "dragged, it scrolls the notes"); assert.deepEqual(p.errors, []);
});

test("the last round's notes in the panel: the nearest earlier round of the same sort that has any, whatever the filter; All tabs counts down", { skip }, async () => {
  const dir = tmpDir("lastn"), home = tmpDir("lastnh"), B = path.join(dir, "board"), f = (n) => path.join(dir, n); fs.writeFileSync(f("A9_r01.png"), png(64, 36, [90, 90, 90])); fs.writeFileSync(f("Other.png"), png(64, 36, [40, 90, 90]));
  for (const n of ["A9_r02.mp4", "A9_r03.mp4", "A9_r04.mp4"]) mp4(f(n), 4);
  build(["--out", B, "--title", "T", "--as", "storyboard", f("A9_r01.png")], home); build(["--out", B, "--append", "--as", "animation", f("A9_r02.mp4"), f("A9_r03.mp4"), f("A9_r04.mp4")], home); build(["--out", B, "--append", f("Other.png")], home);
  const note = (n, img, o) => ["marks/n" + n, { n, img, text: "note " + n, status: "open", items: [{ kind: "pin", color: "red", x: 9, y: 9 }], at: "2026-01-01", ...o }];
  const seed = [note(1, "a9-r01", {}), note(2, "a9-r02", { t: 1, status: "done", reply: "r03: done." }), note(3, "a9-r04", { t: 2 }), note(4, "other", {})];
  await p.goto("about:blank"); await p.size(1300, 800); await p.goto(mockPage(B, `window.__seed = ${JSON.stringify(seed)};`)); assert.ok(await p.until(CONNECTED)); await p.sleep(400);
  await p.press('.imgtab[data-group="A9"]'); await p.sleep(400); await p.press('[data-filter="open"]'); await p.sleep(150);
  const list = () => p.eval(`[...document.querySelectorAll("#cards > li")].filter((e) => !e.hidden).map((e) => (e.classList.contains("versline") ? e.textContent : e.querySelector(".num").textContent))`), pins = () => p.eval(`document.querySelectorAll("#vpins .last").length`);
  assert.deepEqual(await list(), ["3", "r01", "1"]); await p.key("w"); await p.sleep(200);
  assert.deepEqual(await list(), ["3", "r02 · last round’s notes", "2", "r01", "1"], "r03 has none, r01 is a storyboard: r02's, though done"); assert.equal(await pins(), 1);
  await p.key("w"); await p.sleep(200); assert.deepEqual(await list(), ["3", "r01", "1"]); assert.equal(await pins(), 0);
  await p.press('[data-filter="all"]'); await p.press('[data-scope="all"]'); await p.sleep(200); assert.deepEqual(await list(), ["4", "3", "2", "1"]); await p.press('[data-scope="this"]'); assert.deepEqual(p.errors, []);
});

test("the notes panel keeps Open / Done / All and This tab / All tabs over a reload; All tabs counts only while its switch shows", { skip }, async () => {
  const picked = () => p.eval(`[...document.querySelectorAll("[data-filter], [data-scope]")].filter((x) => x.getAttribute("aria-pressed") === "true").map((x) => x.dataset.filter || x.dataset.scope).join()`), again = async () => { await p.eval(`location.reload(); true`); await p.sleep(400); assert.ok(await p.until(CONNECTED)); await p.sleep(300); };
  const dir = tmpDir("list"), home = tmpDir("listh"), B = path.join(dir, "board"); for (const n of ["One", "Two"]) fs.writeFileSync(path.join(dir, n + ".png"), png(64, 36, [90, 90, 90])); build(["--out", B, "--title", "T", path.join(dir, "One.png"), path.join(dir, "Two.png")], home);
  const seed = [1, 2].map((n) => ["marks/n" + n, { n, img: ["one", "two"][n - 1], text: "note " + n, status: "open", items: [{ kind: "pin", color: "red", x: 9, y: 9 }], at: "2026-01-01" }]), nums = () => p.eval(`[...document.querySelectorAll("#cards > li:not([hidden]) .num")].map((e) => e.textContent).join()`);
  await p.goto("about:blank"); await p.goto(mockPage(B, `window.__seed = ${JSON.stringify(seed)};`)); await p.eval(`localStorage.clear(); true`); await again(); assert.equal(await picked(), "all,this"); assert.equal(await nums(), "2");
  await p.press('[data-filter="open"]'); await p.press('[data-scope="all"]'); await again(); assert.equal(await picked(), "open,all"); assert.equal(await nums(), "2,1", "and the list is that one");
  await p.eval(`[...document.querySelectorAll("[data-close]")].find((x) => x.dataset.close !== document.querySelector('.imgtab[aria-current="true"]').dataset.group).click(); true`); await p.sleep(300); assert.equal(await p.eval(`document.getElementById("scopeSeg").hidden`), true, "one tab left: no switch"); assert.equal(await nums(), "2"); assert.deepEqual(p.errors, []);
});

// ---------- Claude's answers ----------
test("a note opened again keeps its answer, and the next one stands under it as a message of its own", { skip }, async () => {
  const seed = `window.__seed = [["marks/a", { n: 1, img: "file-number-14", text: "darker", status: "done", reply: "r02: darker now.", items: [{ kind: "pin", color: "red", x: 9, y: 9 }], at: "2026-01-01" }], ["overall/file-number-14", { img: "file-number-14", text: "calmer", status: "done", reply: "r02: calmer." }]];`;
  await p.goto("about:blank"); await p.goto(mockPage(many, seed)); assert.ok(await p.until(CONNECTED)); await p.sleep(300);
  await p.eval(`[...document.querySelectorAll(".imgtab")].find((b) => b.dataset.group === "file-number-14").click(); true`); await p.sleep(200);
  const said = (sel) => p.eval(`[...document.querySelectorAll('${sel} .reply')].map((r) => r.querySelector("i").textContent + "|" + r.querySelector("span").textContent)`), doc = (d) => p.eval(`window.__docs.get("${d}")`);
  assert.deepEqual(await said('.card[data-id="a"]'), ["r02|Darker now."]);
  await p.eval(`document.querySelector('.card[data-id="a"] .toggle').click(); document.getElementById("ovToggle").click(); true`); await p.sleep(500);
  assert.deepEqual(await said('.card[data-id="a"]'), ["r02|Darker now."], "opened again: still one"); const d = await doc("marks/a"); assert.deepEqual([d.status, d.past, !!d.edited], ["open", ["r02: darker now."], true], "and it waits for an answer again");
  await p.eval(`window.__remote.update("marks/a", { reply: "r03: darker still.", status: "done", edited: "" }); window.__remote.update("overall/file-number-14", { reply: "r03: calmer still.", edited: "" }); true`); await p.sleep(200);
  assert.deepEqual(await said('.card[data-id="a"]'), ["r02|Darker now.", "r03|Darker still."]); assert.deepEqual(await said("#ovReply"), ["r02|Calmer.", "r03|Calmer still."]);
  await p.eval(`window.__remote.update("marks/a", { reply: "r03: darker still, on both sides." }); true`); await p.sleep(200); assert.equal((await said('.card[data-id="a"]')).length, 2, "an answer put right takes its own place");
  assert.deepEqual(p.errors, []);
});

test("a wide image has the whole height, and a long strip's overview takes only its own", { skip }, async () => {
  const wide = makeBoard({ Wide: [2400, 1000], Strip: [6000, 600] }).board; await open(wide); const see = async (id) => { await p.press(`.imgtab[data-group="${id}"]`); await p.sleep(300); return p.eval(`(() => { const v = document.getElementById("viewer").getBoundingClientRect(), m = document.getElementById("mini"), r = m.getBoundingClientRect(); return { end: innerHeight - v.bottom, mini: !m.hidden, gap: r.top - v.bottom, foot: innerHeight - r.bottom }; })()`); };
  assert.equal(await p.eval(`new Set([getComputedStyle(document.querySelector(".app")).backgroundColor, getComputedStyle(document.querySelector(".filters")).backgroundColor, getComputedStyle(document.querySelector('.imgtab[aria-current="true"]')).backgroundColor]).size`), 1, "the tab in view and what is under it are one colour");
  const w = await see("wide"); assert.equal(w.mini, false); assert.ok(w.end <= 13, "down to the window's foot: " + w.end);
  const s = await see("strip"); assert.equal(s.mini, true); assert.ok(s.gap >= 8 && s.gap <= 16 && s.foot <= 16, JSON.stringify(s)); assert.deepEqual(p.errors, []);
});

// ---------- an update of MarkRoom ----------
test("an update keeps the user's own shortcuts file as it was, and a page built after it has their keys", { skip }, () => {
  const f = path.join(home, ".claude", "markroom", "shortcuts.json"), mine = '{ "frameBack": ["Left", "Z"], "fit": ["Shift+/"], "soonGone": ["Y"] }\n'; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, mine);
  build(["--append", "--out", film], home); assert.equal(fs.readFileSync(f, "utf8"), mine, "never written by a build, an entry it doesn't know kept too");
  const keys = JSON.parse(/\/\*CFG\*\/(.*?)\/\*\/CFG\*\//s.exec(fs.readFileSync(path.join(film, "index.html"), "utf8"))[1]).keys; assert.deepEqual([keys.frameBack, keys.fit], [["left", "z"], ["?"]]);
});
test("a key of theirs that an update gives to another action stays theirs", () => {
  const { keys, yields } = shortcuts({ frameBack: ["Left", "M"] }); assert.deepEqual(keys.frameBack, ["left", "m"]); assert.deepEqual(keys.marker, []); assert.equal(yields[0].other, "marker");
});
test("keys changed on a board are there on its newer page, also one the update gives to another action", { skip }, async () => {
  await p.goto("about:blank"); await p.goto(mockPage(film)); assert.ok(await p.until(CONNECTED)); const id = await p.eval(`window.claude.use("user").then((u) => u.id())`);
  // the page opens with them already in the store; "a" is what this page gives the Arrow tool
  await p.goto("about:blank"); await p.goto(mockPage(film, `window.__seed = [["layout/keys-${id}", { keys: { fit: ["a"], notAnActionAnyMore: ["u"] } }]];`)); assert.ok(await p.until(CONNECTED)); await p.sleep(200);
  assert.match(await p.eval(`document.getElementById("fit").title`), /\(A\)/); assert.doesNotMatch(await p.eval(`document.querySelector("[data-tool=arrow]").title`), /\(A\)/, "the other action goes without it");
  await p.press("[data-tool=pin]"); await p.key("a"); assert.equal(await p.eval(`document.querySelector("[data-tool=arrow]").getAttribute("aria-pressed")`), "false", "A fits, it doesn't pick the arrow");
  assert.deepEqual(p.errors, []);
});

test("This tab: the notes of the version on screen, then each other version's under its own dashed line; Show opens that version", { skip }, async () => {
  const { dir, home: h2, board } = makeBoard({ Other: [320, 180] }), add = (n) => { const f = path.join(dir, n + ".png"); fs.writeFileSync(f, png(320, 180)); return f; };
  for (const r of ["r01", "r02", "r03"]) build(["--out", board, "--append", "--group", "Poster", add(r) + "=" + r], h2);
  const other = JSON.parse(fs.readFileSync(path.join(board, "board.json"), "utf8")).images[0].id, at = "2026-01-01T00:00:00Z";
  const note = (id, n, img, status, text) => ["marks/" + id, { v: 2, n, img, text, color: "green", status, at, by: "u_me", items: [{ kind: "pin", x: 40, y: 40 }] }];
  const docs = [note("a", 1, "r01", "done", "one"), note("b", 2, "r01", "open", "two"), note("c", 3, "r02", "open", "three"), note("d", 4, "r03", "open", "four"), note("e", 5, other, "open", "other"), note("f", 6, "r09", "open", "not here yet"),
    ["overall/r01", { status: "open", text: "all of r01" }], ["overall/r02", { status: "done", text: "all of r02" }], ["overall/r03", { status: "open", text: "all of r03" }]];
  await p.goto("about:blank"); await p.goto(mockPage(board, `window.__seed=${JSON.stringify(docs)};`)); assert.ok(await p.until(CONNECTED));
  await p.eval(`document.querySelector('.imgtab[data-group="Poster"]').click(); true`); await p.sleep(300);
  const list = () => p.eval(`[...document.querySelectorAll("#cards > li")].filter((c) => !c.hidden).map((c) => c.className === "versline" ? "--" + c.textContent : (c.querySelector("textarea") ? c.querySelector("textarea").value : c.querySelector(".ovwords").textContent) + (c.querySelector(".where").textContent ? "/" + c.querySelector(".where").textContent : ""))`);
  const nums = () => p.eval(`["nAll", "nOpen", "nDone"].map((i) => document.getElementById(i).textContent).join()`), pick = async (f) => { await p.eval(`document.querySelector('[data-filter="${f}"]').click(); true`); return list(); };
  assert.equal(await nums(), "6,4,2"); assert.deepEqual(await pick("all"), ["four", "--r02", "all of r02", "three", "--r01", "all of r01", "one", "two"]);
  assert.deepEqual(await pick("open"), ["four", "--r02", "three", "--r01", "all of r01", "two"]); assert.deepEqual(await pick("done"), ["--r02", "all of r02", "--r01", "one"]); await pick("open");
  await p.eval(`[...document.querySelectorAll("#cards .card")].find((c) => c.querySelector("textarea")?.value === "two").querySelector(".show").click(); true`); await p.sleep(300);
  assert.match(await p.eval(`document.getElementById("versShort").textContent`), /r01/); assert.deepEqual(await list(), ["two", "--r03", "all of r03", "four", "--r02", "three"], "the version on screen first, the newest of the others next");
  await p.eval(`document.querySelector(".ovcard:not([hidden]) .toggle").click(); true`); await p.sleep(200); assert.equal(await p.eval(`window.__docs.get("overall/r03").status`), "done"); assert.deepEqual(await list(), ["two", "--r03", "four", "--r02", "three"]);
  await p.eval(`document.querySelector('[data-scope="all"]').click(); true`); const every = await list(); assert.ok(every.includes("other/Other") && !every.some((x) => x.startsWith("--")), every.join());
  await p.eval(`document.querySelector('.imgtab[data-group]:not([data-group="Poster"])').click(); document.querySelector('[data-scope="this"]').click(); true`); await p.sleep(300);
  assert.deepEqual(await list(), ["other"], "a tab with one version: its own notes, no line");
  assert.doesNotMatch(await p.eval(`document.body.innerText + [...document.body.querySelectorAll("[title], [aria-label], [placeholder]")].map((x) => x.title + "|" + x.getAttribute("aria-label") + "|" + x.placeholder).join()`), /This file|All files|Find a file/); assert.deepEqual(p.errors, []);
});

test("a second version that shares the first one's tab is named v2 at its line", { skip }, async () => {
  const dir = tmpDir("v2"), h2 = tmpDir("home"), board = path.join(dir, "board"), put = (n, ...more) => { const f = path.join(dir, n + ".png"); fs.writeFileSync(f, png(320, 180)); build(["--out", board, "--title", "A", ...more, "--as", "animation", f], h2); };
  put("A19_r01"); put("A19v2_r01", "--append", "--same-tab"); put("A19v2_r02", "--append"); put("A19v2_r03", "--append");
  const ids = JSON.parse(fs.readFileSync(path.join(board, "board.json"), "utf8")).images.map((im) => im.id);
  const docs = ids.map((img, i) => ["marks/n" + i, { v: 2, n: i + 1, img, text: "n" + (i + 1), color: "green", status: "open", at: "2026-01-01T00:00:00Z", by: "u_me", items: [{ kind: "pin", x: 40, y: 40 }] }]);
  await p.goto("about:blank"); await p.goto(mockPage(board, `window.__seed=${JSON.stringify(docs)};`)); assert.ok(await p.until(CONNECTED)); await p.sleep(200);
  assert.deepEqual(await p.eval(`[...document.querySelectorAll(".versline")].map((x) => x.textContent)`), ["v2·r02", "v2·r01", "r01"]); assert.deepEqual(p.errors, []);
});
