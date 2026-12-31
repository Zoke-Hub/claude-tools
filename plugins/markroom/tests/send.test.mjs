// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Send notes to Claude, by real clicks on the mock runtime: what is sent, on a board of one chat and of two.
//   node --test tests/send.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { BROWSER, CONNECTED, build, makeBoard, mockPage, openBrowser, png } from "./helpers.mjs";

const skip = BROWSER ? false : "no browser found";
let b = null, p = null;
test.before(async () => { if (!skip) { b = await openBrowser(); p = b.page; } });
test.after(async () => { if (b) await b.close(); });
const note = (id, n, img, text, extra = {}) => [`marks/${id}`, { v: 2, n, img, text, status: "open", at: "2026-01-01T00:00:00Z", by: "u_me", items: [{ kind: "pin", color: "red", x: 10, y: 10 }], ...extra }];
const DOCS = [note("a1", 1, "one", "first"), note("a2", 2, "one", "finished", { status: "done" }), note("b1", 3, "two", "for the other chat"), ["overall/two", { status: "open", text: "the whole of two" }]];
// a board of One (chat A) and, with `second`, Two posted by chat B
async function open(second) {
  const { board, home, dir } = makeBoard({ One: [40, 30], ...(second ? {} : { Two: [40, 30] }) }, ["--chat", "Chat A [aaa111]"]);
  if (second) { const f = path.join(dir, "src", "Two.png"); fs.writeFileSync(f, png(40, 30)); build(["--append", "--out", board, "--chat", "Chat B [bbb222]", f], home); }
  await p.goto(mockPage(board, `window.__seed = ${JSON.stringify(DOCS)};`));
  assert.ok(await p.until(CONNECTED));
  await p.eval(`document.querySelector('.imgtab[data-group="one"]').click(); true`); await p.sleep(100);
}
const send = async () => {
  await p.press("#sendClaude");
  assert.ok(await p.until(`!document.getElementById("tabPop").hidden`), "asks before sending");
  assert.equal(await p.eval(`window.__sent.length`), 0, "nothing sent before the yes");
  await p.eval(`[...document.querySelectorAll("#tabPop button")].find((x) => x.textContent === "Send").click(); true`);
  assert.ok(await p.until(`window.__sent.length === 1`), "one comment");
  return p.eval(`window.__sent[0].text`);
};

test("Send, this tab: only its open notes, in one comment, after a yes", { skip }, async () => {
  await open(false);
  const t = await send();
  assert.match(t, /^MarkRoom: please start working on the open notes in this tab\./);
  assert.match(t, /#1 at .*: first/);
  assert.ok(!t.includes("finished") && !t.includes("other chat") && !t.includes("Chats on this board"), t);
  const line = `document.getElementById("sentMsg").hidden ? "" : document.getElementById("sentMsg").textContent`;
  assert.match(await p.until(line), /^Last sent to Claude at .*: 1 note$/);
  await p.eval(`location.reload(); true`); await p.sleep(500); assert.ok(await p.until(CONNECTED));
  assert.match(await p.eval(line), /^Last sent to Claude at .*: 1 note$/, "still there after a reload");
  await p.eval(`window.__sendError = "unavailable"; true`);
  await p.press("#sendClaude"); assert.ok(await p.until(`!document.getElementById("tabPop").hidden`));
  await p.eval(`[...document.querySelectorAll("#tabPop button")].find((x) => x.textContent === "Send").click(); true`);
  assert.match(await p.until(`document.getElementById("sentMsg").dataset.state === "failed" && document.getElementById("sentMsg").textContent`), /^Not sent yet/);
  assert.deepEqual(p.errors, []);
});

test("Send, all tabs, on a board of two chats: each file is named with its chat, and the chat reached is told to pass the rest on", { skip }, async () => {
  await open(true);
  await p.press('[data-scope="all"]');
  const t = await send();
  assert.match(t, /Chats on this board: Chat A \[aaa111\], Chat B \[bbb222\]\./);
  assert.match(t, /— One \(id one\) · chat: Chat A \[aaa111\]\n#1 at .*: first/);
  assert.match(t, /— Two \(id two\) · chat: Chat B \[bbb222\]\nWhole image: the whole of two\n#3 at .*: for the other chat/);
  assert.match(t, /the chat this reaches passes the others their files/);
  assert.deepEqual(p.errors, []);
});

test("with no Claude chat watching, Send says so and copies the same list instead", { skip }, async () => {
  await open(false);
  await p.eval(`window.__canSend = "no_session"; navigator.clipboard.writeText = async (t) => { window.__copied = t; }; true`);
  await p.press("#sendClaude");
  assert.ok(await p.until(`!document.getElementById("tabPop").hidden`, 6000));
  assert.match(await p.eval(`document.getElementById("tabPop").textContent`), /No Claude chat is watching/);
  await p.eval(`[...document.querySelectorAll("#tabPop button")].find((x) => x.textContent === "Copy").click(); true`);
  assert.match(await p.until(`window.__copied`), /#1 at .*: first/);
  assert.equal(await p.eval(`window.__sent.length`), 0);
  assert.deepEqual(p.errors, []);
});

test("Send, this tab: every open note of all its versions, whatever is filtered, each under its version", { skip }, async () => {
  const { board, home, dir } = makeBoard({ Two: [40, 30] }), docs = [note("a", 1, "r01", "old one"), note("b", 2, "r02", "new one"), note("c", 3, "r01", "finished", { status: "done" }), note("d", 4, "two", "another tab's"), ["overall/r01", { status: "open", text: "the whole of r01" }]];
  for (const r of ["r01", "r02"]) { const f = path.join(dir, "src", r + ".png"); fs.writeFileSync(f, png(40, 30)); build(["--append", "--out", board, "--group", "Poster", f + "=" + r], home); }
  await p.eval(`localStorage.clear(); true`);                 // the test boards share one browser store, and the list's choice is kept in it
  await p.goto(mockPage(board, `window.__seed = ${JSON.stringify(docs)};`)); assert.ok(await p.until(CONNECTED));
  await p.eval(`document.querySelector('.imgtab[data-group="Poster"]').click(); document.querySelector('[data-filter="done"]').click(); true`); await p.sleep(100);
  assert.match(await p.eval(`document.getElementById("sendLbl").textContent`), /^Send 3 notes/);
  const t = await send();
  assert.match(t, /Tab: Poster · r02 \(id r02\), the version on screen\./); assert.match(t, /Open notes: 2, plus 1 overall note\n/);
  assert.match(t, /— Poster · r02 \(id r02\)\n#2 at .*: new one\n— Poster · r01 \(id r01\)\nWhole image: the whole of r01\n#1 at .*: old one/);
  assert.ok(!t.includes("finished") && !t.includes("another tab's"), t); assert.deepEqual(p.errors, []);
});
