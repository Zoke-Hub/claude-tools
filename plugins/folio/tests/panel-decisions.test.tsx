// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { expect, test as kitTest } from 'claude-code/testing'

import { contextAtFold } from '../hooks/measure'
import { dropsFromLog, rereadsFor, rereadsOf } from '../hooks/rereads'
import { EMPTY_VIEW } from '../hooks/store'
import type { PickerView } from '../types'
import { entry, HOME, openPanel, request, saved, savedView, start, stubEngine, test } from './engine'

// Zoke's decisions on the review fixes (2026-12-08): the line under the
// strategies says what the whole context comes to when a fold starts, and the
// re-reads figure covers a chat's whole history, read back once from Folio's
// own log.

const chunk = (i: number) => ({ id: `c${i}`, order: i, title: `Title ${i}`, topic: 'topic', tokens: 10_000, isSummarised: true, status: 'live' })
const LOGS = `${HOME}/.claude/folio/log`
const line = (o: object) => JSON.stringify({ chat: 'test-session', ...o })

// Two folds: the first at request 10 freed 100k, the second 10 requests later freed 50k.
const twoFolds = [
  line({ at: '2026-12-01T10:00:00.000Z', kind: 'measure', requests: 8 }),
  line({ at: '2026-12-01T10:05:00.000Z', kind: 'fold', fold: 1, requestsSince: null }),
  line({ at: '2026-12-01T10:06:00.000Z', kind: 'fold-result', fold: 1, freed: 100_000 }),
  line({ at: '2026-12-01T11:00:00.000Z', kind: 'fold', fold: 2, requestsSince: 10 }),
  line({ at: '2026-12-01T11:01:00.000Z', kind: 'fold-result', fold: 2, freed: 50_000 }),
]

test('the line under the strategies adds the whole context a fold starts at, to the nearest 10k', async ($, on) => {
  // What never folds: Claude Code's 100k and the newest 80k kept word for word.
  stubEngine(on, { files: savedView({ chunks: [chunk(0)] }), usage: { tokens: 300_000, fixed: 100_000, window: 1_000_000 } })
  await start($)
  const ui = await openPanel($, { columns: 120, rows: 60 })
  expect(await ui.find({ type: 'Text', text: /^Automatic folds at 300k foldable, down to 150k · about 480k in context$/ })).toBeTruthy()
  await ui.press({ key: 'mode-auto' })
  await ui.press({ key: 'strategy-custom' })
  // Custom keeps its numbers: the slider's 500k is the work a fold can take.
  expect(await ui.find({ type: 'Text', text: /^Folds at 500k foldable, down to 250k · about 680k in context$/ })).toBeTruthy()
  await ui.press({ key: 'strategy-lean' })
  expect(await ui.find({ type: 'Text', text: /^Folds at 200k foldable, down to 100k · about 380k in context$/ })).toBeTruthy()
  await ui.unmount()
})

kitTest('the whole context at the fold is the setting with what never folds on top, rounded; none until measured', () => {
  const measured = (neverFolds: number) => ({ ...EMPTY_VIEW, context: { tokens: 300_000, window: 1_000_000, compactAt: null, fixed: 90_000, fixedParts: [], mcpServers: [], neverFolds, customTop: 700_000 } }) as unknown as PickerView
  // Balanced: 300k + 183,456 = 483,456, about 480k; 186k on top comes to 490k.
  expect(contextAtFold(measured(183_456))).toBe(480_000)
  expect(contextAtFold(measured(186_000))).toBe(490_000)
  expect(contextAtFold(EMPTY_VIEW)).toBe(null)
})

