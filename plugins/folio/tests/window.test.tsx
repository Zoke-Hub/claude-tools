// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

import { expect } from 'claude-code/testing'

import { callTool, HOME, openPanel, request, savedView, start, stubEngine, test } from './engine'
import type { Engine } from './engine'
import { newChatSettings, startSettings } from '../hooks/settings'

// Claude Code's own auto-compact window follows Folio's mode: 750,000 in
// Automatic, a million where the fold point is over 500k, and in Watch what it was before.

const KEPT = `${HOME}/.claude/folio/autocompact.json`
type Usage = { tokens: number; fixed: number; window?: number; compactAt?: number; raw?: number; source?: string; model?: string }

function setUp(on: Parameters<typeof stubEngine>[0], usage: Usage, mode: 'watch' | 'auto' = 'watch', command?: (command: string, args: string) => void | Promise<void>) {
  const engine = stubEngine(on, { files: savedView({ chunks: [], settings: { mode, strategy: 'balanced' } }), usage, ...(command === undefined ? {} : { command }) })
  const runs = () => engine.commands.filter(c => c.startsWith('autocompact '))
  // Waits for the press's command, or a little while when none comes.
  const settle = async (n: number) => {
    for (let i = 0; i < 30 && runs().length < n; i++) await engine.clock.advance(20)
  }
  const kept = () => JSON.parse(engine.files.get(KEPT) ?? '{}') as Record<string, string>

  return { ...engine, runs, settle, kept }
}
const panel = ($: Engine) => openPanel($, { columns: 100, rows: 60 })

test("Automatic sets Claude Code's window for long replies, and Watch puts back the auto window it had", async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 400_000, source: 'experiment' }
  const e = setUp(on, u)
  await start($)
  const ui = await panel($)
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  expect(e.runs()).toEqual(['autocompact 750000'])
  expect(e.kept()).toEqual({ 'test-model': 'auto', 'test-model set': '750000' })
  // As the command leaves it: saved in the settings.
  Object.assign(u, { raw: 750_000, source: 'settings' })
  await ui.press({ key: 'mode-watch' })
  await e.settle(2)
  expect(e.runs()).toEqual(['autocompact 750000', 'autocompact auto'])
  expect(e.kept()).toEqual({ 'test-model set': 'auto' })
  await ui.unmount()
})

test('a window set by hand is put back as it was; one changed by hand after Automatic is left alone', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 600_000, source: 'settings' }
  const e = setUp(on, u)
  await start($)
  const ui = await panel($)
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  expect(e.kept()).toEqual({ 'test-model': '600000', 'test-model set': '750000' })
  u.raw = 750_000
  await ui.press({ key: 'mode-watch' })
  await e.settle(2)
  expect(e.runs()).toEqual(['autocompact 750000', 'autocompact 600000'])
  // Automatic again, then the person sets 800k themselves: Watch leaves it.
  u.raw = 600_000
  await ui.press({ key: 'mode-auto' })
  await e.settle(3)
  u.raw = 800_000
  await ui.press({ key: 'mode-watch' })
  await e.settle(4)
  expect(e.runs()).toEqual(['autocompact 750000', 'autocompact 600000', 'autocompact 750000'])
  expect(e.kept()).toEqual({ 'test-model set': '750000' })
  await ui.unmount()
})

test("a million that only Claude Code's own auto gives is saved, so a lower auto later can't lower it; Watch puts auto back", async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 1_000_000, source: 'auto' }
  const e = setUp(on, u, 'auto')
  await start($)
  for (let i = 0; i < 10 && e.runs().length === 0; i++) await e.clock.advance(200)
  expect(e.runs()).toEqual(['autocompact 750000'])
  expect(e.kept()).toEqual({ 'test-model': 'auto', 'test-model set': '750000' })
  Object.assign(u, { raw: 750_000, source: 'settings' })
  const ui = await panel($)
  await ui.press({ key: 'mode-watch' })
  await e.settle(2)
  expect(e.runs()).toEqual(['autocompact 750000', 'autocompact auto'])
  expect(e.kept()).toEqual({ 'test-model set': 'auto' })
  await ui.unmount()
})

