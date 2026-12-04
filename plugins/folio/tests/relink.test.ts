// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { expect, test } from 'claude-code/testing'
import type { SessionMessage } from 'claude-code'

import { buildFolded, noPlan } from '../hooks/fold'
import { mendFoldedChats, relinkTranscript } from '../hooks/relink'
import { EMPTY_VIEW } from '../hooks/store'

// A fold's chat as Claude Code writes it (2.1.334), and as it reads it back on
// a resume: what the app shows and what a resume loads follow from the rows'
// parent links alone.

type Row = {
  type: 'user' | 'assistant' | 'system'
  subtype?: string
  uuid: string
  parentUuid: string | null
  sourceToolAssistantUUID?: string
  message?: { content: unknown }
}

let made = 0
const newId = () => `u${++made}`

// A chat with a finished Bash call, a finished pair of calls made at once,
// and a call that failed.
function calls(): SessionMessage[] {
  return [
    { role: 'user', text: 'make the subclips', toolUses: [] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'bash1', tool: 'Bash', input: { command: 'make clips' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'bash1', text: 'made 19', isError: false }] },
    { role: 'assistant', text: 'done', toolUses: [] },
    { role: 'user', text: 'read both', toolUses: [] },
    {
      role: 'assistant',
      text: '',
      toolUses: [
        { tool_use_id: 'pair1', tool: 'Read', input: { file_path: '/a' } },
        { tool_use_id: 'pair2', tool: 'Read', input: { file_path: '/b' } },
      ],
    },
    {
      role: 'user',
      text: '',
      toolUses: [],
      toolResults: [
        { tool_use_id: 'pair1', text: 'a', isError: false },
        { tool_use_id: 'pair2', text: 'b', isError: false },
      ],
    },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'fail1', tool: 'Bash', input: { command: 'false' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'fail1', text: 'Exit code 1', isError: true }] },
    { role: 'assistant', text: 'it failed', toolUses: [] },
  ]
}

// The rows Claude Code keeps for a message, as it first writes them: one row
// per call (each after the last), and each result in a row of its own whose
// parent is its call's row.
function rowsOf(messages: readonly SessionMessage[], start: string | null): { rows: Row[]; byMessage: Row[][] } {
  const rows: Row[] = []
  const byMessage: Row[][] = []
  const callRow = new Map<string, string>()
  let last = start
  for (const m of messages) {
    const own: Row[] = []
    if (m.role === 'assistant' && m.toolUses.length > 0) {
      for (const u of m.toolUses) {
        const row: Row = { type: 'assistant', uuid: newId(), parentUuid: last, message: { content: [{ type: 'tool_use', id: u.tool_use_id, name: u.tool, input: u.input }] } }
        callRow.set(u.tool_use_id, row.uuid)
        own.push(row)
        last = row.uuid
      }
    } else if ((m.toolResults?.length ?? 0) > 0) {
      for (const r of m.toolResults!) {
        const source = callRow.get(r.tool_use_id)!
        const row: Row = { type: 'user', uuid: newId(), parentUuid: source, sourceToolAssistantUUID: source, message: { content: [{ type: 'tool_result', tool_use_id: r.tool_use_id, content: r.text }] } }
        own.push(row)
        last = row.uuid
      }
    } else {
      const row: Row = { type: m.role, uuid: newId(), parentUuid: last, message: { content: [{ type: 'text', text: m.text }] } }
      own.push(row)
      last = row.uuid
    }
    rows.push(...own)
    byMessage.push(own)
  }

  return { rows, byMessage }
}

// A compaction a plugin answered, written as Claude Code writes it: a
// boundary, then every message handed back under a new row id. One handed
// back by its handle is a copy of its rows, the old call row's id still in
// each result row; one rebuilt is a new row. A result row's parent is its
// call's row when it names one the chat has; any other row follows the row
// before it.
function writeFold(before: Row[], byMessage: Row[][], handed: readonly SessionMessage[]): Row[] {
  const known = new Set(before.map(r => r.uuid))
  const boundary: Row = { type: 'system', subtype: 'compact_boundary', uuid: newId(), parentUuid: null }
  const out: Row[] = [boundary]
  let last = boundary.uuid
  for (const m of handed) {
    const source = m.handle === undefined ? undefined : byMessage[Number(m.handle)]
    const rows: Row[] =
      source !== undefined
        ? source.map(r => ({ ...r, uuid: newId() }))
        : [
            m.role === 'user' && (m.toolResults?.length ?? 0) > 0
              ? { type: 'user', uuid: newId(), parentUuid: null, message: { content: m.toolResults!.map(r => ({ type: 'tool_result', tool_use_id: r.tool_use_id, content: r.text })) } }
              : { type: m.role, uuid: newId(), parentUuid: null, message: { content: [...(m.text === '' ? [] : [{ type: 'text', text: m.text }]), ...m.toolUses.map(u => ({ type: 'tool_use', id: u.tool_use_id, name: u.tool, input: u.input }))] } },
          ]
    for (const r of rows) {
      r.parentUuid = r.sourceToolAssistantUUID !== undefined && known.has(r.sourceToolAssistantUUID) ? r.sourceToolAssistantUUID : last
      known.add(r.uuid)
      out.push(r)
      last = r.uuid
    }
  }

  return [...before, ...out]
}

