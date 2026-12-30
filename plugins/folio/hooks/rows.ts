// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// How Folio's own messages read in the chat: the drawing alone, the stored message stays.
// Needs: actions, again, chunks.
// Gives: OWN_ROW, Row, rowOf.

import { FOLD_ASK, TYPED } from './actions'
import { didIn, isAgain } from './again'
import { foldLineIn } from './chunks'

// The rows looked at: a prompt of Folio's own, its /compact, or the line a fold
// leaves. In the app a fold is a /compact prompt with Folio's ask after it, drawn as a message.
export const OWN_ROW = /folio: (?:fold|the question again)/
const COMPACT = /^\s*(?:\/compact\s+|<command-name>\/?compact<[\s\S]*<command-args>\s*)(folio: fold[^<]*?)\s*(?:<\/command-args>\s*)?$/

// `isNote`: the app shows it as one small line in Folio's name, not as a message in its bubble.
export type Row = { text: string; isNote: boolean }

// What the row reads instead; null keeps it as it is. `isApp`: the desktop app, on Windows or a Mac, not the terminal.
export function rowOf(text: string, isFromPlugin: boolean, isApp: boolean): Row | null {
  // The question itself is back in its own box under it.
  if (isFromPlugin && isAgain(text)) return { text: didIn(text), isNote: isApp }
  const line = isFromPlugin && isApp ? foldLineIn(text) : undefined
  if (line !== undefined) {
    // Claude Code can put a prompt in the same message: its words stay.
    const rest = text.slice(line.length).trim()

    return rest === '' ? { text: 'Chat folded', isNote: true } : { text: rest, isNote: false }
  }
  const ask = COMPACT.exec(text)?.[1]
  // After a typed /fold that line stands there already.
  if (ask === `${FOLD_ASK}${TYPED}`) return { text: 'Fold started', isNote: isApp }

  return ask === FOLD_ASK ? { text: '/fold', isNote: false } : null
}
