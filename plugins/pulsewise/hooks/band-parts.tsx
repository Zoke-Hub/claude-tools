// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the desktop band's pressed and hovered parts: click areas, hover boxes, chevron buttons, the credit lockup, the Other pulses rows.
// Needs: band-opened, band-pictures, band-segments, chats, model.
// Gives: clickArea, cornerButton, hoverArea, hoverBox, chevronButton, buttonTips, creditMark, otherPulses, scrollAnchor, steadyBand.

import type { RenderChildren } from 'claude-code'

import type { SideChat } from '../types'

import { pressCount } from './band-opened'
import { CHAT_NAME_H, chatState, CORNER_SIZE, cornerIcon, LANE_BAR, LANE_BAR_TOP, LANE_ROW, NAME_PAD, otherChatsPicture, PX_PER_COLUMN, ROW_PX, svgDoc, toColumns } from './band-pictures'
import { COLOR } from './band-segments'
import { openChat } from './chats'
import { esc } from './model'
import type { Api, Ui } from './model'

// The mod's name and its author's credit: the lockup (creditMark) at the right end of the button row, nowhere else.
const CREDIT = 'PulseWise · by Zoke'

// The chevron of a button that opens a list under the band ("Done · N", "Other pulses · …"): the corner chevron's shape
// (7 by 3.5 px, its stroke), pointing down while the list is open and right while it is shut, drawn under the button's
// label where the label leaves it room (CHEVRON_BUTTON_ROOM, four no-break spaces, about 15 px). Its ink starts
// BUTTON_PAD in from the button's left edge, the room the label has on its right; it is centred on the label's middle,
// a little under the button's (CHEVRON_BUTTON_NUDGE).
const CHEVRON_BUTTON_ROOM = ' '.repeat(4)
const CHEVRON_BUTTON_H = 14
const CHEVRON_BUTTON_NUDGE = 0.75

/** A chevron button's label as drawn: the chevron's room, then its name. */
export const chevronLabel = (name: string) => `${CHEVRON_BUTTON_ROOM}${name}`

/** A chevron button's chevron picture, as wide as the button's left room and the chevron. */
function buttonChevron(isOpen: boolean): { source: string; width: number } {
  const [cx, cy] = [BUTTON_PAD + 4.25, CHEVRON_BUTTON_H / 2 + CHEVRON_BUTTON_NUDGE]
  const path = isOpen
    ? `M${cx - 3.5} ${cy - 1.75} L${cx} ${cy + 1.75} L${cx + 3.5} ${cy - 1.75}`
    : `M${cx - 1.75} ${cy - 3.5} L${cx + 1.75} ${cy} L${cx - 1.75} ${cy + 3.5}`
  return { source: svgDoc(CHEVRON_BUTTON_H, `<path class="chev" d="${path}"/>`), width: Math.ceil(cx + 5) }
}

/**
 * A band button that opens a list, with its chevron (Done, Other pulses: both made here, so they cannot drift apart).
 * The chevron's picture lies under the app's own button and shows through its see-through ground, in the room its label
 * leaves (chevronLabel). So the button takes every press, on the chevron too, and its highlight is its own, exactly its
 * size (a clear button laid over it, as wide as its label was guessed to be, ended 8 px short on Windows, 2026-12-28).
 * The button's box holds the hover box (`tip`, never null): a box with a placed one in it is drawn over a placed one
 * before it.
 */
export function chevronButton(ui: Ui, o: { key: string; name: string; isOpen: boolean; onPress: () => void; tip: RenderChildren }) {
  const { Box, Button, Svg } = ui
  const pic = buttonChevron(o.isOpen)
  return (
    <Box key={`b-${o.key}`}>
      <Box position="absolute" top={0} left={0} height="100%" flexDirection="column" justifyContent="center">
        <Svg source={pic.source} alt={o.isOpen ? 'open' : 'closed'} width={pic.width} height={CHEVRON_BUTTON_H} />
      </Box>
      <Box>
        <Button key={`toggle-${o.key}`} label={chevronLabel(o.name)} onPress={o.onPress} />
        {o.tip}
      </Box>
    </Box>
  )
}
// The no-break space that click areas are made of (the desktop squeezes plain spaces together), and
// its width on buttonWidth's scale: 4.0 on textWidth's, times buttonWidth's 1.12. Measured on the desktop
// (2026-12-07): a "Done · 4" pill drew 87 px wide, and a press label of 18 spaces (textWidth / 4.0) matched it; at
// 4.4 on textWidth's scale the hover highlight came out 6 px short.
const NBSP = String.fromCharCode(0xa0)
const NBSP_PX = 4.0 * 1.12

