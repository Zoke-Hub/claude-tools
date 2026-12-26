// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Applied, PickerView, Trim, TrimState } from '../types'

export type { Applied, Trim, TrimKind, TrimState } from '../types'
import { escapeRegExp, shortTokens, textTokens } from './chunks'
import { errorText, note } from './debug'
import { houseFiles, wordsOf } from './house'
import { slash } from './paths'
import { OWN_SERVERS, serverKey } from './quiet'
import { MIN_CHATS, serverUse, USE_DAYS } from './serveruse'
import type { ServerUse } from './serveruse'
import { folioDir, homeDir } from './storefiles'

// Ways to cut what every message reads again: Claude Code's fixed part (the
// tools loaded in every chat, CLAUDE.md, the memory index, the skills list).
// Folio finds them, shows exactly what each would change, and changes a file
// only when "Do it" is pressed, keeping a backup and offering Undo. Rows a mod
// can't act on say where to switch it, with no button. Folio never touches the
// owner's locked notes (house-private), never drops a rule, and never
// suggests removing a skill.

export const EMPTY_TRIMS: TrimState = { rows: [], applied: [], at: 0 }

const trimsState = atom({ plugin: 'folio', key: 'trims' } as const, EMPTY_TRIMS)

// A row shows only when it saves at least this much on every message.
export const TRIM_WORTH = 500
// A CLAUDE.md line is long from this many characters.
export const LONG_LINE = 400
// The sentence kept from a long line is at most this long.
const KEPT_MAX = 260
// The words a shortened line drops must be in its note, this share of them at least.
const COVERED = 0.7
// A shortened line saves at least this much, or it stays as it is.
const LINE_WORTH = 40
// A CLAUDE.md is read in every chat, so one worthwhile line is enough for its row.
const LINES_WORTH = 40
// Detection runs again at most this often, unless asked.
const AGAIN_MS = 120_000
// The Claude app's own browser pane: switched in the app.
const BROWSER = /^claude[_ ]browser$/i

// --- CLAUDE.md lines ---------------------------------------------------------

// The note names a line points to: `name.md` in backticks.
export function notesOf(line: string): string[] {
  return [...new Set([...line.matchAll(/`([\w.-]+\.md)`/g)].map(m => m[1]!))]
}