kitTest("the re-reads backfill places each logged fold from the next one's count back, and keeps what a gap leaves", () => {
  // Placed from the chat's last fold (request 20) back by 10.
  const drops = dropsFromLog(twoFolds, 20, 25)
  expect(drops).toEqual([
    { drop: 100_000, at: 10 },
    { drop: 50_000, at: 20 },
  ])
  expect(rereadsOf(drops, 25)).toBe(1_250_000)
  // With no count at the last fold, the last measure before it places it, and the chain the rest.
  const measuredLate = [...twoFolds.slice(0, 3), line({ at: '2026-12-01T10:50:00.000Z', kind: 'measure', requests: 19 }), ...twoFolds.slice(3)]
  expect(dropsFromLog(measuredLate, null, 25)).toEqual([
    { drop: 100_000, at: 9 },
    { drop: 50_000, at: 19 },
  ])
  // A gap in the chain (no count since the fold before): the measure before that fold places it.
  const gap = twoFolds.map(l => l.replace('"requestsSince":10', '"requestsSince":null'))
  expect(dropsFromLog(gap, 20, 25)).toEqual([
    { drop: 100_000, at: 8 },
    { drop: 50_000, at: 20 },
  ])
  // A fold whose result never came counts as nothing, so the one before stops there.
  expect(dropsFromLog([...twoFolds.slice(0, 4)], 20, 25)).toEqual([
    { drop: 100_000, at: 10 },
    { drop: 0, at: 20 },
  ])
  // A torn line, a place past the chat's requests, and no logs at all.
  expect(dropsFromLog(['{"kind":"fold"', ...twoFolds], 20, 25)).toHaveLength(2)
  expect(dropsFromLog(twoFolds, 40, 25)).toEqual([])
  expect(dropsFromLog([], 20, 25)).toEqual([])
})

test("an existing chat's re-reads figure is backfilled from its log once, and shown", async ($, on) => {
  const files = savedView({ chunks: [chunk(0)], savedTokens: 150_000, real: { ratio: null, requests: 25, lastFold: 20, lastAt: null, tokens: 300_000, pending: null } })
  files.set(`${LOGS}/2026-12-01/test-session.jsonl`, `${twoFolds.join('\n')}\n`)
  files.set(`${LOGS}/2026-12-01/other-chat.jsonl`, `${line({ at: '2026-12-01T10:05:00.000Z', kind: 'fold', fold: 1 })}\n`)
  const engine = stubEngine(on, { files, tree: { [LOGS]: [entry('2026-12-01', 'dir')] } })
  await start($)
  await request($, engine, 300_000)
  await engine.clock.advance(1000)
  const after = saved(files)
  expect(after.rereadsBackfilled).toBe(true)
  expect(after.foldDrops).toEqual([
    { drop: 100_000, at: 10 },
    { drop: 50_000, at: 20 },
  ])
  // 100k over 10 requests, 50k over 6 (the request just made counted): 1.3M.
  expect(rereadsFor(after)).toBe(1_300_000)
  // Runs once: a fold logged since is not read back again.
  files.set(`${LOGS}/2026-12-01/test-session.jsonl`, `${[...twoFolds, line({ at: '2026-12-01T12:00:00.000Z', kind: 'fold', fold: 3, requestsSince: 2 })].join('\n')}\n`)
  await request($, engine, 310_000, 0, 't2')
  await engine.clock.advance(1000)
  expect(saved(files).foldDrops).toEqual(after.foldDrops)
})

test('a backfill keeps the drops measured since, and adds only the folds before them', async ($, on) => {
  const files = savedView({ chunks: [chunk(0)], foldDrops: [{ drop: 50_000, at: 20 }], real: { ratio: null, requests: 25, lastFold: 20, lastAt: null, tokens: 300_000, pending: null } })
  files.set(`${LOGS}/2026-12-01/test-session.jsonl`, `${twoFolds.join('\n')}\n`)
  const engine = stubEngine(on, { files, tree: { [LOGS]: [entry('2026-12-01', 'dir')] } })
  await start($)
  await request($, engine, 300_000)
  await engine.clock.advance(1000)
  expect(saved(files).foldDrops).toEqual([
    { drop: 100_000, at: 10 },
    { drop: 50_000, at: 20 },
  ])
})

test('a chat with no logs keeps the re-reads figure hidden and writes nothing for it', async ($, on) => {
  const files = savedView({ chunks: [chunk(0)], savedTokens: 150_000, real: { ratio: null, requests: 25, lastFold: 20, lastAt: null, tokens: 300_000, pending: null } })
  const engine = stubEngine(on, { files })
  await start($)
  await request($, engine, 300_000)
  await engine.clock.advance(1000)
  expect(saved(files).foldDrops).toBeUndefined()
  const ui = await openPanel($, { columns: 100, rows: 60 })
  expect(await ui.find({ key: 'folio-rereads' })).toBeFalsy()
  await ui.unmount()
})