// An other-chat row's height in px: its row less the 4 px gap under it.
const CHAT_ROW = LANE_ROW - 4

/** About how wide a line of 12.5 px system text draws, in px: narrow letters, wide ones and the rest. */
function textWidth(text: string): number {
  let px = 0
  for (const ch of text) px += /[ilj.,'|!:;]/.test(ch) ? 3.2 : /[ \u00a0frt()\-]/.test(ch) ? 4.4 : /[mwMW]/.test(ch) ? 10.4 : /[A-Z0-9]/.test(ch) ? 8 : 6.8
  return Math.ceil(px)
}

/**
 * A click area exactly w by tall px: an app button cut to that size by a window around it (the button gets more room
 * than its label needs, so the app never shortens it with "…"). Its label is no-break spaces (NBSP): the desktop
 * squeezes plain ones together, which leaves the button a sliver. It counts them half as many again as NBSP_PX says
 * the window's width needs (CLICK_AREA_SLACK), since the app draws a space narrower than that (about 3.7 px: the
 * 87 px Done pill less its padding, over its 18), so the button always runs past the window and the window alone sets
 * the width. `extra` (a hover box) sits inside the keyed box, where the app shows a hover.
 */
export function clickArea(ui: Ui, key: string, w: number, tall: number, onPress: () => void, extra: RenderChildren = null) {
  const { Box, Button } = ui
  return (
    <Box key={`${key}-${pressCount}`} width={toColumns(w)} height={tall / ROW_PX} flexShrink={0}>
      <Box width={toColumns(w)} height={tall / ROW_PX} overflow="hidden">
        <Box width={toColumns(w + 60)} height={1} flexShrink={0}>
          <Button key={key} plain label={NBSP.repeat(Math.ceil(((w + 40) * CLICK_AREA_SLACK) / NBSP_PX))} onPress={onPress} />
        </Box>
      </Box>
      {extra}
    </Box>
  )
}
/**
 * A button in the band's top-right corner: its icon in a square, CORNER_SIZE px, whose right edge is the band's, its
 * centre `centerY` px down its row. The icon's picture is the square, and the click window fills it, so the highlight is
 * even round the icon whatever width the app gives a column (drawn apart, the icon in px and the window in columns, it
 * sat 3 px off). The window shows the middle of a wider app button, cut evenly on all sides, so no rounded corner shows.
 */
export function cornerButton(ui: Ui, o: { key: string; icon: 'down' | 'up' | 'close'; centerY: number; onPress: () => void; tip?: RenderChildren }) {
  const { Box, Button, Svg } = ui
  return (
    <Box position="absolute" top={0} right={0} flexDirection="column">
      <Box height={(o.centerY - CORNER_SIZE / 2) / ROW_PX} />
      <Box key={`${o.key}-${pressCount}`} flexShrink={0}>
        <Svg source={cornerIcon(o.icon)} alt={{ down: 'fold', up: 'unfold', close: 'close' }[o.icon]} width={CORNER_SIZE} height={CORNER_SIZE} />
        <Box position="absolute" top={0} left={0} width="100%" height="100%" overflow="hidden" justifyContent="center" alignItems="center">
          <Box width={toColumns(CORNER_SIZE + 60)} height={1} flexShrink={0} justifyContent="center" alignItems="center">
            <Button key={o.key} plain label={NBSP.repeat(Math.ceil(((CORNER_SIZE + 40) * CLICK_AREA_SLACK) / NBSP_PX))} onPress={o.onPress} />
          </Box>
        </Box>
        {o.tip}
      </Box>
    </Box>
  )
}
/**
 * A hover-only area exactly w by tall px: a plain keyed box holding its hover box, for what shows a note but does
 * nothing on a press. No app button, so hovering it draws no highlight, only the note (a highlight round
 * the time left read as something to press).
 */
export function hoverArea(ui: Ui, key: string, w: number, tall: number, tip: RenderChildren) {
  const { Box } = ui
  return (
    <Box key={key} width={toColumns(w)} height={tall / ROW_PX} flexShrink={0}>
      {tip}
    </Box>
  )
}
// An empty picture, one pixel each way (scrollAnchor).
const ANCHOR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'

/**
 * An empty picture in a box of no size that lets the band scroll after a click in it. It goes first in the band's
 * outer box.
 *
 * The desktop app swaps the band's whole content at each redraw, and every wheel step asks for one. Once the band has
 * been clicked, the old content holds the focus: it is taken out, the app hears that focus was lost and measures the
 * page while the band is empty, and the window falls back to its top. An interactive picture is a frame the app must
 * not reload, so content holding the same one at the same place is changed in place instead, never emptied. Keep the
 * source and the place the same in every draw.
 */
export function scrollAnchor({ Box, Svg }: Ui) {
  return (
    <Box position="absolute" top={0} left={0} width={0} height={0} overflow="hidden">
      <Svg source={ANCHOR_SVG} alt="" width={1} height={1} isInteractive />
    </Box>
  )
}

/**
 * The band as drawn, its outer box given a least height of under a row that goes by what the band holds: too little to
 * see, and another one whenever the content changes.
 *
 * Changed in place (scrollAnchor), the new content goes in above the old, which is taken out after it. Taking out the
 * clicked button makes the app measure the page while both are there: the browser follows what the window showed, now
 * pushed down by the new content's height, and once the old is gone the window is left at the band's end. A browser
 * doesn't follow content whose surrounding box has just changed size, so this small change keeps the window where it
 * is. A draw that changes nothing keeps its height, so the app sees that nothing changed.
 */
export function steadyBand<T extends object>(band: T): T {
  const text = JSON.stringify(band)
  let sum = 7
  for (let i = 0; i < text.length; i += 1) sum = (sum * 31 + text.charCodeAt(i)) % 1_000_003
  const { props } = band as { props?: Record<string, unknown> }
  return { ...band, props: { ...props, minHeight: (sum % 499) / 1000 } }
}

// How many more spaces than NBSP_PX's count a click area's label gets (clickArea): never fewer than before, when it
// took a space for 3 px (the window sets the width either way).
const CLICK_AREA_SLACK = 1.5

/**
 * A hover box: one line of text on a solid chip, shown only while the pointer is over the keyed box it is drawn in.
 *
 * It is two boxes. The outer one is placed (absolute, at `top` rows and `left` columns from the keyed box, `cols`
 * wide), always drawn and empty until the hover, so it takes no room and no pointer. The inner one, in the flow, is
 * the one the hover reveals. The desktop app turns a placed box that the hover reveals into a pop-up card of its own,
 * which it shows again after every redraw of the band and whenever the keyboard focus is inside the keyed box (as it
 * is after a click where a terminal also draws the band; elsewhere the ui.focus hook keeps the ring off the buttons),
 * so the card stays up with the pointer long gone. A revealed box in the flow is left to the
 * app's plain hover rule, which follows the pointer alone. The band paints a placed box only over what it draws
 * before it, so a hover box goes above or beside what it explains, never over a later part. The chip is a row tall,
 * or `rows` (a fraction of one too: a height may be, a position may not): a box beside a button shorter than a row is
 * as tall as it, so the two share their top and bottom.
 */
export function hoverBox(ui: Ui, text: string, at: { top: number; left: number; cols: number; rows?: number }, isSmall = true) {
  const { Box, Text } = ui
  // Positions are whole character cells: the app refuses the whole band for a fractional one (the chevron's box is
  // 18 px, 2.05 columns, wide).
  return (
    <Box position="absolute" top={Math.floor(at.top)} left={Math.floor(at.left)} width={at.cols}>
      <Box width="100%" flexDirection="column" display="none" hover={{ display: 'flex' }}>
        <Box height={at.rows ?? 1} alignItems="center" paddingX={1} backgroundColor={COLOR.tipBack}>
          <Text color={COLOR.tipText} wrap="truncate-end" {...(isSmall ? { size: 'caption' as const } : { weight: 'medium' as const })}>
            {text}
          </Text>
        </Box>
      </Box>
    </Box>
  )
}

// PulseWise's mark: the pulse line of images/pulsewise-symbol.svg (its path, read once a session), drawn in the pulse's
// own run colour, as its theme has it.
let markPath = ''

/** Reads the mark's path from its picture, once a session. */
export function readMark($: Api) {
  void Promise.resolve($.fs.read(`${$.plugin.root}/images/pulsewise-symbol.svg`))
    .then(text => {
      const svg = String(text).trim()
      markPath = svg.startsWith('<svg') ? (/<path[^>]*\sd="([^"]+)"/.exec(svg)?.[1] ?? '') : ''
    })
    .catch(() => undefined)
}

