// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: which point a job, a command, an agent or a step joins.
// Needs: helpers, hooks/work-jobs.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import { jobToTask } from '../hooks/work-jobs'
import { agentRow, backgroundBash, BAND, COUNT, drawnText, helperJob, inProject, jobBody, PLAN, spawnOf, test } from './helpers'

test('with two points running, a background task joins the point named like it', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg7' } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Animation notes on the walk (parallel agent)', status: 'in_progress' },
      { content: 'Redo the cut-out notes', status: 'in_progress' },
      { content: 'Check every piece', status: 'pending' },
    ],
  })
  await $.tool.call({ tool: 'Bash', command: 'run notes', description: 'Animation notes on the walk', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  // The command joined point 1: its close-up shows it, and it is not repeated as a track.
  expect(await drawnText(ui)).toContain('Animation notes on the walk · ')
  expect(await drawnText(ui)).not.toContain('point 1 · running')
  await ui.unmount()
})

test('work still running when a new list is written joins the new point named like it', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ agentId: 'agent-1', model: 'test' }))
  on('agent.list', () => ({ value: [agentRow({ id: 'agent-1', description: 'Analyse the interview footage', type: 'general-purpose', status: 'running' })] }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the cut', status: 'in_progress' }, { content: 'Write the notes', status: 'pending' }] })
  await $.agent.spawn(spawnOf({ prompt: 'analyse', description: 'Analyse the interview footage', subagentType: 'general-purpose' }))
  // A rewritten list: the agent's work now has a point of its own.
  await $.tool.call({
    tool: PLAN,
    scope: 'continuation',
    items: [
      { content: 'Build the timeline', status: 'completed' },
      { content: 'Render the review', status: 'completed' },
      { content: 'Analyse the interview footage', status: 'in_progress' },
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).not.toContain('Other work')
  expect(drawn).toContain('point 3')
  await ui.unmount()
})

test("Claude's own steps move the point they name even when the list lags, and keep its real time", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Look at how folds and undo work', status: 'in_progress' },
      { content: 'Put the footer count back after the button', status: 'pending' },
      { content: 'Collapse What fills the context on open', status: 'pending' },
    ],
  })
  await clock.advance(20_000)
  // The list still says point 1, but this step is points 2 and 3's work.
  await $.tool.call({ tool: 'Bash', command: 'python3 edit.py', description: 'Size labels, footer order, What fills shut on open' })
  await clock.advance(30_000)
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Collapse What fills the context on open: Claude working')
  expect(drawn).toContain('not yet marked in progress')
  await ui.unmount()
  // The list catches up all at once at the end: the points keep the time their work really took.
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-done' })
  drawn = await drawnText(ui)
  // (The test clock moves timers, not Date.now, so durations read 0s here; the app uses real time.)
  expect(drawn).toContain('3. Collapse What fills the context on open ·')
  expect(drawn).toContain('2. Put the footer count back after the button ·')
  await ui.unmount()
})

test('reading ahead for later points starts none of them; working on one, or a point that is reading, does', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Go through the brief', status: 'in_progress' },
      { content: 'Windows app: menu and own window', status: 'pending' },
      { content: 'Read the test results', status: 'pending' },
    ],
  })
  const step = (description: string) => $.tool.call({ tool: 'Bash', command: 'cat a.txt', description })
  const drawn = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    const text = await drawnText(ui)
    await ui.unmount()
    return text
  }
  await step("Read the Windows app's phone menu and its window")
  expect(await drawn()).not.toContain('not yet marked in progress')
  await step('Read the test results of last night')
  expect(await drawn()).toContain('Read the test results: Claude working')
  await step('Write the Windows menu and its window')
  expect(await drawn()).toContain('Windows app: menu and own window: Claude working')
})

/** The render list: point 2 running, point 3 named for the range the job renders. */
const RENDER_LIST = [
  { content: 'Set up the scene', status: 'completed' },
  { content: 'Test render and check', status: 'in_progress' },
  { content: 'Render A17–A30 and check', status: 'pending' },
]

/** The render job the late-tick tests file: "Render A17–A30". */
const renderJob = (on: On, id: string, started: () => number) => helperJob(on, { id, name: 'Render A17–A30', started }).job

