// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: Nudge: when it shows, mid-turn, idle, and pressed from outside the chat.
// Needs: helpers.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { BAND, COUNT, countedChat, drawnText, ESTIMATE, inProject, PLAN, test } from './helpers'

// The test runner has setTimeout; the type check knows only the engine's names.
declare const setTimeout: (callback: (...args: never[]) => void, ms: number) => unknown

test('Nudge shows while only background work runs, with points still open', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the cut', status: 'in_progress' }, { content: 'Review', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'render', description: 'Render the cut', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: false } as never)
  expect(await ui.find({ key: 'nudge' })).toBeDefined()
  await ui.unmount()
})

test('Nudge is there from the first moment a list shows, with nothing running yet', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the cut', status: 'pending' }, { content: 'Review', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: false } as never)
  expect(await ui.find({ key: 'nudge' })).toBeDefined()
  await ui.unmount()
})

// A list ticked done while its work still runs is behind too: Nudge stays.
test('Nudge stays when the list is ticked done but its background work still runs', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the cut', status: 'in_progress' }, { content: 'Review', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'render', description: 'Render the cut', run_in_background: true })
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Render the cut', status: 'completed' }, { content: 'Review', status: 'completed' }] })
  // A job started after the list was ticked done belongs to no point: Nudge still shows.
  await $.tool.call({ tool: 'Bash', command: 'export', description: 'Export the stills', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: false } as never)
  expect(await ui.find({ key: 'nudge' })).toBeDefined()
  await ui.unmount()
})

// Everything a Nudge could write in the chat: messages added and prompts sent.
const chatWrites = (on: On) => {
  const written: string[] = []
  on('session.append', (_, e, next) => {
    written.push(JSON.stringify((e as { message?: unknown }).message ?? ''))
    return next(e)
  })
  on('prompt.submit', (_, e) => {
    written.push((e as unknown as { text: string }).text)
    return { text: (e as unknown as { text: string }).text } as never
  })
  return () => written.filter(text => /nudge/i.test(text))
}
// True while a test presses Nudge: a quiet answer waits until every press is in, however long they take.
let isPressing = false
// Claude's quiet answers to Nudge ($.model.fork), and what it was asked.
const quietAnswers = (on: On, answer: () => string | null) => {
  const asked: string[] = []
  on('model.fork', async (_, e) => {
    asked.push(String((e as unknown as { prompt: string }).prompt))
    do await new Promise<void>(resolve => setTimeout(resolve, 60))
    while (isPressing)
    const text = answer()
    return { value: text === null ? { isAnswered: false, reason: 'nothing-to-fork' } : { isAnswered: true, text, usage: { input_tokens: 10, output_tokens: 10 } } } as never
  })
  return asked
}
/** Waits for `isThere` (looked at every 20 ms, 3 s at most): a busy computer takes longer than any fixed wait. */
const until = async (isThere: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 150 && !(await isThere()); i += 1) await new Promise<void>(resolve => setTimeout(resolve, 20))
}
/** Presses Nudge and gives the band as drawn after: once it holds `answer`, or after a short while when there is none. */
const pressNudge = async ($: Engine, isWorking: boolean, times = 1, answer = '') => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking } })
  isPressing = true
  for (let i = 0; i < times; i += 1) await ui.press({ key: 'nudge' })
  isPressing = false
  if (answer) await until(async () => (await drawnText(ui)).includes(answer))
  else await new Promise<void>(resolve => setTimeout(resolve, 120))
  const drawn = await drawnText(ui)
  await ui.unmount()
  return drawn
}
const nextCall = async ($: Engine) => JSON.stringify((await $.tool.call({ tool: 'Bash', command: 'ls', description: 'List' })).context ?? [])
const oneFile = async ($: Engine) => {
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Write the list', status: 'in_progress' }] })
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 1, unit: 'files' })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Saved.', ask: 'Anything else?' })
  await $.turn.complete({ answer: 'Saved.', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
}

test("Nudge mid-turn rides Claude's next call, once a press, with nothing written in the chat", async ($, on) => {
  const written = chatWrites(on)
  await countedChat($, on)
  await pressNudge($, true, 2)
  let read = await nextCall($)
  expect(read.split('the person pressed Nudge').length).toBe(2)
  expect(read).toContain('mcp__pulsewise__count')
  expect(read).toContain('without writing about it in the chat')
  // A list never estimated: no refresh (it would be taken as the first estimate).
  expect(read).not.toContain('as a refresh')
  expect(await nextCall($)).not.toContain('pressed Nudge')
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 10, points: [6, 4] })
  await pressNudge($, true)
  read = await nextCall($)
  expect(read).toContain('mcp__pulsewise__estimate again too, with refresh: true')
  expect(written()).toEqual([])
})

