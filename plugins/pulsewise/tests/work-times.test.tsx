// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: a job's time left and its steps' sizes.
// Needs: helpers, hooks/band-segments, hooks/work-jobs, hooks/work-times.
// Gives: nothing; run with the whole folder (claude plugin test)

import { expect, mock } from 'claude-code/testing'

import { stepSegs } from '../hooks/band-segments'
import { jobToTask } from '../hooks/work-jobs'
import { taskLeftAt } from '../hooks/work-times'
import { BAND, drawnText, inProject, jobBody, jobFolder, MIN, pathOf, PLAN, test } from './helpers'

test('a counted job shows its time left on its bar and, when all the work left can tell, beside the main %', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const now = Date.now()
  // 40 of 100 done in its first 30 s: about 45 s to go. It names the point it belongs to.
  const job = {
    id: 'j1', name: 'Rig build', point: 'Build the rig', session: 'chat-1', host_session: 'local_x', pid: 1, heartbeat: true,
    script: 'build.py', argv: 'build.py', started: now - 30_000, updated: now, ended: null, state: 'running', message: null,
    steps: [{ name: 'Cut pieces', state: 'running', done: 40, total: 100, unit: null, weight: null, est_ms: null, started: now - 30_000, ended: null }],
  }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/jobs') ? [{ name: 'j1.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', () => ({ value: JSON.stringify(job) }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // One point, whose only work is the counted job: the main bar can tell too.
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the rig', status: 'in_progress' }] })
  await clock.advance(1100)
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toMatch(/Rig build: 40% · under 1 min left/)
  expect(drawn).toMatch(/Progress \d+% · under 1 min left\./)
  await ui.unmount()

  // With a point not started yet, the whole bar cannot tell: only its % shows, the job bar keeps its estimate.
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Build the rig', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toMatch(/Progress \d+%\. /)
  expect(drawn).toMatch(/Rig build: 40% · under 1 min left/)
  await ui.unmount()
})

test('points are sized by real and expected time: a reused name keeps no old times, an answer is short, a build long', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // A first list, finished; its last point ran for ten minutes.
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Find the files', status: 'in_progress' }, { content: 'Answer the questions', status: 'pending' }] })
  await clock.advance(30_000)
  await $.tool.call({ tool: PLAN, advance: true })
  await clock.advance(600_000)
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })

  // A new list reuses that last name: it starts fresh, and is expected to be short; a build is expected to be long.
  await $.tool.call({
    tool: PLAN,
    scope: 'continuation',
    items: [{ content: 'Check the notes', status: 'in_progress' }, { content: 'Build the panel', status: 'pending' }, { content: 'Answer the questions', status: 'pending' }],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  /** The drawn width of the main bar's segment n, in % of the picture. */
  const widthOf = (n: number) => Number(drawn.match(new RegExp(`<rect id=\\\\"m${n}\\\\" x=\\\\"[\\d.]+%\\\\" y=\\\\"1\\\\" width=\\\\"([\\d.]+)%`))?.[1] ?? NaN)
  const check = widthOf(0)
  const build = widthOf(1)
  const answer = widthOf(2)
  expect(build).toBeGreaterThan(answer * 3)
  // A check is quick too: the two quick points get the same room, the build most of the bar.
  // Both quick: the same width, give or take the 4 px steps edges move in.
  expect(Math.abs(check - answer)).toBeLessThan(1)
  expect(answer).toBeLessThan(20)
  await ui.unmount()
})

