// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the end of a turn: what is ticked, what waits, what runs on.
// Needs: helpers, hooks/band-segments, hooks/list-turnend, hooks/model, hooks/points.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Model } from '../types'
import { isBandDue, isBusy } from '../hooks/band-segments'
import { fadeAsk, followAsk } from '../hooks/list-turnend'
import { copy, EMPTY } from '../hooks/model'
import { needsPerson } from '../hooks/points'
import { BAND, COUNT, countedChat, drawnIdle, drawnText, ESTIMATE, etaLines, inProject, jobBody, jobChat, MIN, notification, PLAN, runStep, test, tickChat, ticked } from './helpers'

// The test runner has setTimeout; the type check knows only the engine's names.
declare const setTimeout: (callback: (...args: never[]) => void, ms: number) => unknown

test('a command still running after Claude finished shows only its name and its own status, no "left running" note', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } } : { result: {} },
  )
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1' } as never)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Collect the data', status: 'in_progress' }] })
  await $.tool.call({ tool: 'Bash', command: 'python3 receiver.py', description: 'Run the receiver', run_in_background: true })
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Collect the data', status: 'completed' }] })
  const during = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(during)).not.toContain('left running')
  await during.unmount()
  await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  const after = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: false } as never)
  expect(await drawnText(after)).toContain('Run the receiver · running')
  expect(await drawnText(after)).not.toContain('left running')
  await after.unmount()
})

test('Stop freezes Claude\'s own part of the pulse; its next turn moves it again', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1' } as never)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the page', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await $.turn.complete({ answer: '', durationMs: 1000, isAborted: true, turnId: 't1', reason: 'aborted' } as never)
  const stopped = await $.ui.mount({ ...BAND, surface: 'terminal', isWorking: false } as never)
  const first = await drawnText(stopped)
  expect(first).toContain('stopped')
  expect(first).not.toContain('Claude working')
  await new Promise(resolve => setTimeout(resolve, 1100))
  await stopped.unmount()
  const later = await $.ui.mount({ ...BAND, surface: 'terminal', isWorking: false } as never)
  // Its clock stands still: a second later it still says the time Stop was pressed at.
  expect(first).toContain('Stopped · 0s')
  expect(await drawnText(later)).toContain('Stopped · 0s')
  await later.unmount()
  await $.turn.start({ turnId: 't2' } as never)
  const resumed = await $.ui.mount({ ...BAND, surface: 'terminal', isWorking: true } as never)
  expect(await drawnText(resumed)).not.toContain('stopped')
  await resumed.unmount()
})

// 2026-12-12: an app with no wrap_up tool ends the turn without one; its turn.complete ticks the point in progress
// (its work over), so the "waiting for your reply" readout this test checked before is now the point not started.
test('a turn that ends with no wrap_up ticks the point in progress; a point not started stays open, waiting for the reply', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1' } as never)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the page', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await $.turn.complete({ answer: 'Which colour?', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: false } as never)
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Build the page: done')
  expect(drawn).toContain('Check it: not started')
  expect(drawn).not.toContain('Progress 100%')
  await ui.unmount()
  // The person answers: Claude's turn runs, and the point not started is still its own to start.
  await $.turn.start({ turnId: 't2' } as never)
  const again = await $.ui.mount({ ...BAND, surface: 'desktop' })
  drawn = await drawnText(again)
  expect(drawn).toContain('Check it: not started')
  await again.unmount()
})

