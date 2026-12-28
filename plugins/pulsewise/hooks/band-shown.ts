// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: whether the app really asks for the band (when it last did, how long a redraw has gone unanswered), and the log of it.
// Needs: chat, model.
// Gives: noteAsked, noteOwed, noteSecond, isUnasked, askAgain, logBand, logSurfaces, lastAskedAt.

import { home, session } from './chat'
import type { Api } from './model'

// The app asks within a second of a redraw while it shows the chat. This many seconds with none: it isn't drawing the
// band (the chat isn't open in its window, the window is hidden, or the app has stopped asking).
const UNASKED_S = 15
// "asked" goes in the log once a minute at most; a chat's log keeps its last lines.
const ASKED_EVERY_MS = 60_000
const LOG_LINES = 500

/** When the app last asked for the band, drawn or empty. */
export let lastAskedAt: number | null = null
// The seconds since the first redraw that the app has not answered, by the chat's own clock: a computer asleep counts none.
let owedFor: number | null = null
// In this silence: whether the attached windows were looked at, and whether the band was asked for once more.
let again: 'looked' | 'asked' | null = null
let askedLoggedAt = 0
let writing: Promise<void> = Promise.resolve()

/** A reload starts from a clean slate: nothing asked for yet. */
export function resetShown() {
  lastAskedAt = null
  owedFor = null
  again = null
  askedLoggedAt = 0
  writing = Promise.resolve()
}

/** The app asked for the band. */
export function noteAsked($: Api, now: number, surface: string) {
  const silent = owedFor
  const isBack = again === 'asked'
  lastAskedAt = now
  owedFor = null
  again = null
  // (Drawn before the chat is known, as at a load: the next ask is the first to log.)
  if (!session || (!isBack && now - askedLoggedAt < ASKED_EVERY_MS)) return
  askedLoggedAt = now
  void logBand($, isBack ? 'came-back' : 'asked', isBack ? { surface, silent } : { surface })
}

/** PulseWise asked the app to draw the band again. */
export function noteOwed() {
  owedFor ??= 0
}

/** One second of the chat's clock. */
export function noteSecond() {
  if (owedFor !== null) owedFor += 1
}

/** Redraws go unanswered: whatever the band should show, the app isn't drawing it. */
export const isUnasked = () => owedFor !== null && owedFor >= UNASKED_S

/**
 * A redraw gone unanswered while a desktop window is attached: asked once more, and logged, so the log says whether it
 * came back. Once in each silence: a chat that isn't open in the window isn't asked either, so silence alone is no fault.
 */
export async function askAgain($: Api) {
  if (!isUnasked() || again !== null) return
  again = 'looked'
  const surfaces: readonly string[] = await $.session.surfaces().catch(() => [])
  if (!surfaces.includes('desktop') || !isUnasked()) return
  again = 'asked'
  void logBand($, 'redraw', { silent: owedFor })
  $.ui.invalidate('ui.render')
}

/** Which windows the chat draws in, at a turn's end. */
export async function logSurfaces($: Api) {
  const surfaces = await $.session.surfaces().catch(() => null)
  if (surfaces) await logBand($, 'surfaces', { surfaces, lastAsked: lastAskedAt === null ? null : new Date(lastAskedAt).toISOString() })
}

/**
 * One line in this chat's band log, in the words Folio's log uses (attach, detach, surfaces, asked, redraw, came-back), so
 * the two can be laid side by side when a band or a button goes missing. A line that can't be written is dropped.
 */
export function logBand($: Api, kind: string, fields: Record<string, unknown>): Promise<void> {
  if (!home || !session) return Promise.resolve()
  const path = `${home}/.claude/progress/band-log/${session}.jsonl`
  const line = JSON.stringify({ at: new Date().toISOString(), chat: session, kind, ...fields })
  writing = writing
    .then(async () => {
      const before = String(await $.fs.read(path).catch(() => ''))
      await $.fs.write(path, [...before.split('\n').filter(Boolean).slice(1 - LOG_LINES), line, ''].join('\n'))
    })
    .catch(() => undefined)
  return writing
}