test('nothing runs when the size is saved already, the model takes fewer, or CLAUDE_CODE_AUTO_COMPACT_WINDOW sets it', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 750_000, source: 'settings' }
  const e = setUp(on, u)
  await start($)
  // The chat's start-up work done first, so each line below is a press's.
  await e.clock.advance(1000)
  const ui = await panel($)
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  // Watch with nothing Folio raised changes nothing either.
  await ui.press({ key: 'mode-watch' })
  await e.settle(1)
  Object.assign(u, { window: 200_000, raw: 160_000, source: 'model-default' })
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  await ui.press({ key: 'mode-watch' })
  await e.settle(1)
  Object.assign(u, { window: 1_000_000, raw: 500_000, source: 'env' })
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  expect(e.runs()).toEqual([])
  expect(e.kept()).toEqual({})
  // The log says why each time.
  for (let i = 0; i < 20 && leftNotes(e.files).length < 5; i++) await e.clock.advance(100)
  expect(leftNotes(e.files)).toEqual([
    'auto: already saved as this chat needs it (750000 tokens, set by settings)',
    'watch: Folio changed nothing to put back (750000 tokens, set by settings)',
    'auto: the model takes 200000 tokens, under a million (160000 tokens, set by model-default)',
    'watch: Folio changed nothing to put back (160000 tokens, set by model-default)',
    "auto: CLAUDE_CODE_AUTO_COMPACT_WINDOW sets it (500000 tokens), which /autocompact can't change",
  ])
  await ui.unmount()
})

// The log's lines for each time Folio left the window as it was: "<mode>: <why>".
function leftNotes(files: Map<string, string>): string[] {
  const LEFT = /^Claude Code's auto-compact window left as it is \((\w+)\): (.*)$/
  const text = files.get(`${HOME}/.claude/folio/log/1970-01-01/test-session.jsonl`) ?? ''

  return text
    .split('\n')
    .filter(Boolean)
    .map(l => String((JSON.parse(l) as { text?: unknown }).text ?? ''))
    .map(t => LEFT.exec(t))
    .filter((m): m is RegExpExecArray => m !== null)
    .map(m => `${m[1]}: ${m[2]}`)
}

test('a chat that opens in Automatic sets the window once; pressing Automatic again runs nothing more', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 400_000, source: 'experiment' }
  const e = setUp(on, u, 'auto')
  await start($)
  await e.settle(1)
  for (let i = 0; i < 10 && e.runs().length === 0; i++) await e.clock.advance(200)
  expect(e.runs()).toEqual(['autocompact 750000'])
  Object.assign(u, { raw: 750_000, source: 'settings' })
  const ui = await panel($)
  await ui.press({ key: 'mode-auto' })
  await e.settle(2)
  expect(e.runs()).toEqual(['autocompact 750000'])
  await ui.unmount()
})

test('a chat in Automatic that changes models gets its window on the new one after its turn; a window set by hand stays', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 750_000, source: 'settings', model: 'model-a' }
  const e = setUp(on, u, 'auto')
  const turn = async (turnId: string) => {
    await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId, reason: 'answer' } as never)
    for (let i = 0; i < 20; i++) await e.clock.advance(100)
  }
  await start($)
  await e.clock.advance(1000)
  expect(e.runs()).toEqual([])
  // The new model has no window of its own saved yet.
  Object.assign(u, { model: 'model-b', raw: 400_000, source: 'auto' })
  await turn('t1')
  expect(e.runs()).toEqual(['autocompact 750000'])
  expect(e.kept()).toEqual({ 'model-b': 'auto', 'model-b set': '750000' })
  // The same model, its window then lowered by hand: left alone.
  Object.assign(u, { raw: 600_000, source: 'settings' })
  await turn('t2')
  expect(e.runs()).toEqual(['autocompact 750000'])
})

test("a Watch pressed while Automatic's command still waits for the chat to be idle puts the window back once it has run", async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 400_000, source: 'experiment' }
  let release = () => {}
  const held = new Promise<void>(go => (release = go))
  // The command waits as it would mid-reply, then changes the window as /autocompact does.
  const e = setUp(on, u, 'watch', async (_, args) => {
    if (args === '750000') {
      await held
      Object.assign(u, { raw: 750_000, source: 'settings' })
    } else Object.assign(u, { raw: 400_000, source: 'auto' })
  })
  await start($)
  const ui = await panel($)
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  await ui.press({ key: 'mode-watch' })
  await e.settle(2)
  expect(e.runs()).toEqual(['autocompact 750000'])
  release()
  await e.settle(2)
  expect(e.runs()).toEqual(['autocompact 750000', 'autocompact auto'])
  expect(e.kept()).toEqual({ 'test-model set': 'auto' })
  await ui.unmount()
})

