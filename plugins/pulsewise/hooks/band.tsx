// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the whole band put together, on the desktop and as text in the terminal (one long draw, kept whole).
// Needs: band-opened, band-parts, band-pictures, band-segments, band-shown, band-tracks, chat, chats, list, list-timeleft, model, nudge, points, poll, work-times, writer.
// Gives: drawBand.

/*
 * PulseWise's parts, by the names the person and Claude use for them:
 *   PulseWise   the whole band above the prompt
 *   pulse       a chat's main progress bar (this chat's, or another's under "Other pulses")
 *   beat        one segment of a pulse: one point of the task list (code: a point's Seg, key "p:N")
 *   readout     the now line's place while a beat is open: its name, status, own % and a × to close it
 *   close-up    a beat's own bar, opened by clicking it (code: detail)
 *   track       a background job's bar, under "Tracks" (code: lane)
 *   fill        the coloured part inside a beat or track: blue running, green done, red failed
 *   sweep       the light block moving through a beat or track: work going on with no count (code: stripe)
 *   heading     what the list is for, on its own line over the pulse the whole time
 *   now line    under the heading while no beat is open: the point Claude is on and the part it is doing (nowLine)
 *   sub-tasks   a point's parts, in its opened beat's close-up: a bar, a list with counts, or names (code: subs)
 *   Other pulses, Done, Nudge   the buttons under the band
 */

import { atom, read, update } from 'claude-code'
import type { MatchedHook } from 'claude-code'

import type { Model, Point } from '../types'

import { closeOpen, countPress, followKeys } from './band-opened'
import { buttonTips, buttonWidth, chevronButton, chevronLabel, clickArea, cornerButton, creditMark, hoverArea, hoverBox, lockupH, lockupW, otherPulses, scrollAnchor, steadyBand, tipColumns, tipLeft } from './band-parts'
import { BAR_ROWS, barText, chatState, closeUpSegs, CORNER_CENTER_Y, CORNER_SIZE, DETAIL_TOP, detailPicture, donePicture, fitLabel, FOLDED_CHEVRON_Y, foldedPicture, headerPicture, headingPicture, LANE_BAR, LANE_BAR_TOP, LANE_ROW, MAIN_BAR_TOP, mainLabel, mainLabels, mainPicture, miniBarsPicture, pctWidth, placeSegments, pulseWidth, PX_PER_COLUMN, ROW_PX, sideLine, subListPicture, toColumns, WAITING_TEXT, waitingPicture } from './band-pictures'
import { detailSegs, isBandDue, isBusy, isOwnVisible, mainSegs, overall, shares } from './band-segments'
import { noteAsked } from './band-shown'
import { CAPTION_H, laneRows, LANES_CAPTION, lineItems, nowLine } from './band-tracks'
import type { Lane } from './band-tracks'
import { chatTitle, session } from './chat'
import { markSeenDirty, seenDone } from './chats'
import { hasRun } from './list'
import { etaNote, listRight, openPointLeft } from './list-timeleft'
import { clip, EMPTY, ownNow } from './model'
import type { Api, Seg } from './model'
import { hasNudge, NUDGED_MS, nudgedAt, nudgeWaiting, pressNudge } from './nudge'
import { isStoppedByPerson, isSubDone, needsPerson, setDrawing, subForm, subValue, subViews } from './points'
import { lastPollAt, poll } from './poll'
import { estimateText, fmt, leftText } from './work-times'
import { pulseStart } from './writer'

const model = atom({ plugin: 'pulsewise', key: 'model' } as const, EMPTY)
const tick = atom({ plugin: 'pulsewise', key: 'tick' } as const, 0)
const selected = atom({ plugin: 'pulsewise', key: 'selected' } as const, null)
const showDone = atom({ plugin: 'pulsewise', key: 'showDone' } as const, false)
const showSide = atom({ plugin: 'pulsewise', key: 'showSide' } as const, false)
// The band folded down to one row (its chevron in the top-right corner folds and unfolds it).
const folded = atom({ plugin: 'pulsewise', key: 'folded' } as const, false)