/*
 * The credit lockup, in the band's bottom-right corner: the mark, and beside it "PulseWise" (Bespoke Sans 800, 14 px)
 * over "by Zoke" (Hubot Sans 400, 10.5 px, dim), the one lockup every tool of the set has. One picture, so its sizes are
 * exact. Kept light (fonts/outline-lockup.cjs, compact(): a 0.1 px grid, relative commands): the app turns every
 * picture into an image again on each click, and full-precision outlines made opening a beat slow (2026-12-05).
 * The two words are outlines of their fonts (fonts/outline-lockup.cjs made them; only Hubot Sans is in fonts/):
 * px, y down, each baseline at y 0 and its pen at x 0, so the lockup never depends on a font the computer has.
 */
const LOCKUP_NAME_D =
  'm4.2-3.2h-.3v3.2h-3v-9.8q1.6-.2 3.1-.2 2.3 0 3.4.9 1.1.9 1.1 2.4 0 1.6-1.1 2.5-1.1 1-3.2 1zm-.3-2.1h.3q.6 0 1-.4.3-.3.3-1 0-.6-.3-.9-.3-.3-.8-.3h-.5zm14 5.1q-.6.4-1.5.4-1.5 0-2-1.2-.5.5-1.3.9-.7.3-1.4.3-1.1 0-1.7-.7-.6-.6-.6-1.8v-4.7l2.9-.6v4.6q0 .5.2.7.1.2.5.2.4 0 1-.3v-5h2.9v4.7q0 .9.7.9.1 0 .3 0zm3.7.2h-2.8v-10.1l2.8-.6zm1.5-2.2q1.2.5 1.9.5.7 0 .7-.4 0-.2-.3-.4-.3-.2-.7-.4-.4-.1-.9-.4-.4-.3-.7-.7-.3-.5-.3-1.1 0-1.1.9-1.8.9-.7 2.6-.7 1 0 2.1.4l-.3 1.8q-.9-.3-1.5-.3-.7 0-.7.4 0 .2.3.4.3.2.7.4.4.2.8.4.5.3.8.7.3.5.3 1.1 0 1.1-1 1.8-.9.7-2.5.7-1.5 0-2.6-.6zm13.2 1.7q-.5.3-1.4.5-.8.2-1.6.2-1.8 0-2.9-1.1-1.1-1-1.1-2.8 0-1.8 1.1-2.9 1-1 2.8-1 1 0 1.8.4.7.4 1 1 .4.6.5 1.4.1.8-.1 1.6-.5.2-1.9.2-1.4.1-2.4 0 .3 1.1 1.7 1.1 1 0 2.1-.3zm-3.2-5.2q-.3 0-.6.3-.3.2-.4.9h1.8q.1-.5-.1-.8-.2-.4-.7-.4zm12.4 5.7-1.8-5.8-1.7 5.8h-2.9l-2.7-9.8h3l1.3 6.3 1.7-6.3h2.8l1.9 6.4 1.3-6.4h2.8l-2.8 9.8zm7.9-7.9q-.6 0-1.1-.4-.5-.5-.5-1.1 0-.6.5-1 .5-.5 1.1-.5.7 0 1.1.5.5.4.5 1 0 .6-.5 1.1-.4.4-1.1.4zm1.4 7.9h-2.9v-7l2.9-.6zm1.5-2.2q1.2.5 1.9.5.7 0 .7-.4 0-.2-.3-.4-.3-.2-.7-.4-.4-.1-.9-.4-.4-.3-.7-.7-.3-.5-.3-1.1 0-1.1.9-1.8.9-.7 2.5-.7 1.1 0 2.2.4l-.3 1.8q-.9-.3-1.5-.3-.7 0-.7.4 0 .2.3.4.3.2.7.4.4.2.8.4.5.3.8.7.3.5.3 1.1 0 1.1-1 1.8-.9.7-2.5.7-1.5 0-2.6-.6zm13.2 1.7q-.5.3-1.4.5-.8.2-1.7.2-1.7 0-2.8-1.1-1.2-1-1.2-2.8 0-1.8 1.1-2.9 1.1-1 2.9-1 1 0 1.8.4.7.4 1 1 .4.6.5 1.4.1.8-.1 1.6-.5.2-1.9.2-1.4.1-2.4 0 .3 1.1 1.7 1.1 1 0 2.1-.3zm-3.2-5.2q-.3 0-.6.3-.3.2-.5.9h1.9q.1-.5-.1-.8-.2-.4-.7-.4z'
