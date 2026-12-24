// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the desktop band's pictures (SVG): the pulse, the readout, the close-up, the tracks, other chats, the Done list, and their sizes.
// Needs: band-segments, band-tracks, model, points.
// Gives: mainPicture, headerPicture, detailPicture, miniBarsPicture, otherChatsPicture, donePicture, placeSegments, the px sizes.

import type { LogEntry, Model, Point, SideChat, SubTask } from '../types'

import { shares, stepSegs, taskSeg } from './band-segments'
import { CAPTION_H } from './band-tracks'
import type { Lane } from './band-tracks'
import { esc, sourceOf } from './model'
import type { Seg } from './model'
import { isSubDone, mainRight, subForm, subMinAverage, subValue, subViewFraction, subViews, subWeight } from './points'
import type { SubView } from './points'

/** The terminal's bar: block characters, one run per segment. */
export function barText(segs: Seg[], room: number): { text: string; color: string }[] {
  const share = shares(segs)
  const runs: { text: string; color: string }[] = []
  segs.forEach((s, i) => {
    const n = Math.max(1, Math.round((share[i] ?? 0) * room) - 1)
    const filled = Math.round(n * Math.min(1, s.fill))
    const color = s.state === 'failed' ? 'error' : s.state === 'done' && s.fill >= 1 ? 'success' : 'suggestion'
    runs.push({ text: '█'.repeat(filled), color })
    runs.push({ text: (s.stripe ? '▒' : '░').repeat(n - filled), color: 'inactive' })
    if (i < segs.length - 1) runs.push({ text: ' ', color: 'inactive' })
  })
  return runs
}

// The desktop's column width in px (a ruler measured 85 columns at about 750 px).
export const PX_PER_COLUMN = 8.8
const GAP = 4
// The app's rows are about 20 px tall (measured on a screenshot: an area 40 px down at 18 px a row landed 5 px low);
// the click windows are cut in rows.
export const ROW_PX = 20
// The pulse's beats: how far down their picture they are drawn, and how tall. The drawing and the click windows both
// read these, so the two can't drift apart.
export const MAIN_BAR_TOP = 1
const MAIN_BAR_H = 10
// The beats' height in rows: the segments' click windows are cut to it.
export const BAR_ROWS = MAIN_BAR_H / ROW_PX
// A corner button (the readout's ×, the band's chevron) is centred in a square this big, its centre this far down its
// row's picture.
export const CORNER_SIZE = 18
export const CORNER_CENTER_Y = 11
// Corner buttons sit this many whole columns in from the band's right edge, which the app can cut a few px into: the
// button's highlight shows whole. Their icon is drawn at the centre of that square (CORNER_MID px in from the edge).
export const CORNER_INSET = 1
const CORNER_MID = CORNER_INSET * PX_PER_COLUMN + CORNER_SIZE / 2
// The readout's % stands this far left of the ×'s click square.
const PCT_GAP = 12
// How far down its picture a close-up's bar sits, under the hairline.
export const DETAIL_TOP = 10
// The pictures' text font. No embedded font (2026-12-05): the desktop draws a picture whose style embeds a font as a
// data URL as nothing at all (only its alt text shows), so the text is set in the system fonts for now.
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif"

const SVG_STYLE = [
  '<style>',
  `text{font-family:${FONT}}`,
  '.track{fill:rgba(255,255,255,0.16)}.run{fill:#4C8DF6}.done{fill:#3FB950}.fail{fill:#F85149}.warn{fill:#E3B341}',
  '.t1{fill:#ECECEC}.t2{fill:#A9A9A9}.t3{fill:#8C8C8C}.edge{fill:none;stroke:rgba(255,255,255,0.6);stroke-width:1.5}',
  '.chev{fill:none;stroke:#A9A9A9;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
  '@media (prefers-color-scheme: light){.track{fill:rgba(0,0,0,0.12)}.run{fill:#2F6FE4}.done{fill:#2DA44E}.fail{fill:#CF222E}.warn{fill:#9A6700}',
  '.t1{fill:#1F1F1F}.t2{fill:#5C5C5C}.t3{fill:#8A8A8A}.edge{stroke:rgba(0,0,0,0.45)}.chev{stroke:#5C5C5C}}',
  '</style>',
].join('')

