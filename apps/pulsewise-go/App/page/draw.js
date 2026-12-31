// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// Draws the page: the chats in the look picked, one chat's details, or the settings. All words from the computer are put in as text, never
// as HTML. A press is told apart by its data-do and data-to (main.js), as a drawn element can stay while what it shows changes.
// Needs: pieces.js, detail.js, settings.js, all.js. Gives: draw(root, view), LOOKS. `view`: phase (looking, live, updating: old, the line is on its way back, lost, missing, cut, nokey, all: every computer), news (the
// last snapshot), now (the computer's time), ago (ms since that snapshot), look, theme, isSwitching, didFail, open (a chat's id, or "settings"), shown (the chat whose details show: that one, or on a wide screen one beside the list), isWide, flipped, nudged,
// push (notify.js's state), computers (computers.js's), name (this one's), last (the open chat as it was last there).
import { aside, badge, beats, el, foot, icon, MARK, NAME, nudgeable, nudger, PULSE, agoText, leftText, step, title, WORDS, isBare } from './pieces.js';
import { allOf } from './all.js';
import { detail } from './detail.js';
import { offer, settings } from './settings.js';

export const LOOKS = [1, 2, 3];

/// The whole chat is the button that opens its details.
const opener = c => el('button.open', { type: 'button', 'data-do': 'open', 'data-to': c.id, 'aria-label': `${c.title}: details` });
const item = (c, ...inside) => el(`li.chat.is-${c.state}`, { 'data-id': c.id }, ...inside, opener(c));
const list = (...items) => el('ul.chats', { role: 'list' }, ...items);

// ---- the looks ----

const looks = {
  // The list: PulseWise Live's own, on the phone.
  1: v => list(v.news.chats.map(c => item(c, el('div.row', title(c), badge(c)), beats(c), foot(c, v)))),
  // Cards: a big % on each.
  2: v => list(v.news.chats.map(c => c.state === 'done' ? item(c, el('div.row', title(c), badge(c)), foot(c, v)) : item(c,
    title(c), el('div.row', el('div.big', badge(c)), aside(c, v)), beats(c), step(c)))),
  // One in front: the chat that matters most is big, as a filling pulse; the rest have rings.
  3: v => {
    const [first, ...others] = v.news.chats, line = { d: PULSE, pathLength: 100 };
    const hero = el(`section.hero.is-${first.state}`, { 'data-id': first.id }, badge(first), title(first),
      el('svg.pulse', { viewBox: '0 0 318 92', 'aria-hidden': 'true' }, el('path', line), first.pct && !isBare(first) ? el('path.fill', { ...line, 'stroke-dasharray': `${first.pct} 200` }) : null), foot(first, v), opener(first));
    return [hero, others.length ? list(others.map(c => {
      const ring = { cx: 26, cy: 26, r: 23, pathLength: 100 }, end = aside(c, v)?.textContent;
      return item(c, el('div.ring', el('svg', { viewBox: '0 0 52 52', 'aria-hidden': 'true' }, el('circle', ring), c.pct ? el('circle.fill', { ...ring, 'stroke-dasharray': `${c.pct} 200` }) : null), c.state === 'done' || isBare(c) ? icon(c.state) : el('b', `${c.pct}%`)),
        el('div.words', title(c), c.state === 'needs' ? badge(c) : null, el('p.step', { dir: 'auto' }, [c.state === 'done' ? WORDS.done : '', c.state === 'needs' ? '' : end, c.point].filter(Boolean).join(' \u00b7 '))));
    })) : null];
  }
};

// ---- around them ----

