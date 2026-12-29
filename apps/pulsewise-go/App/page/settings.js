// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The settings, kept on this phone: the notifications, how the list of chats looks, and light or dark; and
// the computers' names, which the computers keep.
// Needs: pieces.js, notify.js. Gives: settings(view).
import { el, icon, PULSE } from './pieces.js';
import { MARKS, STOPPED } from './notify.js';

const box = (x, y, w, h, r, name) => el(`rect.${name}`, { x, y, width: w, height: h, rx: r });
const row = y => [box(8, y, 26, 5, 2, 'word'), box(52, y, 12, 5, 2, 'word'), box(8, y + 9, 56, 4, 2, 'track'), box(8, y + 9, y === 12 ? 38 : y === 36 ? 22 : 12, 4, 2, 'fill')];
const card = y => [box(6, y, 60, 34, 5, 'card'), box(12, y + 6, 24, 4, 2, 'word'), box(12, y + 14, 14, 7, 2, 'word'), box(12, y + 26, 48, 3, 1.5, 'track'), box(12, y + 26, y < 10 ? 30 : 16, 3, 1.5, 'fill')];
const LOOKS = [
  [1, 'List', () => [12, 36, 60].flatMap(row)],
  [2, 'Cards', () => [6, 46].flatMap(card)],
  [3, 'One in front', () => [box(6, 6, 60, 46, 6, 'card'), ...[['track', 200], ['fill', 58]].map(([name, far]) => el(`path.${name}`, { d: PULSE, pathLength: 100, 'stroke-dasharray': `${far} 200`, transform: 'translate(11 18) scale(.157 .22)' })),
    el('circle.track', { cx: 15, cy: 70, r: 6 }), box(28, 65, 28, 4, 2, 'word'), box(28, 72, 18, 3, 1.5, 'track')]]
];

const flip = (name, isOn, words, what, more) => el('button.flip', { type: 'button', role: 'switch', 'aria-checked': `${isOn}`, 'data-do': what, 'data-to': name, ...more }, el('span', words), el('i'));
const tick = (name, isOn, words, what, small) => el(`button.${small ? 'tick-row' : 'tick'}`, { type: 'button', role: 'checkbox', 'aria-checked': `${isOn}`, 'data-do': what, 'data-to': name }, el('span.box', icon('done')), el('span', words, small ? el('small', small) : null));
const choice = (what, picked, label, options) => el('div.choice', { role: 'radiogroup', ...label }, options.map(([name, words]) =>
  el('button', { type: 'button', role: 'radio', 'aria-checked': `${picked === name}`, 'data-do': what, 'data-to': name }, words)));
/// When to hear how far a chat is, under its switch: with each beat, or at some percentages.
const progress = wants => el('div.progress', choice('by', wants.by, { 'aria-label': 'Tell me by' }, [['beats', 'Beats'], ['pct', 'Percentage']]),
  wants.by === 'beats' ? el('p.each', 'Each time a beat is done.') : el('div.ticks', { role: 'group', 'aria-label': 'Tell me at' }, MARKS.map(p => tick(p, wants.at.includes(p), `${p}%`, 'mark'))),
  tick('notSmall', wants.notSmall, 'Not for small pulses', 'want', 'Those that take under 10 minutes.'));
/// How a notification's words show the beats. The plain sample is the very one the computer sends; the coloured one
/// is drawn, as a phone's own white square can't be seen on white. Pressed, one comes as a notification.
const beats = wants => el('div.beats-as', el('p', { id: 'beats-as' }, 'Beats shown in'), choice('beats', wants.beats, { 'aria-labelledby': 'beats-as' },
  [['plain', 'Plain', wants.plain + STOPPED], ['colour', 'Colour', COLOURS.map(is => el(`i.${is}`))]].map(([name, words, sample]) => [name, [el('span', words), el('span.sample', { 'aria-hidden': 'true' }, sample)]])));
