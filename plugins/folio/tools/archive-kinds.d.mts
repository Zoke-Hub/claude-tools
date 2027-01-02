// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// What archive-kinds.mjs gives, for the tests that use it.
type Archive = { words: string; results: Set<string> }
type Kind = { all: number; missing: number; bytes: number; examples: string[] }
export const KEPT: string[]
export const LEFT_OUT: Record<string, string>
export function archiveOf(originals: ReadonlyArray<{ text?: string; messages?: string[]; toolResults?: Record<string, string> }>): Archive
export function compare(lines: Iterable<string> | AsyncIterable<string>, archive: Archive): Promise<Record<string, Kind>>
