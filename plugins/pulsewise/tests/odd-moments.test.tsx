// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: odd input and odd moments: a job file with a number for its point, two chats writing the time log at once, a new session id, sleep, a process number used again.
// Needs: helpers, hooks/list, hooks/model, hooks/work-alive, hooks/work-jobs.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { applyPlan } from '../hooks/list'
import { base, copy, EMPTY } from '../hooks/model'
import { applyPids, noteWake, settleOverdue } from '../hooks/work-alive'
import { jobToTask } from '../hooks/work-jobs'
import { BAND, countedChat, drawnText, ESTIMATE, etaLines, inProject, jobBody, jobChat, jobFolder, MAC_PLAN, MIN, PLAN, ran, test } from './helpers'

const T0 = 1_800_000_000_000
const LOG = '/home/me/.claude/progress/eta-log.jsonl'

test('a job whose file gives its point as a number joins that point, and a broken file beside it stops nothing', async ($, on) => {
  const { clock, put, opened } = await jobChat($, on)
  put('a-broken', () => jobBody({ id: 'a-broken', name: 'Broken', steps: null }))
  put('b-number', () => jobBody({ id: 'b-number', name: 'Fetch again', point: 3 }))
  await clock.advance(1100)
  expect((await opened(3)).drawn).toContain('4 / 14')
})

test('two chats that finish a list at once both get their line in the time log, and one caught half written is not written back', async ($, on) => {
  const other = JSON.stringify({ v: 1, complete: true, estimate_min: 5, actual_min: 2, points: [], chat: 'The other chat' })
  const kept = JSON.stringify({ v: 1, complete: true, estimate_min: 9, actual_min: 3, points: [], chat: 'An old one' })
  let isLate = false
  const chat: { stored?: Map<string, string> } = {}
  const { clock, stored } = await countedChat($, on, undefined, async path => {
    if (path !== LOG || !isLate) return
    // The other chat's line lands between this one's read and its write.
    isLate = false
    chat.stored?.set(LOG, `${kept}\n${other}\n`)
  })
  chat.stored = stored
  stored.set(LOG, `${kept}\n`)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 4, points: [2, 2] })
  isLate = true
  for (let i = 0; i < 2; i += 1) await $.tool.call({ tool: PLAN, advance: true })
  for (let i = 0; i < 5; i += 1) await clock.advance(500)
  expect(etaLines(stored).map(line => line.chat || line.heading)).toEqual(['An old one', 'The other chat', 'Pages'])
})

/** A chat with an old list, laid out by the small model, that goes on under a new session id (`clear`), as after /clear. */
const clearedChat = async ($: Engine, on: On) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  let id = 'chat-1'
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: id }))
  on('session.root', () => ({ value: '/projects/demo' }))
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_, e) => ({ text: (e as { text: string }).text }) as never)
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  const asked: string[] = []
  on('model.complete', (_, e) => {
    asked.push(String((e as { prompt?: unknown }).prompt))
    return { value: { isAnswered: true, text: MAC_PLAN } } as never
  })
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'The old request' } as never)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Old work', status: 'in_progress' }, { content: 'Old report', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Old heading', minutes: 4, points: [2, 2] })
  const clear = async () => {
    id = 'chat-2'
    await $.prompt.submit({ text: 'Draw the new page' } as never)
    await $.turn.start({ turnId: 't2' } as never)
  }
  return { clock, files, asked, clear }
}

test("after /clear the chat goes on under a new id: the old list goes with its heading and notes, and the new conversation's jobs show", async ($, on) => {
  const { clock, files, asked, clear } = await clearedChat($, on)
  files.set('j-new', { mtime: 1, body: () => jobBody({ id: 'j-new', name: 'New render', session: 'chat-2' }) })
  await clock.advance(1100)
  await clear()
  await clock.advance(1100)
  const drawn = await bandOf($)
  expect(drawn).toContain('New render')
  for (const old of ['Old work', 'Old heading']) expect(drawn).not.toContain(old)
  // The small model's plan for the old list, not told yet, is never told here; the new list is laid out by the new request.
  expect(asked.length).toBe(1)
  expect(JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/a.md' }))).not.toContain('A7 notes into r03')
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'New sketch', status: 'in_progress' }, { content: 'New page', status: 'pending' }] })
  await clock.advance(20)
  expect(asked.at(-1)).toContain('Draw the new page')
})

test("a check still waiting on the process list when the chat goes on under a new id puts none of the old jobs there", async ($, on) => {
  let isHeld = false
  let release = () => {}
  const held = new Promise<void>(done => (release = done))
  on('process.run', async (_, e) => {
    if ((e as { argv: string[] }).argv[0] !== 'ps') return ran()
    isHeld = true
    await held
    return ran(' 41\n')
  })
  const { clock, files, clear } = await clearedChat($, on)
  files.set('j-old', { mtime: 1, body: () => jobBody({ id: 'j-old', name: 'Old render', pid: 41, heartbeat: false, ttl_ms: null }) })
  files.set('j-new', { mtime: 1, body: () => jobBody({ id: 'j-new', name: 'New render', session: 'chat-2' }) })
  for (let i = 0; i < 8 && !isHeld; i += 1) await clock.advance(1100)
  expect(isHeld).toBe(true)
  await clear()
  release()
  await clock.advance(20)
  expect(await bandOf($)).not.toContain('Old render')
  await clock.advance(1100)
  const drawn = await bandOf($)
  expect(drawn).toContain('New render')
  expect(drawn).not.toContain('Old render')
})