// Where a text's sentences end, outside brackets and quotes: after a full
// stop or semicolon and a space, a full stop only before a capital (so "ADD.
// column" runs on). With `isLoose`, a colon or a dash between spaces ends one too.
export function breaksOf(text: string, isLoose = false): number[] {
  const out: number[] = []
  let depth = 0
  let isCode = false
  for (let i = 0; i < text.length - 1; i++) {
    const ch = text[i]!
    if (ch === '`') isCode = !isCode
    if (isCode) continue
    if (ch === '(' || ch === '[') depth += 1
    else if ((ch === ')' || ch === ']') && depth > 0) depth -= 1
    if (depth > 0 || text[i + 1] !== ' ') continue
    const after = text[i + 2] ?? ''
    if (ch === ';' || (ch === '.' && /[A-Z*`"(]/.test(after)) || (isLoose && (ch === ':' || ((ch === '—' || ch === '–') && text[i - 1] === ' ')))) out.push(i)
  }

  return out
}

// A text's sentences, cut where breaksOf says.
export function sentencesOf(text: string): string[] {
  const out: string[] = []
  let from = 0
  for (const at of breaksOf(text)) {
    out.push(text.slice(from, at + 1).trim())
    from = at + 1
  }
  out.push(text.slice(from).trim())

  return out.filter(s => s !== '')
}

// A long line shortened to its lead and first sentence, pointing to its notes;
// null when it can't be shortened safely (no first sentence short enough).
export function shortLine(line: string, notes: readonly string[]): string | null {
  const m = /^(\s*[-*]\s+)(\*\*[^*]+\*\*\s*)?(.*)$/.exec(line)
  if (m === null) return null
  const [, mark, lead = '', body = ''] = m
  let first = sentencesOf(body)[0] ?? ''
  if (first.length > KEPT_MAX) {
    const at = breaksOf(first, true).filter(i => i >= 60 && i <= KEPT_MAX)[0]
    if (at === undefined) return null
    first = first.slice(0, at)
  }
  first = first.replace(/\s*\([^()]*`[\w.-]+\.md`[^()]*\)/g, '').replace(/[\s.;:,]+$/, '')
  if (first.length < 20) return null

  return `${mark}${lead}${first} (details: ${notes.map(n => `\`${n}\``).join(', ')}).`
}

// Whether every sentence a shortened line leaves out is in its notes: most
// of each one's words are there, so no rule is dropped.
export function isCovered(before: string, after: string, noteText: string): boolean {
  const kept = wordsOf(after)
  const inNotes = wordsOf(noteText)

  return sentencesOf(before).every(s => {
    const dropped = [...wordsOf(s)].filter(w => !kept.has(w))

    return dropped.length === 0 || dropped.filter(w => inNotes.has(w)).length >= dropped.length * COVERED
  })
}

// The long lines of one CLAUDE.md that a note already holds, each with its
// shorter line. `noteText` reads a note by name ('' when it isn't there).
export function longLines(text: string, noteText: (name: string) => string): Array<{ before: string; after: string }> {
  const out: Array<{ before: string; after: string }> = []
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '')
    if (line.length < LONG_LINE || !/^\s*[-*]\s/.test(line)) continue
    const notes = notesOf(line)
    const texts = notes.map(noteText)
    if (notes.length === 0 || texts.some(t => t === '')) continue
    const after = shortLine(line, notes)
    if (after === null || textTokens(line) - textTokens(after) < LINE_WORTH) continue
    if (!isCovered(line, after, texts.join('\n'))) continue
    out.push({ before: line, after })
  }

  return out
}

// --- the settings file -------------------------------------------------------

type Denied = Array<Record<string, unknown>>

// The settings file with a server added to its deny list.
export function withDenied(text: string, server: string): { text: string; hadList: boolean } {
  const settings = (text.trim() === '' ? {} : JSON.parse(text)) as Record<string, unknown>
  const hadList = Array.isArray(settings.deniedMcpServers)
  const list = (hadList ? settings.deniedMcpServers : []) as Denied
  const next = list.some(x => x.serverName === server) ? list : [...list, { serverName: server }]

  return { text: `${JSON.stringify({ ...settings, deniedMcpServers: next }, null, 2)}\n`, hadList }
}

// The settings file with that server taken off its deny list again.
export function withoutDenied(text: string, server: string, hadList: boolean): string {
  const settings = JSON.parse(text) as Record<string, unknown>
  if (!Array.isArray(settings.deniedMcpServers)) return text
  const list = (settings.deniedMcpServers as Denied).filter(x => x.serverName !== server)
  const { deniedMcpServers: _, ...rest } = settings

  return `${JSON.stringify(list.length === 0 && !hadList ? rest : { ...settings, deniedMcpServers: list }, null, 2)}\n`
}

const deniedLine = (text: string) => {
  try {
    const list = (JSON.parse(text) as Record<string, unknown>).deniedMcpServers

    return `"deniedMcpServers": ${Array.isArray(list) ? JSON.stringify(list) : '(not set)'}`
  } catch {
    return '(the file is not plain JSON)'
  }
}

// --- detection ---------------------------------------------------------------

// What the computer holds that detection reads, as plain values.
export type TrimInputs = {
  home: string
  // Each CLAUDE.md with its text.
  claudeFiles: Array<{ path: string; text: string }>
  // The memory index, when there is one.
  memory: { path: string; text: string } | null
  // Notes by name, found next to a CLAUDE.md or in ~/.claude/house.
  notes: Record<string, string>
  // The user settings file's text ('' when missing).
  settings: string
  // The servers Claude Code loads itself from its own files (~/.claude.json, .mcp.json).
  ownServers: string[]
  // Every CLAUDE.md's and house note's text: a server they name is never offered.
  named: string
  // Tool calls by server across this computer's recent chats (serveruse.ts), or null until counted.
  use: Pick<ServerUse, 'chats' | 'counts'> | null
}

// Whether `text` names the server: its name, with spaces for _ and -, or as
// its tools spell it (`mcp__fetch__…`), as a word of its own.
export function isNamed(name: string, text: string): boolean {
  const bare = name.replace(/^claude\.ai /i, '')
  const forms = new Set([bare, bare.replace(/[_-]+/g, ' '), serverKey(bare)].map(f => f.toLowerCase()).filter(f => f.length >= 3))
  const lower = text.toLowerCase()

  return [...forms].some(f => new RegExp(`(^|[^a-z0-9])${escapeRegExp(f)}($|[^a-z0-9])`).test(lower))
}

const isOwnServer = (name: string, own: readonly string[]) => /^claude\.ai /i.test(name) || own.some(s => serverKey(s) === serverKey(name))

// The rows for this computer and chat.
export function trimsFor(v: PickerView, i: TrimInputs, applied: readonly Applied[] = []): Trim[] {
  const out: Trim[] = []
  const done = new Set(applied.map(a => a.id))
  const settingsPath = `${i.home}/.claude/settings.json`

  // 1. Tools loaded in every chat that no chat on this computer used lately
  // (turning them off blocks them in every chat), and no rule names.
  if (i.use !== null && i.use.chats >= MIN_CHATS) {
    const used = new Set([...Object.keys(i.use.counts), ...v.chunks.flatMap(c => c.servers.map(serverKey))])
    for (const s of v.context?.mcpServers ?? []) {
      const key = serverKey(s.name)
      if (used.has(key) || OWN_SERVERS.has(key) || s.tokens < TRIM_WORTH || isNamed(s.name, i.named)) continue
      const id = `tools:${key}`
      if (done.has(id)) continue
      if (isOwnServer(s.name, i.ownServers)) {
        let after = ''
        try {
          after = deniedLine(withDenied(i.settings, s.name).text)
        } catch {
          continue
        }
        out.push({
          id,
          kind: 'app-tools',
          title: `${s.name} tools off`,
          saves: s.tokens,
          where: settingsPath,
          changes: [{ before: deniedLine(i.settings), after }],
          how: `Turns its tools off in every chat on this computer, from the next chat (the settings’ blocked servers). No chat here used them in the last ${USE_DAYS} days. Undo takes it off again.`,
          canDo: true,
          server: s.name,
        })
      } else {
        out.push({
          id,
          kind: 'app-tools',
          title: BROWSER.test(s.name) ? 'Browser pane tools off' : `${s.name} tools off`,
          saves: s.tokens,
          where: BROWSER.test(s.name) ? 'Claude app: Settings > Code' : 'where it was added',
          changes: [],
          how: `No chat on this computer used them in the last ${USE_DAYS} days. ${
            BROWSER.test(s.name)
              ? 'The Claude app adds these, so no file holds them: switch the browser pane’s tools off in the app, Settings > Code.'
              : 'The Claude app or a plugin adds these, so Folio can’t switch them: turn them off where they were added.'
          }`,
          canDo: false,
          server: s.name,
        })
      }
    }
  }

  // 2. Long CLAUDE.md lines a house note already holds.
  for (const f of i.claudeFiles) {
    const id = `lines:${f.path}`
    if (done.has(id) || f.path.includes('/house-private/')) continue
    const changes = longLines(f.text, name => i.notes[name] ?? '')
    const saves = changes.reduce((sum, c) => sum + textTokens(c.before) - textTokens(c.after), 0)
    if (changes.length === 0 || saves < LINES_WORTH) continue
    out.push({
      id,
      kind: 'house-lines',
      title: `Shorten ${changes.length} long CLAUDE.md line${changes.length === 1 ? '' : 's'}`,
      saves,
      where: f.path,
      changes,
      how: 'Each line keeps its rule and points to its note, which holds the rest. No rule is dropped.',
      canDo: true,
    })
  }

  // 3. What else the fixed part shows: suggestions only.
  if (i.memory !== null) {
    const tokens = textTokens(i.memory.text)
    const lines = i.memory.text.split('\n').filter(l => l.trim() !== '')
    const long = lines.filter(l => l.length > 150).length
    if (tokens >= TRIM_WORTH * 4 && long > 0) {
      out.push({
        id: 'memory-index',
        kind: 'memory-index',
        title: 'Memory index',
        saves: Math.round((tokens * long) / Math.max(1, lines.length) / 2),
        where: i.memory.path,
        changes: [],
        how: `Read on every message: ${lines.length} lines, about ${shortTokens(tokens)}. ${long} run over 150 characters; a short hook each keeps the detail in its memory file.`,
        canDo: false,
      })
    }
  }
  const skills = (v.context?.fixedParts ?? []).find(p => /skill/i.test(p.name))
  if (skills !== undefined && skills.tokens >= TRIM_WORTH * 4) {
    out.push({
      id: 'skills-list',
      kind: 'skills-list',
      title: 'Skills list',
      saves: Math.round(skills.tokens / 4),
      where: 'each skill’s SKILL.md',
      changes: [],
      how: `Every skill’s description is listed on every message (about ${shortTokens(skills.tokens)}). Shorter descriptions cut it; Folio never suggests removing a skill, as other computers’ use is unseen.`,
      canDo: false,
    })
  }

  return out.sort((a, b) => Number(b.canDo) - Number(a.canDo) || b.saves - a.saves)
}

// The servers Claude Code loads from its own files, for a chat in `cwd`.
export function ownServersOf(claudeJson: string, mcpJson: string, cwd: string): string[] {
  const names: string[] = []
  try {
    const j = JSON.parse(claudeJson) as { mcpServers?: object; projects?: Record<string, { mcpServers?: object }> }
    names.push(...Object.keys(j.mcpServers ?? {}))
    const folder = slash(cwd).replace(/\/+$/, '')
    for (const [path, p] of Object.entries(j.projects ?? {})) if (slash(path).replace(/\/+$/, '') === folder) names.push(...Object.keys(p.mcpServers ?? {}))
  } catch {
    // An unreadable file names none.
  }
  try {
    names.push(...Object.keys((JSON.parse(mcpJson) as { mcpServers?: object }).mcpServers ?? {}))
  } catch {
    // None.
  }

  return [...new Set(names)]
}

// The house notes' text, read again only when a note's size or time changes.
let houseNotes: { key: string; text: string } | null = null

async function houseNotesText($: EngineInterface, home: string): Promise<string> {
  const dir = `${home}/.claude/house`
  const notes = (await $.fs.list(dir).catch(() => [])).filter(e => e.kind === 'file' && e.name.endsWith('.md'))
  const key = notes.map(e => `${e.name}:${e.size}:${e.mtimeMs}`).join('|')
  if (houseNotes?.key !== key) houseNotes = { key, text: (await Promise.all(notes.map(e => $.fs.read(`${dir}/${e.name}`).catch(() => '')))).join('\n') }

  return houseNotes.text
}

// Reads what detection needs. The owner's locked notes are never read.
export async function trimInputs($: EngineInterface, home: string, cwd: string, use: TrimInputs['use']): Promise<TrimInputs> {
  const readOr = (path: string) => $.fs.read(path).catch(() => '')
  const files = houseFiles(home, cwd)
  const claudeFiles = (await Promise.all(files.filter(f => f.endsWith('CLAUDE.md')).map(async path => ({ path, text: await readOr(path) })))).filter(f => f.text !== '')
  const memoryPath = files.find(f => f.endsWith('MEMORY.md'))
  const memoryText = memoryPath === undefined ? '' : await readOr(memoryPath)
  const notes: Record<string, string> = {}
  for (const f of claudeFiles) {
    for (const line of f.text.split('\n')) {
      if (line.length < LONG_LINE) continue
      for (const name of notesOf(line)) {
        if (notes[name] !== undefined) continue
        const folder = f.path.slice(0, f.path.lastIndexOf('/'))
        const places = [`${home}/.claude/house/${name}`, `${folder}/${name}`].filter(p => !p.includes('/house-private/'))
        let text = ''
        for (const p of places) if (text === '') text = await readOr(p)
        notes[name] = text
      }
    }
  }
  const folder = slash(cwd).replace(/\/+$/, '')

  return {
    home,
    claudeFiles,
    memory: memoryPath === undefined || memoryText === '' ? null : { path: memoryPath, text: memoryText },
    notes,
    settings: await readOr(`${home}/.claude/settings.json`),
    ownServers: ownServersOf(await readOr(`${home}/.claude.json`), folder === '' ? '' : await readOr(`${folder}/.mcp.json`), cwd),
    named: [...claudeFiles.map(f => f.text), await houseNotesText($, home)].join('\n'),
    use,
  }
}

const appliedPath = (home: string) => `${folioDir(home)}/suggestions/applied.json`

// To show them, a list that can't be read is an empty one; to write it again
// (`isToWrite`), a list that is there but can't be read stops the change.
async function readApplied($: EngineInterface, home: string, isToWrite = false): Promise<Applied[]> {
  const text = await readThere($, appliedPath(home)).catch(err => {
    if (isToWrite) throw err

    return ''
  })
  try {
    const list = JSON.parse(text) as unknown

    return Array.isArray(list) ? (list as Applied[]) : []
  } catch {
    return []
  }
}

// A file's text, '' when there is none. One that is there but can't be read
// (locked, half written) is no empty one: written over, it would be lost.
async function readThere($: EngineInterface, path: string): Promise<string> {
  return $.fs.read(path).catch(async err => {
    if (await $.fs.exists(path)) throw err

    return ''
  })
}

// Looking, Do it and Undo take turns, so a slow look never writes over what a
// later one found (a done row coming back with Do it again).
let queue: Promise<unknown> = Promise.resolve()

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work)
  queue = run.catch(() => {})

  return run
}

// Looks again (at most every two minutes unless `isForced`). Cheap enough for
// every context refresh: the use across chats is counted apart, once a day.
async function look($: EngineInterface, v: PickerView, isForced: boolean): Promise<void> {
  const now = await $.clock.now()
  const state = await read($, trimsState)
  if (!isForced && state.at > 0 && now - state.at < AGAIN_MS) return
  const home = await homeDir($)
  const applied = await readApplied($, home)
  const use = await serverUse($, home, now, () => refreshTrims($, v, true))
  const rows = trimsFor(v, await trimInputs($, home, v.cwd, use), applied)
  await update($, trimsState, () => ({ rows, applied, at: now }))
}

export function refreshTrims($: EngineInterface, v: PickerView, isForced = false): Promise<void> {
  return inTurn(() => look($, v, isForced))
}

// --- Do it and Undo ----------------------------------------------------------

const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')

// The text with each change's line replaced, or null when a line isn't there
// as it was (the file changed since).
export function replaced(text: string, changes: ReadonlyArray<{ before: string; after: string }>, isBack = false): string | null {
  const lines = text.split('\n')
  for (const c of changes) {
    const [from, to] = isBack ? [c.after, c.before] : [c.before, c.after]
    const at = lines.findIndex(l => l.replace(/\r$/, '') === from)
    if (at < 0) return null
    lines[at] = `${to}${lines[at]!.endsWith('\r') ? '\r' : ''}`
  }

  return lines.join('\n')
}

// Makes a row's change: a backup of the file first, then the change, then a
// toast with what changed and how to undo it.
export function doTrim($: EngineInterface, v: PickerView, id: string): Promise<string> {
  return inTurn(() => doIt($, v, id))
}

async function doIt($: EngineInterface, v: PickerView, id: string): Promise<string> {
  const row = (await read($, trimsState)).rows.find(r => r.id === id)
  const home = await homeDir($)
  // A second press before the row went: done already.
  if (row === undefined || !row.canDo || (await readApplied($, home)).some(a => a.id === id)) return ''
  const now = await $.clock.now()
  let said: string
  try {
    const text = await readThere($, row.where)
    const others = (await readApplied($, home, true)).filter(a => a.id !== id)
    const backup = `${folioDir(home)}/suggestions/backups/${stamp(now)}-${row.where.split('/').pop()}`
    let next: string | null
    let hadList: boolean | undefined
    if (row.kind === 'app-tools') {
      const made = withDenied(text, row.server!)
      next = made.text
      hadList = made.hadList
    } else {
      next = replaced(text, row.changes)
    }
    if (next === null) {
      said = `${row.where.split('/').pop()} changed since Folio looked; nothing was changed.`
    } else {
      await $.fs.write(backup, text)
      await $.fs.write(row.where, next)
      const entry: Applied = { id, kind: row.kind, title: row.title, file: row.where, backup, changes: row.changes, at: now, ...(row.server === undefined ? {} : { server: row.server }), ...(hadList === undefined ? {} : { hadList }) }
      await $.fs.write(appliedPath(home), JSON.stringify([...others, entry], null, 2))
      said = `${row.title}: ${row.where} changed (from the next chat). Undo is on its row in Suggestions; a backup is at ${backup}.`
    }
  } catch (err) {
    said = `Folio couldn't change ${row.where}: ${errorText(err)}. Nothing was changed.`
    void note($, said)
  }
  $.ui.toast(said)
  await look($, v, true)

  return said
}

// Puts a change back: the lines Folio wrote go back to what they were, or the
// server comes off the blocked list. A file changed since keeps its backup.
export function undoTrim($: EngineInterface, v: PickerView, id: string): Promise<string> {
  return inTurn(() => undoIt($, v, id))
}

async function undoIt($: EngineInterface, v: PickerView, id: string): Promise<string> {
  const home = await homeDir($)
  const applied = await readApplied($, home)
  const entry = applied.find(a => a.id === id)
  if (entry === undefined) return ''
  let said: string
  try {
    const text = await $.fs.read(entry.file)
    const back = entry.kind === 'app-tools' ? withoutDenied(text, entry.server!, entry.hadList ?? false) : replaced(text, entry.changes, true)
    if (back === null) {
      said = `${entry.file.split('/').pop()} changed since; nothing was put back. The backup is at ${entry.backup}.`
    } else {
      await $.fs.write(entry.file, back)
      await $.fs.write(appliedPath(home), JSON.stringify(applied.filter(a => a.id !== id), null, 2))
      said = `${entry.title}: undone, ${entry.file} is as it was.`
    }
  } catch (err) {
    said = `Folio couldn't undo it: ${errorText(err)}. The backup is at ${entry.backup}.`
  }
  $.ui.toast(said)
  await look($, v, true)

  return said
}

