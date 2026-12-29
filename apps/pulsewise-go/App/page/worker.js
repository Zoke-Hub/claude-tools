// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The page's helper on the phone. It keeps the page itself, so the app also opens while the computer it came from is off, and it is
// woken when a computer sends a notification, also with the app closed: it shows what came and opens the right chat when that is
// pressed. The computers write the words (go/push.py). On Android a notification also has a picture of its beats, and buttons.
// Needs: picture.js.
importScripts('/picture.js');
const CACHE = 'page', PATIENCE = 2500, MOVED = '/moved';
const PAGE = ['/', '/style.css', '/theme.js', '/main.js', '/link.js', '/computers.js', '/pieces.js', '/draw.js', '/all.js', '/detail.js', '/ask.js', '/settings.js', '/notify.js', '/slide.js', '/picture.js', '/app.js', '/icon.svg', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/icon-done.png', '/icon-needs.png', '/badge-96.png'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(kept => kept.addAll(PAGE)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

/// The page opens from what is kept, without asking the computer first: a question for each file, one after the other, took seconds
/// on a phone away from home. A newer page comes whole, after the start (`renew`). Any other file is the computer's own, when it
/// answers in time; else the last one it gave.
async function fresh(request, path) {
  const kept = await caches.open(CACHE), old = await kept.match(path);
  if (old && (PAGE.includes(path) || await kept.match(MOVED))) return old;
  const live = fetch(request).then(a => { if (a.ok) kept.put(path, a.clone()); return a.ok || !old ? a : old; });
  return old ? Promise.race([live.catch(() => old), new Promise(r => setTimeout(r, PATIENCE, old))]) : live;
}
/// A newer page comes whole or not at all, from where the computer is now. (With another address than the page's own, that one gives
/// nothing any more: what is kept is used as it is.)
async function renew(from, isNew) {
  const kept = await caches.open(CACHE);
  if (from === location.origin) await kept.delete(MOVED); else await kept.put(MOVED, new Response(from));
  if (!isNew) return false;
  // (All of them together or none: one that is lost on the way is asked for again, up to twice.)
  const get = async (path, again = 2) => {
    const a = await fetch(from + path, { cache: 'no-store', signal: AbortSignal.timeout?.(20000) }).catch(() => null);
    if (a?.ok) return a;
    if (!again) throw new Error(path);
    await new Promise(r => setTimeout(r, 1500 / again)); return get(path, again - 1);
  };
  // (A newer page can have more files than this worker knows: its own list says which.)
  const all = JSON.parse((/PAGE = (\[[^\]]*\])/.exec(await (await get('/worker.js')).text())?.[1] ?? JSON.stringify(PAGE)).replace(/'/g, '"'));
  // (Its headers name the page's own address. A phone that was cut off while it kept its first page has none yet.)
  const like = (await kept.match('/'))?.headers, fresh = await Promise.all(all.map(async path => { const a = await get(path), headers = new Headers(like ?? a.headers); headers.set('Content-Type', a.headers.get('Content-Type')); headers.delete('Content-Length'); return [path, new Response(await a.blob(), { headers })]; }));
  for (const [path, a] of fresh) await kept.put(path, a);
  return true;
}
let renewing = null;
self.addEventListener('message', e => {
  const { from, isNew } = e.data ?? {};
  if (!from || renewing) return;
  e.waitUntil(renewing = renew(from, isNew).then(did => { if (did) e.source.postMessage({ isRenewed: true }); }).catch(() => {}).finally(() => { renewing = null; }));
});
self.addEventListener('fetch', e => {
  const to = new URL(e.request.url);
  if (e.request.method === 'GET' && to.origin === location.origin && (PAGE.includes(to.pathname) || /^\/[a-z0-9-]+\.(js|css|png|svg)$/.test(to.pathname))) e.respondWith(fresh(e.request, to.pathname));
});

// How the phone shakes for it, where the phone leaves that to the page: twice for one that waits for the person, once when it is done.
const SHAKES = { needs: [220, 120, 220], done: [120] };
/// `pulse`: what a phone that draws gets of it besides the words. Only one that works can be nudged.
async function show(n, more, pulse = n.pulse) {
  const own = pulse ? { image: await self.pictureOf(pulse).catch(() => undefined), actions: [pulse.nudge ? { action: 'nudge', title: 'Nudge' } : null, { action: 'open', title: 'Open' }].filter(Boolean) } : {};
  if (SHAKES[pulse?.state] && !more.silent) own.vibrate = SHAKES[pulse.state];
  await registration.showNotification(n.title, { body: n.body, icon: n.icon ?? '/icon-192.png', badge: '/badge-96.png', data: { link: n.navigate, nudge: pulse?.nudge }, ...own, ...more });
}

/// One notification for each chat, the newest: the older ones go once it is there. (Its tag is the chat's, and then its own time.)
async function replace(notification) {
  const chat = notification.tag.replace(/-\d+$/, ''), old = (await registration.getNotifications()).filter(n => n.tag.startsWith(chat));
  await show(notification, { tag: notification.tag });
  for (const n of old) n.close();
}
async function tell({ notification, going, going_tag: tag = 'going', app_badge: waiting }) {
  if (notification) await replace(notification);
  // One that works again needs no Needs you or Done any more: there is one notification for each pulse.
  for (const { id, state } of going?.pulses ?? []) if (state === 'working') for (const old of await registration.getNotifications()) if (old.tag.startsWith(`chat-${id}-`)) old.close();
  // The one that stands there while chats work: it changes without a sound, unless one passed a mark the person asked for, and goes when none does.
  if (going) await show(going, { tag, ...(going.news ? { renotify: true, vibrate: SHAKES.done } : { silent: true }) }, going.pulses?.length === 1 ? going.pulses[0] : undefined);
  else if (going === null) for (const old of await registration.getNotifications({ tag })) old.close();
  if (waiting !== undefined && navigator.setAppBadge) await (waiting ? navigator.setAppBadge(waiting) : navigator.clearAppBadge()).catch(() => {});
}
/// What came. (A newer iPhone may hand over the notification it would show, instead of the words themselves.)
function read(e) {
  try { const said = e.data?.json(); if (said) return said; } catch { /* not words */ }
  const n = e.notification;
  return n ? { notification: { title: n.title, body: n.body, tag: n.tag, navigate: n.navigate ?? n.data?.link } } : {};
}
// (One after the other: two that come at once would not see each other.)
let last = Promise.resolve();
self.addEventListener('push', e => { const said = read(e); e.waitUntil(last = last.catch(() => {}).then(() => tell(said))); });

async function open(link) {
  const [page] = await clients.matchAll({ type: 'window' });
  if (!page) return clients.openWindow(link);
  page.postMessage({ open: link });
  return page.focus();
}
/// Nudge, pressed on the notification: it stays, and says how that went.
async function nudge(n) {
  const [to, key] = n.data.nudge.split('#');
  const did = await fetch(to, { method: 'POST', headers: { 'X-Key': key }, signal: AbortSignal.timeout?.(8000) }).then(a => a.ok, () => false);
  await registration.showNotification(n.title, { body: did ? 'Nudged. It checks its progress now.' : 'Couldn\u2019t nudge it. Is the computer on?', icon: n.icon, badge: n.badge, tag: n.tag, silent: true, data: n.data, actions: [{ action: 'open', title: 'Open' }] });
}
self.addEventListener('notificationclick', e => {
  if (e.action === 'nudge') return e.waitUntil(nudge(e.notification));
  e.notification.close(); e.waitUntil(open(e.notification.data?.link ?? e.notification.navigate ?? '/'));
});
