// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The tests leave nothing in the temp folder: not after a normal end, a stopped run, or one stopped together with its helper.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { spawn, spawnSync } from "child_process";
import { pathToFileURL } from "url";
import { BROWSER, findBrowser } from "./helpers.mjs";
import { sweep, tmpDir } from "./cleanup.mjs";

const HELPERS = pathToFileURL(path.join(import.meta.dirname, "helpers.mjs")).href, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const of = (pid) => fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith(`markroom-test-${pid}-`));
const until = async (ok) => { for (let i = 0; i < 600 && !ok(); i++) await sleep(100); return ok(); };
// a run in its own process that makes a board and opens a browser, then says so
const run = (then) => spawn(process.execPath, ["--input-type=module", "-e",
  `const h = await import(${JSON.stringify(HELPERS)}); h.makeBoard({ One: [10, 10] }); const b = await h.openBrowser(); console.log("open"); ${then}`], { stdio: ["ignore", "pipe", "ignore"] });
const opened = (p) => new Promise((r, j) => { p.stdout.once("data", r); p.once("exit", () => j(new Error("ended early"))); });

test("a run that ends leaves nothing", { skip: !BROWSER && "no browser found" }, async () => {
  const p = run("await b.close(); process.exit(0)"); await opened(p);
  assert.ok(await until(() => p.exitCode != null && !of(p.pid).length), of(p.pid).join(" "));
});

test("a run stopped halfway leaves nothing, and its browser closes", { skip: !BROWSER && "no browser found" }, async () => {
  const p = run("setInterval(() => {}, 1000)"); await opened(p); assert.ok(of(p.pid).length >= 3);
  p.kill("SIGKILL"); assert.ok(await until(() => !of(p.pid).length), of(p.pid).join(" "));
});

test("the sweep takes only old folders of runs that are over", () => {
  const over = spawnSync(process.execPath, ["-e", ""]).pid, T = os.tmpdir(), at = (n) => path.join(T, n), old = new Date(Date.now() - 3600e3);
  const target = tmpDir("target"); fs.writeFileSync(path.join(target, "keep.txt"), "x");
  const dirs = { gone: at(`markroom-test-${over}-old-a`), fresh: at(`markroom-test-${over}-new-a`), used: at(`markroom-test-${process.pid}-used-a`), other: at(`markroomtest-${over}-a`), link: at(`markroom-test-${over}-link-a`) };
  try {
    for (const k of ["gone", "fresh", "used", "other"]) { fs.mkdirSync(dirs[k]); fs.writeFileSync(path.join(dirs[k], "f"), "x"); if (k !== "fresh") for (const p of [path.join(dirs[k], "f"), dirs[k]]) fs.utimesSync(p, old, old); }
    fs.symlinkSync(target, dirs.link, "junction");
    const inner = path.join(dirs.gone, "inner"); fs.symlinkSync(target, inner, "junction"); fs.lutimesSync(inner, old, old); fs.utimesSync(dirs.gone, old, old);
    fs.utimesSync(path.join(target, "keep.txt"), old, old);
    sweep();
    assert.deepEqual(Object.keys(dirs).filter((k) => fs.existsSync(dirs[k])), ["fresh", "used", "other", "link"]);
    assert.ok(of(process.pid).some((n) => n.includes("-sweep-")), "claimed, for the helper to delete");
    assert.ok(fs.existsSync(path.join(target, "keep.txt")), "what a link points at stays");
  } finally {
    for (const k of ["gone", "fresh", "used", "other"]) fs.rmSync(dirs[k], { recursive: true, force: true });
    try { fs.unlinkSync(dirs.link); } catch (_) { try { fs.rmdirSync(dirs.link); } catch (_) {} }
  }
});

test("the tests draw with a windowless browser first, the newest, and with an installed one only when there is none", () => {
  const home = tmpDir("browsers"), put = (...p) => { const f = path.join(home, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ""); return f; };
  const env = { ProgramFiles: path.join(home, "Programs"), PATH: "" }, exe = process.platform === "win32" ? ".exe" : "";
  const installed = put("Programs", "Google/Chrome/Application/chrome.exe"); assert.equal(findBrowser(env, home), installed);
  put(".cache/hyperframes/chrome/chrome-headless-shell/win64-99.0.1.1/x", "chrome-headless-shell" + exe); const newest = put(".cache/puppeteer/chrome-headless-shell/win64-152.0.1.1/x", "chrome-headless-shell" + exe);
  assert.equal(findBrowser(env, home), newest);
  assert.equal(findBrowser({ ...env, CHROME: installed }, home), installed); assert.equal(findBrowser({ ...env, CHROME: path.join(home, "none") }, home), null);
});