// Claude Code as /autocompact leaves it.
const obey = (u: Usage) => (_: string, args: string) => void Object.assign(u, args === 'auto' ? { raw: 1_000_000, source: 'auto' } : { raw: Number(args), source: 'settings' })
const CUSTOM = (customFold: number) => ({ mode: 'auto', strategy: 'custom', customFold })

test('the window moves with the Custom slider: up as it passes 500k, back down under it, and what was there before stays kept', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 750_000, source: 'settings', compactAt: 717_000 }
  const files = savedView({ chunks: [], settings: CUSTOM(450_000) }, new Map([[KEPT, JSON.stringify({ 'test-model': 'auto', 'test-model set': '750000' })]]))
  const e = stubEngine(on, { files, usage: u, command: obey(u) })
  const settle = async () => {
    for (let i = 0; i < 20; i++) await e.clock.advance(50)
  }
  await start($)
  await settle()
  const runs = () => e.commands.filter(c => c.startsWith('autocompact '))
  expect(runs()).toEqual([])
  const ui = await openPanel($, { surface: 'terminal', columns: 100, rows: 60 })
  const step = async (key: string) => {
    await ui.press({ key })
    await settle()
  }
  await step('custom-more')
  // 500k still fits under it; past that it goes up, and Folio's own lower window doesn't cap the pick.
  expect(runs()).toEqual([])
  await step('custom-more')
  expect(runs()).toEqual(['autocompact 1000000'])
  await step('custom-more')
  expect(runs()).toHaveLength(1)
  await step('custom-less')
  await step('custom-less')
  expect(runs()).toEqual(['autocompact 1000000', 'autocompact 750000'])
  expect(JSON.parse(files.get(KEPT)!)).toEqual({ 'test-model': 'auto', 'test-model set': '750000' })
  await ui.unmount()
})

test('two chats in Automatic on one model: the one that needs the lower window takes it back after its next reply; the other leaves it', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 750_000, source: 'settings' }
  const files = savedView({ chunks: [], settings: CUSTOM(450_000) })
  const e = stubEngine(on, { files, usage: u, command: obey(u) })
  const replyEnds = async (turnId: string) => {
    await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId, reason: 'answer' } as never)
    for (let i = 0; i < 20; i++) await e.clock.advance(100)
  }
  const runs = () => e.commands.filter(c => c.startsWith('autocompact '))
  await start($)
  await e.clock.advance(1000)
  // Another chat, folding at 700k, opened and set a million.
  files.set(KEPT, JSON.stringify({ 'test-model': 'auto', 'test-model set': '1000000' }))
  u.raw = 1_000_000
  await replyEnds('t1')
  expect(runs()).toEqual(['autocompact 750000'])
  // Nothing more while it stands, and a size set by hand stays.
  await replyEnds('t2')
  u.raw = 1_000_000
  await replyEnds('t3')
  expect(runs()).toHaveLength(1)
})

test('a chat with a high fold point leaves the lower window another chat set', async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 1_000_000, source: 'settings' }
  const files = savedView({ chunks: [], settings: CUSTOM(700_000) })
  const e = stubEngine(on, { files, usage: u, command: obey(u) })
  await start($)
  await e.clock.advance(1000)
  files.set(KEPT, JSON.stringify({ 'test-model': 'auto', 'test-model set': '750000' }))
  u.raw = 750_000
  await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  for (let i = 0; i < 20; i++) await e.clock.advance(100)
  expect(e.commands).toEqual([])
})

test("a window command that never ran loses nothing: Watch still puts the person's own size back", async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 600_000, source: 'settings' }
  let isStopped = false
  const e = setUp(on, u, 'watch', (_, args) => {
    if (isStopped) throw new Error('the turn was stopped')
    obey(u)(_, args)
  })
  await start($)
  const ui = await panel($)
  await ui.press({ key: 'mode-auto' })
  await e.settle(1)
  for (const _ of [1, 2]) {
    // Watch, whose command is lost with a stopped reply.
    isStopped = true
    await ui.press({ key: 'mode-watch' })
    for (let i = 0; i < 10; i++) await e.clock.advance(20)
    expect(u.raw).toBe(750_000)
  }
  isStopped = false
  await ui.press({ key: 'mode-watch' })
  for (let i = 0; i < 10; i++) await e.clock.advance(20)
  expect([u.raw, u.source]).toEqual([600_000, 'settings'])
  expect(e.kept()).toEqual({ 'test-model set': '600000' })
  await ui.unmount()
})

