// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import type { EngineInterface } from 'claude-code'

import { errorText, note } from './debug'
import { serverOfTool } from './quiet'
import { folioDir } from './storefiles'

// Which MCP servers the chats on this computer used lately: every tool call a
// transcript holds (`~/.claude/projects/<folder>/<chat>.jsonl` and its
// subagents') in the last USE_DAYS days, counted by server. Turning a server's
// tools off blocks it in every chat, so it is judged by all of them, never by
// one chat alone.
//
// Counting reads gigabytes, so it never runs on the context refresh's path: the
// counts are kept in a file and counted again at most once a day, in the
// background, one count at a time. Each count reads only what a transcript
// gained since the last one (they only grow), and the whole file again only
// when it shrank (a relink rewrote it).

export const USE_DAYS = 30
const DAY_MS = 86_400_000
// The counts are trusted only once this many chats were read.
export const MIN_CHATS = 5
// What the engine reads at a time.
const RANGE = 4 * 1024 * 1024
// Each read starts this far before where the last one ended, so a call cut
// in two is still seen whole (counted twice at worst: only none or some matters).
const OVERLAP = 512

// One tool call as a transcript writes it; tool lists (which also carry
// `"name":"mcp__…"`) never match.
const TOOL_USE = /"type":"tool_use","id":"[^"]*","name":"(mcp__[^"]+)"/g

type FileUse = { size: number; mtimeMs: number; counts: Record<string, number> }

export type ServerUse = {
  // When it was counted.
  at: number
  // How many chats (not subagents) it read.
  chats: number
  // Tool calls by server key, across them all.
  counts: Record<string, number>
  // Each transcript's own counts and how far it was read.
  files: Record<string, FileUse>
}

const usePath = (home: string) => `${folioDir(home)}/suggestions/server-use.json`

// Adds the tool calls in `text` to `into`, by server.
export function countCalls(text: string, into: Record<string, number>): void {
  for (const m of text.matchAll(TOOL_USE)) {
    const server = serverOfTool(m[1]!)
    if (server !== null) into[server] = (into[server] ?? 0) + 1
  }
}

// The counts as last kept, or null when never counted (or unreadable).
export async function readUse($: EngineInterface, home: string): Promise<ServerUse | null> {
  try {
    const use = JSON.parse(await $.fs.read(usePath(home))) as ServerUse

    return typeof use.at === 'number' && typeof use.counts === 'object' ? use : null
  } catch {
    return null
  }
}

// Every transcript changed in the window, with its size and time.
async function transcripts($: EngineInterface, home: string, since: number): Promise<Array<{ path: string; size: number; mtimeMs: number; isChat: boolean }>> {
  const root = `${home}/.claude/projects`
  const out: Array<{ path: string; size: number; mtimeMs: number; isChat: boolean }> = []
  for (const folder of await $.fs.list(root).catch(() => [])) {
    if (folder.kind !== 'dir') continue
    const dir = `${root}/${folder.name}`
    for (const e of await $.fs.list(dir).catch(() => [])) {
      if (e.kind === 'file' && e.name.endsWith('.jsonl') && e.mtimeMs >= since) out.push({ path: `${dir}/${e.name}`, size: e.size, mtimeMs: e.mtimeMs, isChat: true })
      if (e.kind !== 'dir' || e.mtimeMs < since) continue
      for (const s of await $.fs.list(`${dir}/${e.name}/subagents`).catch(() => [])) {
        if (s.kind === 'file' && s.name.endsWith('.jsonl') && s.mtimeMs >= since) out.push({ path: `${dir}/${e.name}/subagents/${s.name}`, size: s.size, mtimeMs: s.mtimeMs, isChat: false })
      }
    }
  }

  return out
}

// Counts again: only what each transcript gained since `before`.
export async function countUse($: EngineInterface, home: string, now: number, before: ServerUse | null): Promise<ServerUse> {
  const files: Record<string, FileUse> = {}
  let chats = 0
  for (const t of await transcripts($, home, now - USE_DAYS * DAY_MS)) {
    if (t.isChat) chats += 1
    const old = before?.files[t.path]
    const isGrown = old !== undefined && t.size >= old.size
    if (isGrown && t.size === old.size) {
      files[t.path] = { ...old, mtimeMs: t.mtimeMs }
      continue
    }
    const counts: Record<string, number> = isGrown ? { ...old.counts } : {}
    for (let at = isGrown ? Math.max(0, old.size - OVERLAP) : 0; at < t.size; at += RANGE - OVERLAP) {
      const text = await $.fs.read(t.path, { offset: at, length: Math.min(RANGE, t.size - at) }).catch(() => '')
      countCalls(String(text), counts)
      if (at + RANGE >= t.size) break
    }
    files[t.path] = { size: t.size, mtimeMs: t.mtimeMs, counts }
  }
  const counts: Record<string, number> = {}
  for (const f of Object.values(files)) for (const [k, n] of Object.entries(f.counts)) counts[k] = (counts[k] ?? 0) + n

  return { at: now, chats, counts, files }
}

// The count under way, so two never run at once.
let counting: Promise<void> | null = null

// The counts to judge by, or null until there are some; when they are a day
// old or missing, a count starts in the background and `onCounted` runs when
// it is kept.
export async function serverUse($: EngineInterface, home: string, now: number, onCounted: () => Promise<void>): Promise<ServerUse | null> {
  const use = await readUse($, home)
  if ((use === null || now - use.at >= DAY_MS) && counting === null) {
    counting = (async () => {
      try {
        const next = await countUse($, home, now, use)
        await $.fs.write(usePath(home), JSON.stringify(next))
        await onCounted()
      } catch (err) {
        void note($, `server-use count failed: ${errorText(err)}`)
      } finally {
        counting = null
      }
    })()
  }

  return use
}

// For tests: wait for the count under way.
export async function countDone(): Promise<void> {
  await counting
}
