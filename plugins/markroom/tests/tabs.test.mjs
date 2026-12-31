// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The tab row used with a real mouse and real keys: closing with Undo, and dragging a tab to another place.
//   node --test tests/tabs.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { BROWSER, CONNECTED, makeBoard, mockPage, openBrowser } from "./helpers.mjs";

const skip = !BROWSER ? "no browser found" : false, NAMES = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"];
let b = null, p = null, url = null;
test.before(async () => {
  if (skip) return;
  b = await openBrowser(); p = b.page;
  url = mockPage(makeBoard(Object.fromEntries(NAMES.map((n) => [n, [320, 180]]))).board);
});
test.after(async () => { if (b) await b.close(); });

async function open() {
  await p.goto("about:blank"); await p.goto(url); await p.eval(`localStorage.clear(); true`);
  assert.ok(await p.until(CONNECTED), "connects");
  await p.sleep(200);
}
const tabs = () => p.eval(`[...document.querySelectorAll(".tabw")].map((w) => { const r = w.getBoundingClientRect(); return { id: w.dataset.group, x: r.left, w: r.width, y: r.top + r.height / 2 }; })`);
const ids = async () => (await tabs()).map((t) => t.id);
const toasts = () => p.eval(`[...document.querySelectorAll(".toast.undo")].filter((e) => !e.inert).map((e) => e.querySelector("span").textContent)`);
const close = async (id) => { await p.press(`.tabx[data-close="${id}"]`); await p.sleep(260); };

test("the × closes a tab at once, and Undo brings it back in its place, in view", { skip }, async () => {
  await open();
  const all = await ids(), id = all[2];
  await p.press(`.imgtab[data-group="${id}"]`); await p.sleep(100);
  await close(id);
  assert.deepEqual(await ids(), all.filter((x) => x !== id), "closed with no question");
  assert.equal(await p.eval(`document.getElementById("tabPop").hidden`), true, "no box to confirm");
  assert.equal((await toasts()).length, 1);
  assert.equal(await p.eval(`[...window.__docs].filter(([k, d]) => k.startsWith("tabs/") && d.hidden).length`), 1, "saved as closed");
  await p.press(".toast.undo button"); await p.sleep(400);
  assert.deepEqual(await ids(), all, "back where it was");
  assert.equal(await p.eval(`document.querySelector('.imgtab[aria-current="true"]').dataset.group`), id, "and in view again");
  assert.equal(await p.eval(`document.querySelectorAll(".toast.undo").length`), 0, "its message is gone");
  assert.deepEqual(p.errors, []);
});

test("closing five shows three messages, the newest last, and the board keeps one tab", { skip }, async () => {
  await open();
  const all = await ids(), label = Object.fromEntries(await p.eval(`[...document.querySelectorAll(".imgtab")].map((t) => [t.dataset.group, t.children[1].textContent])`));
  for (const id of all.slice(0, 5)) { await close(id); assert.ok((await toasts()).length <= 3, "never more than three"); }
  assert.deepEqual(await toasts(), all.slice(2, 5).map((id) => `Closed “${label[id]}”`));
  const tops = await p.eval(`[...document.querySelectorAll(".toast.undo")].map((e) => e.getBoundingClientRect().top)`);
  assert.deepEqual(tops, tops.slice().sort((a, z) => a - z), "stacked, the newest at the bottom");
  await close(all[5]);
  assert.equal((await ids()).length, 1);
  assert.equal(await p.eval(`document.querySelectorAll(".tabx").length`), 0, "the last tab has no ×");
  assert.deepEqual(p.errors, []);
});

test("a dragged tab stays under the pointer, the others slide aside, and the drop saves the order", { skip }, async () => {
  await open();
  const t0 = await tabs(), me = t0[0], grab = [me.x + 30, me.y];
  // the row as it looks at every step of the drag
  await p.eval(`window.__log = []; window.addEventListener("pointermove", (e) => { const d = document.querySelector(".tabw.dragging"); if (d) window.__log.push([e.clientX, d.getBoundingClientRect().left, [...document.querySelectorAll(".tabw")].map((w) => w.dataset.group).join()]); }); true`);
  const path = []; for (let i = 0; i <= 12; i++) path.push([grab[0] + (t0[3].x + t0[3].w - me.x - me.w) * i / 12, grab[1] + 2]);
  await p.drag(path);
  const log = await p.eval(`window.__log`);
  assert.ok(log.length > 20, "steps were seen");
  const off = log.map(([x, l]) => x - l);
  assert.ok(Math.max(...off) - Math.min(...off) < 1.5, "it keeps its place under the pointer: " + Math.min(...off) + " to " + Math.max(...off));
  assert.equal(new Set(log.map((l) => l[2])).size, 1, "nothing in the row is moved about before the drop");
  const want = [t0[1], t0[2], t0[3], t0[0], ...t0.slice(4)].map((t) => t.id);
  assert.deepEqual(await ids(), want);
  await p.sleep(300);
  assert.deepEqual(await p.eval(`window.__docs.get("layout/tabs").order`), want, "saved for everyone");
  const t1 = await tabs(); for (let i = 1; i < t1.length; i++) assert.ok(Math.abs(t1[i].x - t1[i - 1].x - t1[i - 1].w - 2) < 1, "evenly spaced after the drop");
  assert.deepEqual(p.errors, []);
});

