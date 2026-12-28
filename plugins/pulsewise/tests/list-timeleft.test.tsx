// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the time left of the list and of an opened point.
// Needs: helpers, hooks/list-timeleft, hooks/work-times.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { etaNote, listLeft, listRight, openPointLeft } from '../hooks/list-timeleft'
import { estimateText, leftText } from '../hooks/work-times'
import { BAND, COUNT, countedChat, drawnText, ESTIMATE, etaLines, inProject, MIN, openedBeat, pathOf, PLAN, pulseLayout, realWait, subsModel, test } from './helpers'

/** A list as the model holds it, estimated at t0: 10 min for the whole list, 6 and 4 for its points. */
const estimatedList = (t0: number) => ({
  points: [
    { name: 'Edit the pages', state: 'running', started: t0, ended: null, heldMs: 0, count: null, eta: { min: 6, at: t0, held: 0 } },
    { name: 'Report back', state: 'pending', started: null, ended: null, heldMs: 0, count: null, eta: { min: 4, at: t0, held: 0 } },
  ],
  tasks: [],
  list: { started: t0, estimateMin: 10, heldMs: 0, logged: false, eta: { min: 10, at: t0, held: 0 } },
  waitFrom: null as number | null,
})

test('the time left comes from the estimate, less the time worked and the points done, at the pace the list really goes', () => {
  const t0 = 1_800_000_000_000
  const m = estimatedList(t0)
  // 3 minutes in: 7 left by the list's estimate, and 3 + 4 by its points.
  expect(listLeft(m as never, t0 + 3 * MIN)).toBe(7 * MIN)
  expect(listRight(m as never, 30, t0 + 3 * MIN)).toBe('30% · 7 min left')
  // Point 1 finished early, at 2 of its 6 minutes: only point 2 is left, and its 4 minutes shrink to 3 at that pace.
  const early = { ...m, points: [{ ...m.points[0], state: 'done', ended: t0 + 2 * MIN }, m.points[1]] }
  expect(listLeft(early as never, t0 + 2 * MIN)).toBe(3 * MIN)
  // Finished late, at 14 minutes: point 2 is expected to take longer than its 4 too.
  const late = { ...m, points: [{ ...m.points[0], state: 'done', ended: t0 + 14 * MIN }, { ...m.points[1], state: 'running', started: t0 + 14 * MIN }] }
  expect(listLeft(late as never, t0 + 14 * MIN)).toBe(6 * MIN)
  // While Claude's turn waits on the person, the time left stands still.
  expect(listLeft({ ...m, waitFrom: t0 + 3 * MIN } as never, t0 + 20 * MIN)).toBe(7 * MIN)
  // Point 1 alone has run past the whole 10 minutes: never "over the estimate" with a point still to do. Its own rest is
  // two fifths of its 20 minutes so far, and point 2 waits at the list's pace (20 + 10 minutes over 6 + 10: 7.5).
  expect(listLeft(m as never, t0 + 20 * MIN)).toBe(15.5 * MIN)
  expect(listRight(m as never, 80, t0 + 20 * MIN)).toBe('80% · 16 min left')
  expect(etaNote(m as never, t0 + 20 * MIN)).toBe('Claude said 10 min; it is going slower')
  const renewed = { ...m, list: { ...m.list, eta: { min: 2, at: t0 + 11 * MIN, held: 0 } }, points: [{ ...m.points[0], eta: { min: 1, at: t0 + 11 * MIN, held: 0 } }, { ...m.points[1], eta: { min: 1, at: t0 + 11 * MIN, held: 0 } }] }
  expect(listRight(renewed as never, 80, t0 + 11 * MIN)).toBe('80% · 2 min left')
  // Done, or with no estimate: no time from the estimate.
  expect(listRight(m as never, 100, t0 + 3 * MIN)).toBe('100%')
  expect(listRight({ ...m, list: { ...m.list, eta: null } } as never, 30, t0 + 3 * MIN)).toBe('30%')
})

/** A list estimated at t0, with these points: their minutes (null: none given), and whether they work since t0. */
const listOf = (t0: number, min: number, points: { min: number | null; isOn?: boolean; done?: number }[]) =>
  ({
    points: points.map((p, i) => ({
      name: `Point ${i + 1}`, state: p.isOn ? 'running' : 'pending', started: p.isOn ? t0 : null, ended: null, heldMs: 0,
      count: p.done === undefined ? null : { done: p.done, total: 10, unit: 'pages' }, eta: p.min === null ? null : { min: p.min, at: t0, held: 0 },
    })),
    tasks: [], actions: [], waitFrom: null, list: { started: t0, estimateMin: min, heldMs: 0, logged: false, eta: { min, at: t0, held: 0 } },
  }) as never

