// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { mock, test as kitTest } from 'claude-code/testing'

import { chunksOf, splitChunks, transcriptText } from '../hooks/chunks'
import { applyChanges, emptyLedger, noChanges } from '../hooks/ledger'
import type { LedgerChanges } from '../hooks/ledger'
import type { Ledger, PickerView } from '../types'
import type { Engine, TestRest } from 'claude-code/testing'
import type { FsEntry, ModelForkResult, ModelUsage, On, RenderSurface, SessionMessage } from 'claude-code'

import { HISTORY_BLOCK } from '../hooks/fold'

// What every test file builds on: the engine beneath Folio, the panel as a
// surface mounts it, and the chats Folio works on. Not a test file itself.

export type { Engine, On }

// How long a test that runs Folio may take. Each such test loads Folio whole
// (about 0.4 s alone) and drives it through the engine, and `claude plugin
// test` runs many files at once (a dozen on a computer of six cores and twelve
// threads), where each test takes five or six times as long as alone: past
// the kit's 5 s. A test that hangs still fails, after this long.
export const TEST_MS = 30_000

// The kit's `test`, given TEST_MS unless it names a time of its own. The
// files whose tests run Folio take `test` from here.
export function test(name: string, ...rest: TestRest): void {
  if (rest.length === 1) kitTest(name, { timeoutMs: TEST_MS }, rest[0])
  else kitTest(name, { timeoutMs: TEST_MS, ...rest[0] }, rest[1])
}

// A folder's entry and a file's, as the disk lists them.
export const entry = (name: string, kind: FsEntry['kind'], size = 0): FsEntry => ({ name, kind, size, mtimeMs: 0, isLink: false })
export const file = (name: string, size = 100) => entry(name, 'file', size)
// Whether a light-model prompt is Haiku's sorting of the project's files.
export const isSorting = (prompt: string) => prompt.includes('Sort these files into categories')
export const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

// A project big enough for Haiku to sort in several batches.
export function bigProject(): Record<string, FsEntry[]> {
  const tree: Record<string, FsEntry[]> = { '/w': [] }
  for (let d = 0; d < 30; d++) {
    const folder = `folder_with_a_long_name_${String(d).padStart(2, '0')}`
    tree['/w']!.push(entry(folder, 'dir'))
    tree[`/w/${folder}`] = Array.from({ length: 120 }, (_, i) => file(`a_file_with_a_long_descriptive_name_${String(i).padStart(3, '0')}.bin`, 2000))
  }

  return tree
}

export const HOME = '/tmp/folio-test-home'

// This computer's recent chats (serveruse.ts reads them): `n` transcripts in
// one project folder, each calling the given tools; their files and listing.
export function recentChats(n = 5, tools: string[] = []): { files: Array<[string, string]>; tree: Record<string, FsEntry[]> } {
  const root = `${HOME}/.claude/projects`
  const text = tools.map((t, i) => `{"type":"assistant","message":{"content":[{"type":"tool_use","id":"toolu_${i}","name":"${t}","input":{}}]}}`).join('\n')
  const names = Array.from({ length: n }, (_, i) => `chat-${i}.jsonl`)

  return {
    files: names.map(name => [`${root}/p/${name}`, text]),
    tree: { [root]: [entry('p', 'dir')], [`${root}/p`]: names.map(name => file(name, new TextEncoder().encode(text).length)) },
  }
}
// Where Folio keeps the test chat.
export const DIR = `${HOME}/.claude/folio/sessions/test-session`
// Where a pack goes by default: the test project's Work/Folio/Folio packs.
export const PACKS = '/w/Work/Folio/Folio packs'
// A model call's usage, for an answer that cost nothing.
const NO_USAGE = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

