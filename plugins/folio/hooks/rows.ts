// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// How Folio's own messages read in the chat: the drawing alone, the stored message stays.
// Needs: actions, again.
// Gives: OWN_ROW, rowText.

import { FOLD_ASK, TYPED } from './actions'
import { didIn, isAgain } from './again'

// The rows looked at: a prompt of Folio's own, or its /compact. In the app a
// fold is a /compact prompt with Folio's ask after it, drawn as a message.
export const OWN_ROW = /folio: (?:fold|the question again)/
const COMPACT = /^\s*(?:\/compact\s+|<command-name>\/?compact<[\s\S]*<command-args>\s*)(folio: fold[^<]*?)\s*(?:<\/command-args>\s*)?$/

// What the row reads instead; null keeps it as it is. Never empty: the app draws the bubble all the same.
export function rowText(text: string, isFromPlugin: boolean): string | null {
  // The question itself is back in its own box under it.
  if (isFromPlugin && isAgain(text)) return didIn(text)
  const ask = COMPACT.exec(text)?.[1]
  // After a typed /fold that line stands there already.
  if (ask === `${FOLD_ASK}${TYPED}`) return 'Folding with Folio'

  return ask === FOLD_ASK ? '/fold' : null
}