/** A width in px as the app's columns (it takes fractional columns, but only whole percentages). */
export const toColumns = (px: number) => Math.max(0, Math.round((px / PX_PER_COLUMN) * 100) / 100)

/** A percentage of the picture's width, so it fills whatever width the desktop gives it. */
const pc = (px: number, width: number) => `${((px / width) * 100).toFixed(3)}%`

export const svgDoc = (height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="${height}">${SVG_STYLE}${body}</svg>`

// How far in from the picture's left edge a bar starts: the app's renderer leaves stray pixels beside a rounded corner
// lying on that edge, and only there.
const EDGE_INSET = 1

/** Where each segment sits, in px of the estimated width: shares, 4 px gaps, room kept on the right. */
export function placeSegments(share: number[], width: number, right: number): { x: number; w: number }[] {
  const usable = Math.max(10, width - EDGE_INSET - right - GAP * Math.max(0, share.length - 1))
  // Edges move in steps of 4 px, not every redraw: a box that shifts under a resting pointer confuses the app's hover.
  const STEP = 4
  let x = EDGE_INSET
  return share.map((part, i) => {
    const isLast = i === share.length - 1
    const w = isLast ? Math.max(3, EDGE_INSET + usable + GAP * i - x) : Math.max(STEP, Math.round((usable * part) / STEP) * STEP)
    const at = x
    x += w + GAP
    return { x: at, w }
  })
}

const fillClass = (s: Seg) => (s.state === 'failed' ? 'fail' : s.state === 'done' && s.fill >= 1 ? 'done' : 'run')

/**
 * The block that moves along a bar while work runs uncounted: 30% of the segment, from just behind the fill to off its
 * right end. It is animated as the part of it inside the segment, so it keeps rounded ends there with nothing to cut it.
 */
function stripeMarkup(spot: { x: number; w: number }, width: number, fill: number, y: number, h: number): string {
  const from = fill * 100 - 30
  const travel = 100 - from
  // Where the block is wholly in, and where it starts to leave: between these the inside part only moves.
  const times = [0, -from / travel, (70 - from) / travel, 1].map(t => Math.min(1, Math.max(0, t))).sort((a, b) => a - b)
  const inside = times.map(t => {
    const left = Math.max(0, from + travel * t)
    return { left, wide: Math.max(0, Math.min(100, from + travel * t + 30) - left) }
  })
  const moves = (attribute: string, values: number[]) =>
    `<animate attributeName="${attribute}" values="${values.map(v => `${((v / 100) * (spot.w / width) * 100 + (attribute === 'x' ? (spot.x / width) * 100 : 0)).toFixed(3)}%`).join(';')}" keyTimes="${times.map(t => t.toFixed(4)).join(';')}" dur="1.6s" repeatCount="indefinite"/>`
  return `<rect class="run" opacity="0.5" y="${y}" width="0" height="${h}" rx="3">${moves('x', inside.map(p => p.left))}${moves('width', inside.map(p => p.wide))}</rect>`
}

/**
 * One bar's segments: track, fill, a moving block while work runs uncounted, an outline on the open one. The rounded
 * ends are drawn as rounded rects, with nothing cut out by a rounded clip path. A part fill is held in by a nested
 * picture's straight edge.
 */
function barMarkup(segs: Seg[], spots: { x: number; w: number }[], width: number, y: number, h: number, open: string | null, id: string): string {
  return segs
    .map((s, i) => {
      const spot = spots[i] ?? { x: 0, w: 0 }
      const fill = Math.min(1, Math.max(0, s.fill))
      const at = `x="${pc(spot.x, width)}" y="${y}"`
      const whole = `${at} width="${pc(spot.w, width)}" height="${h}" rx="3"`
      // A part fill is the whole rounded segment seen through a window as wide as the fill: round left end, flat right.
      const done =
        fill <= 0
          ? ''
          : fill >= 1
            ? `<rect class="${fillClass(s)}" ${whole}/>`
            : `<svg ${at} width="${pc(spot.w * fill, width)}" height="${h}"><rect class="${fillClass(s)}" width="${(100 / fill).toFixed(3)}%" height="${h}" rx="3"/></svg>`
      const stripe = s.stripe ? stripeMarkup(spot, width, fill, y, h) : ''
      return [
        `<rect id="${id}${i}" ${whole} class="track"/>`,
        done,
        stripe,
        s.key === open ? `<rect class="edge" x="${pc(spot.x + 0.75, width)}" y="${y + 0.75}" width="${pc(spot.w - 1.5, width)}" height="${h - 1.5}" rx="3"/>` : '',
      ].join('')
    })
    .join('')
}

/** A label cut to the room it has (about 6 px a character at 11 px). */
export const fitLabel = (text: string, px: number, charPx = 6.1) => {
  const room = Math.floor(px / charPx)
  return room >= text.length ? text : room >= 3 ? `${text.slice(0, room - 1)}…` : ''
}

/** A main-bar segment's label: its full text (for the hover box), and as much of it as fits in w px. */
export function mainLabel(s: Seg, w: number): { full: string; text: string } {
  const number = s.key.startsWith('p:') ? `${Number(s.key.slice(2)) + 1}.` : ''
  const full = `${number ? `${number} ` : ''}${s.name}${s.badge ? ` · ${s.badge}` : ''}`
  // As much of the number and name as fits ("5. Posted…"); the number alone ("5.") where no more of the name does;
  // nothing where not even the number fits. The hover box shows the rest.
  const cut = fitLabel(full, w)
  const isMoreThanNumber = cut === full || cut.length - 1 > (number ? number.length + 1 : 0)
  return { full, text: isMoreThanNumber ? cut : number && number.length * 6.1 <= w ? number : '' }
}

// The space kept between one beat's label and the next, in px.
const LABEL_GAP = 8

/**
 * Every beat's label under the pulse. Each starts under its own beat's left edge, and runs on past the beat's end only
 * where no other label is shown: up to the next shown label's start, less LABEL_GAP, cut there with "…" (or the number
 * alone). The lead beat's label (the opened one, else the first running one) comes first and is whole, cut only at the
 * pulse's right room; the labels of the beats it runs over are left out. A beat too narrow for anything shows none, so
 * the label before it runs on over it. Each with its full text, for the hover box.
 */
export function mainLabels(segs: Seg[], spots: { x: number; w: number }[], width: number, right: string, open: string | null = null): { x: number; full: string; text: string }[] {
  const roomEnd = width - pulseRightRoom(right)
  const at = (i: number) => spots[i] ?? { x: 0, w: 0 }
  const leadKey = open ?? segs.find(s => s.state === 'running')?.key ?? null
  const lead = segs.findIndex(s => s.key === leadKey)
  const laid = segs.map((s, i) => ({ x: at(i).x, full: mainLabel(s, 0).full, text: '' }))
  const leadLaid = laid[lead]
  if (leadLaid) leadLaid.text = mainLabel(segs[lead]!, roomEnd - leadLaid.x).text
  const leadEnd = leadLaid?.text ? leadLaid.x + leadLaid.text.length * 6.1 + LABEL_GAP : -Infinity
  // Right to left: each label's room ends where the next shown one starts.
  let nextStart = roomEnd + LABEL_GAP
  for (let i = segs.length - 1; i >= 0; i--) {
    const one = laid[i]!
    if (i === lead) {
      if (one.text) nextStart = one.x
      continue
    }
    // Under the lead's label: left out (its hover box stays).
    if (i > lead && one.x < leadEnd) continue
    one.text = mainLabel(segs[i]!, nextStart - LABEL_GAP - one.x).text
    if (one.text) nextStart = one.x
  }
  return laid
}

/** The pulse, with each beat's number and name under it (cut to fit); the opened one brighter. */
export function mainPicture(segs: Seg[], share: number[], open: string | null, width: number, right = ''): { source: string; height: number } {
  const spots = placeSegments(share, width, pulseRightRoom(right))
  const laid = mainLabels(segs, spots, width, right, open)
  const labels = segs
    .map((s, i) => {
      const { x, text } = laid[i] ?? { x: 0, text: '' }
      const isBright = s.key === open
      return text ? `<text class="${isBright ? 't1' : 't3'}" x="${pc(x, width)}" y="25" font-size="11"${isBright ? ' font-weight="500"' : ''}>${esc(text)}</text>` : ''
    })
    .join('')
  // With nothing opened, the whole list's % (bright) and time left (dimmer) sit at the pulse's right end.
  const value = right ? `<text x="100%" y="10" text-anchor="end" font-size="12.5">${pctMarkup(right)}</text>` : ''
  return { source: svgDoc(30, barMarkup(segs, spots, width, MAIN_BAR_TOP, MAIN_BAR_H, open, 'm') + labels + value), height: 30 }
}

/** A "% · time left" text as two tspans: the % bright, what follows its first " · " dimmer (the pulse, the readout). */
function pctMarkup(text: string): string {
  const [pct = '', ...rest] = text.split(' · ')
  const after = rest.length ? ` · ${rest.join(' · ')}` : ''
  return `<tspan class="t1" font-weight="500">${esc(pct)}</tspan><tspan class="t2">${esc(after)}</tspan>`
}

/** Room in px the pulse keeps on its right for the list's % and time left (12.5 px, about 7 px a character). */
export const pulseRightRoom = (right: string) => (right ? Math.ceil(right.length * 7) + 16 : 0)

/**
 * A "title: what" line as the readout and the now line draw it, cut to `room` px: the title (`titlePx` a character),
 * then " · what" (`whatPx` a character) only when the whole title fits.
 */
function splitFit(line: string, room: number, titlePx: number, whatPx: number): [string, string] {
  const cut = line.indexOf(': ')
  const title = cut > 0 ? line.slice(0, cut) : line
  const what = cut > 0 ? ` · ${line.slice(cut + 2)}` : ''
  const shownTitle = fitLabel(title, room, titlePx)
  return [shownTitle, shownTitle === title ? fitLabel(what, room - title.length * titlePx, whatPx) : '']
}

/**
 * The readout, shown while a beat is open: that beat's number and name (bright), its status (dimmer), its own % and a
 * close mark at the right end.
 */
export function headerPicture(line: string, pct: string, width: number): { source: string; height: number } {
  // The % keeps a clear gap from the ×'s click square (its highlight), not only from the × itself.
  const closeW = CORNER_MID + CORNER_SIZE / 2 + PCT_GAP
  const room = width - Math.ceil(pct.length * 7) - 12 - closeW
  const [shownTitle, shownWhat] = splitFit(line, room, 7.2, 6.6)
  const body = [
    `<text x="0" y="15" font-size="13"><tspan class="t1" font-weight="500">${esc(shownTitle)}</tspan><tspan class="t2">${esc(shownWhat)}</tspan></text>`,
    // The % bright, its time left dimmer, as at the pulse's right end.
    `<text x="${pc(width - closeW, width)}" y="15" text-anchor="end" font-size="13">${pctMarkup(pct)}</text>`,
    `<text class="t3" x="${pc(width - CORNER_MID, width)}" y="16" text-anchor="middle" font-size="14">×</text>`,
  ].join('')
  return { source: svgDoc(22, body), height: 22 }
}

/** A beat's close-up: its own bar and a label with each part's status (its name, % and close mark are in the readout). */
export function detailPicture(segs: Seg[], width: number): { source: string; height: number } {
  const spots = placeSegments(shares(segs), width, 0)
  const labels = segs
    .map((s, i) => {
      const spot = spots[i] ?? { x: 0, w: 0 }
      const text = fitLabel(`${s.name} · ${s.status}`, spot.w)
      return text ? `<text class="t3" x="${pc(spot.x, width)}" y="${DETAIL_TOP + 23}" font-size="11">${esc(text)}</text>` : ''
    })
    .join('')
  const body = [
    `<rect class="track" x="0" y="0" width="100%" height="1" opacity="0.6"/>`,
    barMarkup(segs, spots, width, DETAIL_TOP, 8, null, 'd'),
  ].join('') + labels
  return { source: svgDoc(DETAIL_TOP + 29, body), height: DETAIL_TOP + 29 }
}

// A row of small bars (the tracks, the other chats): its height, how far down it the bar is drawn, and the bar's
// height. The drawing and the click strips both read these, so the two can't drift apart.
export const LANE_ROW = 50
export const LANE_BAR_TOP = 19
export const LANE_BAR = 5

/** A job row's value on the right: its % (or time) bright while it runs, what follows it dimmer. */
function rightMarkup(row: Lane, top: number, x = '100%'): string {
  const [first = '', ...rest] = row.right.split(' · ')
  const cls = row.isAlert ? 'warn' : row.isBusy ? 't1' : 't3'
  const after = rest.length ? `<tspan class="${row.isAlert ? 'warn' : 't2'}"> · ${esc(rest.join(' · '))}</tspan>` : ''
  return `<text x="${x}" y="${top + 13}" text-anchor="end" font-size="12.5"><tspan class="${cls}">${esc(first)}</tspan>${after}</text>`
}

// The chevron in the band's top-right corner (a corner button, CORNER_SIZE as the readout's ×): its centre level with
// its row's text (the heading's, as the ×; the folded row's, a little higher), and the room the row's text leaves it.
export const FOLDED_CHEVRON_Y = 9
const CHEVRON_ROOM = CORNER_MID + CORNER_SIZE / 2 + 8

/**
 * The chevron, drawn at the right end of the band's first row (a drawn icon, not text): pointing down to fold the band
 * to one row, up to bring the whole band back. Anchored to the picture's right edge (x 100%) and drawn leftward from it,
 * CORNER_MID in, so the app's own edge never cuts it whatever width it gives the band; it sits at the centre of its
 * click area (right: CORNER_INSET), so the button's highlight is even round it.
 */
function chevronMarkup(isUp: boolean, centerY: number): string {
  const [top, bottom] = [CORNER_SIZE / 2 - 1.75, CORNER_SIZE / 2 + 1.75]
  const [left, mid, right] = [-CORNER_MID - 3.5, -CORNER_MID, -CORNER_MID + 3.5].map(x => Math.round(x * 100) / 100)
  const path = isUp ? `M${left} ${bottom} L${mid} ${top} L${right} ${bottom}` : `M${left} ${top} L${mid} ${bottom} L${right} ${top}`
  return `<svg x="100%" y="${centerY - CORNER_SIZE / 2}" width="1" height="${CORNER_SIZE}" overflow="visible"><path class="chev" d="${path}"/></svg>`
}

/**
 * The band folded down: this chat's pulse as one row, the way another chat's shows under "Other pulses" (its title,
 * its % and time left, a thin bar of its points, and what runs now): that row's own drawing, with the chevron's room
 * kept on its right and the chevron, pointing up, in it.
 */
export const foldedPicture = (row: Lane, width: number) =>
  miniBarsPicture([row], width, 'f', '', { rightRoom: CHEVRON_ROOM, extra: chevronMarkup(true, FOLDED_CHEVRON_Y) })

/**
 * Rows of small bars: a title and its % or time, a thin bar of its own parts, and one line of what runs. `indent` sets
 * the title in from the left; `rightRoom` keeps room right of the % (the folded band's chevron), and `extra` is drawn
 * over the rows.
 */
export function miniBarsPicture(rows: Lane[], width: number, id: string, caption = '', at: { indent?: number; rightRoom?: number; extra?: string } = {}): { source: string; height: number } {
  const { indent = 0, rightRoom = 0, extra = '' } = at
  const offset = caption ? CAPTION_H : 0
  const head = caption ? `<text class="t3" x="0" y="12" font-size="11.5">${esc(fitLabel(caption, width, 6.1))}</text>` : ''
  const body = rows
    .map((row, n) => {
      const top = offset + n * LANE_ROW
      const spots = placeSegments(shares(row.segs), width, 0)
      return [
        `<text x="${indent}" y="${top + 13}" font-size="12.5"><tspan class="t1">${esc(fitLabel(row.title, width - 40 - rightRoom - row.right.length * 7 - (row.kind ? 50 : 0), 6.8))}</tspan>${row.kind ? `<tspan class="t3"> · ${esc(row.kind)}</tspan>` : ''}</text>`,
        rightMarkup(row, top, rightRoom ? pc(width - rightRoom, width) : '100%'),
        row.segs.length ? barMarkup(row.segs, spots, width, top + LANE_BAR_TOP, LANE_BAR, null, `${id}${n}-`) : '',
        row.line ? `<text class="${row.isAlert ? 'warn' : 't3'}" x="0" y="${top + 40}" font-size="11">${esc(fitLabel(row.line, width, 6.1))}</text>` : '',
      ].join('')
    })
    .join('')
  const height = offset + rows.length * LANE_ROW - 4
  return { source: svgDoc(height, head + body + extra), height }
}

/** A point's sub-tasks as the segments of its bar, each sized by its pieces. */
function subSegs(p: Point, index: number): Seg[] {
  return (p.subs ?? []).map((s, j) => ({
    key: `u:${index}:${j}`,
    name: s.name,
    weight: Math.max(1, s.total),
    fill: s.total > 0 ? Math.min(1, s.done / s.total) : isSubDone(s) ? 1 : 0,
    state: isSubDone(s) ? 'done' : s.done > 0 ? 'running' : 'pending',
    stripe: false,
    status: subValue(s),
  }))
}

/**
 * An opened beat's close-up with sub-tasks: Claude's own part gives way to them. A sub-task a job fills is a moving
 * segment of the bar, named as it was listed and filled by its job; Claude's own sub-tasks join the bar when they are
 * drawn as one (subForm), else they are the list under it. They share Claude's part of the bar by their shares (subWeight). Work
 * that no sub-task names keeps its own segments.
 */
export function closeUpSegs(m: Model, segs: Seg[], index: number, now: number): Seg[] {
  const p = m.points[index]
  if (!p?.subs?.length) return segs
  const rest = segs.filter(s => s.key !== `c:${index}`)
  // One sub-task alone (no form) is the beat's own bar, named as it was listed.
  const form = subForm(p)
  const isBar = form === 'bar' || form === null
  const own = subSegs(p, index)
  const views = subViews(m, index).filter(v => v.s)
  const average = subMinAverage(p.subs)
  const sizeOf = (v: SubView) => (v.s ? subWeight(v.s, average) : 1)
  const sharesAll = views.reduce((a, v) => a + sizeOf(v), 0)
  const claude = segs.find(s => s.key === `c:${index}`)?.weight ?? 1000 * Math.max(1, views.length)
  const shown = views.flatMap((v, j): Seg[] => {
    const seg = own[j]
    if (!seg || (!v.task && !isBar)) return []
    const weight = Math.max(1, (claude * sizeOf(v)) / Math.max(1, sharesAll))
    if (v.task && v.step !== undefined) {
      const step = stepSegs(sourceOf(m, v.task), now)[v.step]
      if (step) return [{ ...step, key: seg.key, name: v.name, weight, fill: subViewFraction(m, v) }]
    }
    return [v.task ? { ...taskSeg(v.task, now, m), key: seg.key, name: v.name, weight, fill: subViewFraction(m, v) } : { ...seg, weight }]
  })
  // Beside other work, Claude's sub-tasks drawn as a list under the bar still sit in it, as one segment, so the bar adds
  // up to the beat's %. With only the list, there is no bar.
  const listed = isBar ? [] : views.filter(v => !v.task)
  const own0 = segs.find(one => one.key === `c:${index}`)
  if (listed.length && own0 && (shown.length || rest.length)) {
    // Each part's pieces (one for a part with no count): its size with no minutes given (subWeight).
    const sizes = listed.map(v => (v.s ? subWeight(v.s, null) : 1))
    const size = sizes.reduce((a, n) => a + n, 0)
    // Each part's pieces done (its share of its size), for the words; the fill weighs each part by its share (subWeight).
    const doneEach = listed.map((v, j) => (sizes[j] ?? 1) * subViewFraction(m, v))
    const parts = listed.map(sizeOf)
    const partsAll = parts.reduce((a, n) => a + n, 0)
    const fill = listed.reduce((a, v, j) => a + (parts[j] ?? 1) * subViewFraction(m, v), 0) / partsAll
    // Its parts added up: their pieces when they all count one kind ("11 of 20 clips"), else the same % its fill shows.
    const units = new Set(listed.map(v => (v.s && !v.s.none ? (v.s.unit ?? '').trim() : '')))
    const unit = units.size === 1 ? [...units][0] : ''
    const piecesDone = doneEach.reduce((a, n) => a + Math.round(n), 0)
    const below: Seg = {
      ...own0,
      name: 'Listed below',
      weight: Math.max(1, (claude * partsAll) / Math.max(1, sharesAll)),
      fill,
      status: unit ? `${piecesDone} of ${size} ${unit}` : `${Math.round(fill * 100)}%`,
    }
    // Not started yet (nothing of its parts done): it waits at the beat's end, after the work that has started; once
    // under way it keeps its place after the other sub-tasks.
    if (fill <= 0) return [...shown, ...rest, below]
    shown.push(below)
  }
  return [...shown, ...rest]
}

// A sub-task list's row height.
const SUB_ROW_H = 17

/**
 * An opened beat's sub-tasks as a list, under its close-up (the readout over the pulse already names the point and its
 * count): each one's name, and its count (or "done") on the right; names only where none. Done ones are bright, the
 * rest dimmer.
 */
export function subListPicture(subs: SubTask[], width: number): { source: string; height: number } {
  const rows = subs
    .map((s, j) => {
      const y = j * SUB_ROW_H + 13
      const value = subValue(s)
      const cls = isSubDone(s) ? 't1' : 't2'
      return [
        `<text class="${cls}" x="0" y="${y}" font-size="11.5">${esc(fitLabel(s.name, width - 20 - value.length * 6.4, 6.4))}</text>`,
        value ? `<text class="${cls}" x="100%" y="${y}" text-anchor="end" font-size="11.5">${esc(value)}</text>` : '',
      ].join('')
    })
    .join('')
  const height = subs.length * SUB_ROW_H + 4
  return { source: svgDoc(height, rows), height }
}

/** The heading over the pulse: what the list is for, on its own line the whole time, with the chevron at its right end. */
export function headingPicture(text: string, width: number): { source: string; height: number } {
  const body = `<text class="t1" x="0" y="15" font-size="13" font-weight="500">${esc(fitLabel(text, width - CHEVRON_ROOM, 7.2))}</text>${chevronMarkup(false, CORNER_CENTER_Y)}`
  return { source: svgDoc(22, body), height: 22 }
}

/** The line under the heading while no beat is open (nowLine): the running point bright, what it does dimmer. */
export function nowPicture(line: string, width: number): { source: string; height: number } {
  const [shownTitle, shownWhat] = splitFit(line, width, 6.8, 6.4)
  return { source: svgDoc(20, `<text x="0" y="14" font-size="12.5"><tspan class="t2">${esc(shownTitle)}</tspan><tspan class="t3">${esc(shownWhat)}</tspan></text>`), height: 20 }
}

/** What runs in another chat, after its project folder's name when that is not this chat's. */
export const sideLine = (chat: SideChat) => [chat.place, chat.line || (chat.busy ? 'working' : '')].filter(Boolean).join(' · ')

/** The other local chats: each one's title and %, a thin bar of its own points, and what runs there now (as of `now`, the draw's time). */
export function otherChatsPicture(chats: SideChat[], width: number, now: number): { source: string; height: number } {
  const rows: Lane[] = chats.map((chat, n) => ({
    key: `x${n}`,
    title: chat.title,
    right: chat.needsInput ? 'needs input' : chat.busy ? mainRight(chat.pct, chat.left != null ? Math.max(0, chat.left - (now - chat.updated)) : null) : chatState(chat),
    isBusy: chat.busy,
    isAlert: !!chat.needsInput,
    line: sideLine(chat),
    segs: chat.segs.map((seg, i) => ({
      key: `x${n}-${i}`,
      name: seg.name,
      weight: Math.max(1000, seg.weight),
      fill: seg.fill,
      state: (seg.state === 'done' || seg.state === 'failed' || seg.state === 'pending' ? seg.state : 'running') as Seg['state'],
      stripe: false,
      status: '',
    })),
  }))
  // The name sits in from the bar's edge, so its click highlight has room round it.
  return miniBarsPicture(rows, width, 'x', '', { indent: NAME_PAD })
}

/** The finished things, newest first, each with a green tick or a red cross. */
export function donePicture(entries: LogEntry[], width: number): { source: string; height: number } {
  const rows = entries
    .map((entry, i) => {
      const y = 14 + i * 19
      const mark = entry.ok ? '<tspan class="done">✓</tspan>' : '<tspan class="fail">✗</tspan>'
      return `<text class="t2" x="0" y="${y}" font-size="12">${mark}<tspan dx="6">${esc(fitLabel(entry.text, width - 20, 6.6))}</tspan></text>`
    })
    .join('')
  const height = entries.length * 19 + 6
  return { source: svgDoc(height, rows), height }
}

export const CHAT_NAME_H = 18
// Room each side of an other chat's name inside its click highlight.
export const NAME_PAD = 6

/** Another chat's state in a word: waiting on the person, its %, or done. */
export const chatState = (chat: SideChat) => (chat.needsInput ? 'needs input' : chat.busy ? `${chat.pct}%` : chat.isStopped ? 'stopped' : 'done')
