// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { expect, test as kitTest } from 'claude-code/testing'

import type { FsEntry } from 'claude-code'

import type { PickerView } from '../types'
import { EMPTY_VIEW } from '../hooks/storeshape'
import { countCalls, countDone, countUse } from '../hooks/serveruse'
import { isNamed, longLines, ownServersOf, replaced, sentencesOf, shortLine, trimsFor, withDenied, withoutDenied } from '../hooks/trims'
import type { TrimInputs } from '../hooks/trims'
import { file, HOME, openPanel, recentChats, savedView, start, stubEngine, test } from './engine'

// A long CLAUDE.md line whose note holds all of it, and the line Do it makes of it.
const LONG =
  '- **Colours:** every chart uses the house palette from the style guide, with one accent per frame. Accent colours never touch each other; the background stays the paper colour throughout; text sits on solid fills only; charts label their lines directly instead of using a legend; grey carries every secondary mark so the accent reads first; check every frame against the palette before each review round (`colour-rules.md`).'
const SHORT = '- **Colours:** every chart uses the house palette from the style guide, with one accent per frame (details: `colour-rules.md`).'
const NOTE = `# Colour rules\n\n${LONG.slice(2)}\n`
const CLAUDE_MD = `# Rules\n\n${LONG}\n- **Short:** a short rule stays as it is (\`colour-rules.md\`).\n`

const chunk = (i: number, servers: string[] = []) => ({ id: `c${i}`, order: i, title: `Chunk ${i}`, tokens: 10_000, isSummarised: true, status: 'live', servers })

const viewWith = (o: Partial<PickerView> = {}): PickerView =>
  ({
    ...EMPTY_VIEW,
    chunks: [0, 1, 2].map(i => chunk(i)) as never,
    context: { tokens: 100_000, window: 1_000_000, compactAt: null, fixed: 30_000, fixedParts: [{ name: 'Skills', tokens: 6000 }], mcpServers: [{ name: 'fetch', tokens: 3000 }, { name: 'Claude_Browser', tokens: 8000 }, { name: 'folio', tokens: 4000 }, { name: 'used-one', tokens: 5000 }] } as never,
    ...o,
  }) as PickerView

const inputs = (o: Partial<TrimInputs> = {}): TrimInputs => ({
  home: HOME,
  claudeFiles: [{ path: `${HOME}/.claude/CLAUDE.md`, text: CLAUDE_MD }],
  memory: null,
  notes: { 'colour-rules.md': NOTE },
  settings: '{\n  "env": {}\n}\n',
  ownServers: ['fetch'],
  named: '',
  use: { chats: 5, counts: {} },
  ...o,
})

kitTest('a long line its note holds is shortened to its lead and first sentence, pointing to the note', () => {
  expect(LONG.length).toBeGreaterThanOrEqual(400)
  expect(longLines(CLAUDE_MD, name => (name === 'colour-rules.md' ? NOTE : ''))).toEqual([{ before: LONG, after: SHORT }])
})

kitTest('a line stays whole when its note is missing or does not hold what would go', () => {
  expect(longLines(CLAUDE_MD, () => '')).toEqual([])
  expect(longLines(CLAUDE_MD, () => '# Colour rules\n\nEvery chart uses the house palette.\n')).toEqual([])
})

kitTest('a sentence never ends inside brackets, nor at a full stop before a small letter', () => {
  expect(sentencesOf('a rule (one; two) holds. Its ADD. column too; done')).toEqual(['a rule (one; two) holds.', 'Its ADD. column too;', 'done'])
  const line = `- **Subtitles:** sentence subtitles (SRT files, caption tracks, burnt-in; not word-by-word animated captions) stay on screen at least 1 second, even a single word: ${'more words here '.repeat(20)}(\`subtitle-timing.md\`).`
  expect(shortLine(line, ['subtitle-timing.md'])).toBe('- **Subtitles:** sentence subtitles (SRT files, caption tracks, burnt-in; not word-by-word animated captions) stay on screen at least 1 second, even a single word (details: `subtitle-timing.md`).')
})

