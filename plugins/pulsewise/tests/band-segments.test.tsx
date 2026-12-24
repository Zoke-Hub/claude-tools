// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the pulse's beats and an opened beat's parts: how full, how wide, which moves, which label shows.
// Needs: helpers, hooks/band-segments, hooks/points.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { pointFill } from '../hooks/band-segments'
import { pointWeight } from '../hooks/points'
import { BAND, beatPct, COUNT, countedChat, drawnText, ESTIMATE, inProject, jobBody, jobFolder, notification, openedBeat, PLAN, pulseLayout, test } from './helpers'

test('points can finish out of order: 3 done while 2 still runs', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Find where the new rules were written', status: 'completed' },
      { content: 'Move style points to project memory', status: 'in_progress' },
      { content: 'Reword the general rule', status: 'pending' },
    ],
  })
  // Point 3 starts beside point 2 and is ticked before it.
  await $.tool.call({ tool: PLAN, start: 3 })
  await $.tool.call({ tool: PLAN, done: [3] })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:2' })
  expect(await drawnText(ui)).toContain('Claude: done')
  await ui.press({ key: 'open-p:1' })
  expect(await drawnText(ui)).toContain('Claude: working')
  await ui.unmount()

  // Advancing now ends point 2 and starts nothing (no point is left pending).
  await $.tool.call({ tool: PLAN, advance: true })
  const after = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(after)).toContain('100%')
  await after.unmount()
})

test('a point whose background jobs are done is not drawn full while Claude\'s own part is still open', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Load it in a fresh session', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'claude -p hi', description: 'Load it in a fresh session', run_in_background: true })
  await $.session.append(notification('bg1'))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  // The first segment's track and the window its part fill is seen through: the window must stop short of the track's end.
  const track = drawn.match(/<rect id=\\"m0\\" x=\\"[\d.]+%\\" y=\\"[\d.]+\\" width=\\"([\d.]+)%/)
  const fill = drawn.match(/<svg x=\\"[\d.]+%\\" y=\\"[\d.]+\\" width=\\"([\d.]+)%\\" height=\\"\d+\\"><rect class=\\"run\\"/)
  expect(fill).not.toBeNull()
  expect(track).not.toBeNull()
  expect(Number(fill?.[1] ?? 0)).toBeLessThan(Number(track?.[1]))
  await ui.unmount()
})

test('two background jobs get a bar each; a finished one says done while the other keeps going', async ($, on) => {
  inProject(on)
  let next = 0
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg${++next}` } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Images and video', status: 'in_progress' }, { content: 'Review', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'cut pieces', description: 'Cut out the pieces', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'render', description: 'Render the animation round', run_in_background: true })

  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Cut out the pieces: ')
  expect(drawn).toContain('Render the animation round: ')
  await ui.unmount()

  await $.session.append(notification('bg1'))
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Cut out the pieces: done')
  expect(drawn).toContain('Render the animation round: ')
  expect(drawn).not.toContain('Render the animation round: done')
  await ui.unmount()
})

test('a counted point with no jobs fills by its count alone; a waiting point is laid out still, and moves once a piece of it is done', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, done: 3, total: 4, unit: 'files' })
  // Laid out ahead, nothing done: still not started.
  await $.tool.call({ tool: COUNT, point: 2, done: 0, total: 2, unit: 'notes' })
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Edit the pages: Claude · 3 / 4 files')
  expect(drawn).not.toContain('not yet marked in progress')
  // Its size shows beside "not started".
  expect(drawn).toContain('not started · 0 / 2 notes')
  await ui.unmount()
  // A piece of it done before the list marks it: under way.
  await $.tool.call({ tool: COUNT, point: 2, done: 1, total: 2, unit: 'notes' })
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Claude · 1 / 2 notes · not yet marked in progress')
  await ui.unmount()
})

test('two pieces of work outside the list are two beats, each by its own name, never "Other work"', async ($, on) => {
  inProject(on)
  let n = 0
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg-${++n}` } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 crunch.py', description: 'Crunch the numbers', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 sweep.py', description: 'Sweep the cache', run_in_background: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Write the notes', status: 'in_progress' }, { content: 'Send them', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Crunch the numbers')
  expect(drawn).toContain('Sweep the cache')
  expect(drawn).not.toContain('Other work')
  await ui.unmount()
})

