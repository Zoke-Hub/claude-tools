// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// What Claude asks in a chat that waits, under its beats: the question with the same options as in Claude, the reply suggested there
// with Send, and a way to close it unanswered. One question with one choice is sent by its press; more are picked first, then sent.
// With the question below the edge of the screen, a button there goes to it (main.js, farAsk).
// Needs: pieces.js. Gives: asks(chat, view), isWhole(ask, picks). `view`: picks (this question's: a list of places for each of its items),
// answered ({ id: the question's, how: sending, sent, failed }).
import { el, icon } from './pieces.js';

/// One press answers it.
const isOneTap = ask => ask.items.length === 1 && !ask.items[0].isMulti;
export const isWhole = (ask, picks) => ask.items.every((_, i) => picks[i]?.length);

function option(o, i, n, ask, picks, isBusy) {
  const words = el('span.words', el('b', { dir: 'auto' }, o.label), o.note ? el('small', { dir: 'auto' }, o.note) : null);
  const more = { type: 'button', 'data-to': `${i}.${n}`, disabled: isBusy ? '' : null };
  if (isOneTap(ask)) return el('button.option', { ...more, 'data-do': 'choose' }, words, icon('next'));
  const isOn = !!picks[i]?.includes(n), { isMulti } = ask.items[i];
  return el('button.option', { ...more, 'data-do': 'choose', role: isMulti ? 'checkbox' : 'radio', 'aria-checked': `${isOn}` }, el(`span.box${isMulti ? '' : '.is-round'}`, icon('done')), words);
}

export function asks(c, v) {
  const { ask } = c, how = v.answered?.id === ask.id ? v.answered.how : '', isBusy = v.phase !== 'live' || how === 'sending' || how === 'sent';
  const send = (does, isOff) => el('button.press', { type: 'button', 'data-do': does, disabled: isBusy || isOff ? '' : null }, how === 'sending' ? 'Sending\u2026' : 'Send');
  return [el('section.ask', { 'data-id': `ask ${ask.id}`, 'aria-label': 'Claude\u2019s question' },
    ask.items.map((item, i) => el('div.item', el('h3.question', { dir: 'auto', id: `ask-${i}` }, item.text),
      ask.canAnswer && item.options.length ? el('div.options', { role: isOneTap(ask) || item.isMulti ? 'group' : 'radiogroup', 'aria-labelledby': `ask-${i}` }, item.options.map((o, n) => option(o, i, n, ask, v.picks, isBusy))) : null)),
    ask.reply ? el('div.reply', el('p.why', 'Suggested reply'), el('p.bubble', { dir: 'auto' }, ask.reply), send('sendReply')) : null,
    ask.canAnswer && !isOneTap(ask) ? send('sendPicks', !isWhole(ask, v.picks)) : null,
    !ask.canAnswer && !ask.reply ? el('p.hint', 'Answer it in Claude on your computer.') : null,
    ask.canClose ? el('button.not-now', { type: 'button', 'data-do': 'closeAsk', disabled: isBusy ? '' : null }, 'Close without answering') : null,
    el('p.hint', { role: 'status' }, how === 'sent' ? 'Sent to Claude.' : how === 'failed' ? 'That didn\u2019t reach Claude. Try once more, or answer it on your computer.' : '')),
  el('button.to-ask', { type: 'button', 'data-do': 'toAsk' }, 'Answer', icon('more'))];
}
