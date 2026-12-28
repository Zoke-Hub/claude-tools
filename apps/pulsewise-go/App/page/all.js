// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The page with all computers: a list of devices, each with its picture, its name and how many of its chats wait, work and are
// done. One press shows its chats; slid to either side it shows two buttons: a hand, which nudges all its chats, and a bell, which turns
// its notifications on this phone off or on.
// Needs: pieces.js. Gives: allOf(computers, whether to say that they slide).
import { el, icon, nudgeable } from './pieces.js';

const WHY = {
  looking: 'Looking for it\u2026', missing: 'Can\u2019t reach it. It\u2019s asleep, or Claude is closed there.', lost: 'Not connected. It\u2019s asleep, or Claude is closed there.', cut: 'Its code was replaced. Scan the new one there.'
};
/// The device itself: a screen on its foot, a laptop or a Mac mini. (An older PulseWise Go doesn't say which it is: a screen.)
const SHAPES = {
  pc: () => [el('rect', { x: 4, y: 7, width: 40, height: 27, rx: 4 }), el('path', { d: 'M24 34v7M15 41h18' })],
  laptop: () => [el('rect', { x: 8, y: 10, width: 32, height: 22, rx: 3.5 }), el('path', { d: 'M3 38h42' })],
  mini: () => [el('rect', { x: 5, y: 17, width: 38, height: 16, rx: 5 }), el('path', { d: 'M13 25h.01M20 25h4M12 37h24' })]
};
const device = c => el('svg.device', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }, (SHAPES[c.news?.kind] ?? SHAPES.pc)());

function about(c) {
  if (WHY[c.phase]) return WHY[c.phase];
  if (!c.news.on) return 'PulseWise Live is off';
  const count = state => c.news.chats.filter(x => x.state === state).length, waiting = count('needs');
  const rest = [[count('working'), 'working'], [count('done'), 'done']].filter(([n]) => n).map(([n, words]) => `${n} ${words}`).join(' \u00b7 ');
  if (!waiting) return rest || 'No chat is working';
  return [el('b.waits', icon('needs'), `${waiting} waiting for you`), rest];
}
function row(c) {
  const isLive = c.phase === 'live' && c.news.on, isOn = isLive || c.phase === 'updating' && c.news.on;
  return el(`div.computer${isOn ? '' : '.is-off'}`,
    el('span.tile', device(c), isLive ? el('i.dot') : null),
    el('div.words', el('h2.title', { dir: 'auto' }, c.name || 'Computer', c.isQuiet ? icon('quiet') : null, c.isQuiet ? el('span.unseen', 'Notifications off') : null), el('p.step', about(c))),
    icon('next'),
    el('button.open', { type: 'button', 'data-do': 'computer', 'data-to': c.address, 'aria-label': `${c.name}: its chats` }));
}
/// The buttons on one side of a computer, the bell at the screen's edge. (The same are on the other side: one side is enough for a screen reader
/// and for the keys.) With nothing to nudge the hand is dim, and says so when it is pressed.
function sides(c, isSame) {
  const side = (names, does, words, sign) => el(`button.side${names}`, { type: 'button', 'data-do': does, 'data-to': c.address, tabindex: isSame ? '-1' : null, 'aria-label': words }, icon(sign));
  const both = [side(c.phase === 'live' && nudgeable(c.news).length ? '' : '.is-idle', 'nudgeAll', `Nudge all chats on ${c.name}`, 'nudge'),
    side(c.isQuiet ? '.is-quiet' : '', 'hush', `Turn notifications from ${c.name} ${c.isQuiet ? 'on' : 'off'} on this phone`, c.isQuiet ? 'bell' : 'quiet')];
  return el('div.sides', { 'aria-hidden': isSame ? 'true' : null }, isSame ? both.reverse() : both);
}
export const allOf = (computers, isNew) => el('section',
  el('h1.yours', computers.length > 1 ? 'Your computers' : 'Your computer'),
  el('ul.computers', { role: 'list' }, computers.map(c => el('li.slide', { 'data-id': c.address }, sides(c, true), row(c), sides(c)))),
  isNew ? el('p.hint', 'Slide a computer for more options.') : null);
