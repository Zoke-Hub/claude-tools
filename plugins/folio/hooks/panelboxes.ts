// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The two boxes that open over the panel, the saving's and the fold list: their keys in the open list, their look, and which presses shut them.
// Needs: no other file.
// Gives: SAVING_BOX, SAVING_TOKENS, FOLDS_BOX, FOLDS_PAGE_KEY, isSavingKey, isFoldsKey, withoutBoxes, BOX_LOOK, FLOATING_BOX, boxesShutFor.

export const SAVING_BOX = 'saving'
// The box's switch on its plain-token lines (in the open list while chosen).
export const SAVING_TOKENS = 'saving:tokens'
// The fold list under saved so far, under this key in the open list; one of
// it and the saving's box is open at a time.
export const FOLDS_BOX = 'folds'

// The fold list's page past the newest, in the open list as `folds:page:N`
// while it isn't the first.
export const FOLDS_PAGE_KEY = 'folds:page:'
// The presses that leave an open box (the saving's, the fold list) open:
// those inside it (the fold list's page buttons too), and its figure and
// Close, which shut it themselves.
const BOX_PRESSES = new Set(['saving-figure', 'saving-cost', 'saving-tokens', 'saving-close', 'saved-figure', 'folds-close', 'folds-newer', 'folds-older'])
// The open list's keys of each box: the saving's with its switch, the fold list with its page.
export const isSavingKey = (x: string) => x === SAVING_BOX || x === SAVING_TOKENS
export const isFoldsKey = (x: string) => x === FOLDS_BOX || x.startsWith(FOLDS_PAGE_KEY)
// Both boxes shut.
export const withoutBoxes = (list: readonly string[]) => list.filter(x => !isSavingKey(x) && !isFoldsKey(x))
// The look of a box drawn over the panel: the hover notes, the saving's box and the fold list.
export const BOX_LOOK = { backgroundColor: '#2b2b2b', borderStyle: 'round', borderColor: '#444444', paddingX: 'sm', paddingY: 'xs' } as const
// The saving's box and the fold list float the same way, under their figure, over what lies below.
export const FLOATING_BOX = { position: 'absolute', top: 2, right: 0, flexDirection: 'column', ...BOX_LOOK } as const

// The open list after a press on Folio's panel (register.tsx's ui.press
// hook, before the press's own action): a press on any other control shuts an
// open box. The app has no press outside an element, so a press on empty
// space leaves it open. The same list where nothing shuts.
export function boxesShutFor(list: readonly string[], element: string): readonly string[] {
  if (BOX_PRESSES.has(element) || !list.some(x => x === SAVING_BOX || x === FOLDS_BOX)) return list

  return withoutBoxes(list)
}
