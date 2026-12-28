// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// What every drawing on the page is made of: elements, icons, the words for times, and the parts of a chat that the looks share.
// Gives: el, icon, MARK, NAME, PULSE, leftText, agoText, spanText, WORDS, badge, title, step, beats, aside, foot, nudgeable, nudger.
const SVG = 'http://www.w3.org/2000/svg';
// (From Lucide, lucide.dev, ISC licence: THIRD-PARTY.md.)
const ICONS = {
  needs: ['M7.9 20A9 9 0 1 0 4 16.1L2 22Z', 'M12 8v4', 'M12 16h.01'],
  done: ['M20 6 9 17l-5-5'],
  off: ['M12 20h.01', 'M8.5 16.429a5 5 0 0 1 7 0', 'M5 12.859a10 10 0 0 1 5.17-2.69', 'M19 12.859a10 10 0 0 0-2.007-1.523', 'M2 8.82a15 15 0 0 1 4.177-2.643', 'M22 8.82a15 15 0 0 0-11.288-3.764', 'm2 2 20 20'],
  back: ['m15 18-6-6 6-6'],
  more: ['m6 9 6 6 6-6'],
  next: ['m9 18 6-6-6-6'],
  bell: ['M10.268 21a2 2 0 0 0 3.464 0', 'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'],
  quiet: ['M10.268 21a2 2 0 0 0 3.464 0', 'M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742', 'm2 2 20 20', 'M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05'],
  failed: ['M18 6 6 18', 'm6 6 12 12'],
  // The hand on PulseWise Live's own Nudge button.
  nudge: ['M22 14a8 8 0 0 1-8 8', 'M18 11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2', 'M14 10V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1', 'M10 9.5V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v10', 'M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'],
  gear: ['M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915', 'M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
  power: ['M12 2v10', 'M18.4 6.6a9 9 0 1 1-12.77.04']
};
export const MARK = 'M24 136H88L111.6 48L154.5 208L173.8 136H232';
export const PULSE = 'M4 60H92L118 14L168 86L190 60H314';
export const NAME = 'm4.2-3.2h-.3v3.2h-3v-9.8q1.6-.2 3.1-.2 2.3 0 3.4.9 1.1.9 1.1 2.4 0 1.6-1.1 2.5-1.1 1-3.2 1zm-.3-2.1h.3q.6 0 1-.4.3-.3.3-1 0-.6-.3-.9-.3-.3-.8-.3h-.5zm14 5.1q-.6.4-1.5.4-1.5 0-2-1.2-.5.5-1.3.9-.7.3-1.4.3-1.1 0-1.7-.7-.6-.6-.6-1.8v-4.7l2.9-.6v4.6q0 .5.2.7.1.2.5.2.4 0 1-.3v-5h2.9v4.7q0 .9.7.9.1 0 .3 0zm3.7.2h-2.8v-10.1l2.8-.6zm1.5-2.2q1.2.5 1.9.5.7 0 .7-.4 0-.2-.3-.4-.3-.2-.7-.4-.4-.1-.9-.4-.4-.3-.7-.7-.3-.5-.3-1.1 0-1.1.9-1.8.9-.7 2.6-.7 1 0 2.1.4l-.3 1.8q-.9-.3-1.5-.3-.7 0-.7.4 0 .2.3.4.3.2.7.4.4.2.8.4.5.3.8.7.3.5.3 1.1 0 1.1-1 1.8-.9.7-2.5.7-1.5 0-2.6-.6zm13.2 1.7q-.5.3-1.4.5-.8.2-1.6.2-1.8 0-2.9-1.1-1.1-1-1.1-2.8 0-1.8 1.1-2.9 1-1 2.8-1 1 0 1.8.4.7.4 1 1 .4.6.5 1.4.1.8-.1 1.6-.5.2-1.9.2-1.4.1-2.4 0 .3 1.1 1.7 1.1 1 0 2.1-.3zm-3.2-5.2q-.3 0-.6.3-.3.2-.4.9h1.8q.1-.5-.1-.8-.2-.4-.7-.4zm12.4 5.7-1.8-5.8-1.7 5.8h-2.9l-2.7-9.8h3l1.3 6.3 1.7-6.3h2.8l1.9 6.4 1.3-6.4h2.8l-2.8 9.8zm7.9-7.9q-.6 0-1.1-.4-.5-.5-.5-1.1 0-.6.5-1 .5-.5 1.1-.5.7 0 1.1.5.5.4.5 1 0 .6-.5 1.1-.4.4-1.1.4zm1.4 7.9h-2.9v-7l2.9-.6zm1.5-2.2q1.2.5 1.9.5.7 0 .7-.4 0-.2-.3-.4-.3-.2-.7-.4-.4-.1-.9-.4-.4-.3-.7-.7-.3-.5-.3-1.1 0-1.1.9-1.8.9-.7 2.5-.7 1.1 0 2.2.4l-.3 1.8q-.9-.3-1.5-.3-.7 0-.7.4 0 .2.3.4.3.2.7.4.4.2.8.4.5.3.8.7.3.5.3 1.1 0 1.1-1 1.8-.9.7-2.5.7-1.5 0-2.6-.6zm13.2 1.7q-.5.3-1.4.5-.8.2-1.7.2-1.7 0-2.8-1.1-1.2-1-1.2-2.8 0-1.8 1.1-2.9 1.1-1 2.9-1 1 0 1.8.4.7.4 1 1 .4.6.5 1.4.1.8-.1 1.6-.5.2-1.9.2-1.4.1-2.4 0 .3 1.1 1.7 1.1 1 0 2.1-.3zm-3.2-5.2q-.3 0-.6.3-.3.2-.5.9h1.9q.1-.5-.1-.8-.2-.4-.7-.4z';

/// An element: el('div.card', { dir: 'auto' }, 'words', child, …). Words become text; null children are left out.
export function el(what, ...rest) {
  const [tag, ...names] = what.split('.'), isSvg = ['svg', 'path', 'circle', 'rect'].includes(tag);
  const e = isSvg ? document.createElementNS(SVG, tag) : document.createElement(tag);
  if (names.length) e.setAttribute('class', names.join(' '));
  if (rest[0] && typeof rest[0] === 'object' && !rest[0].nodeType && !Array.isArray(rest[0])) for (const [k, v] of Object.entries(rest.shift())) if (v != null) e.setAttribute(k, v);
  e.append(...rest.flat().filter(c => c != null && c !== ''));
  return e;
}
export const icon = name => el('svg.icon', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ICONS[name].map(d => el('path', { d })));

// ---- the words ----

/// Time left as PulseWise Live says it.
export function leftText(ends, now) {
  if (ends == null) return '';
  const min = Math.max(0, ends - now) / 60000;
  if (min < 1) return 'under 1 min left';
  const m = Math.round(min);
  return m < 60 ? `${m} min left` : `${Math.floor(m / 60)}h ${m % 60}m left`;
}
export function agoText(ms) {
  const m = Math.floor(ms / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m ago` : 'more than a day ago';
}
/// How long something took or has taken.
export function spanText(ms) {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.round(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
export const WORDS = { needs: 'Needs you', done: 'Done' };

// ---- pieces the looks share ----

export const badge = c => c.state === 'working' ? el('span.state.working', `${c.pct}%`) : el(`span.state.${c.state}`, icon(c.state), WORDS[c.state]);
export const title = c => el('h2.title', { dir: 'auto' }, c.title);
export const step = c => c.point ? el('p.step', { dir: 'auto' }, c.point) : null;
/// It waits for the person with no list of its own: nothing to draw, nor any %.
export const isBare = c => c.state === 'needs' && !c.beats.length;
/// The beats: each as wide as its share, filled as far as it is. A finished chat needs none: it says Done.
export function beats(c) {
  if (c.state === 'done' || isBare(c)) return null;
  const all = c.beats.reduce((sum, b) => sum + b.weight, 0);
  return el('div.beats', { 'aria-hidden': 'true' }, (c.beats.length ? c.beats : [{ fill: c.pct / 100, state: 'running', weight: 1 }]).map(b => {
    const fill = el('i'), beat = el(`span.${b.state}`, fill);
    beat.style.flexGrow = all ? b.weight / all : 1;
    fill.style.transform = `scaleX(${b.fill})`;
    return beat;
  }));
}
/// What stands beside the step: time left, how far a waiting chat is, or how long ago one finished. No times while the numbers are old.
export function aside(c, v) {
  const isLive = v.phase === 'live';
  const words = c.state === 'needs' ? (isBare(c) ? '' : `${c.pct}%`) : !isLive ? '' : c.state === 'done' ? (c.finished ? agoText(v.now - c.finished) : '') : leftText(c.ends, v.now);
  return words ? el('span.aside', words) : null;
}
/// The chats of a computer's news that Nudge is of use to.
export const nudgeable = news => news?.on ? news.chats.filter(c => c.nudge) : [];
/// Nudge, for one chat (`id`) or for "all" of a computer's, within the thumb's reach however long the list is. (`told`: for a
/// screen reader; for all of them the line at the bottom says it.)
export function nudger(v, id, words, told = '') {
  const how = v.nudged?.at === v.at && v.nudged.id === id ? v.nudged.how : '';
  return el('div.reach', el('button.press', { type: 'button', 'data-do': 'nudge', 'data-to': id, disabled: v.phase !== 'live' || how === 'asking' || how === 'done' ? '' : null },
    icon(how === 'done' ? 'done' : 'nudge'), how === 'done' ? 'Nudged' : words),
  el('p.unseen', { role: 'status' }, how === 'done' ? told : ''),
  how === 'failed' ? el('p.hint', 'That didn\u2019t work. Try once more.') : null);
}
/// The step on the left, what stands beside it on the right.
export const foot = (c, v) => { const end = aside(c, v); if (c.state === 'done') return end && el('p.step', end.textContent); return c.point || end ? el('div.row.foot', step(c) ?? el('span'), end) : null; };
