// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Outlines the credit lockup's two words from the fonts beside this file, for hooks/register.tsx (LOCKUP_NAME_D,
// LOCKUP_BY_D): "PulseWise" in Bespoke Sans 800 at 14 px, letter-spacing -0.02em, and "by Zoke" in Hubot Sans 400 at
// 10.5 px, letter-spacing 0.01em, kerned (fontkit's layout). Each path in px, y down, its baseline at y 0 and its pen
// starting at x 0. Prints the paths and the numbers the lockup is laid out by (the fonts' ascent and descent, the top of
// "P" and the bottom of "b"). These are the set's shared sizes: register.tsx scales the whole lockup to 0.85 of them
// (LOCKUP_SCALE, at Zoke's request, 2026-12-05), which scales the outlines exactly, so they stay at these sizes here.
// Run again only if the fonts or sizes change: node outline-lockup.cjs
// fontkit: FONTKIT=<its folder>, or `npm i fontkit` here.
const fontkit = require(process.env.FONTKIT || 'fontkit')
const path = require('path')

const round = d => d.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, n => String(Math.round(Number(n) * 100) / 100))
for (const [file, text, size, spacing] of [
  ['BespokeSans-800.woff2', 'PulseWise', 14, -0.02],
  ['HubotSans-400.woff2', 'by Zoke', 10.5, 0.01],
]) {
  const font = fontkit.openSync(path.join(__dirname, file))
  const s = size / font.unitsPerEm
  const run = font.layout(text)
  let x = 0
  let d = ''
  run.glyphs.forEach((glyph, i) => {
    const at = run.positions[i]
    d += glyph.path.transform(s, 0, 0, -s, (x + at.xOffset) * s, -at.yOffset * s).toSVG()
    x += at.xAdvance + spacing * font.unitsPerEm
  })
  const first = run.glyphs[0].bbox
  console.log(JSON.stringify({ file, size, ascent: font.ascent * s, descent: -font.descent * s, firstTop: first.maxY * s, firstBottom: -first.minY * s, width: x * s, d: round(d) }))
}