test("the chat's phase is kept in the model the host holds, so a hot reload of the code mid-turn keeps it", async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  // What the plugin writes to the host's state (which a reload of its code keeps), the newest last.
  const kept: { phase?: string }[] = []
  on('state.set', (_, e, next) => {
    const write = e as { key?: string; value?: { phase?: string } }
    if (write.key === 'model' && write.value) kept.push(write.value)
    return next(e)
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1' } as never)
  expect(kept.at(-1)?.phase).toBe('working')
  // A point not started keeps the list open at the turn's end (one in progress, its work over, is ticked then).
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the page', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await $.turn.complete({ answer: 'Which colour?', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  expect(kept.at(-1)?.phase).toBe('awaitingReply')
})

test('wrap_up with a background command still running ticks nothing: the points wait for that work', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-retest' } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Full retest', status: 'in_progress' }, { content: 'Install it here', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'bash /tmp/retest.sh', description: 'Run the full retest', run_in_background: true })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'retest running; install after' })
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).not.toContain('Progress 100%')
  expect(drawn).toContain('Install it here: not started')
  await ui.unmount()
  // The retest ends and the install runs; the next turn's wrap_up, with nothing running, ticks what is left.
  await $.session.append(notification('bg-retest'))
  await $.tool.call({ tool: PLAN, advance: true })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'installed' })
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Progress 100%')
  await ui.unmount()
})

test("wrap_up's end-of-turn tick is never refused, nor a list sent after it", async ($, on) => {
  const { reached } = await tickChat($, on)
  expect((await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })).deny).toBeUndefined()
  // wrap_up left every point open (point 1's count is short; 2 and 3 never ran): the list sent after it ticks point 1.
  expect((await $.tool.call(ticked(['completed', 'pending', 'pending']))).deny).toBeUndefined()
  expect(reached.length).toBe(2)
})

test('a refused tick sent beside wrap_up is ticked at the turn\'s end, never left open for good', async ($, on) => {
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await tickChat($, on)
  await $.turn.start({ turnId: 't1' } as never)
  // Claude did point 2 in its reply and ticked it beside wrap_up, in one message: refused, with no turn left to fix it.
  expect((await $.tool.call({ tool: PLAN, done: [2] })).deny ?? '').toContain('point 2 "Render r02" was never in progress')
  const wrap = await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })
  // Point 2 is ticked by the turn's end; point 3, never ticked, stays open as before.
  expect(JSON.stringify(wrap.context ?? [])).toContain('point 3 stays open, not ticked: never started')
  expect(JSON.stringify(wrap.context ?? [])).not.toMatch(/points? 2[ ,]/)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Done · 1')
})

test('a refused tick that comes after wrap_up is ticked when the turn completes', async ($, on) => {
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await tickChat($, on)
  await $.turn.start({ turnId: 't1' } as never)
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })
  expect((await $.tool.call({ tool: PLAN, done: [2] })).deny ?? '').toContain('never in progress')
  await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Done · 1')
})

test("a point whose job still runs stays on the bar after wrap_up, running in the background and moving, and clears when the job ends", async ($, on) => {
  const { clock, items, put } = await jobChat($, on)
  // Point 3 is done already: only point 2's work is left.
  for (const status of ['in_progress', 'completed'])
    await $.tool.call({ tool: PLAN, scope: 'continuation', items: items.map(item => (item.content === 'Report back' ? { ...item, status } : item)) })
  const job = { done: 100, state: 'running' as string, ended: null as number | null }
  const started = Date.now() - 60_000
  const body = () => jobBody({ id: 'j-curves', name: 'Read the curves', point: '2', started, state: job.state, ended: job.ended, steps: [{ ...runStep('Read the curves', job.done, 453, 'Shorts'), state: job.state }] })
  put('j-curves', body)
  await clock.advance(1100)
  await $.tool.call({ tool: COUNT, point: 2, done: 100, total: 453, unit: 'Shorts' })
  const wrapped = JSON.stringify(await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'curves running' }))
  expect(wrapped).toContain('point 2 stays open as running in the background')
  expect(wrapped).toContain('The bar is on screen.')
  await $.turn.complete({ answer: '', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  let ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Read the curves · 100 / 453 Shorts')
  await ui.unmount()
  // Between turns the job's own count moves the bar.
  job.done = 300
  put('j-curves', body)
  await clock.advance(1100)
  ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('300 / 453 Shorts')
  await ui.unmount()
  // The job ends: its point is ticked and, with nothing left, the bar finishes.
  Object.assign(job, { done: 453, state: 'done', ended: Date.now() })
  put('j-curves', body)
  await clock.advance(1100)
  ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Progress 100%')
  expect(drawn).toContain('Retry the descriptions: done')
  await ui.unmount()
})

