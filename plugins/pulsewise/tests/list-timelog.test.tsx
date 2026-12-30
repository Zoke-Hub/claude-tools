// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the time log and the correction of Claude's estimates by it.
// Needs: helpers, hooks/list-timelog.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { correctedList, correctedPoint, etaRecord, ratiosFrom } from '../hooks/list-timelog'
import { BAND, COUNT, countedChat, drawnText, ESTIMATE, etaLines, PLAN, test } from './helpers'

test('a new list asks for an estimate; the finished list goes to the time log once, its estimates beside its real times', async ($, on) => {
  const { clock, stored, first } = await countedChat($, on)
  // Nothing is asked with the list itself: the estimate may be on its way in the same message.
  expect(JSON.stringify(first)).not.toContain('mcp__pulsewise__estimate')
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 10, points: [6, 4] }))).toContain('Noted: 10 min for the list, 2 points: tell the person 10 min')
  await $.tool.call({ tool: COUNT, point: 1, done: 4, total: 4, unit: 'edits' })
  await $.turn.complete({ answer: 'over to you', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await $.turn.start({ turnId: 't2' } as never)
  // The last point runs, then wrap_up ticks it (it ticks only points that ran).
  await $.tool.call({ tool: PLAN, advance: true })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })
  await clock.advance(50)
  const lines = etaLines(stored)
  expect(lines.length).toBe(1)
  const line = lines[0] as Record<string, unknown> & { points: Record<string, unknown>[] }
  expect(line).toMatchObject({ v: 1, machine: 'TESTPC', project: 'demo', complete: true, estimate_min: 10 })
  expect(typeof line.actual_min).toBe('number')
  expect(typeof line.waited_min).toBe('number')
  expect(line.points[0]).toMatchObject({ name: 'Edit the pages', done: true, estimate_min: 6, count: { done: 4, total: 4, unit: 'edits' } })
  expect(line.points[1]).toMatchObject({ name: 'Report back', estimate_min: 4 })
  // Logged once: nothing more is written as the bar goes on reading.
  await clock.advance(3000)
  expect(etaLines(stored).length).toBe(1)
})

test("the time log's real times leave out the waits for the person, for the list and for each point", () => {
  const t0 = 1_800_000_000_000
  const min = 60_000
  const point = (name: string, started: number, ended: number, heldMs: number, estimateMin: number) => ({ name, state: 'done', started, ended, heldMs, estimateMin, count: null })
  const m = {
    points: [point('Edit the pages', t0, t0 + 8 * min, 5 * min, 6), point('Report back', t0 + 8 * min, t0 + 10 * min, 0, 4)],
    tasks: [],
    list: { id: 'l', started: t0, estimateMin: 10, estimatedAt: t0, heldMs: 5 * min, logged: false },
  }
  const line = etaRecord(m as never, t0 + 10 * min)
  expect(line).toMatchObject({ complete: true, estimate_min: 10, actual_min: 5, waited_min: 5 })
  expect(line?.points[0]).toMatchObject({ actual_min: 3, estimate_min: 6 })
  expect(line?.points[1]).toMatchObject({ actual_min: 2, estimate_min: 4 })
  // Once logged, a list gives no second line.
  expect(etaRecord({ ...m, list: { ...m.list, logged: true } } as never, t0 + 10 * min)).toBeNull()
})