/// The computer's name and that its numbers are live, or in place of both that they are being updated. (The name is only hidden then: `fit` measures it.)
const UPDATING = 'Updating\u2026';
const link = (name, how) => el(`p.link${how === 'Live' ? '.live' : how ? '.is-updating' : ''}`, how ? el('i') : null, el('span.words', el('span.who', { dir: 'auto' }, name), how ? el('span.how', how === UPDATING ? how : ` · ${how}`) : null));
/// The top bar stays on one line: where it is too narrow, first its gaps and then the logo and the name get smaller together, as far as
/// they can still be read; a longer name is cut. Measured as "Live" also while it updates, so the logo keeps its size when that ends.
let fitted = '';
export function fit(root) {
  const page = document.documentElement, size = getComputedStyle(page).fontSize, bar = root.querySelector('.bar');
  if (!bar) return;
  const link = bar.querySelector('.link'), how = link?.querySelector('.how'), brand = bar.querySelector('.brand');
  const now = [page.clientWidth, size, link?.querySelector('.who').textContent, how?.textContent, !!brand, !!bar.querySelector('.up')].join();
  if (now === fitted) return;
  fitted = now;
  page.classList.remove('is-tight', 'is-cut'); page.style.setProperty('--fit', 1);
  if (!link) return;
  const words = how?.firstChild.data;
  if (how) how.firstChild.data = ' · Live';
  bar.classList.add('is-measured');
  const wide = x => x?.getBoundingClientRect().width ?? 0, over = () => { const s = getComputedStyle(bar), last = bar.lastElementChild; return last.getBoundingClientRect().right + parseFloat(getComputedStyle(last).marginRight) - bar.getBoundingClientRect().right + parseFloat(s.paddingRight); };
  if (over() > .5) {
    page.classList.add('is-tight');
    // (Never smaller than three quarters of the usual size, whatever the phone's own text size makes of that.)
    const all = wide(brand) + wide(link), least = Math.min(1, 12 / parseFloat(size));
    let small = Math.max(least, Math.min(1, Math.floor((all - over()) / all * 100) / 100));
    page.style.setProperty('--fit', small);
    // (Letters don't shrink quite evenly.)
    for (let n = 0; n < 5 && over() > .5 && small > least; n++) page.style.setProperty('--fit', small = Math.max(least, small - .01));
  }
  if (how) how.firstChild.data = words;
  page.classList.toggle('is-cut', over() > .5);
  bar.classList.remove('is-measured');
}
/// The top bar stays while the chats scroll under it, so it always shows whether the numbers are live.
function head(v, isInside) {
  const isLive = v.phase === 'live' && v.news.on, name = v.news?.name ?? v.name;
  return el('header.head', el('div.bar',
    isInside ? el('button.back', { type: 'button', 'data-do': 'back' }, icon('back'), v.phase === 'all' ? 'All computers' : 'All chats') : el('div.start', !['all', 'looking', 'nokey'].includes(v.phase) ? el('button.up', { type: 'button', 'data-do': 'all', 'aria-label': 'All computers' }, icon('back')) : null, el('h1.brand', { 'aria-label': 'PulseWise Go' }, el('svg.mark', { viewBox: '12 36 232 184', 'aria-hidden': 'true' }, el('path', { d: MARK })), el('svg.name', { viewBox: '0 -12 71 16', 'aria-hidden': 'true' }, el('path', { d: NAME })), el('span', { 'aria-hidden': 'true' }, 'Go'))),
    name && v.open !== 'settings' ? link(name, isLive ? 'Live' : v.phase === 'updating' ? UPDATING : '') : null,
    isInside || v.phase === 'nokey' ? null : el('button.gear', { type: 'button', 'data-do': 'open', 'data-to': 'settings', 'aria-label': 'Settings' }, icon('gear'))),
  v.phase === 'lost' ? el('div.lost', { role: 'status' }, icon('off'), el('div', el('strong', 'Not connected'),
    el('p', `From ${new Date(v.heardTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, ${agoText(v.ago)}. Trying again.`))) : null);
}
/// One calm message in the middle of the page.
const note = (big, small, more) => el('section.note', el('svg.flat', { viewBox: '0 0 318 92', 'aria-hidden': 'true' }, el('path', { d: 'M4 46H314' })), el('h2', big), el('p', small), more);