test('a step names what its numbers count: "14 / 16 tests"', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const now = Date.now()
  const step = (name: string, state: string, done: number | null, total: number | null, unit: string | null) => ({ name, state, done, total, unit, weight: null, est_ms: null, started: now, ended: null })
  files.set('j-t', { mtime: 1, body: () => jobBody({ id: 'j-t', name: 'Retest the site', steps: [step('Build', 'done', null, null, null), step('Tests', 'running', 14, 16, 'tests')] }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Tests · 14 / 16 tests')
  await ui.unmount()
})

/** A job made from a helper file's steps, `minutes` after it started, and that moment. */
const unevenJob = (steps: Record<string, unknown>[]) => {
  const m = { points: [], tasks: [] as unknown[], actions: [], log: [], side: [], finishedAt: null, phase: 'idle', phaseAt: null, turn: 0, listTurn: -1, closedJobs: {} }
  return jobToTask(m as never, jobBody({ id: 'j-uneven', name: 'Build the board', started: T0, updated: T0, steps }) as never)
}
const T0 = 1_800_000_000_000

/** A step as the helper writes it; `extra` over it (a file from an older helper leaves out weight and est_ms). */
const stepOf = (name: string, state: string, from: number | null, to: number | null, extra: Record<string, unknown> = {}) => ({
  name, state, done: null, total: null, unit: null, weight: null, est_ms: null, started: from, ended: to, ...extra,
})
// The board job seen on the Mac: eight steps, three of them re-encoding 12, 5 and 9 videos, five quick stills; its
// first step took 11 minutes.
const BOARD = ['Scene', 'Puppet test', 'Walk tests', 'Women', 'Namboothiris', 'Sheet B', 'Ezhava', 'Warrior']
const boardSteps = (size: (i: number) => Record<string, unknown>) =>
  BOARD.map((name, i) => stepOf(name, i === 0 ? 'done' : i === 1 ? 'running' : 'pending', i === 0 ? T0 : i === 1 ? T0 + 11 * MIN : null, i === 0 ? T0 + 11 * MIN : null, size(i)))

test("a job whose steps carry weights from the shell tells its time left by them: about 15 minutes, not 77", () => {
  const weights = [12, 5, 9, 0.3, 0.3, 0.3, 0.3, 0.3]
  const job = unevenJob(boardSteps(i => ({ weight: weights[i] })))
  const now = T0 + 11 * MIN + 10_000
  const left = taskLeftAt(job as never, now)
  expect(typeof left).toBe('number')
  expect(left as number).toBeGreaterThan(13 * MIN)
  expect(left as number).toBeLessThan(20 * MIN)
  // A step ahead is drawn as long as its weight at the pace the finished step kept (Walk tests: 9/12 of 11 minutes),
  // not as its weight times the average step.
  const segs = stepSegs(job as never, now)
  expect(segs[2]!.weight).toBeGreaterThan(7 * MIN)
  expect(segs[2]!.weight).toBeLessThan(9 * MIN)
  expect(segs[4]!.weight).toBeLessThan(MIN)
})

test('a job whose steps have their items from the start is weighed by them', () => {
  const items = [12, 5, 9, 1, 1, 1, 1, 1]
  const job = unevenJob(boardSteps(i => ({ total: items[i], done: i === 0 ? 12 : null, unit: 'videos' })))
  const left = taskLeftAt(job as never, T0 + 11 * MIN + 10_000)
  // 19 of 31 items to go at 11 minutes for 12: about 18 minutes; as eight equal shares it would be 77.
  expect(left as number).toBeGreaterThan(15 * MIN)
  expect(left as number).toBeLessThan(20 * MIN)
})

test('a step name with a colon in it, and a file from an older helper with no weights, still tell a time left', () => {
  const steps = [
    stepOf('Sheet: B', 'done', T0, T0 + MIN),
    stepOf('Ratio 16:9 frames', 'running', T0 + MIN, null),
    stepOf('Tidy', 'pending', null, null),
  ].map(s => Object.fromEntries(Object.entries(s).filter(([key]) => key !== 'weight' && key !== 'est_ms')))
  const job = unevenJob(steps)
  expect(job.steps.map(s => s.name)).toEqual(['Sheet: B', 'Ratio 16:9 frames', 'Tidy'])
  const left = taskLeftAt(job as never, T0 + MIN + 10_000)
  expect(Number.isFinite(left)).toBe(true)
  expect(left as number).toBeGreaterThan(MIN)
  expect(left as number).toBeLessThan(3 * MIN)
})

test('steps with no sizes that ran very unevenly: the time left goes by the time per item, else none (only the %)', async ($, on) => {
  // Counted: 20 items took 10 minutes, a quick step 1 minute, then 2 of 4 items in a minute; 2 + 4 items to go.
  const counted = unevenJob([
    stepOf('Encode', 'done', T0, T0 + 10 * MIN, { done: 20, total: 20 }),
    stepOf('Stills', 'done', T0 + 10 * MIN, T0 + 11 * MIN),
    stepOf('Trims', 'running', T0 + 11 * MIN, null, { done: 2, total: 4 }),
    stepOf('Masters', 'pending', null, null, { total: 4 }),
  ])
  const left = taskLeftAt(counted as never, T0 + 12 * MIN)
  expect(left as number).toBeGreaterThan(2.5 * MIN)
  expect(left as number).toBeLessThan(3.5 * MIN)
  // Not counted: a precise time would only repeat the slow step, and a count of steps says nothing of time: no time left.
  const plain = unevenJob([
    stepOf('Encode', 'done', T0, T0 + 10 * MIN),
    stepOf('Stills', 'done', T0 + 10 * MIN, T0 + 11 * MIN),
    stepOf('Sheet A', 'running', T0 + 11 * MIN, null),
    ...['Sheet B', 'Sheet C', 'Sheet D'].map(name => stepOf(name, 'pending', null, null)),
  ])
  expect(taskLeftAt(plain as never, T0 + 11.5 * MIN)).toBeNull()
  // Evenly run steps keep the plain time left.
  const even = unevenJob([
    stepOf('One', 'done', T0, T0 + 2 * MIN),
    stepOf('Two', 'done', T0 + 2 * MIN, T0 + 4 * MIN),
    stepOf('Three', 'running', T0 + 4 * MIN, null),
    stepOf('Four', 'pending', null, null),
  ])
  expect(typeof taskLeftAt(even as never, T0 + 5 * MIN)).toBe('number')
  // On the bar: the job's line says it.
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  const now = Date.now()
  const shift = (s: Record<string, unknown>) => ({ ...s, started: s.started == null ? null : (s.started as number) - T0 - 11.5 * MIN + now, ended: s.ended == null ? null : (s.ended as number) - T0 - 11.5 * MIN + now })
  files.set('j-uneven', { mtime: 1, body: () => jobBody({ id: 'j-uneven', name: 'Build the board', started: now - 11.5 * MIN, updated: now, steps: plain.steps.map(s => shift({ ...s, est_ms: null })) }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the board', status: 'in_progress' }] })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Steps say nothing of time: the row shows its % alone, no "about 4 steps left".
  expect(await drawnText(ui)).not.toContain('steps left')
  await ui.unmount()
})

test('one quick step then a long one, nothing sizing them: no time left from that one step (only the %)', () => {
  // Six steps with no sizes: backups took 43 s, the next has run 7.5 minutes. One step in six done 8 minutes in would
  // read 40 minutes left; the running step has overrun the finished one, so there is no time left to tell.
  const names = ['Backups', 'Build', 'Tests', 'Clean-up', 'Install', 'Notes']
  const at = T0 + 43_000 + 7.5 * MIN
  const steps = (extra: (i: number) => Record<string, unknown>) => names.map((name, i) =>
    stepOf(name, i === 0 ? 'done' : i === 1 ? 'running' : 'pending', i === 0 ? T0 : i === 1 ? T0 + 43_000 : null, i === 0 ? T0 + 43_000 : null, extra(i)))
  expect(taskLeftAt(unevenJob(steps(() => ({}))) as never, at)).toBeNull()
  // Sized steps keep their time left.
  const sized = taskLeftAt(unevenJob(steps(i => ({ weight: i === 1 ? 10 : 1 }))) as never, at)
  expect(typeof sized).toBe('number')
  // Even steps still stretch: one 2-minute step done, the next 1 minute in.
  const even = unevenJob(names.map((name, i) =>
    stepOf(name, i === 0 ? 'done' : i === 1 ? 'running' : 'pending', i === 0 ? T0 : i === 1 ? T0 + 2 * MIN : null, i === 0 ? T0 + 2 * MIN : null)))
  const left = taskLeftAt(even as never, T0 + 3 * MIN)
  expect(left as number).toBeGreaterThan(5 * MIN)
  expect(left as number).toBeLessThan(16 * MIN)
})