test('"over the estimate" only when every open point was given nothing', () => {
  const t0 = 1_800_000_000_000
  // The last point counted to its end, past its time and still open: next to nothing left, but not over.
  const counted = listOf(t0, 5, [{ min: 5, isOn: true, done: 10 }])
  expect(listRight(counted, 95, t0 + 12 * MIN)).toBe('95% · under 1 min left')
  expect(openPointLeft(counted, 0, t0 + 12 * MIN)).toBeGreaterThan(0)
  // One given 0 and one given no minutes of its own: that one holds the list's time.
  expect(listLeft(listOf(t0, 12, [{ min: 0, isOn: true }, { min: null }]), t0)).toBe(12 * MIN)
  expect(listLeft(listOf(t0, 12, [{ min: 0, isOn: true }, { min: 0 }]), t0)).toBe('over')
})

test('with points side by side the time left never jumps as one of them runs past its time', () => {
  const t0 = 1_800_000_000_000
  const m = listOf(t0, 12, [{ min: 10, isOn: true }, { min: 4, isOn: true }, { min: 6 }])
  const step = MIN / 60
  let before = listLeft(m, t0) as number
  for (let at = step; at <= 30 * MIN; at += step) {
    const left = listLeft(m, t0 + at) as number
    expect(Math.abs(left - before)).toBeLessThan(3 * step)
    before = left
  }
})

test('the time left shows beside the % from the estimate, and moves as points finish', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 10, points: [6, 4] })
  const right = async () => {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
    const drawn = await drawnText(ui)
    await ui.unmount()
    return /Progress (\d+% · [^.]*)\./.exec(drawn)?.[1] ?? ''
  }
  expect(await right()).toMatch(/^\d+% · 10 min left$/)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'completed' }, { content: 'Report back', status: 'in_progress' }] })
  // Point 1 took no time at all: the 4 minutes of point 2 shrink with it.
  expect(await right()).toMatch(/^\d+% · 3 min left$/)
})

test("a refresh renews the time left only: the time log keeps the first estimate, and the list is not logged anew", async ($, on) => {
  const { clock, stored } = await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 10, points: [6, 4] })
  const reply = JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 3, points: [2, 1] }))
  expect(reply).toContain('Noted: 3 min still to go for the list')
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  expect(await drawnText(ui)).toMatch(/Progress \d+% · 3 min left\./)
  await ui.unmount()
  await clock.advance(50)
  expect(etaLines(stored).length).toBe(0)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'completed' }, { content: 'Report back', status: 'in_progress' }] })
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'completed' }, { content: 'Report back', status: 'completed' }] })
  await clock.advance(50)
  const lines = etaLines(stored)
  expect(lines.length).toBe(1)
  expect(lines[0]).toMatchObject({ complete: true, estimate_min: 10 })
  expect(lines[0]?.points.map(p => p.estimate_min)).toEqual([6, 4])
})

test('points added to an estimated list ask Claude for a refresh', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 10, points: [6, 4] })
  const added = JSON.stringify(await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }, { content: 'Post the pages', status: 'pending' }] }))
  expect(added).toContain('points were added to a list you estimated')
})

test('a point renamed in place in an estimated list asks for no refresh', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 10, points: [6, 4] })
  const renamed = JSON.stringify(await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report the results', status: 'pending' }] }))
  expect(renamed).not.toContain('points were added to a list you estimated')
})

test("a refresh's 0 for a point still open leaves nothing to go on it", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 10, points: [6, 4] })
  // Point 1 (in progress) nearly done, point 2 about 2 min: 2 min, not point 1's older 6 on top.
  await $.tool.call({ tool: ESTIMATE, minutes: 10, points: [0, 2] })
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  expect(await drawnText(ui)).toMatch(/Progress \d+% · 2 min left\./)
  await ui.unmount()
})

/** A list whose one point's only work is a counted job with about 45 s to go, then `items` laid out. */
const timedJobChat = async ($: Engine, on: On, own: (now: number) => Record<string, unknown> = () => ({})) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const now = Date.now()
  const job = {
    id: 'j1', name: 'Rig build', point: 'Build the rig', session: 'chat-1', host_session: 'local_x', pid: 1, heartbeat: true,
    script: 'build.py', argv: 'build.py', started: now - 30_000, updated: now, ended: null, state: 'running', message: null,
    steps: [{ name: 'Cut pieces', state: 'running', done: 40, total: 100, unit: null, weight: null, est_ms: null, started: now - 30_000, ended: null }],
    ...own(now),
  }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/jobs') ? [{ name: 'j1.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', () => ({ value: JSON.stringify(job) }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  return { clock }
}