const LOCKUP_BY_D =
  'm3.4.1q.8 0 1.3-.3.5-.3.8-.9.3-.5.3-1.2v-.9q0-.7-.3-1.2-.3-.6-.8-.9-.5-.3-1.3-.3-.6 0-1.1.3-.5.2-.7.7h-.1v-3h-.9v7.6h.9v-.9h.1q.2.5.7.7.5.3 1.1.3zm-.2-.7q-.6 0-1-.3-.5-.3-.7-.8v-2.1q.2-.5.7-.8.4-.3 1-.3.7 0 1.2.4.4.5.4 1.2v1.1q0 .7-.4 1.1-.5.5-1.2.5zm3.3 2.4h2.1q.4 0 .6-.2.2-.2.2-.6v-1.5l2.4-5h-1l-1.6 3.6-.2.5h-.1l-.2-.5-1.6-3.6h-.9l2.3 5v1.5h-2zm8-1.8h6.1v-.8h-4.9l4.7-6.1v-.7h-5.8v.8h4.6l-4.7 6zm9.3.1q.8 0 1.4-.3.6-.3.9-.9.3-.5.3-1.3v-.7q0-.8-.3-1.3-.3-.6-.9-.9-.6-.3-1.4-.3-.9 0-1.5.3-.6.3-.9.9-.3.5-.3 1.3v.7q0 .8.3 1.3.3.6.9.9.6.3 1.5.3zm0-.7q-.8 0-1.3-.5-.5-.4-.5-1v-1.3q0-.6.5-1 .5-.5 1.3-.5.7 0 1.2.5.5.4.5 1v1.3q0 .6-.5 1-.5.5-1.2.5zm3.7.6h.9v-1.7l1.2-1.1 1.9 2.8h1.1l-2.3-3.3 2.3-2.2h-1.2l-3 2.8v-4.9h-.9zm8.1.1q.6 0 1.2-.2.5-.2.8-.6.4-.4.5-.9h-.9q-.2.4-.6.7-.4.3-1 .3-.8 0-1.3-.5-.4-.4-.4-1v-.4h4.2v-.6q0-.8-.3-1.3-.3-.6-.9-.9-.5-.3-1.3-.3-.8 0-1.4.3-.6.3-1 .9-.3.5-.3 1.3v.7q0 .8.3 1.3.4.6 1 .9.6.3 1.4.3zm-1.7-3.5q0-.6.4-1 .5-.5 1.3-.5.7 0 1.1.4.5.4.5 1.1v.2h-3.3z'
