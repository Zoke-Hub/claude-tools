// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The panel's boxes drawn: the header, the meter and its figures, the bars, suggestions, activity, the brief and the list of tasks. One function, kept whole.
// Needs: actions, bars, brief, choices, chunks, colors, fold, logo, measure, panelboxes, panelpack, panelparts, panelscan, panelwords, pictures, rereads, settings, store, storeshape, suggest, tasks, trims, window.
// Gives: PanelLayout, Inputs, SAVING_TIP, SMALL_WINDOW_LINE, drawPanelBody.

import { atom, update } from 'claude-code'
import type { EngineInterface, RenderChildren } from 'claude-code'

import type { Activity, ChunkRecord, LedgerItem, PackStatus, PickerView, Strategy } from '../types'
import { compactNow, dropWaitingFold, FOLD_ASK, isFoldPending, showFolding } from './actions'
import { drawBar, MIN_PART_COLUMNS, PART_PX } from './bars'
import { cappedBrief } from './brief'
import type { BriefLines } from './brief'
import { decide, isUndoable, snooze, summariseNow, undo, undoChoice, undoEntry, undoSnooze } from './choices'
import { shortTokens } from './chunks'
import { DIM, LIGHT } from './colors'
import { partNo, payBackFrom, runs } from './fold'
import { LOCKUP } from './logo'
import { contextAtFold, earlyFoldOf, keptAndFolded, keptParts, realContext, realOf, tokensOf, workChunks, workTokens } from './measure'
import { BOX_LOOK, FLOATING_BOX, FOLDS_BOX, FOLDS_PAGE_KEY, isFoldsKey, isSavingKey, SAVING_BOX, SAVING_TOKENS, withoutBoxes } from './panelboxes'
import { packSection } from './panelpack'
import { arrow, choice, edgeOf } from './panelparts'
import { formNow } from './panelscan'
import { ago, breakdownRows, entryRef, foldRows, foldState, oldWords, recallLine, savingText, sizeText, taskGroups } from './panelwords'
import type { TaskGroup } from './panelwords'
import { ACTIVITY_ICONS, chunkState, chunkTitle, contextParts, drawsOf, FIXED, FULL, heavyTextSvg, HIGH, insetSvg, KEPT, miniSvg, OVER, stripKey, stripParts, TRIMMED, WARN } from './pictures'
import { paybackOf } from './rereads'
import { baseOf, CUSTOM_MAX, CUSTOM_MIN, CUSTOM_STEP, foldableOf, isSmallWindow, OFTEN_UNDER, settingsOf, STRATEGIES } from './settings'
import { change, pickSettings } from './store'
import { chunkOf, isShown } from './storeshape'
import { isSnoozed, suggestionsFor } from './suggest'
import type { Suggestion } from './suggest'
import { statusWord } from './tasks'
import { doTrim, undoTrim } from './trims'
import type { Applied, Trim, TrimState } from './trims'
import { matchWindow, pickFold } from './window'

const open = atom({ plugin: 'folio', key: 'open' } as const, [])
const openChunk = atom({ plugin: 'folio', key: 'openChunk' } as const, null)

// How many items of each brief list, and how many chunks, show on a list's first page.
const BRIEF_SHOWN = 8
const CHUNKS_SHOWN = 12
// How many more items "Show more" adds to a brief list.
const LIST_PAGE = 30
// The task id's column in the list of tasks, in cells, so their names line up.
const TASK_ID_COLUMNS = 4

// How many activity entries show per page.
const ACTIVITY_SHOWN = 6
// How many of its parts an opened activity entry lists.
const ENTRY_ITEMS_SHOWN = 12
// How many to-dos show at the top of the third box.
const OPEN_TASKS_SHOWN = 5
// How many items of each list an opened chunk shows.
const CHUNK_LIST_SHOWN = 5

const BRIEF_LABELS: Array<[keyof BriefLines, string]> = [
  ['rules', 'rules'],
  ['decisions', 'decisions'],
  ['terms', 'terms'],
  ['files', 'files'],
  ['openTasks', 'to-dos'],
]

// Where the list of tasks and the FolioPack footer sit, as the plugin's
// settings choose: the tasks under the chat strip or in a box of their own,
// and the footer right after the last box or pinned to the panel's bottom
// under a thin rule.
export type PanelLayout = { tasks: 'chat' | 'own'; footer: 'after' | 'pinned' }

// A quiet line: the strategies' frame and the rule over a pinned footer. A
// mid-grey, mostly see-through, so it reads on the light and dark themes alike.
const QUIET_LINE = 'rgba(138,138,138,0.22)'

// What a drawing is drawn from, read once a draw.
export type Inputs = { v: PickerView; openList: string[]; openId: string | null; status: PackStatus; packedState: 'packing' | 'done' | null; isFolding: boolean; trims: TrimState }

// The strategies from the smallest chat to the largest.
const STRATEGY_ORDER: Strategy[] = ['lean', 'balanced', 'light', 'custom']
// What each mode does: its button's hover note.
const MODE_TIPS = {
  watch: 'Folds only when you press Fold now',
  auto: 'Folds the oldest work; every fold can be undone',
} as const
// The real saving's hover note; a press of its figure opens how it came,
// under this key in the open list.
export const SAVING_TIP = 'Total saving'

// How the panel gives way as it narrows, in cells of its body: the slider's
// number goes first, then the slider, and just below that the panel stops
// squeezing, so buttons and bars stay inside their boxes.
const VALUE_MIN_COLUMNS = 58
const SLIDER_MIN_COLUMNS = 52
const MIN_PANEL_COLUMNS = 46
// The body's frame and the cards' padding around a bar, in cells.
const BAR_INSET = 8

// In place of the strategies and the slider in small-window mode.
export const SMALL_WINDOW_LINE = 'Small window: Folio picks the best setting'
// The Custom ceiling at which the slider's fill turns amber.
const CUSTOM_HIGH = 550_000
const SLIDER_EMPTY = DIM
const SLIDER_CLOSED = '#333333'
// The slider's rounded ends, under the region's free ends (6.5 px: 1 px and
// half the 11 px knob): a half-disc as tall as the track whose tip stops 1.5
// px in from the edge, so the knob covers it whole at the lowest or highest
// stop, then straight to 1 px under the track, so no gap shows between them.
const SLIDER_END_PX = 7.5
function sliderEndSvg(color: string, side: 'left' | 'right'): string {
  const d = side === 'left' ? 'M7.5 0H5.5A4 4 0 0 0 5.5 8H7.5Z' : 'M0 0H2A4 4 0 0 1 2 8H0Z'

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDER_END_PX}" height="8"><path d="${d}" fill="${color}"/></svg>`
}