const drawnRight = async ($: Engine) => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  return /Progress (\d+%[^.]*)\./.exec(drawn)?.[1] ?? ''
}

test("running work's real time left takes over where it can tell, and the estimate never contradicts it", async ($, on) => {
  const { clock } = await timedJobChat($, on)
  // One point, its job tells: about 45 s, though the estimate (6 s) is used up.
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the rig', status: 'in_progress' }, { content: 'Check it', status: 'completed' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Rig', minutes: 0.1, points: [0.1, 0.1] })
  await clock.advance(1100)
  expect(await drawnRight($)).toMatch(/^\d+% · (1 min|under 1 min) left$/)
  // A point not started beside it: the job's 45 s stand in for point 1's estimate, point 2 keeps its own 4 min.
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Build the rig', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, minutes: 10, points: [8, 4] })
  await clock.advance(1100)
  expect(await drawnRight($)).toMatch(/^\d+% · 5 min left$/)
})

/** A move of many files as its script reports it: packed in 6 min, checked for 6 min more (an eighth done), then a step it can't size. */
const moveJob = (now: number) => {
  const step = (name: string, state: string, done: number | null, started: number | null, ended: number | null) => ({ name, state, done, total: done === null ? null : 80_000, unit: null, weight: null, est_ms: null, started, ended })
  return { name: 'Move the files', point: '1', started: now - 12 * MIN, steps: [step('Pack', 'done', 80_000, now - 12 * MIN, now - 6 * MIN), step('Check', 'running', 10_000, now - 6 * MIN, null), step('Remove', 'pending', null, null, null)] }
}

test("one listed part done by a job of several steps: the opened beat shows the job's steps, as its track does", async ($, on) => {
  const { clock } = await timedJobChat($, on, moveJob)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Move the files', status: 'in_progress' }] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Move the files', total: 80_000, unit: 'files', min: 15 }] })
  await clock.advance(1100)
  const drawn = await openedBeat($)
  for (const words of ['Pack: done', 'Check: 10000 / 80000', 'Remove: not started']) expect(drawn).toContain(words)
  // A second part listed: the job is one part of two again.
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Move the files', total: 80_000, unit: 'files', min: 15 }, { name: 'Tell the game', total: 9, unit: 'settings', min: 2 }] })
  await clock.advance(1100)
  expect(await openedBeat($)).not.toContain('Remove: not started')
})

test("the list, the opened point and the job's track say one time left, never less than the running step still needs", async ($, on) => {
  const { clock } = await timedJobChat($, on, moveJob)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Move the files', status: 'in_progress' }] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Move the files', total: 80_000, unit: 'files', min: 6 }] })
  const read = async (minutes: number) => {
    await $.tool.call({ tool: ESTIMATE, heading: 'Move', minutes, points: [minutes], runs: [1] })
    await clock.advance(1100)
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    const drawn = await drawnText(ui)
    await ui.unmount()
    return [...(drawn + (await openedBeat($))).matchAll(/\d+% · ((?:\d+ h )?\d+ min) left/g)].map(one => one[1])
  }
  // An eighth of Check took 6 min, so it has 42 to go, whatever a short estimate or equal steps would say.
  const short = await read(6)
  expect(short.length).toBeGreaterThan(2)
  expect([...new Set(short)]).toEqual(['43 min'])
  // A long estimate holds everywhere, the track included.
  const long = await read(200)
  expect(new Set(long).size).toBe(1)
  expect(Number(/^(\d+) h/.exec(long[0] ?? '')?.[1] ?? 0)).toBeGreaterThan(0)
})

test('the time left fits beside the % in a narrow band, in the theme colours, "over the estimate" too', async ($, on) => {
  await countedChat($, on)
  for (const [each, words] of [[20, /^ · \d+ min left$/], [0, /^ · over the estimate$/]] as const) {
    await $.tool.call({ tool: ESTIMATE, heading: 'Labels', minutes: 40, points: [each, each] })
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 60 }, surface: 'desktop' })
    const drawn = await drawnText(ui)
    await ui.unmount()
    const { width, beats } = pulseLayout(drawn, 60)
    // The row over the pulse: what runs now on its left, the list's % and time left at its right end.
    const row = /<text x=\\"0\\" y=\\"15\\" font-size=\\"13\\"><tspan class=\\"t1\\" font-weight=\\"500\\">([^<]*)<\/tspan><tspan class=\\"t2\\">([^<]*)<\/tspan><\/text><text x=\\"([\d.]+)%\\"[^>]*>(.*?)<\/text>/.exec(drawn)
    const [line, end] = [(row?.[1] ?? '') + (row?.[2] ?? ''), (Number(row?.[3]) / 100) * width]
    const pct = /font-weight=\\"500\\">(\d+%)<\/tspan>/.exec(row?.[4] ?? '')?.[1] ?? ''
    // The time is drawn in the dimmer theme class (t2: light and dark each have their own fill), after the bright %.
    const after = /<tspan class=\\"t2\\">([^<]*)<\/tspan>$/.exec(row?.[4] ?? '')?.[1] ?? ''
    expect(pct).toMatch(/^\d+%$/)
    expect(after).toMatch(words)
    // What runs now ends before the % starts (about 7 px a character at 13 px), and the beats take the whole width.
    expect(line).toContain('1. Edit the pages')
    expect(line.length * 6.6).toBeLessThanOrEqual(end - (pct + after).length * 7)
    const last = beats.at(-1)
    expect(Math.round((last?.x ?? 0) + (last?.w ?? 0))).toBe(Math.round(width))
  }
})