// 2026-12-15: a count of Claude's own is not background work: its point stays open after wrap_up, waiting for the
// person, not "running in the background" (which only a job, agent or command shows).
test('a count with pieces to go keeps its point open after wrap_up, waiting for the reply, not running in the background', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, done: 200, total: 453, unit: 'Shorts' })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'browser loop running', ask: 'Which Shorts next?' })
  await $.turn.complete({ answer: '', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Edit the pages: waiting for your reply')
  expect(drawn).not.toContain('running in the background')
  await ui.unmount()
})

// One file to write, its last count never sent, then wrap_up: what the bar does next depends on what was asked.
const shortCount = async ($: Engine, on: On, wrap: Record<string, unknown> = {}) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Write the list', status: 'in_progress' }] })
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 1, unit: 'files' })
  return JSON.stringify(await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'The list is saved.', ...wrap }))
}
const endSaved = ($: Engine, turnId: string) => $.turn.complete({ answer: 'Saved.', durationMs: 1000, isAborted: false, turnId, reason: 'answer' } as never)

test('a short count wrapped up with nothing asked leaves the bar, and stays off it after a reply in words alone', async ($, on) => {
  const said = await shortCount($, on)
  expect(said).toContain('send mcp__pulsewise__count with the last count now')
  expect(said).toContain('as you asked the person nothing')
  await endSaved($, 't1')
  expect(await drawnIdle($)).not.toContain('Write the list')
  await $.turn.start({ turnId: 't2' } as never)
  await endSaved($, 't2')
  expect(await drawnIdle($)).not.toContain('Write the list')
})

test('a last count sent after wrap_up ticks its point when the turn ends', async ($, on) => {
  await shortCount($, on)
  await $.tool.call({ tool: COUNT, point: 1, done: 1, total: 1, unit: 'files' })
  await endSaved($, 't1')
  const drawn = await drawnIdle($)
  expect(drawn).toContain('Done · 1')
  expect(drawn).not.toContain('waiting')
})

test('a short count wrapped up with a question stays on the bar, waiting for the reply', async ($, on) => {
  await shortCount($, on, { ask: 'Which parts?' })
  await endSaved($, 't1')
  expect(await drawnIdle($)).toContain('waiting · 0%')
})

// 2026-12-29: the question was answered and the replies after it came without a wrap_up: the list stood there, waiting, until a new one.
const answered = async ($: Engine, turnId: string, during: () => Promise<unknown> = async () => undefined) => {
  await $.prompt.submit({ text: 'leave it for now' } as never)
  await $.turn.start({ turnId } as never)
  await during()
  await endSaved($, turnId)
}
const onPrompt = (on: On) => on('prompt.submit', (_, e) => ({ text: (e as { text: string }).text }) as never)
const countPages = ($: Engine, done: number) => $.tool.call({ tool: COUNT, point: 1, done, total: 3, unit: 'pages' })

test('a short count leaves the bar once its question is answered and that turn ends without wrap_up', async ($, on) => {
  onPrompt(on)
  await shortCount($, on, { ask: 'Which parts?' })
  await endSaved($, 't1')
  await answered($, 't2')
  expect(await drawnIdle($)).not.toContain('Write the list')
})

test('Claude goes on with the list after the answer: it moves, and leaves at its last count when no turn asks anything more', async ($, on) => {
  onPrompt(on)
  await shortCount($, on, { ask: 'Which parts?' })
  await endSaved($, 't1')
  for (const [turnId, done] of [['t2', 1], ['t3', 2]] as const) {
    await answered($, turnId, async () => {
      await countPages($, done)
      const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
      expect(await drawnText(ui)).toContain(`${done} / 3 pages`)
      await ui.unmount()
    })
    expect(await drawnIdle($)).not.toContain('Write the list')
  }
})

test('a question still open keeps its list through a turn nobody replied in', async ($, on) => {
  await shortCount($, on, { ask: 'Which parts?' })
  await endSaved($, 't1')
  await $.turn.start({ turnId: 't2' } as never)
  await endSaved($, 't2')
  expect(await drawnIdle($)).toContain('waiting · 0%')
})

