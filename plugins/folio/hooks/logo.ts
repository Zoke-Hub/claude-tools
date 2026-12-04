// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Folio's mark (images/folio-symbol.svg, on a 256 grid): lines as bars, the
// middle two one strip folded back, in the "done" green of each theme.
const MARK = '<g fill="currentColor"><rect x="32" y="28" width="192" height="32" rx="16"/><rect x="32" y="196" width="192" height="32" rx="16"/></g><path d="M48 100H178A28 28 0 0 1 178 156H48" fill="none" stroke="currentColor" stroke-width="32" stroke-linecap="round"/>'

// The colours on the light theme, then the dark one.
const STYLE =
  '<style>.m{color:#2DA44E}.n{fill:#1f1f1f}.b{fill:#8a8a8a}@media (prefers-color-scheme: dark){.m{color:#3FB950}.n{fill:#ececec}.b{fill:#7d7d7d}}</style>'

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif"

// The lockup in the panel's header (lockup C): the mark, 30 px tall, as tall as
// the two lines beside it, 9 px from them; "Folio" 14 px semibold over "by
// Zoke" 11 px dim. The mark is drawn from its own inked edges (the 256 grid's
// margin left out), and "Folio" starts at the picture's top, so the lockup's
// visible top is the picture's top: level with the mode buttons' top beside it.
// The credit sits beside the name, never in the mark.
const MARK_H = 30
const MARK_W = Math.round((MARK_H * 192) / 200)
const GAP = 9
const TEXT_PX = 50
const WIDTH = MARK_W + GAP + TEXT_PX
// Room under the mark for the descender of "by".
const HEIGHT = MARK_H + 2

export const LOCKUP = {
  width: WIDTH,
  height: HEIGHT,
  source:
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${STYLE}` +
    `<svg class="m" x="0" y="0" width="${MARK_W}" height="${MARK_H}" viewBox="32 28 192 200" preserveAspectRatio="none">${MARK}</svg>` +
    `<text class="n" x="${MARK_W + GAP}" y="10.5" font-family="${FONT}" font-size="14" font-weight="600">Folio</text>` +
    `<text class="b" x="${MARK_W + GAP}" y="28.5" font-family="${FONT}" font-size="11" letter-spacing="0.1">by Zoke</text></svg>`,
}
