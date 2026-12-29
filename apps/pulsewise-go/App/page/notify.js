// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// Notifications on this phone: whether they can be on here, turning them on and off, and which ones.
// Needs: worker.js, app.js. Gives: notifications({ key, kept, computers, changed }) -> { state, turn(isOn), leaveToApp(isThere), want(name), by(how), beats(look), mark(percent), meet(computer) }. `state`: can (yes, code: not
// at this address; home: only from the Home Screen; blocked, no; app: the app on this phone shows them), isOn, isBusy, didFail, isApple, wants { needs, done, pct: an iPhone's
// progress, elsewhere the live bar that stands there, marks: progress beside that bar, by: beats or pct, at: at which percentages, notSmall, beats: how the words show them, colour or plain, plain: the plain ones that are one size here }. While the app is open it tells the computers so, which then only send what is done.
// A phone takes messages made with one key only, that of the computer this page came from: the others have it too (around.py).
import { inApp, wordOf } from './app.js';

export const MARKS = [20, 50, 75, 90];
/// A plain beat in the words of a notification, done, running and not begun; the coloured ones are in go/push.py. Which plain ones are one size depends
/// on this phone's fonts (the running one is often from another font than the two beside it), so they are measured, and the first that are, are used.
/// The second half asks for each as text (U+FE0E): an iPhone then takes all three from one font.
const PLAIN = [...['', '\uFE0E'].flatMap(end => [...'\u25A3\u25A6\u25A9\u25A4\u25A7\u25E7\u25E9\u25EB'].map(runs => `\u25A0${end}${runs}${end}\u25A1${end}`)), '\u25A0\u25A1\u25A1'];
/// A stopped one, crossed out (go/push.py has the same).
export const STOPPED = '\u22A0\uFE0E';
function evenOnes() {
  const on = document.createElement('canvas').getContext('2d'); on.font = '100px system-ui, -apple-system, Roboto, sans-serif';
  const edges = letter => { const m = on.measureText(letter); return [m.actualBoundingBoxAscent, m.actualBoundingBoxDescent, m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.width]; };
  // (Within 3 hundredths of the letters' size on every side: less than half a pixel in a notification.)
  return PLAIN.find(set => { const [done, ...others] = set.match(/.\uFE0E?/gu).map(edges); return others.every(o => o.every((side, i) => Math.abs(side - done[i]) <= 3)); }) ?? PLAIN.at(-1);
}
const STILL_HERE = 8000;
// The browser's own part, or the Android app's.
const app = inApp(), phone = app ?? {
  get permission() { return Notification.permission; },
  requestPermission: () => Notification.requestPermission(),
  start: () => navigator.serviceWorker.register('worker.js').then(() => navigator.serviceWorker.ready)
};
const isApple = 'standalone' in navigator, isAndroid = !!app || /Android/.test(navigator.userAgent);
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

