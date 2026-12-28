// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// A computer's card slides to either side and shows its buttons there, as a list on a phone does. The sliding itself is the phone's own
// scrolling (style.css, .slide): here is where each one rests, that only one is open, and that a press beside the buttons closes it.
// Needs: nothing. Gives: slides(page) -> { rest(): a new card starts in the middle, close() }.
export function slides(page) {
  const met = new WeakSet(), all = () => [...page.querySelectorAll('.slide')];
  const middle = s => (s.scrollWidth - s.clientWidth) / 2, isOut = s => Math.abs(s.scrollLeft - middle(s)) > 8;
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)');
  const shut = s => s.scrollTo({ left: middle(s), behavior: isCalm.matches ? 'auto' : 'smooth' });
  const close = but => all().forEach(s => { if (s !== but && isOut(s)) shut(s); });

  let held = null;   // (one that slides back by itself must not close the one under the finger)
  page.addEventListener('pointerdown', e => { held = e.target.closest?.('.slide') ?? null; if (held) close(held); });
  page.addEventListener('focusin', e => { const s = e.target.closest?.('.slide'); if (s) close(s); });
  // Before anything else hears of the press.
  document.addEventListener('click', e => {
    if (e.target.closest?.('.side') || !all().some(isOut)) return;
    e.preventDefault(); e.stopPropagation(); close();
  }, true);
  return { close, rest() { for (const s of all()) if (!met.has(s)) { met.add(s); s.scrollLeft = middle(s); } } };
}