const blocks = (r: Row) => (Array.isArray(r.message?.content) ? (r.message.content as Array<{ type: string; id?: string; tool_use_id?: string }>) : [])

// The chat a resume loads: from the newest row back along its parents, read
// from the newest compaction on (rows before it are not loaded). `cutOff`: the
// walk met a parent that isn't loaded, so the resume says older messages
// weren't loaded. `running`: calls in the loaded chat with no result in it,
// which the app draws as still running; `orphaned`: results whose call isn't
// in it, which the resume drops.
function resumed(rows: readonly Row[]) {
  const from = rows.map(r => r.subtype).lastIndexOf('compact_boundary')
  const loaded = new Map(rows.slice(Math.max(0, from)).map(r => [r.uuid, r]))
  const chain: Row[] = []
  let at: Row | undefined = rows.at(-1)
  let cutOff = false
  while (at !== undefined) {
    chain.unshift(at)
    if (at.parentUuid === null) break
    const parent = loaded.get(at.parentUuid)
    if (parent === undefined) cutOff = true
    at = parent
  }
  // Results reach the chat through their own rows, which hang off their call's row.
  const inChain = new Set(chain.map(r => r.uuid))
  const results = [...loaded.values()].filter(r => r.type === 'user' && r.parentUuid !== null && inChain.has(r.parentUuid) && blocks(r).some(b => b.type === 'tool_result'))
  const callIds = chain.flatMap(r => blocks(r).filter(b => b.type === 'tool_use').map(b => b.id!))
  const resultIds = [...chain, ...results].flatMap(r => blocks(r).filter(b => b.type === 'tool_result').map(b => b.tool_use_id!))

  return {
    cutOff,
    running: callIds.filter(id => !resultIds.includes(id)),
    orphaned: [...new Set(resultIds)].filter(id => !callIds.includes(id)),
  }
}

// The chat handed to a fold, each message with its handle.
const withHandles = (messages: readonly SessionMessage[]) => messages.map((m, i) => ({ ...m, handle: String(i) }))

test('a folded chat keeps every finished call with its result: none runs, none is orphaned, nothing is cut off', async () => {
  const messages = withHandles(calls())
  const { rows, byMessage } = rowsOf(messages, null)
  const built = await buildFolded({} as never, messages, { ...EMPTY_VIEW }, noPlan())
  // Every message of results goes back rebuilt, with no handle.
  expect(built.messages.filter(m => (m.toolResults?.length ?? 0) > 0).every(m => m.handle === undefined)).toBe(true)
  const after = resumed(writeFold(rows, byMessage, built.messages))
  expect(after).toEqual({ cutOff: false, running: [], orphaned: [] })
  // The failed call's result is still an error.
  expect(built.messages.find(m => m.toolResults?.[0]?.tool_use_id === 'fail1')!.toolResults![0]!.isError).toBe(true)
})

test('handed back by their handles, results would leave calls running and the chat cut off (what a fold did before)', () => {
  const messages = withHandles(calls())
  const { rows, byMessage } = rowsOf(messages, null)
  const after = resumed(writeFold(rows, byMessage, messages))
  expect(after.cutOff).toBe(true)
})

// A transcript as JSON lines.
const jsonl = (rows: readonly Row[]) => `${rows.map(r => JSON.stringify({ ...r, isSidechain: false })).join('\n')}\n`
const rowsIn = (text: string) =>
  text
    .split('\n')
    .filter(Boolean)
    .map(l => JSON.parse(l) as Row)

// A chat folded by a Folio that handed results back by their handles, and a
// call still running after the fold (no result anywhere).
function foldedBefore(): { text: string; running: string } {
  const messages = withHandles(calls())
  const { rows, byMessage } = rowsOf(messages, null)
  const folded = writeFold(rows, byMessage, messages)
  const open: Row = { type: 'assistant', uuid: newId(), parentUuid: folded.at(-1)!.uuid, message: { content: [{ type: 'tool_use', id: 'live1', name: 'Bash', input: {} }] } }

  return { text: jsonl([...folded, open]), running: 'live1' }
}