kitTest('suggestions: unused tools Claude Code loads itself get Do it; app tools say where to switch; used and own tools never show', () => {
  const rows = trimsFor(viewWith({ chunks: [chunk(0), chunk(1), chunk(2, ['used-one'])] as never }), inputs())
  const fetch = rows.find(r => r.id === 'tools:fetch')!
  expect(fetch.canDo).toBe(true)
  expect(fetch.saves).toBe(3000)
  expect(fetch.where).toBe(`${HOME}/.claude/settings.json`)
  expect(fetch.changes).toEqual([{ before: '"deniedMcpServers": (not set)', after: '"deniedMcpServers": [{"serverName":"fetch"}]' }])
  const browser = rows.find(r => r.id === 'tools:claude_browser')!
  expect(browser.canDo).toBe(false)
  expect(browser.title).toBe('Browser pane tools off')
  expect(browser.how).toContain('Settings > Code')
  expect(rows.some(r => r.id === 'tools:folio' || r.id === 'tools:used-one')).toBe(false)
  // Blocking it reaches every chat, and the row says so.
  expect(fetch.how).toContain('in every chat on this computer')
  expect(browser.how).toContain('No chat on this computer used them')
})

kitTest('suggestions: a server is judged by every recent chat on this computer, never by this one alone, and never offered while a rule names it', () => {
  const offered = (o: Partial<TrimInputs>) => trimsFor(viewWith(), inputs(o)).some(r => r.id === 'tools:fetch')
  expect(offered({})).toBe(true)
  // Another chat used it.
  expect(offered({ use: { chats: 40, counts: { fetch: 3 } } })).toBe(false)
  // Not counted yet, or too few chats to judge by.
  expect(offered({ use: null })).toBe(false)
  expect(offered({ use: { chats: 4, counts: {} } })).toBe(false)
  // CLAUDE.md or a house note names it.
  expect(offered({ named: 'Default for reading a web page: the **Fetch MCP** (`mcp__fetch__fetch`).' })).toBe(false)
  expect(isNamed('fetch', 'use mcp__fetch__fetch')).toBe(true)
  expect(isNamed('claude.ai Gmail', 'read it in Gmail first')).toBe(true)
  expect(isNamed('Claude_Browser', 'the claude browser pane')).toBe(true)
  expect(isNamed('fetch', 'prefetching the frames')).toBe(false)
})

kitTest('the use across chats counts tool calls only, never the tool lists a transcript also holds', () => {
  const counts: Record<string, number> = {}
  countCalls('{"type":"tool_use","id":"toolu_1","name":"mcp__fetch__fetch","input":{}} {"type":"tool_use","id":"toolu_2","name":"mcp__claude_ai_Gmail__search","input":{}} {"name":"mcp__notes__add","description":"x"} {"type":"tool_use","id":"toolu_3","name":"Bash"}', counts)
  expect(counts).toEqual({ fetch: 1, claude_ai_gmail: 1 })
})

kitTest('the use across chats reads only what each transcript gained since the last count', async () => {
  const root = `${HOME}/.claude/projects`
  const call = (t: string) => `{"type":"tool_use","id":"toolu_x","name":"mcp__${t}__go","input":{"pad":"${'x'.repeat(600)}"}}\n`
  const files = new Map<string, string>([[`${root}/p/a.jsonl`, call('fetch')]])
  const tree: Record<string, FsEntry[]> = { [root]: [{ ...file('p'), kind: 'dir' }], [`${root}/p`]: [file('a.jsonl', call('fetch').length)] }
  const reads: number[] = []
  // The disk alone, as countUse reads it.
  const $ = {
    fs: {
      list: async (path: string) => tree[path] ?? [],
      read: async (path: string, o: { offset?: number; length?: number } = {}) => {
        reads.push(o.offset ?? 0)

        return (files.get(path) ?? '').slice(o.offset ?? 0, (o.offset ?? 0) + (o.length ?? Infinity))
      },
    },
  } as never
  const first = await countUse($, HOME, 1000, null)
  expect(first.counts).toEqual({ fetch: 1 })
  expect(first.chats).toBe(1)
  // The chat grew: only its new end is read, and the old count kept.
  files.set(`${root}/p/a.jsonl`, call('fetch') + call('notes'))
  tree[`${root}/p`] = [file('a.jsonl', (call('fetch') + call('notes')).length)]
  reads.length = 0
  const next = await countUse($, HOME, 2000, first)
  expect(reads.length).toBe(1)
  expect(reads[0]).toBeGreaterThan(0)
  expect(next.counts.fetch).toBeGreaterThanOrEqual(1)
  expect(next.counts.notes).toBe(1)
  // Nothing new: nothing read.
  reads.length = 0
  await countUse($, HOME, 3000, next)
  expect(reads.length).toBe(0)
})