type StubOptions = {
  // The disk: every read, write and check goes to it. A folder is there when a
  // file sits in it.
  files?: Map<string, string>
  // What each folder lists.
  tree?: Record<string, FsEntry[]>
  // A folder whose files can be measured, as the chats' own files are (relink.ts linesOf).
  measured?: string
  // The program that makes pictures smaller, as it is run.
  pictures?: (argv: readonly string[]) => void
  // The environment, HOME alone unless given.
  env?: Record<string, string>
  // An answer of its own to whether a path is there.
  exists?: (path: string) => boolean
  // Command names another plugin or the person has already.
  taken?: ReadonlySet<string>
  // Files that are there but can't be read just now.
  locked?: ReadonlySet<string>
  // The chat, as the session holds it.
  messages?: SessionMessage[]
  // The light model's answer to a prompt; null for none.
  model?: (prompt: string) => string | null | Promise<string | null>
  // What each light-model answer reports it cost (all zeros unless given).
  modelUsage?: ModelUsage
  // What Claude Code measures of the context: its size and its own fixed part,
  // and where it compacts; `raw` and `source`: the compaction window it measures
  // against and who set it (`env` when CLAUDE_CODE_AUTO_COMPACT_WINDOW lowered it).
  usage?: { tokens: number; fixed: number; window?: number; compactAt?: number; raw?: number; source?: string; model?: string; unreadFirst?: number }
  // Claude's answer to a fork of the chat ($.model.fork), as the session gives it.
  fork?: (prompt: string) => ModelForkResult | Promise<ModelForkResult>
  // The session's id as the engine reads it now ("test-session" unless given),
  // so a test can play a /clear, which goes on under a new id.
  id?: () => string
  // A slash command's run, as the session gives it: it may wait (a command
  // waits until the session is idle) and change what the session measures.
  command?: (command: string, args: string) => void | Promise<void>
}

// A path from a file event in the form the test wrote it, on any system. The
// engine hands hooks the system's own form: on Windows, backslashes, and a drive
// letter put before a path that starts at the root, so "/tmp/x" arrives as
// "D:\tmp\x". A test of a Windows computer writes drive letters of its own, so
// `isWindows` keeps them.
const pathOf = (path: string, isWindows = false) => {
  const slashed = path.replace(/\\/g, '/')

  return isWindows ? slashed : slashed.replace(/^[A-Za-z]:(?=\/)/, '')
}

// Whether the test describes a Windows computer: Windows says so in OS, and a
// home folder on a drive letter says so too.
const describesWindows = (env: Record<string, string>) => env.OS === 'Windows_NT' || /^[A-Za-z]:/.test(env.HOME ?? env.USERPROFILE ?? '')