test('an answered question with a point never started keeps the list: there is work to go', async ($, on) => {
  onPrompt(on)
  await countedChat($, on)
  await countPages($, 1)
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'One page is done.', ask: 'Go on?' })
  await endSaved($, 't1')
  await answered($, 't2')
  expect(await drawnIdle($)).toContain('waiting')
})

test('in an app with no wrap_up a short count waits for the reply, as Claude asks in its text there', async ($, on) => {
  onPrompt(on)
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Write the list', status: 'in_progress' }] })
  await countPages($, 1)
  await endSaved($, 't1')
  await answered($, 't2')
  expect(await drawnIdle($)).toContain('waiting')
})

// An app version with no wrap_up tool: the turn's end runs the same end-of-turn tick for the points in progress.

/** countedChat with point 2 ticked, so point 1 (in progress) is the last one open. */
const lastPointChat = async ($: Engine, on: On) => {
  const chat = await countedChat($, on)
  for (const status of ['in_progress', 'completed'])
    await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status }] })
  return chat
}

const endTurn = ($: Engine, isAborted = false) =>
  $.turn.complete({ answer: 'done', durationMs: 1000, isAborted, turnId: 't1', reason: isAborted ? 'aborted' : 'answer' } as never)

test('the last point left in progress is ticked when the turn ends with no wrap_up, and the list is logged complete', async ($, on) => {
  const { clock, stored } = await lastPointChat($, on)
  await endTurn($)
  await clock.advance(50)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Progress 100%')
  await ui.unmount()
  const lines = etaLines(stored)
  expect(lines.length).toBe(1)
  expect(lines[0]).toMatchObject({ complete: true })
})

test('with no wrap_up, a point whose background job still runs stays, running in the background, and is ticked when the job ends', async ($, on) => {
  const { clock, stored } = await lastPointChat($, on)
  await $.tool.call({ tool: 'Bash', command: 'python3 build.py', description: 'Build the pages', run_in_background: true })
  await endTurn($)
  await clock.advance(50)
  let ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).not.toContain('Progress 100%')
  expect(drawn).toContain('Build the pages')
  await ui.unmount()
  expect(etaLines(stored).length).toBe(0)
  // The job ends: its point is ticked, and the list goes to the time log, complete.
  await $.session.append(notification('bg1'))
  await clock.advance(50)
  ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Progress 100%')
  await ui.unmount()
  expect(etaLines(stored).map(line => line.complete)).toEqual([true])
})

test('a turn the person stops ticks nothing, wrap_up or not', async ($, on) => {
  const { clock, stored } = await lastPointChat($, on)
  await endTurn($, true)
  await clock.advance(50)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'terminal' })
  const drawn = await drawnText(ui)
  expect(drawn).not.toContain('Progress 100%')
  expect(drawn).toContain('stopped')
  await ui.unmount()
  expect(etaLines(stored).length).toBe(0)
})

test('a turn ended by an API error or a refusal ticks nothing', async ($, on) => {
  const { clock, stored } = await lastPointChat($, on)
  for (const reason of ['error', 'refusal']) {
    await $.turn.complete({ answer: '', durationMs: 1000, isAborted: false, turnId: 't1', reason } as never)
    await clock.advance(50)
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
    expect(await drawnText(ui)).not.toContain('Progress 100%')
    await ui.unmount()
    expect(etaLines(stored).length).toBe(0)
  }
})

test('wrap_up then the turn ending ticks each point and logs the list once', async ($, on) => {
  const { clock, stored } = await lastPointChat($, on)
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })
  await endTurn($)
  await clock.advance(50)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  await ui.press({ key: 'toggle-done' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  expect(drawn).toContain('Progress 100%')
  // Point 1 is in Done as often as point 2 (ticked once, before), and the list is in the time log once.
  const times = (text: string) => drawn.split(text).length - 1
  expect(times('1. Edit the pages ·')).toBe(times('2. Report back ·'))
  expect(etaLines(stored).length).toBe(1)
})