test('one piece of work outside the list names its own beat', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-crunch' } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // Started before any list, and named like none of its points.
  await $.tool.call({ tool: 'Bash', command: 'python3 crunch.py', description: 'Crunch the numbers', run_in_background: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Write the notes', status: 'in_progress' }, { content: 'Send them', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Crunch the numbers')
  expect(drawn).not.toContain('Other work')
  await ui.unmount()
})

/**
 * Point 1 handed whole to a background job of five steps (Read code, Orphan test, Units and legs, Naming and repair,
 * Checks), on its fourth; point 2 still to come.
 */
const handedChat = async ($: Engine, on: On) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Fix the chunk store', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  const t0 = Date.now() - 10 * 60_000
  const step = (name: string, state: string, started: number | null, ended: number | null) => ({ name, state, done: null, total: null, unit: null, weight: null, est_ms: null, started, ended })
  const steps = [
    step('Read code', 'done', t0, t0 + 120_000),
    step('Orphan test', 'done', t0 + 120_000, t0 + 240_000),
    step('Units and legs', 'done', t0 + 240_000, t0 + 420_000),
    step('Naming and repair', 'running', t0 + 420_000, null),
    step('Checks', 'pending', null, null),
  ]
  files.set('j-store', { mtime: 1, body: () => jobBody({ id: 'j-store', name: 'Store fixes', point: '1', started: t0, steps }) })
  await clock.advance(1100)
  return { clock }
}

test("a count that never moved stands aside while Claude's turn waits on the point's background job", async ($, on) => {
  const { clock } = await handedChat($, on)
  // Claude counts the handed-over point and never moves it, then its turn ends to wait on the job.
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 3, unit: 'parts' })
  await clock.advance(5 * 60_000)
  await $.turn.complete({ answer: '', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await clock.advance(13 * 60_000)
  const drawn = await openedBeat($)
  // No grey Claude block stuck at 0 beside the job's steps, and the beat reads as the job goes (on its 4th step of 5).
  expect(drawn).toContain('Naming and repair')
  expect(drawn).not.toContain('waiting on its background work')
  expect(beatPct(drawn, 'Fix the chunk store')).toBeGreaterThanOrEqual(55)
})

test("a count whose total is the steps of the point's one stepped job stands aside; another count still shows", async ($, on) => {
  await handedChat($, on)
  // Claude counts the job's own five steps: the same work twice, so only the job's steps make the beat.
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 5, unit: 'steps' })
  let drawn = await openedBeat($)
  expect(drawn).not.toContain('Claude · 0 / 5 steps')
  expect(beatPct(drawn, 'Fix the chunk store')).toBeGreaterThanOrEqual(55)
  // A count of Claude's own pieces, while its turn runs, keeps its part beside the job.
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 3, unit: 'scenes' })
  drawn = await openedBeat($)
  expect(drawn).toContain('0 / 3 scenes')
})

