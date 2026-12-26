// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Folio's mark (images/folio-symbol.svg, on a 256 grid): lines as bars, the
// middle two one strip folded back, in the "done" green of each theme.
const MARK = '<g fill="currentColor"><rect x="32" y="28" width="192" height="32" rx="16"/><rect x="32" y="196" width="192" height="32" rx="16"/></g><path d="M48 100H178A28 28 0 0 1 178 156H48" fill="none" stroke="currentColor" stroke-width="32" stroke-linecap="round"/>'

// The colours on the light theme, then the dark one: the mark, the name (main
// text) and "by Zoke" (muted text).
const STYLE =
  '<style>.m{color:#2DA44E}.n{fill:#1f1f1f}.b{fill:#8a8a8a}@media (prefers-color-scheme: dark){.m{color:#3FB950}.n{fill:#ececec}.b{fill:#7d7d7d}}</style>'

// The two words as outlines, so they look the same on every computer: "Folio"
// in Bespoke Sans 800 at 14 px (letter-spacing -0.02em), "by Zoke" in Hubot
// Sans 400 at 10.5 px (letter-spacing 0.01em), laid out with their kerning.
// Hubot Sans is in images/fonts with its licence; Bespoke Sans may be used but
// not passed on, so its file never ships (fontshare.com has it). In px, from
// the left of the line at its baseline, y down.
const NAME = 'M6.96-3.68L3.85-3.68L3.85 0L0.91 0L0.91-9.8L7.24-9.8L7.1-7.49L3.85-7.49L3.85-5.85L6.96-5.85ZM14.83-0.9Q14.83-0.9 14.28-0.36Q13.73 0.17 11.93 0.17Q10.12 0.17 9.03-0.9Q7.94-1.96 7.94-3.71Q7.94-5.46 9.03-6.52Q10.12-7.59 11.93-7.59Q13.73-7.59 14.83-6.52Q15.92-5.46 15.92-3.71Q15.92-1.96 14.83-0.9ZM10.84-3.71Q10.84-3.71 10.84-2.86Q10.84-2 11.93-2Q13.02-2 13.02-3.71Q13.02-5.42 11.93-5.42Q10.84-5.42 10.84-3.71ZM19.91 0L17.04 0L17.04-10.12L19.91-10.67ZM22.93-7.92Q22.27-7.92 21.81-8.35Q21.35-8.78 21.35-9.39Q21.35-10.01 21.81-10.44Q22.27-10.86 22.93-10.86Q23.58-10.86 24.03-10.44Q24.49-10.01 24.49-9.39Q24.49-8.78 24.03-8.35Q23.58-7.92 22.93-7.92ZM24.32 0L21.45 0L21.45-7.04L24.32-7.59ZM32.33-0.9Q32.33-0.9 31.78-0.36Q31.23 0.17 29.43 0.17Q27.62 0.17 26.53-0.9Q25.44-1.96 25.44-3.71Q25.44-5.46 26.53-6.52Q27.62-7.59 29.43-7.59Q31.23-7.59 32.33-6.52Q33.42-5.46 33.42-3.71Q33.42-1.96 32.33-0.9ZM28.34-3.71Q28.34-3.71 28.34-2.86Q28.34-2 29.43-2Q30.52-2 30.52-3.71Q30.52-5.42 29.43-5.42Q28.34-5.42 28.34-3.71Z'
const BY = 'M3.44 0.09Q4.16 0.09 4.68-0.21Q5.2-0.51 5.49-1.06Q5.78-1.61 5.78-2.34L5.78-3.18Q5.78-3.91 5.49-4.45Q5.2-5 4.68-5.3Q4.16-5.61 3.44-5.61Q2.82-5.61 2.33-5.35Q1.83-5.09 1.58-4.63L1.52-4.63L1.52-7.65L0.6-7.65L0.6 0L1.46 0L1.52-0.87L1.58-0.87Q1.83-0.42 2.33-0.16Q2.82 0.09 3.44 0.09ZM3.16-0.65Q2.59-0.65 2.16-0.93Q1.73-1.22 1.52-1.71L1.52-3.8Q1.73-4.31 2.16-4.58Q2.59-4.86 3.16-4.86Q3.91-4.86 4.36-4.46Q4.81-4.05 4.81-3.34L4.81-2.16Q4.81-1.46 4.36-1.06Q3.91-0.65 3.16-0.65ZM6.49 1.75L8.6 1.75Q8.97 1.75 9.19 1.56Q9.42 1.38 9.42 0.99L9.42-0.5L11.77-5.51L10.77-5.51L9.2-1.94L9-1.42L8.93-1.42L8.72-1.94L7.14-5.51L6.15-5.51L8.48-0.51L8.48 0.95L6.49 0.95ZM14.46 0L20.56 0L20.56-0.83L15.68-0.83L20.43-6.87L20.43-7.65L14.64-7.65L14.64-6.82L19.23-6.82L14.46-0.8ZM23.75 0.09Q24.57 0.09 25.17-0.21Q25.77-0.51 26.09-1.08Q26.42-1.65 26.42-2.41L26.42-3.11Q26.42-3.87 26.09-4.43Q25.77-4.99 25.17-5.3Q24.57-5.61 23.75-5.61Q22.93-5.61 22.33-5.3Q21.74-4.99 21.4-4.43Q21.07-3.87 21.07-3.11L21.07-2.41Q21.07-1.65 21.4-1.08Q21.74-0.51 22.33-0.21Q22.93 0.09 23.75 0.09ZM23.75-0.65Q22.96-0.65 22.5-1.07Q22.04-1.48 22.04-2.15L22.04-3.36Q22.04-4.04 22.5-4.45Q22.96-4.86 23.75-4.86Q24.53-4.86 24.99-4.45Q25.45-4.04 25.45-3.36L25.45-2.15Q25.45-1.48 24.99-1.07Q24.53-0.65 23.75-0.65ZM27.51 0L28.43 0L28.43-1.68L29.63-2.79L31.53 0L32.63 0L30.28-3.34L32.59-5.51L31.43-5.51L28.43-2.66L28.43-7.65L27.51-7.65ZM35.57 0.09Q36.23 0.09 36.76-0.11Q37.3-0.31 37.64-0.7Q37.99-1.08 38.07-1.63L37.15-1.63Q37.04-1.18 36.63-0.91Q36.23-0.65 35.57-0.65Q34.79-0.65 34.32-1.07Q33.86-1.48 33.86-2.15L33.86-2.51L38.13-2.51L38.13-3.14Q38.13-3.9 37.82-4.45Q37.51-5 36.93-5.3Q36.36-5.61 35.57-5.61Q34.77-5.61 34.16-5.3Q33.56-5 33.23-4.44Q32.9-3.87 32.9-3.11L32.9-2.41Q32.9-1.65 33.23-1.08Q33.56-0.51 34.16-0.21Q34.77 0.09 35.57 0.09ZM33.86-3.36Q33.86-4.04 34.32-4.45Q34.79-4.86 35.57-4.86Q36.31-4.86 36.74-4.47Q37.18-4.08 37.18-3.41L37.18-3.2L33.86-3.2Z'

