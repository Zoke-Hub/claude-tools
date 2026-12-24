// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The open chat's record, held in memory whatever its length, and the small mark in the app's state that draws follow; why a save fails, for the panel.
// Needs: storeshape.
// Gives: HELD, readView, updateView, claimView, isOwner, noteSave, resetSaves.

import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { PickerView } from '../types'
import { EMPTY_VIEW } from './storeshape'

// The engine refuses a state value over 4,194,304 characters, and a chat's
// record grows with the chat (586 chunks reached it, 2026-12-24), so the
// record is never a state value: it lives here, and the store (store.ts)
// keeps it on disk. The state holds only this mark, which moves on with every
// change: a draw reads it, so it is made again when the record moves, then
// takes the record from here. A reload of the mod starts with an empty record
// and the store reads the files again (session.start).
export const HELD: { owner: string; rev: number } = { owner: '', rev: 0 }
const held = atom({ plugin: 'folio', key: 'held' } as const, HELD)

// The record. Never changed in place: a change makes a new one, which shares
// every part it left alone, so a part's identity says whether it moved.
let record: PickerView = EMPTY_VIEW

// This copy of the mod's code. After a reload the old copy may still finish
// work it began; once the new one has opened the store, the old one writes
// nothing more over it (isOwner). `isClaimed`: this copy has put its name in
// the mark; from then on another name there is a newer copy's.
const me = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
let isClaimed = false
let isReplaced = false

export async function readView(): Promise<PickerView> {
  return record
}

// Changes the record, and has whatever draws it drawn again. A mark the app
// doesn't take leaves the record changed all the same.
export async function updateView($: EngineInterface, fn: (v: PickerView) => PickerView): Promise<void> {
  record = fn(record)
  showTrouble()
  const wasFailing = troubles.has('state')
  try {
    const now = await update($, held, h => (isClaimed && h.owner !== me ? h : { owner: me, rev: h.rev + 1 }))
    isReplaced = now.owner !== me
    isClaimed = true
    troubles.delete('state')
  } catch (err) {
    troubles.set('state', whyOf(err))
  }
  // No mark moved while the app refused it, so the draw is asked for by itself.
  if (wasFailing || troubles.has('state')) {
    showTrouble()
    $.ui.invalidate('ui.render')
  }
}

// Takes the record over as the store opens: from here on it is this copy's.
export async function claimView($: EngineInterface): Promise<void> {
  isClaimed = false
  await updateView($, v => v)
}

// Whether this copy still holds the chat: false once a newer one took it over.
export const isOwner = () => !isReplaced

// What can't be saved now, by what was being saved, each with its reason: the
// app's state, the chat's record (its files), or the chunks' own words.
type Saving = 'state' | 'record' | 'words'
const troubles = new Map<Saving, string>()

const whyOf = (err: unknown) => (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').trim().slice(0, 160)

function showTrouble() {
  const why = [...troubles.values()][0] ?? null
  if (record.saveTrouble !== why) record = { ...record, saveTrouble: why }
}

// A save's end: `err` when it failed. The panel says so from the first failure
// until one of the same kind lands again. Gives whether what it shows moved.
export async function noteSave($: EngineInterface, what: Saving, err: unknown = null): Promise<boolean> {
  const was = troubles.get(what) ?? null
  const why = err === null ? null : whyOf(err)
  if (was === why) return false
  if (why === null) troubles.delete(what)
  else troubles.set(what, why)
  await updateView($, v => v)

  return true
}

// Another session: nothing has failed for it yet.
export function resetSaves() {
  troubles.clear()
}
