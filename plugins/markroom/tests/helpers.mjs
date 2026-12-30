// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Test helpers: a tiny PNG made in code, a board built in a throwaway folder (its own home, so the real
// ~/.claude/markroom/boards.json is never touched), and a windowless Chromium browser driven over the
// DevTools protocol, with the page loaded beside assets/mock-runtime.js. No npm packages: Node 22+ (global WebSocket).
import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";
import { spawn, execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { tmpDir, watch, unwatch } from "./cleanup.mjs";

export const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "markroom");
export const BUILD = path.join(SKILL, "scripts", "build_board.mjs");

// a w×h solid PNG
export function png(w, h, rgb = [200, 80, 60]) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk("IEND", Buffer.alloc(0))]);
}

// throwaway folders, removed however the run ends (cleanup.mjs)
export { tmpDir };

// runs build_board.mjs with its own home folder; returns stdout
export function build(args, home) {
  const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home });
  delete env.CLAUDE_CODE_SESSION_ID;
  return execFileSync(process.execPath, [BUILD, ...args], { env, encoding: "utf8" });
}

// a board of the given PNGs (name -> [w, h]) in a fresh folder; returns { dir, home }
export function makeBoard(files, extra = []) {
  const dir = tmpDir("board"), home = tmpDir("home"), src = path.join(dir, "src");
  fs.mkdirSync(src);
  const specs = Object.entries(files).map(([name, [w, h]]) => { const f = path.join(src, name + ".png"); fs.writeFileSync(f, png(w, h)); return f; });
  build(["--out", path.join(dir, "board"), "--title", "Test MarkRoom", ...extra, ...specs], home);
  return { dir, home, board: path.join(dir, "board") };
}

