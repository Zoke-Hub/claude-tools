// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import type { EngineInterface } from 'claude-code'

import { slash } from './paths'
import { folioDir, homeDir, parsed, readJson, sessionsDir } from './store'
import { errorText, logEvent } from './debug'

// Mends chats folded before a fold rebuilt every message of tool results
// (fold.ts, PICTURE_NOTE). In such a chat, Claude Code wrote each copied row
// of results with its parent the row of its call from before the fold, so the
// folded chat runs back into the old one at its newest result: the app draws
// the copied calls as still running, a resume drops their results as
// orphaned, and loads only the stretch after that result ("Messages in this
// session from before … weren't loaded"). The mend gives each such row its
// call's copy after the same fold as its parent, as the row was written the
// first time, and changes nothing else: a call with no result anywhere is
// still running and is left alone.

// A compaction's mark in the transcript: what follows it is the chat after it.
const BOUNDARY = '"subtype":"compact_boundary"'

type Row = {
  type?: string
  uuid?: string
  parentUuid?: string | null
  isSidechain?: boolean
  sourceToolAssistantUUID?: string
  message?: { content?: unknown }
}

const blocksOf = (row: Row): Array<{ type?: string; id?: string; tool_use_id?: string }> => (Array.isArray(row.message?.content) ? (row.message.content as never[]) : [])

// The transcript `text` mended: each row of tool results whose parent is a row
// from before the newest compaction ahead of it takes, in its place, the newest
// row since that compaction holding its call. `fixed`: how many rows changed.
// A row is changed only in those two ids, as written, so every other byte of
// the file stays as it was.
export function relinkTranscript(text: string): { text: string; fixed: number } {
  const lines = text.split('\n')
  // Each row's stretch: how many compactions come before it.
  const stretchOf = new Map<string, number>()
  let stretch = 0
  // Since the newest compaction, each call's row by its id.
  let calls = new Map<string, string>()
  let fixed = 0
  for (const [i, line] of lines.entries()) {
    if (!line.startsWith('{')) continue
    if (line.includes(BOUNDARY)) {
      const row = parsed<Row & { subtype?: string }>(line)
      if (row?.type === 'system' && row.subtype === 'compact_boundary') {
        stretch += 1
        calls = new Map()
      }
    }
    if (!line.includes('"uuid"')) continue
    const row = parsed<Row>(line)
    if (row === null || typeof row.uuid !== 'string') continue
    const isChat = row.isSidechain !== true
    if (isChat && row.type === 'user' && typeof row.parentUuid === 'string' && (stretchOf.get(row.parentUuid) ?? stretch) < stretch) {
      const call = blocksOf(row)
        .filter(b => b.type === 'tool_result' && typeof b.tool_use_id === 'string')
        .map(b => calls.get(b.tool_use_id!))
        .find(x => x !== undefined)
      if (call !== undefined) {
        const was = row.parentUuid
        let mended = line.replace(`"parentUuid":"${was}"`, `"parentUuid":"${call}"`)
        if (row.sourceToolAssistantUUID === was) mended = mended.replace(`"sourceToolAssistantUUID":"${was}"`, `"sourceToolAssistantUUID":"${call}"`)
        if (parsed<Row>(mended)?.parentUuid === call) {
          lines[i] = mended
          fixed += 1
        }
      }
    }
    if (isChat && row.type === 'assistant') for (const b of blocksOf(row)) if (b.type === 'tool_use' && typeof b.id === 'string') calls.set(b.id, row.uuid)
    stretchOf.set(row.uuid, stretch)
  }

  return { text: fixed === 0 ? text : lines.join('\n'), fixed }
}

// What the engine reads at a time.
const RANGE = 4 * 1024 * 1024

// A file read whole, in ranges, as UTF-8. Each range is decoded up to its last
// line end (one byte in UTF-8, so never inside a character); the rest goes
// with the next range.
async function readWhole($: EngineInterface, path: string, size: number): Promise<string> {
  const decoder = new TextDecoder()
  let out = ''
  let rest = new Uint8Array(0)
  for (let at = 0; at < size; at += RANGE) {
    const got = (await $.fs.read(path, { as: 'bytes', offset: at, length: Math.min(RANGE, size - at) })) as { base64: string }
    const range = Uint8Array.from(atob(got.base64), ch => ch.charCodeAt(0))
    const bytes = new Uint8Array(rest.length + range.length)
    bytes.set(rest)
    bytes.set(range, rest.length)
    const end = bytes.lastIndexOf(10) + 1
    out += decoder.decode(bytes.subarray(0, end))
    rest = bytes.slice(end)
  }

  return out + decoder.decode(rest)
}