/** A real moment between a job's start and the tick: the tick comes after the start, as it does in the app. */
const aMomentLater = () => {
  const until = Date.now() + 3
  while (Date.now() < until);
}

test('a job started a second before the list ticks over to its point moves there, and the point before reads done', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  let at = 0
  const job = renderJob(on, 'j-late', () => at)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: RENDER_LIST })
  // Point 3's job starts while point 2 is still the running one, and the bar files it there…
  at = Date.now()
  job.written = true
  await clock.advance(1100)
  // …then the list ticks over to point 3 a moment later.
  aMomentLater()
  await $.tool.call({ tool: PLAN, advance: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Test render and check: done')
  expect(drawn).toContain('Render A17–A30 and check: Render A17–A30 · 4 / 14')
  await ui.press({ key: 'open-p:1' })
  // Point 2 is full, not held near 95 % by a job that isn't its own.
  expect(await drawnText(ui)).toContain('Test render and check 100%')
  await ui.unmount()
})

test('a job started well before the list ticks over stays under the point it started in', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const job = renderJob(on, 'j-early', () => Date.now() - 30_000)
  job.written = true
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: RENDER_LIST })
  await clock.advance(1100)
  // The list ticks over 30 s after the job started: it is point 2's own job, still running.
  await $.tool.call({ tool: PLAN, advance: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Test render and check: Render A17–A30 · 4 / 14')
  expect(drawn).not.toContain('Render A17–A30 and check: Render A17–A30')
  await ui.unmount()
})

test('a helper job the bar first reads after the late tick joins the point it was started for', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  let at = 0
  const job = renderJob(on, 'j-unseen', () => at)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: RENDER_LIST })
  at = Date.now()
  aMomentLater()
  await $.tool.call({ tool: PLAN, advance: true })
  // Only now does the bar read the job's file: it started while point 2 still ran, a moment before the tick.
  job.written = true
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Test render and check: done')
  expect(drawn).toContain('Render A17–A30 and check: Render A17–A30 · 4 / 14')
  await ui.unmount()
})

test('a background command started just before the tick moves too, when its name fits the new point as well', async ($, on) => {
  inProject(on)
  backgroundBash(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Set up the scene', status: 'completed' },
      { content: 'Test render and check', status: 'in_progress' },
      { content: 'Render the rest and check', status: 'pending' },
    ],
  })
  // "Render A17–A30" fits both points by one word, so at its start it goes to the running point 2…
  await $.tool.call({ tool: 'Bash', command: 'python3 render.py --from A17 --to A30', description: 'Render A17–A30', run_in_background: true })
  // …and the list ticks over to point 3 a moment later.
  await $.tool.call({ tool: PLAN, advance: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Test render and check: done')
  expect(drawn).toContain('Render the rest and check: Render A17–A30 · running')
  await ui.unmount()
})

test('a job joins a point by a range or code written with any dash, and one shared word only joins a running point', async ($, on) => {
  inProject(on)
  backgroundBash(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // Started before any list, so they run as other work until a list names them.
  await $.tool.call({ tool: 'Bash', command: 'python3 render.py', description: 'Render A17–A30', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 export.py', description: 'Export r18', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 bg.py', description: 'Render the backgrounds', run_in_background: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Render and grade the sky', status: 'in_progress' },
      { content: 'Test render A17-A30', status: 'pending' },
      { content: 'Check frames r18', status: 'pending' },
      { content: 'Render the intro', status: 'pending' },
    ],
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  // The en dash in the job and the hyphen in the point name are the same range.
  expect(drawn).toContain('Test render A17-A30: Render A17–A30 · running')
  // One shared code is enough.
  expect(drawn).toContain('Check frames r18: Export r18 · running')
  // "render" alone joins the running point, not the first waiting point with "render" in its name.
  expect(drawn).toContain('Render and grade the sky: Render the backgrounds · running')
  expect(drawn).toContain('Render the intro: not started')
  await ui.unmount()
})

test('one shared word in a step does not start a waiting point; two words do', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Look at the layout', status: 'in_progress' },
      { content: 'Put the footer count back', status: 'pending' },
      { content: 'Collapse what fills the panel', status: 'pending' },
    ],
  })
  await $.tool.call({ tool: 'Bash', command: 'grep -n footer app.tsx', description: 'Check footer' })
  await $.tool.call({ tool: 'Bash', command: 'python3 edit.py', description: 'Collapse the fills' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Put the footer count back: not started')
  expect(drawn).toContain('Collapse what fills the panel: Claude working')
  await ui.unmount()
})