const COLOURS = ['done', 'run', 'track', 'stop'];
/// Under them, what each square means, in both looks.
const key = wants => {
  const plain = (wants.plain + STOPPED).match(/.\uFE0E?/gu);
  return el('p.why.key', 'Each square is one beat, in its place: ', ['done', 'in progress', 'not started', 'stopped'].flatMap((words, i) => [i ? ', ' : '', el('span', plain[i], el(`i.${COLOURS[i]}`), ` ${words}`)]), '.');
};
const WHY = {
  code: 'They need the address that works from anywhere: scan the code on your computer again.',
  home: 'Add this page to your Home Screen, open it from there, and turn them on here.',
  blocked: 'They are blocked for PulseWise Go in this phone\u2019s own settings.',
  no: 'This browser can\u2019t show them.',
  app: 'The app on this phone shows them. Its own settings say which.'
};
function notify({ can, isOn, isBusy, didFail, isApple, wants }) {
  if (can !== 'yes') return el('p.why', WHY[can]);
  const tells = isApple ? 'pct' : 'marks';
  return [el('div.flips', flip('', isOn, 'Notifications', 'notify', { 'aria-busy': isBusy ? 'true' : null }),
    isOn ? [isApple ? null : ['pct', 'Live progress bar'], ['needs', 'Needs you'], ['done', 'Done'], [tells, 'Progress']].filter(Boolean).map(([name, words]) => flip(name, wants[name], words, 'want')) : null,
    isOn && wants[tells] ? progress(wants) : null, isOn ? beats(wants) : null),
  isOn ? key(wants) : null,
  didFail ? el('p.why', { role: 'status' }, 'That didn\u2019t work. Try once more.') : null];
}

/// What the person calls each computer. (Only one that answers can be told.)
const names = v => el('section', el('h3', v.computers.length > 1 ? 'Computers' : 'This computer'), el('div.flips', v.computers.map(c =>
  el('label.naming', { 'data-id': c.address }, el('span', 'Name'), el('input', { type: 'text', value: c.name, maxlength: 40, 'data-name': c.address, enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'words', disabled: c.phase === 'live' ? null : '' })))));

/// One button: it opens the app where that is on this phone, with this computer, and fetches it where it isn't (main.js, appLinks).
const ways = app => el('div.apps', el('a', { href: app.next ? app.get : app.go }, app.next ? 'Update the app' : app.isThere ? 'Open the app' : 'Get the app'));
/// The same, above the chats, until the person has the app or doesn't want it. The settings keep it.
export const offer = app => app.next ? el('section.offer', { 'data-id': 'offer' }, el('h2', 'There\u2019s a newer version of the app'), ways(app)) : el('section.offer', { 'data-id': 'offer' }, el('h2', 'There\u2019s an app for this phone'),
  el('p', 'It shows your pulses as live notifications. Get it, install it and press Open: it knows this computer already.'),
  ways(app), el('button.not-now', { type: 'button', 'data-do': 'noApp' }, 'Not now'));

export const settings = v => el('div.body.settings', { 'data-id': 'settings' },
  el('h2.title', 'Settings'),
  el('section', { 'aria-label': 'Notifications' }, notify(v.push)),
  el('section', el('h3', { id: 'look' }, 'Look'),
    el('div.looks', { role: 'radiogroup', 'aria-labelledby': 'look' }, LOOKS.map(([n, name, picture]) =>
      el('button.pick', { type: 'button', role: 'radio', 'aria-checked': `${v.look === n}`, 'data-do': 'look', 'data-to': n }, el('svg.small', { viewBox: '0 0 72 86', 'aria-hidden': 'true' }, picture()), el('span', name))))),
  el('section', el('h3', { id: 'theme' }, 'Light or dark'),
    choice('theme', v.theme, { 'aria-labelledby': 'theme' }, [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']])),
  v.app ? el('section', el('h3', 'The Android app'), el('p.why', v.app.next ? `Version ${v.app.next} is on your computer. This is ${v.app.own}.` : v.app.isThere ? 'It is on this phone, and shows your pulses as live notifications.' : 'Pulses as live notifications, on the lock screen too. Get it, install it and press Open.'),
    ways(v.app), v.app.isThere ? el('a.again', { href: v.app.get }, 'Get the app again') : null) : null,
  names(v),
  el('p.by', `PulseWise Go${v.version ? ` ${v.version}` : ''}, by Zoke`));