test('the mend relinks every copied result to its copied call, leaves a running call alone, and changes nothing more', () => {
  const { text, running } = foldedBefore()
  expect(resumed(rowsIn(text)).cutOff).toBe(true)
  const done = relinkTranscript(text)
  // bash1, pair1, pair2 and fail1: one row each.
  expect(done.fixed).toBe(4)
  const after = resumed(rowsIn(done.text))
  expect(after.cutOff).toBe(false)
  expect(after.orphaned).toEqual([])
  expect(after.running).toEqual([running])
  // Only the four rows changed, and in their two ids alone.
  const was = text.split('\n')
  const now = done.text.split('\n')
  expect(now.length).toBe(was.length)
  const changed = now.filter((l, i) => l !== was[i])
  expect(changed.length).toBe(4)
  for (const l of changed) {
    const r = JSON.parse(l) as Row
    expect(r.sourceToolAssistantUUID).toBe(r.parentUuid!)
  }
  // Mended once: a second pass finds nothing.
  expect(relinkTranscript(done.text)).toEqual({ text: done.text, fixed: 0 })
})

// The disk and the engine calls the mend makes, for a home of two folded chats.
function disk(open: string[]) {
  const home = '/h'
  const files = new Map<string, string>()
  const times = new Map<string, number>()
  const put = (path: string, text: string) => {
    files.set(path, text)
    times.set(path, (times.get(path) ?? 0) + 1)
  }
  const sessions = `${home}/.claude/folio/sessions`
  for (const id of ['old', 'mine', 'other']) {
    put(`${sessions}/${id}/index.json`, JSON.stringify({ folds: 2, cwd: '/w' }))
    put(`${home}/.claude/projects/-w/${id}.jsonl`, foldedBefore().text)
  }
  open.forEach((id, i) => put(`${home}/.claude/sessions/${i}.json`, JSON.stringify({ pid: i, sessionId: id })))
  const list = (dir: string) =>
    [...new Set([...files.keys()].filter(p => p.startsWith(`${dir}/`)).map(p => p.slice(dir.length + 1).split('/')[0]!))].map(name => ({
      name,
      kind: files.has(`${dir}/${name}`) ? ('file' as const) : ('dir' as const),
      size: 0,
      mtimeMs: 0,
      isLink: false,
    }))
  const $ = {
    env: { get: async (k: string) => (k === 'HOME' ? home : undefined) },
    clock: { now: async () => Date.UTC(2026, 11, 4) },
    session: { id: async () => 'mine' },
    fs: {
      list: async (dir: string) => list(dir),
      exists: async (p: string) => files.has(p),
      read: async (p: string, o?: { as?: string; offset?: number; length?: number }) => {
        const text = files.get(p)
        if (text === undefined) throw new Error(`no file ${p}`)
        if (o?.as !== 'bytes') return text
        const bytes = new TextEncoder().encode(text).slice(o.offset ?? 0, (o.offset ?? 0) + (o.length ?? text.length))

        return { base64: btoa(String.fromCharCode(...bytes)) }
      },
      stat: async (p: string) => {
        if (!files.has(p)) throw new Error(`no file ${p}`)

        return { kind: 'file', size: new TextEncoder().encode(files.get(p)!).length, mtimeMs: times.get(p)!, isLink: false }
      },
      copy: async (a: string, b: string) => put(b, files.get(a)!),
      write: async (p: string, t: string) => put(p, t),
    },
  }

  return { $: $ as never, files, transcript: (id: string) => `${home}/.claude/projects/-w/${id}.jsonl`, backup: (id: string) => `${home}/.claude/folio/relink-backups/2026-12-04/${id}.jsonl` }
}

test('closed folded chats are mended once, after a backup; the running chat and chats open elsewhere are left alone', async () => {
  const d = disk(['other'])
  const was = new Map(['old', 'mine', 'other'].map(id => [id, d.files.get(d.transcript(id))!]))
  await mendFoldedChats(d.$, 'mine')
  expect(resumed(rowsIn(d.files.get(d.transcript('old'))!)).cutOff).toBe(false)
  expect(d.files.get(d.backup('old'))).toBe(was.get('old'))
  // The running chat, and one open in another Claude Code, are not touched.
  expect(d.files.get(d.transcript('mine'))).toBe(was.get('mine'))
  expect(d.files.get(d.transcript('other'))).toBe(was.get('other'))
  expect(d.files.has(d.backup('mine'))).toBe(false)
  expect(d.files.has(d.backup('other'))).toBe(false)
  // A mended chat is not read again.
  const mended = d.files.get(d.transcript('old'))
  d.files.delete(d.backup('old'))
  await mendFoldedChats(d.$, 'mine')
  expect(d.files.has(d.backup('old'))).toBe(false)
  expect(d.files.get(d.transcript('old'))).toBe(mended)
})
