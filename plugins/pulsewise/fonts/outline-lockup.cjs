// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Outlines the credit lockup's two words from their fonts (Hubot Sans is beside this file), for hooks/band-parts.tsx (LOCKUP_NAME_D,
// LOCKUP_BY_D): "PulseWise" in Bespoke Sans 800 at 14 px, letter-spacing -0.02em, and "by Zoke" in Hubot Sans 400 at
// 10.5 px, letter-spacing 0.01em, kerned (fontkit's layout). Each path in px, y down, its baseline at y 0 and its pen
// starting at x 0. Prints the paths and the numbers the lockup is laid out by (the fonts' ascent and descent, the top of
// "P" and the bottom of "b"). These are the set's shared sizes: band-parts.tsx scales the whole lockup to 0.85 of them
// (LOCKUP_SCALE, at Zoke's request, 2026-12-05), which scales the outlines exactly, so they stay at these sizes here.
// Run again only if the fonts or sizes change: node outline-lockup.cjs
// Bespoke Sans may be used but not passed on, so its file never ships: get it from fontshare.com and give it as BESPOKE=<file>.
// fontkit: FONTKIT=<its folder>, or `npm i fontkit` here.
const path = require('path')

// A path made light for the band (2026-12-05: the full-precision outlines made every click slow, as the app turns the
// band's pictures into images again on each one): every point on a 0.1 px grid (a twentieth of a pixel off at the
// band's size), relative commands (l, h, v, q, c, m), a command letter only where it changes, and the shortest number
// forms (.3, -.3). It never drifts: each point is placed on the grid first, so the relative steps add up exactly.
function compact(d) {
  const tokens = d.match(/[MLHVQCZmlhvqcz]|-?\d*\.?\d+(?:e-?\d+)?/g) || []
  const tenth = n => Math.round(Number(n) * 10)
  const num = t => {
    const v = (t / 10).toFixed(1).replace(/\.0$/, '')
    return v.replace(/^(-?)0\./, '$1.')
  }
  let out = ''
  let last = '' // the command the numbers just written belong to
  let lastNum = '' // the number just written ('' right after a letter)
  // A gap only where the two numbers would run together: none before a minus, none before ".5" after a number
  // that already has its point.
  const put = n => {
    const gap = lastNum && !n.startsWith('-') && !(n.startsWith('.') && lastNum.includes('.'))
    out += (gap ? ' ' : '') + n
    lastNum = n
  }
  const emit = (cmd, nums) => {
    if (cmd !== last) {
      out += cmd
      lastNum = ''
    }
    nums.map(num).forEach(put)
    // Pairs after an m with no letter of their own are l.
    last = cmd === 'm' ? 'l' : cmd
  }
  let i = 0
  let [x, y, sx, sy] = [0, 0, 0, 0]
  while (i < tokens.length) {
    const c = tokens[i++]
    const take = k => tokens.slice(i, (i += k)).map(tenth)
    if (c === 'Z' || c === 'z') {
      out += 'z'
      last = 'z'
      lastNum = ''
      ;[x, y] = [sx, sy]
    } else if (c === 'M') {
      const [ax, ay] = take(2)
      emit('m', [ax - x, ay - y])
      ;[x, y, sx, sy] = [ax, ay, ax, ay]
    } else if (c === 'L') {
      const [ax, ay] = take(2)
      if (ay === y) emit('h', [ax - x])
      else if (ax === x) emit('v', [ay - y])
      else emit('l', [ax - x, ay - y])
      ;[x, y] = [ax, ay]
    } else if (c === 'Q') {
      const [qx, qy, ax, ay] = take(4)
      emit('q', [qx - x, qy - y, ax - x, ay - y])
      ;[x, y] = [ax, ay]
    } else if (c === 'C') {
      const [c1x, c1y, c2x, c2y, ax, ay] = take(6)
      emit('c', [c1x - x, c1y - y, c2x - x, c2y - y, ax - x, ay - y])
      ;[x, y] = [ax, ay]
    } else throw new Error(`outline-lockup: a path command it doesn't handle: ${c}`)
  }
  return out
}
module.exports = { compact }
if (require.main !== module) return
const fontkit = require(process.env.FONTKIT || 'fontkit')

const round = d => d.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, n => String(Math.round(Number(n) * 100) / 100))
for (const [file, text, size, spacing] of [
  [process.env.BESPOKE || 'BespokeSans-800.woff2', 'PulseWise', 14, -0.02],
  ['HubotSans-400.woff2', 'by Zoke', 10.5, 0.01],
]) {
  const font = fontkit.openSync(path.resolve(__dirname, file))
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
  console.log(JSON.stringify({ file, size, ascent: font.ascent * s, descent: -font.descent * s, firstTop: first.maxY * s, firstBottom: -first.minY * s, width: x * s, d: compact(round(d)) }))
}
