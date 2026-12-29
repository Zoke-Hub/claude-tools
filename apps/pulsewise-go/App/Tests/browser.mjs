// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// A made-up computer (play.py) and a hidden Edge or Chrome at phone size, for the page's tests and its pictures.
// BROWSER names another browser. Needs: Node 22 or newer.
// Gives: open(port) -> { PORT, keys(), say, cdp, run, go, until, text, has, faults, asked, events (of the page's worker), size, dark, shot, close }.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BROWSER = process.env.BROWSER ?? ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'].find(existsSync);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function open(PORT) {
  const DEBUG = PORT + 1;
  // ---- the made-up computer ----
  const py = process.platform === 'win32' ? ['py', ['-3']] : ['python3', []];
  const computer = spawn(py[0], [...py[1], path.join(HERE, 'play.py'), String(PORT)], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = readline.createInterface({ input: computer.stdout })[Symbol.asyncIterator]();
  let [key, admin] = (await lines.next()).value.split(' ');
  const say = async word => { computer.stdin.write(word + '\n'); const said = (await lines.next()).value.split(' '); if (said.length === 2) key = said[1]; return said; };

  // ---- the browser ----
  const profile = mkdtempSync(path.join(tmpdir(), 'go-page-'));
  const browser = spawn(BROWSER, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  const socket = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(), faults = [], asked = [], events = [];
  await new Promise(r => socket.onopen = r);
  let id = 0;
  socket.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') faults.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method?.startsWith('ServiceWorker.')) events.push(m);
    if (m.method === 'Network.requestWillBeSent') asked.push(m.params.request.url);
    if (m.method === 'Log.entryAdded' && m.params.entry.source === 'security') faults.push(m.params.entry.text);
  };
  const cdp = (method, params = {}) => new Promise(r => { waiting.set(++id, r); socket.send(JSON.stringify({ id, method, params })); });
  // (While the page changes the browser answers with an error and no result. Who only looks, looks again; a press that got none has to be known.)
  const look = async (js, isSure = false) => {
    const { result, error } = await cdp('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
    if (error && isSure) throw new Error(`the browser gave no answer (${error.message}): ${js}`);
    if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
    return result?.result.value;
  };
  const run = js => look(js, true);
  for (const d of ['Page', 'Runtime', 'Network', 'Log', 'ServiceWorker']) await cdp(d + '.enable');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  const text = async () => await look('document.getElementById("page")?.innerText ?? ""') ?? '';   // (none for a moment while it loads anew)
  const go = async (hash, where = '/') => {
    await run('window.isOld = true'); await cdp('Page.navigate', { url: 'about:blank' });
    // (A browser keeps 50 steps, and with more of them "back" goes wrong. Before the page opens: later, the page's own steps would go too.)
    await cdp('Page.resetNavigationHistory');
    await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT}${where}#${hash}` });
    for (let i = 0; i < 700 && !await look('!window.isOld && location.href !== "about:blank" && document.readyState !== "loading"'); i++) await sleep(20);
  };
  // (Waits only as long as it takes: the limit is for a computer that is busy with something else.)
  async function until(js, within = 15000) {
    for (const end = Date.now() + within; Date.now() < end; await sleep(50)) if (await look(js)) return;
    throw new Error(`not within ${within} ms: ${js}\n   the page says: ${(await text()).replace(/\n+/g, ' | ')}`);
  }
  const has = words => `!!document.getElementById("page")?.innerText.includes(${JSON.stringify(words)})`;
  const size = (width, height = 844) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  const dark = is => cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: is ? 'dark' : 'light' }] });
  const shot = async file => writeFileSync(file, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
  async function close() {
    socket.close(); browser.kill(); computer.stdin.end(); computer.kill();
    await sleep(500); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* still closing */ }
  }
  await size(390);
  return { PORT, keys: () => ({ key, admin }), say, cdp, run, go, until, text, has, faults, asked, events, size, dark, shot, close };
}