test('Nudge with Claude idle asks quietly, once, and the bar takes the answer: no message, no turn', async ($, on) => {
  const written = chatWrites(on)
  const asked = quietAnswers(on, () => 'Here: {"points": [{"point": 1, "done": true}]}')
  await countedChat($, on)
  await oneFile($)
  const drawn = await pressNudge($, false, 2, 'Done · 1')
  expect(asked.length).toBe(1)
  expect(asked[0]).toContain('1. Write the list: in progress, 0 / 1 files')
  expect(drawn).not.toContain('waiting')
  expect(drawn).toContain('Done · 1')
  expect(written()).toEqual([])
})

test("a mid-turn Nudge the turn ended without reading is asked quietly once it is over", async ($, on) => {
  const written = chatWrites(on)
  const asked = quietAnswers(on, () => '{"points": [{"point": 1, "done": true}]}')
  const { clock } = await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Write the list', status: 'in_progress' }] })
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 1, unit: 'files' })
  await pressNudge($, true)
  expect(asked.length).toBe(0)
  await $.turn.complete({ answer: 'Saved.', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await clock.advance(1000)
  await until(() => asked.length > 0)
  await settled()
  expect(asked.length).toBe(1)
  expect(await nextCall($)).not.toContain('so the bar is behind')
  expect(written()).toEqual([])
})

test("Nudge's quiet answer moves a count and leaves work that isn't finished open", async ($, on) => {
  quietAnswers(on, () => '{"points": [{"point": 1, "count": {"done": 3, "total": 4, "unit": "files"}}, {"point": 9, "done": true}]}')
  await countedChat($, on)
  await oneFile($)
  const drawn = await pressNudge($, false, 1, '3 / 4 files')
  expect(drawn).toContain('3 / 4 files')
  expect(drawn).toContain('waiting · 75%')
})

test('Nudge renews the time left with the counts: the list and each open point, on a list never estimated too', async ($, on) => {
  const asked = quietAnswers(on, () => '{"minutes": 9, "left": {"1": 4, "2": 5}}')
  const { stored } = await countedChat($, on)
  const plan = [{ content: 'Render the walk', status: 'in_progress' }, { content: 'Post the round', status: 'pending' }]
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: plan })
  // Claude gave this list no estimate: Nudge's figure shows, and is no first estimate for the time log to learn from.
  expect(await pressNudge($, false, 1, '9 min left')).toMatch(/Progress \d+% · 9 min left/)
  expect(asked[0]).toContain('Time left on the bar: none')
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: plan.map(one => ({ ...one, status: 'completed' })) })
  expect([...stored].filter(([name]) => name.includes('eta-log')).map(([, text]) => text).join('')).not.toContain('"estimate_min":9')
})

test('Nudge renews an estimated list by its own answer, and leaves the time alone when the answer has none', async ($, on) => {
  const answers = ['{"minutes": 20, "left": {"1": 15}}', '{}']
  const asked = quietAnswers(on, () => answers.shift() ?? '{}')
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Render the walk', status: 'in_progress' }, { content: 'Post the round', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Walk', minutes: 6, points: [4, 2] })
  expect(await pressNudge($, false, 1, '20 min left')).toMatch(/Progress \d+% · 20 min left/)
  expect(asked[0]).toContain('Time left on the bar: 6 min left')
  expect(await pressNudge($, false)).toMatch(/Progress \d+% · 20 min left/)
})

test("Nudge with no quiet answer leaves the bar as it is, and Claude reads the ask with its next call", async ($, on) => {
  const written = chatWrites(on)
  quietAnswers(on, () => null)
  await countedChat($, on)
  await oneFile($)
  expect(await pressNudge($, false)).toContain('waiting · 0%')
  await $.turn.start({ turnId: 't2' } as never)
  let read = ''
  await until(async () => (read = await nextCall($)).includes('the person pressed Nudge'))
  expect(read).toContain('the person pressed Nudge')
  expect(written()).toEqual([])
})

