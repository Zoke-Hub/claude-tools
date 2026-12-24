// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { expect, test as kitTest } from 'claude-code/testing'

import { boxesShutFor } from '../hooks/panelboxes'
import { foldRows } from '../hooks/panelwords'
import { noteRecallRead, noteShortened, paybackOf, resetReplayNotes, takeReplayNotes } from '../hooks/rereads'
import { addLightCall, dollarsOf, EMPTY_SAVING, foldCostOf, fromLog, otherWayOf, plainBreakdown, replayChat, stepRequest } from '../hooks/saving'
import type { RequestUsage } from '../hooks/saving'
import type { RealSaving } from '../types'
import { openPanel, savedView, start, stubEngine, test } from './engine'
import { ISO, LOG_LINES, MIN, TRANSCRIPT_LINES } from './saving-chat'

// The real saving counted request by request (Zoke, 2026-12-12): each request
// once, shortened outputs and recall's read-backs replayed, the plain-token
// figure beside the priced one, and each fold's cost and payback.

const q = (minute: number, cacheRead: number, cacheWrite: number, extra: Partial<RequestUsage> = {}): RequestUsage => ({ at: minute * MIN, input: 0, cacheRead, cacheWrite, output: 100, isFoldResult: false, ...extra })
const replayed = (transcript: readonly string[], log: readonly string[]) => {
  const r = replayChat(fromLog(log), { window: 100_000 })
  for (const line of transcript) r.line(line)

  return r.end()
}

kitTest("what one session noted for its next request doesn't reach the next session's first request (clean-up 2026-12-18)", () => {
  noteShortened('abcd1234', 1000, 40_000, 4_000)
  noteRecallRead(8_000, null, ['abcd1234'])
  resetReplayNotes()
  expect(takeReplayNotes()).toEqual({})
})

kitTest('a request copied into the record (a chat carried on under a new id) is counted once', () => {
  const plain = replayed(TRANSCRIPT_LINES, LOG_LINES)
  // The first two requests copied after the compaction's mark, as a carried-on chat holds them.
  const mark = TRANSCRIPT_LINES.findIndex(l => l.includes('compact_boundary'))
  const copies = TRANSCRIPT_LINES.slice(1, 4).filter(l => l.includes('"m0"') || l.includes('"m1"'))
  const copied = [...TRANSCRIPT_LINES.slice(0, mark + 1), ...copies, ...TRANSCRIPT_LINES.slice(mark + 1), copies[0]!]
  const s = replayed(copied, LOG_LINES)
  expect(s.requests).toBe(plain.requests)
  expect(s.folds).toBe(1)
  expect(s.real).toBe(plain.real)
  expect(s.other).toBe(plain.other)
  expect(s.realPlain).toBe(plain.realPlain)
})

kitTest("a shortened output's cut part grows the other two ways, never the real one", () => {
  const way = otherWayOf(100_000, 20_000)
  const first = stepRequest(EMPTY_SAVING, q(0, 0, 50_000), way)
  const plain = stepRequest(first, q(1, 50_000, 5_000), way)
  const cut = stepRequest(first, q(1, 50_000, 5_000, { cut: 10_000 }), way)
  expect(cut.real).toBe(plain.real)
  expect(cut.realPlain).toBe(plain.realPlain)
  expect(cut.otherContext - plain.otherContext).toBe(10_000)
  expect(cut.neverContext - plain.neverContext).toBe(10_000)
  expect(cut.neverPlain - plain.neverPlain).toBe(10_000)
  expect(cut.other).toBeGreaterThan(plain.other)
  // From the log: a shorten line's cut part (characters less shown, at 4 a token) lands on the next request.
  const line = JSON.stringify({ at: ISO(0.5), chat: 'test-session', kind: 'shorten', id: 'abcd1234', chars: 44_000, shown: 4_000 })
  expect(fromLog([line]).cuts).toEqual([{ at: Date.parse(ISO(0.5)), id: 'abcd1234', tokens: 10_000 }])
  const withCut = replayed(TRANSCRIPT_LINES, [...LOG_LINES, line])
  const without = replayed(TRANSCRIPT_LINES, LOG_LINES)
  expect(withCut.real).toBe(without.real)
  expect(withCut.never).toBeGreaterThan(without.never)
})

