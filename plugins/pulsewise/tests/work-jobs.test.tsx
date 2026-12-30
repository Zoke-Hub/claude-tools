// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the progress helper's job files: which point, agent, command or redo each belongs to.
// Needs: helpers, hooks/work-alive, hooks/work-jobs.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { settleOverdue } from '../hooks/work-alive'
import { jobToTask } from '../hooks/work-jobs'
import { agentRow, backgroundBash, BAND, beatPct, COUNT, drawnText, inProject, jobBody, jobChat, jobFolder, pathOf, PLAN, ran, runStep, spawnOf, test } from './helpers'

test('a helper script\'s job file fills the point it runs in', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const now = Date.now()
  const job = {
    id: 'j1', name: 'Rig build', point: null, session: 'chat-1', host_session: 'local_x', pid: 1, heartbeat: true,
    script: 'build.py', argv: 'build.py', started: now, updated: now, ended: null, state: 'running', message: null,
    steps: [{ name: 'Cut pieces', state: 'running', done: 40, total: 100, unit: null, weight: null, est_ms: null, started: now, ended: null }],
  }
  on('fs.list', () => ({ value: [{ name: 'j1.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] }))
  on('fs.read', () => ({ value: JSON.stringify(job) }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Build the rig', status: 'in_progress' },
      { content: 'Check it', status: 'pending' },
    ],
  })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  // Its close-up shows the job's steps; the job is not repeated as a track.
  expect(await drawnText(ui)).toContain('Rig build · 40 / 100')
  expect(await drawnText(ui)).not.toContain('Tracks')
  await ui.unmount()
})

test('on Windows the jobs folder is found through USERPROFILE', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { USERPROFILE: 'C:\\Users\\me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'chat-1' }))
  on('session.root', () => ({ value: 'C:/projects/demo' }))
  on('tool.call', () => ({ result: {} }))
  const listed: string[] = []
  const now = Date.now()
  const job = {
    id: 'j1', name: 'Rig build', point: null, session: 'chat-1', host_session: 'local_x', pid: 1, heartbeat: true,
    script: 'build.py', argv: 'build.py', started: now, updated: now, ended: null, state: 'running', message: null,
    steps: [{ name: 'Cut pieces', state: 'running', done: 40, total: 100, unit: null, weight: null, est_ms: null, started: now, ended: null }],
  }
  on('fs.list', (_, e) => {
    listed.push(pathOf(e))
    return { value: [{ name: 'j1.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] }
  })
  on('fs.read', () => ({ value: JSON.stringify(job) }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)

  // USERPROFILE gave the folder (no HOME is set); pathOf drops the drive letter, so this reads the same everywhere.
  expect(listed.some(path => path.endsWith('/Users/me/.claude/progress/jobs'))).toBe(true)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Rig build')
  await ui.unmount()
})

test('a redo takes the place of the job that stopped, named outright or clearly continuing it', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const now = Date.now()
  const job = (id: string, name: string, state: string, extra: Record<string, unknown> = {}) => ({
    id, name, point: null, session: 'chat-1', host_session: 'local_x', pid: null, heartbeat: false, ttl_ms: 1800000,
    script: 'progress.py', argv: '', started: now - 60_000, updated: now - 1000, ended: state === 'running' ? null : now - 2000, state, message: null,
    steps: [{ name, state, done: 1, total: 2, unit: null, weight: null, est_ms: null, started: now - 60_000, ended: null }], ...extra,
  })
  const files: Record<string, unknown> = {
    // the record of a killed job still says running; its redo names it outright
    '1.json': job('old-1', 'Render the walk', 'running'),
    '2.json': job('new-1', 'Re-render the walk', 'running', { redoes: 'Render the walk', started: now - 10_000 }),
    // a stopped job, and a later job whose name clearly continues it, in the same point
    '3.json': job('old-2', 'Cut out the 4 fills', 'failed'),
    '4.json': job('new-2', 'Cut out the 151 legs fill', 'running', { started: now - 5000 }),
  }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/jobs') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: 1, isLink: false })) : [] }))
  on('fs.read', (_, e) => {
    const name = Object.keys(files).find(one => pathOf(e).includes(`/${one}`))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Cut out and render', status: 'in_progress' }, { content: 'Review', status: 'pending' }] })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  // Its % (and, once it can tell, its time left), then the line saying what it redoes.
  expect(drawn).toMatch(/Re-render the walk: 50%( · under 1 min left)?, point 1 · redo of “Render the walk”/)
  expect(drawn).toMatch(/Cut out the 151 legs fill: 50%( · under 1 min left)?, point 1 · redo of “Cut out the 4 fills”/)
  expect(drawn).not.toContain('Render the walk: stopped')
  expect(drawn).not.toContain('Cut out the 4 fills: stopped')
  await ui.unmount()
})

test('an end worked out twice (its first write beaten by another) is told once', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  const { files } = jobFolder(on)
  files.set('j-long', { mtime: 1, body: () => jobBody({ id: 'j-long', name: 'Export the stills', started: Date.now() - 60_000 }) })
  // The first write that ends the job is beaten (another write got in first): the end is worked out again.
  let isArmed = false
  on('state.set', (_, e, next) => {
    const write = e as { key?: string; value?: { tasks?: { id: string; state: string }[] } }
    if (isArmed && write.key === 'model' && write.value?.tasks?.some(t => t.id === 'j-long' && t.state === 'failed')) {
      isArmed = false
      return { value: { isSet: false, version: 0 } } as never
    }
    return next(e)
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)
  isArmed = true
  await $.tool.call({ tool: 'TaskStop', task_id: 'j-long' } as never)
  expect(isArmed).toBe(false)
  expect(toasts.filter(text => text.includes('Stopped: Export the stills')).length).toBe(1)
})

test('on Windows a long stretch that ends with a short job flashes too: the poll ends work by the same rule', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', APPDATA: 'C:/Users/me/AppData/Roaming' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const runs: string[][] = []
  on('process.run', (_, e) => {
    runs.push((e as { argv: string[] }).argv)
    return ran()
  })
  const { files } = jobFolder(on)
  const now = Date.now()
  let isDone = false
  // A render that stopped a minute ago, and its redo, started 5 s ago: the stretch is long, the last job short.
  files.set('old-walk', { mtime: 1, body: () => jobBody({ id: 'old-walk', name: 'Render the walk', started: now - 60_000, updated: now - 1000 }) })
  files.set('new-walk', {
    mtime: 1,
    body: () => jobBody({ id: 'new-walk', name: 'Re-render the walk', redoes: 'Render the walk', started: now - 5000, state: isDone ? 'done' : 'running', ended: isDone ? Date.now() : null }),
  })
  const flashes = () => runs.filter(argv => argv[0] === 'powershell.exe')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)
  expect(flashes()).toEqual([])
  isDone = true
  const file = files.get('new-walk')
  if (file) file.mtime = 2
  await clock.advance(1000)
  expect(flashes().length).toBe(1)
})

test("a job run by bash is not taken for an agent's own just because the agent's commands use bash too", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ agentId: 'agent-1', model: 'test' }))
  on('agent.list', () => ({ value: [agentRow({ id: 'agent-1', description: 'Fix the notes', type: 'general-purpose', status: 'running' as const })] }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(spawnOf({ prompt: 'fix them', description: 'Fix the notes', subagentType: 'general-purpose' }))
  await $.tool.call({ tool: 'Bash', command: 'bash check.sh', description: 'Check the notes', agentId: 'agent-1' } as never)
  // Another chat's agent, or Claude itself, runs a script through bash: the helper names its script "bash".
  files.set('j-other', { mtime: 1, body: () => jobBody({ id: 'j-other', name: 'Render the stills', pid: 99, heartbeat: true, ttl_ms: null, script: 'bash', argv: 'bash render.sh' }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Its own track, not the agent's bar.
  expect(await drawnText(ui)).toContain('Render the stills: 29%')
  await ui.unmount()
})

test('a job the bar took for gone runs again when its own file reports after that, and its ✗ line goes', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  on('process.run', (_, e) => ((e as { argv: string[] }).argv[0] === 'ps' ? ran('', 1) : ran()))
  let heard = Date.now() - 60_000
  files.set('j-back', { mtime: 1, body: () => jobBody({ id: 'j-back', name: 'Intro frames', pid: 4242, heartbeat: true, ttl_ms: null, script: 'render.py', started: Date.now() - 120_000, updated: heard }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Intro frames: stopped')
  await ui.unmount()
  // Its heartbeat comes in after all (ps missed it): it runs again.
  heard = Date.now()
  const file = files.get('j-back')
  if (file) file.mtime = 2
  await clock.advance(1000)
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Intro frames: 29%')
  expect(await ui.find({ key: 'toggle-done' })).toBeUndefined()
  await ui.unmount()
})

test('a job the bar ended does not come back when its file is read again after the bar let it go; its end is written to the file', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files, writes } = jobFolder(on)
  // ps finds none of them (it answers 1).
  on('process.run', (_, e) => ((e as { argv: string[] }).argv[0] === 'ps' ? ran('', 1) : ran()))
  const heard = Date.now() - 60_000
  files.set('j-dead', { mtime: 1, body: () => jobBody({ id: 'j-dead', name: 'Intro frames', pid: 4242, heartbeat: true, ttl_ms: null, script: 'render.py', started: heard - 60_000, updated: heard }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-done' })
  expect(await drawnText(ui)).toContain('Intro frames · stopped (the script ended without finishing)')
  await ui.unmount()
  // A new list lets the ended job go; its file is read again (as after a reload), still saying running.
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: [{ content: 'Write the notes', status: 'in_progress' }, { content: 'Send them', status: 'pending' }] })
  const file = files.get('j-dead')
  if (file) file.mtime = 2
  await clock.advance(6000)
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).not.toContain('Intro frames')
  expect(await ui.find({ key: 'toggle-done' })).toBeUndefined()
  await ui.unmount()
  // And its file was told it ended, so not even a restart that forgets the model brings it back.
  expect(writes.some(w => w.path.endsWith('/jobs/j-dead.json') && w.text.includes('"state":"failed"'))).toBe(true)
})

test('a job file left saying running long ago (its script gone in a crash or a power cut) is history at first sight', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  on('process.run', (_, e) => ((e as { argv: string[] }).argv[0] === 'ps' ? ran('', 1) : ran()))
  const heard = Date.now() - 20 * 60_000
  files.set('j-old', { mtime: 1, body: () => jobBody({ id: 'j-old', name: 'Intro frames', pid: 4242, heartbeat: true, ttl_ms: null, script: 'render.py', started: heard - 60_000, updated: heard }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  await clock.advance(6000)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ key: 'toggle-done' })).toBeUndefined()
  expect(await drawnText(ui)).not.toContain('Intro frames')
  await ui.unmount()
})

/** Two points running side by side: a retest, and a helper's point listed after it. */
const SIDE_BY_SIDE = [
  { content: 'Full retest, 38 suites', status: 'in_progress' },
  { content: 'Cursor pack on every page (cursor helper)', status: 'in_progress' },
  { content: 'Report back', status: 'pending' },
]

/** A chat with SIDE_BY_SIDE running and a background command started for its first point; returns the job folder. */
const sideBySide = async ($: Engine, on: On, command: string) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  backgroundBash(on)
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: SIDE_BY_SIDE })
  if (command) await $.tool.call({ tool: 'Bash', command, description: 'Run the full retest of round 4', run_in_background: true })
  return { clock, files }
}

test('a job whose helper names only the shell that runs its script takes over the command that runs that script', async ($, on) => {
  const { clock, files } = await sideBySide($, on, 'bash /tmp/scratch/full_retest4.sh')
  // The script reports its own counts; the helper names the shell running it ("bash") as its script, the file after it.
  files.set('j-bash', { mtime: 1, body: () => jobBody({ id: 'j-bash', name: 'Round 4 checks', pid: 88, heartbeat: true, ttl_ms: null, script: 'bash', argv: 'bash C:/tmp/scratch/full_retest4.sh' }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // The counts show on the command's own point, not on the point listed after it…
  expect(await drawnText(ui)).toContain('Full retest, 38 suites: Round 4 checks · 4 / 14')
  // …and the command is not drawn a second time as a track with no count.
  await ui.press({ key: 'open-p:0' })
  expect(await drawnText(ui)).not.toContain('gives no count')
  await ui.unmount()
})

test('a job takes over the command that names it, when its script is only an interpreter', async ($, on) => {
  const { clock, files } = await sideBySide($, on, 'python3 ~/.claude/progress/progress.py run --name "Round 4 checks" -- npm test')
  files.set('j-npm', { mtime: 1, body: () => jobBody({ id: 'j-npm', name: 'Round 4 checks', pid: 89, heartbeat: true, ttl_ms: null, script: 'npm', argv: 'npm test' }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Full retest, 38 suites: Round 4 checks · 4 / 14')
  await ui.press({ key: 'open-p:0' })
  expect(await drawnText(ui)).not.toContain('gives no count')
  await ui.unmount()
})

test('with two points running, a job no command reports joins the one its name fits, not just the one listed last', async ($, on) => {
  const { clock, files } = await sideBySide($, on, '')
  files.set('j-fit', { mtime: 1, body: () => jobBody({ id: 'j-fit', name: 'Web app full retest, round 4', pid: 90, heartbeat: true, ttl_ms: null, script: 'retest.mjs', argv: 'node retest.mjs' }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Full retest, 38 suites: Web app full retest, round 4 · 4 / 14')
  expect(drawn).not.toContain('Cursor pack on every page (cursor helper): Web app')
  await ui.unmount()
})

test('a job read before the command that runs it is linked to that command at its next report', async ($, on) => {
  const { clock, files } = await sideBySide($, on, '')
  files.set('j-early', { mtime: 1, body: () => jobBody({ id: 'j-early', name: 'Round 4 checks', pid: 91, heartbeat: true, ttl_ms: null, script: 'bash', argv: 'bash /tmp/scratch/full_retest4.sh' }) })
  await clock.advance(1100)
  // The command comes in only now: the bar read its job first (or a reload brought this rule in while both ran).
  await $.tool.call({ tool: 'Bash', command: 'bash /tmp/scratch/full_retest4.sh', description: 'Run the full retest of round 4', run_in_background: true })
  const file = files.get('j-early')
  if (file) file.mtime = 2
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // One piece of work, counted once: the job's counts on the command's point, the command not a second bar.
  expect(await drawnText(ui)).toContain('Full retest, 38 suites: Round 4 checks · 4 / 14')
  await ui.press({ key: 'open-p:0' })
  expect(await drawnText(ui)).not.toContain('gives no count')
  await ui.unmount()
})

test('a helper job that names its point by number joins that point, whatever its name', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Cut out the photos', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  files.set('j-num', { mtime: 1, body: () => jobBody({ id: 'j-num', name: 'Batch 7', point: '2' }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Cut out the photos: Batch 7 · 4 / 14')
  await ui.unmount()
})

test("a command whose script starts its own helper job shows as that job's one bar, not as two parts at once", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-retest' } } : { result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Apply the clean-up', status: 'completed' }, { content: 'Full retest after clean-up', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'bash /tmp/scratch/full_retest.sh', description: 'Run the full retest after the clean-up', run_in_background: true })
  // The script runs the helper itself: nothing in the command names the job or its script.
  files.set('j-a', { mtime: 1, body: () => jobBody({ id: 'j-a', name: 'Retest A: web app, sites (45)', script: 'progress.py', argv: 'python progress.py start "Retest A: web app, sites (45)"' }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Full retest after clean-up: Retest A: web app, sites (45) · 4 / 14')
  expect(drawn).not.toContain('2 at once')
  expect(drawn).not.toContain('gives no count')
  await ui.unmount()
})

test("a script's second helper job takes over its command, on the command's point, not as Other work", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-retest' } } : { result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Apply the clean-up', status: 'completed' }, { content: 'Full retest after clean-up', status: 'in_progress' }, { content: 'Install it here', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'bash /tmp/scratch/full_retest.sh', description: 'Run the full retest after the clean-up', run_in_background: true })
  const started = Date.now() + 500
  files.set('j-a', { mtime: 1, body: () => jobBody({ id: 'j-a', name: 'Retest A: web app, sites (45)', started, updated: started }) })
  await clock.advance(1100)
  // Retest A ends, and the list moves on to the install before the script's next job starts (the slip that ticked it).
  const file = files.get('j-a')
  if (file) {
    file.mtime = 2
    file.body = () => jobBody({ id: 'j-a', name: 'Retest A: web app, sites (45)', started, updated: Date.now(), state: 'done', ended: Date.now() })
  }
  await clock.advance(1100)
  await $.tool.call({ tool: PLAN, advance: true })
  const later = Date.now() + 1500
  files.set('j-b', { mtime: 1, body: () => jobBody({ id: 'j-b', name: 'Retest B: phone, helper (15)', started: later, updated: later }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Full retest after clean-up: Retest B: phone, helper (15) · 4 / 14')
  expect(drawn).not.toContain('Other work')
  expect(drawn).not.toContain('Install it here: Retest B')
  await ui.unmount()
})

test('a job with no report goes quiet after its time, and after 2 hours leaves the bar as stopped', () => {
  // PulseWise reads the real clock, so the rule is run straight on a model, at the times it would be.
  const t0 = 1_800_000_000_000
  const m = { points: [], tasks: [] as unknown[], actions: [], log: [], side: [], finishedAt: null, phase: 'idle', phaseAt: null, turn: 0, listTurn: -1, closedJobs: {} }
  const job = jobToTask(m as never, jobBody({ id: 'j-quiet', name: 'Quiet logger', started: t0, updated: t0 }) as never)
  m.tasks.push(job)
  settleOverdue(m as never, t0 + 31 * 60_000)
  expect(job.state).toBe('silent')
  settleOverdue(m as never, t0 + 2 * 60 * 60_000 - 1000)
  expect(job.state).toBe('silent')
  settleOverdue(m as never, t0 + 2 * 60 * 60_000 + 60_000)
  expect(job.state).toBe('failed')
  expect(job.message).toMatch(/^no report for 2h/)
})

test('a new job with the same name as one that stopped is its redo, wherever it runs', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Log the ads', status: 'in_progress' }, { content: 'Check the logos', status: 'in_progress' }] })
  const now = Date.now()
  files.set('j-1', { mtime: 1, body: () => jobBody({ id: 'j-1', name: 'Log the site ads', point: '1', started: now - 60_000, updated: now - 1000 }) })
  await clock.advance(1100)
  // It stops; a new job of the same name starts, for the other point.
  const first = files.get('j-1')
  if (first) {
    first.mtime = 2
    first.body = () => jobBody({ id: 'j-1', name: 'Log the site ads', point: '1', started: now - 60_000, updated: Date.now(), state: 'failed', ended: Date.now() })
  }
  await clock.advance(1100)
  files.set('j-2', { mtime: 1, body: () => jobBody({ id: 'j-2', name: 'Log the site ads', point: '2', started: Date.now() + 100, updated: Date.now() + 100 }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('redo of “Log the site ads”')
  await ui.unmount()
})

test('a render listed as a sub-task is filled by its job when it runs: one entry, named as listed, moving with the job', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Read the notes', status: 'completed' }, { content: 'Work the notes into r03', status: 'in_progress' }, { content: 'Post r03', status: 'pending' }] })
  await $.tool.call({
    tool: COUNT,
    point: 2,
    subs: [{ name: 'Note 1: title timing', total: 1, unit: 'changes' }, { name: 'Note 2: photo entrance', total: 2, unit: 'changes' }, { name: 'r03 render', total: 1, unit: 'renders' }],
  })
  await $.tool.call({ tool: COUNT, point: 2, sub: 'Note 1: title timing', done: 1 })
  await $.tool.call({ tool: COUNT, point: 2, sub: 'Note 2: photo entrance', done: 2 })
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:1' })
  // Listed from the start: before its job runs, the render is a part waiting in the list.
  expect(await drawnText(ui)).toContain('r03 render 0 / 1 renders')
  await ui.press({ key: 'open-p:1' })
  await ui.unmount()
  // The render runs as `progress.py run --name "Render A7 r03" --point 2`: it fills the part it was listed as.
  const step = { name: 'Render A7 r03', state: 'running', done: 120, total: 250, unit: 'frames', weight: null, est_ms: null, started: Date.now(), ended: null }
  files.set('j-r03', { mtime: 1, body: () => jobBody({ id: 'j-r03', name: 'Render A7 r03', point: '2', steps: [step] }) })
  await clock.advance(1100)
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  // What runs now is the render, by its listed name; its numbers are on its track, under the same name, once.
  expect(drawn).toContain('"alt":"2. Work the notes into r03: r03 render"')
  expect(drawn).toContain('r03 render: 48%')
  expect(drawn).not.toContain('Render A7 r03')
  await ui.press({ key: 'open-p:1' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('r03 render: 120 / 250')
  expect(drawn).not.toContain('Render A7 r03: 120 / 250')
  expect(drawn).not.toContain('r03 render 0 / 1 renders')
  await ui.unmount()
})

test("one job whose steps are the point's sub-tasks fills each with its step: one segment each with its count, no list under the bar", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Any-site layer', status: 'completed' }, { content: 'Up next pad, YouTube fixes', status: 'in_progress' }, { content: 'Test t24', status: 'pending' }] })
  // Claude lists the two parts by name only; the agent's job runs them as its steps, with the same names.
  await $.tool.call({ tool: COUNT, point: 2, subs: [{ name: 'Rows grow only with ring', none: true }, { name: 'Sideways one finger', none: true }] })
  const now = Date.now()
  const steps = [
    { name: 'Rows grow only with ring', state: 'done', done: 6, total: 6, unit: 'files', weight: null, est_ms: null, started: now - 60_000, ended: now - 30_000 },
    { name: 'Sideways one finger', state: 'running', done: 1, total: 3, unit: 'files', weight: null, est_ms: null, started: now - 30_000, ended: null },
  ]
  files.set('j-pad', { mtime: 1, body: () => jobBody({ id: 'j-pad', name: 'Up next pad, YouTube fixes', point: '2', steps }) })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:1' })
  const drawn = await drawnText(ui)
  // Each part is one segment of the bar, moving with its step, its count beside it.
  expect(drawn).toContain('Sideways one finger: 1 / 3')
  expect(drawn).toContain('Rows grow only with ring: done')
  // Never again as a list under the bar, nor as a "Listed below" stand-in for one.
  expect(drawn).not.toContain('Listed below')
  expect(drawn).not.toContain('Sideways one finger; ')
  expect(drawn).not.toMatch(/Rows grow only with ring; Sideways one finger/)
  await ui.unmount()
})

test("a running job that fills none of its point's listed parts is told to Claude once", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { files } = jobFolder(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the app shell', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Tray icon', total: 2, unit: 'files' }, { name: 'Settings pane', total: 3, unit: 'files' }] })
  const now = Date.now()
  const steps = [
    { name: 'Window frame', state: 'running', done: 1, total: 4, unit: 'files', weight: null, est_ms: null, started: now - 30_000, ended: null },
    { name: 'Build fixes', state: 'pending', done: 0, total: 0, unit: null, weight: null, est_ms: null, started: null, ended: null },
  ]
  files.set('j-shell', { mtime: 1, body: () => jobBody({ id: 'j-shell', name: 'Shell work', point: '1', steps }) })
  await clock.advance(1100)
  const call = async () => JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/notes.md' } as never))
  const first = await call()
  expect(first).toContain('its job \\"Shell work\\"')
  expect(first).toContain('\\"Window frame\\", \\"Build fixes\\"')
  expect(first).toContain('fills none of its listed parts')
  expect(await call()).not.toContain('fills none of its listed parts')
})

test("a job counting the same pieces as Claude's count is the point's one part, moving with the job", async ($, on) => {
  const { clock, put, opened } = await jobChat($, on)
  await $.tool.call({ tool: COUNT, point: 2, total: 297, unit: 'descriptions' })
  const job = { done: 231 }
  const started = Date.now() - 60_000
  put('j-retry', () => jobBody({ id: 'j-retry', name: 'Missing descriptions retry', point: '2', script: 'retry.py', started, steps: [runStep('Missing descriptions retry', job.done, 297, 'descriptions')] }))
  await clock.advance(1100)
  // Claude is told the job is the point's one part.
  expect(JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/a.md' }))).toContain("does point 2's work")
  let beat = await opened(2)
  expect(beat.parts).toBe(1)
  expect(beat.drawn).toContain('Missing descriptions retry · 231 / 297')
  expect(beat.drawn).not.toContain('Claude · 0 / 297')
  // Claude counts again, behind the job: still one part, the job's, and the reply says so.
  const reply = JSON.stringify(await $.tool.call({ tool: COUNT, point: 2, done: 209, total: 297, unit: 'descriptions' }))
  expect(reply).toContain('counts these same pieces')
  job.done = 280
  put('j-retry', () => jobBody({ id: 'j-retry', name: 'Missing descriptions retry', point: '2', script: 'retry.py', started, steps: [runStep('Missing descriptions retry', job.done, 297, 'descriptions')] }))
  await clock.advance(1100)
  beat = await opened(2)
  expect(beat.parts).toBe(1)
  expect(beat.drawn).not.toContain('Claude · 209 / 297')
  expect(beatPct(beat.drawn, 'Retry the descriptions')).toBe(94)
})

test("a job whose command prints no count carries Claude's count as one part, through a turn's end and the list sent again", async ($, on) => {
  const { clock, items, put, opened } = await jobChat($, on)
  await $.tool.call({ tool: COUNT, point: 2, done: 21, total: 479, unit: 'Shorts' })
  const step = { done: null as number | null, total: null as number | null, unit: null as string | null, uncounted: false }
  const started = Date.now() - 60_000
  const body = () => jobBody({ id: 'j-tx', name: 'Transcribe Shorts', point: '2', script: 'local_transcribe.py', started, uncounted: step.uncounted, steps: [runStep('Transcribe Shorts', step.done, step.total, step.unit)] })
  put('j-tx', body)
  await clock.advance(1100)
  let beat = await opened(2)
  expect(beat.parts).toBe(1)
  expect(beat.drawn).toContain('Transcribe Shorts · 21 / 479 Shorts')
  expect(beat.drawn).not.toContain('Claude · 21 / 479')
  // The turn ends and the list comes again: the count is still there.
  await $.turn.complete({ answer: '', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items })
  beat = await opened(2)
  expect(beat.parts).toBe(1)
  expect(beat.drawn).toContain('21 / 479 Shorts')
  // Its run says it prints no count: Claude is told once how to feed it.
  step.uncounted = true
  put('j-tx', body)
  await clock.advance(1100)
  const told = JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/a.md' }))
  expect(told).toContain('printed output for half a minute with no count')
  expect(told).toContain('--count-lines')
  put('j-tx', body)
  await clock.advance(1100)
  expect(JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/a.md' }))).not.toContain('no count in it')
  // Its step is fed to 100 of 479: the one part moves to 100.
  Object.assign(step, { done: 100, total: 479, unit: 'Shorts' })
  put('j-tx', body)
  await clock.advance(1100)
  beat = await opened(2)
  expect(beat.parts).toBe(1)
  expect(beat.drawn).toContain('Transcribe Shorts · 100 / 479 Shorts')
  expect(beatPct(beat.drawn, 'Retry the descriptions')).toBe(21)
})
