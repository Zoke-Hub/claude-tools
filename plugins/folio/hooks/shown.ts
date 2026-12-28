// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Whether the app really asks for Folio's button: when it last did, one more try when it stops, and the log of it.
// Needs: debug.
// Gives: resetShown, noteAsked, noteAttach, noteDetach, lookAtShown.

import type { EngineInterface } from 'claude-code'

import { logEvent } from './debug'

// A chat's engine can run while the app draws nothing from it: Folio's button
// and PulseWise's band both gone, in one chat only, till the app started again
// (2026-12-27). A mod can't mend that connection, so Folio notes what the app
// asks for, tries once, and leaves lines to compare with PulseWise's, in the
// same words: attach, detach, surfaces, asked, redraw, came-back. A chat that
// isn't open in the window isn't asked either, so silence alone is no fault:
// nothing is said to the person, and the try isn't repeated.

// `asked` goes in the log once a minute at most.
const ASKED_EVERY_MS = 60_000
// Folio's own changes at a reply's end ask for a redraw: one unanswered this long is asked for again.
const UNASKED_MS = 15_000

let lastAskedAt: number | null = null
let askedLoggedAt: number | null = null
// When the redraw nobody answered was asked for again; null when none is out.
let againAt: number | null = null
let look = { cancel: () => {} }

// A new session has been asked for nothing yet.
export function resetShown() {
  look.cancel()
  lastAskedAt = null
  askedLoggedAt = null
  againAt = null
}

// The app asked for the button.
export async function noteAsked($: EngineInterface, surface: string): Promise<void> {
  const now = await $.clock.now()
  const silent = againAt === null ? null : Math.round((now - (lastAskedAt ?? againAt)) / 1000)
  lastAskedAt = now
  againAt = null
  if (silent === null && askedLoggedAt !== null && now - askedLoggedAt < ASKED_EVERY_MS) return
  askedLoggedAt = now
  await logEvent($, silent === null ? 'asked' : 'came-back', silent === null ? { surface } : { surface, silent })
}

// A window, a phone or a terminal began or stopped drawing the chat.
export async function noteAttach($: EngineInterface, e: { surface: string; clientId: string }): Promise<void> {
  await logEvent($, 'attach', { surface: e.surface, client: e.clientId })
}
export async function noteDetach($: EngineInterface, e: { surface: string; clientId: string; reason: string }): Promise<void> {
  await logEvent($, 'detach', { surface: e.surface, client: e.clientId, reason: e.reason })
}

// At a reply's end: where the chat draws goes in the log, and the redraw its
// changes ask for is looked at once it has had time to come.
export async function lookAtShown($: EngineInterface): Promise<void> {
  const from = await $.clock.now()
  const surfaces: readonly string[] = await $.session.surfaces().catch(() => [])
  void logEvent($, 'surfaces', { surfaces, lastAsked: lastAskedAt === null ? null : new Date(lastAskedAt).toISOString() })
  look.cancel()
  if (againAt !== null || !surfaces.includes('desktop')) return
  look = $.clock.after(UNASKED_MS, () => {
    if (againAt !== null || (lastAskedAt !== null && lastAskedAt >= from)) return
    againAt = from + UNASKED_MS
    void logEvent($, 'redraw', { silent: Math.round((againAt - (lastAskedAt ?? from)) / 1000) })
    $.ui.invalidate('ui.render')
  })
}