// `isShort` draws an opened part's sections without their points, and
// `isShut` every section but the list of tasks and FolioPack shut, to keep the
// drawing small. `drew.points` says whether an opened part's points were drawn.
export async function drawPanelBody($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], inputs: Inputs, columns: number, rows: number, layout: PanelLayout, isShort: boolean, isShut: boolean, drew = { points: false }) {
  const { v, openList, openId, status, packedState, isFolding } = inputs
  // Rows put off with Got it stay away, in the same list as the other suggestions'.
  const trimState = { ...inputs.trims, rows: inputs.trims.rows.filter(r => !isSnoozed(v, r.id)) }
  const elements = $.ui.resolve(e)
  const { Box, Button, Text } = elements
  const draws = drawsOf(e.surface)
  const edge = edgeOf(elements, draws)
  // The picture and region elements where the surface draws them (the `in`
  // only tells the type checker the element is there: every table has it).
  const Svg = draws.pictures && 'Svg' in elements ? elements.Svg : null
  const Client = draws.slider && 'Client' in elements ? elements.Client : null
  const hasSvg = Svg !== null
  const barColumns = Math.max(MIN_PANEL_COLUMNS, columns) - BAR_INSET
  // While FolioPack is open, only the two top boxes stay above it, with What
  // fills the context shut until it is opened again (under its own key, so it
  // is as it was once FolioPack closes); the rest come back as they were.
  // What fills the context is open while its key is in the open list, and
  // each opening of the panel takes the key out.
  const isPacking = openList.includes('pack')
  // Shut, only the list of tasks (all it had open, its pages included) and
  // FolioPack stay open.
  const opened = new Set<string>(isShut ? openList.filter(x => x === 'chunks' || x.startsWith('chunks:') || x === 'pack' || (x.startsWith('pack:') && x !== 'pack:context')) : openList)
  const contextKey = isPacking ? 'pack:context' : 'context'
  const isContextOpen = opened.has(contextKey)
  const draft = status?.phase === 'ready' ? formNow() : null
  const settings = settingsOf(v)
  // The whole context, which the ceiling and the floor measure; the work in
  // it, what a fold can take; and Folio's kept parts, all in real tokens.
  const context = realContext(v)
  const work = workTokens(v)
  const kept = (k => ({ keptChunks: realOf(v, k.keptChunks), summaries: realOf(v, k.summaries), brief: realOf(v, k.brief), total: realOf(v, k.total) }))(keptParts(v))
  const suggestions = suggestionsFor(v)

  // A note shown while the pointer rests on what it sits in.
  // Every note is one short line, written to fit the box it opens beside.
  const tipBox = (text: string, place: { bottom: number; left?: number; right?: number }) => (
    <Box position="absolute" {...place} display="none" hover={{ display: 'flex' }} {...BOX_LOOK}>
      <Text size="footnote" color={LIGHT} wrap="end">
        {text}
      </Text>
    </Box>
  )
  const toggle = (name: string) => () => void update($, open, list => (list.includes(name) ? list.filter(x => x !== name) : [...list, name]))
  // The brief's lists and the list of tasks open one at a time: opening one
  // shuts the others (and the page they were on).
  const isOneOf = (x: string) => x.startsWith('brief:') || x === 'chunks' || x.startsWith('chunks:')
  // Browse all always opens on the list itself, never on a part opened before.
  const toggleOne = (name: string) => () => {
    if (name === 'chunks') void update($, openChunk, () => null)
    void update($, open, list => (list.includes(name) ? list.filter(x => x !== name && !x.startsWith(`${name}:`)) : [...list.filter(x => !isOneOf(x)), name]))
  }
  // Claude Code's own auto-compact window follows (window.ts).
  const setMode = (mode: 'watch' | 'auto') => () => {
    // A fold Automatic has asked for and not begun goes with it.
    if (mode === 'watch' && dropWaitingFold(true)) void showFolding($)
    void pickSettings($, { mode }).then(() => matchWindow($, mode))
  }
  // The meter shows the new strategy's sizes at once, as both bars do.
  const customTop = v.context?.customTop ?? CUSTOM_MAX
  const canCustom = customTop >= CUSTOM_MIN
  // Custom's control: the slider where the surface draws it (drawsOf) and
  // there is room, − and + on every other surface, and neither on a desktop
  // panel too narrow for the slider.
  // Small-window mode (settings.ts): no strategies and no slider, one line in their place.
  const isSmall = isSmallWindow(v.context?.window)
  const isCustom = !isSmall && v.settings.strategy === 'custom'
  const hasSlider = isCustom && canCustom && Svg !== null && Client !== null && columns >= SLIDER_MIN_COLUMNS
  const hasSteppers = isCustom && canCustom && Client === null
  // The slider's far rounded end: closed past what this chat can take, else
  // open. (Its start is the bars' blue, where the fill's gradient starts.)
  const sliderEnd = customTop < CUSTOM_MAX ? SLIDER_CLOSED : SLIDER_EMPTY
  // A fold point set so low that it pays back late, or folds too often to save more.
  const payBack = payBackFrom(settings)
  const lowNote =
    !isCustom || !canCustom ? null
    : settings.foldCeiling < payBack ? `Too low to pay back in this chat: Folio waits until about ${shortTokens(payBack)}.`
    : settings.foldCeiling < OFTEN_UNDER ? `Folds very often, and saves no more than ${shortTokens(OFTEN_UNDER)} does.`
    : null
  const ceilingText = (
    <Text size="footnote" tabular>
      {shortTokens(settings.foldCeiling)}
    </Text>
  )
  const setStrategy = (strategy: Strategy) => () => {
    if (strategy === 'custom' && !canCustom) {
      $.ui.toast(`Custom needs room for a ${shortTokens(CUSTOM_MIN)} ceiling, and this chat's context has room for ${shortTokens(Math.max(0, customTop))}.`)

      return
    }
    void pickFold($, { strategy })
  }
  // A step of the Custom ceiling, kept within the slider's stops.
  const stepCeiling = (by: number) => () => {
    const next = Math.max(CUSTOM_MIN, Math.min(customTop, settings.foldCeiling + by))
    if (next === settings.foldCeiling) {
      $.ui.toast(by < 0 ? `${shortTokens(CUSTOM_MIN)} is the lowest Custom ceiling.` : `${shortTokens(customTop)} is the highest this chat can take.`)

      return
    }
    void pickFold($, { customFold: next })
  }
  // Pressed once, it reads Folding… and takes no second press until Folio
  // confirms the fold or says why none ran; a second press that comes before
  // the panel redraws finds the fold already asked for.
  const foldNow = () => {
    if (isFoldPending()) return
    void compactNow($, FOLD_ASK).then(({ isDone, why }) => {
      if (!isDone) $.ui.toast(why || 'Nothing folded.')
    })
  }
  // A choice or an undo, then a short line saying what changed.
  const said = (fn: () => Promise<unknown>, text: string) => () => void fn().then(() => $.ui.toast(text))
  const quote = (c: ChunkRecord) => `“${chunkTitle(c, false)}”`

  // To-dos, Recent activity and the brief start open and fold up from
  // their titles; a section stays as it was left, in this chat's saved state.
  const isSectionShut = (name: string) => v.collapsed.includes(name)
  const toggleSection = (name: string) => () =>
    void change($, x => ({ ...x, collapsed: x.collapsed.includes(name) ? x.collapsed.filter(n => n !== name) : [...x.collapsed, name] }))
  // A title that opens and shuts its section, its count in its own words
  // ("To-dos · 20 ▸"), the arrow right after them. The desktop draws the
  // label; a terminal draws the text inside, in its medium weight.
  const titleButton = (key: string, title: string, isOpen: boolean, onPress: () => void) => (
    <Button key={key} plain label={`${title} ${arrow(isOpen)}`} onPress={onPress}>
      <Text size="footnote" weight="medium">
        {title} {arrow(isOpen)}
      </Text>
    </Button>
  )
  const sectionTitle = (name: string, title: string) => titleButton(`section-${name}`, title, !isSectionShut(name), toggleSection(name))
  // A title row: the title, then a dim hint beside it.
  const titleRow = (button: RenderChildren, hint?: string) => (
    <Box flexDirection="row" alignItems="center" gap="xs">
      {button}
      {hint !== undefined && (
        <Box flexShrink={1} minWidth={0}>
          <Text size="footnote" dimColor wrap="truncate-end">
            {hint}
          </Text>
        </Box>
      )}
    </Box>
  )
  // A box's sections, one under another: 8 apart while shut, 16 after one
  // that is open, so an open section's rows stay with their title.
  const stack = (sections: Array<{ node: RenderChildren; isOpen: boolean } | null>) => {
    const shown = sections.filter((s): s is { node: RenderChildren; isOpen: boolean } => s !== null)

    return shown.map((s, i) => (
      <Box flexDirection="column" marginTop={i === 0 ? undefined : shown[i - 1]!.isOpen ? 'md' : 'xs'}>
        {s.node}
      </Box>
    ))
  }
  // The lockup and the mode's two buttons on one row, inset to the card's text
  // edge. What each mode does is that button's hover note.
  const modeButton = (mode: 'watch' | 'auto', label: string) => (
    <Box key={`mode-${mode}-tip`} position="relative" flexShrink={0}>
      <Button key={`mode-${mode}`} label={label} {...choice(v.settings.mode === mode)} onPress={setMode(mode)} />
      {tipBox(MODE_TIPS[mode], { bottom: -2, right: 0 })}
    </Box>
  )
  const header = (
    <Box flexDirection="column" paddingX="md" marginBottom="xs">
      {edge(
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
          {/* Folio's lockup (logo.ts): the mark beside the name over "by Zoke"; words alone where no picture is drawn. */}
          {Svg !== null ? (
            <Box flexShrink={0}>
              <Svg source={LOCKUP.source} alt="Folio by Zoke" width={LOCKUP.width} height={LOCKUP.height} />
            </Box>
          ) : (
            <Box flexDirection="row" alignItems="flex-end" gap="xs" flexShrink={0}>
              <Text size="title" weight="bold">
                Folio
              </Text>
              <Text size="caption" dimColor wrap="truncate-end">
                by Zoke
              </Text>
            </Box>
          )}
          <Box flexDirection="row" gap="xs" flexShrink={0}>
            {modeButton('watch', 'Watch')}
            {modeButton('auto', 'Automatic')}
          </Box>
        </Box>,
      )}
    </Box>
  )

  // In Watch the line under the strategies already says where Automatic would
  // fold, so the figures have a hover note only in Automatic.
  const early = earlyFoldOf(v)
  const meterTip = v.settings.mode === 'auto' ? `Folds back to ${shortTokens(settings.foldFloor)} at ${shortTokens(settings.foldCeiling)}${early > 0 ? `, up to ${shortTokens(early)} early` : ''}` : null
  const isKnown = v.context !== null || v.real.tokens !== null || context > 0
  // The figure is the work a fold can take, its ceiling and the whole context
  // stacked beside it; what Folio has saved is its own figure at the right.
  // Past the ceiling, the figure turns red.
  const foldable = foldableOf(v, context)
  const isOver = isKnown && foldable >= settings.foldCeiling
  const figureText = isKnown ? `${shortTokens(foldable)} of ${shortTokens(settings.foldCeiling)} to fold${isOver ? ', past the ceiling' : ''}` : 'Not measured yet'
  // The heavy figures are wider than an average letter.
  const figure = heavyTextSvg(isKnown ? shortTokens(foldable) : '—', 36, 0.6, isOver ? OVER : undefined, 800)
  const realSaving = savingText(v)
  // How the real saving came, in a box under its figure, over what lies
  // below (so nothing moves): a two-way switch at its top (Cost, the priced
  // five lines; Tokens, the four plain ones), then label left and number
  // right in one column, the total last and brighter, each line with a hover
  // note on what it counts; Close, the figure again or a press on any other control shuts it.
  const isTokens = opened.has(SAVING_TOKENS)
  const savingRows = opened.has(SAVING_BOX) ? breakdownRows(v, isTokens) : []
  // A box as wide as its longest line, within the panel.
  const boxWidth = (rows: ReadonlyArray<{ label: string; value: string }>) => Math.min(Math.max(MIN_PANEL_COLUMNS, columns) - BAR_INSET, Math.max(16, ...rows.map(r => r.label.length + r.value.length)) + 8)
  // The box opens on the priced lines every time.
  const toggleSaving = () => void update($, open, list => (list.includes(SAVING_BOX) ? list.filter(x => !isSavingKey(x)) : [...withoutBoxes(list), SAVING_BOX]))
  // The fold list opens in the saving box's place (one of the two at a time), on its newest page.
  const toggleFolds = () => void update($, open, list => (list.includes(FOLDS_BOX) ? list.filter(x => !isFoldsKey(x)) : [...withoutBoxes(list), FOLDS_BOX]))
  const pickTokens = (want: boolean) => () => void update($, open, list => (want ? [...list.filter(x => x !== SAVING_TOKENS), SAVING_TOKENS] : list.filter(x => x !== SAVING_TOKENS)))
  const savingBox = (
    <Box key="folio-saving-box" {...FLOATING_BOX} width={boxWidth(savingRows)}>
      <Box flexDirection="row" gap="xs" marginBottom="xs">
        <Button key="saving-cost" label="Cost" {...choice(!isTokens)} onPress={pickTokens(false)} />
        <Button key="saving-tokens" label="Tokens" {...choice(isTokens)} onPress={pickTokens(true)} />
      </Box>
      {savingRows.map((r, i) => {
        // The total, and its dollars under it, brighter.
        const isTotal = i >= savingRows.findIndex(x => x.label === 'Total saving')

        return (
          <Box key={`saving-row-${i}`} position="relative" flexDirection="row" justifyContent="space-between" gap="sm">
            <Text size="footnote" color={isTotal ? LIGHT : undefined} dimColor={!isTotal} wrap="truncate-end">
              {r.label}
            </Text>
            <Box flexShrink={0}>
              <Text size="footnote" tabular color={isTotal ? LIGHT : undefined} dimColor={!isTotal}>
                {r.value}
              </Text>
            </Box>
            {tipBox(r.tip, { bottom: 1, right: 0 })}
          </Box>
        )
      })}
      <Box flexDirection="row" justifyContent="flex-end" marginTop="xs">
        <Button key="saving-close" plain dimColor label="Close" onPress={toggleSaving} />
      </Box>
    </Box>
  )
  // The fold list (Zoke, 2026-12-12): under saved so far, built like the
  // saving's box: how many folds, then one line a fold, newest first, a page
  // at a time with ‹ › and "1 / 4" at the bottom.
  const drops = v.foldDrops ?? []
  const isFoldsOpen = opened.has(FOLDS_BOX) && drops.length > 0
  const pageAsked = Number([...opened].find(x => x.startsWith(FOLDS_PAGE_KEY))?.slice(FOLDS_PAGE_KEY.length) ?? 0) || 0
  const folds = foldRows(isFoldsOpen ? drops : [], pageAsked)
  const fRows = folds.rows
  const toPage = (n: number) => () => void update($, open, list => [...list.filter(x => !x.startsWith(FOLDS_PAGE_KEY)), ...(n > 0 ? [`${FOLDS_PAGE_KEY}${n}`] : [])])
  const foldsBox = (
    <Box key="folio-folds-box" {...FLOATING_BOX} width={boxWidth(fRows)}>
      <Box marginBottom="xs">
        <Text size="footnote" color={LIGHT}>
          {drops.length} fold{drops.length === 1 ? '' : 's'}
        </Text>
      </Box>
      {fRows.map((r, i) => (
        <Box key={`folds-row-${i}`} flexDirection="row" justifyContent="space-between" gap="sm">
          <Text size="footnote" dimColor wrap="truncate-end">
            {r.label}
          </Text>
          <Box flexShrink={0}>
            <Text size="footnote" tabular dimColor>
              {r.value}
            </Text>
          </Box>
        </Box>
      ))}
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginTop="xs">
        {folds.pages > 1 ? (
          <Box flexDirection="row" alignItems="center" gap="xs">
            <Button key="folds-newer" plain dimColor label="‹" onPress={toPage(Math.max(0, folds.page - 1))} />
            <Text size="footnote" tabular dimColor>
              {folds.page + 1} / {folds.pages}
            </Text>
            <Button key="folds-older" plain dimColor label="›" onPress={toPage(Math.min(folds.pages - 1, folds.page + 1))} />
          </Box>
        ) : (
          <Box />
        )}
        <Button key="folds-close" plain dimColor label="Close" onPress={toggleFolds} />
      </Box>
    </Box>
  )
  // The whole context the fold starts at, after the strategy's own number (measure.ts).
  const atFold = contextAtFold(v)
  const bar = drawBar(elements, hasSvg, 'bar', contextParts(v), ' ', barColumns)
  // The strategies: where pictures are drawn, a quiet frame round the four,
  // the chosen one filled, so they read as one control.
  const strategyButtons = STRATEGY_ORDER.map(s => <Button key={`strategy-${s}`} label={STRATEGIES[s].label} {...choice(s === v.settings.strategy)} onPress={setStrategy(s)} />)
  const strategies = isSmall ? (
    <Text key="folio-small-window" size="footnote" dimColor wrap="truncate-end">
      {SMALL_WINDOW_LINE}
    </Text>
  ) : hasSvg ? (
    <Box flexDirection="row" alignItems="center" gap="xs" flexShrink={0} borderStyle="round" borderColor={QUIET_LINE} padding="xs">
      {strategyButtons}
    </Box>
  ) : (
    <Box flexDirection="row" gap="xs" flexShrink={0}>
      {strategyButtons}
    </Box>
  )
  // Custom's slider has a row of its own under the four, from the text edge.
  // The panel draws its two rounded ends (under the region's edges); the
  // region over them draws the track and the knob, which covers an end at the
  // lowest or highest stop. The ends' colours never change during a drag (the
  // panel redraws only when the pointer comes up), so neither depends on the
  // value. The app loads ./slider.tsx again only when the plugin reloads,
  // which a change to this file does; a change to the slider alone shows
  // after the next reload or a restart.
  const slider = hasSlider && Svg !== null && Client !== null && (
    <Box flexDirection="row" alignItems="center" gap="sm" minWidth={0}>
      <Box key="folio-slider-ends" position="relative" flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} minWidth={0} height={1}>
        <Box position="absolute" top={0} left={0} height={1} flexDirection="column" justifyContent="center">
          <Svg source={sliderEndSvg(FULL, 'left')} alt="start" width={SLIDER_END_PX} height={PART_PX} />
        </Box>
        <Box position="absolute" top={0} right={0} height={1} flexDirection="column" justifyContent="center">
          <Svg source={sliderEndSvg(sliderEnd, 'right')} alt="end" width={SLIDER_END_PX} height={PART_PX} />
        </Box>
        {/* Positioned too, and after the ends, so the region is drawn over them. */}
        <Box position="relative" flexGrow={1} flexShrink={1} width={0} minWidth={0} height={1}>
          <Client
            key="folio-custom-slider"
            module="./slider.tsx"
            props={{ value: settings.foldCeiling, min: CUSTOM_MIN, max: CUSTOM_MAX, top: customTop, step: CUSTOM_STEP, highAt: CUSTOM_HIGH, colors: { fill: FULL, high: HIGH, empty: SLIDER_EMPTY, closed: SLIDER_CLOSED, thumb: LIGHT } }}
            width="100%"
          />
        </Box>
      </Box>
      {columns >= VALUE_MIN_COLUMNS && <Box flexShrink={0}>{ceilingText}</Box>}
    </Box>
  )
  // Three groups, 16 apart: the figures, the bar with its marks and hover
  // line; the strategies with their slider and line, 4 apart; What
  // fills the context.
  // The hover box sits above the figures and shows while the pointer is on them.
  // Laid out bottom first (column-reverse): an absolute box paints over only
  // what comes before it, so the figures' row, with the saving's box, comes
  // last and its box lies over the bar, the strategies and the slider.
  const figuresRow = (
        <Box flexDirection="row" alignItems="flex-end" justifyContent="space-between" gap="md">
          <Box flexDirection="row" alignItems="flex-end" gap="sm" flexShrink={1} minWidth={0}>
            <Box key="folio-meter" position="relative" flexDirection="row" alignItems="flex-end" flexShrink={0}>
              {Svg !== null ? (
                <Svg source={figure.source} alt={figureText} width={figure.width} height={figure.height} />
              ) : (
                <Text size="title" weight="bold" tabular color={isOver ? 'error' : undefined}>
                  {isKnown ? shortTokens(foldable) : '—'}
                </Text>
              )}
              {meterTip !== null && tipBox(meterTip, { bottom: 2, left: 0 })}
            </Box>
            {isKnown && (
              <Box key="folio-context" position="relative" flexDirection="column" flexShrink={1} minWidth={0}>
                <Text size="heading" wrap="truncate-end">
                  of {shortTokens(settings.foldCeiling)} to fold
                </Text>
                <Text size="caption" dimColor wrap="truncate-end">
                  {shortTokens(context)} in context
                </Text>
                {tipBox(`Whole context · ${shortTokens(baseOf(settings.neverFolds, settings.keepRecent))} fixed and history`, { bottom: 2, left: 0 })}
              </Box>
            )}
          </Box>
          <Box flexDirection="row-reverse" alignItems="flex-end" gap="sm" flexShrink={0}>
            {/* Right to left (row-reverse), so the real saving is drawn last and its box lies over saved so far too. */}
            <Box key="folio-saved" position="relative" flexDirection="column" alignItems="flex-end" flexShrink={0}>
              {v.savedTokens > 0 ? (
                <Box flexDirection="column" alignItems="flex-end">
                  {drops.length > 0 ? (
                    <Button key="saved-figure" plain label={shortTokens(v.savedTokens)} onPress={toggleFolds}>
                      <Text size="heading" weight="bold" color="success" tabular>
                        {shortTokens(v.savedTokens)}
                      </Text>
                    </Button>
                  ) : (
                    <Text size="heading" weight="bold" color="success" tabular>
                      {shortTokens(v.savedTokens)}
                    </Text>
                  )}
                  <Text size="caption" dimColor>
                    saved so far
                  </Text>
                </Box>
              ) : (
                <Text size="caption" dimColor>
                  Nothing saved yet
                </Text>
              )}
              {tipBox('Kept out of this chat · Undo gives it back', { bottom: 2, right: 0 })}
              {isFoldsOpen && foldsBox}
            </Box>
            {/* The real saving (saving.ts), beside saved so far once worked out: a press of the figure opens how it came, under it. */}
            {realSaving !== '' && (
              <Box key="folio-real-saving" position="relative" flexDirection="column" alignItems="flex-end" flexShrink={0}>
                <Button key="saving-figure" plain label={realSaving} onPress={toggleSaving}>
                  <Text size="heading" weight="bold" tabular>
                    {realSaving}
                  </Text>
                </Button>
                <Text size="caption" dimColor>
                  real saving
                </Text>
                {tipBox(SAVING_TIP, { bottom: 2, right: 0 })}
                {opened.has(SAVING_BOX) && savingBox}
              </Box>
            )}
          </Box>
        </Box>
  )
  const meter = (
    <Box flexDirection="column-reverse">
      <Box flexDirection="column" marginTop="sm">
        {edge(
          <Box flexDirection="row" alignItems="center" gap="sm">
            {strategies}
            {hasSteppers && (
              <Box flexDirection="row" alignItems="center" gap="xs" flexShrink={0}>
                <Button key="custom-less" plain dimColor label="−" onPress={stepCeiling(-CUSTOM_STEP)} />
                <Button key="custom-more" plain dimColor label="+" onPress={stepCeiling(CUSTOM_STEP)} />
                {ceilingText}
              </Box>
            )}
          </Box>,
        )}
        {slider && <Box flexDirection="column" paddingTop="xs">{edge(slider)}</Box>}
        {/* The chosen strategy's two numbers, where a fold starts and where it stops. */}
        <Box flexDirection="column" paddingTop="xs">
          {edge(
            <Text size="footnote" dimColor wrap="truncate-end">
              {v.settings.mode === 'auto' ? 'Folds' : 'Automatic folds'} at {shortTokens(settings.foldCeiling)}, down to {shortTokens(settings.foldFloor)}
              {atFold !== null && ` · about ${shortTokens(atFold)} in context`}
            </Text>,
            lowNote !== null && (
              <Text size="caption" color={WARN} wrap="wrap">
                {lowNote}
              </Text>
            ),
            isCustom && canCustom && customTop < CUSTOM_MAX && (
              <Text size="caption" dimColor wrap="truncate-end">
                This chat goes up to {shortTokens(customTop)}, so Claude doesn't compact it first.
              </Text>
            ),
            isCustom && !canCustom && (
              <Text size="caption" color={WARN}>
                This chat's context is too small for Custom, so it's using Balanced.
              </Text>
            ),
          )}
        </Box>
      </Box>
      <Box flexDirection="column-reverse">
        {/* A save that failed (held.ts): said until one lands. */}
        {v.saveTrouble !== null &&
          edge(
            <Text key="folio-save-trouble" size="caption" color={WARN}>
              Folio can't save this chat right now, and tries again after each reply. Why: {v.saveTrouble}
            </Text>,
          )}
        {v.working !== null &&
          edge(
            <Text size="caption" dimColor wrap="truncate-end">
              {v.working}…
            </Text>,
          )}
        {edge(bar)}
        {edge(figuresRow)}
      </Box>
    </Box>
  )

  const tag = (kind: Suggestion['kind']) => {
    const n = suggestions.filter(s => s.kind === kind).length

    return n > 0 ? ` · ${n} suggestion${n === 1 ? '' : 's'}` : ''
  }
  const row = (name: string, tokens: number, share: number, color: string, isMain = false, note = '') => (
    <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm" paddingLeft={isMain ? undefined : 'md'}>
      {edge(
        <Text size="footnote" weight={isMain ? 'medium' : 'regular'} dimColor={!isMain} wrap="truncate-end">
          {name}
          {note !== '' && <Text color="suggestion">{note}</Text>}
        </Text>,
      )}
      <Box flexDirection="row" alignItems="center" gap="sm" flexShrink={0}>
        {Svg !== null && <Svg source={miniSvg(share, color)} alt="" />}
        <Text size="footnote" tabular>
          {shortTokens(tokens)}
        </Text>
      </Box>
    </Box>
  )
  const { live: liveChunks, trimmed: trimmedChunks } = workChunks(v)
  const { kept: keptChunks, folded: foldedChunks } = keptAndFolded(v)
  const liveTokens = tokensOf(liveChunks)
  const trimTokens = tokensOf(trimmedChunks)
  const trimShare = liveTokens + trimTokens > 0 ? trimTokens / (liveTokens + trimTokens) : 0
  const whole = Math.max(1, context)
  const isOverAim = kept.total > settings.keptAim
  // A group of its own, 16 under the strategies, with the context's size
  // beside its title as other titles have their hint.
  const contextSection = (
    <Box flexDirection="column" marginTop="md">
      {titleRow(titleButton(`open-${contextKey}`, 'What fills the context', isContextOpen, toggle(contextKey)), v.context ? `${shortTokens(context)} of ${shortTokens(v.context.window)}` : undefined)}
      {isContextOpen && (
        <Box flexDirection="column" gap="xs" paddingTop="xs">
          {row('Work · what a fold can take', work, work / whole, FULL, true)}
          {row(`Word for word (${liveChunks.length} chunk${liveChunks.length === 1 ? '' : 's'})`, Math.round(work * (1 - trimShare)), (work * (1 - trimShare)) / whole, FULL)}
          {trimmedChunks.length > 0 && row(`Tool calls, stripped (${trimmedChunks.length})`, Math.round(work * trimShare), (work * trimShare) / whole, TRIMMED)}
          {row(`Summaries and kept chunks · ${shortTokens(kept.total)} of ${shortTokens(settings.keptAim)}`, kept.total, kept.total / whole, isOverAim ? WARN : KEPT, true)}
          {keptChunks.length > 0 && row(`Kept word for word (${keptChunks.length})`, kept.keptChunks, kept.keptChunks / whole, KEPT, false, tag('keep-unused'))}
          {foldedChunks.length > 0 && row(`Folded summaries (${foldedChunks.length})`, kept.summaries, kept.summaries / whole, KEPT)}
          {kept.brief > 0 && row('The brief', kept.brief, kept.brief / whole, KEPT)}
          {v.context !== null && v.context.fixed > 0 && row("Claude Code's own · fixed", v.context.fixed, v.context.fixed / whole, FIXED, true)}
          {v.context?.fixedParts.map(p => row(p.name, p.tokens, p.tokens / whole, FIXED, false, /mcp/i.test(p.name) ? tag('connectors') : ''))}
          {isOverAim && (
            <Text size="caption" color="warning">
              Over the aim. Nothing is removed by itself: the suggestions show what could go.
            </Text>
          )}
        </Box>
      )}
    </Box>
  )

  const chunkBar = drawBar(
    elements,
    hasSvg,
    'strip',
    stripParts(v, Math.floor(barColumns / MIN_PART_COLUMNS)),
    // The resting line is the strip's colour key, for the states the chat has.
    [
      'Hover a chunk',
      ...stripKey(v).flatMap(k => [
        '  ',
        <Text color={k.color}>■</Text>,
        ` ${k.label}`,
      ]),
    ],
    barColumns,
  )
  // Fold now sits at the right of the box's title row, the strip under them.
  const strip = (
    <Box flexDirection="column" gap="xs">
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
        {edge(<Text wrap="truncate-end">Chat, oldest → newest</Text>)}
        <Button key="fold-now" label={isFolding ? 'Folding…' : 'Fold now'} onPress={foldNow} />
      </Box>
      {edge(chunkBar)}
    </Box>
  )

  // A suggestion's card.
  const suggestionCard = (s: Suggestion) => (
    <Box flexDirection="column" borderStyle="round" borderDimColor padding="sm" marginTop="xs">
      <Box flexDirection="row" justifyContent="space-between" alignItems="flex-start" gap="sm">
        <Box flexDirection="column" flexShrink={1}>
          <Text weight="medium">{s.title}</Text>
          <Text size="footnote" dimColor>
            {s.detail}
          </Text>
        </Box>
        {/* The buttons sit in one row; a fragment would stack them. */}
        <Box flexDirection="row" gap="xs" flexShrink={0}>
          {s.kind === 'keep-unused' && [
            <Button key={`sum-${s.id}`} label="Summarise it" onPress={() => void summariseNow($, s.chunkIds[0]!)} />,
            <Button key={`keep-${s.id}`} label="Not now" onPress={() => void snooze($, s.id, 3, s.title)} />,
          ]}
          {s.kind === 'connectors' && <Button key="connectors-ok" label="Got it" onPress={() => void snooze($, s.id, 1_000_000, s.title)} />}
        </Box>
      </Box>
    </Box>
  )

  // A way to cut what every message reads again (trims.ts): its title and
  // saving, opened to show exactly what Do it changes; nothing changes until
  // it is pressed.
  const trimCard = (t: Trim) => {
    const key = `trim:${t.id}`
    const isOpen = opened.has(key)

    return (
      <Box flexDirection="column" borderStyle="round" borderDimColor padding="sm" marginTop="xs">
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
          <Box flexDirection="column" flexShrink={1} minWidth={0}>
            {titleButton(`open-${key}`, `${t.title} · saves ~${shortTokens(t.saves)} a message`, isOpen, toggle(key))}
          </Box>
          {/* Got it puts any row away, one with Do it too. */}
          <Box flexDirection="row" gap="xs" flexShrink={0}>
            <Button key={`ok-${t.id}`} {...(t.canDo ? { plain: true, dimColor: true } as const : {})} label="Got it" onPress={() => void snooze($, t.id, 1_000_000, t.title)} />
            {t.canDo && <Button key={`do-${t.id}`} label="Do it" onPress={() => void doTrim($, v, t.id)} />}
          </Box>
        </Box>
        {isOpen && (
          <Box flexDirection="column" gap="xs" paddingTop="xs">
            <Text size="footnote" dimColor>
              {t.how}
            </Text>
            <Text size="footnote" wrap="truncate-middle">
              {t.canDo ? `Changes ${t.where}` : `Where: ${t.where}`}
            </Text>
            {t.changes.map((c, i) => (
              <Box key={`change-${t.id}-${i}`} flexDirection="column">
                <Text size="footnote" dimColor>
                  − {c.before}
                </Text>
                <Text size="footnote" color={LIGHT}>
                  + {c.after}
                </Text>
              </Box>
            ))}
            {t.canDo && (
              <Text size="caption" dimColor>
                Nothing changes until Do it is pressed. Folio keeps a backup and offers Undo here.
              </Text>
            )}
          </Box>
        )}
      </Box>
    )
  }
  // A change made with Do it, with its Undo.
  const appliedCard = (a: Applied) => (
    <Box flexDirection="column" borderStyle="round" borderDimColor padding="sm" marginTop="xs">
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
        <Box flexDirection="column" flexShrink={1} minWidth={0}>
          <Text weight="medium">Done: {a.title}</Text>
          <Text size="footnote" dimColor wrap="truncate-middle">
            Changed {a.file} · backup {a.backup}
          </Text>
        </Box>
        <Button key={`undo-${a.id}`} label="Undo" onPress={() => void undoTrim($, v, a.id)} />
      </Box>
    </Box>
  )

  // Suggestions, shown only while there are some.
  const isSuggestionsOpen = opened.has('suggestions')
  const suggestionCount = suggestions.length + trimState.rows.length + trimState.applied.length
  const suggestionSection =
    suggestionCount === 0
      ? null
      : {
          isOpen: isSuggestionsOpen,
          node: [
            titleRow(titleButton('open-suggestions', `Suggestions · ${suggestionCount}`, isSuggestionsOpen, toggle('suggestions')), trimState.rows.length > 0 ? 'ways to save on every message' : 'ways to save 2k or more'),
            isSuggestionsOpen && edge(...trimState.rows.map(trimCard), ...trimState.applied.map(appliedCard), ...suggestions.map(suggestionCard)),
          ],
        }

  // To-dos: the brief's newest open items with their ids, so what is
  // still to do sits at the top; the rest follow in the brief's To-dos.
  // The brief is worked out once a draw, here, and its lists read from it.
  const ledgerTasks = cappedBrief(v.ledger, v.tasks)
  // The brief holds the newest to-dos up to its cap; older ones past it
  // are only in the ledger.
  const pastCap = ledgerTasks.more.task ?? 0
  const openCount = ledgerTasks.openTasks.length + pastCap
  const openShown = isSectionShut('open-tasks') ? [] : ledgerTasks.openTasks.slice(0, OPEN_TASKS_SHOWN)
  const inBrief = ledgerTasks.openTasks.length - openShown.length
  // Shown only while something is open.
  const openTasks =
    openCount === 0
      ? null
      : {
          isOpen: openShown.length > 0,
          node: [
            titleRow(sectionTitle('open-tasks', `To-dos · ${openCount}`), 'the newest open items from the ledger'),
            openShown.length > 0 && (
              <Box flexDirection="column" paddingTop="xs">
                {edge(
                  ...openShown.map(x => (
                    <Box flexDirection="row" alignItems="flex-start" gap="sm">
                      <Box width={TASK_ID_COLUMNS} flexShrink={0}>
                        <Text size="footnote" dimColor>
                          {x.id}
                        </Text>
                      </Box>
                      <Text size="footnote" wrap="truncate-end">
                        {x.text}
                      </Text>
                    </Box>
                  )),
                  openCount > openShown.length && (
                    <Text size="caption" dimColor>
                      + {inBrief} more in the brief's To-dos{pastCap > 0 ? `, and ${pastCap} older ${pastCap === 1 ? 'one' : 'ones'} only in the ledger` : ''}
                    </Text>
                  ),
                )}
              </Box>
            ),
          ],
        }

  // A long list shows a page at a time, with Previous and Next and the range
  // in view, so a long list never makes the panel's drawing too big for the
  // app (which would stop the buttons answering). The first page is short;
  // the page in view is kept in the open list as "<name>:+<page>".
  const pageOf = (name: string) => Number([...opened].find(x => x.startsWith(`${name}:+`))?.slice(name.length + 2) ?? 0)
  const setPage = (name: string, at: number) => () =>
    void update($, open, list => [...list.filter(x => !x.startsWith(`${name}:+`)), ...(at > 0 ? [`${name}:+${at}`] : [])])
  const pager = (name: string, total: number, first: number, page: number) => {
    const last = total <= first ? 0 : Math.ceil((total - first) / page)
    const at = Math.min(pageOf(name), last)
    const start = at === 0 ? 0 : first + (at - 1) * page
    const end = Math.min(total, at === 0 ? first : start + page)
    const back = at === 1 ? first : page
    const ahead = Math.min(page, total - end)

    return {
      start,
      end,
      controls:
        total > first ? (
          <Box flexDirection="row" gap="xs" alignItems="center">
            {edge(
              <Text size="caption" dimColor>
                {start + 1}–{end}
              </Text>,
            )}
            {at > 0 && <Button key={`${name}:prev`} plain dimColor label={`Previous ${back}`} onPress={setPage(name, at - 1)} />}
            {ahead > 0 && <Button key={`${name}:next`} plain dimColor label={`Next ${ahead}`} onPress={setPage(name, at + 1)} />}
          </Box>
        ) : null,
    }
  }
  // Each kind of entry Folio makes now, with its mark: an icon where the
  // surface draws pictures, a text mark on the terminal. An older Folio's
  // tidies and pins stay in the saved list, not shown.
  const icon: Partial<Record<Activity['kind'], string>> = { fold: '⇲', trim: '✂', recall: '⌕', undo: '↺', choice: '✓', snooze: '◌', pack: '▣', import: '▣' }
  const iconSvg: Partial<Record<Activity['kind'], string>> = { ...ACTIVITY_ICONS, import: ACTIVITY_ICONS.pack }
  const entries = v.activity.filter(a => icon[a.kind] !== undefined)
  // An entry: its mark in a column of its own on the text edge, centred on
  // the first line; its words (strings and Text only), the arrow after them
  // when it opens; and the lines under them, on the words' edge. On the
  // terminal the mark is the first letter of the words.
  const ICON_PX = 14
  const entry = (kind: Activity['kind'], words: RenderChildren, opener: RenderChildren, ...under: RenderChildren[]) =>
    edge(
      <Box flexDirection="row" gap="xs" minWidth={0}>
        {Svg !== null && (
          <Box height={1} flexDirection="row" alignItems="center" flexShrink={0}>
            <Svg source={iconSvg[kind]!} alt="" width={ICON_PX} height={ICON_PX} />
          </Box>
        )}
        <Box flexDirection="column" flexShrink={1} minWidth={0}>
          <Box flexDirection="row" alignItems="center" gap="xs" minWidth={0}>
            <Text wrap="truncate-end">
              {Svg === null && `${icon[kind]} `}
              {words}
            </Text>
            {opener}
          </Box>
          {under}
        </Box>
      </Box>,
    )
  // Rows under an entry, on its words' edge: past its mark's column where one is drawn.
  const underEntry = (...rows: RenderChildren[]) =>
    edge(
      <Box flexDirection="row" gap="xs" minWidth={0}>
        {Svg !== null && <Svg source={insetSvg(ICON_PX)} alt="" width={ICON_PX} height={1} />}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          {rows}
        </Box>
      </Box>,
    )
  // The activity, newest first, a page at a time, so an older fold can still be found and undone.
  const activityPages = pager('activity', entries.length, ACTIVITY_SHOWN, ACTIVITY_SHOWN)
  const isActivityOpen = !isSectionShut('activity')
  const activityRows = (isActivityOpen ? entries.slice(activityPages.start, activityPages.end) : []).map(a => {
        // An older Folio's tidied side messages are left out of the list.
        const items = (a.items ?? []).filter(item => item.kind === 'chunk')
        const isOpen = opened.has(`act:${a.id}`)
        // Undo stays while a chunk of the entry is still out, not restored
        // yet. An entry from before entries listed their items goes by its chunks.
        const isOut = (id: string) => {
          const c = chunkOf(v, id)

          return c !== undefined && isUndoable(c)
        }
        const canUndo = (a.kind === 'fold' || a.kind === 'trim') && (items.length > 0 ? items.some(item => isOut(item.chunkId)) : a.chunkIds.some(isOut))
        const canUndoChoice =
          (a.kind === 'choice' && a.chunkIds.some(id => v.chunks.find(c => c.id === id && c.decision === a.choice && c.status !== 'folded' && c.status !== 'compacted'))) ||
          (a.kind === 'snooze' && a.suggestion !== undefined && v.snoozed[a.suggestion] !== undefined)
        const shown = items.slice(0, ENTRY_ITEMS_SHOWN)
        // Its words: the parts it names, then what it did. (A list, not a
        // fragment, which the panel would draw as a box inside the text.)
        const words = [entryRef(v, a) && <Text dimColor>{entryRef(v, a)} </Text>, oldWords(a.text)]
        // A fold's cost and payback (rereads.ts paybackOf), short so the line fits.
        const paid = a.kind === 'fold' ? paybackOf(v.foldDrops ?? [], a.fold, v.real.requests) : ''
        // A choice whose chunk Claude Code's own compaction has since taken.
        const isTakenSince = a.kind === 'choice' && a.chunkIds.length > 0 && a.chunkIds.every(id => chunkOf(v, id)?.status === 'compacted')
        // A recall is one line: what came back, the parts it read, and when.
        if (a.kind === 'recall') {
          const { line, parts } = recallLine(v, a)

          return (
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm" paddingY="xs">
              {entry('recall', [line, parts !== '' && <Text dimColor> · {parts}</Text>], null)}
              <Box flexShrink={0}>
                <Text size="footnote" dimColor>
                  {ago(a.at)}
                </Text>
              </Box>
            </Box>
          )
        }

        return (
          <Box flexDirection="column" paddingY="xs">
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
              {entry(
                a.kind,
                words,
                items.length > 0 && <Button key={`act-${a.id}`} plain dimColor label={arrow(isOpen)} onPress={toggle(`act:${a.id}`)} />,
                <Text size="footnote" dimColor wrap="truncate-end">
                  {ago(a.at)}
                  {a.detail ? ` · ${isTakenSince ? 'since compacted by Claude Code; recall still reads it' : paid === '' ? oldWords(a.detail) : oldWords(a.detail).replace(' tokens out', ' out')}` : ''}
                  {paid === '' ? '' : ` · ${paid}`}
                </Text>,
              )}
              {canUndo && <Button key={`undo-${a.id}`} plain dimColor label={items.length > 1 ? 'Undo all' : 'Undo'} onPress={said(() => (items.length > 0 ? undoEntry($, a.id) : undo($, a.chunkIds)), 'Undone: back word for word')} />}
              {canUndoChoice && <Button key={`undo-choice-${a.id}`} plain dimColor label="Undo" onPress={said(() => (a.kind === 'snooze' ? undoSnooze($, a.id) : undoChoice($, a.id)), 'Undone')} />}
            </Box>
            {isOpen && (
              <Box flexDirection="column" marginTop="xs">
                {underEntry(
                  ...shown.map(item => {
                    const c = chunkOf(v, item.chunkId)
                    const canRestore = c !== undefined && isUndoable(c)

                    return (
                      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
                        <Text size="footnote" wrap="truncate-end">
                          {c && <Text dimColor>{partNo(c)} </Text>}
                          {item.text}
                          <Text dimColor> · {item.detail}</Text>
                        </Text>
                        {canRestore && <Button key={`restore-${a.id}-${item.chunkId}`} label="Restore" onPress={said(() => undo($, [item.chunkId]), `Restored “${item.text}” word for word`)} />}
                      </Box>
                    )
                  }),
                  items.length > shown.length && (
                    <Text size="caption" dimColor>
                      + {items.length - shown.length} more
                    </Text>
                  ),
                )}
              </Box>
            )}
          </Box>
        )
  })
  const activity = {
    isOpen: isActivityOpen,
    node: [
      titleRow(sectionTitle('activity', 'Recent activity')),
      isActivityOpen && (
        <Box flexDirection="column" paddingTop="xs">
          {entries.length === 0 &&
            edge(
              <Text size="footnote" dimColor wrap="truncate-end">
                Nothing yet. Folds, strips, recalls and your choices show here.
              </Text>,
            )}
          {activityRows}
          {activityPages.controls}
        </Box>
      ),
    ],
  }

  // Newest first, as the ledger keeps them.
  const lines = (items: LedgerItem[]) => items.map(x => x.text)
  const brief: BriefLines = { rules: lines(ledgerTasks.rules), decisions: lines(ledgerTasks.decisions), terms: lines(ledgerTasks.terms), files: lines(ledgerTasks.files), openTasks: lines(ledgerTasks.openTasks) }
  // The brief: one line per list, each opening to its first items, then more
  // a page at a time.
  const listItems = (name: string, items: string[], shown: number) => {
    const { start, end, controls } = pager(name, items.length, shown, LIST_PAGE)

    return (
      <Box flexDirection="column" paddingLeft="md" paddingTop="xs" gap="xs">
        {edge(<Text size="footnote">{items.slice(start, end).map(item => `• ${item}`).join('\n')}</Text>)}
        {controls}
      </Box>
    )
  }
  // The brief's title, its hint beside it; then one row per list, 8 apart,
  // and 16 after one that is open.
  const isBriefOpen = !isSectionShut('brief')
  const briefLists = BRIEF_LABELS.filter(([key]) => isBriefOpen && brief[key].length > 0).map(([key, name]) => {
    const id = `brief:${key}`

    return {
      isOpen: opened.has(id),
      node: [
        <Button key={`open-${id}`} plain dimColor label={`${name[0]!.toUpperCase()}${name.slice(1)} · ${brief[key].length} ${arrow(opened.has(id))}`} onPress={toggleOne(id)} />,
        opened.has(id) && listItems(id, brief[key], BRIEF_SHOWN),
      ],
    }
  })
  const briefSection = (
    <Box flexDirection="column">
      {titleRow(sectionTitle('brief', 'The brief'), 'always kept · newest first')}
      {isBriefOpen && (
        <Box flexDirection="column" paddingTop="xs">
          {stack(briefLists)}
          {BRIEF_LABELS.every(([key]) => brief[key].length === 0) &&
            edge(
              <Text size="footnote" dimColor wrap="truncate-end">
                Empty so far: it fills as chunks are summarised.
              </Text>,
            )}
        </Box>
      )}
    </Box>
  )


  // The newest part, which is still growing.
  const newestId = v.chunks.reduce<ChunkRecord | null>((n, c) => (n === null || c.order > n.order ? c : n), null)?.id
  const chunkCard = (c: ChunkRecord) => {
    if (!isShort && !isShut && c.sections.some(s => s.points.length > 0)) drew.points = true

    return (
      <Box flexDirection="column" borderStyle="round" borderDimColor padding="sm" marginTop="xs">
        {/* What can be done with it comes first, above its summary. */}
        <Box flexDirection="row" gap="xs" marginBottom="xs">
          {c.status === 'compacted' ? (
            <Text size="footnote" dimColor>
              Claude Code's own compaction took this out of the chat. Recall still reads its original.
            </Text>
          ) : c.status === 'folded' && c.decision !== 'keep' ? (
            <Button key={`restore-${c.id}`} label="Restore word for word" onPress={said(() => undo($, [c.id]), `Restored ${quote(c)} word for word`)} />
          ) : (
            [
              <Button key={`keep-chunk-${c.id}`} label="Keep word for word" {...choice(c.decision === 'keep')} onPress={said(() => decide($, c.id, 'keep'), `Kept ${quote(c)} word for word`)} />,
              // A restored chunk (folded, kept word for word) goes back to its
              // summary: the chat is rebuilt for it, and its size saved again.
              <Button
                key={`fold-chunk-${c.id}`}
                label="Fine to fold"
                {...choice(c.decision === 'fold')}
                onPress={c.status === 'folded' ? said(() => summariseNow($, c.id), `${quote(c)} goes back to its summary`) : said(() => decide($, c.id, 'fold'), `${quote(c)} folds with the rest`)}
              />,
            ]
          )}
        </Box>
        <Text>
          {c.summary ||
            (c.id === newestId
              ? 'The newest chunk: still growing, so not summarised yet. Haiku summarises it once the next chunk starts.'
              : 'Not summarised yet: Haiku is on its way to it.')}
        </Text>
        {isShut && c.sections.length > 0 && (
          <Text size="footnote" dimColor>
            Its {c.sections.length} sections are too long to show here with everything else. Shut the other sections, or ask Claude to recall them.
          </Text>
        )}
        {(isShut ? [] : c.sections).map(s => (
          <Box flexDirection="column" marginTop="xs">
            <Text size="footnote" weight="medium">
              {s.heading}
            </Text>
            {s.body !== '' && (
              <Text size="footnote" dimColor>
                {s.body}
              </Text>
            )}
            {(isShort ? [] : s.points).map(point => (
              <Text size="footnote" dimColor>
                • {point}
              </Text>
            ))}
          </Box>
        ))}
        {BRIEF_LABELS.filter(([key]) => !isShut && c.brief[key].length > 0).map(([key, name]) => (
          <Box flexDirection="column" marginTop="xs">
            <Text size="footnote" weight="medium">
              {name[0]!.toUpperCase()}
              {name.slice(1)}
            </Text>
            {c.brief[key].slice(0, CHUNK_LIST_SHOWN).map(item => (
              <Text size="footnote" dimColor>
                • {item}
              </Text>
            ))}
            {c.brief[key].length > CHUNK_LIST_SHOWN && (
              <Text size="caption" dimColor>
                + {c.brief[key].length - CHUNK_LIST_SHOWN} more in the brief
              </Text>
            )}
          </Box>
        ))}
      </Box>
    )
  }
  // A part's row: its number, its name (which opens its card) and how it stands.
  const partRow = (c: ChunkRecord) => (
    <Box flexDirection="column" paddingY="xs">
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
        {edge(
          // A long name is cut at the size column, never drawn under it.
          <Box flexDirection="row" alignItems="center" gap="sm" minWidth={0} overflow="hidden">
            {/* The part's number, the one recall and Claude's history use, in a
                column of its own width so the names start on one edge. */}
            <Box width={TASK_ID_COLUMNS} flexShrink={0}>
              <Text size="footnote" dimColor>
                {partNo(c)}
              </Text>
            </Box>
            <Button key={`chunk-${c.id}`} plain label={`${chunkTitle(c, c.id === newestId)} ${arrow(openId === c.id)}`} onPress={() => void update($, openChunk, o => (o === c.id ? null : c.id))} />
          </Box>,
        )}
        <Box flexShrink={0}>
          <Text size="footnote" dimColor>
            {sizeText(v, c)} · {chunkState(c)}
            {c.recalls > 0 ? ` · recalled ${c.recalls}×` : ''}
          </Text>
        </Box>
      </Box>
      {openId === c.id && chunkCard(c)}
    </Box>
  )
  // The tasks, newest first, a page at a time. One task opens at a time (as
  // "chunks:task:<id>", with its page after it), to its parts, newest first, a
  // page at a time; with one part opened, the task shows just that part.
  const groups = taskGroups(v)
  // A run of a task's numbers goes on over an empty chunk's, which no row shows.
  const emptyNos = new Set(v.chunks.filter(c => !isShown(c)).map(partNo))
  const taskPages = pager('chunks', groups.length, CHUNKS_SHOWN, CHUNKS_SHOWN)
  const taskKey = (g: TaskGroup) => `chunks:task:${g.key}`
  const isInTask = (x: string, key: string) => x === key || x.startsWith(`${key}:`)
  const toggleTask = (g: TaskGroup) => () => {
    const key = taskKey(g)
    void update($, openChunk, () => null)
    void update($, open, list => (list.includes(key) ? list.filter(x => !isInTask(x, key)) : [...list.filter(x => !x.startsWith('chunks:task:')), key]))
  }
  // An opened task stands alone, the others hidden until Back (as a chunk
  // opened in it does): less to draw.
  const openGroup = groups.find(g => opened.has(taskKey(g)))
  const taskRow = (g: TaskGroup) => {
    const isOpen = opened.has(taskKey(g))
    const opening = isOpen && openId !== null ? g.parts.find(c => c.id === openId) : undefined
    const partPages = pager(taskKey(g), g.parts.length, CHUNKS_SHOWN, CHUNKS_SHOWN)
    const numbers = g.parts.map(partNo)

    return (
      <Box flexDirection="column" paddingY="xs">
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
          {edge(
            // A long title is cut at the parts column, never drawn under it.
            <Box flexDirection="row" alignItems="center" gap="sm" minWidth={0} overflow="hidden">
              <Box width={TASK_ID_COLUMNS} flexShrink={0}>
                <Text size="footnote" dimColor>
                  {g.id}
                </Text>
              </Box>
              <Button key={`task-${g.key}`} plain label={`${g.title} ${arrow(isOpen)}`} onPress={toggleTask(g)} />
            </Box>,
          )}
          <Box flexShrink={0}>
            <Text size="footnote" dimColor>
              {numbers.length === 1 ? 'chunk' : 'chunks'} {runs(numbers, k => emptyNos.has(k))}
              {numbers.length > 1 ? ` · ${numbers.length} chunks` : ''}
              {g.status === null ? '' : ` · ${statusWord(g.status)}`}
              {` · ${foldState(g.parts)}`}
            </Text>
          </Box>
        </Box>
        {isOpen && (
          <Box flexDirection="column" paddingLeft="md">
            {(opening !== undefined ? [opening] : g.parts.slice(partPages.start, partPages.end)).map(partRow)}
            {opening !== undefined && (
              <Button key="chunks-back" plain dimColor label={`← Back to all ${g.parts.length} chunks ${g.id === '' ? 'with no task' : `of ${g.id}`}`} onPress={() => void update($, openChunk, () => null)} />
            )}
            {opening === undefined && partPages.controls}
          </Box>
        )}
      </Box>
    )
  }
  const tasks = (
    <Box flexDirection="column">
      {edge(<Text wrap="truncate-end">Tasks · newest first</Text>)}
      <Button key="open-chunks" plain dimColor label={`Browse all ${groups.length} task${groups.length === 1 ? '' : 's'} ${arrow(opened.has('chunks'))}`} onPress={toggleOne('chunks')} />
      {opened.has('chunks') && (openGroup !== undefined ? [openGroup] : groups.slice(taskPages.start, taskPages.end)).map(taskRow)}
      {opened.has('chunks') && openGroup !== undefined && (
        <Button key="tasks-back" plain dimColor label={`← Back to all ${groups.length} task${groups.length === 1 ? '' : 's'}`} onPress={toggleTask(openGroup)} />
      )}
      {opened.has('chunks') && openGroup === undefined && taskPages.controls}
    </Box>
  )

  // The boxes: the context; the chat's parts, with its tasks under the strip
  // or in a box of their own after it; the to-dos and what happened; the
  // brief; and FolioPack. While FolioPack is open only the top two stay, the
  // tasks left out.
  const card = (...children: RenderChildren[]) => (
    <Box flexDirection="column" borderStyle="round" borderDimColor paddingX="md" paddingY="sm" marginTop="md">
      {children}
    </Box>
  )
  const isPinned = layout.footer === 'pinned'
  // A thin rule across the panel over a pinned footer: a line one pixel high
  // (5% of a line) in the middle of its own line.
  const rule = (
    <Box height={1} flexDirection="column" justifyContent="center" marginTop="md">
      <Box height="5%" backgroundColor={QUIET_LINE} />
    </Box>
  )

  // FolioPack's section, drawn first (the boxes go bottom first, below).
  const packBox = await packSection($, elements, draws, Client, v, status, packedState, draft, opened, toggle, pager, isPinned, barColumns)

  // The boxes are laid out bottom first (column-reverse, packed to the top),
  // so the context's box comes last and its saving box (shut by a press
  // elsewhere, register.tsx's ui.press hook) lies over the boxes under it; within
  // that box, What fills the context goes first for the same reason.
  return (
    <Box flexDirection="column" padding="sm" minHeight={rows} minWidth={MIN_PANEL_COLUMNS}>
      <Box flexDirection="column-reverse" justifyContent="flex-end" flexGrow={1}>
        {packBox}
        {isPinned && rule}
        {/* Pinned, FolioPack sits at the very bottom of the panel under its rule and grows upward. */}
        {isPinned && <Box flexGrow={1} />}
        {!isPacking && card(briefSection)}
        {!isPacking && card(stack([openTasks, suggestionSection, activity]))}
        {layout.tasks === 'own' && !isPacking && card(tasks)}
        {card(strip, layout.tasks === 'chat' && !isPacking && <Box flexDirection="column" marginTop="md">{tasks}</Box>)}
        {/* The header comes last in the tree and shows on top (column-reverse): the panel paints a box only over
            what it draws before it, so the mode buttons' hover notes cover the meter's card under them. */}
        <Box flexDirection="column-reverse">
          <Box flexDirection="column-reverse" borderStyle="round" borderDimColor paddingX="md" paddingY="sm" marginTop="md">
            {contextSection}
            {meter}
          </Box>
          {isShut && (
            <Text size="footnote" color="warning">
              Too much was open to show at once, so only the chunks and FolioPack stay open, in brief.
            </Text>
          )}
          {header}
        </Box>
      </Box>
    </Box>
  )
}
