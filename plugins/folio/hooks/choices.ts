// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The person's choices from the panel: keep or fold a chunk, undo, summarise now, put a suggestion off.
// Needs: actions, held, measure, store, storeshape.
// Gives: decide, undoChoice, isUndoable, undo, undoEntry, summariseNow, snooze, undoSnooze.

import type { EngineInterface } from 'claude-code'

import type { ChunkRecord } from '../types'
import { compactNow, FOLD_ASK, REBUILD_ASK } from './actions'
import { realOf, summaryTokens } from './measure'
import { readView } from './held'
import { change } from './store'
import { addActivity, chunkOf, patchChunk } from './storeshape'

// The person's choices from the panel, logged in the activity so a mistaken
// click can be taken back. A stripped part kept word for word gets its words
// back at once, as Undo gives them: the chat is rebuilt for it.
export async function decide($: EngineInterface, id: string, decision: 'keep' | 'fold') {
  let isStripped = false
  await change($, v => {
    isStripped = chunkOf(v, id)?.status === 'trimmed'
    const title = chunkOf(v, id)?.title || id

    return addActivity(patchChunk(v, id, { decision, keptAtFold: decision === 'keep' ? v.folds : null }), {
      kind: 'choice',
      text: decision === 'keep' ? `Kept “${title}” word for word` : `Fine to fold: “${title}”`,
      // In Watch, Claude Code's own compaction still runs, and can take it.
      detail: decision === 'keep' ? (v.settings.mode === 'auto' ? 'your choice; it never folds' : "your choice; Folio won't fold it") : 'your choice; it folds with the rest',
      chunkIds: [id],
      choice: decision,
    })
  })
  if (decision === 'keep' && isStripped) await compactNow($, REBUILD_ASK)
}

// Takes a choice back: the chunk is undecided again, and the entry leaves the log.
export async function undoChoice($: EngineInterface, activityId: string) {
  await change($, v => {
    const entry = v.activity.find(a => a.id === activityId)
    if (entry === undefined) return v
    let next = { ...v, activity: v.activity.filter(a => a.id !== activityId) }
    for (const id of entry.chunkIds) next = patchChunk(next, id, { decision: null, keptAtFold: null })

    return next
  })
}

// A chunk a fold or a trim took that is not back yet: one restored already
// (kept word for word) has given its saving back.
export function isUndoable(c: Pick<ChunkRecord, 'status' | 'decision'>): boolean {
  return (c.status === 'folded' || c.status === 'trimmed') && c.decision !== 'keep'
}

// Undo a fold or a trim: the chunk is kept word for word from now on, and the
// chat is rebuilt so Claude reads it again. A chunk restored before is left as
// it is, so its saving is never given back twice, and one a FolioPack brought
// saved this chat nothing. Says whether any came back.
export async function undo($: EngineInterface, chunkIds: string[]): Promise<boolean> {
  let restored: string[] = []
  await change($, v => {
    restored = chunkIds.filter(id => {
      const c = chunkOf(v, id)

      return c !== undefined && isUndoable(c)
    })
    if (restored.length === 0) return v
    let next = v
    let back = 0
    for (const id of restored) {
      const c = chunkOf(next, id)!
      back += c.status === 'folded' && c.pack === undefined ? c.tokens - summaryTokens(c) : 0
      next = patchChunk(next, id, { decision: 'keep', keptAtFold: next.folds })
    }

    // A fold no request has seen yet has added nothing to "saved" (the next
    // request adds its real drop, which already counts what came back), so
    // its plan is lowered instead: the reading counts the chunks back at once.
    const giveBack = realOf(next, back)
    const p = next.real.pending
    const settled = p === null
      ? { ...next, savedTokens: Math.max(0, next.savedTokens - giveBack) }
      : { ...next, real: { ...next.real, pending: { ...p, planned: p.planned - giveBack } } }

    return addActivity(
      settled,
      { kind: 'undo', text: `Restored ${restored.length} chunk${restored.length === 1 ? '' : 's'} word for word`, detail: 'kept from now on', chunkIds: restored },
    )
  })
  if (restored.length > 0) await compactNow($, REBUILD_ASK)

  return restored.length > 0
}

// Undoes a whole activity entry: its chunks restored; what an earlier Restore
// already brought back is left alone.
export async function undoEntry($: EngineInterface, activityId: string) {
  const entry = (await readView()).activity.find(a => a.id === activityId)
  if (entry === undefined) return
  await undo($, (entry.items ?? []).filter(i => i.kind === 'chunk').map(i => i.chunkId))
}

// Summarises a kept chunk this time, from the suggestion or a restored
// chunk's card: a folded one shows its summary again, and saves again what
// restoring it gave back; one still in the chat folds now.
export async function summariseNow($: EngineInterface, chunkId: string) {
  const c = chunkOf(await readView(), chunkId)
  if (c === undefined) return
  // Looked at and changed in one write, so a second press at once adds nothing.
  await change($, v => {
    const now = chunkOf(v, chunkId)
    if (now?.status !== 'folded' || now.decision !== 'keep') return v
    const saves = now.pack === undefined ? realOf(v, now.tokens - summaryTokens(now)) : 0

    return { ...patchChunk(v, chunkId, { decision: 'fold' }), savedTokens: Math.max(0, v.savedTokens + saves) }
  })
  await decide($, chunkId, 'fold')
  if (c.status === 'folded') {
    await compactNow($, REBUILD_ASK)
  } else {
    await change($, v => ({ ...v, foldAsked: [...new Set([...v.foldAsked, chunkId])] }))
    await compactNow($, FOLD_ASK)
  }
}

// Puts a suggestion off for a few folds (or for good, with a large count),
// logged so Undo brings it back.
export async function snooze($: EngineInterface, id: string, folds: number, title: string) {
  await change($, v =>
    addActivity(
      { ...v, snoozed: { ...v.snoozed, [id]: v.folds + folds } },
      { kind: 'snooze', text: `Put off: ${title}`, detail: folds > 1000 ? 'won’t be suggested again' : `back after ${folds} folds`, chunkIds: [], suggestion: id },
    ),
  )
}

// Brings a suggestion that was put off back, and drops its entry from the log.
export async function undoSnooze($: EngineInterface, activityId: string) {
  await change($, v => {
    const entry = v.activity.find(a => a.id === activityId)
    if (entry?.suggestion === undefined) return v
    const { [entry.suggestion]: _, ...snoozed } = v.snoozed

    return { ...v, snoozed, activity: v.activity.filter(a => a.id !== activityId) }
  })
}
