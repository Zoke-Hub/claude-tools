// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// One chat's details, the same in every look: its beats one by one, what is done, each opened beat's parts, and Nudge.
// Needs: pieces.js. Gives: detail(chat, view).
import { aside, badge, beats, el, icon, spanText, title } from './pieces.js';

const SAYS = { done: 'done', running: 'in progress', pending: 'not started', failed: 'stopped' };
/// Done has its check, stopped its cross; one in progress is a filling ring, one ahead an empty one.
function mark(b) {
  if (b.state === 'done' || b.state === 'failed') return el(`span.mark.${b.state}`, icon(b.state));
  const ring = { cx: 12, cy: 12, r: 9, pathLength: 100 };
  return el(`span.mark.${b.state}`, el('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, el('circle', ring), b.fill ? el('circle.fill', { ...ring, 'stroke-dasharray': `${b.fill * 100} 200` }) : null));
}
const said = b => el('span.unseen', `, ${SAYS[b.state]}`);

/// What stands under a beat's name: how much of it is done.
function under(b) {
  const done = b.parts.filter(p => p.state === 'done').length;
  return b.parts.length ? `${done} of ${b.parts.length} parts done` : b.count;
}
const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/// When it began and ended, in one line.
function times(b, c, v) {
  if (!b.began) return { done: 'Done', failed: 'Stopped', running: 'In progress' }[b.state] ?? 'Not started yet';
  if (b.ended) return `${clock(b.began)} to ${clock(b.ended)}, took ${spanText(b.ended - b.began)}`;
  const goesOn = b.state === 'running' && c.state === 'working' && v.phase === 'live';
  return `Started ${clock(b.began)}${goesOn ? `, ${spanText(v.now - b.began)} so far` : ''}`;
}
/// PulseWise's line about now starts with the beat it is about: that beat shows the rest of it.
const nowIn = (b, i, c) => c.now.startsWith(`${i + 1}. ${b.name}: `) ? c.now.slice(`${i + 1}. ${b.name}: `.length) : '';

function beat(b, i, c, v) {
  const isRunning = b.state === 'running';
  // One in progress is open by itself, until it is pressed.
  const isOpen = isRunning !== v.flipped.has(i), small = under(b), now = nowIn(b, i, c);
  const right = b.state === 'done' ? (b.began && b.ended ? spanText(b.ended - b.began) : '') : isRunning ? `${Math.round(b.fill * 100)}%` : '';
  return el(`li.beat.is-${b.state}${isOpen ? '.is-open' : ''}`, { 'data-id': `${i}`, id: `beat-${i}` },
    el('button.line', { type: 'button', 'data-do': 'beat', 'data-to': i, 'aria-expanded': `${isOpen}` },
      mark(b), el('span.words', el('span.name', { dir: 'auto' }, `${i + 1}. ${b.name}`, said(b)), small ? el('small', small) : null), right ? el('span.right', right) : null, icon('more')),
    isOpen ? el('div.inside', now ? el('p.now', { dir: 'auto' }, now) : null,
      b.parts.length ? el('ul.parts', { role: 'list' }, b.parts.map(p => el(`li.is-${p.state}`, mark(p), el('span.name', { dir: 'auto' }, p.name, said(p)), p.count && p.count !== 'done' ? el('span.right', p.count) : null))) : null,
      el('p.times', times(b, c, v))) : null);
}
/// Within the thumb's reach however long the list is.
function foot(c, v) {
  if (c.state === 'needs') return el('div.reach', el('p.hint', 'Answer it in Claude on your computer.'));
  if (!c.nudge) return null;
  const how = v.nudged?.id === c.id ? v.nudged.how : '';
  return el('div.reach', el('button.press', { type: 'button', 'data-do': 'nudge', 'data-to': c.id, disabled: v.phase !== 'live' || how === 'asking' || how === 'done' ? '' : null },
    icon(how === 'done' ? 'done' : 'nudge'), how === 'done' ? 'Nudged' : 'Nudge'),
  el('p.unseen', { role: 'status' }, how === 'done' ? 'Claude was asked to bring this list up to date.' : ''),
  how === 'failed' ? el('p.hint', 'That didn\u2019t work. Try once more.') : null);
}

export function detail(c, v) {
  const done = c.beats.filter(b => b.state === 'done').length, isTold = c.beats.some((b, i) => nowIn(b, i, c));
  return el(`div.body.detail.is-${c.state}`, { 'data-id': c.id },
    el('section.top', title(c), el('div.row', el('div.big', badge(c)), aside(c, v)),
      c.beats.length ? el('div.bar-press', { 'data-do': 'bar' }, beats({ ...c, state: 'working' })) : null,
      c.now && !isTold ? el('p.now', { dir: 'auto' }, c.now) : null),
    c.beats.length ? el('section.all', el('h3', `${done} of ${c.beats.length} done`), el('ol.list', { role: 'list' }, c.beats.map((b, i) => beat(b, i, c, v)))) : null,
    foot(c, v));
}