kitTest('suggestions: CLAUDE.md lines with their saving, the memory index and skills list as suggestions only, never in the locked notes', () => {
  const memory = { path: `${HOME}/.claude/projects/-w/memory/MEMORY.md`, text: Array.from({ length: 40 }, (_, i) => `- [Note ${i}](n${i}.md) — ${'a long hook that says far too much about the note '.repeat(4)}`).join('\n') }
  const rows = trimsFor(viewWith(), inputs({ memory }))
  const lines = rows.find(r => r.kind === 'house-lines')!
  expect(lines.title).toBe('Shorten 1 long CLAUDE.md line')
  expect(lines.changes).toEqual([{ before: LONG, after: SHORT }])
  expect(lines.saves).toBe(Math.ceil(LONG.length / 4) - Math.ceil(SHORT.length / 4))
  const index = rows.find(r => r.kind === 'memory-index')!
  expect(index.canDo).toBe(false)
  expect(index.how).toContain('40 run over 150 characters')
  const skills = rows.find(r => r.kind === 'skills-list')!
  expect(skills.canDo).toBe(false)
  expect(skills.how).toContain('never suggests removing a skill')
  // Rows Folio can do come first.
  expect(rows[0]!.canDo).toBe(true)
  const locked = trimsFor(viewWith(), inputs({ claudeFiles: [{ path: `${HOME}/.claude/house-private/CLAUDE.md`, text: CLAUDE_MD }] }))
  expect(locked.some(r => r.kind === 'house-lines')).toBe(false)
})

kitTest('a claude.ai connector Claude Code fetches itself can be switched off from the settings too', () => {
  const v = viewWith({ context: { ...viewWith().context!, mcpServers: [{ name: 'claude.ai Gmail', tokens: 2500 }] } })
  const row = trimsFor(v, inputs({ ownServers: [] })).find(r => r.kind === 'app-tools')!
  expect(row.canDo).toBe(true)
  expect(row.server).toBe('claude.ai Gmail')
  // An unknown server's row says to turn it off where it was added.
  const other = trimsFor(viewWith({ context: { ...viewWith().context!, mcpServers: [{ name: 'some-app-tools', tokens: 2500 }] } }), inputs({ ownServers: [] })).find(r => r.kind === 'app-tools')!
  expect(other.canDo).toBe(false)
  expect(other.where).toBe('where it was added')
})

kitTest("the servers Claude Code loads itself: the user's, this project's, and the project's .mcp.json", () => {
  const claudeJson = JSON.stringify({ mcpServers: { fetch: {} }, projects: { 'D:/Work/Film': { mcpServers: { notes: {} } }, 'D:/Other': { mcpServers: { elsewhere: {} } } } })
  expect(ownServersOf(claudeJson, JSON.stringify({ mcpServers: { local: {} } }), 'D:\\Work\\Film')).toEqual(['fetch', 'notes', 'local'])
  expect(ownServersOf('not json', '', '/w')).toEqual([])
})