test("one long call with Claude's count unchanged holds its part where it stood, so the beat doesn't sink", () => {
  // The case seen: point 1 renders (a 13-second job), logs and posts (one slow publish). Claude counted 1 of 3 after
  // the render and never sent 2 of 3 before the post. The model is built with its times in the past, since the bar
  // reads Date.now and the test clock moves only timers.
  const t0 = 1_800_000_000_000
  const s = 1000
  const m = {
    points: [
      { name: 'Render r12, post to MarkRoom', state: 'running', started: t0, ended: null, count: { done: 1, total: 3, unit: 'steps', at: t0 + 21 * s, call: 4, peak: 1 } },
      { name: 'Report back', state: 'pending', started: null, ended: null },
    ],
    tasks: [
      {
        id: 'j-r12', kind: 'job', name: 'Render r12', state: 'done', point: 0, started: t0, ended: t0 + 13 * s, actions: 0,
        steps: [{ name: 'Render', state: 'done', done: null, total: null, unit: null, weight: null, estMs: null, started: t0, ended: t0 + 13 * s }],
      },
    ],
    // The post: one call, from just after the count.
    actions: [{ label: 'Publish the board', started: t0 + 21 * s, toolUseId: 'post', isWaiting: false }],
    log: [], side: [], finishedAt: null, phase: 'working', phaseAt: t0, turn: 1, listTurn: 1, closedJobs: {},
  } as never
  const atStart = { fill: pointFill(m, 0, t0 + 21 * s), weight: pointWeight(m, 0, t0 + 21 * s) }
  // Under 30 seconds in, Claude's part grows by its count as before.
  expect(pointWeight(m, 0, t0 + 45 * s)).toBeGreaterThan(atStart.weight)
  // Two and a half minutes into the call, the count unchanged: the beat and its share of the pulse stay where they were.
  const later = { fill: pointFill(m, 0, t0 + 171 * s), weight: pointWeight(m, 0, t0 + 171 * s) }
  expect(atStart.fill).toBeGreaterThan(0.3)
  expect(Math.abs(later.fill - atStart.fill)).toBeLessThan(0.01)
  expect(later.weight).toBe(atStart.weight)
})

test("a point not started is drawn as big as Claude's estimate for it, not as the first point that finished", () => {
  // The case seen: point 1 (a quick read) finished in a minute, point 2 ran half an hour with its background work, and
  // points 3 to 5 were drawn at point 1's size because a point not started took this chat's average finished point.
  const t0 = 1_800_000_000_000
  const min = 60_000
  const now = t0 + 31 * min
  const m = {
    points: [
      { name: 'Read the code', state: 'done', started: t0, ended: t0 + min, estimateMin: 3, correctedMin: 1 },
      { name: 'Apply sites and opening apps', state: 'running', started: t0 + min, ended: null, estimateMin: 40, correctedMin: 12 },
      { name: 'Apply home, Library and notices', state: 'pending', started: null, ended: null, estimateMin: 40, correctedMin: 12 },
      // No correction on record yet: the estimate as sent.
      { name: 'Apply the player', state: 'pending', started: null, ended: null, estimateMin: 25, correctedMin: null },
      // Added after the estimate: the chat's average finished point, as before.
      { name: 'Apply the settings', state: 'pending', started: null, ended: null },
    ],
    tasks: [], actions: [], log: [], side: [], finishedAt: null, phase: 'working', phaseAt: t0, turn: 1, listTurn: 1, closedJobs: {},
  } as never
  expect(pointWeight(m, 2, now)).toBe(12 * min)
  expect(pointWeight(m, 3, now)).toBe(25 * min)
  expect(pointWeight(m, 4, now)).toBe(min)
  // Running with no count, a point is as big as its estimate until it runs past it, then as big as its time so far.
  expect(pointWeight(m, 1, now)).toBe(30 * min)
  expect(pointWeight(m, 1, t0 + 5 * min)).toBe(12 * min)
})

test('the heading stays on its own line over the bar while a beat is open, and the running point shows under it', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Notes + MarkRoom update', minutes: 6, points: [5, 1] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Note 1: title timing', total: 1, unit: 'changes' }, { name: 'Note 2: photo entrance', total: 2, unit: 'changes' }] })
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Note 2: photo entrance', done: 1 })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Notes + MarkRoom update')
  // Under the heading, what runs now: the point, and the note under way with its count.
  expect(drawn).toContain('1. Edit the pages: Note 2: photo entrance · 1 / 2 changes')
  await ui.press({ key: 'open-p:0' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Notes + MarkRoom update')
  expect(drawn).toContain('1. Edit the pages: ')
  await ui.unmount()
})

