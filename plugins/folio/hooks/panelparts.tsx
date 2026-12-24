// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Small pieces every box of the panel is drawn with: the text edge, a title's arrow, a chosen option's look.
// Needs: pictures.
// Gives: arrow, choice, edgeOf.

import type { EngineInterface, RenderChildren } from 'claude-code'

import { drawsOf, insetSvg } from './pictures'

// Open or shut, as a title's arrow says it.
export const arrow = (isOpen: boolean) => (isOpen ? '▾' : '▸')

// A set of options: the chosen one a plain button, the others quiet text
// buttons, so only real actions (Pack up) are drawn as primary.
export const choice = (isChosen: boolean) => (isChosen ? ({ variant: 'secondary' } as const) : ({ plain: true, dimColor: true } as const))

// Plain text that starts on the same edge as a plain button's words: the
// surface's inset (drawsOf) as an empty picture before it, so every row of a
// box starts on one edge. Where the inset is 0, the text alone.
export function edgeOf(elements: ReturnType<EngineInterface['ui']['resolve']>, draws: ReturnType<typeof drawsOf>) {
  const { Box } = elements
  const Svg = draws.pictures && draws.inset > 0 && 'Svg' in elements ? elements.Svg : null
  const spacer = insetSvg(draws.inset)

  return (...children: RenderChildren[]) =>
    Svg === null ? (
      <Box flexDirection="column" flexShrink={1} minWidth={0}>
        {children}
      </Box>
    ) : (
      <Box flexDirection="row" flexShrink={1} minWidth={0}>
        <Svg source={spacer} alt="space" width={draws.inset} height={1} />
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          {children}
        </Box>
      </Box>
    )
}