// a short test-pattern video made with ffmpeg (null when ffmpeg isn't on PATH)
export const HAS_FFMPEG = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch (_) { return false; } })();
export function mp4(file, secs = 2, rate = 25) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc=size=160x90:rate=${rate}:duration=${secs}`, "-pix_fmt", "yuv420p", file]);
  return file;
}

// a board of one image (One) and one video (Clip) in a fresh folder; returns { dir, home, board }
export function makeMixedBoard({ size = [40, 30], secs = 2, rate = 25 } = {}) {
  const dir = tmpDir("board"), home = tmpDir("home"), src = path.join(dir, "src");
  fs.mkdirSync(src);
  const img = path.join(src, "One.png"); fs.writeFileSync(img, png(...size));
  build(["--out", path.join(dir, "board"), "--title", "Test MarkRoom", img, mp4(path.join(src, "Clip.mp4"), secs, rate)], home);
  return { dir, home, board: path.join(dir, "board") };
}

// a copy of the board's page that loads the mock runtime first, with `seed` (a script run before it) setting test hooks
export function mockPage(board, seed = "") {
  fs.copyFileSync(path.join(SKILL, "assets", "mock-runtime.js"), path.join(board, "mock-runtime.js"));
  const html = fs.readFileSync(path.join(board, "index.html"), "utf8")
    .replace('<script id="markroom-config">', () => `<script>${seed}</script>\n<script src="mock-runtime.js"></script>\n<script id="markroom-config">`);
  const f = path.join(board, "test.html");
  fs.writeFileSync(f, html);
  return "file:///" + f.split(path.sep).join("/");
}

// The browser the tests draw with: the one named in CHROME; then a windowless build (HyperFrames', puppeteer's or Playwright's copy,
// the newest first), which never shows a window, a Dock icon or a taskbar button; an installed browser only when there is none.
const BROWSERS = [["Google Chrome", "Google/Chrome/Application/chrome.exe"], ["Microsoft Edge", "Microsoft/Edge/Application/msedge.exe"],
  ["Brave Browser", "BraveSoftware/Brave-Browser/Application/brave.exe"], ["Chromium", "Chromium/Application/chrome.exe"]];
const BROWSER_COMMANDS = ["google-chrome", "google-chrome-stable", "microsoft-edge", "microsoft-edge-stable", "brave-browser", "chromium", "chromium-browser"];
const BROWSER_COPIES = [".cache/hyperframes/chrome", ".cache/puppeteer", ".cache/ms-playwright", "Library/Caches/ms-playwright", "AppData/Local/ms-playwright"];
function shellsIn(dir, deep = 4) {
  let l; try { l = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return []; }
  return l.flatMap((e) => { const p = path.join(dir, e.name); return e.isDirectory() ? (deep ? shellsIn(p, deep - 1) : []) : /^(chrome-headless-shell|headless_shell)(\.exe)?$/.test(e.name) ? [p] : []; });
}
// Chrome's version in the folder's name (win64-152.0.7977.30); Playwright's folders have a build number instead, so its file's date decides
const age = (p) => { const v = /(\d+)\.\d+\.\d+\.\d+/.exec(p); return [v ? +v[1] : 0, fs.statSync(p).mtimeMs]; };
export function findBrowser(env = process.env, home = os.homedir()) {
  if (env.CHROME) return fs.existsSync(env.CHROME) ? env.CHROME : null;
  const shells = BROWSER_COPIES.flatMap((d) => shellsIn(path.join(home, d))).map((p) => ({ p, a: age(p) }));
  if (shells.length) return shells.sort((x, y) => (x.a[0] && y.a[0] ? y.a[0] - x.a[0] : 0) || y.a[1] - x.a[1])[0].p;
  const spots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => BROWSERS.map(([, exe]) => path.join(d, exe)));
  for (const [app] of BROWSERS) for (const root of ["/", home]) spots.push(path.join(root, "Applications", app + ".app", "Contents/MacOS", app));
  for (const d of (env.PATH || env.Path || "").split(path.delimiter).filter(Boolean)) for (const n of BROWSER_COMMANDS) spots.push(path.join(d, n));
  return spots.find((p) => fs.existsSync(p)) || null;
}
export const BROWSER = findBrowser();

// true in the page once it has its notes (an expression for page.until)
export const CONNECTED = `["idle", "saved"].includes(document.getElementById("save").dataset.state)`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// a headless browser with one page; page.eval(js) runs an expression (awaiting a promise) and returns its value;
// page.errors collects uncaught exceptions
export async function openBrowser() {
  const profile = tmpDir("profile"), own = path.join(profile, "tmp"); fs.mkdirSync(own);   // the browser's own temp files go with it
  const proc = spawn(BROWSER, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "--window-size=1400,900",
    "--no-default-browser-check", "--disable-extensions", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore", windowsHide: true, env: { ...process.env, TEMP: own, TMP: own, TMPDIR: own } });
  watch(proc.pid);
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0].trim();
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.type === "page");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const waiting = new Map(), events = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } else events.push(d); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Runtime.enable"); await send("Page.enable");
  const page = {
    get errors() { return events.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text); },
    async goto(url) { events.length = 0; await send("Page.navigate", { url }); for (let i = 0; i < 100; i++) { await sleep(100); if (await page.eval("document.readyState === 'complete'")) break; } },
    async eval(expression) {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
      return r.result.result.value;
    },
    // waits until the expression is truthy (or the time runs out), and returns its last value
    async until(expression, ms = 4000) { let v; for (let t = 0; t < ms; t += 50) { v = await page.eval(expression); if (v) return v; await sleep(50); } return v; },
    // a real mouse click (pointer events too) at page coordinates; twice for a double-click
    async click(x, y, times = 1) {
      for (let i = 0; i < times; i++) for (const type of ["mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, pointerType: "mouse" });
    },
    // a drag with the left button through the given [x, y] points; `held` is the modifier keys down (1 Alt, 2 Ctrl, 8 Shift)
    async drag(points, held = 0) {
      const ev = (type, [x, y], buttons) => send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1, modifiers: held, pointerType: "mouse" });
      await ev("mouseMoved", points[0], 0); await ev("mousePressed", points[0], 1);
      for (let i = 1; i < points.length; i++) { const [a, z] = [points[i - 1], points[i]]; for (let k = 1; k <= 4; k++) await ev("mouseMoved", [a[0] + (z[0] - a[0]) * k / 4, a[1] + (z[1] - a[1]) * k / 4], 1); }
      await ev("mouseReleased", points[points.length - 1], 0);
    },
    // the pointer, with no button held
    async move(x, y) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0, pointerType: "mouse" }); },
    // the mouse wheel at page coordinates; `held` as in drag
    async wheel(x, y, deltaY, held = 0) { await send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY, modifiers: held }); },
    // a real key: down and up (`up: false` keeps it down, `down: false` only lets it go); `held` as in drag
    async key(key, { code = key.length === 1 && /[a-z]/i.test(key) ? "Key" + key.toUpperCase() : key, held = 0, down = true, up = true, text } = {}) {
      const vk = { Enter: 13, Escape: 27, Delete: 46, Backspace: 8, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, " ": 32 }[key] || key.toUpperCase().charCodeAt(0);
      const t = text ?? (key === "Enter" ? "\r" : key.length === 1 && !(held & 7) ? key : undefined), p = { key, code, modifiers: held, windowsVirtualKeyCode: vk };
      if (down) await send("Input.dispatchKeyEvent", Object.assign({ type: t ? "keyDown" : "rawKeyDown" }, p, t ? { text: t } : {}));
      if (up) await send("Input.dispatchKeyEvent", Object.assign({ type: "keyUp" }, p));
    },
    // an element's box, and a real click in its middle
    async rect(sel) { return page.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`); },
    async press(sel) { const r = await page.rect(sel); await page.click(r.x + r.w / 2, r.y + r.h / 2); },
    // types words into whatever has the focus
    async type(words) { await send("Input.insertText", { text: words }); },
    // the window's size (and the screen's scaling), and the light or dark theme (null: the browser's own again)
    async size(w, h, scale = 1) { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: false }); },
    async theme(name) { await send("Emulation.setEmulatedMedia", { features: name ? [{ name: "prefers-color-scheme", value: name }] : [] }); },
    // turns prefers-reduced-motion on or off
    async reducedMotion(on) { await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: on ? "reduce" : "no-preference" }] }); },
    // a PNG of the page (or of the clip rect {x, y, width, height}), as a Buffer
    async shot(clip) { const r = await send("Page.captureScreenshot", Object.assign({ format: "png" }, clip ? { clip: Object.assign({ scale: 2 }, clip) } : {})); if (!r.result) throw new Error(JSON.stringify(r.error)); return Buffer.from(r.result.data, "base64"); },
    sleep,
  };
  // closed the browser's own way, so its helper processes let go of the profile too
  const close = async () => {
    const gone = new Promise((r) => proc.exitCode != null ? r() : proc.once("exit", r));
    try { ws.send(JSON.stringify({ id: ++id, method: "Browser.close" })); } catch (_) {}
    await Promise.race([gone, sleep(3000)]); if (proc.exitCode == null) proc.kill();
    try { ws.close(); } catch (_) {}
    unwatch(proc.pid);
  };
  return { page, close };
}
