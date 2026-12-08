// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { expect } from 'claude-code/testing'

import { HOME, request, saved, savedView, start, stubEngine, test } from './engine'

// The real saving's backfill (rereads.ts) reads the chat's history while the
// chat goes on: a request noted while it reads is laid on the history at its
// end, not lost (clean-up, 2026-12-08).

const TRANSCRIPT = `${HOME}/.claude/projects/-w/test-session.jsonl`
// One request in the transcript, long before the test's clock.
const RECORD = JSON.stringify({
  type: 'assistant',
  timestamp: '1970-01-01T00:00:00.000Z',
  message: { id: 'm1', model: 'claude-opus-5-5', usage: { input_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 300_000, output_tokens: 100 } },
})

// The disk, with the transcript read as bytes (the stub engine hands back
// what the disk holds, and the backfill reads ranges).
class Disk extends Map<string, string> {
  override get(key: string): string | undefined {
    const text = super.get(key)
    if (key !== TRANSCRIPT || text === undefined) return text

    return { base64: btoa(String.fromCharCode(...new TextEncoder().encode(text))) } as unknown as string
  }
}

test('a request noted while the history is read is kept on top of it', async ($, on) => {
  const files = savedView({ chunks: [{ id: 'c0', order: 0, title: 'T', topic: 't', tokens: 10_000, isSummarised: true, status: 'live' }] }, new Disk())
  files.set(TRANSCRIPT, `${RECORD}
`)
  const size = new TextEncoder().encode(`${RECORD}
`).length
  // The transcript's read waits until the test lets it go.
  let release = () => {}
  const gate = new Promise<void>(resolve => {
    release = resolve
  })
  let isReading = false
  const engine = stubEngine(on, { files, usage: { tokens: 300_000, fixed: 20_000, window: 1_000_000 } })
  on('fs.stat', async () => {
    isReading = true
    await gate

    return { value: { kind: 'file', size, mtimeMs: 0, isLink: false } }
  })
  await start($)
  await engine.clock.advance(1000)
  await request($, engine, 300_000)
  await engine.clock.advance(1000)
  expect(isReading).toBe(true)
  // The chat goes on while the history is read.
  await request($, engine, 310_000, 300_000, 't2')
  release()
  await engine.clock.advance(1000)
  const after = saved(files)
  expect(after.savingBackfilled).toBe(true)
  // The transcript's one request, then the one noted meanwhile.
  expect(after.saving?.requests).toBe(2)
  expect(after.saving?.lastTokens).toBe(310_000)
})
