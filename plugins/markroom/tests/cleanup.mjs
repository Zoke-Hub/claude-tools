// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// The tests' throwaway folders, and how they always go again: deleted as the run ends; by a small helper process when the run
// was stopped (it notices that its pipe closed); and, where that was stopped too, by the next run's sweep. Run by itself with
// --janitor it is that helper. Only folders named markroom-test-<process>-… directly in the temp folder are ever touched.
import fs from "fs";
import os from "os";
import path from "path";
import { spawn, execFileSync } from "child_process";
import { fileURLToPath } from "url";

const ME = fileURLToPath(import.meta.url), WIN = process.platform === "win32", NAME = /^markroom-test-(?:(\d+)-)?[\w-]+$/, QUIET = 10 * 60 * 1000;
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };

// deletes one test folder; false when something still holds it
function remove(dir, tries = 1) {
  let st; try { st = fs.lstatSync(dir); } catch (_) { return true; }
  if (!NAME.test(path.basename(dir)) || !st.isDirectory() || path.resolve(path.dirname(dir)) !== path.resolve(os.tmpdir())) return false;   // never a link, never another place
  for (let i = 0; i < tries; i++) { if (i) sleepSync(200); try { fs.rmSync(dir, { recursive: true, force: true }); return true; } catch (_) {} }
  return false;
}
function killTree(pid) {
  try { WIN ? execFileSync("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore" }) : process.kill(pid, "SIGKILL"); } catch (_) {}
}

// ---- during a run ----
const made = new Set(); let janitor = null;
const tell = (line) => { try { janitor.stdin.write(line + "\n"); } catch (_) {} };
function own(dir) {   // this run's to delete
  if (!janitor) {
    janitor = spawn(process.execPath, [ME, "--janitor"], { stdio: ["pipe", "ignore", "ignore"], detached: true, windowsHide: true });
    janitor.on("error", () => {}); janitor.stdin.on("error", () => {}); janitor.unref(); janitor.stdin.unref();
  }
  tell("dir " + dir); return dir;
}
export function tmpDir(name) { const d = own(fs.mkdtempSync(path.join(os.tmpdir(), `markroom-test-${process.pid}-${name}-`))); made.add(d); return d; }
export const watch = (pid) => tell("pid " + pid);          // a browser to close if this run is stopped
export const unwatch = (pid) => tell("gone " + pid);
process.on("exit", () => { for (const d of made) remove(d); });   // what is still held a moment longer, the helper deletes

// ---- before a run: what a stopped one left ----
function newest(dir) {
  let t = fs.lstatSync(dir).mtimeMs;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); try { t = Math.max(t, e.isDirectory() ? newest(p) : fs.lstatSync(p).mtimeMs); } catch (_) {} }
  return t;
}
// browsers left running on a folder, found by the folder's name in their command line
function browsersOn(name) {
  try {
    const out = WIN ? execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name LIKE '%headless%shell.exe' OR Name='msedge.exe' OR Name='chrome.exe' OR Name='brave.exe'\" | ForEach-Object { \"$($_.ProcessId) $($_.CommandLine)\" }"], { encoding: "utf8", windowsHide: true })
      : execFileSync("ps", ["-axww", "-o", "pid=,command="], { encoding: "utf8" });
    return out.split("\n").filter((l) => l.includes("--user-data-dir=") && l.includes(name)).map((l) => parseInt(l, 10)).filter(Boolean);
  } catch (_) { return []; }
}
export function sweep(quiet = QUIET) {
  for (const e of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
    const m = NAME.exec(e.name), dir = path.join(os.tmpdir(), e.name);
    if (!m || !e.isDirectory()) continue;
    try {
      if (Date.now() - newest(dir) < quiet || (m[1] && alive(+m[1]))) continue;   // another run may be using it
      // claimed by a new name, so only one of the test files running side by side takes it; Windows refuses while a file in it is open
      const claimed = path.join(os.tmpdir(), `markroom-test-${process.pid}-sweep-${e.name.replace(/^markroom-test-/, "")}`.slice(0, 120));
      try { fs.renameSync(dir, claimed); } catch (_) { browsersOn(e.name).forEach(killTree); sleepSync(500); fs.renameSync(dir, claimed); }
      own(claimed);   // the helper deletes it, so no test waits
    } catch (_) {}
  }
}

// ---- the helper: waits for the run to end, however it ends ----
if (process.argv[1] && path.resolve(process.argv[1]) === ME && process.argv[2] === "--janitor") {
  const dirs = [], pids = new Set(); let rest = "";
  process.stdin.on("data", (d) => {
    const lines = (rest + d).split("\n"); rest = lines.pop();
    for (const l of lines) { const i = l.indexOf(" "), k = l.slice(0, i), v = l.slice(i + 1); if (k === "dir") dirs.push(v); else if (k === "pid") pids.add(+v); else pids.delete(+v); }
  });
  const end = () => { pids.forEach(killTree); for (const d of dirs) remove(d, 600); process.exit(0); };   // Windows can hold a killed browser's files for many seconds: up to two minutes
  process.stdin.on("end", end); process.stdin.on("error", end);
} else sweep();
