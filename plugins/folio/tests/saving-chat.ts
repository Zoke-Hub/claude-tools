// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The made-up chat the real saving's tests share (real-saving.test.tsx,
// plain-saving.test.tsx): kept apart so a test file can import it without
// running another file's tests.

export const MIN = 60_000
// A made-up chat in a 100k window (the other way compacts at 96.5k), Claude
// Code's own part 20k: a warm start, a fold, a cold return, then the other
// way compacts. Each request: [minute, uncached, cache read, cache write, output].
export const CHAT: Array<[number, number, number, number, number]> = [
  [0, 0, 0, 50_000, 100],
  [1, 0, 50_000, 30_000, 100],
  // The fold's first request: 80k down to 30k.
  [2, 0, 20_000, 10_000, 100],
  // Back after 70 minutes: the cache is cold.
  [72, 0, 0, 40_000, 100],
  [73, 0, 40_000, 10_000, 100],
  [74, 0, 50_000, 5_000, 100],
]
// The same chat as a transcript: a response written as two records (the
// last with its final output), a side chain's and a synthetic record, a
// compaction's mark before the fold's request with an empty record between,
// and other lines.
export const ISO = (minute: number) => new Date(Date.UTC(2026, 11, 1) + minute * MIN).toISOString()
const record = (id: string, minute: number, u: [number, number, number, number], extra: object = {}) =>
  JSON.stringify({ type: 'assistant', timestamp: ISO(minute), message: { id, model: 'claude-opus-5-5', usage: { input_tokens: u[0], cache_read_input_tokens: u[1], cache_creation_input_tokens: u[2], output_tokens: u[3], cache_creation: { ephemeral_1h_input_tokens: u[2], ephemeral_5m_input_tokens: 0 } } }, ...extra })
export const TRANSCRIPT_LINES = [
  JSON.stringify({ type: 'user', message: { content: 'hello' } }),
  record('m0', 0, [0, 0, 50_000, 100]),
  record('m1', 1, [0, 50_000, 30_000, 1]),
  record('m1', 1, [0, 50_000, 30_000, 100]),
  record('side', 1, [0, 0, 900_000, 100], { isSidechain: true }),
  JSON.stringify({ type: 'assistant', timestamp: ISO(1), message: { id: 'syn', model: '<synthetic>', usage: { input_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0 } } }),
  JSON.stringify({ type: 'system', subtype: 'compact_boundary', timestamp: ISO(2), compactMetadata: { trigger: 'manual', preTokens: 80_000 } }),
  record('empty', 2, [0, 0, 0, 0]),
  ...CHAT.slice(2).map((c, i) => record(`m${i + 2}`, c[0], [c[1], c[2], c[3], c[4]])),
]
export const LOG_LINES = [
  JSON.stringify({ at: ISO(0), chat: 'test-session', kind: 'measure', fixed: 20_000, context: 50_000 }),
  JSON.stringify({ at: ISO(3), chat: 'test-session', kind: 'haiku', task: 'summary', charsIn: 4000, charsOut: 400, ok: true }),
  // FolioPack's sorting is no work of the chat.
  JSON.stringify({ at: ISO(4), chat: 'test-session', kind: 'haiku', task: 'categories', charsIn: 40_000, charsOut: 4000, ok: true }),
]