test('wrap_up leaves points never started open; a short count of its own waits for the reply, with no time left', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }, { content: 'Post the notes', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 30, points: [10, 10, 10] })
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 3, unit: 'pages' })
  const wrapped = JSON.stringify(await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'asked a question', ask: 'Which pages?' }))
  expect(wrapped).toContain('point 1 stays open: its count of yours is short')
  expect(wrapped).toContain('it waits for the person')
  expect(wrapped).toContain('points 2, 3 stay open, not ticked: never started')
  expect(wrapped).not.toContain('running in the background')
  await $.turn.complete({ answer: 'Which pages?', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Edit the pages: waiting for your reply')
  expect(drawn).toContain('Report back: not started')
  expect(drawn).toContain('Post the notes: not started')
  expect(drawn).not.toContain('running in the background')
  expect(drawn).not.toContain('min left')
  expect(drawn).toContain('waiting · 0%')
  await ui.unmount()
})

// 2026-12-29: points left open ask for the person for 5 minutes (fadeAsk); the whole way through is in chats.test.tsx.

/** Claude's turn over at 1000 with point 2 never started. */
const leftOpen = (change: Partial<Model> = {}) => {
  const m = copy(EMPTY)
  Object.assign(m, { points: [{ ...point('Look up the pages'), state: 'done' }, point('Move the files')], phase: 'awaitingReply', phaseAt: 1000, turn: 1 }, change)
  followAsk(m, 1000)
  return m
}
const point = (name: string) => ({ name, state: 'pending', started: null, ended: null }) as unknown as Model['points'][number]
const command = { id: 'bg1', kind: 'command', name: 'Copy the files', point: 1, pointName: null, started: 0, ended: null, state: 'running', steps: [] } as unknown as Model['tasks'][number]

test('points left open ask at 4 min 59 s and no longer at 5 min; the list is off the bar, not finished', () => {
  const m = leftOpen()
  expect([fadeAsk(m, 1000 + 5 * MIN - 1000), needsPerson(m)]).toEqual([false, true])
  expect([fadeAsk(m, 1000 + 5 * MIN), needsPerson(m), isBusy(m), isBandDue(m, 1000 + 5 * MIN)]).toEqual([true, false, false, false])
  // Once is enough: the next check finds nothing new.
  expect(fadeAsk(m, 1000 + 6 * MIN)).toBe(false)
})

test('a question, on a card or in the box at the end, never fades', () => {
  const card = [{ label: 'AskUserQuestion', started: 1000, isWaiting: true }] as unknown as Model['actions']
  for (const m of [leftOpen({ asked: 'open' }), leftOpen({ phase: 'working', actions: card })]) {
    expect([fadeAsk(m, 1000 + 60 * MIN), needsPerson(m)]).toEqual([false, true])
  }
})

test('work that ran on after the turn: the 5 minutes start as it ends', () => {
  const m = leftOpen({ tasks: [{ ...command }] })
  followAsk(m, 1000 + 9 * MIN)
  expect([fadeAsk(m, 1000 + 9 * MIN), needsPerson(m)]).toEqual([false, false])
  Object.assign(m.tasks[0]!, { state: 'done', ended: 1000 + 10 * MIN })
  followAsk(m, 1000 + 10 * MIN)
  expect([fadeAsk(m, 1000 + 15 * MIN - 1), needsPerson(m)]).toEqual([false, true])
  expect(fadeAsk(m, 1000 + 15 * MIN)).toBe(true)
})

test('the app opened again goes on with the same 5 minutes; Claude at work starts them anew', () => {
  const m = leftOpen()
  // Kept with the conversation, and followed again after every change.
  followAsk(m, 1000 + 4 * MIN)
  expect(m.asksFrom).toBe(1000)
  expect(fadeAsk(m, 1000 + 5 * MIN)).toBe(true)
  m.phase = 'working'
  followAsk(m, 1000 + 8 * MIN)
  expect([m.asksFrom, m.isFaded, isBusy(m)]).toEqual([null, false, true])
  m.phase = 'awaitingReply'
  followAsk(m, 1000 + 9 * MIN)
  expect([fadeAsk(m, 1000 + 13 * MIN), needsPerson(m)]).toEqual([false, true])
})