function can() {
  if (!isSecureContext) return 'code';
  if (!app && !('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return isApple ? 'home' : 'no';
  return phone.permission === 'denied' ? 'blocked' : 'yes';
}

export function notifications({ key, kept, computers, changed }) {
  // An iPhone can't change a notification quietly, so there the % only comes at the marks picked. Elsewhere it has a bar that stands there
  // and moves, and the marks are a wish of their own. Marks come only when asked for.
  const state = { can: can(), isOn: false, isBusy: false, didFail: false, isApple, wants: { needs: true, done: true, pct: !isApple, marks: false, by: 'pct', at: MARKS, notSmall: true, beats: 'plain', ...kept.get('wants', {}), plain: evenOnes() } };
  let isLeft = false, worker = null, sender = null, mine = null, isUnsaved = false, isSaving = false, isPreview = false;

  /// Where the computer this page came from is now. From another address than the page's it is told where the phone has that.
  const home = () => computers.get(location.origin)?.at ?? location.origin;
  const ask = async (path, what) => {
    // (A phone loses a connection that rested, and only notices with the next question: asked again, up to twice, before it counts as failed.)
    for (let again = 2; ; again--) {
      const answer = await fetch((home() === location.origin ? '/' : home() + '/') + path, { method: what ? 'POST' : 'GET', headers: { 'X-Key': key }, body: what && JSON.stringify(what), signal: AbortSignal.timeout?.(25000) })
        .catch(e => { if (!again || e.name === 'TimeoutError') throw e; });
      if (answer?.ok) return answer.json();
      if (answer && (!again || answer.status < 502 || answer.status > 504)) throw new Error(`${path}: ${answer.status}`);
      await new Promise(r => setTimeout(r, 1500 / again));
    }
  };
  const others = () => computers.all.filter(c => c.address !== location.origin && c.phase === 'live');
  const wish = () => { const { endpoint, keys } = mine.toJSON(); return { link: endpoint, key: keys.p256dh, secret: keys.auth, wants: state.wants, page: home() === location.origin ? '' : `${location.origin}/#${key}`, ...(isAndroid ? { word: wordOf(kept), isApp: !!app } : {}) }; };
  const wishThere = () => ({ ...wish(), signer: kept.get('sender'), page: `${location.origin}/#${key}` });
  const tell = async hello => {
    const isQuiet = computers.get(location.origin)?.isQuiet, other = isQuiet && hello && others().find(c => !c.isQuiet);
    if (!isQuiet) await ask('push/on', { ...wish(), hello });
    else if (other) await computers.press(other.address, 'push/on', { ...wishThere(), hello });
    others().forEach(meet);
  };
  /// A computer answers: it hears what this phone wants, or that it is a quiet one here. (One that doesn't know the key yet is told again with its next beginning.)
  function meet(c) {
    if (!state.isOn || !mine) return;
    if (c.isQuiet) return computers.press(c.address, 'push/off', { link: mine.endpoint }).catch(() => { /* with its next beginning */ });
    if (c.address === location.origin) return ask('push/on', wish()).then(() => { here(); if (state.didFail) { state.didFail = false; changed(); } }).catch(() => {});
    computers.press(c.address, 'push/on', wishThere()).then(here).catch(() => { setTimeout(() => { if (c.phase === 'live' && state.isOn && !c.isQuiet) computers.press(c.address, 'push/on', wishThere()).catch(() => {}); }, 40000); });
  }
  /// (keepalive: it still goes out while the phone puts the page away.)
  const say = isOpen => { for (const c of computers.all) if (c.phase !== 'cut' && !c.isQuiet) computers.press(c.address, 'push/here', { link: mine.endpoint, open: isOpen }, { keepalive: true }).catch(() => { /* said again soon */ }); };
  function here() {
    if (!state.isOn || !mine) return;
    const isOpen = document.visibilityState === 'visible';
    say(isOpen);
    // The standing ones have nothing to add to the page itself.
    if (isOpen) worker?.getNotifications().then(all => all.forEach(n => { if (n.tag.startsWith('going')) n.close(); })).catch(() => {});
  }
  document.addEventListener('visibilitychange', here);
  addEventListener('pagehide', () => { if (state.isOn && mine) say(false); });
  setInterval(() => { if (document.visibilityState === 'visible') here(); }, STILL_HERE);

  /// Tells the computer what is wanted now. (Pressed again while it does: once more after.)
  async function save() {
    kept.set('wants', state.wants); state.didFail = false; changed();
    isUnsaved = true;
    if (isSaving || !mine) return;
    isSaving = true;
    while (isUnsaved) { isUnsaved = false; const hello = isPreview && 'preview'; isPreview = false; try { await tell(hello); state.didFail = false; } catch { state.didFail = true; } }
    isSaving = false; changed();
  }
  /// What was on stays on: the computer is told again, as a phone's push address can change by itself.
  async function begin() {
    worker = await phone.start();
    mine = await worker.pushManager.getSubscription();
    // (Known at once, so the others hear of it also while the computer this page came from is off.)
    if (mine && !isLeft && phone.permission === 'granted' && kept.get('sender')) { state.isOn = true; others().forEach(meet); changed(); }
    const its = (await ask('push/key')).key;
    kept.set('sender', its); sender = bytes(its);
    if (mine && !isLeft && phone.permission === 'granted') {
      await tell(false);
      if (mine) { state.isOn = true; here(); others().forEach(meet); changed(); }   // (it can have been turned off meanwhile)
    }
  }
  // (Also where notifications can't be: the worker keeps the page for when the computer is off.)
  if (isSecureContext && key) navigator.serviceWorker?.register('worker.js').catch(() => {});
  const ready = state.can === 'yes' && key ? begin().catch(() => null) : Promise.resolve();

  async function busy(what) {
    if (state.isBusy) return;
    state.isBusy = true; state.didFail = false; changed();
    try { await what(); } catch { state.didFail = true; }
    state.isBusy = false; state.can = isLeft ? 'app' : can(); changed();
  }
  const turn = isOn => busy(async () => {
    if (!isOn) {
      // (What it told the computers at its start has to be there first.)
      await Promise.race([ready, new Promise(r => setTimeout(r, 3000))]);
      const link = mine?.endpoint;
      await mine?.unsubscribe(); mine = null; state.isOn = false;
      if (link) { others().forEach(c => computers.press(c.address, 'push/off', { link }).catch(() => {})); await ask('push/off', { link }); }
      return;
    }
    // (Asked for first: the phone only allows the question right after a press.)
    if (await phone.requestPermission() !== 'granted') return;
    await ready; if (!sender) await begin();
    mine = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: sender });
    await tell(true); state.isOn = true; here(); others().forEach(meet);
  });
  return {
    state, meet, turn,
    /// The app on this phone shows them, or no longer does: each comes once, so the browser gives them up.
    leaveToApp(isThere) {
      if (app || isLeft === isThere) return;
      isLeft = isThere;
      if (isLeft && mine) return turn(false);
      state.can = isLeft ? 'app' : can(); if (isLeft) state.isOn = false; changed();
    },
    want(name) { state.wants[name] = !state.wants[name]; return save(); },
    by(how) { state.wants.by = how; return save(); },
    /// (Pressed, it also sends one here, so the person sees how they look.)
    beats(look) { state.wants.beats = look; isPreview = true; return save(); },
    mark(percent) {
      const { at } = state.wants;
      state.wants.at = at.includes(percent) ? at.filter(p => p !== percent) : MARKS.filter(p => p === percent || at.includes(p));
      return save();
    }
  };
}
