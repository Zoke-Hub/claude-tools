// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The page: which computer it shows and what is open, the clock, the presses, and what is told back. draw.js draws it all.
// Needs: app.js, ask.js, computers.js, draw.js, notify.js, slide.js, theme.js (runs before).
import { wordOf } from './app.js';
import { isWhole } from './ask.js';
import { computers, HERE } from './computers.js';
import { draw, fit, LOOKS } from './draw.js';
import { notifications } from './notify.js';
import { icon, nudgeable } from './pieces.js';
import { slides } from './slide.js';

const page = document.getElementById('page'), call = document.getElementById('call'), toast = document.getElementById('toast');
const cards = slides(page);
// What this phone keeps. (One that keeps nothing starts anew each time.)
const kept = {
  get(name, none) { try { return JSON.parse(localStorage.getItem(name)) ?? none; } catch { return none; } },
  set(name, what) { try { localStorage.setItem(name, JSON.stringify(what)); } catch { /* not kept */ } },
  drop(name) { try { localStorage.removeItem(name); } catch { /* nothing there */ } }
};
// What is after the # is the key of the computer this page came from, and in a notification's link also the chat it is about, and where that is.
const read = link => { const [key, ...rest] = link.split('#')[1]?.split('&') ?? [], more = new URLSearchParams(rest.join('&')); return { key, chat: more.get('chat'), on: more.get('on') }; };
const start = read(location.href), key = start.key || kept.get('key', '');
if (start.key) kept.set('key', key);
if (isSecureContext && key) document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: `app.webmanifest?k=${key}` }));

// What was last new about sliding a computer: the line that tells of it goes once one of its buttons was pressed.
const SLID = 2;
// `at`: the address of the computer shown, or null for all of them. Until it is settled where to start, `startAt` is undefined.
const state = { at: HERE, look: LOOKS.includes(kept.get('look')) ? kept.get('look') : 1, theme: ['light', 'dark'].includes(kept.get('theme')) ? kept.get('theme') : 'system', isSwitching: false, didFail: false, open: null, isNew: kept.get('slid') !== SLID, isAppLeft: !!kept.get('noApp'), flipped: new Set(), nudged: null, answered: null, picks: [], picksFor: '' };
let startAt, isSettled = false, asked = new Set(), isReady = false;
const mine = computers({ key, kept, onNews: heard, changed: () => { if (isReady) show(); } });
const push = notifications({ key, kept, computers: mine, changed: () => { if (isReady) show(); } });
state.push = push.state;