test('a time left reads the same everywhere: under 1 min, whole minutes, then hours', () => {
  expect(leftText(20_000)).toBe('under 1 min left')
  expect(leftText(5 * 60_000 + 1)).toBe('6 min left')
  expect(leftText(65 * 60_000)).toBe('1 h 05 min left')
})

test("the time left's hover note says where it comes from, and by how much past estimates corrected Claude's", () => {
  const base = { points: [], tasks: [], waitFrom: null }
  const list = (estimateMin: number, correctedMin: number | null) => ({ ...base, list: { started: 0, estimateMin, correctedMin, heldMs: 0, logged: false, eta: { min: correctedMin ?? estimateMin, at: 0, held: 0 } } })
  expect(etaNote(list(8, 2.1) as never, 1000)).toBe('Claude said 8 min; estimates run long: 2.1 min')
  expect(etaNote(list(4, 9) as never, 1000)).toBe('Claude said 4 min; estimates run short: 9 min')
  expect(etaNote(list(6, null) as never, 1000)).toBe('From Claude’s estimate: 6 min')
  expect(etaNote(base as never, 1000)).toBe('')
  // After a refresh the note follows the refresh (eta.said / eta.min), not the first estimate the time log keeps.
  const refreshed = { ...list(8, 2.1), list: { ...list(8, 2.1).list, eta: { min: 1.3, at: 0, held: 0, said: 5 } } }
  expect(etaNote(refreshed as never, 1000)).toBe('Claude said 5 min; estimates run long: 1.3 min')
  const plainRefresh = { ...list(8, null), list: { ...list(8, null).list, eta: { min: 3, at: 0, held: 0, said: 3 } } }
  expect(etaNote(plainRefresh as never, 1000)).toBe('From Claude’s estimate: 3 min')
  // Short enough to show whole above the time left, the longest minutes included.
  expect(etaNote(list(120, 45) as never, 1000).length).toBeLessThanOrEqual(50)
})

test('an opened point past its own estimate still says how long it may go on, and "over the estimate" only when given nothing', async ($, on) => {
  const { t0, m } = subsModel([], { min: 1, at: 1_800_000_000_000, held: 0 })
  expect(openPointLeft(m, 0, t0 + 30_000)).toBe(30_000)
  // Two minutes into its one: two fifths of what it has run.
  expect(openPointLeft(m, 0, t0 + 2 * 60_000)).toBe(48_000)
  // A point with no estimate of its own still tells nothing.
  expect(openPointLeft(subsModel([]).m, 0, t0 + 2 * 60_000)).toBeNull()

  // In the band: the opened point's readout, given no time to go while the list's 10 min still run.
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Test the path', total: 4, unit: 'checks' }, { name: 'Apply the fix', total: 1, unit: 'edits' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Effort fix', minutes: 10, points: [1, 9] })
  await $.tool.call({ tool: ESTIMATE, minutes: 10, points: [0, 10] })
  await realWait(300)
  const drawn = await openedBeat($)
  expect(drawn).toMatch(/\d+% · over the estimate/)
  expect(drawn).not.toContain('under 1 min left')
})

test('an opened point not started yet shows its estimate, not time running down', async ($, on) => {
  expect(estimateText(20_000)).toBe('estimate under 1 min')
  expect(estimateText(6 * 60_000)).toBe('estimate 6 min')
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Effort fix', minutes: 10, points: [2, 8] })
  await realWait(300)
  // Point 2 never started: its readout gives its estimate; the running point 1 still counts down.
  const drawn = await openedBeat($, 'p:1')
  expect(drawn).toContain('2. Report back: not started. 0% · estimate 8 min')
  expect(drawn).not.toContain('estimate 8 min left')
})
