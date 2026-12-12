// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The saving script (tools/real-saving.mjs) over a chat carried on under a
// new session id: its two records, the later starting with copies of the
// earlier's, give the same result as one merged record. A plain Node test
// (the mod's kit can't start Node):  node --test tests/real-saving-script.mjs

import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

import { LOG_LINES, TRANSCRIPT_LINES } from './saving-chat.ts'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'real-saving.mjs')

function run(dir, files) {
  const r = spawnSync(process.execPath, [script, ...files.map(f => join(dir, f)), '--log', join(dir, 'log'), '--window', '100000', '--json'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const { chat: _chat, ...rest } = JSON.parse(r.stdout)

  return rest
}

test('two records of one chat with overlapping copies give the same result as one merged record', () => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-saving-'))
  try {
    const write = (name, lines) => writeFileSync(join(dir, name), lines.join('\n') + '\n')
    const log = (day, id, lines) => {
      mkdirSync(join(dir, 'log', day), { recursive: true })
      writeFileSync(join(dir, 'log', day, `${id}.jsonl`), lines.join('\n') + '\n')
    }
    // The first record ends part way; the second starts with copies of all of it, then goes on.
    const cut = 6
    write('first.jsonl', TRANSCRIPT_LINES.slice(0, cut))
    write('second.jsonl', TRANSCRIPT_LINES)
    log('2026-12-01', 'first', LOG_LINES.slice(0, 2))
    log('2026-12-01', 'second', LOG_LINES.slice(2))
    // The same chat as one record, its log under one id.
    write('merged.jsonl', TRANSCRIPT_LINES)
    log('2026-12-01', 'merged', LOG_LINES)
    const merged = run(dir, ['merged.jsonl'])
    assert.ok(merged.requests > 0)
    // Given in either order, read in time order.
    assert.deepEqual(run(dir, ['first.jsonl', 'second.jsonl']), merged)
    assert.deepEqual(run(dir, ['second.jsonl', 'first.jsonl']), merged)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