// The engine beneath Folio: a disk in memory, the chat, a clock that moves only
// when the test moves it, and the light model. What Folio shows, runs and asks
// comes back for the test to check.
export function stubEngine(on: On, o: StubOptions = {}) {
  const files = o.files ?? new Map<string, string>()
  const env = o.env ?? { HOME }
  const isWindows = describesWindows(env)
  // The ways the test may have written an event's path: as the engine gives it;
  // and, on a Windows computer, a path the test wrote from the root (a project
  // folder such as /w) without the drive letter the engine put before it.
  const formsOf = (path: string) => [...new Set([pathOf(path, isWindows), pathOf(path)])]
  // The key the test's disk holds an event's path under, or the one it gets.
  const keyOf = (path: string) => formsOf(path).find(p => files.has(p)) ?? pathOf(path, isWindows)
  const toasts: string[] = []
  const commands: string[] = []
  const prompts: string[] = []
  const systems: string[] = []
  const opened: string[] = []
  on('command.register', (_, e) => {
    if (o.taken?.has(e.name) === true) throw new Error(`/${e.name} is taken`)

    return { value: { command: e.name } }
  })
  on('tool.register', () => ({ value: { tool: 'mcp__folio__recall' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: o.id?.() ?? 'test-session' }))
  if (o.messages !== undefined) {
    const messages = o.messages
    on('session.messages', () => ({ value: messages }))
  }
  // The folder the test chat opens in is always there, as a real project's is.
  on('fs.exists', (_, e) => {
    const forms = formsOf(e.path)
    const isThere = (path: string) => o.exists?.(path) ?? (path === '/w' || files.has(path) || [...files.keys()].some(k => k.startsWith(`${path}/`)))

    return { value: forms.some(isThere) }
  })
  on('fs.read', (_, e) => {
    const key = keyOf(e.path)
    if (!files.has(key)) throw new Error(`no file ${e.path}`)
    if (o.locked?.has(key) === true) throw new Error(`${e.path} is locked`)

    const text = files.get(key)!
    // A test's own disk can hand over the bytes itself.
    if (e.as !== 'bytes' || typeof text !== 'string') return { value: text }
    const at = e.offset ?? 0

    return { value: { base64: btoa(String.fromCharCode(...new TextEncoder().encode(text).slice(at, at + (e.length ?? text.length * 4)))) } as never }
  })
  if (o.pictures !== undefined) {
    const { pictures } = o
    on('session.info', () => ({ value: { platform: 'windows' } as never }))
    on('process.run', (_, e) => {
      pictures(e.argv)

      return { value: { exitCode: 0, stdout: '', stderr: '' } as never }
    })
    on('fs.remove', (_, e) => {
      files.delete(keyOf(e.path))

      return { value: undefined }
    })
  }
  if (o.measured !== undefined) {
    const folder = o.measured
    on('fs.stat', (_, e) => {
      const path = keyOf(e.path)
      if (!path.startsWith(folder) || !files.has(path)) throw new Error(`no file ${e.path}`)

      return { value: { kind: 'file', size: new TextEncoder().encode(files.get(path)!).length, mtimeMs: 0, isLink: false } }
    })
  }
  on('fs.write', (_, e) => {
    files.set(keyOf(e.path), e.base64 ?? e.text)

    return { value: undefined }
  })
  on('fs.rename', (_, e) => {
    const from = keyOf(e.from)
    if (!files.has(from)) throw new Error(`no file ${e.from}`)
    files.set(keyOf(e.to), files.get(from)!)
    files.delete(from)

    return { value: undefined }
  })
  on('fs.list', (_, e) => ({ value: formsOf(e.path).map(path => o.tree?.[path]).find(entries => entries !== undefined) ?? [] }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('command.run', async (_, e) => {
    commands.push(`${e.command} ${e.args ?? ''}`)
    await o.command?.(e.command, e.args ?? '')

    return { text: '' }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'done' }))
  // The model beneath each request of a turn: its response reports `reply`.
  let reply: ModelUsage = NO_USAGE
  on('turn.step', async function* (_, e) {
    const usage = { ...reply, model: 'test' }
    yield { kind: 'stop' as const, stopReason: 'end_turn' as const, usage }

    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn' as const, usage }
  })
  if (o.usage !== undefined) {
    const u = o.usage
    // Read anew each time, so a test can change the window as /autocompact would.
    const breakdownOf = () => ({
      categories: [{ name: 'System prompt', tokens: u.fixed, isDeferred: false }],
      totalTokens: u.tokens,
      mcpTools: [],
      isAutoCompactEnabled: u.compactAt !== undefined,
      autoCompactThreshold: u.compactAt,
      rawMaxTokens: u.raw ?? u.window ?? 1_000_000,
      autocompactSource: u.source ?? 'auto',
      model: u.model ?? 'test-model',
    })
    // The first `unreadFirst` reads fail, as before the session has a size.
    let reads = 0
    on('session.usage', () => {
      reads += 1
      if (reads <= (u.unreadFirst ?? 0)) throw new Error('no size yet')

      return { value: { startedAt: 0, context: { tokens: u.tokens, window: u.window ?? 1_000_000, breakdown: breakdownOf() }, rateLimits: [] } as never }
    })
  }
  // Each light-model call as sent: its prompt, effort and answer cap.
  const calls: Array<{ prompt: string; effort?: string; maxTokens?: number }> = []
  on('model.complete', async (_, e) => {
    prompts.push(e.prompt)
    calls.push({ prompt: typeof e.prompt === 'string' ? e.prompt : JSON.stringify(e.prompt), effort: e.effort, maxTokens: e.maxTokens })
    systems.push(typeof e.system === 'string' ? e.system : JSON.stringify(e.system ?? ''))
    const text = (await o.model?.(e.prompt)) ?? null

    return { value: text === null ? { isAnswered: false, reason: 'empty-reply', text: '', usage: NO_USAGE } : { isAnswered: true, text, usage: o.modelUsage ?? NO_USAGE } }
  })
  const forks: string[] = []
  on('model.fork', async (_, e) => {
    forks.push(e.prompt)

    return { value: o.fork === undefined ? { isAnswered: false as const, reason: 'nothing-to-fork' as const } : await o.fork(e.prompt) }
  })
  mock.env(on, env)

  // The next response reports `tokens` of context, `cacheRead` of them from
  // the prompt cache and the rest written to it.
  const respondWith = (tokens: number, cacheRead = 0) => {
    reply = { input_tokens: 0, output_tokens: 100, cache_read_input_tokens: cacheRead, cache_creation_input_tokens: tokens - cacheRead }
  }

  return { files, clock: mock.clock(on), toasts, commands, prompts, systems, calls, opened, respondWith, forks }
}

// The engine over the project `tree`, with Haiku held on its sorting: each
// ask is counted (`asked()`) and waits until `release()`, then answers nothing.
export function heldHaiku(on: On, tree: Record<string, FsEntry[]>) {
  let release = () => {}
  const held = new Promise<void>(go => (release = go))
  let asked = 0
  const engine = stubEngine(on, {
    tree,
    exists: () => false,
    model: async prompt => {
      if (!isSorting(prompt)) return null
      asked += 1
      await held

      return null
    },
  })

  return { ...engine, asked: () => asked, release: () => release() }
}

// FolioPack's state as Folio last wrote it: where the pack stands, and `rev`,
// which moves on with each draw it asks for.
export function packStateOf(on: On): () => { rev: number; phase: string } | null | undefined {
  let last: { rev: number; phase: string } | null | undefined
  on('state.set', (_, e, next) => {
    if (e.plugin === 'folio' && e.key === 'pack') last = e.value as typeof last

    return next(e)
  })

  return () => last
}

// One request of the main chat, its response reporting `tokens` of context
// (`cacheRead` of them read from the cache), as a turn's step makes it.
export async function request($: Engine, engine: { respondWith: (tokens: number, cacheRead?: number) => void }, tokens: number, cacheRead = 0, turnId = 't1') {
  engine.respondWith(tokens, cacheRead)
  const stream = $.turn.step({ turnId, index: 0, model: 'test', messageCount: 1 })
  for await (const _ of stream) {
    // Read to its end.
  }

  return stream.result
}

// Calls one of Folio's tools as Claude would. The kit types each tool's call
// in more depth than the type checker can follow, so the call goes in plain.
export function callTool($: Engine, input: { tool: string } & Record<string, unknown>): Promise<unknown> {
  return ($.tool.call as unknown as (input: object) => Promise<unknown>)(input)
}

// The folded history Claude reads now: Folio's context block, as the engine
// asks for the context blocks after a compaction; '' when there is none.
export async function historyNow($: Engine): Promise<string> {
  const { blocks } = await $.prompt.context({ blocks: [] })

  return blocks.find(b => b.name === HISTORY_BLOCK)?.text ?? ''
}

// Opens the test chat in the desktop app, in `cwd`.
export const start = ($: Engine, cwd = '/w') => $.session.start({ cwd, surface: 'desktop', isInteractive: true })

// A chunk's saved original in the test chat.
export function savedOriginal(files: Map<string, string>, id: string, o: { text: string; messages?: string[] }): void {
  files.set(`${DIR}/originals/${id}.json`, JSON.stringify({ messages: [], toolResults: {}, ...o }))
}

// The saved index of the test chat, as an earlier run left it.
export function savedView(view: object, files = new Map<string, string>()): Map<string, string> {
  files.set(`${DIR}/index.json`, JSON.stringify(view))

  return files
}

// A session whose chunks were all summarised by an earlier run, each on a
// topic of its own, with its original on disk.
export function seed(messages: SessionMessage[], mode: 'watch' | 'auto'): Map<string, string> {
  const files = new Map<string, string>()
  const slices = chunksOf(splitChunks(messages))
  const chunks = slices.map((s, order) => ({
    id: s.id,
    ...(s.prompt === undefined ? {} : { prompt: s.prompt, opening: s.opening }),
    ...(s.firstCall === undefined ? {} : { firstCall: s.firstCall, lastCall: s.lastCall }),
    order,
    title: `chunk ${order}`,
    topic: `topic ${order}`,
    summary: `summary of chunk ${order}`,
    tokens: s.tokens,
    isSummarised: true,
    status: 'live',
  }))
  for (const s of slices) savedOriginal(files, s.id, { text: transcriptText(messages.slice(s.start, s.end)) })

  return savedView({ settings: { mode, strategy: 'balanced' }, chunks, briefDigest: { ids: chunks.map(c => c.id), rules: [], decisions: [], terms: [], files: [], openTasks: [] } }, files)
}

// The engine beneath Folio, with the chat open and a second gone by; the
// light model's calls wait for `gate` while a test holds it. As Claude Code
// does, a compaction a plugin asks for is raised again as the compaction event,
// through every plugin's hook; one that carries the transcript is the engine's
// own, and `compacted` keeps what was on disk then.
export async function openChat($: Engine, on: On, files: Map<string, string>, messages: SessionMessage[], gate = Promise.resolve(), usage?: StubOptions['usage'], fork?: StubOptions['fork']) {
  const engine = stubEngine(on, { files, messages, model: () => gate.then(() => null), usage, fork })
  const compacted: Array<Map<string, string>> = []
  // What a plugin asked to compact with, in order.
  const pluginAsks: string[] = []
  on('session.compact', (_, e) => {
    // The engine hands every compaction the transcript; so does this one.
    if (!Array.isArray(e.messages)) {
      pluginAsks.push(e.instructions ?? '')

      return $.session.compact({ instructions: e.instructions, messages } as never)
    }
    compacted.push(new Map(files))

    return { messages: [{ role: 'user', text: 'The summary.', toolUses: [] }] }
  })
  await start($)
  await engine.clock.advance(1000)

  return { clock: engine.clock, toasts: engine.toasts, asked: engine.commands, compacted, engine, pluginAsks }
}

export const saved = (files: Map<string, string>) => JSON.parse(files.get(`${DIR}/index.json`)!) as PickerView

// Folio's panel, mounted as a surface draws it (the desktop's, unless given);
// `requestId` names a second instance beside the first.
export function mountPanel<P extends RenderSurface = 'desktop'>($: Engine, o: { surface?: P; columns?: number; rows?: number; requestId?: string } = {}) {
  return $.ui.mount({
    plugin: 'folio',
    component: 'Pane',
    requestId: o.requestId ?? 'folio-panel',
    surface: (o.surface ?? 'desktop') as P,
    props: { title: 'Folio', isFocused: false, bodyColumns: o.columns ?? 100, placement: 'dock', scroll: { offset: 0, bodyRows: o.rows ?? 80 }, view: {} },
  })
}

// Folio's panel as the app opens it: the footer ring pressed (which shuts What
// fills the context and measures the context again), then the panel drawn.
export async function openPanel<P extends RenderSurface = 'desktop'>($: Engine, o: { surface?: P; columns?: number; rows?: number } = {}) {
  const footer = await mountFooter($)
  await footer.press({ key: 'footer-ring' })
  await footer.unmount()

  return mountPanel($, o)
}

// Pack up as the person presses it: FolioPack opened and looked through, then
// Pack up, and the pack written.
export async function packUpNow($: Engine, clock: { advance: (ms: number) => Promise<unknown> }) {
  const ui = await mountPanel($)
  await ui.press({ key: 'folio-pack' })
  await clock.advance(1000)
  await ui.press({ key: 'pack-up' })
  await clock.advance(1000)
  await ui.unmount()
}

// Folio's footer button, as the desktop draws it. The footer draws the mode
// words itself in place of what is beneath (next(e)), on purpose: checked here
// once for every test that draws it.
export async function mountFooter($: Engine) {
  const footer = await $.ui.mount({ plugin: 'folio', component: 'SessionMode', surface: 'desktop', props: { modes: [] } })
  if (await footer.keepsBeneath()) throw new Error("Folio's footer now keeps what is beneath it: the mode words would show twice")

  return footer
}

// A large tool result, so a chat of a few turns has chunks to fold.
const big = 'x'.repeat(20_000)

// A chat of `turns` prompts, each with one tool call whose result is large.
export function chat(turns: number): SessionMessage[] {
  const out: SessionMessage[] = []
  for (let i = 0; i < turns; i++) {
    out.push({ role: 'user', text: `prompt ${i}`, toolUses: [] })
    out.push({ role: 'assistant', text: `working on ${i}`, toolUses: [{ tool_use_id: `t${i}`, tool: 'Read', input: { file_path: `/f${i}` } }] })
    out.push({ role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: `t${i}`, text: `line one of ${i}\n${big}`, isError: false }] })
    out.push({ role: 'assistant', text: `done ${i}`, toolUses: [] })
  }

  return out
}

// A chat of long replies and no tool output, so only whole chunks can fold.
export function talk(turns: number, size = 20_000): SessionMessage[] {
  return Array.from({ length: turns }, (_, i): SessionMessage[] => [
    { role: 'user', text: `question ${i}`, toolUses: [] },
    { role: 'assistant', text: `answer ${i}: ${'y'.repeat(size)}`, toolUses: [] },
  ]).flat()
}

// A ledger as these parts, in order, changed it: what each opened, closed and
// added (`words`: the parts' own words, which a close's evidence must be in).
export function ledgerOf(parts: Array<Partial<LedgerChanges>>, words = '', isHouseRule = (_: string) => false): Ledger {
  return parts.reduce((l, changes, order) => applyChanges(l, { order }, { ...noChanges(), ...changes }, words, isHouseRule).ledger, emptyLedger())
}