test("a small drag and Esc leave the order as it was, and a full row scrolls while a tab is held at its end", { skip }, async () => {
  await open();
  const t0 = await tabs(), order = t0.map((t) => t.id), me = t0[1];
  await p.drag([[me.x + 30, me.y], [me.x + 48, me.y]]); await p.sleep(260);
  assert.deepEqual(await ids(), order, "a short drag springs back");
  await p.eval(`addEventListener("pointermove", (e) => { if (e.clientX > ${t0[4].x}) dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); }); true`);
  await p.drag([[me.x + 30, me.y], [t0[4].x + 60, me.y]]); await p.sleep(260);
  assert.deepEqual(await ids(), order, "Esc puts it back");
  await p.size(620, 700); await open();
  await p.eval(`document.getElementById("imgtabs").scrollLeft = 0; true`); await p.sleep(100);
  const row = await p.rect("#imgtabs"), a = (await tabs())[0], hold = [row.x + row.w - 8, a.y];
  await p.drag([[a.x + 30, a.y], ...Array.from({ length: 40 }, (_, i) => [hold[0] - (i % 2), hold[1]])]);
  await p.sleep(260);
  assert.ok(await p.eval(`document.getElementById("imgtabs").scrollLeft`) > 40, "the row scrolled along");
  assert.ok((await ids()).indexOf(a.id) >= 3, "and the tab went with it");
  await p.size(1400, 900);
  assert.deepEqual(p.errors, []);
});

test("the row's scroll bar is thick only while it is used: a pointer that leaves unseen, or a release outside the page, never leaves it so", async () => {
  await open(); await p.size(700, 700); await p.sleep(300); assert.equal(await p.eval(`document.getElementById("tabBar").hidden`), false, "the row runs over");
  const row = await p.rect(".row2"), strip = await p.rect("#tabBar"), tab = await p.rect(".imgtab"); assert.ok(strip.y >= row.y && strip.y + strip.h <= tab.y + 1, "the bar lies in the row, over the tabs");
  const all = await p.rect("#allBtn"), scroll = await p.rect("#imgtabs"), dark = await p.eval(`(() => { const t = document.querySelector(".tabsrow"), c = getComputedStyle(t, "::before"); return t.getBoundingClientRect().right - parseFloat(c.right); })()`);
  assert.ok(dark >= scroll.x + scroll.w && dark <= all.x, "the dark ground ends where the tabs scroll, before All tabs");
  const high = () => p.eval(`document.getElementById("tabThumb").getBoundingClientRect().height`), t = await p.rect("#tabThumb"), at = [t.x + t.w / 2, t.y + 1];
  await p.move(...at); await p.sleep(250); assert.ok(await high() > 7, "under the pointer it grows"); await p.sleep(1600); assert.ok(await high() < 4, "the pointer gone without a word: thin again");
  await p.move(at[0] + 2, at[1]); await p.sleep(250); assert.ok(await high() > 7, "and it grows again"); await p.move(300, 400); await p.sleep(400); assert.ok(await high() < 4, "thin as soon as the pointer is elsewhere");
  // a drag whose release the page never hears: the next move has no button down
  await p.eval(`document.getElementById("tabThumb").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1, pointerId: 1, clientX: ${at[0]}, clientY: ${at[1]} })); true`); await p.sleep(1700); assert.ok(await high() > 7, "held, it stays");
  const x = await p.eval(`document.getElementById("imgtabs").scrollLeft`); await p.move(at[0] + 60, at[1]); await p.move(at[0] + 90, 400); await p.sleep(400);
  assert.ok(await high() < 4, "thin"); assert.equal(await p.eval(`document.getElementById("imgtabs").scrollLeft`), x, "and the row doesn't follow the pointer"); assert.deepEqual(p.errors, []);
});
