// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools

import { expect, test } from 'claude-code/testing'

import { realContext } from '../hooks/measure'
import { EMPTY_REAL } from '../hooks/storeshape'
import type { PickerView } from '../types'

// The chat's size never reads 0 (Zoke, 2026-12-07): straight after a fold,
// Claude Code reports 0 till the next request, and the panel showed it.
const viewWith = (o: { real?: Partial<PickerView['real']>; contextTokens?: number | null }) =>
  ({
    real: { ...EMPTY_REAL, ...o.real },
    context: o.contextTokens === undefined || o.contextTokens === null ? null : { tokens: o.contextTokens, fixed: 0, neverFolds: 0 },
    chunks: [],
  }) as unknown as PickerView

test("right after a fold, the context is the fold's own estimate, not Claude Code's 0", () => {
  const v = viewWith({ real: { tokens: null, pending: { fold: 3, why: 'ceiling', before: 640_000, planned: 255_000, isCold: false } }, contextTokens: 0 })
  expect(realContext(v)).toBe(385_000)
})

test('once the next request reports, its real size stands', () => {
  const v = viewWith({ real: { tokens: 354_000, pending: null }, contextTokens: 0 })
  expect(realContext(v)).toBe(354_000)
})

test("a reading of 0 is never taken as the chat's size", () => {
  const v = viewWith({ real: { tokens: null, pending: null }, contextTokens: 0 })
  expect(realContext(v)).toBe(0) // no parts recorded in this bare view: Folio's own sizes, not the 0 reading
  const measured = viewWith({ real: { tokens: null, pending: null }, contextTokens: 420_000 })
  expect(realContext(measured)).toBe(420_000)
})