/// The computer's time now, by its own clock: this phone's can be off.
const timeAt = c => c.news ? c.news.at + (performance.now() - c.heardAt) : 0;
// On a tablet on its side (or any window that wide) the chats stand on the left and one of them, opened, beside them: the one picked, else the
// first, which stays while the order changes.
const wide = matchMedia('(min-width: 56rem) and (min-height: 30rem)');
wide.addEventListener('change', () => { if (isReady) show(); });
let beside = null;
function shownChat() {
  if (state.open || !wide.matches) return state.open;
  const chats = mine.get(state.at)?.news?.chats ?? [];
  return beside = chats.some(x => x.id === beside) ? beside : chats[0]?.id ?? null;
}
function view() {
  const c = mine.get(state.at), shared = { ...state, isWide: wide.matches, shown: shownChat(), computers: mine.all, version: mine.get(HERE)?.news?.version, app: appLinks() };
  if (!key) return { ...shared, phase: 'nokey', news: null };
  if (startAt === undefined) return { ...shared, phase: 'looking', news: null };
  if (!c) return { ...shared, phase: 'all', news: null };
  return { ...shared, phase: c.phase, news: c.news, name: c.name, heardTime: c.heardTime, now: timeAt(c), ago: c.news ? Date.now() - c.heardTime : 0, last: c.last };
}
/// For an Android phone, where the computer has the app: in the app itself only where to get a newer one. In its browser one link, which
/// opens the app with this computer, or fetches it where it isn't on the phone; that file has this computer in it, so the app needs no
/// other link. The computer gives it only for a word it was just told (`offerApp`).
const isAndroid = !!window.PulseWiseApp || /Android/.test(navigator.userAgent);
let isAppOffered = false;
function appLinks() {
  const c = mine.get(HERE), word = isAppOffered && wordOf(kept);
  if (!word || !c?.news?.app) return null;
  const get = `${c.at}/pulsewise-go.apk?w=${word}`, own = window.PulseWiseApp && JSON.parse(window.PulseWiseApp.state()).version;
  if (window.PulseWiseApp) return own && own !== c.news.app ? { get, own, next: c.news.app } : null;
  return { get, isThere: !!c.news.apps?.[word], go: `intent://${c.at.split('//')[1]}/#${key}&w=${word}#Intent;scheme=pulsewisego;package=app.pulsewise.go;S.browser_fallback_url=${encodeURIComponent(get)};end` };
}
/// The computer hears this phone's word; from the app, that it is there.
const offerApp = () => mine.press(HERE, 'app', { word: wordOf(kept), isHere: !!window.PulseWiseApp }).then(() => { isAppOffered = true; show(); }).catch(() => { /* with the next beginning */ });
/// Where to start: at the one computer with something to see, else with all of them. What this phone last saw says so at once; that
/// can change until each computer has answered, but never once the person has touched the page.
const PATIENCE = 3000;
function settle() {
  if (isSettled) return;
  const { all } = mine, isWaiting = all.some(c => ['looking', 'updating'].includes(c.phase)), isOver = performance.now() > PATIENCE;
  isSettled = !isWaiting || isOver;
  if (startAt !== undefined && isWaiting) return;
  // (The first one says which others there are.)
  if (isWaiting && !(isOver && all.length > 1) && !all.some(c => c.isKept)) { isSettled = false; return; }
  const busy = all.length === 1 ? all : all.filter(c => ['live', 'updating'].includes(c.phase) && c.news.on && c.news.chats.length);
  startAt = busy.length === 1 ? busy[0].address : null;
  state.at = startAt;
  if (isSettled) laySteps();
}
addEventListener('pointerdown', () => { isSettled ||= startAt !== undefined; if (isSettled) laySteps(); }, true);
function show() {
  settle();
  // (One can leave the person's computers.)
  if (state.at && !mine.get(state.at)) state.at = null;
  // A finished chat goes a while after it was seen, but not from under somebody who has it open.
  const c = mine.get(state.at), open = state.open && c?.news?.chats.find(x => x.id === state.open);
  if (open) c.last = open;
  askShown(); draw(page, view()); farAsk(); cards.rest(); noticed();
}