test('a list of more than three points is asked for an estimate; with three lists on record PulseWise corrects it itself', async ($, on) => {
  const { clock, stored } = await countedChat($, on)
  const past = (estimate: number, actual: number) => JSON.stringify({ v: 1, complete: true, estimate_min: estimate, actual_min: actual, points: [] })
  stored.set('/home/me/.claude/progress/eta-log.jsonl', `${past(30, 10)}
${past(20, 10)}
${past(10, 5)}
`)
  // The log is read at the start and after each line written: a new session reads it.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(50)
  const items = ['Sort the photos', 'Write the captions', 'Lay out the pages', 'Export the book'].map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' }))
  expect(JSON.stringify(await $.tool.call({ tool: PLAN, scope: 'new_task', items }))).not.toContain('mcp__pulsewise__estimate')
  // Two calls on with none sent: asked for it, once.
  const step = async () => JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' }))
  expect(await step()).not.toContain('mcp__pulsewise__estimate')
  const ask = await step()
  expect(await step()).not.toContain('mcp__pulsewise__estimate')
  expect(ask).toContain('send mcp__pulsewise__estimate')
  expect(ask).toContain('clock time')
  expect(ask).not.toContain('what you estimated')
  // The reply names the corrected figure the bar shows, for Claude to quote.
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 20 }))).toContain('Noted: 20 min for the list; by your past estimates the bar shows about 10 min: tell the person 10 min, the figure the bar shows.')
})

test("a model's own past lists correct its estimates once there are enough; until then every model's do", () => {
  const line = (model: string, ratio: number) => JSON.stringify({ v: 1, model, complete: true, estimate_min: 10, actual_min: 10 * ratio, points: [1, 2].map(() => ({ done: true, estimate_min: 10, actual_min: 10 * ratio })) })
  const old = Array.from({ length: 20 }, () => line('model-a', 0.25))
  const own = (n: number) => Array.from({ length: n }, () => line('model-b', 0.8))
  expect(ratiosFrom([...old, ...own(4)], 'model-b')).toMatchObject({ list: 0.25, point: 0.25 })
  expect(ratiosFrom([...old, ...own(5)], 'model-b')).toMatchObject({ list: 0.8, point: 0.8 })
  expect(ratiosFrom([...old, ...own(5)], 'model-a')).toMatchObject({ list: 0.25, point: 0.25 })
  // No model known: every list counts, as before.
  expect(ratiosFrom([...old, ...own(5)])).toMatchObject({ list: 0.25, point: 0.25 })
})

test('a refresh shows on the bar exactly as Claude gives it, never corrected, and its reply names that figure', async ($, on) => {
  const { clock, stored } = await countedChat($, on)
  const past = (estimate: number, actual: number) => JSON.stringify({ v: 1, complete: true, estimate_min: estimate, actual_min: actual, points: [{ estimate_min: estimate, actual_min: actual }] })
  stored.set('/home/me/.claude/progress/eta-log.jsonl', `${past(80, 20)}
${past(40, 10)}
${past(20, 5)}
`)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(50)
  const items = ['Sort the photos', 'Write the captions', 'Lay out the pages', 'Export the book'].map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' }))
  await $.tool.call({ tool: PLAN, scope: 'new_task', items })
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, heading: 'Book', minutes: 80, points: [20, 20, 20, 20] }))).toContain('the bar shows about 20 min')
  const reply = JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 55, points: [15, 15, 15, 10] }))
  expect(reply).toContain('Noted: 55 min still to go for the list')
  expect(reply).toContain('tell the person 55 min')
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  expect(await drawnText(ui)).toMatch(/Progress \d+% · 55 min left\./)
  await ui.unmount()
})

/** Time log lines: lists of one point each, `estimate` minutes said and `actual` taken, with what else a line says. */
const pastList = (estimate: number, actual: number, more: Record<string, unknown> = {}) =>
  JSON.stringify({ v: 1, complete: true, estimate_min: estimate, actual_min: actual, points: [{ done: true, estimate_min: estimate, actual_min: actual }], ...more })
const times = (n: number, line: string) => Array.from({ length: n }, () => line)