test('a beat with listed parts and an uncounted command: the opened bar holds both, its % counts the finished parts, and its launch is told it gets no count', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-suites' } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Test and install', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Voice tests', total: 4, unit: 'suites', done: 4 }, { name: 'Install on this PC', total: 1, unit: 'installs' }] })
  const launched = JSON.stringify(await $.tool.call({ tool: 'Bash', command: 'bash suites.sh > "$S/suites.log" 2>&1', description: 'Library suites', run_in_background: true }))
  expect(launched).toContain('sends its output to a file')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  const percent = async () => (await drawnText(ui)).match(/font-weight=\\"500\\">(\d+)%</)?.[1]
  const first = await drawnText(ui)
  expect(first).toContain('Listed below')
  // 4 of 5 counted pieces are done (80%), and the uncounted command weighs as one of the two listed parts, whatever
  // time it has taken: 80% of two thirds.
  expect(await percent()).toBe('53')
  // Its listed parts count different things: "Listed below" says their sum as the same % its fill shows.
  expect(first).toContain('Listed below: 80%')
  await ui.unmount()
})

test('"Listed below" adds its parts up: their pieces when they share one unit, moving with each part', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-suites' } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Cut the clips', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
  // Few pieces, one unit: drawn as a list under the bar, which "Listed below" stands for in it.
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Intro clips', total: 1, unit: 'clips', done: 0 }, { name: 'Outro clips', total: 3, unit: 'clips', done: 1 }] })
  await $.tool.call({ tool: 'Bash', command: 'bash export.sh', description: 'Export the reel', run_in_background: true })
  const drawnOpen = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    // The beat stays open from one look to the next.
    if (!(await ui.find({ key: 'close-detail' }))) await ui.press({ key: 'open-p:0' })
    const drawn = await drawnText(ui)
    await ui.unmount()
    return drawn
  }
  expect(await drawnOpen()).toContain('Listed below: 1 of 4 clips')
  // A part partly done moves it.
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Outro clips', done: 2 })
  expect(await drawnOpen()).toContain('Listed below: 2 of 4 clips')
})

/** A list laid out as given (name, minutes, running), drawn with nothing opened, in a band `columns` wide. */
const laidOutList = async ($: Engine, on: On, items: [string, number, boolean][], columns = 90) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: items.map(([content, , isRunning]) => ({ content, status: isRunning ? 'in_progress' : 'pending' })) })
  await $.tool.call({ tool: ESTIMATE, heading: 'Labels', minutes: 40, points: items.map(([, minutes]) => minutes) })
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: columns }, surface: 'desktop' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  return { drawn, ...pulseLayout(drawn, columns) }
}

test("the running beat's label is whole from its own beat's start; a short beat's label before it is cut there", async ($, on) => {
  const { drawn, beats, labels } = await laidOutList($, on, [
    ['Read the brief', 2, false],
    ['Map the code', 2, false],
    ['Fix the layout', 2, false],
    ['Write the tests', 2, false],
    ['Posted date from the Studio CSV', 2, false],
    ['Review, test, publish b26', 10, true],
  ])
  const six = labels.find(l => l.beat === 5)
  const five = labels.find(l => l.beat === 4)
  expect(six?.text).toBe('6. Review, test, publish b26')
  expect(Math.abs((six?.x ?? -1) - (beats[5]?.x ?? 0))).toBeLessThan(0.1)
  expect(five?.text.startsWith('5.')).toBe(true)
  expect(Math.abs((five?.x ?? -1) - (beats[4]?.x ?? 0))).toBeLessThan(0.1)
  expect((five?.x ?? 0) + (five?.text.length ?? 0) * 6.1).toBeLessThan(beats[5]?.x ?? 0)
  // The whole name stays in beat 5's hover box.
  expect(drawn).toContain('5. Posted date from the Studio CSV')
})