let movedTo = '';
function heard(c, isFirst) {
  // The computer this page came from has a newer page (an app on the Home Screen has no button to load it anew).
  if (c.address === HERE) {
    const old = kept.get('page');
    const isNew = !!old && old !== c.news.page, worker = navigator.serviceWorker;
    // (The worker fetches the new page from where the computer is now, then says so: the page opens from what the worker keeps. It is
    // asked for by "ready", as an iPhone can say there is none yet while the app starts: only loaded anew, the page would be the old one again.)
    if (worker && (movedTo !== c.at || isNew)) { const said = { from: movedTo = c.at, isNew }; worker.ready.then(r => r.active.postMessage(said)); }
    if (!old || !worker) { kept.set('page', c.news.page); if (isNew) return location.reload(); }
  }
  if (c.address === HERE && isAndroid && c.news.app) { push.leaveToApp(c.news.apps?.[wordOf(kept)] === 2); if (isFirst) offerApp(); }
  if (isFirst) push.meet(c);
  tell();
}
/// A question below the edge of the screen: a button there goes to it.
function farAsk() {
  const ask = page.querySelector('.ask'), last = ask?.querySelector('.options, .reply, .not-now, .hint');
  document.body.classList.toggle('is-ask-far', !!last && last.getBoundingClientRect().top > innerHeight - 48);
}
/// Tells the computer which finished chats were in sight: they are on their way out then.
function noticed() {
  const c = mine.get(state.at);
  if (document.visibilityState !== 'visible' || c?.phase !== 'live') return;
  const low = page.querySelector('.reach')?.getBoundingClientRect().top ?? innerHeight;   // (under the button at the bottom nothing is seen)
  const inSight = new Set([...page.querySelectorAll('.chat.is-done')].filter(x => { const r = x.getBoundingClientRect(); return r.top < low - 24 && r.bottom > 48; }).map(x => x.dataset.id));
  const seen = c.news.chats.filter(x => x.state === 'done' && (inSight.has(x.id) || x.id === shownChat())), once = x => `${x.id} ${x.finished}`;   // (one can finish again)
  const fresh = seen.filter(x => !(c.seen ??= new Set()).has(once(x)));
  if (!fresh.length) return;
  fresh.forEach(x => c.seen.add(once(x)));
  mine.press(c.address, 'seen', { ids: fresh.map(x => x.id) }).catch(() => fresh.forEach(x => c.seen.delete(once(x))));
}
/// A line at the bottom that says what a press did, and goes by itself.
let gone = 0;
function say(sign, words) {
  toast.replaceChildren(icon(sign), words); toast.classList.add('is-up');
  clearTimeout(gone); gone = setTimeout(() => toast.classList.remove('is-up'), 3500);
}
const sayNudged = (count, c) => say('done', `Nudged ${count} chat${count > 1 ? 's' : ''} on ${c.name}`);
let later = 0;
addEventListener('scroll', () => { farAsk(); clearTimeout(later); later = setTimeout(noticed, 200); }, { passive: true, capture: true });   // (also of the two sides on a tablet)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') mine.keep(); noticed(); });
addEventListener('pagehide', () => mine.keep());
addEventListener('resize', () => { fit(page); farAsk(); });

async function switchOn() {
  if (state.isSwitching) return;
  state.isSwitching = true; state.didFail = false; show();
  try { await mine.press(state.at, 'on'); } catch { state.didFail = true; }
  state.isSwitching = false; show();
}
/// Presses Nudge in each of these chats, one by one, so a computer with an older PulseWise Go does it too. Says how many could be.
const nudgeThem = async (at, ids) => (await Promise.allSettled(ids.map(id => mine.press(at, `nudge/${id}`)))).filter(x => x.status === 'fulfilled').length;
const nudgeableOn = at => nudgeable(mine.get(at)?.news).map(c => c.id);
/// One chat of the computer shown, or "all" of them.
async function nudge(id) {
  const { at } = state, now = state.nudged = { at, id, how: 'asking' }; show();
  const did = await nudgeThem(at, id === 'all' ? nudgeableOn(at) : [id]);
  now.how = did ? 'done' : 'failed';
  if (did && id === 'all') sayNudged(did, mine.get(at));
  show();
  // (As long as PulseWise's own button says it.)
  setTimeout(() => { if (state.nudged === now) { state.nudged = null; show(); } }, 4000);
}

/// The question of the chat shown, and what was picked for it so far. (Another question starts with nothing picked.)
function askShown() {
  const chat = mine.get(state.at)?.news?.chats.find(x => x.id === shownChat()), ask = chat?.ask;
  if (ask && state.picksFor !== ask.id) Object.assign(state, { picksFor: ask.id, picks: [] });
  return { chat, ask };
}
/// Sends an answer. It has arrived when the chat no longer asks: that takes PulseWise a second or two.
const ARRIVES = 12000;
async function answer(what) {
  const { chat, ask } = askShown(), { at } = state;
  if (!ask || state.answered?.id === ask.id && state.answered.how !== 'failed') return;
  const now = state.answered = { id: ask.id, how: 'sending' }; show();
  try { await mine.press(at, `answer/${chat.id}`, { question: ask.id, ...what }); now.how = 'sent'; } catch { now.how = 'failed'; }
  show();
  if (now.how === 'sent') setTimeout(() => { if (state.answered !== now) return; if (mine.get(at)?.news?.chats.some(x => x.ask?.id === ask.id)) now.how = 'failed'; else state.answered = null; show(); }, ARRIVES);
}

