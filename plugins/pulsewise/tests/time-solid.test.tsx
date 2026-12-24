// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: which time left counts: a measured one stands in for Claude's estimate, a rough one never does.
// Needs: helpers, hooks/band-segments, hooks/list-timeleft, hooks/work-jobs, hooks/work-times.
// Gives: nothing; run with the whole folder (claude plugin test)

import { expect, mock } from 'claude-code/testing'

import { stepSegs } from '../hooks/band-segments'
import { etaNote, listLeft, openPointLeft } from '../hooks/list-timeleft'
import { jobToTask } from '../hooks/work-jobs'
import { taskLeft, taskLeftAt } from '../hooks/work-times'
import { ESTIMATE, inProject, jobBody, jobFolder, MIN, PLAN, test } from './helpers'

const T0 = 1_800_000_000_000
const at = (minutes: number) => T0 + minutes * MIN

/** A step as the helper writes it, its times in minutes from the job's start. */
const step = (name: string, state: string, from: number | null, to: number | null, count: [number, number, string] | null = null, extra: Record<string, unknown> = {}) => ({
  name, state, done: count?.[0] ?? null, total: count?.[1] ?? null, unit: count?.[2] ?? null, weight: null, est_ms: null, spent_ms: 0,
  started: from === null ? null : at(from), ended: to === null ? null : at(to), ...extra,
})

/** A list of `open` points begun at T0, `estimate` minutes given at `given`, whose first point has the job of `steps`. */
const listWith = (steps: Record<string, unknown>[], o: { open?: number; estimate?: number; given?: number } = {}) => {
  const { open = 1, estimate, given = 0 } = o
  const m = {
    points: Array.from({ length: open }, (_, i) => ({ name: i ? 'Post the round' : 'Neck', state: i ? 'pending' : 'running', started: i ? null : T0, ended: null, heldMs: 0, count: null })),
    tasks: [] as { point: number }[], actions: [], log: [], side: [], finishedAt: null, phase: 'idle', phaseAt: null, turn: 0, listTurn: -1, closedJobs: {}, waitFrom: null,
    list: { started: T0, heldMs: 0, logged: false, ...(estimate ? { estimateMin: estimate, eta: { min: estimate, at: at(given), held: 0 } } : {}) },
  }
  const job = jobToTask(m as never, jobBody({ id: 'j-neck', name: 'Neck', started: T0, updated: T0, steps }) as never)
  m.tasks.push(Object.assign(job, { point: 0 }) as never)
  return { m: m as never, job: job as never }
}
const minutesOf = (left: number | 'over' | null) => (typeof left === 'number' ? left / MIN : left)

/** The job of 24 December as its file reads (progress_steps_test.py gives the same times), at 39 and at 41.1 minutes. */
const real = (done: number) => [
  step('The turn, one neck', 'done', 0, 10.2),
  step('Own hand', 'done', 10.2, 23.4, [3, 3, 'drawings']),
  step('Notes', 'done', 23.4, 38.2, [3, 3, 'notes']),
  step('Close up', 'running', 38.2, null, [done, 45, 'drawings']),
]

test('the real job at 39 minutes: no time on the job, and the 25 minutes just given stand', () => {
  const { m, job } = listWith(real(0), { estimate: 25, given: 39 })
  expect(taskLeftAt(job, at(39))).toBeNull()
  expect(minutesOf(listLeft(m, at(39)))).toBe(25)
  expect(etaNote(m, at(39))).toContain('From Claude’s estimate')
})

test("the real job at 41.1 minutes: about 10 minutes by its last step's own pace, on the list too unless a point is still to come", () => {
  const alone = listWith(real(10), { estimate: 25, given: 39 })
  expect(Math.abs((taskLeftAt(alone.job, at(41.1)) as number) / MIN - 10.15)).toBeLessThan(0.1)
  expect(Math.abs((minutesOf(listLeft(alone.m, at(41.1))) as number) - 10.15)).toBeLessThan(0.1)
  const more = listWith(real(10), { open: 2, estimate: 25, given: 39 })
  expect(Math.abs((minutesOf(listLeft(more.m, at(41.1))) as number) - 22.9)).toBeLessThan(0.1)
})

test('drawings, then notes, then stills with a count each: one never times another, and the estimate stands', () => {
  const steps = [step('Draw', 'done', 0, 5, [3, 3, 'drawings']), step('Notes', 'done', 5, 25, [3, 3, 'notes']), step('Look', 'running', 25, null, [0, 45, 'stills'])]
  const { m, job } = listWith(steps, { estimate: 12, given: 25 })
  expect(taskLeftAt(job, at(26))).toBeNull()
  expect(minutesOf(listLeft(m, at(26)))).toBe(11)
})