// The status line moves to the next running thing every this many ticks.
const TICKS_PER_LINE = 1

type BandHook = MatchedHook<'ui.render', { component: 'AbovePrompt' }>

/** How long the list took, or has taken so far; with no list, its jobs. */
const tookMs = (m: Model, now: number) =>
  (m.points.length ? Math.max(...m.points.map(p => p.ended ?? ownNow(m, now))) : Math.max(...m.tasks.map(t => t.ended ?? now))) - pulseStart(m, now)

/** The whole band above the prompt, drawn for the desktop, or for the terminal as text. */
export async function drawBand($: Api, e: Parameters<BandHook>[1], next: Parameters<BandHook>[2]): Promise<Awaited<ReturnType<BandHook>>> {
  const now = Date.now()
  noteAsked($, now, e.surface)
  if (e.props.hasSurvey) return next(e)
  const m = await read($, model)
  const tickNow = await read($, tick)
  // This draw's sub-task views, worked out once (subViews).
  setDrawing({ m, views: new Map() })
  // Drawn after a quiet spell (the app holds an idle chat's timers back): check jobs and other chats now, so what
  // this chat shows catches up with the others at once instead of at its next message.
  if (session && now - lastPollAt > 3000) $.clock.after(0, () => void poll($))
  // Claude working on a list keeps its pulse up, even with every point ticked and no background job (a long command
  // in the foreground, in the turn that ticked them): the list is behind, and Nudge says so. A list finished in an
  // earlier turn does not come back for a new message.
  const isClaudeOnList = e.props.isWorking && m.points.length > 0 && (m.points.some(p => p.state !== 'done') || m.listTurn === m.turn)
  if (!isBandDue(m, now) && !isClaudeOnList) return next(e)

  const picked = await read($, selected)
  const isDoneOpen = await read($, showDone)
  const isSideOpen = await read($, showSide)
  const segs = mainSegs(m, now, e.props.isWorking)
  const isOwnShown = (isOwnVisible(m, now) || isClaudeOnList) && segs.length > 0
  if (isSideOpen)
    for (const chat of m.side) {
      const finished = chat.finishedAt ?? chat.updated
      if (chat.busy || seenDone.get(chat.session)?.finished === finished) continue
      seenDone.set(chat.session, { finished, at: now })
      markSeenDirty()
    }
  const sideWaiting = m.side.filter(chat => chat.busy && chat.needsInput).length
  const sideBusy = m.side.filter(chat => chat.busy && !chat.needsInput).length
  const sideCounts = [sideBusy ? `${sideBusy} working` : '', sideWaiting ? `${sideWaiting} need${sideWaiting === 1 ? 's' : ''} input` : ''].filter(Boolean).join(' · ')
  // Short labels, so the three buttons fit in one row; each explains itself in a hover box.
  // The desktop draws the button's chevron (chevronButton); the terminal, which draws no pictures, a text arrow.
  // A finished or empty pulse is not listed (applySideChats): what is neither working nor waiting was stopped.
  const sideName = `Other pulses · ${sideCounts || `${m.side.length} stopped`}`
  const sideLabel = chevronLabel(sideName)
  const sideText = `${isSideOpen ? '▾' : '▸'} ${sideName}`
  const SIDE_TIP = 'Pulses of the other chats on this computer'
  const DONE_TIP = 'Finished beats and tracks in this chat'
  const NUDGE_TIP = 'Ask Claude to update the list and its counts'
  const toggleSide = () => update($, showSide, open => !open)
  if (!isOwnShown) {
    // Claude asked something and no list is on the bar: one row says so, over the other chats' button if there is one.
    const isWaiting = needsPerson(m)
    const hasSide = m.side.length > 0
    if (!isWaiting && !hasSide) return next(e)
    if (e.surface === 'terminal') {
      const { Box, Text, Button } = $.ui.resolve(e)
      return (
        <Box flexDirection="column">
          {isWaiting && <Text>{WAITING_TEXT}</Text>}
          {hasSide && <Button key="toggle-side" plain dimColor label={sideText} onPress={toggleSide} />}
          {hasSide && isSideOpen && m.side.map(chat => <Text dimColor wrap="truncate-end">{`${chat.title} · ${chatState(chat)} · ${sideLine(chat)}`}</Text>)}
        </Box>
      )
    }
    if (e.surface !== 'desktop') return next(e)
    const ui = $.ui.resolve(e)
    const { Box, Svg } = ui
    const width = Math.round(e.props.bodyColumns * PX_PER_COLUMN)
    const waiting = isWaiting ? waitingPicture() : null
    const waitingRow = waiting && <Svg source={waiting.source} alt={WAITING_TEXT} height={waiting.height} />
    // One row: the button, and the credit lockup in the corner. The button's hover box opens beside it, in the row
    // (the band's edge would cut off a box above a band of one row); the lockup is drawn first, so the box lies over it.
    const room = Math.floor(width / PX_PER_COLUMN)
    const sideCols = Math.ceil(buttonWidth(sideLabel) / PX_PER_COLUMN) + 1
    return steadyBand(
      <Box flexDirection="column" rowGap={1}>
        {scrollAnchor(ui)}
        {hasSide && waitingRow}
        <Box flexDirection="row" alignItems="center" minHeight={lockupH() / ROW_PX}>
          <Box position="absolute" top={0} right={0}>
            {creditMark(ui)}
          </Box>
          {hasSide
            ? chevronButton(ui, {
                key: 'side',
                name: sideName,
                isOpen: isSideOpen,
                onPress: toggleSide,
                tip: hoverBox(ui, SIDE_TIP, { top: 0, left: sideCols, cols: Math.max(4, Math.min(tipColumns(SIDE_TIP), room - sideCols - 1)) }),
              })
            : waitingRow}
        </Box>
        {hasSide && isSideOpen && otherPulses(ui, $, m.side, width, now)}
      </Box>
    )
  }
  const pct = overall(segs)
  const right = isStoppedByPerson(m) ? `stopped · ${pct}%` : listRight(m, pct, now)
  const cols = Math.max(20, e.props.bodyColumns - 6)
  const share = shares(segs)
  const hasList = m.points.length > 0
  const allLanes = laneRows(m, now)
  const openKey = picked !== null && (picked.startsWith('t:') ? segs.some(s => s.key === picked) : true) ? picked : null
  const openPoint = openKey && openKey.startsWith('p:') ? Number(openKey.slice(2)) : null
  // Each job shows once: an opened beat's close-up holds all its work (Claude's part, its agents and commands), so
  // that beat's tracks leave the Tracks list while it is open, and come back when it closes.
  const lanes =
    openPoint !== null
      ? allLanes.filter(lane => lane.point !== openPoint)
      : openKey?.startsWith('t:')
        ? allLanes.filter(lane => lane.key !== `l:${openKey.slice(2)}`)
        : allLanes
  // An opened point's sub-tasks show only while it is open: as its close-up's segments, or as a list under it.
  const openSubs = openPoint !== null && openPoint >= 0 && m.points[openPoint]?.subs?.length ? (m.points[openPoint] as Point) : null
  // In the list: Claude's own sub-tasks, not the ones a job fills (those move in the close-up's bar).
  const openForm = openSubs ? subForm(openSubs) : null
  const subList = openSubs && openPoint !== null && (openForm === 'list' || openForm === 'names') ? subViews(m, openPoint).flatMap(v => (v.s && !v.task ? [v.s] : [])) : []
  const detail = openKey ? closeUpSegs(m, detailSegs(m, openKey, now), openPoint ?? -1, now) : []
  const openSeg = openKey ? segs.find(s => s.key === openKey) : undefined
  const pick = (key: string, seg?: Seg) => {
    countPress()
    followKeys.clear()
    if (seg && seg.state !== 'done' && seg.state !== 'failed') followKeys.add(key)
    return update($, selected, current => (current === key ? null : key))
  }

  if (e.surface === 'terminal') {
    const { Box, Text, Button } = $.ui.resolve(e)
    // The terminal's status line: what runs now, one thing at a time; how long it all took once done.
    const items = lineItems(m, now, e.props.isWorking, allLanes.length > 0)
    const finished = !isBusy(m)
    const quiet = hasList ? 'Claude stopped here and is waiting for your reply' : ''
    const shownItem = finished ? undefined : items[Math.floor(tickNow / TICKS_PER_LINE) % Math.max(1, items.length)]
    const line = finished ? `${isStoppedByPerson(m) ? 'Stopped' : 'Done'} · ${fmt(tookMs(m, now))}` : (shownItem?.text ?? quiet)
    return (
      <Box flexDirection="column">
        {m.list?.heading && <Text bold wrap="truncate-end">{m.list.heading}</Text>}
        <Box flexDirection="row">
          <Text>
            {barText(segs, cols).map(run => (
              <Text color={run.color}>{run.text}</Text>
            ))}
          </Text>
          <Text bold> {right}</Text>
        </Box>
        <Text dimColor wrap="truncate-end">{line}</Text>
        <Box flexDirection="row" columnGap={1}>
          {segs.map((s, i) => (
            <Button key={`open-${s.key}`} plain dimColor label={clip(s.name, Math.max(3, Math.floor((share[i] ?? 0) * cols) - 1))} onPress={() => pick(s.key, s)} />
          ))}
        </Box>
        {openSeg && (
          <Box flexDirection="column">
            <Text>
              {openSeg.name} · {Math.round(Math.min(1, openSeg.fill) * 100)}%
            </Text>
            {detail.length > 0 && (
              <Text>
                {barText(detail, cols).map(run => (
                  <Text color={run.color}>{run.text}</Text>
                ))}
              </Text>
            )}
            {detail.length > 0 && <Text dimColor wrap="truncate-end">{detail.map(s => `${s.name} · ${s.status}`).join('   ')}</Text>}
            {/* Short sub-tasks: a line each, the done ones bright. */}
            {subList.map(s => (
              <Text dimColor={!isSubDone(s)} wrap="truncate-end">{`  ${s.name}${subValue(s) ? ` · ${subValue(s)}` : ''}`}</Text>
            ))}
          </Box>
        )}
        {lanes.map(lane => (
          <Box flexDirection="column">
            <Text>
              {barText(lane.segs, cols).map(run => (
                <Text color={run.color}>{run.text}</Text>
              ))}
              <Text bold> {lane.right}</Text>
            </Text>
            <Text dimColor wrap="truncate-end">{`${lane.title} · ${lane.line}`}</Text>
          </Box>
        ))}
        {m.side.length > 0 && <Button key="toggle-side" plain dimColor label={sideText} onPress={toggleSide} />}
        {isSideOpen && m.side.map(chat => <Text dimColor wrap="truncate-end">{`${chat.title} · ${chatState(chat)} · ${sideLine(chat)}`}</Text>)}
      </Box>
    )
  }

  if (e.surface !== 'desktop') return next(e)
  const ui = $.ui.resolve(e)
  const { Box, Text, Button, Svg } = ui
  const width = Math.round(e.props.bodyColumns * PX_PER_COLUMN)
  // Every picture with click areas over it sits in a box `band` columns wide and fills it (no px width of its own).
  // The picture is drawn in percentages of its box and the click areas in the app's columns, so the two stretch
  // together whatever width the app gives the band or a column; a picture sized in px drifts from its click areas.
  const band = toColumns(width)
  // Nudge: always there while the band shows a task list, from the first moment (whatever runs or not; a list can
  // be behind at any time).
  const showNudge = hasNudge(m)
  // The chevron in the band's top-right corner folds the band to one row and brings it back (folded). The top row
  // always shows, with the list's heading, else the chat's title, so the chevron always has its place.
  const isFolded = await read($, folded)
  const toggleFold = () => update($, folded, was => !was)
  const title = m.list?.heading || chatTitle || 'This chat'
  const chevronTip = isFolded ? 'Show the whole bar' : 'Fold the bar to one row'
  const chevronCols = tipColumns(chevronTip)
  // Its hover box lies on the same row, a column to its left (under it, it would run into the button's highlight), as
  // tall as the button's square, so the chip and the highlight share their top and bottom, as the Other pulses note
  // does beside its pill; a row-tall chip hung 2 px below the 18 px square.
  const chevron = cornerButton(ui, {
    key: 'fold',
    icon: isFolded ? 'up' : 'down',
    centerY: isFolded ? FOLDED_CHEVRON_Y : CORNER_CENTER_Y,
    onPress: () => void toggleFold(),
    tip: hoverBox(ui, chevronTip, { top: 0, left: -chevronCols - 1, cols: chevronCols, rows: CORNER_SIZE / ROW_PX }),
  })
  if (isFolded) {
    // Folded: this chat's pulse as one row, as another chat's shows (its bar unfolds it too).
    const line = nowLine(m, now, e.props.isWorking).replace(': ', ' · ')
    const row: Lane = { key: 'f', title, right, isBusy: isBusy(m), segs, line }
    const pic = foldedPicture(row, width)
    return (
      <Box flexDirection="column" width={band}>
        <Svg source={pic.source} alt={`${title}: ${right}${line ? `. ${line}` : ''}`} height={pic.height} />
        <Box position="absolute" top={0} left={0} width="100%" flexDirection="column">
          {/* The bar's click area starts where foldedPicture draws it, LANE_BAR_TOP px into the row. */}
          <Box height={LANE_BAR_TOP / ROW_PX} />
          {clickArea(ui, 'unfold-bar', width, LANE_BAR, () => void toggleFold())}
        </Box>
        {chevron}
      </Box>
    )
  }
  // With no time left to show, the whole list's % stands at the pulse's right end, a beat open or not (so opening one
  // moves no beat); with one, both stand in the row over it (rowRight). A list with no estimate keeps its % there while it
  // waits or is stopped, with that word alone in the row; one with an estimate keeps both in the row, so no beat moves as
  // Claude's turn ends.
  const heldWord = m.list?.eta ? '' : (/^(waiting|stopped) · \d+%$/.exec(right)?.[1] ?? '')
  const pulseRight = heldWord || /^\d+%$/.test(right) ? `${pct}%` : ''
  const pulseEnd = pulseWidth(width, pulseRight)
  const spots = placeSegments(share, pulseEnd)
  const main = mainPicture(segs, share, openKey, width, pulseRight)
  // The labels as the pulse lays them out (mainLabels): a hover box only where one is cut.
  const laidLabels = mainLabels(segs, spots, pulseEnd, openKey)
  // With a beat open, the readout follows it: its number and name, its status and its own %, and a close mark.
  const followed = openKey ? segs.find(s => s.key === openKey) : undefined
  const detailSpots = placeSegments(shares(detail), width)
  // A command's or agent's label under the close-up's bar, when it says it all in full, isn't said again beside the
  // beat's name.
  const isSaidBelow =
    !!followed &&
    detail.some((one, i) => {
      const label = `${one.name} · ${one.status}`
      return !one.key.startsWith('c:') && followed.status.includes(one.name) && followed.status.includes(one.status) && fitLabel(label, detailSpots[i]?.w ?? 0) === label
    })
  const readLine = followed ? `${followed.key.startsWith('p:') ? `${Number(followed.key.slice(2)) + 1}. ` : ''}${followed.name}${isSaidBelow ? '' : `: ${followed.status}`}` : ''
  // An opened point's readout carries its own time left beside its %, where it can tell (openPointLeft).
  const openIndex = followed && followed.key.startsWith('p:') ? Number(followed.key.slice(2)) : -1
  const openLeft = followed && openIndex >= 0 && followed.fill < 1 ? openPointLeft(m, openIndex, now) : null
  // A point not started yet has no time running down: it shows the estimate it was given ("estimate 3 min").
  const isUnstarted = openIndex >= 0 && !!m.points[openIndex] && !hasRun(m, m.points[openIndex]!, openIndex)
  const readRight = followed ? `${Math.round(Math.min(1, followed.fill) * 100)}%${openLeft !== null ? ` · ${openLeft === 'over' ? 'over the estimate' : isUnstarted ? estimateText(openLeft) : leftText(openLeft)}` : ''}` : ''
  // The list's heading (what it is for) stays on its own line over the pulse the whole time. Under it, one row,
  // drawn the same with a beat open or not: the readout of the opened beat, else what runs now (nowLine) with the whole
  // list's % and time left (no time left: its % is beside the pulse, pulseRight). A list has the row even with nothing
  // to say in it, so the beats stay where they are; a finished one says how long it took.
  const headingPic = headingPicture(title, width)
  const isOver = hasList && !e.props.isWorking && !isBusy(m) && m.points.every(p => p.state === 'done')
  const nowText = followed ? '' : isOver ? `Done: ${fmt(tookMs(m, now))}` : nowLine(m, now, e.props.isWorking)
  const rowLine = followed ? readLine : nowText
  const rowRight = followed ? readRight : hasList && !pulseRight ? right : heldWord
  const header = hasList || rowLine || rowRight ? headerPicture(rowLine, rowRight, width, !!followed) : null
  // The whole list's % is read out with the pulse under it.
  const headerAlt = followed ? [readLine, readRight].filter(Boolean).join('. ') : nowText || right
  // Over the list's time left: a hover note on where it comes from (etaNote), in the heading's row, short of the chevron.
  const etaText = !followed && /^\d+% · /.test(rowRight) ? etaNote(m, now) : ''
  const etaLeft = width - pctWidth(rowRight)
  const etaRoom = Math.floor((width - CORNER_SIZE) / PX_PER_COLUMN) - 1
  const etaCols = Math.min(tipColumns(etaText), etaRoom)
  const etaTip = etaText ? hoverBox(ui, etaText, { top: -1, left: tipLeft(etaLeft / PX_PER_COLUMN, etaCols, etaRoom), cols: etaCols }) : null
  // The opened point's short sub-tasks, as a list under its close-up (sub-tasks drawn as a bar are the close-up).
  const subs = subList.length ? { pic: subListPicture(subList, width), alt: subList.map(s => `${s.name}${subValue(s) ? ` ${subValue(s)}` : ''}`).join('; ') } : null
  const opened = openSeg && detail.length ? detailPicture(detail, width) : null
  const done = isDoneOpen ? donePicture([...m.log].reverse().slice(0, 12), width) : null
  const describe = (s: Seg) => `${s.name}: ${s.status}`
  const laneSpots = lanes.map(lane => placeSegments(shares(lane.segs), width))

  /**
   * A segment's hover text: a small box drawn inside that segment's click area (the app shows a hover only for what
   * sits inside the hovered box; a hover group that shows text elsewhere in the band never lights). Fixed width,
   * pulled left where it would run off the band's right edge. The smaller bars' text is a size smaller and lighter
   * in weight. It lies in the row straight above its bar, inside the band (the band's edge would cut off a box
   * outside it), on room that holds no click area. Never below the bar: a box is painted only over what the band
   * draws before it, so the next part's text (the Tracks caption under the pulse) would show through it.
   */
  const tip = (text: string, x: number, isSmall: boolean) => {
    const line = clip(text, 90)
    // Whole inside the band at any width: never wider than it, never past either edge.
    const room = Math.floor(width / PX_PER_COLUMN)
    const cols = Math.min(tipColumns(line, isSmall ? 6.4 : 7.2), room - 1)
    const left = tipLeft(x / PX_PER_COLUMN, cols, room)
    return hoverBox(ui, line, { top: -1, left, cols }, isSmall)
  }

  /**
   * Click areas over a smaller bar, one per segment (clickArea, so the press highlight is the segment's size), each
   * holding its hover text (see `tip`). With no `onPress` (the close-up's parts open nothing), hover-only areas
   * (hoverArea), so a hover shows the text with no highlight.
   */
  const hoverStrip = (list: Seg[], places: { x: number; w: number }[], prefix: string, height: number, tipOf: (seg: Seg, w: number) => string, onPress: ((seg: Seg) => void) | null) => (
    <Box flexDirection="row" height={height / ROW_PX}>
      {places.map((spot, i) => {
        const seg = list[i]
        if (!seg) return null
        const gap = spot.x - (i > 0 ? (places[i - 1]?.x ?? 0) + (places[i - 1]?.w ?? 0) : 0)
        const text = tipOf(seg, spot.w)
        const note = text ? tip(text, spot.x, true) : null
        return [
          gap > 0 ? <Box key={`${prefix}g${i}`} width={toColumns(gap)} height={height / ROW_PX} /> : null,
          onPress ? clickArea(ui, `press-${prefix}${i}`, spot.w, height, () => onPress(seg), note) : hoverArea(ui, `hover-${prefix}${i}`, spot.w, height, note),
        ]
      })}
    </Box>
  )
  // A track's segment opens the beat it belongs to, which takes the track into that beat's close-up.
  const openLanePoint = (lane: Lane) => {
    const key = `p:${lane.point ?? -1}`
    const seg = segs.find(s => s.key === key)
    if (hasList && seg && (lane.point ?? -1) >= 0) void pick(key, seg)
  }
  const jobs = lanes.length ? miniBarsPicture(lanes, width, 'l', LANES_CAPTION) : null
  // The button row, in the order drawn: each button's label as drawn, and its hover box (see buttonTips). The Done
  // and Other pulses labels leave room on their left for their chevrons (chevronButton).
  const doneName = `Done · ${m.log.length}`
  const doneLabel = chevronLabel(doneName)
  const nudgeLabel = nudgeWaiting === 'asking' ? 'Checking…' : now - nudgedAt < NUDGED_MS ? 'Nudged ✓' : 'Nudge'
  const rowLabels = [m.log.length > 0 ? doneLabel : '', m.side.length > 0 ? sideLabel : '', showNudge ? nudgeLabel : ''].filter(Boolean)
  const rowTips = buttonTips(ui, rowLabels, width, lockupW() + PX_PER_COLUMN)
  const rowTip = (label: string, text: string) => rowTips(rowLabels.indexOf(label), text)

  return steadyBand(
    <Box flexDirection="column" rowGap={1}>
      {scrollAnchor(ui)}
      <Box flexDirection="column" width={band}>
          <Svg source={headingPic.source} alt={title} height={headingPic.height} />
          {header && (
            <Box flexDirection="column" width={band}>
              <Svg source={header.source} alt={headerAlt} height={header.height} />
              {etaTip && (
                <Box position="absolute" top={0} left={0} width="100%" flexDirection="row">
                  <Box width={toColumns(etaLeft)} />
                  {hoverArea(ui, 'eta-note', pctWidth(rowRight), header.height, etaTip)}
                </Box>
              )}
              {followed && (
                cornerButton(ui, { key: 'close-detail', icon: 'close', centerY: CORNER_CENTER_Y, onPress: () => void closeOpen($) })
              )}
            </Box>
          )}
          {hasList && <Box flexDirection="column">
        <Svg source={main.source} alt={`Progress ${right}. ${segs.map(describe).join('; ')}`} height={main.height} />
        <Box position="absolute" top={0} left={0} width="100%" flexDirection="column">
        {/* The click areas start where mainPicture draws the beats, MAIN_BAR_TOP px down the picture. */}
        <Box height={MAIN_BAR_TOP / ROW_PX} />
        <Box width="100%" height={BAR_ROWS} flexDirection="row">
          {spots.map((spot, i) => {
            const s = segs[i]
            if (!s) return null
            const gapBefore = spot.x - (i > 0 ? (spots[i - 1]?.x ?? 0) + (spots[i - 1]?.w ?? 0) : 0)
            // A hover box only where the label under the beat is cut. Fixed text (no live status), so a redraw never
            // changes what is under the pointer. It shows in the row above the pulse.
            const label = laidLabels[i] ?? mainLabel(s, spot.w)
            return [
              gapBefore > 0 ? <Box key={`g-${s.key}`} width={toColumns(gapBefore)} height={BAR_ROWS} /> : null,
              clickArea(ui, `open-${s.key}`, spot.w, BAR_ROWS * ROW_PX, () => void pick(s.key, s), label.text !== label.full ? tip(label.full, spot.x, false) : null),
            ]
          })}
        </Box>
        </Box>
      </Box>}
          {chevron}
        </Box>
      {opened && openSeg && (
        <Box flexDirection="column" width={band}>
          <Svg source={opened.source} alt={`${openSeg.name} ${overall(detail)}%. ${detail.map(describe).join('; ')}`} height={opened.height} />
          <Box position="absolute" top={0} left={0} width="100%" flexDirection="column">
            {/* The close-up's bar is 8 px tall, DETAIL_TOP px down its picture. */}
            <Box height={DETAIL_TOP / ROW_PX} />
            {hoverStrip(detail, detailSpots, 'hd', 8, (s, w) => (fitLabel(`${s.name} · ${s.status}`, w) !== `${s.name} · ${s.status}` ? `${s.name} · ${s.status}` : ''), null)}
          </Box>
        </Box>
      )}
      {openSeg && subs && (
        <Box width={band}>
          <Svg source={subs.pic.source} alt={subs.alt} height={subs.pic.height} />
        </Box>
      )}
      {jobs && (
        <Box flexDirection="column" width={band}>
          <Svg source={jobs.source} alt={lanes.map(lane => `${lane.title}: ${lane.right}, ${lane.line}`).join('; ')} height={jobs.height} />
          <Box position="absolute" top={0} left={0} width="100%" flexDirection="column">
            {/* Each track's bar is LANE_BAR px tall, LANE_BAR_TOP px into its LANE_ROW px row (the first under the caption). */}
            {lanes.map((lane, n) => [
              <Box key={`ls${n}`} height={(n === 0 ? CAPTION_H + LANE_BAR_TOP : LANE_ROW - LANE_BAR) / ROW_PX} />,
              <Box key={`lr${n}`}>
                {hoverStrip(
                  lane.segs,
                  laneSpots[n] ?? [],
                  `hl${n}-`,
                  LANE_BAR,
                  // A one-part bar already shows its name and status in its title and line: no box.
                  s => (lane.segs.length > 1 ? `${lane.title}: ${s.name} · ${s.status}` : ''),
                  () => openLanePoint(lane),
                )}
              </Box>,
            ])}
          </Box>
        </Box>
      )}
      {/* As wide as the parts over it, so the lockup ends in line with the time left. */}
      <Box flexDirection="row" width={band} minHeight={1} justifyContent="space-between" alignItems="center">
        <Box flexDirection="row" columnGap={1} rowGap={1} flexWrap="wrap" flexShrink={1}>
        {m.log.length > 0 &&
          chevronButton(ui, { key: 'done', name: doneName, isOpen: isDoneOpen, onPress: () => update($, showDone, open => !open), tip: rowTip(doneLabel, DONE_TIP) })}
        {m.side.length > 0 && chevronButton(ui, { key: 'side', name: sideName, isOpen: isSideOpen, onPress: toggleSide, tip: rowTip(sideLabel, SIDE_TIP) })}
        {showNudge && (
          <Box key="b-nudge">
            <Button
              key="nudge"
              label={nudgeLabel}
              onPress={() => void pressNudge($, e.props.isWorking)}
            />
            {rowTip(nudgeLabel, NUDGE_TIP)}
          </Box>
        )}
        </Box>
        {/* The credit lockup, at the right end of the button row. */}
        <Box flexShrink={0} marginLeft={1}>
          {creditMark(ui)}
        </Box>
      </Box>
      {done && (
        <Box width={band}>
          <Svg source={done.source} alt={m.log.map(entry => `${entry.ok ? 'done' : 'stopped'}: ${entry.text}`).join('; ')} height={done.height} />
        </Box>
      )}
      {isSideOpen && m.side.length > 0 && otherPulses(ui, $, m.side, width, now)}
    </Box>,
  )
}
