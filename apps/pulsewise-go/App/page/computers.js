// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The person's computers with PulseWise Go: the one this page came from, and those it says are theirs too. Each has a line of its own,
// so one that is off takes nothing away from the others. A quiet one shows as ever, but sends this phone no notifications.
// The phone keeps what each last said, so the page opens with that, and no longer called live, until the computer answers.
// Needs: link.js. Gives: computers({ key, kept, onNews(computer), changed }) -> { all, get(address), hush(address, isQuiet), keep(), press(address, what, body, more) }.
// A computer: address (where it was met: what it goes by here), at (where it is now: another name in Tailscale changes that, and its
// key tells that it is the same one), name, isKept (it began with what was kept), phase (looking, live, updating, lost, missing, cut), isQuiet, news (its last snapshot), heardAt, heardTime.
import { connect, press } from './link.js';

export const HERE = location.origin;
// What was kept is worth showing this long (as long as a finished chat stays), and is kept anew this often while the page is open.
const KEEP_FOR = 12 * 3600000, KEEP_EVERY = 10000;
const base = at => at === HERE ? '' : at + '/';

export function computers({ key, kept, onNews, changed }) {
  const all = [], quiet = new Set(kept.get('quiet', kept.get('off', []))), get = address => all.find(c => c.address === address);

  const lasts = kept.get('last', {});
  let keptAt = 0;
  function keep() {
    keptAt = Date.now();
    kept.set('last', Object.fromEntries(all.filter(c => c.news).map(c => [c.address, { key: c.key, time: c.heardTime, news: c.news }])));
  }
  function add(address, key, name, at = address) {
    const c = { address, at, left: new Set(), key, name, phase: 'looking', isQuiet: quiet.has(address), news: null, heardAt: 0, heardTime: 0, line: null };
    const last = lasts[address], age = last ? Date.now() - last.time : -1;
    if (last?.key === key && age >= 0 && age < KEEP_FOR) Object.assign(c, { phase: 'updating', isKept: true, news: last.news, name: last.news.name, heardAt: performance.now() - age, heardTime: last.time });
    all.push(c);
    begin(c);
    return c;
  }
  function begin(c) {
    c.line = connect({
      // (Where it was met is worth a try, too: it can have its old name back.)
      where: tries => base(tries % 2 ? c.address : c.at), key: c.key,
      onNews(news) {
        // (performance.now stands still on some phones while they sleep: the time is taken anew with each snapshot.)
        const isFirst = c.phase !== 'live';
        Object.assign(c, { phase: 'live', news, name: news.name, heardAt: performance.now(), heardTime: Date.now() });
        learn(c, news);
        if (Date.now() - keptAt > KEEP_EVERY) keep();
        onNews(c, isFirst); changed();
      },
      onOld() { if (c.phase === 'live') { c.phase = 'updating'; changed(); } },
      onLost() { c.phase = c.news ? 'lost' : 'missing'; changed(); },
      onCut() { c.phase = 'cut'; c.news = null; keep(); if (c.address === HERE) kept.drop('key'); changed(); }
    });
  }
  function hush(address, isQuiet) {
    get(address).isQuiet = isQuiet;
    if (isQuiet) quiet.add(address); else quiet.delete(address);
    kept.set('quiet', [...quiet]); changed();
  }
  function drop(c) { c.line?.end(); all.splice(all.indexOf(c), 1); }

  /// The computer itself knows best where it is; another one's word counts only while it can't be reached, and not for where it left.
  function move(c, at, isItsWord) {
    if (at === c.at || !isItsWord && (c.phase === 'live' || c.left.has(at))) return;
    if (isItsWord) { c.left.add(c.at); c.left.delete(at); }
    c.at = at;
    if (c.address === HERE) kept.set('at', at);
  }
  const which = ({ address, key }) => all.find(c => c.key === key) ?? all.find(c => c.at === address);

  /// What one computer says of itself and the others: a new address, a new one, a new code. Only the one this page came from can say that one is gone.
  function learn(from, { address: at, others }) {
    if (at) move(from, at, true);
    if (!others) return;
    for (const o of others) {
      const c = which(o);
      if (c?.key === o.key) { move(c, o.address, false); if (!c.news) c.name = o.name; continue; }
      if (c?.address === HERE) continue;
      if (c) drop(c);
      add(c?.address ?? o.address, o.key, o.name, o.address);
    }
    if (from.address === HERE) for (const c of [...all]) if (c !== from && !others.some(o => which(o) === c)) drop(c);
    const now = JSON.stringify(all.filter(c => c.address !== HERE).map(({ address, at, key, name }) => ({ address, at, key, name })));
    if (now !== was) { was = now; kept.set('others', JSON.parse(now)); }
  }
  let was = '';

  if (key) add(HERE, key, '', kept.get('at', HERE));
  if (key) for (const { address, at, key: theirs, name } of kept.get('others', [])) if (address !== HERE && theirs !== key) add(address, theirs, name, at);
  return { all, get, hush, keep, press: (address, what, body, more) => { const c = get(address); return press(base(c?.at ?? address), c?.key ?? key, what, body, more); } };
}