test('a rough time shows on the job, stands in where there is no estimate, and never replaces or raises one', () => {
  // The same unit all through, nothing sized: 6 items took 25 minutes, 45 to go.
  const steps = [step('Draw', 'done', 0, 5, [3, 3, 'stills']), step('Redraw', 'done', 5, 25, [3, 3, 'stills']), step('Look', 'running', 25, null, [0, 45, 'stills'])]
  const free = listWith(steps)
  expect(taskLeft(free.job, at(26))?.isSolid).toBe(false)
  expect(minutesOf(listLeft(free.m, at(26)))).toBeGreaterThan(100)
  for (const open of [1, 2]) expect(minutesOf(listLeft(listWith(steps, { open, estimate: 12, given: 25 }).m, at(26)))).toBe(11)
  // An opened point with its own estimate keeps it too.
  const { m } = listWith(steps, { estimate: 12, given: 25 })
  Object.assign((m as { points: object[] }).points[0]!, { eta: { min: 12, at: at(25), held: 0 } })
  expect(minutesOf(openPointLeft(m, 0, at(26)))).toBe(11)
})

test('a render that has measured 3 hours left still beats a shorter estimate, with other points open too', () => {
  const render = [step('Render', 'running', 0, null, [10, 100, 'frames'])]
  for (const open of [1, 2]) {
    const { m, job } = listWith(render, { open, estimate: 25, given: 19 })
    expect(taskLeft(job, at(20))).toEqual({ ms: 180 * MIN, isSolid: true })
    expect(minutesOf(listLeft(m, at(20)))).toBe(180)
    expect(etaNote(m, at(20))).toContain('not the estimate')
  }
})

test("steps ahead sized by a past run or a weight still tell, after the running step's own pace as well", () => {
  // Every step still to do sized: as before, the job's time stretched by its weights (6 of 12 done in 6 minutes).
  const weighed = listWith([step('Encode', 'done', 0, 6, null, { weight: 6 }), step('Trim', 'running', 6, null, null, { weight: 4 }), step('Stills', 'pending', null, null, null, { weight: 2 })])
  expect(taskLeft(weighed.job, at(6))).toEqual({ ms: 6 * MIN, isSolid: true })
  const known = listWith([step('Encode', 'done', 0, 6, null, { est_ms: 6 * MIN }), step('Trim', 'running', 6, null, null, { est_ms: 6 * MIN })])
  expect(taskLeft(known.job, at(6))).toEqual({ ms: 6 * MIN, isSolid: true })
  // The running step has no size but counts (2 minutes for half), and the one after it took 3 minutes last time.
  const mixed = listWith([step('Draw', 'done', 0, 30), step('Trim', 'running', 30, null, [5, 10, 'clips']), step('Stills', 'pending', null, null, null, { est_ms: 3 * MIN })])
  expect(taskLeft(mixed.job, at(32))).toEqual({ ms: 5 * MIN, isSolid: true })
})

test("a step started again shows its two stretches' time, without the gap, and its row counts from the new start", () => {
  const { job } = listWith([step('Draw', 'done', 10, 13, null, { spent_ms: 4 * MIN }), step('Check', 'running', 20, null, null, { spent_ms: 6 * MIN })])
  const segs = stepSegs(job, at(21))
  expect(segs.map(s => s.status)).toEqual(['done · 7m 00s', 'working 1m 00s'])
  // A file from an older helper has no such field: its times read as they are.
  const { spent_ms: _, ...old } = step('Draw', 'done', 10, 13)
  expect(stepSegs(listWith([old, step('Check', 'running', 13, null)]).job, at(14))[0]?.status).toBe('done · 3m 00s')
})

test("the estimate's reply names the figure the bar shows: a job that measures longer, by its name, else the estimate", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  const now = Date.now()
  // 10 of 100 frames in 20 minutes: 3 hours to go.
  files.set('j-r', { mtime: 1, body: () => jobBody({ id: 'j-r', name: 'Walk render', point: 'Render the walk', started: now - 20 * MIN,
    steps: [{ name: 'Walk render', state: 'running', done: 10, total: 100, unit: 'frames', weight: null, est_ms: null, started: now - 20 * MIN, ended: null }] }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the walk', status: 'in_progress' }, { content: 'Post the round', status: 'pending' }] })
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, heading: 'Walk', minutes: 25 }))).toContain('tell the person 25 min, the figure the bar shows')
  await clock.advance(1100)
  const reply = JSON.stringify(await $.tool.call({ tool: ESTIMATE, minutes: 25 }))
  expect(reply).toMatch(/the bar shows 3 h 0[01] min left \(job \\"Walk render\\" goes by its own count\): tell the person that figure/)
  expect(reply).not.toContain('tell the person 25 min')
})