// A computer, a chat's details and the settings are pages of their own to the phone, so its back gesture closes them; each comes back where it was.
history.scrollRestoration = 'manual';
const places = new Map();
const placeOf = () => `${state.at} ${state.open ?? ''}`;
function go(at, open) {
  isSettled ||= startAt !== undefined;
  places.set(placeOf(), scrollY);
  Object.assign(state, { at, open: open ?? null, flipped: new Set(), didFail: false }); show();
  scrollTo(0, open ? 0 : places.get(placeOf()) ?? 0);
}
/// (Side by side, going from one chat to another is no step of its own: back leaves them all.)
function goOn(at, open) { laySteps(); history[wide.matches && open && history.state?.open && open !== 'settings' ? 'replaceState' : 'pushState']({ at, open }, ''); go(at, open); }
// (After a reload it starts anew, and what was laid before is still behind it.)
const isLaid = !!history.state?.at;
if (history.state) history.replaceState(null, '');
/// Lays all computers one step behind the one the app starts with, once that is settled: a phone's back gesture only goes where a step is.
function laySteps() {
  if (startAt === undefined || history.state) return;
  if (!(isLaid && startAt)) history.replaceState({ at: null }, '');
  if (startAt) history[isLaid ? 'replaceState' : 'pushState']({ at: startAt }, '');
}
// (Going to a notification's link comes as one of these, too, before its hashchange: `follow` sees to that.)
addEventListener('popstate', e => { if (!read(location.href).chat) go(e.state && 'at' in e.state ? e.state.at : startAt === undefined ? HERE : startAt, e.state?.open); });

/// A button beside a computer was pressed: it slides back, and how to get there needs no telling any more.
function slid() {
  cards.close();
  if (state.isNew) { state.isNew = false; kept.set('slid', SLID); show(); }
}
const presses = {
  on: switchOn,
  open: id => goOn(state.at, id),
  computer: address => goOn(address),
  /// A computer's notifications on this phone, off or on. Its chats show here all the same.
  hush(address) {
    const c = mine.get(address), isQuiet = !c.isQuiet;
    mine.hush(address, isQuiet); push.meet(c); slid();
    say(isQuiet ? 'quiet' : 'bell', isQuiet ? `Notifications off for ${c.name}` : `Notifications on for ${c.name}${state.push.isOn ? '' : ', but off in Settings'}`);
  },
  /// Every chat of a computer that can be nudged, from the list of computers.
  async nudgeAll(address) {
    const c = mine.get(address), all = c.phase === 'live' ? nudgeableOn(address) : [];
    slid();
    if (!all.length) return say('nudge', c.phase === 'live' ? `Nothing to nudge on ${c.name}` : `Can\u2019t reach ${c.name}`);
    const did = await nudgeThem(address, all);
    if (did) sayNudged(did, c); else say('failed', `Couldn\u2019t nudge ${c.name}`);
  },
  /// All computers stand before each one, also when the app started with one of them.
  all() { if (history.state?.at) history.back(); else { history.replaceState({ at: null }, ''); go(null); } },
  back() { if (history.state?.open) history.back(); else go(state.at); },
  beat(i) { const at = Number(i); if (!state.flipped.delete(at)) state.flipped.add(at); show(); },
  look(n) { state.look = Number(n); kept.set('look', state.look); show(); },
  theme(name) { state.theme = name; kept.set('theme', name); applyTheme(); show(); },
  /// The bar's beats can be a few pixels wide: the one nearest the finger opens in the list below, or closes when it was open.
  bar(_, bar, e) {
    const all = [...bar.querySelectorAll('.beats span')], far = b => { const r = b.getBoundingClientRect(); return Math.max(r.left - e.clientX, e.clientX - r.right, 0); };
    const at = all.reduce((best, b, i) => far(b) < far(all[best]) ? i : best, 0), row = document.getElementById(`beat-${at}`);
    const wasOpen = !!row.querySelector('[aria-expanded=true]');
    presses.beat(at);
    if (wasOpen) return;
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches, now = document.getElementById(`beat-${at}`);
    now.scrollIntoView({ block: 'nearest', behavior: isCalm ? 'auto' : 'smooth' });
    // It lights up, stays lit long enough to be found, and settles into its own colour.
    const lit = { backgroundColor: 'color-mix(in srgb, var(--run) 34%, var(--bg))' };
    now.animate([lit, { ...lit, offset: .5 }, { backgroundColor: getComputedStyle(now).backgroundColor }], { duration: 1600, easing: 'ease-out' });
  },
  noApp() { state.isAppLeft = true; kept.set('noApp', true); show(); },
  notify() { push.turn(!state.push.isOn); },
  want: name => push.want(name),
  by: how => push.by(how),
  beats: look => push.beats(look),
  mark: percent => push.mark(Number(percent)),
  nudge,
  /// An option of a question: sent at once, or picked where there is more to say.
  choose(to) {
    const { ask } = askShown(), [i, n] = to.split('.').map(Number), item = ask?.items[i];
    if (!item) return;
    if (ask.items.length === 1 && !item.isMulti) return answer({ picks: [[n]] });
    const had = state.picks[i] ?? [];
    state.picks[i] = !item.isMulti ? [n] : had.includes(n) ? had.filter(x => x !== n) : [...had, n].sort((a, b) => a - b);
    show();
  },
  sendPicks() { const { ask } = askShown(); if (ask && isWhole(ask, state.picks)) answer({ picks: ask.items.map((_, i) => state.picks[i]) }); },
  sendReply() { answer({ isReply: true }); },
  closeAsk() { answer({ isClosed: true }); },
  toAsk() { page.querySelector('.ask')?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
};
page.addEventListener('click', e => { const on = e.target.closest('[data-do]'); if (on && !on.disabled) presses[on.dataset.do](on.dataset.to, on, e); });
/// A computer's name, written in the settings.
page.addEventListener('change', e => {
  const c = mine.get(e.target.dataset.name);
  if (c) mine.press(c.address, 'name', { name: e.target.value }).catch(() => { e.target.value = c.name; });
});
page.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.name) e.target.blur(); });