// The lines as CSS stacks them: the name in a 16 px line, "by Zoke" in a 12 px line right under it, each baseline at half
// its leading plus its font's ascent (13.72 px and 11.445 px; descents 3.78 and 3.36). The picture starts LOCKUP_CROP px
// down that stack, just above the "l" (10.86 px over the name's baseline), and ends just under the "y" (1.75 px below).
// All of this is the set's shared size. PulseWise draws its lockup at 0.85 of it: the
// picture scales it whole (lockupScale), so the name is about 11.9 px, "by Zoke" about 8.9 px and the gap 6.8 px, in
// the spec's proportions and alignment; the outlines scale with it, exactly, and the button row's height follows the
// lockup's height. On Windows the app shows the same picture about a tenth larger next to the band's text than the Mac
// does (measured on screenshots: 90 px wide against 82, the band's text the same size), so there it
// is drawn at 0.85 x 82/90 (lockupScale), to look the size it does on the Mac.
export const LOCKUP_SCALE_MAC = 0.85
export const LOCKUP_SCALE_WINDOWS = 0.85 * (82 / 90)
let lockupScale = LOCKUP_SCALE_MAC

/** The lockup's size on this computer. */
export function setLockupScale(scale: number) {
  lockupScale = scale
}

const LOCKUP_CROP = 1.7
const NAME_BASELINE = (16 - 17.5) / 2 + 13.72 - LOCKUP_CROP
const BY_BASELINE = 16 + (12 - 14.805) / 2 + 11.445 - LOCKUP_CROP
export const lockupH = () => Math.ceil((BY_BASELINE + 1.75) * lockupScale + 0.4)
// The mark's ink runs from the top of the name's capitals ("P", 9.97 px tall) to the baseline of "by Zoke". The pulse is
// a 24-wide round stroke on a 256 box, its ink from y 36 to 220 and x 12 to 244: its box is sized so those rows meet
// the two lines, and its ink starts half a px in (once scaled).
const CAP_TOP = NAME_BASELINE - 9.97
const MARK_BOX = ((BY_BASELINE - CAP_TOP) * 256) / 184
const markInkLeft = () => 0.5 / lockupScale
// 8 px from the mark's ink to the name's ("P" starts 0.91 px after its pen).
const lockupTextX = () => markInkLeft() + (232 / 256) * MARK_BOX + 8 - 0.91
export const lockupW = () => Math.ceil((lockupTextX() + 69.83) * lockupScale + 0.5)
const r2 = (n: number) => Math.round(n * 100) / 100