kitTest('the settings: a server goes on the blocked list and comes off again, the rest kept', () => {
  const before = '{\n  "env": {\n    "A": "1"\n  }\n}\n'
  const made = withDenied(before, 'fetch')
  expect(made.hadList).toBe(false)
  expect(JSON.parse(made.text)).toEqual({ env: { A: '1' }, deniedMcpServers: [{ serverName: 'fetch' }] })
  expect(withoutDenied(made.text, 'fetch', false)).toBe(before)
  const listed = withDenied('{"deniedMcpServers":[{"serverName":"x"}]}', 'fetch')
  expect(JSON.parse(withoutDenied(listed.text, 'fetch', listed.hadList))).toEqual({ deniedMcpServers: [{ serverName: 'x' }] })
})

kitTest('a text edit refuses a file whose line changed since, and puts lines back on undo', () => {
  const changes = [{ before: LONG, after: SHORT }]
  const done = replaced(`a\r\n${LONG}\r\nb`, changes)!
  expect(done).toBe(`a\r\n${SHORT}\r\nb`)
  expect(replaced(done, changes, true)).toBe(`a\r\n${LONG}\r\nb`)
  expect(replaced('a\nsomething else\n', changes)).toBeNull()
})

// The engine with the computer's files and a context whose tools include `fetch`.
function engineWith(on: Parameters<typeof stubEngine>[0], extra: Record<string, string> = {}, locked: ReadonlySet<string> = new Set()) {
  const files = savedView({ chunks: [0, 1, 2].map(i => chunk(i)) })
  // Five recent chats on this computer, none of them using fetch or the browser pane.
  const chats = recentChats(5, ['mcp__other__go'])
  for (const [k, t] of chats.files) files.set(k, t)
  files.set(`${HOME}/.claude.json`, JSON.stringify({ mcpServers: { fetch: { command: 'uvx' } } }))
  files.set(`${HOME}/.claude/settings.json`, '{\n  "env": {}\n}\n')
  for (const [k, t] of Object.entries(extra)) files.set(k, t)
  const seen = stubEngine(on, { files, locked, tree: chats.tree, model: () => '{"found": false}' })
  const breakdown = {
    categories: [{ name: 'System prompt', tokens: 20_000, isDeferred: false }],
    totalTokens: 100_000,
    mcpTools: [
      { name: 'fetch', serverName: 'fetch', tokens: 3000, isLoaded: true },
      { name: 'navigate', serverName: 'Claude_Browser', tokens: 8000, isLoaded: true },
    ],
    isAutoCompactEnabled: false,
    rawMaxTokens: 1_000_000,
    autocompactSource: 'auto',
  }
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 100_000, window: 1_000_000, breakdown }, rateLimits: [] } as never }))

  return seen
}

test('Suggestions: a row opens to show the change; Do it changes the settings with a backup, and Undo puts them back', async ($, on) => {
  const { files, toasts } = engineWith(on)
  await start($)
  await countDone()
  const ui = await openPanel($, { columns: 80, rows: 60 })
  await ui.press({ key: 'open-suggestions' })
  expect(await ui.find({ type: 'Button', text: /^fetch tools off · saves ~3(\.0)?k a message ▸$/ })).toBeTruthy()
  // The browser pane's row says where to switch it, with no Do it.
  expect(await ui.find({ type: 'Button', key: 'do-tools:claude_browser' })).toBeFalsy()
  await ui.press({ key: 'open-trim:tools:fetch' })
  expect(await ui.find({ type: 'Text', text: `Changes ${HOME}/.claude/settings.json` })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /\+ "deniedMcpServers": \[\{"serverName":"fetch"\}\]/ })).toBeTruthy()
  // Nothing changes until Do it.
  expect(files.get(`${HOME}/.claude/settings.json`)).toBe('{\n  "env": {}\n}\n')
  await ui.press({ key: 'do-tools:fetch' })
  expect(JSON.parse(files.get(`${HOME}/.claude/settings.json`)!)).toEqual({ env: {}, deniedMcpServers: [{ serverName: 'fetch' }] })
  const backup = [...files.keys()].find(k => k.includes('/.claude/folio/suggestions/backups/'))!
  expect(files.get(backup)).toBe('{\n  "env": {}\n}\n')
  expect(toasts.at(-1)).toContain('Undo')
  expect(toasts.at(-1)).toContain(backup)
  expect(await ui.find({ type: 'Text', text: 'Done: fetch tools off' })).toBeTruthy()
  await ui.press({ key: 'undo-tools:fetch' })
  expect(files.get(`${HOME}/.claude/settings.json`)).toBe('{\n  "env": {}\n}\n')
  expect(toasts.at(-1)).toContain('undone')
  expect(await ui.find({ type: 'Text', text: 'Done: fetch tools off' })).toBeFalsy()
  await ui.unmount()
})