/// Read aloud by a screen reader, once for each chat that begins to wait, on any computer.
function tell() {
  const waiting = mine.all.flatMap(c => c.news?.on ? c.news.chats : []).filter(c => c.state === 'needs');
  const fresh = waiting.filter(c => !asked.has(c.id));
  asked = new Set(waiting.map(c => c.id));
  if (fresh.length) call.textContent = fresh.map(c => `${c.title} needs you`).join('. ');
  if (isSecureContext && navigator.setAppBadge) (waiting.length ? navigator.setAppBadge(waiting.length) : navigator.clearAppBadge()).catch(() => {});
  document.title = waiting.length ? `(${waiting.length}) PulseWise Go` : 'PulseWise Go';
}

/// A notification was pressed: its chat opens. Another code scanned while the page is open starts it anew.
/// `isGone`: the browser went to that link itself, which put a step of its own in the way back: that one becomes the chat's.
function follow(link, isGone) {
  const to = read(link);
  if (to.key && to.key !== key) return location.reload();
  const at = to.on ? mine.all.find(c => [c.at, c.address].some(a => a.endsWith('//' + to.on)))?.address ?? state.at : HERE;
  if (isGone) history.replaceState({ at: state.at, open: state.open }, '', `#${key}`);
  if (to.chat && to.chat !== state.open) {
    if (startAt === undefined) startAt = at;
    if (isGone) { history.replaceState({ at, open: to.chat }, ''); go(at, to.chat); } else goOn(at, to.chat);
  } else if (isGone) history.back();   // (it is open already: one step for it is enough)
}
addEventListener('hashchange', () => { if (read(location.href).chat || read(location.href).key !== key) follow(location.href, true); });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.open) follow(e.data.open); if (e.data?.isRenewed) { kept.set('page', mine.get(HERE).news?.page); location.reload(); } });
isReady = true;
if (start.chat) { history.replaceState(null, '', `#${key}`); follow(`#${key}&chat=${start.chat}${start.on ? `&on=${start.on}` : ''}`); }
setInterval(() => { if (mine.all.some(c => c.news)) show(); }, 5000);
setTimeout(show, PATIENCE + 50);
show();