test('a point not started marked as having no count draws no background work to it: that work joins the point in progress', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg9' } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Read the notes', status: 'in_progress' },
      { content: 'Trace the crash', status: 'pending' },
      { content: 'Retest the page', status: 'pending' },
    ],
  })
  await $.tool.call({ tool: COUNT, point: 2, none: true, why: 'cause not found yet' })
  await $.tool.call({ tool: 'Bash', command: 'build', description: 'Bundle the scripts', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Read the notes: Bundle the scripts')
  expect(drawn).not.toContain('Trace the crash: Bundle the scripts')
  expect(drawn).not.toContain('point 2 · running')
  await ui.unmount()
})

test('background work started right after Claude counts a point joins that point, not just the last one running', async ($, on) => {
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ agentId: 'agent-r', model: 'test' }))
  on('agent.list', () => ({ value: [agentRow({ id: 'agent-r', description: 'Look over the edits', type: 'general-purpose', status: 'running' })] }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Apply the picks', status: 'in_progress' }, { content: 'Full retest', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
  await $.tool.call({ tool: COUNT, point: 1, done: 1, total: 3, unit: 'picks' })
  await $.agent.spawn(spawnOf({ prompt: 'review', description: 'Look over the edits', subagentType: 'general-purpose' }))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Apply the picks: Agent (Test): Look over the edits')
  expect(drawn).not.toContain('Full retest: Agent: Look over the edits')
  await ui.unmount()
})

test('an agent from an earlier list joins the not-yet-started point that shares a word with it, not a catch-all beat', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ agentId: 'agent-1', model: 'test' }))
  on('agent.list', () => ({ value: [agentRow({ id: 'agent-1', description: 'Library title match', type: 'general-purpose', status: 'running' })] }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Look at the apps', status: 'in_progress' }] })
  await $.agent.spawn(spawnOf({ prompt: 'match', description: 'Library title match', subagentType: 'general-purpose' }))
  // A new list, whose library point is not started yet: one shared word ("library") is enough to file the agent there.
  await $.tool.call({
    tool: PLAN,
    scope: 'new_task',
    items: [
      { content: 'Read the checklist notes', status: 'completed' },
      { content: 'Fix the remote keys', status: 'in_progress' },
      { content: 'Fix Home in Library, play on', status: 'pending' },
      { content: 'Update, test, install', status: 'pending' },
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).not.toContain('Other work')
  expect(drawn).toContain('point 3')
  await ui.unmount()
})

test('work started early goes to the point that names its kind, and Claude is told to start that point', () => {
  const t0 = 1_800_000_000_000
  const point = (name: string, state: string) => ({ name, state, started: state === 'running' ? t0 - 60_000 : null, ended: null, count: null })
  const m = {
    points: [point('Build screens B1-B8', 'running'), point('Test, freeze and install t17', 'pending')],
    tasks: [] as unknown[],
    actions: [],
    log: [],
    side: [],
    finishedAt: null,
    phase: 'idle',
    phaseAt: null,
    turn: 0,
    listTurn: -1,
    closedJobs: {},
    notes: [] as string[],
  }
  // Tests run early, while the build point runs: they belong to the test point all the same.
  const tests = jobToTask(m as never, jobBody({ id: 'j-tests', name: 'Extension test suites', started: t0, updated: t0 }) as never)
  expect(tests.point).toBe(1)
  expect(m.notes.join('\n')).toContain('mark point 2 in progress now')
  // Work of no named kind stays on the running point, with no note.
  m.notes = []
  const other = jobToTask(m as never, jobBody({ id: 'j-b3', name: 'Screen B3 layout', started: t0, updated: t0 }) as never)
  expect(other.point).toBe(0)
  expect(m.notes).toEqual([])
})