const ANY_LAYOUTS: [string, number, boolean][][] = [
  [['Instagram reels', 0.1, true], ['PulseWise fixes', 30, false]],
  [['A long first point about the stills', 8, false], ['Short', 0.2, true], ['Another long point that runs on', 0.2, false], ['End', 10, false]],
  [['One', 5, false], ['Two', 5, false], ['Three point name here', 0.5, false], ['Four', 0.5, true], ['Five is the longest name in the list by far', 5, false]],
]
for (const [n, items] of ANY_LAYOUTS.entries())
  test(`layout ${n + 1}: every label starts at its own beat, no two overlap, and the running one is whole where it fits`, async ($, on) => {
    const { beats, labels, width } = await laidOutList($, on, items)
    expect(labels.length).toBeGreaterThan(0)
    for (const l of labels) expect(Math.abs(l.x - (beats[l.beat]?.x ?? -99))).toBeLessThan(0.1)
    const sorted = [...labels].sort((a, b) => a.x - b.x)
    for (let i = 1; i < sorted.length; i++) expect((sorted[i - 1]?.x ?? 0) + (sorted[i - 1]?.text.length ?? 0) * 6.1).toBeLessThanOrEqual((sorted[i]?.x ?? 0) + 0.1)
    const running = items.findIndex(([, , isRunning]) => isRunning)
    const name = `${running + 1}. ${items[running]?.[0]}`
    if ((beats[running]?.x ?? 0) + name.length * 6.1 < width * 0.75) expect(labels.find(l => l.beat === running)?.text).toBe(name)
  })

test('a beat too narrow for any label shows none, and the label before it runs on over it', async ($, on) => {
  // In a narrow band, a sliver of a beat is narrower than its number.
  const { beats, labels } = await laidOutList($, on, [
    ['Read the long bundle of notes', 6, false],
    ['Tiny', 0.01, false],
    ['Ship it', 30, true],
  ], 60)
  expect(labels.find(l => l.beat === 1)).toBeUndefined()
  const one = labels.find(l => l.beat === 0)
  // Past beat 2's start, as far as beat 3's label leaves room.
  expect((one?.x ?? 0) + (one?.text.length ?? 0) * 6.1).toBeGreaterThan(beats[1]?.x ?? 0)
  expect((one?.x ?? 0) + (one?.text.length ?? 0) * 6.1).toBeLessThanOrEqual(beats[2]?.x ?? 0)
})

test("a running short beat's label runs on whole; the labels of the beats it runs over are left out, their hover boxes kept", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Instagram reels', status: 'in_progress' }, { content: 'PulseWise fixes', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Mac changes', minutes: 30, points: [0.1, 30] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  expect(drawn).toContain('>1. Instagram reels</text>')
  expect(drawn).not.toContain('>2. PulseWise fixes</text>')
  expect(drawn).toContain('2. PulseWise fixes')
})

test('"Listed below" waits at the end of its beat until a listed part starts, then keeps its place', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-order' } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Cut the clips', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Intro clips', total: 1, unit: 'clips', done: 0 }, { name: 'Outro clips', total: 3, unit: 'clips', done: 0 }] })
  await $.tool.call({ tool: 'Bash', command: 'bash export.sh', description: 'Export the reel', run_in_background: true })
  const order = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    if (!(await ui.find({ key: 'close-detail' }))) await ui.press({ key: 'open-p:0' })
    const drawn = await drawnText(ui)
    await ui.unmount()
    // The close-up's own description names its segments in the order drawn.
    const alt = drawn.slice(drawn.indexOf('"alt":"Cut the clips '))
    const below = alt.indexOf('Listed below')
    const job = alt.indexOf('Export the reel')
    expect(below).toBeGreaterThan(0)
    expect(job).toBeGreaterThan(0)
    return below < job ? 'below first' : 'job first'
  }
  // Nothing listed has started: the running export comes first.
  expect(await order()).toBe('job first')
  // A listed part under way: back in its place, before the other work.
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Outro clips', done: 1 })
  expect(await order()).toBe('below first')
})