test('Suggestions: Do it shortens the CLAUDE.md line exactly as shown, and Undo brings the long line back', async ($, on) => {
  const path = `${HOME}/.claude/CLAUDE.md`
  const { files, toasts } = engineWith(on, { [path]: CLAUDE_MD, [`${HOME}/.claude/house/colour-rules.md`]: NOTE })
  await start($)
  await countDone()
  const ui = await openPanel($, { columns: 80, rows: 60 })
  await ui.press({ key: 'open-suggestions' })
  await ui.press({ key: `open-trim:lines:${path}` })
  expect(await ui.find({ type: 'Text', text: `+ ${SHORT}` })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: `− ${LONG}` })).toBeTruthy()
  await ui.press({ key: `do-lines:${path}` })
  expect(files.get(path)).toBe(CLAUDE_MD.replace(LONG, SHORT))
  expect(toasts.at(-1)).toContain('CLAUDE.md changed')
  await ui.press({ key: `undo-lines:${path}` })
  expect(files.get(path)).toBe(CLAUDE_MD)
  await ui.unmount()
})

test('Suggestions: a CLAUDE.md changed since Folio looked is left as it is', async ($, on) => {
  const path = `${HOME}/.claude/CLAUDE.md`
  const { files, toasts } = engineWith(on, { [path]: CLAUDE_MD, [`${HOME}/.claude/house/colour-rules.md`]: NOTE })
  await start($)
  await countDone()
  const ui = await openPanel($, { columns: 80, rows: 60 })
  await ui.press({ key: 'open-suggestions' })
  files.set(path, '# Rules\n\nRewritten by hand.\n')
  await ui.press({ key: `do-lines:${path}` })
  expect(files.get(path)).toBe('# Rules\n\nRewritten by hand.\n')
  expect(toasts.at(-1)).toContain('nothing was changed')
  expect([...files.keys()].some(k => k.includes('/suggestions/backups/'))).toBe(false)
  await ui.unmount()
})

test('Suggestions: the section counts every row; a row Folio cannot do says where to switch it', async ($, on) => {
  engineWith(on)
  await start($)
  await countDone()
  const ui = await openPanel($, { columns: 80, rows: 60 })
  expect(await ui.find({ type: 'Text', text: 'ways to save on every message' })).toBeTruthy()
  await ui.press({ key: 'open-suggestions' })
  await ui.press({ key: 'open-trim:tools:claude_browser' })
  expect(await ui.find({ type: 'Text', text: 'Where: Claude app: Settings > Code' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Nothing changes until Do it/ })).toBeFalsy()
  await ui.unmount()
})

test('Suggestions: settings that can’t be read just now are left as they are, never written over', async ($, on) => {
  const locked = new Set<string>()
  const { files, toasts } = engineWith(on, {}, locked)
  await start($)
  await countDone()
  const ui = await openPanel($, { columns: 80, rows: 60 })
  await ui.press({ key: 'open-suggestions' })
  await ui.press({ key: 'open-trim:tools:fetch' })
  const settings = `${HOME}/.claude/settings.json`
  locked.add(settings)
  await ui.press({ key: 'do-tools:fetch' })
  expect(files.get(settings)).toBe('{\n  "env": {}\n}\n')
  expect(toasts.at(-1)).toContain('Nothing was changed')
  await ui.unmount()
})
