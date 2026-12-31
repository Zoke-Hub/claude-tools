// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The phone page's tests, in a hidden browser at phone size, against a made-up computer: node Tests/test_page.mjs
// Needs: browser.mjs, play.py.
import { createECDH } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { open, sleep } from './browser.mjs';

const { PORT, keys, say, cdp, run, go, until, text, has, faults, asked, events, size, dark, close } = await open(+(process.argv[3] ?? 47655));
const goLook = async n => { await go(keys().key); await run(`localStorage.setItem('look', ${n})`); await go(keys().key); };
const same = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

/// The same once it is so, within 15 seconds: a busy computer takes longer.
const becomes = async (ask, b) => { for (let i = 0; i < 150 && JSON.stringify(await ask()) !== JSON.stringify(b); i++) await sleep(100); same(await ask(), b); };

const cases = {
  async 'every look shows every chat, its state and the time left'() {
    for (const look of [1, 2, 3]) {
      await goLook(look); await until(has('Recipe cards')); await until(has('· Live'));
      const words = await text();
      for (const w of ['Travel photo sorter', 'Needs you', 'Coffee explainer video', 'Garden website', 'Invoice templates', 'Done', 'Studio PC · Live']) if (!words.includes(w)) throw new Error(`look ${look} misses "${w}"`);
      if (!/\b[6-9]\s*min left/.test(words)) throw new Error(`look ${look} misses the time left`);
      same(await run('document.documentElement.scrollWidth'), 390);
    }
  },
  async 'words from a chat are never HTML'() {
    await say('html');
    for (const look of [1, 2, 3]) {
      await goLook(look); await until(has('<img src=x')); await until(has('· Live'));
      same(await run('[document.querySelectorAll("#page img, #page b b, #page script, #page i i").length, document.title]'), [0, '(1) PulseWise Go']);
    }
    await say('usual');
  },
  async 'a change shows within 2 seconds'() {
    await go(keys().key); await until(has('Coffee')); await say('empty');
    await until(has('No chat is working'), 2000); await say('usual'); await until(has('Coffee'), 2000);
  },
  async 'lost: dimmed, says how old, no time left; and back by itself'() {
    await go(keys().key); await until(has('Coffee')); await say('stop');
    await until(has('Not connected'), 9000);
    const words = await text();
    if (/min left/.test(words) || !words.includes('just now') || words.includes('Live')) throw new Error('old numbers look live: ' + words);
    if (Number(await run('getComputedStyle(document.querySelector(".body")).opacity')) > .8) throw new Error('not dimmed');
    await say('start'); await until(has('Studio PC · Live'), 8000);
    same((await text()).includes('Not connected'), false);
  },
  async 'a new code cuts off the open page'() {
    await go(keys().key); await until(has('Coffee')); const old = keys().key; await say('new');
    await until(has('This code was replaced'), 2000);
    same((await text()).includes('Coffee'), false);
    await go(old); await until(has('This code was replaced')); await go(keys().key); await until(has('Coffee'));
  },
  async 'off, and turned on from the phone'() {
    await say('off'); await go(keys().key); await until(has('PulseWise Live is off on Studio PC'));
    same((await text()).includes('Coffee'), false);
    await run('document.querySelector(".turn-on").click()'); await until(has('Coffee'), 2000);
  },
  async 'no code, and a computer that is not there'() {
    await run('localStorage.clear()'); await go(''); await until(has('Scan the code first'));
    await go(keys().key); await until(has('Coffee')); await say('stop'); await sleep(200);
    await until(has('Not connected'), 9000); await say('start'); await until(has('· Live'), 8000);
  },
  async 'back from the background it asks at once'() {
    await go(keys().key); await until(has('Coffee'));
    // The page thinks 10 minutes went by while the phone slept.
    await run('(() => { const real = Date.now; Date.now = () => real() + 600000; document.dispatchEvent(new Event("visibilitychange")); window.words = document.getElementById("page").innerText; })()');
    // (Read in the same moment: the answer can be there before a second look.)
    const words = await run('words'); if (!words.includes('Updating') || words.includes('Studio PC') || words.includes('· Live') || words.includes('min left')) throw new Error('old numbers still look live: ' + words);
    await until(has('· Live'), 2000);
  },
  async 'a line cut in passing is mended without a word'() {
    await go(keys().key); await until(has('Coffee'));
    await run(`window.seen = []; new MutationObserver(() => { const w = document.getElementById('page').innerText; if (!w.includes('· Live') || w.includes('Not connected')) seen.push(w.slice(0, 80)); }).observe(document.getElementById('page'), { childList: true, subtree: true, characterData: true, attributes: true }); 1`);
    await say('stop'); await sleep(2500); await say('start'); await sleep(200); await say('further'); await until(has('71%'), 8000); same(await run('seen'), []); await say('usual');
  },
  async 'long and strange chats keep to the page'() {
    await say('long');
    for (const look of [1, 2, 3]) for (const width of [390, 320]) {
      await size(width);
      await goLook(look); await until(has('Donaudampf'));
      same([look, await run('document.documentElement.scrollWidth')], [look, width]);
    }
    await size(390);
    await say('usual');
  },
  async 'every chat that waits is yellow, in every look'() {
    await say('needs2');
    for (const look of [1, 2, 3]) {
      await goLook(look); await until(has('Coffee'));
      // (The yellow of the light or the dark page, whichever this computer uses.)
      same(await run('[...document.querySelectorAll(".is-needs:is(.chat, .hero)")].map(e => ["rgb(245, 198, 79)", "rgb(233, 186, 71)"].includes(getComputedStyle(e).backgroundColor))'), [true, true]);
    }
    await say('usual');
  },
  async 'a bar moves on in place: the same element, not a new one'() {
    await goLook(1); await until(has('9 min left')); await run('window.bar = document.querySelectorAll(".chat")[1].querySelector(".beats span:nth-child(3) i"); 1');
    await say('further'); await until(has('71%'));
    same(await run('[bar.isConnected, bar.style.transform]'), [true, 'scaleX(0.8)']);
    await say('usual');
  },
  async 'a short page does not scroll, off does not say Live'() {
    await say('empty'); await go(keys().key); await until(has('No chat is working'));
    same(await run('document.documentElement.scrollHeight - innerHeight'), 0);
    await say('off'); await until(has('is off on')); same((await text()).includes('· Live'), false);
    await say('on'); await say('usual');
  },
  async 'a press on a chat opens its details, in every look, and back closes them'() {
    for (const look of [1, 2, 3]) {
      await goLook(look); await until(has('Garden'));
      await run('document.querySelector("[aria-label^=Coffee]").click()'); await until(has('2 of 4 done'));
      const words = await text();
      for (const w of ['58%', '9 min left', '1. Script', '6 min', '12 / 12 lines', '3. Render the draft', '0 of 3 parts done', '4 min so far', '5 / 12 scenes', '0 / 8 checks', 'Scene 7 of 12', 'Nudge'])
        if (!words.includes(w)) throw new Error(`look ${look} misses "${w}": ${words}`);
      if (words.includes('Garden') || words.includes('4 / 4 beats')) throw new Error('shows more than was opened');
      await run('history.back()'); await until(has('Garden'));
    }
  },
  async 'two computers with chats: it starts with both, and each has the way back'() {
    await say('mac'); await go(keys().key); await until(has('1 working')); const words = await text();
    for (const w of ['Studio PC', '1 waiting for you', '3 working · 1 done', 'MacBook', '1 working']) if (!words.includes(w)) throw new Error(`misses "${w}": ${words}`);
    same(await run('[document.documentElement.scrollWidth, !!document.querySelector(".up")]'), [390, false]);
    same(await run('[...document.querySelectorAll(".tile")].map(t => [t.querySelectorAll(".device rect").length, t.querySelector(".device rect").getAttribute("height"), !!t.querySelector(".dot")])'), [[1, '27', true], [1, '16', true]]);   // a screen, a Mac mini
    await run('document.querySelector("[aria-label^=MacBook]").click()'); await until(has('MacBook · Live')); same((await text()).includes('Coffee'), false);
    await run('document.querySelector("[aria-label^=Podcast]").click()'); await until(has('0 of 2 done')); await run('document.querySelector(".back").click()'); await until(has('MacBook · Live'));
    await run('document.querySelector(".up").click()'); await until(has('1 waiting for you')); same(await run('!!document.querySelector(".up")'), false);
    await run('document.querySelector("[aria-label^=Studio]").click()'); await until(has('Studio PC · Live')); await run('history.back()'); await until(has('1 working'));
    for (const width of [320, 390]) { await size(width); await sleep(100); same(await run('document.documentElement.scrollWidth'), width); }
  },
  async 'one computer with chats: it starts there, and the others are one press away'() {
    await say('macidle'); await go(keys().key); await until(has('Studio PC · Live')); await until(has('Coffee')); await run('document.querySelector(".up").click()'); await until(has('No chat is working'));
    await run('document.querySelector("[aria-label^=MacBook]").click()'); await until(has('MacBook · Live')); await run('history.back()'); await until(has('1 waiting for you'));
  },
  async 'back from the computer the app opened with is all of them, by the phone\'s own gesture too'() {
    const steps = async () => { const { result: { entries, currentIndex } } = await cdp('Page.getNavigationHistory'); return entries.slice(0, currentIndex + 1).filter(e => e.url.includes(`:${PORT}`)).length; };
    const isAll = async () => { await until(has('Your computers')); same(await run('history.state'), { at: null }); };
    const fresh = async () => { await until(has('Studio PC · Live')); await until('!!history.state?.at'); };
    await say('macidle'); await go(keys().key); await fresh(); await cdp('Page.resetNavigationHistory'); await go(keys().key); await fresh();
    // Nothing was pressed; then the settings and a chat between; then a page loaded anew: always one step.
    const first = await steps(); await run('history.back()'); await isAll(); same(await steps(), first - 1);
    await run('history.forward()'); await until(has('Studio PC · Live'));
    for (const press of ['.gear', '[aria-label^=Coffee]']) { await run(`document.querySelector("${press}").click()`); await until('!!history.state.open'); await run('history.back()'); await until(has('Studio PC · Live')); }
    await run('window.isOld = true; location.reload()'); await until('!window.isOld'); await fresh(); same(await steps(), first); await run('history.back()'); await isAll();
    await run('history.forward()'); await until(has('Studio PC · Live')); await run('document.querySelector(".up").click()'); await isAll(); await say('alone');
  },
  async 'the computer the page came from is off: the app opens all the same, with the other'() {
    await say('mac'); await go(keys().key); await until(has('1 working')); await until(`caches.open('page').then(c => c.match('/all.js')).then(x => !!x)`);
    // What was last seen shows at once, and then that it is off. (Kept from here on: what each said.)
    await say('stop'); await go(keys().key); await until(has('1 waiting for you'), 1000); await until(has('Not connected'), 12000); same((await text()).includes('1 working'), true);
    await run('document.querySelector("[aria-label^=MacBook]").click()'); await until(has('MacBook · Live')); await until(has('Podcast notes')); await run('document.querySelector(".up").click()'); await until(has('Not connected'));
    // A phone that kept nothing of either starts with the one that answers.
    await run('localStorage.removeItem("last")'); await run('Storage.prototype.setItem = () => {}'); await go(keys().key); await until(has('MacBook · Live'), 9000);
    await say('start'); await until(has('Podcast notes')); await run('document.querySelector(".up").click()'); await until(has('1 waiting for you'), 9000);
  },
  async 'it opens with what was last seen, before any computer answers'() {
    await say('usual'); await say('mac'); await go(keys().key); await until(has('1 working')); await until(`caches.open('page').then(c => c.match('/slide.js')).then(x => !!x)`);
    // The first words on the page, and all it says until the computers answer. (Asked before anything of the page runs.)
    const { result: { identifier } } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.seen = []; const real = window.fetch; window.fetch = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return real(...a); };
      new MutationObserver(() => { const w = document.getElementById('page')?.innerText; if (w && seen.at(-1)?.[1] !== w) seen.push([performance.now(), w]); }).observe(document, { childList: true, subtree: true, characterData: true });` });
    await go(keys().key); await sleep(700); const [at, words] = await run('seen[0]');
    same([at < 1500, words.includes('1 waiting for you'), words.includes('1 working'), words.includes('Looking'), await run('document.querySelectorAll(".tile .dot, .is-off").length')], [true, true, true, false, 0]);
    await until('document.querySelectorAll(".tile .dot").length === 2');
    // One has nothing to see any more: it goes to the other by itself, unless the person has touched the page.
    await run('window.isOld = true'); await say('macidle'); await go(keys().key); await until(has('Updating'), 9000).catch(() => {}); await until(has('Studio PC · Live')); await say('mac'); await sleep(600);
    await go(keys().key); await until(has('1 working')); await until('document.querySelectorAll(".tile .dot").length === 2'); await sleep(300); await say('macidle'); await go(keys().key); await until(has('Your computers'), 1200);
    await run('document.getElementById("page").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))'); await until(has('No chat is working')); await sleep(400); same((await text()).includes('Your computers'), true);
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier }); await say('alone'); await go(keys().key); await until(has('Studio PC · Live'));
  },
  async 'a newer page comes whole after the start, and then it opens with that'() {
    await go(keys().key); await until(has('Coffee')); await until('!!navigator.serviceWorker.controller'); await until(`caches.open('page').then(c => c.match('/all.js')).then(x => !!x)`);
    const put = "caches.open('page').then(async c => { const a = await c.match('/theme.js'); await c.put('/theme.js', new Response(await a.text() + ';window.isOlder = true;', { headers: a.headers })); })";
    await run(put); await go(keys().key); await until(has('Coffee')); same(await run('window.isOlder ?? false'), true);   // from what is kept, as long as the computer has no newer one
    await run('window.isOld = true'); await run('localStorage.setItem("page", JSON.stringify("older"))'); await until('!window.isOld && !window.isOlder && JSON.parse(localStorage.getItem("page")) !== "older"', 9000); await until(has('Coffee'));
    await sleep(1500); same(await run('[window.isOlder ?? false, performance.now() > 1400]'), [false, true]);   // once, not over and over
  },
  async 'a newer page also reaches an iPhone whose worker is not there yet as the app starts'() {
    // (Safari can say that no worker has the page, though it just came out of what that worker keeps.)
    const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'if (window.ServiceWorkerContainer) Object.defineProperty(ServiceWorkerContainer.prototype, "controller", { get: () => null });' });
    await run("caches.open('page').then(async c => { const a = await c.match('/theme.js'); await c.put('/theme.js', new Response(await a.text() + ';window.isOlder = true;', { headers: a.headers })); })");
    await run('localStorage.setItem("page", JSON.stringify("older"))'); await go(keys().key); await until(has('Coffee')); await sleep(2500);
    same(await run('[window.isOlder ?? false, JSON.parse(localStorage.getItem("page")) !== "older"]'), [false, true]);
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    // And by itself, without the page's help: the worker is another one with each version of the page, so the phone fetches it with all it keeps.
    const last = async () => (await (await fetch(`http://127.0.0.1:${PORT}/worker.js`)).text()).trim().split('\n').at(-1), before = await last(); await say('stop'); await say('newer'); same([/^\/\/ [0-9a-f]{12}$/.test(before), await last()], [true, '// newer']); await say('stop'); await say('start'); await say('usual');
  },
  async 'a chat that waits with no list shows no bar and no percentage'() {
    await go(keys().key); await until(has('Coffee')); same(await run(`import('/pieces.js').then(p => { const c = { state: 'needs', pct: 100, beats: [] }, has = { ...c, beats: [{ weight: 1, fill: 1, state: 'done' }] }, v = { phase: 'live' }; return [p.beats(c), p.aside(c, v), p.beats(has).className, p.aside(has, v).textContent]; })`), [null, null, 'beats', '100%']);
  },
  async 'an iPhone has its plain squares from one font, by its own sizes'() {
    // (As an iPhone with iOS 18.7 measured them, 2026-12-28: height, depth, left, right, width.)
    const sizes = { '\u25A0': [70.8, .4, 0, 90.7, 90.7], '\u25A1': [70.9, .5, 0, 90.9, 90.9], '\u25A3': [71.1, 0, 0, 86.5, 86.5], '\u25A0\uFE0E': [62, 0, 0, 88.5, 88.5], '\u25A1\uFE0E': [61.9, 0, 0, 87.4, 87.4], '\u25A3\uFE0E': [61.9, 0, 0, 87.4, 87.4] };
    const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{ const sizes = ${JSON.stringify(sizes)}, real = CanvasRenderingContext2D.prototype.measureText; CanvasRenderingContext2D.prototype.measureText = function (t) { if (!/^[\u2580-\u25FF]\uFE0E?$/.test(t)) return real.call(this, t); const [a, d, l, r, w] = sizes[t] ?? [55.8, 3.8, 0, 60.2, 60.2]; return { actualBoundingBoxAscent: a, actualBoundingBoxDescent: d, actualBoundingBoxLeft: l, actualBoundingBoxRight: r, width: w }; }; }` });
    await go(keys().key); await until(has('Coffee')); same(await run('import("/notify.js").then(n => n.notifications({ key: "x", kept: { get: (_, or) => or, set() {} }, computers: () => [], changed() {} }).state.wants.plain)'), '\u25A0\uFE0E\u25A3\uFE0E\u25A1\uFE0E');
    await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  },
  async 'a computer with another address stays the same one, also in an app that was closed'() {
    await say('mac'); await go(keys().key); await until(has('1 working')); await until(`caches.open('page').then(c => c.match('/slide.js')).then(x => !!x)`);
    // Each card there ever was, while the address changes under the open page.
    await run(`(() => { const seen = window.seen = new Set(), look = () => document.querySelectorAll('.computer').forEach((c, i, all) => seen.add(all.length + ' ' + c.querySelector('.title').textContent + (/Looking|reach|Not connected/.test(c.innerText) ? ' lost' : ''))); look(); new MutationObserver(look).observe(document.getElementById('page'), { childList: true, subtree: true, characterData: true }); })()`);
    await say('move'); await until(`localStorage.getItem('at')?.includes(':${PORT + 4}')`, 9000); await say('further'); await until(has('1 waiting for you')); await sleep(3000);
    same(await run('[...window.seen].sort()'), ['2 MacBook', '2 Studio PC']);
    // Opened again: the page's own address is gone for good, and what is kept opens at once.
    await go(keys().key); await until(has('1 working'), 9000); await until(has('1 waiting for you'), 9000); same(await run('document.querySelectorAll(".computer").length'), 2);
    // A newer page comes from the new address, whole, and the app starts with it.
    await run('window.isOld = true'); await run('localStorage.setItem("page", JSON.stringify("older"))'); await until('!window.isOld && JSON.parse(localStorage.getItem("page")) !== "older"', 9000); await until(has('1 working'), 9000);
    // And its old name back.
    await say('back'); await until(`localStorage.getItem('at') === JSON.stringify(location.origin)`, 15000); await until(has('1 waiting for you')); same(await run('document.querySelectorAll(".computer").length'), 2); await say('usual');
  },
  async 'a computer slides to its buttons, and the bell turns its notifications on this phone off and on'() {
    await say('mac'); await go(keys().key); await run('localStorage.removeItem("slid")'); await go(keys().key); await until(has('1 working')); await until(has('Slide a computer'));
    const slide = async (n, far) => { const [x, y] = await run(`(() => { const r = document.querySelectorAll('.computer')[${n}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + 30]; })()`); const touch = (type, to) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: to, y }] }); await touch('touchStart', x); for (let i = 1; i <= 10; i++) { await touch('touchMove', x + far * i / 10); await sleep(16); } await touch('touchEnd'); await sleep(600); };
    const seen = () => run(`[...document.querySelectorAll('.slide')].map(s => [...s.children].findIndex(c => { const r = c.getBoundingClientRect(); return c.matches('.sides') && r.left >= 0 && r.right <= innerWidth; }))`), toast = () => run('document.querySelector("#toast.is-up")?.innerText ?? null');
    same(await seen(), [-1, -1]); same(await run('document.documentElement.scrollWidth'), 390);
    await slide(1, -140); same(await seen(), [-1, 2]); await slide(0, 140); same(await seen(), [0, -1]);                          // to either side, one at a time
    await run('document.querySelector("[aria-label^=MacBook].open").click()'); await sleep(450); same([await seen(), (await text()).includes('1 working')], [[-1, -1], true]);   // a press beside it only closes it
    await slide(1, -140); await run('document.querySelectorAll(".slide")[1].lastElementChild.lastElementChild.click()'); await until('!!document.querySelector("#toast.is-up")');
    same(await toast(), 'Notifications off for MacBook'); await sleep(500); same(await seen(), [-1, -1]);
    same([(await text()).includes('1 working'), (await text()).includes('Slide a computer'), await run('document.querySelectorAll(".computer .title .icon").length')], [true, false, 1]);   // its chats stay
    await go(keys().key); await until(has('1 working')); same(await run('[document.querySelectorAll(".computer .title .icon").length, document.querySelectorAll(".slide")[1].lastElementChild.lastElementChild.ariaLabel]'), [1, 'Turn notifications from MacBook on on this phone']);
    await slide(1, 140); await run('document.querySelectorAll(".slide")[1].firstElementChild.firstElementChild.click()'); await until('!!document.querySelector("#toast.is-up")'); same(await toast(), 'Notifications on for MacBook, but off in Settings');
    await sleep(4000); same(await toast(), null); same(await run('localStorage.getItem("quiet")'), '[]');
    // For the keys and a screen reader there is one of each button, and it comes into sight.
    same(await run('document.querySelectorAll(".slide")[0].querySelectorAll(".sides:not([aria-hidden]) .side:not([tabindex])").length'), 2);
    await run('document.querySelector(".slide .side:not([tabindex])").focus()'); await sleep(400); same(await seen(), [2, -1]);
  },
  async 'the hand on the slide nudges every chat of that computer that works'() {
    await go(keys().key); await run('localStorage.setItem("slid", "true")'); await say('mac'); await go(keys().key); await until(has('1 working')); await until(has('Slide a computer for more'));   // (the line is new to who knew the bell)
    const hand = n => run(`document.querySelectorAll('.slide')[${n}].lastElementChild.firstElementChild.click()`), toast = () => run('document.querySelector("#toast.is-up")?.innerText ?? null'), sent = () => run('window.nudges');
    // (Counted in the page: the browser asks another computer first whether it may, which is no nudge.)
    await run('{ const own = fetch; window.nudges = 0; window.fetch = (to, how) => { if (String(to).includes("nudge/")) window.nudges++; return own(to, how); }; }'); await hand(0); await becomes(toast, 'Nudged 3 chats on Studio PC'); same([await sent(), (await text()).includes('Slide a computer')], [3, false]);
    await hand(1); await becomes(toast, 'Nudged 1 chat on MacBook'); same(await sent(), 4);
    await say('macidle'); await until('!!document.querySelectorAll(".slide")[1].querySelector(".is-idle")'); await hand(1); await becomes(toast, 'Nothing to nudge on MacBook'); same(await sent(), 4);
    await say('mac'); await until(has('1 working')); await say('alone');
  },
  async 'the top bar stays on one line on a small phone, and nothing in it touches'() {
    await say('alone'); await go(keys().key); await until(has('Studio PC · Live'));
    const name = words => run(`fetch('name', { method: 'POST', headers: { 'X-Key': '${keys().key}' }, body: JSON.stringify({ name: ${JSON.stringify(words)} }) }).then(() => 0)`);
    // Whether it is one line with room between its parts, how large the logo is, whether the name is whole, and that "Live" can be seen.
    const bar = () => run(`(() => { const box = s => document.querySelector(s).getBoundingClientRect(), all = ['.up', '.brand', '.link', '.gear'].map(box), who = document.querySelector('.who'), how = box('.how'), link = box('.link');
      return { isLine: link.height < 24 && all.every((b, i) => !i || b.left >= all[i - 1].right - 1), logo: Math.round(all[1].width), isWhole: who.scrollWidth <= who.clientWidth + 1, isSaid: how.right <= link.right + 1, page: document.documentElement.scrollWidth }; })()`);
    const seen = {};
    for (const [width, words] of [[390, 'Studio PC'], [375, 'Workshop'], [320, 'Workshop'], [320, 'A computer with quite a long name']]) {
      await size(width); await name(words); await until(has(words + ' · Live')); await sleep(150); const b = seen[`${width} ${words.length}`] = await bar();
      same([b.isLine, b.isSaid, b.page, b.isWhole], [true, true, width, words.length < 20]);
    }
    same([seen['390 9'].logo > 145, seen['320 8'].logo < 130, seen['320 8'].logo > 105], [true, true, true]);
    await size(390); await name('Studio PC'); await until(has('Studio PC · Live')); await sleep(150); same((await bar()).logo, seen['390 9'].logo); await say('mac');
  },
  async 'names, and a computer that left'() {
    await go(keys().key); await until(has('1 working')); await run('document.querySelector(".gear").click()'); await until(has('Computers'));
    same(/PulseWise Go \d+\.\d+\.\d+, by Zoke$/.test((await text()).trim()), true); same((await text()).includes('Live'), false);   // (they are for all computers)
    await until('document.querySelectorAll(".naming input:enabled").length === 2'); same(await run('[...document.querySelectorAll(".naming input")].map(i => i.value)'), ['Studio PC', 'MacBook']);
    await run(`(() => { const i = document.querySelectorAll('.naming input')[1]; i.focus(); i.value = 'Laptop'; i.dispatchEvent(new Event('change', { bubbles: true })); })()`); await sleep(500); same((await say('names')).slice(1, 3), ['Studio_PC', 'Laptop']);
    await run('document.querySelector(".back").click()'); await until(has('Laptop')); await say('alone'); await until('!document.getElementById("page").innerText.includes("Laptop")', 9000); same(await run('localStorage.getItem("others")'), '[]');
    // One computer has the page of all as well, with its menu.
    await go(keys().key); await until(has('Studio PC · Live')); await run('document.querySelector(".up").click()'); await until(has('1 waiting for you')); same(await run('document.querySelectorAll(".slide").length'), 1);
    await run('document.querySelector("[aria-label^=Studio].open").click()'); await until(has('Studio PC · Live'));
  },
  async 'a finished chat goes once it was seen, not from under who reads it'() {
    await run('localStorage.setItem("look", 1)'); await cdp('Page.navigate', { url: 'about:blank' }); await size(390, 420); await say('empty'); await say('usual'); await go(keys().key); await until(has('Recipe cards')); await say('soon'); await sleep(1500); same((await text()).includes('Recipe cards'), true);   // below the edge of the screen: not seen yet
    await run('document.querySelector(".chat.is-done").scrollIntoView()'); await until('!document.getElementById("page").innerText.includes("Recipe cards")', 6000);
    await say('late'); await say('usual'); await until(has('Recipe cards')); await run('document.querySelector("[aria-label^=Recipe]").click()'); await until(has('2 of 2 done')); await say('soon'); await sleep(2500); same((await text()).includes('2 of 2 done'), true);
    await run('document.querySelector(".back").click()'); await until('!document.getElementById("page").innerText.includes("Recipe cards")', 6000); await say('late'); await say('usual'); await until(has('Recipe cards')); await size(390);
  },
  async 'beats open and close, by their line and by the bar'() {
    await run('document.querySelector("[aria-label^=Coffee]").click()'); await until(has('5 / 12 scenes'));
    await run('document.querySelector("#beat-0 button").click()'); await until(has('4 / 4 beats'));
    await run('document.querySelector("#beat-2 button").click()'); await until('!document.getElementById("page").innerText.includes("5 / 12 scenes")');
    await run('(() => { const b = document.querySelectorAll(".bar-press span")[2].getBoundingClientRect(); document.querySelector(".bar-press").dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.left + 5, clientY: b.top - 12 })); })()');
    await until(has('5 / 12 scenes'));
    // The bar closes it again too, and opens it once more.
    const press = () => run('(() => { const b = document.querySelectorAll(".bar-press span")[2].getBoundingClientRect(); document.querySelector(".bar-press").dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.left + 5, clientY: b.top })); })()');
    await press(); await until('!document.getElementById("page").innerText.includes("5 / 12 scenes")'); await press(); await until(has('5 / 12 scenes'));
    await say('further'); await until(has('71%')); same((await text()).includes('4 / 4 beats'), true); await say('usual');
    // One with no parts, and one that has not begun, open too.
    await run('document.querySelector("#beat-1 button").click()'); await until(has('took 14 min')); await run('document.querySelector("#beat-3 button").click()'); await until(has('Not started yet'));
    // An open beat reaches past its words on both sides, and stays on the page.
    same(await run('(() => { const b = document.getElementById("beat-3").getBoundingClientRect(), w = document.querySelector("#beat-3 .mark").getBoundingClientRect(); return [w.left - b.left >= 8, b.left >= 0, b.right <= innerWidth]; })()'), [true, true, true]);
  },
  async 'what Claude asks is answered from the phone, by one press or by Send'() {
    const press = what => run(`document.querySelector(${JSON.stringify(what)}).click()`), sent = async () => (await say('answers'))[1];
    const openAsk = async scene => { await say(scene); await goLook(1); await until(has('Travel photo sorter')); await until(has('· Live')); await press('.chat .open'); await until('!!document.querySelector(".ask")'); };
    await sent();
    await openAsk('askcard'); for (const w of ['Which layout should the album pages use?', 'One big photo (Recommended)', 'All the same size.']) await until(has(w));
    same((await text()).includes('Close without answering'), false);   // (a card in Claude can only be answered)
    await press('[data-to="0.1"]'); await until(has('Sent to Claude.')); same(await sent(), '{"picks":[[1]]}');
    await press('[data-to="0.2"]'); await sleep(200); same(await sent(), '{}');   // (once is enough)
    await openAsk('askcards'); const off = () => run('document.querySelector(".ask .press").disabled');
    same(await off(), true); await press('[data-to="0.0"]'); await press('[data-to="0.2"]'); same(await off(), true);
    for (const n of [2, 0, 1, 1]) await press(`[data-to="1.${n}"]`);
    same([await off(), await run('[...document.querySelectorAll("[aria-checked=true]")].map(b => b.dataset.to).join()')], [false, '0.2,1.0,1.2']);
    await press('.ask .press'); await until(has('Sent to Claude.')); same(await sent(), '{"picks":[[2],[0,2]]}');
    await openAsk('askwords'); await until(has('yes, move them')); await press('.ask .press'); await until(has('Sent to Claude.')); same(await sent(), '{"isReply":true}');
    await openAsk('askbox'); await press('.ask .not-now'); await until(has('Sent to Claude.')); same(await sent(), '{"isClosed":true}');
    // It has arrived when the chat works again.
    await say('further'); await until('!document.querySelector(".ask")'); await until(has('Answer it in Claude on your computer.'));
    await openAsk('askalone'); await until(has('Answer it in Claude on your computer.')); same(await run('document.querySelectorAll(".ask button").length'), 0);
    // One that doesn't get there says so, and can be pressed again.
    await openAsk('askbox'); await run('{ const own = fetch; window.fetch = (to, how) => String(to).includes("answer/") ? Promise.reject(new Error("no")) : own(to, how); window.own = own; }');
    await press('[data-to="0.0"]'); await until(has('That didn\u2019t reach Claude.')); await run('{ window.fetch = window.own; }'); await press('[data-to="0.0"]'); await until(has('Sent to Claude.')); same(await sent(), '{"picks":[[0]]}');
    await say('usual');
  },
  async 'a question below the edge of the screen has a button that goes to it'() {
    await say('askcard'); await size(852, 393); await goLook(1); await until(has('Travel photo sorter')); await run('document.querySelector(".chat .open").click()');
    const shows = () => run('document.querySelector(".to-ask")?.offsetWidth > 0');
    await becomes(shows, true); await run('document.querySelector(".to-ask").click()'); await becomes(shows, false);
    same(await run('document.querySelector(".options").getBoundingClientRect().top < innerHeight - 40'), true); await size(390); await say('usual');
  },
  async 'every size: nothing too wide, two columns upright on a tablet, the list and a chat on its side'() {
    const seen = () => run('[document.documentElement.scrollWidth - innerWidth, new Set([...document.querySelectorAll(".chat")].map(c => Math.round(c.getBoundingClientRect().left))).size, document.querySelectorAll(".split > .body").length].join()');
    for (const scene of ['usual', 'long']) {
      await say(scene);
      for (const look of [1, 2, 3]) {
        await size(390); await goLook(look); await until(has('· Live')); await until('!!document.querySelector(".chat")');
        for (const [w, h, is] of [[320, 568, '0,1,0'], [390, 844, '0,1,0'], [844, 390, '0,2,0'], [744, 1133, '0,2,0'], [820, 1180, '0,2,0'], [1133, 744, '0,1,2'], [1194, 834, '0,1,2'], [1366, 1024, '0,1,2']]) {
          await size(w, h); await becomes(async () => `${scene} ${look} ${w} ${await seen()}`, `${scene} ${look} ${w} ${is}`);
        }
      }
    }
    await size(390); await say('usual');
  },
  async 'on its side a tablet shows the chat picked beside the list, and back leaves it in one step'() {
    await size(1194, 834); await goLook(1); await until(has('· Live'));
    const now = () => run('[document.querySelector(".detail .title")?.textContent, document.querySelector(".is-shown .title")?.textContent, !!document.querySelector(".back")].join()');
    await becomes(now, 'Travel photo sorter,Travel photo sorter,false');
    const pick = name => run(`[...document.querySelectorAll('.chat')].find(c => c.innerText.includes(${JSON.stringify(name)})).querySelector('.open').click()`);
    await pick('Coffee'); await becomes(now, 'Coffee explainer video,Coffee explainer video,false'); await pick('Garden'); await becomes(now, 'Garden website,Garden website,false');
    // Turned upright it is that chat alone, with the way back to them all.
    await size(834, 1194); await becomes(now, 'Garden website,,true'); await run('document.querySelector(".back").click()'); await becomes(now, ',,false');
    await size(1194, 834); await becomes(now, 'Travel photo sorter,Travel photo sorter,false');
    // The settings have the page to themselves.
    await run('document.querySelector(".gear").click()'); await until(has('Light or dark')); same(await run('document.querySelectorAll(".split").length'), 0); await run('document.querySelector(".back").click()'); await becomes(now, 'Travel photo sorter,Travel photo sorter,false');
    // Each half scrolls by itself.
    await say('long'); await until(has('Rebuild')); await pick('Rebuild'); await until(has('24. A point')); await run('document.querySelector(".split > .detail").scrollTo(0, 400)'); await sleep(100);
    same(await run('[scrollY, document.querySelector(".split > .body").scrollTop, document.querySelector(".split > .detail").scrollTop].join()'), '0,0,400');
    await size(390); await say('usual');
  },
  async 'Nudge all, below the list in every look, only while a chat works'() {
    for (const look of [1, 2, 3]) {
      await goLook(look); await until(has('Nudge all')); await until(has('· Live')); const before = asked.length;
      await run('document.querySelector(".press").click()'); await until(has('Nudged')); same(asked.slice(before).filter(a => a.includes('/nudge/')).length, 3); await becomes(() => run('document.querySelector("#toast.is-up")?.innerText ?? null'), 'Nudged 3 chats on Studio PC');
      same(await run('(() => { const r = document.querySelector(".reach").getBoundingClientRect(); return [Math.round(r.bottom), document.documentElement.scrollWidth]; })()'), [844, 390]);
    }
    // One chat's own Nudge doesn't say it for the others.
    await run('document.querySelector("[aria-label^=Coffee]").click()'); await until(has('58%')); same(await run('document.querySelector(".press").innerText'), 'Nudge');
    // A finished chat that is still under the button wasn't seen yet.
    await goLook(1); await until(has('Nudge all')); const top = await run('document.querySelector(".chat.is-done").getBoundingClientRect().top'), told = () => asked.filter(a => a.endsWith('/seen')).length;
    await size(390, Math.round(top) + 60); await go(keys().key); await until(has('· Live')); await sleep(600); const low = told(); await run('scrollTo(0, 9999)'); await sleep(600); same(told() - low, 1); await size(390);
    await say('empty'); await until(has('No chat is working')); same((await text()).includes('Nudge'), false); await say('usual');
  },
  async 'the toast stands in the middle, whole, on two lines where it has to, and over no button'() {
    await say('usual'); await say('alone');
    const name = words => run(`fetch('name', { method: 'POST', headers: { 'X-Key': '${keys().key}' }, body: JSON.stringify({ name: ${JSON.stringify(words)} }) }).then(() => 0)`);
    // Its lines, whether it is in the middle, whether each line is in the middle of it, whether all of it is inside, and whether it is clear of the button.
    const looks = () => run(`(() => { const t = document.getElementById('toast'), b = t.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(t); const tops = {}; for (const x of [...r.getClientRects()]) { const k = Math.round(x.bottom / 12); const l = tops[k] ??= [x.left, x.right]; l[0] = Math.min(l[0], x.left); l[1] = Math.max(l[1], x.right); }
      const all = Object.values(tops); return [Math.round(r.getBoundingClientRect().height / 20), Math.abs(b.left + b.right - innerWidth) < 2, all.length > 0 && t.scrollWidth <= t.clientWidth && b.left >= 12, getComputedStyle(t).textAlign, b.bottom <= document.querySelector('.press').getBoundingClientRect().top]; })()`);
    for (const [wide, words, lines] of [[390, 'Studio PC', 1], [320, 'The big computer in the studio', 2]]) {
      await size(wide); await go(keys().key); await until(has('· Live')); await name(words); await until(has(words)); await until(has('Nudge all'));
      await run('document.querySelector(".press").click()'); await until('!!document.querySelector("#toast.is-up")'); await sleep(300); same(await looks(), [lines, true, true, 'center', true]);
    }
    await size(390); await name('Studio PC'); await until(has('Studio PC')); await sleep(3500);
  },
  async 'Nudge says so, only for a chat that works'() {
    await goLook(1); await until(has('Garden')); await run('document.querySelector("[aria-label^=Coffee]").click()');
    await until(has('58%')); await run('document.querySelector(".press").click()'); await until(has('Nudged')); await until('!document.getElementById("page").innerText.includes("Nudged")', 6000);
    await run('document.querySelector(".back").click()'); await until(has('Garden'));
    await run('document.querySelector("[aria-label^=Travel]").click()'); await until(has('Answer it in Claude')); same(await run('!!document.querySelector(".press")'), false);
    await run('document.querySelector(".back").click()'); await until(has('Garden'));
    await run('document.querySelector("[aria-label^=Recipe]").click()'); await until(has('2 of 2 done')); same(await run('!!document.querySelector(".press")'), false); await run('document.querySelector(".back").click()'); await until(has('Garden'));
    await say('empty'); await until(has('No chat is working')); await say('usual');
  },
  async 'an open page loads itself anew after an update, and only then'() {
    await go(keys().key); await until(has('Coffee')); await run('window.old = 1');
    await say('stop'); await until(has('Not connected'), 9000); await say('start'); await until(has('· Live'), 8000); same(await run('window.old'), 1);
    await say('stop'); await until(has('Not connected'), 9000); await run('caches.delete("page")'); await say('newer'); await until('window.old === undefined', 12000); await until(has('Coffee'));   // (also with nothing of the page kept yet)
  },
  async 'the key is kept, for an app that starts without it; a replaced one is not'() {
    await go(keys().key); await until(has('Coffee')); await go(''); await until(has('Coffee'));
    await say('new'); await until(has('This code was replaced')); await go(''); await until(has('Scan the code first'));
  },
  async 'a notification opens its chat, with the page open or not'() {
    await go(keys().key); await until(has('Coffee')); const id = await run('document.querySelector("[aria-label^=Garden]").dataset.to');
    await go(`${keys().key}&chat=${id}`); await until(has('1 of 3 done')); same(await run('location.hash'), '#' + keys().key);
    await run('document.querySelector(".back").click()'); await until(has('Coffee'));
    await run(`navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { open: location.origin + '/#${keys().key}&chat=${id}' } }))`); await until(has('1 of 3 done'));
    await run('history.back()'); await until(has('Coffee'));
    // The phone can also go to the link by itself in the open page: one step back is the list, and it stays there.
    const goTo = where => run(`location.href = '#${keys().key}&chat=${where}'`), isList = async () => { await until(has('Coffee')); await sleep(400); same([(await text()).includes('1 of 3 done'), await run('location.hash')], [false, '#' + keys().key]); };
    await goTo(id); await until(has('1 of 3 done')); await run('history.back()'); await isList();
    // From one chat to another, and one that is open already.
    const other = await run('document.querySelector("[aria-label^=Coffee]").dataset.to'); await run('document.querySelector("[aria-label^=Coffee]").click()'); await until(has('2 of 4 done'));
    await goTo(id); await until(has('1 of 3 done')); await run('history.replaceState({ ...history.state, isFirst: true }, "")'); await goTo(id); await until('history.state?.isFirst'); same((await text()).includes('1 of 3 done'), true);
    await run('document.querySelector(".back").click()'); await until(has('2 of 4 done')); await run('document.querySelector(".back").click()'); await isList();
  },
  async 'notifications go on and off, and which ones'() {
    await cdp('Browser.grantPermissions', { origin: `http://127.0.0.1:${PORT}`, permissions: ['notifications'] });
    const phone = createECDH('prime256v1'); phone.generateKeys();
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{
      const link = 'https://push.example/1', sub = { endpoint: link, toJSON: () => ({ endpoint: link, keys: { p256dh: '${phone.getPublicKey('base64url')}', auth: '${Buffer.alloc(16).toString('base64url')}' } }), unsubscribe: async () => { localStorage.removeItem('made'); return true; } };
      if (location.protocol === 'http:' && localStorage.getItem('asApple')) Object.defineProperty(navigator, 'standalone', { value: true });
      if (window.PushManager) Object.assign(PushManager.prototype, { subscribe: async () => { localStorage.setItem('made', '1'); return sub; }, getSubscription: async () => localStorage.getItem('made') ? sub : null });
      // (A browser without a window has no notifications and says no; the page asks only this of them.)
      Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); Notification.requestPermission = async () => 'granted';
    }` });
    const flips = () => run('[...document.querySelectorAll("[role=switch]")].map(b => [b.innerText.trim(), b.ariaChecked])'), press = n => run(`document.querySelectorAll("[role=switch]")[${n}].click()`);
    await go(keys().key); await until(has('Coffee')); await run('document.querySelector(".gear").click()'); await until(has('Light or dark'));
    same(await flips(), [['Notifications', 'false']]);
    await press(0); await until(has('Needs you')); same(await flips(), [['Notifications', 'true'], ['Live progress bar', 'true'], ['Needs you', 'true'], ['Done', 'true'], ['Progress', 'false']]); same((await text()).includes('only Done'), false);
    // The bar and the progress marks go on and off each by itself, and the computer hears of it.
    const wants = async () => JSON.parse(await run('localStorage.getItem("wants")')), pair = async () => { const w = await wants(); return [w.pct, w.marks]; };
    await press(4); await until('document.querySelectorAll(".progress [role=checkbox]").length === 5'); same(await pair(), [true, true]); await press(1); same(await pair(), [false, true]); await press(4); await press(1); same([await pair(), await run('!!document.querySelector(".progress")')], [[true, false], false]);
    await press(3); await until('document.querySelectorAll("[role=switch]")[3].ariaChecked === "false"'); await sleep(200);
    // Kept, also after the phone closed the app.
    await go(keys().key); await until(has('Coffee')); await run('document.querySelector(".gear").click()'); await until(has('Needs you')); same((await flips())[3], ['Done', 'false']);
    await press(0); await until('document.querySelectorAll("[role=switch]").length === 1'); same(await flips(), [['Notifications', 'false']]);
    // An iPhone: Progress, with its marks and small pulses under it, all kept.
    const ticks = () => run('[...document.querySelectorAll("[role=checkbox]")].map(b => [b.innerText.split("\\n")[0].trim(), b.ariaChecked])'), settings = async () => { await go(keys().key); await until(has('Coffee')); await run('document.querySelector(".gear").click()'); await until(has('Light or dark')); };
    await run('localStorage.setItem("asApple", "1"); localStorage.removeItem("wants"); 1'); await settings(); await press(0); await until(has('Needs you'));
    // (From its Home Screen the top bar is solid, and begins lower than the dark blur of its status bar.)
    same(await run('(s => [s.backdropFilter, s.paddingTop, s.backgroundColor === getComputedStyle(document.body).backgroundColor])(getComputedStyle(document.querySelector(".head")))'), ['none', '12px', true]);
    same([(await flips())[3], await ticks()], [['Progress', 'false'], []]); await press(3);
    same(await ticks(), [['20%', 'true'], ['50%', 'true'], ['75%', 'true'], ['90%', 'true'], ['Not for small pulses', 'true']]);
    const by = n => run(`document.querySelectorAll(".progress [role=radio]")[${n}].click()`); await by(0); same([await ticks(), (await text()).includes('Each time a beat is done')], [[['Not for small pulses', 'true']], true]); await sleep(300); same((await say('wants'))[3], '"beats"'); await by(1); await sleep(300);
    // A press whose question is lost on the way, or finds the door full, is asked again by itself; only one that stays lost says so.
    const lose = n => run(`window.lost = 0; window.own ??= window.fetch; window.fetch = (to, how) => (to + '').includes('push/on') && lost < ${n} ? (lost++ % 2 ? Promise.resolve(new Response('', { status: 502 })) : Promise.reject(new TypeError('Load failed'))) : own(to, how); 1`);
    await lose(2); await by(0); await until('window.lost === 2'); await sleep(2500); same([(await text()).includes('didn\u2019t work'), (await say('wants'))[3]], [false, '"beats"']);
    await lose(3); await by(1); await until(has('didn\u2019t work'), 9000); await lose(0); await by(1); await sleep(600); same([(await text()).includes('didn\u2019t work'), (await say('wants'))[3]], [false, '"pct"']);
    await run('[0, 2, 4].forEach(n => document.querySelectorAll("[role=checkbox]")[n].click())'); await sleep(400);
    const now = [['20%', 'false'], ['50%', 'true'], ['75%', 'false'], ['90%', 'true'], ['Not for small pulses', 'false']]; same(await ticks(), now);
    same((await say('wants')).slice(0, 3), ['ok', '[50,90]', 'false']);   // the computer heard the last of them
    // Plain or colour: the plain ones are those that are one size on this phone, and a press sends one here.
    const looks = () => run('[...document.querySelectorAll(".beats-as [role=radio]")].map(b => [b.firstChild.textContent, b.lastChild.textContent, b.ariaChecked])'), [plain, colour] = await looks();
    same([plain[0], /^\u25A0\uFE0E?[\u25A3-\u25EB\u25A1]\uFE0E?\u25A1\uFE0E?\u22A0\uFE0E$/.test(plain[1]), plain[2], colour], ['Plain', true, 'true', ['Colour', '', 'false']]);
    // The coloured ones are drawn, each seen on its ground: no phone's own white square on white.
    same(await run('[...document.querySelectorAll(".beats-as i")].map(i => [i.className, i.offsetWidth > 10, getComputedStyle(i).backgroundColor !== "rgba(0, 0, 0, 0)"])'), [['done', true, true], ['run', true, true], ['track', true, true], ['stop', true, true]]);
    // Under the box, what each means, in both looks.
    same(await run('[document.querySelector(".key").innerText.replace(/[^a-z ,:.]/gi, "").replace(/ +/g, " "), document.querySelectorAll(".key i").length, !!document.querySelector(".flips .key")]'), ['Each square is one beat, in its place: done, in progress, not started, stopped.', 4, false]);
    if (!plain[1].startsWith('\u25A0\u25A1\u25A1')) same(await run(`(() => { const on = document.createElement('canvas').getContext('2d'); on.font = '100px system-ui, -apple-system, Roboto, sans-serif'; const all = '${plain[1].replace('\u22A0\uFE0E', '')}'.match(/.\uFE0E?/gu).map(x => on.measureText(x)); return all.every(m => Math.abs(m.actualBoundingBoxAscent - all[0].actualBoundingBoxAscent) <= 3 && Math.abs(m.width - all[0].width) <= 3); })()`), true);
    await run('window.asked = []; window.real = window.fetch; window.fetch = (to, how) => { if (`${to}`.includes("push/on")) asked.push(JSON.parse(how.body)); return real(to, how); }; document.querySelectorAll(".beats-as [role=radio]")[1].click()');
    await until('window.asked.length'); same(await run('[asked[0].hello, asked[0].wants.beats]'), ['preview', 'colour']); same((await looks()).map(x => x[2]), ['false', 'true']); await sleep(300); same((await text()).includes('didn\u2019t work'), false);
    await settings(); await until(has('Needs you')); same(await ticks(), now); same(await run('document.documentElement.scrollWidth'), 390);
    // (An "open" can come after the goodbye when both are sent at once: silence counts as closed after 20 s, go/push.py.)
    const isOpen = async so => { let said; for (let i = 0; i < 150 && (said = (await say('isopen'))[1]) !== so; i++) await sleep(150); same(said, so); };
    await isOpen('true'); await go(keys().key); await run('document.querySelector(".gear")?.click()'); await cdp('Page.navigate', { url: 'about:blank' }); await isOpen('false');
    await settings(); await until(has('Needs you')); await press(0); await until('document.querySelectorAll("[role=switch]").length === 1'); await run('localStorage.clear()');
  },
  async 'in the Android app the notifications are the app\'s own'() {
    // (Made up: what Main.java's Phone answers.)
    const phone = createECDH('prime256v1'); phone.generateKeys();
    await go(keys().key); await run('sessionStorage.setItem("inApp", "0.2")');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.origin !== 'null' && sessionStorage.getItem('inApp')) window.PulseWiseApp = { is: { version: sessionStorage.getItem('inApp'), permission: 'default', endpoint: '' }, state() { return JSON.stringify(this.is); }, allow(q) { this.is.permission = 'granted'; setTimeout(() => pulsewiseAppSays(q, 'granted')); }, subscribe(q, sender) { window.sender = sender; Object.assign(this.is, { endpoint: 'https://fcm.googleapis.com/fcm/send/app', p256dh: '${phone.getPublicKey('base64url')}', auth: '${Buffer.alloc(16).toString('base64url')}' }); setTimeout(() => pulsewiseAppSays(q, this.is.endpoint)); }, unsubscribe() { this.is.endpoint = ''; }, quiet() { window.quieted = true; } };` });
    await go(keys().key); await run('localStorage.clear()'); await go(keys().key); await until(has('Garden')); await run('document.querySelector(".gear").click()'); await until(has('Light or dark'));
    same((await text()).includes('Get the app'), false);
    await run('document.querySelector("[role=switch]").click()'); await until(has('Live progress bar'), 9000); same(await run('[window.sender.length, !!window.quieted]'), [87, true]); same(await run(`fetch('live', { headers: { 'X-Key': '${keys().key}' } }).then(a => a.body.getReader().read()).then(({ value }) => JSON.parse(new TextDecoder().decode(value)).apps[JSON.parse(localStorage.getItem('appWord'))])`), 2); same((await say('wants'))[0], 'ok');
    await run('document.querySelector("[role=switch]").click()'); await until('document.querySelectorAll("[role=switch]").length === 1'); same(await run('PulseWiseApp.is.endpoint'), '');
    await run('localStorage.clear(); sessionStorage.clear()');
    // An Android phone's browser is offered the app, by one link that opens it or fetches it; no other is.
    const word = () => run('JSON.parse(localStorage.getItem("appWord"))'), file = async () => `http://127.0.0.1:${PORT}/pulsewise-go.apk?w=${await word()}`;
    const links = async agent => { await cdp('Network.setUserAgentOverride', { userAgent: agent }); await go(keys().key); await until(has('Garden')); await run('document.querySelector(".gear").click()'); await until(has('Light or dark')); await sleep(300); return run('[...document.querySelectorAll(".apps a")].map(a => a.getAttribute("href"))'); };
    same(await links('Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/140 Mobile'), [`intent://127.0.0.1:${PORT}/#${keys().key}&w=${await word()}#Intent;scheme=pulsewisego;package=app.pulsewise.go;S.browser_fallback_url=${encodeURIComponent(await file())};end`]); same(await run('document.documentElement.scrollWidth'), 390);
    // In the app itself only a newer one is.
    await run('sessionStorage.setItem("inApp", "0.1")'); same(await links('Mozilla/5.0 (Linux; Android 14; wv) Chrome/140 Mobile'), [await file()]); same((await text()).includes('Version 0.2 is on your computer. This is 0.1.'), true);
    await run('sessionStorage.setItem("inApp", "0.2")'); same(await links('Mozilla/5.0 (Linux; Android 14; wv) Chrome/140 Mobile'), []); await run('sessionStorage.clear(); localStorage.clear()');   // (another phone: this one has the app now)
    await links('Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/140 Mobile');
    // Above the chats, too, until it isn't wanted.
    await run('document.querySelector(".back").click()'); await until(has('There\u2019s an app')); await run('document.querySelector(".not-now").click()'); same((await text()).includes('an app for this phone'), false);
    await go(keys().key); await until(has('Garden')); same((await text()).includes('an app for this phone'), false); await run('localStorage.clear()');
    // The app is opened on the same phone: the open page hears of it, and the offer goes by itself. The settings open the app, or fetch it again.
    await go(keys().key); await until(has('There\u2019s an app')); const w = await word(), post = (path, what) => run(`fetch('/${path}', { method: 'POST', headers: { 'X-Key': '${keys().key}' }, body: ${JSON.stringify(JSON.stringify(what))} }).then(a => a.status)`);
    same(await post('app', { word: w, isHere: true }), 200); await until('!document.getElementById("page").innerText.includes("There\u2019s an app")', 9000);
    await run('document.querySelector(".gear").click()'); await until(has('Open the app')); same(await run('document.querySelector(".again").getAttribute("href")'), await file()); same((await text()).includes('The app on this phone shows them'), false);
    // Its notifications are on: the browser leaves them to it.
    same(await post('push/on', { link: 'https://fcm.googleapis.com/fcm/send/theapp', key: phone.getPublicKey('base64url'), secret: Buffer.alloc(16).toString('base64url'), wants: { needs: true }, word: w, isApp: true }), 200);
    await until(has('The app on this phone shows them'), 9000); await run('localStorage.clear()');
    same(await links('Mozilla/5.0 (iPhone; CPU iPhone OS 27_1 like Mac OS X) Safari/604.1'), []); await go(keys().key); await until(has('Garden'));
  },
  async 'what comes is shown by the worker, and the standing one changes in its place'() {
    await until(`(async () => !!(await navigator.serviceWorker.getRegistration())?.active)()`);
    if (await run('navigator.serviceWorker.ready.then(r => r.showNotification("try", { tag: "try" }).then(() => r.getNotifications({ tag: "try" }))).then(all => { all.forEach(n => n.close()); return !all.length; }, () => true)')) return 'this browser shows no notifications: CHROME=<an installed Chrome or Edge> runs it';
    const { registrationId } = events.filter(e => e.method.endsWith('workerRegistrationUpdated')).flatMap(e => e.params.registrations).at(-1);
    const push = data => cdp('ServiceWorker.deliverPushMessage', { origin: `http://127.0.0.1:${PORT}/`, registrationId, data: JSON.stringify(data) });
    const shown = () => run('navigator.serviceWorker.getRegistration().then(r => r.getNotifications()).then(all => all.map(n => [n.tag, n.title, n.body]).sort())');
    const going = (title, body) => ({ title, body, navigate: '/' });
    await push({ going: going('40% Coffee', '3. Render'), app_badge: 0 }); await push({ going: going('45% Coffee', '3. Render'), app_badge: 0 });
    await becomes(shown, [['going', '45% Coffee', '3. Render']]);
    await push({ web_push: 8030, app_badge: 1, going: null, notification: { title: 'Coffee is done', body: 'Took 12 min', tag: 'chat-1-100', navigate: '/', icon: '/icon-done.png' } });
    await becomes(shown, [['chat-1-100', 'Coffee is done', 'Took 12 min']]);
    same(await run(`navigator.serviceWorker.ready.then(r => r.getNotifications()).then(all => new URL(all[0].icon).pathname)`), '/icon-done.png');
    // What an Android phone draws and offers: the beats as a picture, and Nudge, which says how it went. (Chrome on a Mac shows no pictures.)
    const hasPicture = await run(`'image' in Notification.prototype`);
    const pulse = { id: 'x', title: 'Garden', state: 'working', pct: 47, point: '2. Build the pages', ends: Date.now() + 14 * 60000, bar: [[15, 1], [57, .4], [29, 0]], nudge: `http://127.0.0.1:${PORT}/nudge/none#${keys().key}` };
    await push({ going: { ...going('47% Garden', '2. Build'), pulses: [pulse] } });
    const more = () => run(`navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: 'going' })).then(([n]) => n && [n.actions.map(a => a.title), (n.image ?? '').slice(0, 22), n.body])`); await becomes(more, [['Nudge', 'Open'], hasPicture ? 'data:image/png;base64,' : '', '2. Build']);
    if (process.env.PICTURE && hasPicture) for (const [i, p] of [pulse, { ...pulse, state: 'needs', nudge: '' }, { ...pulse, pct: 7, ends: Date.now() + 80 * 60000, point: 'Collect the old invoices of the spring market stall and more', bar: Array.from({ length: 24 }, (_, i) => [1 + i % 5, i < 3 ? 1 : 0]) }].entries()) { await push({ going: { ...going('x', 'y'), pulses: [p] } }); await sleep(700); (await import('node:fs')).writeFileSync(`${process.env.PICTURE}/picture${i}.png`, Buffer.from((await run(`navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: 'going' })).then(([n]) => n.image)`)).split(',')[1], 'base64')); }
    await push({ going: { ...going('2 chats in progress', 'a'), pulses: [pulse, pulse] } }); await becomes(() => run(`navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: 'going' })).then(([n]) => n && [n.actions.length, n.image ?? ''])`), [0, '']);
    // It changes without a sound, unless a mark was passed that the person asked for.
    const isSilent = () => run(`navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: 'going' })).then(([n]) => n?.silent === true)`);
    same(await isSilent(), true); await push({ going: { ...going('51% Garden', 'b'), news: true, pulses: [{ ...pulse, news: true }] } }); await becomes(isSilent, false); await push({ going: { ...going('52% Garden', 'b'), pulses: [pulse] } }); await becomes(isSilent, true);
    // One for each pulse: it works again, so its Needs you goes; another's stays.
    for (const id of ['x', 'z']) await push({ notification: { title: `${id} needs you`, body: '', tag: `chat-${id}-7`, navigate: '/' } });
    await push({ going: { ...going('47% Garden', 'b'), pulses: [pulse] } }); await becomes(async () => (await shown()).map(([tag]) => tag).filter(t => /^going|-7$/.test(t)), ['chat-z-7', 'going']);
    await run('navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: "chat-z-7" })).then(([n]) => n.close())');
    await push({ going: null }); await sleep(300);
    // The newest of each chat only.
    const say75 = (chat, time, title) => push({ web_push: 8030, mutable: true, notification: { title, body: '', tag: `chat-${chat}-${time}`, navigate: '/' } });
    await say75('2', 101, '50% · Garden'); await say75('2', 102, '75% · Garden'); await say75('1', 103, '20% · Coffee');
    await becomes(async () => (await shown()).map(([, title]) => title).sort(), ['20% · Coffee', '75% · Garden']);
  },
  async 'the look is picked in the settings and kept on the phone'() {
    await goLook(1); await until(has('Garden')); await run('document.querySelector(".gear").click()'); await until(has('Light or dark'));
    same(await run('[...document.querySelectorAll("[role=radio]")].map(b => [b.innerText.trim(), b.ariaChecked])'), [['List', 'true'], ['Cards', 'false'], ['One in front', 'false'], ['Light', 'false'], ['Dark', 'false'], ['System', 'true']]);
    await run('document.querySelectorAll("[role=radio]")[2].click()'); same(await run('document.querySelectorAll("[role=radio]")[2].ariaChecked'), 'true');
    await run('history.back()'); await until('!!document.querySelector(".hero")');
    await go(keys().key); await until('!!document.querySelector(".hero")');
    await go(keys().key + '&look=2'); await until('!!document.querySelector(".hero")');   // an icon saved while the looks were tried
    await run('localStorage.setItem("look", "4")'); await go(keys().key); await until('!!document.querySelector(".look-1")'); await until(has('Garden'));
  },
  async 'light, dark or as the phone has it, kept on the phone'() {
    const ground = () => run('[getComputedStyle(document.body).backgroundColor, document.querySelector("meta[name=theme-color]").content]'), black = ['rgb(0, 0, 0)', '#000000'], white = ['rgb(255, 255, 255)', '#ffffff'];
    const pick = n => run(`document.querySelectorAll("[data-do=theme]")[${n}].click()`), anew = async () => { await go(keys().key); await until(has('Garden')); };
    await run('localStorage.clear()'); await dark(true); await anew(); same(await ground(), black); await dark(false); await sleep(100); same(await ground(), white);
    await run('document.querySelector(".gear").click()'); await until(has('Light or dark'));
    await pick(1); same(await ground(), black); same(await run('[...document.querySelectorAll("[data-do=theme]")].map(b => b.ariaChecked)'), ['false', 'true', 'false']); await anew(); same(await ground(), black);
    await dark(true); await run('document.querySelector(".gear").click()'); await until(has('Light or dark')); await pick(0); same(await ground(), white); await anew(); same(await ground(), white);
    await run('document.querySelector(".gear").click()'); await until(has('Light or dark')); await pick(2); same(await ground(), black); await dark(false); await sleep(100); same(await ground(), white);
  },
  async 'every beat of every chat opens, also from a PulseWise that writes no details'() {
    for (const name of ['Garden', 'Travel', 'Recipe']) {
      await go(keys().key); await until(has('Garden')); await run(`document.querySelector("[aria-label^=${name}]").click()`); await until('!!document.querySelector(".beat")');
      await run('document.querySelectorAll(".beat [aria-expanded=false]").forEach(b => b.click())');
      same(await run('[...document.querySelectorAll(".beat")].map(b => !!b.querySelector(".inside .times").innerText)').then(all => all.every(Boolean)), true);
    }
  },
  async 'the code page says each step of the way to away from home, on a Mac and on Windows'() {
    const words = JSON.parse(readFileSync(new URL('../page/away-steps.json', import.meta.url), 'utf8'));
    await go(keys().admin, '/code'); await until('!!document.querySelector("#qr svg")');
    // The computer's own answer, with a set-up under way in it.
    await run(`{ const own = fetch; window.fetch = async (to, how) => { const said = await (await own(to, how)).json(); if (window.way) said.away = window.way; return new Response(JSON.stringify(said)); }; }`);
    const at = (lines, step, link = '') => run(`window.way = ${JSON.stringify({ step, link, words: '', lines, address: '', wish: '', hasPhone: false, waits: '' })}`);
    const seen = () => run('[[...document.querySelectorAll("#steps li")].map(l => l.className || "-").join(" "), [...document.querySelectorAll("#steps small")].map(s => s.textContent), document.querySelectorAll("#steps a").length, document.getElementById("awayWords").textContent.split(" ")[0]]');
    const [mac, pc] = [words.mac, words.windows];
    await at(mac, 'install', 'https://tailscale.com/download/mac'); await becomes(seen, ['now - - - -', [`${mac[0].do} Open the page again`], 1, 'Five']);
    await at(mac, 'permit'); await becomes(seen, ['done now now - -', [mac[1].do, mac[2].do], 0, 'Five']);
    await at(mac, 'signin', 'https://login.tailscale.com/a/1'); await becomes(seen, ['done done done now -', [`${mac[3].do} Open the page again`], 1, 'Five']);
    await at(mac, 'open'); await becomes(seen, ['done done done done now', [mac[4].wait], 0, 'Five']);
    await at(pc, 'install'); await becomes(seen, ['now - -', [pc[0].do], 0, 'Three']);
    await at(pc, 'permit'); await becomes(seen, ['done now -', [pc[1].wait], 0, 'Three']);
    await at(pc, 'allow', 'https://login.tailscale.com/f/1'); await becomes(seen, ['done done now', [`${pc[2].do} Open the page again`], 1, 'Three']);
    // The line that has the keyboard stays the same one while nothing changes.
    await run('{ const a = document.querySelector("#steps a"); a.focus(); }'); await sleep(2500); same(await run('document.activeElement.textContent'), 'Open the page again');
  },
  async 'the code page: the code, a button only while Live is off, a new code asked twice'() {
    await go(keys().admin, '/code'); await until('!!document.querySelector("#qr svg")');
    await until('document.getElementById("isOn").textContent === "PulseWise Live is on"');
    same(await run('[location.hash, document.getElementById("qr").dataset.link.split("#")[1]]'), ['', keys().key]);
    const button = 'document.getElementById("switch").offsetWidth > 0';
    same(await run(button), false); await say('off'); await until(button);
    same(await run('document.getElementById("isOn").textContent'), 'PulseWise Live is off');
    await run('document.getElementById("switch").click()'); await until('document.getElementById("isOn").textContent === "PulseWise Live is on"'); same(await run(button), false);
    await run('document.getElementById("new").click()'); await sleep(300);
    same(await run('document.getElementById("qr").dataset.link.split("#")[1]'), keys().key);
    await run('document.getElementById("new").click()'); await until(`document.getElementById("qr").dataset.link.split("#")[1] !== ${JSON.stringify(keys().key)}`);
  },
  async 'no faults, and nothing asked of the internet'() {
    same(faults, []);
    same(asked.filter(u => !u.startsWith("http://127.0.0.1:") && !u.startsWith('about:') && !u.startsWith('data:')), []);
  }
};

let failed = 0, leftOut = 0, n = 0;
// (node Tests/test_page.mjs <words> <port>: only the cases with these in their name; with ports of their own, two can run side by side)
const all = Object.entries(cases).filter(([name]) => new RegExp(process.argv[2] ?? '').test(name));
for (const [name, test] of all) {
  n++;
  // (A case that can't be tried here gives back why.)
  try { const why = await test(); if (why) leftOut++; console.log(`${n}/${all.length} ${why ? 'left out' : 'pass'}  ${name}${why ? ': ' + why : ''}`); }
  catch (e) { failed++; if (process.argv[2]) console.log(e.stack); console.log(`${n}/${all.length} FAIL  ${name}: ${e.message}`); }
}
console.log(`${all.length - failed - leftOut} pass, ${failed} fail${leftOut ? `, ${leftOut} left out` : ''}`);
await close();
process.exit(failed ? 1 : 0);
