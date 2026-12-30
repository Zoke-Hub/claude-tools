// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: what several test files share: the band's mount, the list tool, a chat with its files, agents, jobs and counts, all stubbed.
// Needs: nothing of PulseWise's own.
// Gives: test (with a longer time limit), BAND, PLAN, COUNT, ESTIMATE, inProject, drawnText, pathOf, spawnOf, countedChat, jobFolder, jobBody and the rest.

import type { AgentInfo, AgentStatus, On } from 'claude-code'
import { mock, test as kitTest } from 'claude-code/testing'
import type { Engine, TestRest } from 'claude-code/testing'

// Each test file runs in a process of its own, all at once, so a test that takes 2.5 s alone can take twice that beside
// the others: more than the kit's 5 s.
const TEST_MS = 20_000

/** The kit's test, with that longer time limit. */
export const test = (name: string, ...rest: TestRest) => {
  if (rest.length === 1) kitTest(name, { timeoutMs: TEST_MS }, rest[0])
  else kitTest(name, { timeoutMs: TEST_MS, ...rest[0] }, rest[1])
}

export const BAND = {
  plugin: 'pulsewise',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: true,
    maxRows: 30,
    bodyColumns: 90,
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

export const PLAN = 'mcp__ccd_turn__update_plan'

/** The chat every test runs in: its start, its id and its project folder. */
export const inProject = (on: On, folder = '/projects/demo') => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'chat-1' }))
  on('session.root', () => ({ value: folder }))
}

/** What the band draws while Claude isn't at work, as text. */
export const drawnIdle = async ($: Engine) => {
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  return drawn
}

/** Everything a drawing holds, as text: Text rows, labels, and the pictures' descriptions. */
export const drawnText = async (ui: { drawn: () => Promise<unknown> }) => JSON.stringify(await ui.drawn())

// The test runner has setTimeout; the type check knows only the engine's names.
declare const setTimeout: (callback: (...args: never[]) => void, ms: number) => unknown

/** What the app passes when Claude starts an agent, filled in for a test (PulseWise reads only its description and type). */
export const spawnOf = (o: { prompt: string; description: string; subagentType: string }) => ({
  ...o,
  tool_use_id: 'toolu_test',
  provider: { plugin: 'test', tier: 'user' as const },
  parentModel: 'test-model',
  background: false,
  fork: false,
})

/** A task notification as the app appends it to the chat, for a test (PulseWise reads only its text). */
let appendCount = 0
export const notification = (id: string, status = 'completed') => ({
  message: { type: 'user' as const, content: [{ type: 'text' as const, text: `<task-notification><task-id>${id}</task-id><status>${status}</status></task-notification>` }] },
  door: 'delivery' as const,
  origin: { kind: 'task-notification' as const },
  uuid: `test-row-${++appendCount}`,
})

/**
 * A file event's path as the test wrote it, on any system. The engine hands hooks the system's own form: on Windows,
 * backslashes, and a drive letter before a path that starts at the root, so "/home/me/x" arrives as "D:\home\me\x".
 * Elsewhere "C:/Users/me/x" is no whole path, and arrives behind the current folder: "/tmp/t/C:/Users/me/x".
 */
export const pathOf = (e: unknown) =>
  String((e as { path?: unknown }).path ?? '')
    .replace(/\\/g, '/')
    .replace(/^(?:.*\/)?[A-Za-z]:(?=\/)/, '')