kitTest("a recall's read-back is skipped where its text is still in the replay's context, and counted where Claude Code compacted it away", () => {
  const way = otherWayOf(100_000, 20_000)
  const first = stepRequest(EMPTY_SAVING, q(0, 0, 50_000), way)
  // The request after a recall call alone: 6k grew, 5k of it the recall's result.
  const read = (from: number | null, s: RealSaving = first) => stepRequest(s, q(10, 50_000, 6_000, { recall: { tokens: 5_000, from, isExtra: true } }), way)
  // No compaction yet: both ways skip it, and neither grows.
  const kept = read(5 * MIN)
  expect(kept.other).toBe(first.other)
  expect(kept.never).toBe(first.never)
  expect(kept.otherContext).toBe(50_000)
  expect(kept.neverContext).toBe(50_000)
  expect(kept.real).toBeGreaterThan(first.real)
  // Claude Code compacted at minute 8: text from minute 5 is gone there, so it counts; never compacting still skips it.
  const compacted = { ...first, otherCompactAt: 8 * MIN }
  const gone = read(5 * MIN, compacted)
  expect(gone.other).toBeGreaterThan(compacted.other)
  expect(gone.otherContext).toBe(56_000)
  expect(gone.never).toBe(compacted.never)
  // Text from after that compaction is still there: skipped. Not known: taken as still there.
  expect(read(9 * MIN, compacted).other).toBe(compacted.other)
  expect(read(null, compacted).other).toBe(compacted.other)
  // A request that also read other tools' results counts, less the recall's tokens.
  const mixed = stepRequest(first, q(10, 50_000, 6_000, { recall: { tokens: 5_000, from: null, isExtra: false } }), way)
  expect(mixed.neverContext).toBe(51_000)
  // From the transcript: the call and its result, placed by the log line's call id and what it read.
  const call = JSON.stringify({ type: 'assistant', timestamp: ISO(80), message: { id: 'r1', model: 'claude-opus-5-5', content: [{ type: 'tool_use', id: 'toolu_r1', name: 'mcp__folio__recall', input: {} }], usage: { input_tokens: 0, cache_read_input_tokens: 55_000, cache_creation_input_tokens: 100, output_tokens: 50 } } })
  const result = JSON.stringify({ type: 'user', timestamp: ISO(80.1), message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_r1', content: 'x'.repeat(20_000) }] } })
  const after = JSON.stringify({ type: 'assistant', timestamp: ISO(80.2), message: { id: 'r2', model: 'claude-opus-5-5', usage: { input_tokens: 0, cache_read_input_tokens: 55_100, cache_creation_input_tokens: 5_100, output_tokens: 50 } } })
  const logged = JSON.stringify({ at: ISO(80.1), chat: 'test-session', kind: 'recall', callId: 'toolu_r1', from: ISO(1), outputs: [], agent: 'main' })
  const placed = replayed([...TRANSCRIPT_LINES, call, result, after], [...LOG_LINES, logged])
  expect(placed).toMatchObject({ readBacks: 1, guessed: 0 })
  // The made-up chat's other way compacted (minute 74): text from minute 1 is gone there, so the read-back counts.
  const base = replayed([...TRANSCRIPT_LINES, call], LOG_LINES)
  expect(placed.never).toBe(base.never)
  expect(placed.other).toBeGreaterThan(base.other)
  // An older log line that doesn't say what it read: taken as still in context, and counted as a guess.
  const guessed = replayed([...TRANSCRIPT_LINES, call, result, after], LOG_LINES)
  expect(guessed).toMatchObject({ readBacks: 1, guessed: 1 })
  expect(guessed.other).toBe(base.other)
})

kitTest('the four plain-token lines add up exactly', () => {
  const way = otherWayOf(100_000, 20_000)
  const chat = [q(0, 0, 50_000), q(1, 50_000, 30_000), q(2, 20_000, 10_000, { isFoldResult: true }), q(72, 0, 40_000), q(73, 40_000, 10_000), q(74, 50_000, 5_000, { cut: 3_000 })]
  let s = EMPTY_SAVING
  for (const x of chat) s = stepRequest(s, x, way)
  s = addLightCall(s, 1000, 100)
  const own = s.realPlain - s.lightPlain
  expect(own).toBe(chat.reduce((n, x) => n + x.cacheRead + x.cacheWrite + x.output, 0))
  expect(s.lightPlain).toBe(1100)
  const folding = s.neverPlain - own
  expect(folding - s.lightPlain - (s.neverPlain - s.otherPlain)).toBe(s.otherPlain - s.realPlain)
  expect(plainBreakdown(s).map(r => r.label)).toEqual(['Saved by folding', 'Summary cost', 'If Claude Code alone', 'Total saving'])
  expect(plainBreakdown(s).every(r => r.tip.length > 0 && r.tip.length <= 48)).toBe(true)
})

test('the saving box opens on its priced lines; its switch swaps to the four plain-token lines, and it opens priced again', async ($, on) => {
  const saving = { ...EMPTY_SAVING, real: 4_000_000, other: 164_000_000, never: 172_000_000, rewrites: 1_400_000, light: 600_000, realPlain: 3_000_000, otherPlain: 9_000_000, neverPlain: 12_000_000, lightPlain: 200_000, lightCalls: 30, requests: 25, folds: 2, lastTokens: 300_000 }
  stubEngine(on, { files: savedView({ chunks: [{ id: 'c0', order: 0, title: 'T', topic: 't', tokens: 10_000, isSummarised: true, status: 'live' }], savedTokens: 150_000, foldDrops: [{ drop: 100_000, at: 10 }], saving, savingBackfilled: true, real: { ratio: null, requests: 25, lastFold: 10, lastAt: null, tokens: 300_000, pending: null } }) })
  await start($)
  const ui = await openPanel($, { columns: 100, rows: 60 })
  await ui.press({ key: 'saving-figure' })
  const box = async () => (await ui.find({ key: 'folio-saving-box' }))?.text ?? ''
  expect(await box()).toContain('Cache rewrites')
  expect(await ui.find({ key: 'saving-row-4' })).toBeTruthy()
  // Under the total, the same in dollars: 160M in dollars a million tokens times tokens.
  expect(await box()).toContain('In dollars')
  expect(await box()).toContain('$160')
  expect(dollarsOf(1_204_400_000)).toBe('$1,204')
  expect(dollarsOf(-12_000_000)).toBe('−$12')
  await ui.press({ key: 'saving-tokens' })
  // Never 12M less the chat's 2.8M; Folio's own 200k; never less Claude Code alone 3M; 9M less 3M.
  for (const line of ['Saved by folding', '9.2M', 'Summary cost', '−200.0k', 'If Claude Code alone', '−3.0M', 'Total saving', '6.0M']) expect(await box()).toContain(line)
  expect(await box()).not.toContain('Cache rewrites')
  expect(await ui.find({ key: 'saving-row-4' })).toBeFalsy()
  expect(await box()).not.toContain('In dollars')
  await ui.press({ key: 'saving-cost' })
  expect(await box()).toContain('Cache rewrites')
  await ui.press({ key: 'saving-tokens' })
  await ui.press({ key: 'saving-close' })
  await ui.press({ key: 'saving-figure' })
  expect(await box()).toContain('Cache rewrites')
  await ui.unmount()
})

test('an open box shuts on a press on any other control of the panel, not on one inside it; one box at a time', async ($, on) => {
  const saving = { ...EMPTY_SAVING, real: 4_000_000, other: 164_000_000, never: 172_000_000, rewrites: 1_400_000, light: 600_000, realPlain: 3_000_000, otherPlain: 9_000_000, neverPlain: 12_000_000, lightPlain: 200_000, lightCalls: 30, requests: 25, folds: 2, lastTokens: 300_000 }
  stubEngine(on, { files: savedView({ chunks: [{ id: 'c0', order: 0, title: 'T', topic: 't', tokens: 10_000, isSummarised: true, status: 'live' }], savedTokens: 150_000, foldDrops: [{ drop: 100_000, at: 10 }], saving, savingBackfilled: true, real: { ratio: null, requests: 25, lastFold: 10, lastAt: null, tokens: 300_000, pending: null } }) })
  await start($)
  const ui = await openPanel($, { columns: 100, rows: 60 })
  await ui.press({ key: 'saving-figure' })
  // Inside: the switch keeps it open.
  await ui.press({ key: 'saving-tokens' })
  expect(await ui.find({ key: 'folio-saving-box' })).toBeTruthy()
  // No layer of clear buttons over the panel any more.
  expect(await ui.find({ key: 'saving-outside-0' })).toBeFalsy()
  // Another control shuts it, then does its own action; it opens priced again.
  await ui.press({ key: 'open-chunks' })
  expect(await ui.find({ key: 'folio-saving-box' })).toBeFalsy()
  await ui.press({ key: 'saving-figure' })
  expect((await ui.find({ key: 'folio-saving-box' }))?.text ?? '').toContain('Cache rewrites')
  // The fold list opens in its place.
  await ui.press({ key: 'saved-figure' })
  expect(await ui.find({ key: 'folio-saving-box' })).toBeFalsy()
  expect(await ui.find({ key: 'folio-folds-box' })).toBeTruthy()
  await ui.press({ key: 'open-chunks' })
  expect(await ui.find({ key: 'folio-folds-box' })).toBeFalsy()
  expect(boxesShutFor(['chunks'], 'open-chunks')).toEqual(['chunks'])
  await ui.unmount()
})

test('the fold list under saved so far: a count, then each fold newest first with why, before → after and what it took out', async ($, on) => {
  const at = (h: number, m: number) => new Date(2026, 11, 12, h, m).getTime()
  const foldDrops = [
    { drop: 196_000, at: 10, before: 524_000, after: 328_000, why: 'ceiling' as const, isCold: false, time: at(9, 5) },
    { drop: 300_000, at: 20, before: 560_000, after: 260_000, why: 'ceiling' as const, isCold: true, time: at(11, 40) },
    { drop: 80_000, at: 30, before: 400_000, after: 320_000, why: 'engine' as const, time: at(13, 2) },
    // Kept before the list began: its drop alone.
    { drop: 50_000, at: 35 },
  ]
  stubEngine(on, { files: savedView({ chunks: [{ id: 'c0', order: 0, title: 'T', topic: 't', tokens: 10_000, isSummarised: true, status: 'live' }], savedTokens: 626_000, foldDrops, real: { ratio: null, requests: 40, lastFold: 35, lastAt: null, tokens: 300_000, pending: null } }) })
  await start($)
  const ui = await openPanel($, { columns: 100, rows: 60 })
  await ui.press({ key: 'saved-figure' })
  const box = (await ui.find({ key: 'folio-folds-box' }))?.text ?? ''
  expect(box).toContain('4 folds')
  const { rows, pages } = foldRows(foldDrops)
  expect(pages).toBe(1)
  expect(rows.map(r => r.value)).toEqual(['−50.0k', '→ 320.0k · −80.0k', '→ 260.0k · −300.0k', '→ 328.0k · −196.0k'])
  expect(rows.map(r => r.label.split(' · ')[0])).toEqual(['Folded', 'Folded at 400.0k', 'Folded at 560.0k', 'Folded at 524.0k'])
  expect(rows.map(r => r.label.split(' ').slice(-1)[0])).toEqual(['Folded', 'Code', 'cold', 'warm'])
  expect(rows[1]!.label).toContain('Claude Code')
  for (const r of rows) expect(box).toContain(r.value)
  // Fitted by being short: no line past the box.
  expect(rows.every(r => r.label.length + r.value.length <= 56)).toBe(true)
  // One page: no page buttons.
  expect(await ui.find({ key: 'folds-older' })).toBeFalsy()
  // A long list comes in pages of ten, the newest first.
  const many = Array.from({ length: 25 }, (_, i) => ({ drop: 1000 * (i + 1), at: i }))
  const first = foldRows(many)
  expect(first.rows).toHaveLength(10)
  expect(first.pages).toBe(3)
  expect(first.rows[0]!.value).toBe('−25.0k')
  const last = foldRows(many, 2)
  expect(last.rows).toHaveLength(5)
  expect(last.rows.at(-1)!.value).toBe('−1.0k')
  // Past the end: the last page.
  expect(foldRows(many, 9).page).toBe(2)
  // The figure again shuts it.
  await ui.press({ key: 'saved-figure' })
  expect(await ui.find({ key: 'folio-folds-box' })).toBeFalsy()
  await ui.unmount()
})

kitTest("a fold's cost and payback: paid back in so many requests, or not before the next fold", () => {
  // Opus 5.5: a 1-hour write 2x input, a read 0.05x. 100k written costs 195k's worth; a 1M drop saves 50k a request.
  const s = { ...EMPTY_SAVING, model: 'claude-opus-5-5' }
  const priced = foldCostOf(s, 100_000, 1_000_000)
  expect(Math.round(priced.cost)).toBe(195_000)
  expect(Math.round(priced.gain)).toBe(50_000)
  const drops = [
    { drop: 1_000_000, at: 10, fold: 1, ...priced },
    // The next fold came 3 later requests after the first: not paid back (it needed 4).
    { drop: 1_000_000, at: 14, fold: 2, ...priced },
  ]
  expect(paybackOf(drops, 1, 40)).toBe('cost 195k · not paid back')
  expect(paybackOf(drops, 2, 40)).toBe('cost 195k · paid back in 4')
  expect(paybackOf(drops, 2, 17)).toBe('cost 195k · paying back')
  expect(paybackOf([{ drop: 1, at: 1 }], 1, 5)).toBe('')
  expect(paybackOf(drops, undefined, 40)).toBe('')
})

test('the fold list pages: ‹ › and "1 / 3" at the bottom, newest page first, and the page buttons leave it open', async ($, on) => {
  const foldDrops = Array.from({ length: 25 }, (_, i) => ({ drop: 1000 * (i + 1), at: i }))
  stubEngine(on, { files: savedView({ chunks: [{ id: 'c0', order: 0, title: 'T', topic: 't', tokens: 10_000, isSummarised: true, status: 'live' }], savedTokens: 325_000, foldDrops, real: { ratio: null, requests: 40, lastFold: 24, lastAt: null, tokens: 300_000, pending: null } }) })
  await start($)
  const ui = await openPanel($, { columns: 100, rows: 60 })
  await ui.press({ key: 'saved-figure' })
  const text = async () => (await ui.find({ key: 'folio-folds-box' }))?.text ?? ''
  expect(await text()).toContain('1 / 3')
  expect(await text()).toContain('−25.0k')
  await ui.press({ key: 'folds-older' })
  expect(await text()).toContain('2 / 3')
  expect(await text()).toContain('−15.0k')
  expect(await text()).not.toContain('−25.0k')
  await ui.press({ key: 'folds-older' })
  await ui.press({ key: 'folds-older' })
  expect(await text()).toContain('3 / 3')
  await ui.press({ key: 'folds-newer' })
  expect(await text()).toContain('2 / 3')
  // Shut and opened again: the newest page.
  await ui.press({ key: 'folds-close' })
  await ui.press({ key: 'saved-figure' })
  expect(await text()).toContain('1 / 3')
  await ui.unmount()
})