test("a chat that opens under a small window has its fold point measured again once Folio's stands, not only after its first reply", async ($, on) => {
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 400_000, compactAt: 367_000, source: 'experiment' }
  const files = savedView({ chunks: [], settings: CUSTOM(500_000) })
  const e = stubEngine(on, { files, usage: u, command: (c, args) => (obey(u)(c, args), void Object.assign(u, { compactAt: 717_000 })) })
  on('tool.call', () => ({ result: 'read' }) as never)
  await start($)
  await e.clock.advance(2000)
  expect(e.commands).toEqual(['autocompact 750000'])
  await $.turn.start({ turnId: 't1', text: 'go on' })
  const readAt = async (tokens: number) => {
    await request($, e, tokens)
    await callTool($, { tool: 'Read', file_path: '/w/a.txt', tool_use_id: `t${tokens}` })
    await e.clock.advance(100)

    return (files.get(`${HOME}/.claude/folio/log/1970-01-01/test-session.jsonl`) ?? '').includes('"reply-over"')
  }
  expect(await readAt(400_000)).toBe(false)
  expect(await readAt(600_000)).toBe(true)
})

test('the setting picked last, in any chat, is the one a new chat starts with until another is picked', async ($, on) => {
  const PREFS = `${HOME}/.claude/folio/prefs.json`
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 1_000_000, source: 'auto' }
  // A new chat (no index of its own) with Automatic and Lean picked last, and Saves to kept beside them.
  const files = new Map([[PREFS, JSON.stringify({ saveTo: '/Work/Packs', settings: { mode: 'auto', strategy: 'lean', bogus: 1 } })]])
  const e = stubEngine(on, { files, usage: u })
  await start($)
  const ui = await panel($)
  // Only the settings Folio knows are taken.
  expect(startSettings({ mode: 'auto', strategy: 'lean', bogus: 1, customReal: 'x' })).toEqual({ mode: 'auto', strategy: 'lean' })
  // A pick here is kept for the next new chat, Saves to untouched.
  await ui.press({ key: 'mode-watch' })
  for (let i = 0; i < 10; i++) await e.clock.advance(20)
  expect(JSON.parse(e.files.get(PREFS) ?? '{}')).toEqual({ saveTo: '/Work/Packs', settings: { mode: 'watch', strategy: 'lean', bogus: 1 } })
  await ui.unmount()
})

test("a new chat starts with the person's default, and a pick in a chat leaves it as it is", async ($, on) => {
  const PREFS = `${HOME}/.claude/folio/prefs.json`
  const u: Usage = { tokens: 120_000, fixed: 20_000, window: 1_000_000, raw: 1_000_000, source: 'auto' }
  const own = { mode: 'auto', strategy: 'lean' }
  const files = new Map([[PREFS, JSON.stringify({ settings: { mode: 'auto', strategy: 'custom', customFold: 450_000 }, default: own })]])
  const e = stubEngine(on, { files, usage: u })
  await start($)
  const ui = await panel($)
  await ui.press({ key: 'mode-watch' })
  for (let i = 0; i < 10; i++) await e.clock.advance(20)
  const index = [...e.files].find(([k]) => k.endsWith('/test-session/index.json'))?.[1] ?? ''
  expect(index).toContain('"mode":"watch"')
  expect(index).toContain('"strategy":"lean"')
  expect(JSON.parse(e.files.get(PREFS) ?? '{}').default).toEqual(own)
  await ui.unmount()
})

test('the default comes before the last pick, and one Folio does not know counts as none', () => {
  const settings = { mode: 'watch' as const, strategy: 'custom' as const, customFold: 450_000 }
  expect(newChatSettings({ settings, default: { mode: 'auto', strategy: 'balanced' } })).toEqual({ mode: 'auto', strategy: 'balanced', customFold: 450_000 })
  expect(newChatSettings({ settings })).toEqual(settings)
  expect(newChatSettings({ settings, default: JSON.parse('{"mode":"on","strategy":"Balanced"}') })).toEqual(settings)
})
