// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools

import { expect } from 'claude-code/testing'

import { FOLD_ASK } from '../hooks/actions'
import { EARLY_FOLD, earlyFoldOf, needsFold } from '../hooks/measure'
import { settingsOf } from '../hooks/settings'
import { EMPTY_VIEW } from '../hooks/storeshape'
import type { PickerView, Strategy } from '../types'
import { HOME, mountPanel, openChat, request, saved, savedView, seed, talk, test } from './engine'

// A fold runs only between replies, and a long reply adds 100k and more, so
// Automatic folds at the end of a reply that leaves the chat close under the
// ceiling: up to 50k early, less where the ceiling is small.

const LOG = `${HOME}/.claude/folio/log/1970-01-01/test-session.jsonl`
const logged = (files: Map<string, string>, kind: string) =>
  (files.get(LOG) ?? '').split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, unknown>).filter(l => l.kind === kind)
const turnEnds = (turnId: string) => ({ reason: 'answer' as const, answer: 'done', durationMs: 1000, isAborted: false, turnId })
const hasFolded = (files: Map<string, string>, asked: string[]) => (saved(files).folds ?? 0) === 1 || asked.includes(`compact ${FOLD_ASK}`)
// Balanced in these chats folds at 360k of the whole context and lands at 100k.
const CEILING = 360_000

test('a reply that ends 14k under the ceiling folds, and the log says it came early', async ($, on) => {
  const messages = talk(80)
  const files = seed(messages, 'auto')
  const { clock, asked, engine } = await openChat($, on, files, messages)
  await request($, engine, CEILING - 14_000)
  await $.turn.complete(turnEnds('t1'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(true)
  expect(logged(files, 'fold')[0]).toMatchObject({ why: 'ceiling', early: true, cold: false, context: CEILING - 14_000, ceiling: CEILING })
})

test('a fold at the ceiling itself is not logged as early', async ($, on) => {
  const messages = talk(80)
  const files = seed(messages, 'auto')
  const { clock, engine } = await openChat($, on, files, messages)
  await request($, engine, CEILING)
  await $.turn.complete(turnEnds('t1'))
  await clock.advance(1000)
  expect(logged(files, 'fold')[0]).toMatchObject({ why: 'ceiling', early: false })
})

test('a reply that ends 60k under the ceiling does not fold; the next one, 45k under, does', async ($, on) => {
  const messages = talk(80)
  const files = seed(messages, 'auto')
  const { clock, asked, engine } = await openChat($, on, files, messages)
  await request($, engine, CEILING - 60_000)
  await $.turn.complete(turnEnds('t1'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(false)
  await request($, engine, CEILING - 45_000, 0, 't2')
  await $.turn.complete(turnEnds('t2'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(true)
})

test('Watch never folds by itself, 14k under the ceiling; switched to Automatic, the next reply does', async ($, on) => {
  const messages = talk(80)
  const files = seed(messages, 'watch')
  const { clock, asked, engine } = await openChat($, on, files, messages)
  await request($, engine, CEILING - 14_000)
  await $.turn.complete(turnEnds('t1'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(false)
  expect(logged(files, 'fold-wait')).toEqual([])
  const ui = await mountPanel($)
  await ui.press({ key: 'mode-auto' })
  await ui.unmount()
  expect(hasFolded(files, asked)).toBe(false)
  await request($, engine, CEILING - 14_000, 0, 't2')
  await $.turn.complete(turnEnds('t2'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(true)
})

test('an early fold still waits for 30 requests since the last fold', async ($, on) => {
  const messages = talk(80)
  const files = seed(messages, 'auto')
  savedView({ ...saved(files), real: { ratio: 1, requests: 100, lastFold: 80, lastAt: null, tokens: null, pending: null } }, files)
  const { clock, asked, engine } = await openChat($, on, files, messages)
  await request($, engine, CEILING - 14_000)
  await $.turn.complete(turnEnds('t1'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(false)
  expect(logged(files, 'fold-wait')[0]).toMatchObject({ why: 'gap', early: true, requestsSince: 21 })
})

test('an early fold that would not pay for itself waits too', async ($, on) => {
  // Little work in a big context: most of it is Claude Code's own.
  const messages = talk(20)
  const files = seed(messages, 'auto')
  const { clock, asked, engine } = await openChat($, on, files, messages)
  await request($, engine, CEILING - 14_000)
  await $.turn.complete(turnEnds('t1'))
  await clock.advance(1000)
  expect(hasFolded(files, asked)).toBe(false)
  expect(logged(files, 'fold-wait')[0]).toMatchObject({ why: 'pay-back', early: true })
})

test('a small ceiling folds less early, so a chat just folded has room to grow first', () => {
  // `foldTop`: the work this window can hold before Claude Code compacts.
  const at = (window: number, strategy: Strategy, foldTop: number, tokens = 0): PickerView =>
    ({
      ...EMPTY_VIEW,
      settings: { ...EMPTY_VIEW.settings, mode: 'auto', strategy },
      context: { tokens, window, compactAt: null, fixed: 30_000, fixedParts: [], mcpServers: [], neverFolds: 30_000 + Math.min(40_000, Math.max(10_000, window * 0.04)), customTop: foldTop, foldTop },
    }) as never
  // Every strategy on 1M, Lean too, has the whole 50k.
  for (const s of ['lean', 'balanced', 'light', 'custom'] as const) expect(earlyFoldOf(at(1_000_000, s, 700_000))).toBe(EARLY_FOLD)
  for (const foldTop of [90_000, 60_000, 40_000, 20_000]) {
    const { ceiling, floor } = settingsOf(at(200_000, 'balanced', foldTop))
    const room = ceiling - floor
    expect(earlyFoldOf(at(200_000, 'balanced', foldTop))).toBeLessThan(EARLY_FOLD)
    // Where a fold lands, and until half the room is used again, no fold is due.
    expect(needsFold(at(200_000, 'balanced', foldTop, floor))).toBe(false)
    expect(needsFold(at(200_000, 'balanced', foldTop, floor + room / 2))).toBe(false)
    // Close under the ceiling, one is.
    expect(needsFold(at(200_000, 'balanced', foldTop, Math.round(ceiling - room / 4)))).toBe(true)
  }
  // No room at all: never early.
  expect(earlyFoldOf(at(200_000, 'balanced', 5_000))).toBe(0)
})
