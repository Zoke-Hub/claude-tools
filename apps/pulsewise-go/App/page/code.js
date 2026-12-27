// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The code page: shows the code to scan, sets this computer up for away from home, keeps its name (and with it its address), starts
// PulseWise Live when it is off, and makes a new code. It only works on this computer, with the key that opened it.
// Needs: pieces.js.
import { el, MARK, NAME } from './pieces.js';

const at = id => document.getElementById(id);
at('brand').append(el('svg.mark', { viewBox: '12 36 232 184', 'aria-hidden': 'true' }, el('path', { d: MARK })), el('svg.name', { viewBox: '0 -12 71 16', 'aria-hidden': 'true' }, el('path', { d: NAME })), el('span', 'Go'));
const WHERE = { home: ['M3 10.5 12 3l9 7.5', 'M5 9v11h14V9', 'M10 20v-6h4v6'], anywhere: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M3 12h18', 'M12 3c5 5 5 13 0 18-5-5-5-13 0-18'] };
const [given, wanted] = location.hash.slice(1).split('&');
const here = given || sessionStorage.getItem('here') || '';
sessionStorage.setItem('here', here);
history.replaceState(null, '', location.pathname);
let isSure = false;

/// The code as a picture, from its rows of 0 and 1, with the quiet edge of 4 a camera needs.
function picture(rows) {
  const dark = rows.flatMap((row, y) => [...row.matchAll(/1+/g)].map(run => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('');
  const size = rows.length + 8;
  return `<svg viewBox="-4 -4 ${size} ${size}" shape-rendering="crispEdges"><path d="${dark}"/></svg>`;
}
async function ask(what, how = 'GET', body) {
  const kind = at('byName').checked ? '?name' : at('atHome').checked ? '?home' : '';
  try {
    const answer = await fetch('/code/' + what + kind, { method: how, body, headers: { 'X-Here': here }, cache: 'no-store' });
    if (answer.status === 503) { at('said').textContent = 'PulseWise Live didn\u2019t start. Is it installed on this computer?'; return false; }
    if (!answer.ok) throw new Error(answer.status);
    show(await answer.json());
    return true;
  } catch {
    at('said').textContent = 'PulseWise Go isn\u2019t answering. Open it again from the Start menu or Applications.';
    return false;
  }
}
function show(next) {
  // The computer's name is only of use on the home Wi-Fi.
  at('homeOnly').hidden = !next.canBeAnywhere; at('named').hidden = next.canBeAnywhere && !at('atHome').checked;
  if (at('named').hidden) at('byName').checked = false;
  if (next.version) at('by').textContent = `PulseWise Go ${next.version}, by Zoke`;
  const where = next.isAnywhere ? 'anywhere' : 'home';
  if (at('where').dataset.is !== where) {
    at('where').dataset.is = where;
    at('where').replaceChildren(el('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, WHERE[where].map(d => el('path', { d }))), next.isAnywhere ? 'Works anywhere, also away from home' : 'Works on this computer\u2019s Wi-Fi');
    at('last').textContent = next.isAnywhere ? 'Then turn on notifications in its settings.' : 'Your pulses are there from then on.';
  }
  if (at('qr').dataset.link !== next.link) { at('qr').innerHTML = picture(next.qr); at('qr').dataset.link = next.link; }
  if (at('said').textContent.startsWith('PulseWise Go isn')) at('said').textContent = '';
  away(next.away);
  if (document.activeElement !== at('name')) at('name').value = next.name;
  at('isOn').textContent = next.on ? 'PulseWise Live is on' : 'PulseWise Live is off';
  document.body.classList.toggle('is-off', !next.on);
  at('phones').textContent = !next.on ? 'Your phone shows no pulses now.' : next.phones === 1 ? '1 phone is looking now.' : next.phones ? `${next.phones} phones are looking now.` : 'No phone is looking now.';
  at('switch').hidden = next.on;
}
const STEPS = ['install', 'signin', 'allow', 'open'];
/// How far the set-up is, and what the person has to do for it now. The pages it needs open by themselves.
function away(now) {
  at('away').hidden = !now;
  if (!now) { at('address').hidden = true; return; }
  address(now);
  const { step, link, words, isWindows } = now, i = STEPS.indexOf(step), isBusy = i >= 0, isOn = step === 'on' || step === 'rename';
  at('awayIs').textContent = isOn ? 'On' : isBusy ? 'Setting up' : 'Off'; at('awayIs').classList.toggle('is-on', isOn);
  const says = {
    install: link ? isWindows ? 'Install it from the page that opened.' : 'Download it from the page that opened, install it and open it.' : isWindows ? 'Windows asks for permission: press Yes. Its window can hide behind others; look for a flashing shield in the taskbar.' : '',
    signin: link ? 'Sign in on the page that opened, then press Connect.' : isWindows ? 'Waiting for Tailscale. If nothing happens, open it from the Start menu and sign in.' : 'Waiting for Tailscale. Open it, allow what your Mac asks for, and sign in there.', allow: link ? 'On the page that opened, press Enable Funnel.' : 'One moment\u2026', open: 'This can take a minute.'
  };
  at('awayWords').textContent = isOn ? 'Your phone reaches this computer from anywhere and gets notifications. Your other computers show there too, once they use the same Tailscale account.'
    : step === 'failed' ? words
    : isBusy ? 'Four steps. This page goes on by itself when you are done with each.'
    : 'With it, your phone reaches this computer from anywhere, and can get notifications. It uses Tailscale, a free program with its own terms, on this computer only; the name this computer has there becomes public.';
  at('steps').hidden = !isBusy;
  STEPS.forEach((name, n) => {
    const line = at(name), small = line.querySelector('small');
    line.className = n < i ? 'done' : n === i ? 'now' : '';
    if (small.dataset.link === (n === i ? link : '') && small.dataset.says === (n === i ? says[name] : '')) return;
    small.dataset.link = n === i ? link : ''; small.dataset.says = n === i ? says[name] : '';
    small.replaceChildren(...(n === i ? [says[name], ...(link ? [' ', Object.assign(document.createElement('a'), { href: link, target: '_blank', rel: 'noopener', textContent: 'Open the page again' })] : [])] : []));
  });
  at('awayGo').hidden = isBusy || step === 'rename'; at('awayGo').classList.toggle('main', !isOn); at('awayGo').dataset.to = isOn ? 'home' : 'away';
  if (!isSureHome) at('awayGo').textContent = isOn ? 'Turn it off' : step === 'failed' ? 'Try again' : 'Set it up';
  every = isBusy || step === 'rename' ? 1000 : 3000;
}
/// Its address from anywhere, which has the name in it. A phone that has the page from here follows it to another one.
function address({ step, address, wish, hasPhone, words, waits }) {
  at('address').hidden = !address;
  const isMoving = step === 'rename';
  at('addressIs').textContent = isMoving ? `Changing to ${wish || 'its new name'}\u2026` : address;
  at('addressWords').textContent = isMoving ? 'This takes about a minute.' : step === 'on' && words ? words
    : wish && waits ? `Its name in Tailscale. ${waits}` : wish && hasPhone ? `Its name in Tailscale. Have PulseWise Go open on your phone while it changes to \u201c${wish}\u201d: it follows by itself, with the same icon.` : 'Its name in Tailscale. It follows the name above.';
  at('rename').hidden = !wish || isMoving || !!waits;
}
let every = 3000, isSureHome = false;
function settle() { isSure = false; at('new').classList.remove('sure'); at('new').textContent = 'Make a new code'; }
at('switch').addEventListener('click', () => ask('on', 'POST'));
for (const id of ['byName', 'atHome']) at(id).addEventListener('change', () => ask('state'));
at('new').addEventListener('click', async () => {
  // Phones lose their icon with it, so it asks once more.
  if (!isSure) { isSure = true; at('new').classList.add('sure'); at('new').textContent = 'Cut off old phones?'; setTimeout(settle, 5000); return; }
  settle();
  if (await ask('new', 'POST')) at('said').textContent = 'New code made. Scan it with each phone, and remove the old icon.';
});
at('awayGo').addEventListener('click', async () => {
  const to = at('awayGo').dataset.to;
  // Phones that use the address from anywhere lose it, so it asks once more.
  if (to === 'home' && !isSureHome) { isSureHome = true; at('awayGo').textContent = 'Cut off phones?'; at('awayGo').classList.add('sure'); setTimeout(() => { isSureHome = false; at('awayGo').classList.remove('sure'); ask('state'); }, 5000); return; }
  isSureHome = false; at('awayGo').classList.remove('sure');
  if (await ask(to, 'POST') && to === 'home') at('said').textContent = 'It works on the home Wi-Fi only now. Scan the code again with each phone.';
});
at('rename').addEventListener('click', async () => {
  if (await ask('address', 'POST')) at('said').textContent = 'The address is changing. Your phone shows the same computer all the while.';
});
at('name').addEventListener('change', () => ask('name', 'POST', JSON.stringify({ name: at('name').value })));
at('name').addEventListener('keydown', e => { if (e.key === 'Enter') at('name').blur(); });
(function again() { setTimeout(async () => { if (document.visibilityState === 'visible') await ask('state'); again(); }, every); })();
// PulseWise Live's menu asks for the set-up straight away.
ask('state').then(() => { if (wanted === 'away') { at('away').scrollIntoView({ block: 'center' }); at('awayGo').focus(); } });