/** A list of two points estimated at 2 min, on a log where work takes a quarter of its estimate; then `items` sent. */
const estimatedShort = async ($: Engine, on: On, items: string[]) => {
  const chat = await countedChat($, on)
  chat.stored.set('/home/me/.claude/progress/eta-log.jsonl', times(5, pastList(100, 25)).join('\n'))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await chat.clock.advance(50)
  const plan = (names: string[]) => $.tool.call({ tool: PLAN, scope: 'new_task', items: names.map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) })
  await plan(['Read the notes', 'Look at them'])
  await $.tool.call({ tool: ESTIMATE, heading: 'Notes', minutes: 2, points: [1, 1] })
  const told = JSON.stringify(await plan(items))
  return { ...chat, told }
}
const barTime = async ($: Engine) => {
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  return / · ([^"]*? left)/.exec(drawn.slice(drawn.indexOf('Progress ')))?.[1]
}

test("the estimate sent once a list has grown is its plan's: corrected, shown corrected and logged beside the first", async ($, on) => {
  const { clock, stored, told } = await estimatedShort($, on, ['Read the notes', 'Look at them', 'Move the logo'])
  expect(told).toContain('points were added to a list you estimated')
  expect(told).not.toContain('as a refresh')
  const reply = JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 48, points: [4, 4, 40] }))
  expect(reply).toContain('Noted: 48 min still to go for the list, 3 points; by your past estimates the bar shows about 12 min: tell the person 12 min')
  expect(await barTime($)).toBe('12 min left')
  // Sent again with the points as they are: a refresh, as given.
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 30, points: [4, 4, 22] }))).toContain('Noted: 30 min still to go for the list, 3 points, shown as you gave it')
  expect(await barTime($)).toBe('30 min left')
  // Finished: the line keeps the first estimate, and the plan's beside it. The added point has its own, corrected.
  for (let i = 0; i < 3; i += 1) await $.tool.call({ tool: PLAN, advance: true })
  await clock.advance(50)
  const line = etaLines(stored).at(-1)
  expect(line).toMatchObject({ heading: 'Notes', complete: true, estimate_min: 2, corrected_min: 0.5, plan: { estimate_min: 48, corrected_min: 12, ran_min: 0 } })
  expect(line?.points[2]).toMatchObject({ name: 'Move the logo', estimate_min: 40, corrected_min: 10 })
  expect(line?.points[0]).toMatchObject({ estimate_min: 1 })
})

test('a short estimate corrected to next to nothing still shows time left, not "over the estimate"', async ($, on) => {
  await estimatedShort($, on, ['Read the notes', 'Look at them', 'Move the logo'])
  // A quarter of 0.1 min rounds to 0.
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 2, points: [0.1, 0.1, 0.1] }))).toContain('tell the person 0.5 min')
  expect(await barTime($)).toBe('under 1 min left')
})

test("the bar shows the list's own figure when its points add up to less, and a point done early takes its share off", async ($, on) => {
  await estimatedShort($, on, ['Read the notes', 'Look at them'])
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: ['Sort', 'Write', 'Print'].map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) })
  // 80 min corrected to 20; the points' 40 to 10.
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 80, points: [20, 10, 10] }))).toContain('tell the person 20 min')
  expect(await barTime($)).toBe('20 min left')
  await $.tool.call({ tool: PLAN, advance: true })
  // Its half goes, and as it took no time at all the rest shrinks too.
  expect(await barTime($)).toBe('7 min left')
})

test('a list whose points were only ticked or renamed keeps a later estimate as given', async ($, on) => {
  await estimatedShort($, on, ['Read the notes', 'Look at them closely'])
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 48 }))).toContain('shown as you gave it')
  expect(await barTime($)).toBe('48 min left')
})

test('the plan of a grown list is logged with how long the list had run by then, and later estimates learn from it', () => {
  const t0 = 1_800_000_000_000
  const min = 60_000
  const m = {
    points: [{ name: 'Move the logo', state: 'done', started: t0, ended: t0 + 17 * min, heldMs: 0, estimateMin: 40, count: null }],
    tasks: [],
    list: { started: t0, estimateMin: 2, heldMs: 0, logged: false, heading: 'Notes', plan: { estimateMin: 45, correctedMin: 12, ranMs: 2 * min } },
  }
  const line = etaRecord(m as never, t0 + 17 * min)
  expect(line).toMatchObject({ estimate_min: 2, actual_min: 17, plan: { estimate_min: 45, corrected_min: 12, ran_min: 2 } })
  // 15 minutes left after a plan of 45, not 17 over the first estimate's 2.
  expect(ratiosFrom(times(3, JSON.stringify(line))).list).toBe(15 / 45)
  // Finished as its plan came: nothing to learn, least of all from the first estimate.
  expect(ratiosFrom(times(3, pastList(6, 17, { plan: { estimate_min: 45, corrected_min: 12, ran_min: 17 } }))).list).toBeNull()
})

