// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// The picture in a notification on Android: how far a pulse is, with its beats as the coloured bar of the page. (A notification has
// no colours of its own to draw with, and an iPhone shows none.)
// Needs: nothing; worker.js loads it. Gives: pictureOf({ state, pct, point, ends, bar: [[weight, fill, 1 where it stopped], ...] }) -> an address for `image`, or undefined.
const INK = { back: '#1a1b1d', words: '#ececec', less: '#a9a9a9', track: 'rgba(255, 255, 255, .18)', run: '#4c8df6', done: '#3fb950', stop: '#f85149' };
const WAITING = { back: '#e9ba47', words: '#1d1500', less: '#3a2c05', track: 'rgba(0, 0, 0, .2)', run: '#1d1500', done: '#1d1500', stop: '#b3261e' };
// (Twice as wide as high is what Android shows whole.)
const WIDE = 1024, HIGH = 512, EDGE = 64, BAR = 40, GAP = 8;

function leftOf(ends) {
  const m = Math.round((ends - Date.now()) / 60000);
  return m < 1 ? 'under 1 min left' : m < 60 ? `${m} min left` : `${Math.floor(m / 60)}h ${m % 60}m left`;
}
self.pictureOf = async pulse => {
  if (!pulse?.bar?.length || !self.OffscreenCanvas) return undefined;
  const ink = pulse.state === 'needs' ? WAITING : INK, canvas = new OffscreenCanvas(WIDE, HIGH), on = canvas.getContext('2d'), room = WIDE - 2 * EDGE;
  on.fillStyle = ink.back; on.fillRect(0, 0, WIDE, HIGH);
  const write = (words, size, weight, color, x, y, align = 'left') => { on.font = `${weight} ${size}px system-ui, Roboto, sans-serif`; on.fillStyle = color; on.textAlign = align; on.fillText(words, x, y); };
  write(`${pulse.pct}%`, 144, 700, ink.words, EDGE - 6, 200);
  write(pulse.state === 'needs' ? 'Needs you' : pulse.ends ? leftOf(pulse.ends) : '', 48, 600, ink.less, WIDE - EDGE, 200, 'right');
  let point = pulse.point ?? '';
  on.font = '400 48px system-ui, Roboto, sans-serif';
  if (on.measureText(point).width > room) { while (point && on.measureText(point + '\u2026').width > room) point = point.slice(0, -1); point = point.trimEnd() + '\u2026'; }
  write(point, 48, 400, ink.words, EDGE, 304);
  const whole = pulse.bar.reduce((sum, [weight]) => sum + weight, 0) || 1, wide = room - GAP * (pulse.bar.length - 1);
  let x = EDGE;
  for (const [weight, fill, isStopped] of pulse.bar) {
    const w = wide * weight / whole;
    on.save(); on.beginPath(); on.roundRect(x, 392, w, BAR, Math.min(BAR, w) / 2); on.clip();
    on.fillStyle = ink.track; on.fillRect(x, 392, w, BAR);
    on.fillStyle = isStopped ? ink.stop : fill >= 1 ? ink.done : ink.run; on.fillRect(x, 392, w * Math.min(1, fill), BAR);
    on.restore(); x += w + GAP;
  }
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:image/png;base64,${btoa(text)}`;
};