// The tool lockup: the name over "by Zoke", left-aligned, their line boxes
// (16 px and 12 px) stacked with no gap; in those boxes the baselines fall at
// 12.97 and 26.04 px (the fonts' ascent 0.98 and 1.09 em, descent 0.27 and 0.32
// em), and the name's capitals are 0.7 em tall. The picture starts 3 px down
// the name's line box, just above the capitals, so the lockup's visible top
// is the picture's top: level with the mode buttons' top beside it.
const TOP = 3
const NAME_BASE = 12.97 - TOP
const CAP_TOP = NAME_BASE - 9.8
const BY_BASE = 26.04 - TOP
// The mark is solid and wide, so it is 88% of the height from the capitals'
// top to the baseline of "by", centred on it; drawn from its own inked edges
// (the 256 grid's margin left out), 192 by 200.
const MARK_H = 0.88 * (BY_BASE - CAP_TOP)
const MARK_W = (MARK_H * 192) / 200
const MARK_Y = (CAP_TOP + BY_BASE - MARK_H) / 2
// 8 px from the mark's ink to the name's ink ("F" starts 0.91 px into its line).
const TEXT_X = MARK_W + 8 - 0.91
const WIDTH = Math.ceil(TEXT_X + 38.5)
// Down to the bottom of the "by" line box, which holds the descender of "y".
const HEIGHT = 28 - TOP
const r = (n: number) => Math.round(n * 100) / 100

export const LOCKUP = {
  width: WIDTH,
  height: HEIGHT,
  source:
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${STYLE}` +
    `<svg class="m" x="0" y="${r(MARK_Y)}" width="${r(MARK_W)}" height="${r(MARK_H)}" viewBox="32 28 192 200" preserveAspectRatio="none">${MARK}</svg>` +
    `<path class="n" transform="translate(${r(TEXT_X)} ${r(NAME_BASE)})" d="${NAME}"/>` +
    `<path class="b" transform="translate(${r(TEXT_X)} ${r(BY_BASE)})" d="${BY}"/></svg>`,
}