test("lines written under a spare session's folder count for no project", () => {
  const spare = times(3, pastList(10, 4, { chat: 'Next door', project: 'spare-StqQQZ' }))
  const all = times(20, pastList(10, 1, { chat: 'Other', project: 'elsewhere' }))
  expect(ratiosFrom([...spare, ...all], '', { chat: 'Mine', project: 'spare-StqQQZ' }).list).toBe(0.1)
  // A project of that sort of name is one all the same.
  const mine = times(3, pastList(10, 4, { chat: 'Next door', project: 'spare-parts-shop' }))
  expect(ratiosFrom([...mine, ...all], '', { chat: 'Mine', project: 'spare-parts-shop' }).list).toBe(0.4)
})

test("estimates are corrected by this chat's own lists once there are three, else the project's, else all", () => {
  const all = times(20, pastList(10, 1, { chat: 'Other', project: 'elsewhere' }))
  const project = times(3, pastList(10, 4, { chat: 'Next door', project: 'D:\\Work\\demo' }))
  const own = (n: number) => times(n, pastList(10, 8, { chat: 'Mine', project: 'demo' }))
  const near = { chat: 'Mine', project: 'demo' }
  expect(ratiosFrom([...own(3), ...project, ...all], '', near).list).toBe(0.8)
  expect(ratiosFrom([...own(2), ...project, ...all], '', near).list).toBe(0.4)
  expect(ratiosFrom([...own(2), ...all], '', near).list).toBe(0.1)
  // Points have their own count: five.
  expect(ratiosFrom([...own(4), ...all], '', near)).toMatchObject({ list: 0.8, point: 0.1 })
  expect(ratiosFrom([...own(5), ...all], '', near).point).toBe(0.8)
  // A chat with no title yet is nobody's chat.
  expect(ratiosFrom([...times(3, pastList(10, 8, { chat: '', project: 'x' })), ...all], '', { chat: '', project: '' }).list).toBe(0.1)
})

test('points that a machine, an agent or another chat works through are corrected by how such points turned out', () => {
  const line = JSON.stringify({ v: 1, complete: true, estimate_min: 60, actual_min: 15, points: [{ done: true, estimate_min: 40, actual_min: 8, jobs: 0 }, { done: true, estimate_min: 10, actual_min: 8, jobs: 2 }] })
  const ratios = ratiosFrom(times(5, line))
  expect(ratios).toMatchObject({ list: 0.25, own: 0.2, run: 0.8, longest: 60 })
  expect(correctedList(40, 0, ratios)).toBe(10)
  expect(correctedList(40, 1, ratios)).toBe(32)
  expect(correctedPoint(10, true, ratios)).toBe(8)
  expect(correctedPoint(10, false, ratios)).toBe(2)
  // None marked on the list: every point's own ratio, as before.
  expect(correctedPoint(10, undefined, ratios)).toBe(10 * (ratios.point as number))
  // Claude's word on a point counts before whether a job ran in it.
  const marked = JSON.stringify({ v: 1, complete: true, estimate_min: 60, actual_min: 15, points: [{ done: true, estimate_min: 40, actual_min: 36, jobs: 0, runs: true }] })
  expect(ratiosFrom(times(5, marked))).toMatchObject({ run: 0.9, own: null })
})