// A press on Nudge from outside the chat (PulseWise Live): a note in progress/nudges, read with the once-a-second check.
const NUDGE_NOTE = '/home/me/.claude/progress/nudges/chat-1.json'
const nudgeNote = (at: number, of = 'chat-1') => JSON.stringify({ v: 1, session: of, at })
const settled = () => new Promise<void>(resolve => setTimeout(resolve, 120))

test('a Nudge note from outside presses Nudge once mid-turn; the same note again does nothing', async ($, on) => {
  const written = chatWrites(on)
  const asked = quietAnswers(on, () => '{}')
  const { clock, stored } = await countedChat($, on)
  await $.turn.start({ turnId: 't1' } as never)
  stored.set(NUDGE_NOTE, nudgeNote(Date.now()))
  await clock.advance(1100)
  expect((await nextCall($)).split('the person pressed Nudge').length).toBe(2)
  await clock.advance(3000)
  expect(await nextCall($)).not.toContain('pressed Nudge')
  // A later press is a new one.
  stored.set(NUDGE_NOTE, nudgeNote(Date.now() + 1))
  await clock.advance(1100)
  expect(await nextCall($)).toContain('the person pressed Nudge')
  expect(asked.length).toBe(0)
  expect(written()).toEqual([])
})

test('a Nudge note read as the turn ends asks quietly, instead of waiting for a call that never comes', async ($, on) => {
  const asked = quietAnswers(on, () => '{}')
  let isEnded = false
  const { clock, stored } = await countedChat($, on, undefined, async path => {
    if (path !== NUDGE_NOTE || isEnded) return
    isEnded = true
    await $.turn.complete({ answer: 'Saved.', durationMs: 1000, isAborted: false, turnId: 't2', reason: 'answer' } as never)
  })
  await oneFile($)
  await $.turn.start({ turnId: 't2' } as never)
  stored.set(NUDGE_NOTE, nudgeNote(Date.now()))
  await clock.advance(1100)
  await until(() => asked.length > 0)
  await settled()
  expect(isEnded).toBe(true)
  expect(asked.length).toBe(1)
})

test('a Nudge note from outside asks quietly, once, with Claude idle', async ($, on) => {
  const written = chatWrites(on)
  const asked = quietAnswers(on, () => '{"points": [{"point": 1, "done": true}]}')
  const { clock, stored } = await countedChat($, on)
  await oneFile($)
  stored.set(NUDGE_NOTE, nudgeNote(Date.now()))
  await clock.advance(1100)
  await until(() => asked.length > 0)
  await settled()
  await clock.advance(3000)
  await settled()
  expect(asked.length).toBe(1)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await until(async () => (await drawnText(ui)).includes('Done · 1'))
  expect(await drawnText(ui)).toContain('Done · 1')
  await ui.unmount()
  expect(written()).toEqual([])
})

test("an old Nudge note, another chat's and a broken one do nothing", async ($, on) => {
  const asked = quietAnswers(on, () => '{}')
  const { clock, stored } = await countedChat($, on)
  await $.turn.start({ turnId: 't1' } as never)
  for (const note of [nudgeNote(Date.now() - 61_000), nudgeNote(Date.now(), 'chat-2'), '{"v":1,"session":"chat-1","at":', '{"session":"chat-1","at":"now"}', 'null']) {
    stored.set(NUDGE_NOTE, note)
    await clock.advance(1100)
    expect(await nextCall($)).not.toContain('pressed Nudge')
  }
  expect(asked.length).toBe(0)
})

test("the chat's own file says Nudge can be pressed while it has a list, as its button shows", async ($, on) => {
  const { clock, stored } = await countedChat($, on)
  const own = () => JSON.parse(stored.get('/home/me/.claude/progress/chats/chat-1.json') ?? '{}') as { canNudge?: boolean }
  await clock.advance(4000)
  expect(own().canNudge).toBe(true)
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: [] })
  // The file is written every 3 s at most, by the system's time (the mocked clock moves only the timers).
  await new Promise<void>(resolve => setTimeout(resolve, 3100))
  await clock.advance(1100)
  expect(own().canNudge).toBe(false)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ key: 'nudge' })).toBeUndefined()
  await ui.unmount()
})