/** A chat whose every tool call is answered with `result`. */
const answered = async ($: Engine, on: On, result: (tool: string) => Record<string, unknown>) => {
  mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', (_, e) => ({ result: result(String(e.tool)) }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
}
const bandOf = async ($: Engine) => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  return drawn
}

test('stopping or updating a task puts none on the bar; a workflow and a PowerShell command do, each as what it is', async ($, on) => {
  await answered($, on, tool => (tool === 'PowerShell' ? { backgroundTaskId: 'bg-ps' } : tool === 'Workflow' ? { taskId: 'wf-1' } : { task_id: 'mon-1', taskId: '7' }))
  await $.tool.call({ tool: 'TaskStop', task_id: 'mon-1' } as never)
  await $.tool.call({ tool: 'TaskUpdate', taskId: '7', status: 'completed' } as never)
  for (const name of ['TaskStop', 'TaskUpdate', 'mon-1']) expect(await bandOf($)).not.toContain(name)
  await $.tool.call({ tool: 'PowerShell', command: 'npm run build', description: 'Build the site', run_in_background: true } as never)
  await $.tool.call({ tool: 'Workflow', name: 'review' } as never)
  for (const name of ['Build the site', 'Workflow: review']) expect(await bandOf($)).toContain(name)
})

/** A model of one running point with a job on it that last reported at `updated`. */
const withJob = (o: Record<string, unknown>) => {
  const m = copy(EMPTY)
  applyPlan(m, { items: [{ content: 'Render', status: 'in_progress' }] }, T0, [])
  const job = jobToTask(m, jobBody({ id: 'j1', name: 'Render', started: T0, updated: T0, ...o }) as never)
  m.tasks.push(job)
  return { m, job }
}

test('after a sleep of hours a step-by-step job has its whole time again to report, not a stopped mark at once', () => {
  const { m, job } = withJob({})
  const woke = T0 + 180 * MIN
  noteWake(woke)
  expect(settleOverdue(m, woke)).toBe(false)
  expect(settleOverdue(m, woke + 29 * MIN)).toBe(false)
  // Silent once its 30 minutes are over with no word since, and stopped after two hours of that.
  settleOverdue(m, woke + 31 * MIN)
  expect(job.state).toBe('silent')
  settleOverdue(m, woke + 121 * MIN)
  expect(job.state).toBe('failed')
  noteWake(0)
})

test('a process number that lives on under another program keeps no dead job running', () => {
  const { m, job } = withJob({ pid: 4242, heartbeat: true, ttl_ms: null })
  const check = { pids: new Map([['j1', 4242]]), alive: new Set([4242]), ends: [] }
  applyPids(m, check as never, T0 + 5 * MIN, [])
  expect(job.state).toBe('running')
  applyPids(m, check as never, T0 + 11 * MIN, [])
  expect(job.state).toBe('silent')
  // Heard of again: it runs.
  job.updated = T0 + 11 * MIN
  applyPids(m, check as never, T0 + 12 * MIN, [])
  expect(job.state).toBe('running')
})

test('two points of one name each keep their own count and times when the list is sent again', () => {
  const m = copy(EMPTY)
  const items = (states: string[]) => ({ items: [{ content: 'Check', status: states[0] }, { content: 'Edit', status: states[1] }, { content: 'Check', status: states[2] }] })
  applyPlan(m, items(['in_progress', 'pending', 'pending']), T0, [])
  applyPlan(m, items(['completed', 'completed', 'in_progress']), T0 + 5 * MIN, [])
  m.points[2]!.count = { done: 2, total: 4, unit: 'files', at: T0 + 5 * MIN, call: 1, peak: 2 }
  applyPlan(m, items(['completed', 'completed', 'in_progress']), T0 + 6 * MIN, [])
  expect(m.points.map(p => p.started)).toEqual([T0, T0 + 5 * MIN, T0 + 5 * MIN])
  expect(m.points.map(p => p.count?.done ?? null)).toEqual([null, null, 2])
})

test('a finished list sent once more as it stands is no new list', () => {
  const m = copy(EMPTY)
  const done = { items: [{ content: 'Edit', status: 'completed' }, { content: 'Report', status: 'completed' }] }
  applyPlan(m, { items: [{ content: 'Edit', status: 'in_progress' }, { content: 'Report', status: 'pending' }] }, T0, [])
  applyPlan(m, done, T0 + 5 * MIN, [])
  const [started, log] = [m.list?.started, m.log.length]
  const fx: never[] = []
  applyPlan(m, done, T0 + 9 * MIN, fx)
  expect([m.list?.started, m.log.length, fx.length]).toEqual([started, log, 0])
})

test('a file reads by its last name on Windows too', () => {
  expect(base('C:\\Users\\me\\site\\page.ts')).toBe('page.ts')
  expect(base('/home/me/site/page.ts')).toBe('page.ts')
})