test('minutes beyond the longest estimate on record are not corrected: ten jobs in other chats, 720 min, never read as 216', () => {
  const ratios = ratiosFrom(times(5, pastList(100, 30)))
  expect(correctedList(100, 0, ratios)).toBe(30)
  expect(correctedList(720, 0, ratios)).toBe(650)
  // Estimates that run short are stretched whole.
  expect(correctedList(200, 0, { ...ratios, list: 1.5 })).toBe(300)
  expect(correctedList(200, 0, { ...ratios, list: null })).toBeNull()
})

test("the estimate tool's runs marks the points, corrects the list by them and goes to the time log", async ($, on) => {
  const { clock, stored } = await countedChat($, on)
  const line = JSON.stringify({ v: 1, complete: true, estimate_min: 100, actual_min: 25, points: [{ done: true, estimate_min: 50, actual_min: 10, jobs: 0 }, { done: true, estimate_min: 50, actual_min: 45, jobs: 1 }] })
  stored.set('/home/me/.claude/progress/eta-log.jsonl', times(5, line).join('\n'))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(50)
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: [{ content: 'Render the walk', status: 'in_progress' }, { content: 'Post the round', status: 'pending' }] })
  // Half of it a render: (0.25 + 0.9) / 2 of 40 minutes, not a quarter.
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, heading: 'Walk', minutes: 40, points: [20, 20], runs: [1] }))).toContain('tell the person 23 min')
  // Sent again for a grown list, it names the open points: the render, done by then, stays a render in the log.
  const grown = (states: string[]) => ['Render the walk', 'Post the round', 'Upload the film'].map((content, i) => ({ content, status: states[i] }))
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: grown(['completed', 'in_progress', 'pending']) })
  await $.tool.call({ tool: ESTIMATE, minutes: 10, points: [0, 5, 5], runs: [3] })
  for (let i = 0; i < 2; i += 1) await $.tool.call({ tool: PLAN, advance: true })
  await clock.advance(50)
  expect(etaLines(stored).at(-1)?.points.map(p => (p as { runs?: boolean }).runs)).toEqual([true, false, true])
})

test('recent lists count more than old ones', () => {
  expect(ratiosFrom([...times(20, pastList(10, 1)), ...times(11, pastList(10, 9))]).list).toBe(0.9)
  expect(ratiosFrom([...times(11, pastList(10, 9)), ...times(20, pastList(10, 1))]).list).toBe(0.1)
})

test('old log lines read, and one whose points outgrew its estimate is left out of the list ratio', () => {
  const grown = JSON.stringify({ v: 1, complete: true, estimate_min: 2, actual_min: 17, points: [{ done: true, estimate_min: 45, actual_min: 15 }] })
  expect(ratiosFrom([...times(3, pastList(10, 3)), ...times(4, grown)]).list).toBe(0.3)
  expect(ratiosFrom([...times(2, pastList(10, 3)), ...times(4, grown)]).list).toBeNull()
  // Points side by side add up to more than their list: up to three times is no sign of growth.
  expect(ratiosFrom(times(3, JSON.stringify({ v: 1, complete: true, estimate_min: 10, actual_min: 5, points: [10, 10, 10].map(estimate_min => ({ estimate_min })) }))).list).toBe(0.5)
})

test('a list cut short after its estimate is left out of the list ratio', () => {
  const list = (estimate_min: number, points: (number | null)[]) =>
    JSON.stringify({ v: 1, complete: true, estimate_min, actual_min: 0.4, points: points.map(one => ({ estimate_min: one })) })
  // Estimated 8 minutes for three points, two of them taken off: 0.4 minutes says nothing about the 8.
  expect(ratiosFrom([...times(3, pastList(10, 3)), ...times(4, list(8, [3]))]).list).toBe(0.3)
  // Points that make up the list's estimate, or one with no estimate of its own: the list counts.
  expect(ratiosFrom(times(3, list(8, [3, 5]))).list).toBe(0.05)
  expect(ratiosFrom(times(3, list(8, [3, null]))).list).toBe(0.05)
})