/** The credit lockup's picture (its text the CREDIT, for a reader that can't see it). */
export function creditMark(ui: Ui) {
  const { Svg } = ui
  const LOCKUP_TEXT_X = lockupTextX()
  const [boxX, boxY] = [markInkLeft() - (12 / 256) * MARK_BOX, CAP_TOP - (36 / 256) * MARK_BOX]
  const mark = markPath
    ? `<svg x="${r2(boxX)}" y="${r2(boxY)}" width="${r2(MARK_BOX)}" height="${r2(MARK_BOX)}" viewBox="0 0 256 256" overflow="visible"><path class="mark" d="${esc(markPath)}" fill="none" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : ''
  const body = [
    '<style>.mark{stroke:#4C8DF6}@media (prefers-color-scheme: light){.mark{stroke:#2F6FE4}}</style>',
    `<g transform="scale(${r2(lockupScale * 100) / 100})">`,
    mark,
    `<path class="t1" transform="translate(${r2(LOCKUP_TEXT_X)} ${r2(NAME_BASELINE)})" d="${LOCKUP_NAME_D}"/>`,
    `<path class="t3" transform="translate(${r2(LOCKUP_TEXT_X)} ${r2(BY_BASELINE)})" d="${LOCKUP_BY_D}"/>`,
    '</g>',
  ].join('')
  return <Svg key="credit" source={svgDoc(lockupH(), body)} alt={CREDIT} width={lockupW()} height={lockupH()} />
}

/**
 * Where a hover box `cols` wide starts, in whole columns from the box it explains (which starts `at` columns into a band
 * `room` columns wide): at that box, pulled left where it would run past the band's right edge, never before its left.
 */
export const tipLeft = (at: number, cols: number, room: number) => Math.max(-Math.floor(at), Math.min(0, Math.floor(room - at - cols)))

/** About how many columns a hover box needs for its text (`charPx` px a character), with its padding. */
export const tipColumns = (text: string, charPx = 6.4) => Math.ceil((text.length * charPx) / PX_PER_COLUMN) + 2

/** The room the app leaves each side of a band button's label, in px. */
const BUTTON_PAD = 10

/** About how wide the app draws one of the band's buttons, in px: its label at 14 px, and BUTTON_PAD each side of it. */
export const buttonWidth = (label: string) => Math.ceil(textWidth(label) * 1.12) + BUTTON_PAD * 2

/**
 * The hover boxes of a row of buttons (their labels, in the order drawn): what each button does, shown while the
 * pointer is on it (inside the button's own keyed box, the only place the app shows a hover). Each lies just above its
 * own button, in the empty row over the button row: under it would be cut off at the band's edge, and beside it would
 * cover the next button. It starts at its button's left edge, pulled left where it would run off the band. Returns the
 * box for the button at `index`, or null for a button not in the row. The buttons wrap within the band less `beside`
 * px (what the row holds on their right: the credit lockup).
 */
export function buttonTips(ui: Ui, labels: string[], width: number, beside = 0) {
  const widths = labels.map(buttonWidth)
  const room = Math.floor(width / PX_PER_COLUMN)
  const lineRoom = (width - beside) / PX_PER_COLUMN
  return (index: number, text: string) => {
    if (index < 0) return null
    // The buttons before it on its own line (the row wraps where they don't fit), with the one-column gaps between them.
    let before = 0
    for (let i = 0; i < index; i += 1) {
      const w = (widths[i] ?? 0) / PX_PER_COLUMN + 1
      before = before + w + (widths[index] ?? 0) / PX_PER_COLUMN > lineRoom ? 0 : before + w
    }
    // Whole inside the band: never past its right edge, never before its left one.
    const cols = Math.min(tipColumns(text), room - 1)
    return hoverBox(ui, text, { top: -1, left: tipLeft(before, cols, room), cols })
  }
}

/**
 * Another chat's name on its row, drawn as text in a round-cornered window that fits it, so its highlight has the same
 * room on every side in any font. With `onPress`, a wider app button fills the window, which cuts it to its shape.
 * It is CHAT_NAME_H px tall and starts a px over the row, so the name is level with the % at the row's right end.
 */
function chatName(ui: Ui, key: string, name: string, onPress: (() => void) | null) {
  const { Box, Button, Text } = ui
  return (
    <Box
      key={`${key}-${pressCount}`}
      height={CHAT_NAME_H / ROW_PX}
      marginTop={-2 / ROW_PX /* a px: the app counts a margin in half rows */}
      flexShrink={0}
      alignSelf="flex-start"
      alignItems="center"
      paddingX={toColumns(NAME_PAD)}
      paddingY={0 /* a box with a border has room of its own else */}
      overflow="hidden"
      borderStyle="single"
      borderColor={NAME_EDGE}
    >
      <Text size="caption">{name}</Text>
      {onPress && (
        <Box position="absolute" top={0} left={0} width="100%" height="100%" justifyContent="center" alignItems="center">
          <Box width={toColumns(NAME_COVER)} height={1} flexShrink={0} justifyContent="center" alignItems="center">
            <Button key={key} plain label={NBSP.repeat(Math.ceil((NAME_COVER * CLICK_AREA_SLACK) / NBSP_PX))} onPress={onPress} />
          </Box>
        </Box>
      )}
    </Box>
  )
}
// How wide a name's button is, in px: past any name's window. The window's border is what rounds it (the app rounds a
// box only with one), and isn't seen.
const NAME_COVER = 900
const NAME_EDGE = '#00000000'

/**
 * The other chats' pulses, each opening its chat from its name (chatName) and from a click area cut exactly to its bar
 * (so the press highlight is the bar alone).
 */
export function otherPulses(ui: Ui, $: Api, chats: SideChat[], width: number, now: number) {
  const { Box, Svg } = ui
  const others = otherChatsPicture(chats, width, now)
  return (
    <Box flexDirection="column" width={toColumns(width)}>
      <Svg source={others.source} alt={chats.map(chat => `${chat.title}: ${chatState(chat)}, ${chat.line}`).join('; ')} height={others.height} />
      <Box position="absolute" top={0} left={0} width="100%" flexDirection="column">
        {chats.map((chat, n) => (
          <Box flexDirection="column" height={(n < chats.length - 1 ? LANE_ROW : CHAT_ROW) / ROW_PX}>
            {chatName(ui, `chat-${n}-name`, others.names[n] ?? chat.title, chat.host ? () => void openChat($, chat.host ?? '') : null)}
            {/* The bar's click area starts where miniBarsPicture draws it, LANE_BAR_TOP px into the row. */}
            {chat.host && <Box height={(LANE_BAR_TOP + 1 - CHAT_NAME_H) / ROW_PX} />}
            {chat.host && clickArea(ui, `chat-${n}-bar`, width, LANE_BAR, () => void openChat($, chat.host ?? ''))}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