/** A Bash call answered as a background command, each with its own task id. */
export const backgroundBash = (on: On) => {
  let n = 0
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg-late-${(n += 1)}` } } : { result: {} },
  )
}

/**
 * A jobs folder the bar reads: each file's content is made at each read (so a `Date.now()` in it is the moment of the
 * read), and read again only when the test bumps its mtime. What the bar writes is kept, and never changes a file.
 */
export const jobFolder = (on: On) => {
  const files = new Map<string, { mtime: number; body: () => Record<string, unknown> }>()
  const writes: { path: string; text: string }[] = []
  on('fs.list', (_, e) => ({
    value: pathOf(e).includes('/jobs') ? [...files].map(([id, file]) => ({ name: `${id}.json`, kind: 'file', size: 10, mtimeMs: file.mtime, isLink: false })) : [],
  }))
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    const id = [...files.keys()].find(one => path.endsWith(`/jobs/${one}.json`))
    const file = id === undefined ? undefined : files.get(id)
    if (!file) throw new Error('missing')
    return { value: JSON.stringify(file.body()) }
  })
  on('fs.write', (_, e) => {
    writes.push({ path: pathOf(e), text: String((e as { text?: unknown }).text ?? '') })
    return { value: undefined }
  })
  return { files, writes }
}

/** A helper job's file: a running ttl job with one counted step (4 of 14), with `o` over it. */
// An agent as the app lists it: the fields a test names, the rest the engine's plain values.
export const agentRow = (o: { id: string; description: string; type: string; status: AgentStatus }): AgentInfo => ({
  kind: 'local_agent',
  taskStatus: o.status === 'waiting' || o.status === 'idle' ? 'running' : o.status,
  label: o.description,
  startTime: 0,
  cwd: '/',
  tokenCount: 0,
  tokenSamples: [],
  hasRow: true,
  ...o,
})

export const jobBody = (o: Record<string, unknown>) => ({
  id: 'j', name: 'Job', point: null, session: 'chat-1', host_session: 'local_x', pid: null, heartbeat: false, ttl_ms: 1_800_000,
  script: 'progress.py', argv: '', started: Date.now(), updated: Date.now(), ended: null, state: 'running', message: null,
  steps: [{ name: 'Frames', state: o.state ?? 'running', done: 4, total: 14, unit: null, weight: null, est_ms: null, started: o.started ?? Date.now(), ended: null }],
  ...o,
})

export const ran = (stdout = '', exitCode = 0) => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })

/**
 * A helper job's file, which the bar can read once `job.written` is set: started at `started()` (the test clock moves
 * timers, not Date.now, so each test gives its job the start it needs), running until `job.ended` is set (its file
 * changes then), and always fresh, as a running job's file is. `flashes()` gives the scripts the bar ran in PowerShell,
 * decoded.
 */
export const helperJob = (on: On, o: { id: string; name: string; started: () => number; env?: Record<string, string> }) => {
  const runs: string[][] = []
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', ...o.env })
  on('process.run', (_, e) => {
    runs.push((e as { argv: string[] }).argv)
    return ran()
  })
  const { files } = jobFolder(on)
  const job = {
    ended: false,
    get written() {
      return files.has(o.id)
    },
    set written(isWritten: boolean) {
      if (isWritten) files.set(o.id, file)
      else files.delete(o.id)
    },
  }
  const file = {
    get mtime() {
      return job.ended ? 2 : 1
    },
    body: () => {
      const at = o.started()
      const state = job.ended ? 'done' : 'running'
      return jobBody({
        id: o.id, name: o.name, pid: 1, heartbeat: true, ttl_ms: null, script: 'render.py', argv: 'render.py', started: at, state, ended: job.ended ? Date.now() : null,
        steps: [{ name: 'Frames', state, done: job.ended ? 14 : 4, total: 14, unit: null, weight: null, est_ms: null, started: at, ended: null }],
      })
    },
  }
  const flashes = () =>
    runs
      .filter(argv => argv[0] === 'powershell.exe')
      .map(argv => [...atob(argv[argv.indexOf('-EncodedCommand') + 1] ?? '')].filter((_, i) => i % 2 === 0).join(''))
  return { job, flashes }
}

/** A real pause, for what is timed by the real clock (a ttl, a turn's frozen time): the test clock moves timers only. */
export const realWait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * A Windows host whose job "Intro frames" (pid 4242) last wrote its heartbeat a minute ago (a laptop waking from sleep,
 * say), and whose process list, looked up with tasklist (there is no ps), lists it, does not list it, or cannot be read.
 */
export const windowsJob = async ($: Engine, on: On, tasklist: 'alive' | 'gone' | 'broken') => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', APPDATA: 'C:/Users/me/AppData/Roaming' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files, writes } = jobFolder(on)
  on('process.run', (_, e) => {
    const argv = (e as { argv: string[] }).argv
    if (argv[0] === 'ps') throw new Error('no ps here')
    if (argv[0] !== 'tasklist') return ran()
    if (tasklist === 'broken') throw new Error('tasklist did not run')
    const rows = ['"System","4","Services","0","4,316 K"', '"tasklist.exe","9000","Console","1","8,000 K"']
    if (tasklist === 'alive') rows.push('"python.exe","4242","Console","1","52,000 K"')
    return ran(rows.join('\r\n'))
  })
  const heard = Date.now() - 60_000
  files.set('j-win', { mtime: 1, body: () => jobBody({ id: 'j-win', name: 'Intro frames', pid: 4242, heartbeat: true, ttl_ms: null, script: 'render.py', started: heard - 60_000, updated: heard }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  return { clock, writes }
}

export const COUNT = 'mcp__pulsewise__count'
export const ESTIMATE = 'mcp__pulsewise__estimate'

/**
 * A chat with point 1 of two running: the clock and env mocked, a background Bash answered with `bg1`, and files kept
 * in memory (what PulseWise writes it can read back). `beforeRead`: what happens while a file is being read.
 */
export const countedChat = async ($: Engine, on: On, foregroundMs: (command: string) => number = () => 0, beforeRead?: (path: string) => Promise<void>) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', COMPUTERNAME: 'TESTPC' })
  inProject(on)
  on('tool.call', async (_, e) => {
    if (e.tool === 'Bash' && (e as { run_in_background?: boolean }).run_in_background) return { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } }
    // A foreground command that takes a while: the clock moves on while it runs.
    const ms = e.tool === 'Bash' ? foregroundMs(String((e as { command?: unknown }).command ?? '')) : 0
    if (ms) await clock.advance(ms)
    return { result: {} }
  })
  const stored = new Map<string, string>()
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_, e) => ({ value: stored.has(pathOf(e)) }))
  on('fs.read', async (_, e) => {
    const text = stored.get(pathOf(e))
    if (text === undefined) throw new Error('missing')
    await beforeRead?.(pathOf(e))
    return { value: text }
  })
  // A file's version goes by its text, and a write meant for another version writes nothing.
  const versionOf = (path: string) => [...(stored.get(path) ?? '')].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 1_000_000_007, stored.has(path) ? 7 : 0)
  on('fs.stat', (_, e) => {
    const path = pathOf(e)
    return { value: { kind: 'file', size: new TextEncoder().encode(stored.get(path) ?? '').length, mtimeMs: 1, isLink: false, version: versionOf(path) } } as never
  })
  on('fs.write', (_, e) => {
    const { text, ifVersion } = e as { text?: unknown; ifVersion?: number }
    const path = pathOf(e)
    const version = versionOf(path)
    if (ifVersion !== undefined && ifVersion !== version) return { value: { isSet: false, version } } as never
    stored.set(path, String(text ?? ''))
    return { value: ifVersion === undefined ? undefined : { isSet: true, version: versionOf(path) } } as never
  })
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const first = await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  return { clock, stored, first }
}

export const etaLines = (stored: Map<string, string>) =>
  (stored.get('/home/me/.claude/progress/eta-log.jsonl') ?? '')
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line) as Record<string, unknown> & { points: Record<string, unknown>[] })

export const SIX = ['Read the notes', 'Header edits', 'Footer edits', 'Retest the page', 'Render r02', 'Post r02']

/** An opened beat's percentage, from the line the bar reads out for it ("Fix the chunk store 58%. …"). */
export const beatPct = (drawn: string, point: string) => Number(new RegExp(`${point.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (\\d+)%\\.`).exec(drawn)?.[1] ?? NaN)

/** The beat of point 1, opened, as drawn now (shut again after, since the bar remembers an opened beat). */
export const openedBeat = async ($: Engine, key = 'p:0') => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: `open-${key}` })
  const drawn = await drawnText(ui)
  await ui.press({ key: `open-${key}` })
  await ui.unmount()
  return drawn
}

// Ticks one at a time (2026-12-12): a point that never ran can't jump from not started to done.

const TICK_LIST = ['Edit the pages', 'Render r02', 'Post r02']

/** A chat with TICK_LIST, point 1 in progress; `reached` holds each update_plan the app itself received. */
export const tickChat = async ($: Engine, on: On, job?: Record<string, unknown>) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const reached: Record<string, unknown>[] = []
  on('tool.call', (_, e) => {
    if (e.tool === PLAN) reached.push(e as unknown as Record<string, unknown>)
    return { result: {} }
  })
  on('fs.list', (_, e) => ({ value: job && pathOf(e).includes('/jobs') ? [{ name: 'j1.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', (_, e) => {
    if (job && pathOf(e).includes('/jobs')) return { value: JSON.stringify(job) }
    throw new Error('missing')
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: TICK_LIST.map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })) })
  await $.tool.call({ tool: COUNT, point: 1, done: 1, total: 3, unit: 'pages' })
  return { reached, clock }
}

// Typed loosely like the other calls built outside $.tool.call (the engine's input types want literals).
export const ticked = (states: string[]) => ({ tool: PLAN, scope: 'continuation', items: TICK_LIST.map((content, i) => ({ content, status: states[i] ?? 'pending' })) }) as never

// The Mac's cases (2026-11-27), as tests of the four aims: the whole plan at once, each piece once in real units, the
// truth about now, the plan current.

// What the small model hands back for the Mac's notes round: in a sentence and a code fence, as a model may answer.
export const MAC_PLAN = `Here is the plan.
\`\`\`json
{"heading": "A7 notes into r03",
 "points": [
  {"name": "Read the notes", "parts": [{"name": "Note 1: title timing", "total": 1, "unit": "notes"}, {"name": "Note 2: photo entrance", "total": 1, "unit": "notes"}]},
  {"name": "Work the notes into r03", "parts": [{"name": "Note 1: title timing", "total": 1, "unit": "changes"}, {"name": "Note 2: photo entrance", "total": 2, "unit": "changes"}, {"name": "r03 render", "total": 1, "unit": "renders"}]},
  {"name": "Post r03 to the MarkRoom", "parts": [{"name": "r03 upload", "total": 1, "unit": "uploads"}]},
  {"name": "Reply and close the notes", "parts": [{"name": "Note 1 reply", "total": 1, "unit": "notes"}, {"name": "Note 2 reply", "total": 1, "unit": "notes"}]}
 ]}
\`\`\``

/** A chat with the small model stubbed to answer `answer`; `asked` holds each ask's system and prompt. */
export const organisedChat = async ($: Engine, on: On, answer = MAC_PLAN) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('fs.list', () => ({ value: [] }))
  on('prompt.submit', (_, e) => ({ text: (e as { text: string }).text }) as never)
  const asked: { system: string; prompt: string }[] = []
  on('model.complete', (_, e) => {
    const request = e as unknown as { system: string; prompt: string }
    asked.push({ system: String(request.system), prompt: String(request.prompt) })
    return { value: { isAnswered: true, text: answer, usage: { input_tokens: 600, output_tokens: 300 } } } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  return { clock, asked }
}

// The Mac's vague list: a point that joins two jobs, and counts in "steps".
export const MAC_LIST = [
  { content: 'Read the notes', status: 'completed' },
  { content: 'Work the notes into new rounds', status: 'in_progress' },
  { content: 'Post, reply and close notes', status: 'pending' },
]

/**
 * A three-point list with point 2 under way, a jobs folder the test fills, and helpers to draw point `n`'s opened beat
 * and to write a job file again (a new mtime, so the bar reads it).
 */
export const jobChat = async ($: Engine, on: On) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const items = [
    { content: 'Pull the curves', status: 'completed' },
    { content: 'Retry the descriptions', status: 'in_progress' },
    { content: 'Report back', status: 'pending' },
  ]
  await $.tool.call({ tool: PLAN, scope: 'first_task', items })
  let mtime = 0
  const put = (id: string, body: () => Record<string, unknown>) => files.set(id, { mtime: ++mtime, body })
  const opened = async (n: number) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await ui.press({ key: `open-p:${n - 1}` })
    const drawn = await drawnText(ui)
    const second = await ui.find({ key: 'hover-hd1' })
    await ui.press({ key: `open-p:${n - 1}` })
    await ui.unmount()
    return { drawn, parts: second ? 2 : 1 }
  }
  return { clock, files, items, put, opened }
}

/** A `progress.py run` job's one step, started a minute ago, with its count (or none). */
export const runStep = (name: string, done: number | null, total: number | null, unit: string | null) => ({
  name, state: 'running', done, total, unit, weight: null, est_ms: null, started: Date.now() - 60_000, ended: null,
})

/** The pulse as drawn: each beat's left edge and width, and each label shown under it with its start, in px. */
export const pulseLayout = (drawn: string, columns = 90) => {
  const width = Math.round(columns * 8.8)
  const px = (p: string | undefined) => (Number(p) / 100) * width
  const beats = [...drawn.matchAll(/<rect id=\\"m(\d+)\\" x=\\"([\d.]+)%\\" y=\\"[\d.]+\\" width=\\"([\d.]+)%/g)].map(b => ({ x: px(b[2]), w: px(b[3]) }))
  const labels = [...drawn.matchAll(/<text class=\\"t[13]\\" x=\\"([\d.]+)%\\" y=\\"25\\" font-size=\\"11\\"[^>]*>([^<]*)<\/text>/g)].map(l => ({ x: px(l[1]), text: l[2] ?? '', beat: Number(/^(\d+)\./.exec(l[2] ?? '')?.[1]) - 1 }))
  return { width, beats, labels }
}

export const MIN = 60_000

export type DrawnNode = { type?: string; props?: Record<string, unknown>; children?: DrawnNode[] }

/** A hand-built model with one running point and its sub-tasks (`subs`), for the weighting and time-left checks. */
export const subsModel = (subs: Record<string, unknown>[], eta?: { min: number; at: number; held: number }) => {
  const t0 = 1_800_000_000_000
  return {
    t0,
    m: {
      points: [
        { name: 'Fix the effort path', state: 'running', started: t0, ended: null, subs, eta: eta ?? null },
        { name: 'Report back', state: 'pending', started: null, ended: null },
      ],
      tasks: [], actions: [], log: [], side: [], finishedAt: null, phase: 'working', phaseAt: t0, turn: 1, listTurn: 1, closedJobs: {},
    } as never,
  }
}