function middle(v) {
  const name = v.news?.name || v.name || 'your computer';
  if (v.phase === 'all') return allOf(v.computers, v.isNew);
  if (v.phase === 'nokey') return note('Scan the code first', 'On your computer, open PulseWise Live\u2019s menu by the clock, then Open PulseWise Go. Point this phone\u2019s camera at the code.');
  if (v.phase === 'cut') return note('This code was replaced', `Scan the new one from PulseWise Live\u2019s menu on ${name}. The old icon can go.`);
  if (v.phase === 'looking') return note('Looking for your computer\u2026', 'This takes a moment.');
  if (v.phase === 'missing') return note(`Can\u2019t reach ${name}`, isSecureContext && location.hostname.includes('.ts.net') ? 'Is it awake and online, with Claude open? Trying again by itself.' : 'Is it awake, and is this phone on the home Wi\u2011Fi? Trying again by itself.');
  if (!v.news.on) {
    const button = el('button.turn-on', { type: 'button', 'data-do': 'on', 'aria-busy': v.isSwitching ? 'true' : null, disabled: v.phase !== 'live' ? '' : null }, icon('power'), v.isSwitching ? 'Turning on\u2026' : 'Turn on');
    return note(`PulseWise Live is off on ${name}`, v.didFail ? 'That didn\u2019t work. Try once more.' : 'Turn it on to see its chats here.', button);
  }
  if (!v.news.chats.length) return note('No chat is working', 'One shows here as soon as Claude starts on something.');
  return [looks[v.look](v), nudgeable(v.news).length ? nudger(v, 'all', 'Nudge all') : null];
}

/// Makes `old` look like `next` and leaves what is the same alone, so bars glide to their new length, nothing flickers and a
/// screen reader keeps its place. Another chat in a place is a new element.
function change(old, next) {
  if (old.nodeType !== next.nodeType || old.nodeName !== next.nodeName || (old.dataset?.id ?? '') !== (next.dataset?.id ?? '')) return old.replaceWith(next);
  if (old.nodeType === Node.TEXT_NODE) { if (old.data !== next.data) old.data = next.data; return; }
  for (const { name } of [...old.attributes]) if (name !== 'style' && !next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of next.attributes) if (name !== 'style' && old.getAttribute(name) !== value) old.setAttribute(name, value);
  if (old.style.cssText !== next.style.cssText) old.style.cssText = next.style.cssText;
  const from = [...old.childNodes], to = [...next.childNodes];
  to.forEach((n, i) => from[i] ? change(from[i], n) : old.append(n));
  from.slice(to.length).forEach(n => n.remove());
}

export function draw(root, v) {
  const next = root.cloneNode(false);
  const chat = v.news?.on && !['cut', 'missing'].includes(v.phase) && v.shown && (v.news.chats.find(c => c.id === v.shown) ?? (v.last?.id === v.shown && v.last.state === 'done' ? v.last : null));
  const inside = chat ? detail(chat, v) : v.open === 'settings' ? settings(v) : null, isSplit = !!chat && v.isWide && v.news.chats.length > 0;
  const chats = inside && !isSplit ? null : el('div.body', v.app && (v.app.next || !v.isAppLeft && !v.app.isThere) ? offer(v.app) : null, ...[middle(v)].flat(2));
  // How wide the page is follows from what it holds: many chats use all of it, one chat or the settings only as much as reads well.
  next.className = `look-${v.look} is-${v.phase}${isSplit ? ' is-split' : chats?.querySelector('.chat, .hero') ? ' is-list' : ''}`;
  const shown = isSplit && chats.querySelector(`[data-id="${CSS.escape(chat.id)}"]`);
  if (shown) { shown.classList.add('is-shown'); shown.setAttribute('aria-current', 'true'); }
  next.append(head(v, !!inside && !isSplit), isSplit ? el('div.split', chats, inside) : inside ?? chats);
  change(root, next);
  fit(root);
}