// The chats open now, in any Claude Code on this computer: each running
// session names its id in ~/.claude/sessions/<process>.json.
async function openChats($: EngineInterface, home: string): Promise<Set<string>> {
  const dir = `${home}/.claude/sessions`
  const entries = await $.fs.list(dir).catch(() => [])
  const ids = await Promise.all(entries.filter(e => e.kind === 'file' && e.name.endsWith('.json')).map(e => readJson<{ sessionId?: unknown }>($, `${dir}/${e.name}`)))

  return new Set(ids.map(x => x?.sessionId).filter((x): x is string => typeof x === 'string'))
}

// Where a chat's transcript is: in the folder Claude Code names after the
// chat's own folder, else in whichever project folder holds it.
async function transcriptOf($: EngineInterface, home: string, id: string, cwd: string): Promise<string | null> {
  const projects = `${home}/.claude/projects`
  const named = `${projects}/${slash(cwd).replace(/[^A-Za-z0-9]/g, '-')}/${id}.jsonl`
  if (cwd !== '' && (await $.fs.exists(named).catch(() => false))) return named
  for (const folder of await $.fs.list(projects).catch(() => [])) {
    const path = `${projects}/${folder.name}/${id}.jsonl`
    if (folder.kind === 'dir' && (await $.fs.exists(path).catch(() => false))) return path
  }

  return null
}

// What was looked at, by chat: the transcript's size and time then, so an
// unchanged one is never read again.
type Seen = Record<string, { size: number; mtimeMs: number; fixed: number }>

const seenPath = (home: string) => `${folioDir(home)}/relinked.json`

let isRunning = false

// Once a Claude Code start, after the chat is settled: every other chat Folio
// folded, closed now and changed since it was last looked at, is read and,
// where it needs it, mended. Its transcript is copied first to
// ~/.claude/folio/relink-backups/<date>/<chat>.jsonl. A chat open anywhere is
// left for a later start, the running one (`own`) always; one that changes
// while it is read is left too.
export async function mendFoldedChats($: EngineInterface, own: string): Promise<void> {
  if (isRunning) return
  isRunning = true
  try {
    const home = await homeDir($)
    const seen = (await readJson<Seen>($, seenPath(home))) ?? {}
    let isSeenChanged = false
    for (const folder of await $.fs.list(sessionsDir(home)).catch(() => [])) {
      const id = folder.name
      if (folder.kind !== 'dir' || id === own) continue
      const index = await readJson<{ folds?: number; cwd?: string }>($, `${sessionsDir(home)}/${id}/index.json`)
      if (index === null || (index.folds ?? 0) === 0) continue
      const path = await transcriptOf($, home, id, index.cwd ?? '')
      if (path === null) continue
      const stat = await $.fs.stat(path).catch(() => null)
      if (stat === null || stat.kind !== 'file') continue
      const was = seen[id]
      if (was !== undefined && was.size === stat.size && was.mtimeMs === stat.mtimeMs) continue
      if ((await openChats($, home)).has(id)) continue
      try {
        const done = relinkTranscript(await readWhole($, path, stat.size))
        if (done.fixed > 0) {
          const now = await $.fs.stat(path)
          if (now.size !== stat.size || now.mtimeMs !== stat.mtimeMs || (await openChats($, home)).has(id)) continue
          const day = new Date(await $.clock.now()).toISOString().slice(0, 10)
          await $.fs.copy(path, `${folioDir(home)}/relink-backups/${day}/${id}.jsonl`)
          await $.fs.write(path, done.text)
        }
        const after = await $.fs.stat(path)
        seen[id] = { size: after.size, mtimeMs: after.mtimeMs, fixed: done.fixed }
        isSeenChanged = true
        if (done.fixed > 0) void logEvent($, 'relinked', { chat: id, rows: done.fixed })
      } catch (err) {
        void logEvent($, 'relink-failed', { chat: id, why: errorText(err) })
      }
    }
    if (isSeenChanged) await $.fs.write(seenPath(home), JSON.stringify(seen))
  } finally {
    isRunning = false
  }
}
