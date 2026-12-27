// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// Brings the data: whole snapshots over one open connection to a computer. It draws nothing. `base` is where that computer is: ''
// for the one the page came from; connect asks for it anew each time (`where(which try)`), as a computer can get another address.
// Gives: connect({ where, key, onNews(snapshot), onOld(), onLost(), onCut() }) -> { end() }, press(base, key, what, body, more).

// The computer says something every 5 s at the least: after this long without a word it counts as lost.
const LOST_AFTER = 8000;
// Phones cut the line in passing (the notification panel, a glance at another app, Wi-Fi to mobile): it is lost only when it hasn't
// come back in this many looks, half a second apart. Counted, not timed, so the time a phone keeps the page asleep doesn't add up.
const LOOKS_BEFORE_LOST = 12;
// What it shows is no longer called live meanwhile, once it is older than this.
const OLD_AFTER = 60000;
const WAITS = [500, 1000, 2000, 3000, 5000];

export async function press(base, key, what, body, more) {
  const answer = await fetch(base + what, { method: 'POST', headers: { 'X-Key': key }, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(8000), ...more });
  if (!answer.ok) throw new Error(`${what}: ${answer.status}`);
  return answer;
}

export function connect({ where, key, onNews, onOld, onLost, onCut }) {
  let current = null, tries = 0, wait = 0, heardAt = 0, isOver = false, looks = 0;

  function dropped() {
    if (heardAt && Date.now() - heardAt > OLD_AFTER) onOld();
    if (looks) return;
    let seen = 0;
    looks = setInterval(() => {
      if (document.visibilityState !== 'visible' || ++seen < LOOKS_BEFORE_LOST) return;
      back(); onLost();
    }, 500);
  }
  function back() { clearInterval(looks); looks = 0; }

  async function open() {
    clearTimeout(wait);
    if (isOver) return;
    current?.abort();
    const mine = current = new AbortController();
    let quiet = 0;
    const base = where(tries);
    const heard = () => { clearTimeout(quiet); quiet = setTimeout(() => mine.abort(), LOST_AFTER); };
    heard();
    try {
      const answer = await fetch(base + 'live?follows', { headers: { 'X-Key': key }, cache: 'no-store', signal: mine.signal });
      // (Its old address may be another computer's now, which doesn't know this key.)
      if (answer.status === 403 && base === where(0)) return cut();
      if (!answer.ok || !answer.body) throw new Error('no feed');
      const reader = answer.body.getReader(), words = new TextDecoder();
      for (let rest = ''; ;) {
        const { done, value } = await reader.read();
        if (done || mine !== current) break;
        const lines = (rest + words.decode(value, { stream: true })).split('\n');
        rest = lines.pop();
        for (const line of lines) {
          const news = JSON.parse(line);
          if (news.cut) return cut();
          heard(); back(); heardAt = Date.now(); tries = 0;
          onNews(news);
        }
      }
    } catch { /* lost: tried again below */ } finally { clearTimeout(quiet); }
    if (mine !== current || isOver) return;
    dropped();
    wait = setTimeout(open, WAITS[Math.min(tries++, WAITS.length - 1)]);
  }
  function cut() { isOver = true; back(); current?.abort(); onCut(); }

  // Phones stop a page in the background: back in front, what it shows is old until the computer says otherwise.
  function wake() {
    if (document.visibilityState !== 'visible' || isOver) return;
    if (Date.now() - heardAt > LOST_AFTER) dropped();
    if (Date.now() - heardAt > 6000) { tries = 0; open(); }
  }
  for (const [on, name] of [[document, 'visibilitychange'], [window, 'pageshow'], [window, 'online']]) on.addEventListener(name, wake);
  open();
  return { end() { isOver = true; back(); clearTimeout(wait); current?.abort(); } };
}
